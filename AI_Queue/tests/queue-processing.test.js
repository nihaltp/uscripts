import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createContext, SourceTextModule, SyntheticModule } from 'node:vm';

test('unknown response completion stops the queue even when retry-limit action is continue', async () => {
  const state = {
    queue: ['first', 'second', 'third'].map((prompt) => ({ id: prompt, prompt })),
    failedQueue: [], running: false, recentErrorIds: new Set(),
  };
  const panel = { querySelector: () => null };
  let submissions = 0;
  let retries = 0;
  const context = createContext({
    AbortController,
    document: { querySelector: (selector) => selector === '#pq-panel' ? panel : null },
  });
  const noop = () => {};
  const dependencies = {
    '../core/state.js': { queueState: state },
    '../core/panel.js': { createBasePanel: noop },
    '../core/queue-ui.js': { createQueueItemElement: noop },
    '../core/queue.js': { deleteQueueItem: noop, editQueueItem: noop, setStatus: noop },
    '../core/storage.js': { applyScopeToQueuedItems: noop, saveQueue: noop, loadQueue: noop },
    '../core/ui.js': {
      updateToolbarButton: noop, showPanel: noop, ensureToolbarStyles: noop, observeInputBoundary: noop,
    },
    '../core/panel-controls.js': { setupPanelControls: noop },
    '../core/drag.js': { setupPanelDrag: noop },
    '../core/keyboard.js': { sendPrompt: async (_prompt, { onSubmitted }) => {
      submissions++;
      onSubmitted();
      const error = new Error('No response activity');
      error.name = 'ResponseTrackingError';
      throw error;
    } },
    '../core/generation.js': { waitForPromptProcessing: noop },
    '../core/response-tracking.js': { responseActivity: { started: 0 } },
    '../core/logging.js': { error: noop, formatError: String },
    '../core/chat-manager.js': { openChatManagerWindow: noop, refreshChatManager: noop },
    '../core/selection-menu.js': { installSelectionPromptMenu: noop },
    '../core/settings.js': { getSettings: () => ({
      waitForResponse: true, autoRetryEnabled: true, maxRetries: 3, retryLimitAction: 'continue',
    }) },
    '../core/dom.js': {
      findRetryButton: () => { retries++; return null; }, hasErrorState: () => false, safeClick: noop,
    },
    '../core/utils.js': { sleep: async () => {} },
  };
  const source = await readFile(new URL('../providers/provider-base.js', import.meta.url), 'utf8');
  const module = new SourceTextModule(source, { context });
  await module.link((specifier) => {
    const exports = dependencies[specifier];
    return new SyntheticModule(Object.keys(exports), function () {
      for (const [key, value] of Object.entries(exports)) this.setExport(key, value);
    }, { context });
  });
  await module.evaluate();
  const provider = module.namespace.createProvider({
    storageKey: 'test', panelTitle: 'Test', getCurrentScope: () => ({ chatId: 'test' }),
  });
  await provider.processQueue();
  assert.equal(submissions, 1);
  assert.equal(retries, 0);
  assert.equal(state.running, false);
  assert.deepEqual(state.queue.map((item) => item.prompt), ['second', 'third']);
  assert.deepEqual(state.failedQueue, []);
  assert.equal(state.recentErrorIds.size, 0);
});
