import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

async function fixture() {
  let now = 0;
  let nextTimer = 0;
  const timers = new Map();
  const schedule = (callback, delay) => {
    const id = ++nextTimer;
    timers.set(id, { callback, at: now + delay });
    return id;
  };
  const flush = async () => {
    for (let index = 0; index < 20; index++) await Promise.resolve();
  };
  const advance = async (ms) => {
    const end = now + ms;
    await flush();
    while (true) {
      const next = [...timers].filter(([, timer]) => timer.at <= end)
        .sort((left, right) => left[1].at - right[1].at)[0];
      if (!next) break;
      now = next[1].at;
      timers.delete(next[0]);
      next[1].callback();
      await flush();
    }
    now = end;
    await flush();
  };
  class Element {
    constructor() {
      this.value = '';
      this.style = {};
      this.scrollTop = this.scrollLeft = 0;
    }
    focus() {}
    dispatchEvent(event) {
      if (event.type === 'keydown') state.enters++;
      return true;
    }
    querySelectorAll() { return []; }
  }
  class FakeEvent {
    constructor(type) { this.type = type; }
  }
  const editor = new Element();
  const state = { busy: true, clicks: 0, enters: 0, ready: true, afterClick: null };
  const responseActivity = { started: 0, pending: 0, completed: 0, failed: 0, error: '' };
  const window = {
    scrollX: 0, scrollY: 0,
    addEventListener() {}, removeEventListener() {},
    setInterval() { return 0; }, clearInterval() {},
    getComputedStyle() { return {}; },
    scrollTo() {},
  };
  const context = createContext({
    window, document: { body: new Element() },
    HTMLElement: Element, Element,
    HTMLTextAreaElement: Element, HTMLInputElement: Element,
    Event: FakeEvent, InputEvent: FakeEvent, KeyboardEvent: FakeEvent,
    DOMException, Date: { now: () => now },
    setTimeout: schedule, clearTimeout: (id) => timers.delete(id),
  });
  const logging = { log() {}, error() {}, formatError: String,
    throwError: (message) => { throw new Error(message); } };
  const utils = { isAttached: () => true, isVisible: () => true, isActionButtonElement: () => false };
  const load = async (name, dependencies) => {
    const source = await readFile(new URL(`../core/${name}.js`, import.meta.url), 'utf8');
    const module = new SourceTextModule(source, { context });
    await module.link((specifier) => {
      const exports = dependencies[specifier];
      return new SyntheticModule(Object.keys(exports), function () {
        for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
      }, { context });
    });
    await module.evaluate();
    return module.namespace;
  };
  const waits = await load('dom', { './logging.js': logging, './utils.js': utils });
  const button = { disabled: false };
  const dom = {
    waitForCondition: waits.waitForCondition, waitForElement: waits.waitForElement,
    throwIfAborted: waits.throwIfAborted,
    getComposerEditor: () => editor, getEditorText: () => editor.value,
    getSendButton: () => state.ready ? button : null,
    findStopButton: () => null, hasBusyIndicators: () => state.busy,
    safeClick: (_button, { signal, onSubmitting }) => {
      waits.throwIfAborted(signal);
      onSubmitting?.();
      waits.throwIfAborted(signal);
      state.clicks++;
      state.busy = true;
      state.afterClick?.();
      return true;
    },
  };
  const tracking = { responseActivity };
  const generation = await load('generation', {
    './logging.js': logging, './dom.js': dom, './response-tracking.js': tracking,
  });
  const keyboard = await load('keyboard', {
    './logging.js': logging, './utils.js': utils, './dom.js': dom,
    './response-tracking.js': tracking,
    './generation.js': {
      waitForIdle: generation.waitForIdle,
      waitForPromptProcessing: generation.waitForPromptProcessing,
    },
  });
  return { state, responseActivity, editor, timers, advance, ...generation, ...keyboard, waits };
}

test('existing response waits beyond a minute and requires stable idle before filling', async () => {
  const f = await fixture();
  const controller = new AbortController();
  const pending = f.sendPrompt('next', { signal: controller.signal });
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  await f.advance(120000);
  assert.equal(f.editor.value, '');
  assert.equal(f.state.clicks, 0);
  f.state.busy = false;
  await f.advance(400);
  f.state.busy = true;
  await f.advance(400);
  assert.equal(f.editor.value, '');
  f.state.busy = false;
  await f.advance(1000);
  assert.equal(f.editor.value, 'next');
  assert.equal(f.state.clicks, 1);
  controller.abort();
  await rejected;
  assert.equal(f.state.enters, 0);
  assert.equal(f.timers.size, 0);
});

test('cancellation while waiting for an existing response never fills or submits', async () => {
  const f = await fixture();
  const controller = new AbortController();
  const pending = f.sendPrompt('next', { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(f.editor.value, '');
  assert.equal(f.state.clicks + f.state.enters, 0);
  assert.equal(f.timers.size, 0);
});

test('explicit idle timeout rejects instead of releasing the queue', async () => {
  const f = await fixture();
  const rejected = assert.rejects(f.waitForIdle({ timeoutMs: 1000 }), { name: 'TimeoutError' });
  await f.advance(1000);
  await rejected;
  assert.equal(f.timers.size, 0);
});

test('readiness cancellation never falls back to Enter', async () => {
  const f = await fixture();
  f.state.ready = false;
  const controller = new AbortController();
  const pending = f.sendPrompt('next', { signal: controller.signal, waitForResponse: false });
  await f.advance(100);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(f.state.clicks + f.state.enters, 0);
  assert.equal(f.timers.size, 0);
});

test('submitted prompt is acknowledged once and post-submit cancellation never sends twice', async () => {
  const f = await fixture();
  f.state.busy = false;
  const controller = new AbortController();
  let acknowledged = 0;
  f.state.afterClick = () => controller.abort();
  const pending = f.sendPrompt('next', {
    signal: controller.signal,
    onSubmitting: () => assert.equal(f.state.clicks, 0),
    onSubmitted: () => { acknowledged++; assert.equal(f.state.clicks, 1); },
  });
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  await f.advance(1000);
  await rejected;
  assert.equal(acknowledged, 1);
  assert.equal(f.state.clicks, 1);
  assert.equal(f.state.enters, 0);
});

test('override skips both generation waits without clicking Stop', async () => {
  const f = await fixture();
  await f.sendPrompt('next', { waitForResponse: false });
  assert.equal(f.state.clicks, 1);
  assert.equal(f.state.busy, true);
  assert.equal(f.timers.size, 0);
});

test('missing generation indicators pause after the first send instead of releasing the backlog', async () => {
  const f = await fixture();
  f.state.busy = false;
  f.state.afterClick = () => { f.state.busy = false; };
  const sequence = (async () => {
    await f.sendPrompt('first');
    await f.sendPrompt('must not send');
  })();
  const rejected = assert.rejects(sequence, { name: 'ResponseTrackingError' });
  await f.advance(60000);
  await rejected;
  assert.equal(f.state.clicks, 1);
  assert.equal(f.state.enters, 0);
  assert.equal(f.timers.size, 0);
});

test('three queued prompts wait for separate stream completions when all DOM signals are absent', async () => {
  const f = await fixture();
  f.state.busy = false;
  f.state.afterClick = () => {
    f.state.busy = false;
    f.responseActivity.started++;
    f.responseActivity.pending++;
  };
  const sequence = (async () => {
    for (const prompt of ['first', 'second', 'third']) await f.sendPrompt(prompt);
  })();
  for (let expected = 1; expected <= 3; expected++) {
    await f.advance(2000);
    assert.equal(f.state.clicks, expected);
    await f.advance(120000);
    assert.equal(f.state.clicks, expected);
    f.responseActivity.pending--;
    f.responseActivity.completed = f.responseActivity.started;
  }
  await f.advance(1000);
  await sequence;
  assert.equal(f.state.clicks, 3);
  assert.equal(f.state.enters, 0);
  assert.equal(f.timers.size, 0);
});

test('an already-running network response blocks the composer without a Stop button', async () => {
  const f = await fixture();
  f.state.busy = false;
  f.responseActivity.started = 1;
  f.responseActivity.pending = 1;
  const controller = new AbortController();
  const pending = f.sendPrompt('next', { signal: controller.signal });
  const rejected = assert.rejects(pending, { name: 'AbortError' });
  await f.advance(120000);
  assert.equal(f.state.clicks, 0);
  assert.equal(f.editor.value, '');
  controller.abort();
  await rejected;
});

test('a stream that completes before the first poll still acknowledges a short response', async () => {
  const f = await fixture();
  f.state.busy = false;
  f.state.afterClick = () => {
    f.state.busy = false;
    f.responseActivity.completed = ++f.responseActivity.started;
  };
  const pending = f.sendPrompt('short');
  await f.advance(2000);
  await pending;
  assert.equal(f.state.clicks, 1);
  assert.equal(f.timers.size, 0);
});

test('an interrupted stream cannot release the next queued prompt', async () => {
  const f = await fixture();
  f.state.busy = false;
  f.state.afterClick = () => {
    f.state.busy = false;
    f.responseActivity.started++;
    f.responseActivity.failed = f.responseActivity.started;
    f.responseActivity.error = 'Stream interrupted';
  };
  const rejected = assert.rejects(f.sendPrompt('first'), { name: 'ResponseTrackingError' });
  await f.advance(2000);
  await rejected;
  assert.equal(f.state.clicks, 1);
  assert.equal(f.state.enters, 0);
});

test('abort rejects even when a condition predicate never settles', async () => {
  const f = await fixture();
  const controller = new AbortController();
  const pending = f.waits.waitForCondition(() => new Promise(() => {}), { signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(f.timers.size, 0);
});
