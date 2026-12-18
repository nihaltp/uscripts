import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

globalThis.window = globalThis;
const values = new Map();
globalThis.localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, String(value)),
};
const {
  applyScopeToQueuedItems,
  loadQueue,
  readScopedQueueData,
  saveQueue,
  writeScopedQueueData,
} = await import('../core/storage.js');

const key = 'queue-test';
const item = (id, prompt = id) => ({ id, prompt, createdAt: 1 });
const load = (scope) => {
  const queue = [];
  loadQueue(queue, null, key, scope);
  return queue;
};

beforeEach(() => values.clear());

test('conversations in one project never share or overwrite each other’s queue', () => {
  const a = { groupId: 'project', chatId: 'a' };
  const b = { groupId: 'project', chatId: 'b' };
  saveQueue([item('a1'), item('a2')], null, key, a);
  saveQueue([item('b1')], null, key, b);
  assert.deepEqual(load(a).map((entry) => entry.id), ['a1', 'a2']);
  assert.deepEqual(load(b).map((entry) => entry.id), ['b1']);
  saveQueue([], null, key, a);
  assert.deepEqual(load(a), []);
  assert.deepEqual(load(b).map((entry) => entry.id), ['b1']);
});

test('legacy project mirrors split by conversation and prefer the canonical queue', () => {
  localStorage.setItem(key, JSON.stringify({ chats: {
    project: { items: [
      { ...item('a1', 'stale'), chatId: 'a', groupId: 'project' },
      { ...item('b1'), chatId: 'b', groupId: 'project' },
    ] },
    a: { items: [
      { ...item('a2'), chatId: 'a', groupId: 'project' },
      { ...item('a1', 'edited'), chatId: 'a', groupId: 'project' },
    ] },
  } }));
  const a = load({ groupId: 'project', chatId: 'a' });
  assert.deepEqual(a.map((entry) => [entry.id, entry.prompt]), [['a2', 'a2'], ['a1', 'edited']]);
  assert.deepEqual(load({ groupId: 'project', chatId: 'b' }).map((entry) => entry.id), ['b1']);
});

test('new-chat pages are isolated and their pending prompts follow a newly created conversation', () => {
  const first = { pageId: '__draft__:tab-a', groupId: 'project' };
  const second = { pageId: '__draft__:tab-b', groupId: 'project' };
  const queue = [item('remaining', 'Complete text\n' + 'long '.repeat(1000))];
  applyScopeToQueuedItems(queue, null, first);
  saveQueue(queue, null, key, first);
  saveQueue([item('other')], null, key, second);
  const destination = { chatId: 'created', groupId: 'project' };
  applyScopeToQueuedItems(queue, null, destination, first);
  saveQueue(queue, null, key, destination, first);
  assert.deepEqual(load(first), []);
  assert.equal(load(destination)[0].prompt, queue[0].prompt);
  assert.equal(load(destination)[0].pageId, undefined);
  assert.deepEqual(load(second).map((entry) => entry.id), ['other']);
  assert.equal(readScopedQueueData(key).chats[first.pageId], undefined);
});

test('unassigned legacy prompts are retained without leaking into every page', () => {
  localStorage.setItem(key, JSON.stringify({ queue: [item('unassigned')] }));
  assert.deepEqual(load({ chatId: 'a' }), []);
  assert.deepEqual(load({ pageId: '__draft__:a' }), []);
  assert.equal(readScopedQueueData(key).chats.__global__.items[0].prompt, 'unassigned');
});

test('manager reassignment remains authoritative after normalized storage is written again', () => {
  saveQueue([item('move')], null, key, { chatId: 'a' });
  const data = readScopedQueueData(key);
  data.chats.b = data.chats.a;
  delete data.chats.a;
  writeScopedQueueData(key, data);
  assert.deepEqual(load({ chatId: 'a' }), []);
  assert.equal(load({ chatId: 'b' })[0].id, 'move');
});
