import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import test from 'node:test';

let instance = 0;
async function fixture(fetch) {
  const tracking = await import(`../core/response-tracking.js?test=${instance++}`);
  const target = { fetch, location: { href: 'https://chatgpt.com/c/test' } };
  tracking.installResponseTracking(target);
  return { target, state: tracking.responseActivity };
}

async function settled(state) {
  const deadline = Date.now() + 1000;
  while (state.pending) {
    assert.ok(Date.now() < deadline, 'response observer did not settle');
    await delay(1);
  }
}

const endpoint = 'https://chatgpt.com/backend-api/f/conversation';
const headers = { 'content-type': 'text/event-stream; charset=utf-8' };
const encoder = new TextEncoder();

test('response remains pending until its real stream finishes; original body is preserved', async () => {
  let controller;
  const response = new Response(new ReadableStream({ start(value) { controller = value; } }), { headers });
  const f = await fixture(async () => response);
  const actual = await f.target.fetch(endpoint, { method: 'POST' });
  assert.equal(actual, response);
  const body = actual.text();
  controller.enqueue(encoder.encode('data: {"message":"still working"}\n\n'));
  await delay(1);
  assert.equal(f.state.pending, 1);
  assert.equal(f.state.completed, 0);
  controller.enqueue(encoder.encode('data: [DO'));
  controller.enqueue(encoder.encode('NE]\n\n'));
  controller.close();
  assert.equal(await body, 'data: {"message":"still working"}\n\ndata: [DONE]\n\n');
  await settled(f.state);
  assert.equal(f.state.completed, 1);
  assert.equal(f.state.failed, 0);
});

test('a fast response that finishes before its caller resumes is still recorded', async () => {
  const f = await fixture(async () => new Response('data: [DONE]\n\n', { headers }));
  const response = await f.target.fetch(new Request(endpoint, { method: 'POST' }));
  await response.text();
  await settled(f.state);
  assert.equal(f.state.started, 1);
  assert.equal(f.state.completed, 1);
});

test('a successful JSON handshake is not mistaken for a completed AI response', async () => {
  const f = await fixture(async () => Response.json({ accepted: true }));
  const response = await f.target.fetch(endpoint, { method: 'POST' });
  assert.deepEqual(await response.json(), { accepted: true });
  assert.equal(f.state.started, 1);
  assert.equal(f.state.pending, 0);
  assert.equal(f.state.completed, 0);
});

test('closing an SSE stream without DONE does not release another prompt', async () => {
  const f = await fixture(async () => new Response('data: {"message":"unfinished"}\n\n', { headers }));
  const response = await f.target.fetch(endpoint, { method: 'POST' });
  await response.text();
  await settled(f.state);
  assert.equal(f.state.completed, 0);
  assert.equal(f.state.failed, 1);
});

test('HTTP errors and rejected fetches are failures, not completion', async () => {
  let reject = false;
  const f = await fixture(async () => {
    if (reject) throw new TypeError('Network failed');
    return new Response('Unavailable', { status: 503 });
  });
  const response = await f.target.fetch(endpoint, { method: 'POST' });
  assert.equal(response.status, 503);
  assert.equal(f.state.failed, 1);
  reject = true;
  await assert.rejects(f.target.fetch(endpoint, { method: 'POST' }), TypeError);
  assert.equal(f.state.failed, 2);
  assert.equal(f.state.pending, 0);
  assert.equal(f.state.completed, 0);
});

test('GET history, preparation, other origins and non-conversation traffic are ignored', async () => {
  const f = await fixture(async () => new Response('Unrelated'));
  for (const [url, method] of [
    [endpoint, 'GET'],
    [`${endpoint}/prepare`, 'POST'],
    ['https://example.com/backend-api/f/conversation', 'POST'],
    ['https://chatgpt.com/backend-api/settings', 'POST'],
  ]) {
    assert.equal(await (await f.target.fetch(url, { method })).text(), 'Unrelated');
  }
  assert.equal(f.state.started, 0);
  assert.equal(f.state.completed, 0);
});
