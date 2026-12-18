import { queueState } from '../core/state.js';
import { createBasePanel } from '../core/panel.js';
import { createQueueItemElement } from '../core/queue-ui.js';
import { deleteQueueItem, editQueueItem } from '../core/queue.js';
import { applyScopeToQueuedItems, saveQueue as saveQueueToStorage, loadQueue as loadQueueFromStorage } from '../core/storage.js';
import { updateToolbarButton, showPanel, ensureToolbarStyles, observeInputBoundary } from '../core/ui.js';
import { setupPanelControls } from '../core/panel-controls.js';
import { setupPanelDrag } from '../core/drag.js';
import { setStatus } from '../core/queue.js';
import { sendPrompt } from '../core/keyboard.js';
import { waitForPromptProcessing } from '../core/generation.js';
import { responseActivity } from '../core/response-tracking.js';
import { error, formatError } from '../core/logging.js';
import { openChatManagerWindow, refreshChatManager } from '../core/chat-manager.js';
import { installSelectionPromptMenu } from '../core/selection-menu.js';
import { getSettings } from '../core/settings.js';
import { findRetryButton, hasErrorState, safeClick } from '../core/dom.js';
import { sleep } from '../core/utils.js';

function queryPanel() {
  return document.querySelector('#pq-panel');
}

function queryInput() {
  return queryPanel()?.querySelector('#pq-input');
}

function queryAddButton() {
  return queryPanel()?.querySelector('#pq-add');
}

export function createProvider(config) {
  const {
    storageKey,
    panelTitle,
    getCurrentScope,
    includeFailedQueue = false,
    toolbarButtonClass = null,
    maxRetries = 0,
  } = config;
  let loadedScope = getCurrentScope();
  let processingController = null;

  function stopProcessing() {
    processingController?.abort();
    processingController = null;
    queueState.running = false;
    queueState.awaitingChatScopeSync = false;
    renderQueue();
  }

  function createPanel() {
    return createBasePanel(panelTitle, includeFailedQueue);
  }

  function renderQueue() {
    const panel = queryPanel();
    if (!panel) return;

    const list = panel.querySelector('#pq-list');
    const failedList = panel.querySelector('#pq-failed-list');
    const failedTitle = panel.querySelector('#pq-failed-title');

    if (!list) return;
    const startButton = panel.querySelector('#pq-start');
    if (startButton) startButton.textContent = queueState.running ? 'Stop Queue' : 'Start Queue';

    while (list.firstChild) {
      list.removeChild(list.firstChild);
    }

    queueState.queue.forEach((item) => {
      const { li, text, editBtn, sendBtn, deleteBtn } = createQueueItemElement(item, {
        renderQueue,
        saveQueue: saveQueueFn,
      });

      if (queueState.editingId == item.id) {
        li.querySelector('div').style.backgroundColor = '#333';
        li.querySelector('div').style.padding = '4px';
        li.querySelector('div').style.borderRadius = '4px';
      }

      text.addEventListener('dblclick', () => {
        editQueueItem(item.id, queueState.queue, (id, prompt) => {
          queueState.editingId = id;
          queueState.recentErrorIds.delete(item.id);
          const input = queryInput();
          const addButton = queryAddButton();
          if (input && addButton) {
            input.value = prompt;
            addButton.textContent = 'Save Changes';
            input.focus();
            input.selectionStart = input.selectionEnd = input.value.length;
          }
          editBtn.style.display = 'inline-block';
          deleteBtn.style.display = 'inline-block';
        });
      });

      editBtn.addEventListener('click', () => {
        editQueueItem(item.id, queueState.queue, (id, prompt) => {
          queueState.editingId = id;
          queueState.recentErrorIds.delete(item.id);
          const input = queryInput();
          const addButton = queryAddButton();
          if (input && addButton) {
            input.value = prompt;
            addButton.textContent = 'Save Changes';
            input.focus();
            input.selectionStart = input.selectionEnd = input.value.length;
          }
        });
      });

      sendBtn.addEventListener('click', () => processQueue(item.id));

      deleteBtn.addEventListener('click', () => {
        queueState.recentErrorIds.delete(item.id);
        deleteQueueItem(item.id, queueState.queue, renderQueue, saveQueueFn);
      });

      list.appendChild(li);
    });

    if (includeFailedQueue && failedList && failedTitle) {
      while (failedList.firstChild) {
        failedList.removeChild(failedList.firstChild);
      }

      failedTitle.style.display = queueState.failedQueue.length > 0 ? 'block' : 'none';

      queueState.failedQueue.forEach((item) => {
        const li = document.createElement('li');
        li.style.marginBottom = '8px';
        li.style.color = '#ff9999';
        li.style.fontSize = '13px';

        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.gap = '6px';
        row.style.alignItems = 'flex-start';

        const text = document.createElement('div');
        text.textContent = item.prompt;
        text.style.flex = '1';
        text.style.wordBreak = 'break-word';

        const retryBtn = document.createElement('button');
        retryBtn.textContent = '🔄';
        retryBtn.title = 'Retry';
        retryBtn.style.cursor = 'pointer';
        retryBtn.style.color = '#7dd3fc';
        retryBtn.style.fontSize = '12px';

        retryBtn.addEventListener('click', () => {
          const index = queueState.failedQueue.findIndex((i) => i.id === item.id);
          if (index !== -1) {
            const [retryItem] = queueState.failedQueue.splice(index, 1);
            retryItem.attempts = 0;
            retryItem.status = 'queued';
            queueState.queue.push(retryItem);
            queueState.recentErrorIds.delete(retryItem.id);
            renderQueue();
            saveQueueFn();
          }
        });

        const deleteBtn = document.createElement('button');
        deleteBtn.textContent = '✕';
        deleteBtn.title = 'Delete';
        deleteBtn.style.cursor = 'pointer';
        deleteBtn.style.color = '#ff6b6b';
        deleteBtn.style.fontSize = '12px';

        deleteBtn.addEventListener('click', () => {
          queueState.recentErrorIds.delete(item.id);
          deleteQueueItem(item.id, queueState.failedQueue, renderQueue, saveQueueFn);
        });

        row.appendChild(text);
        row.appendChild(retryBtn);
        row.appendChild(deleteBtn);

        li.appendChild(row);
        failedList.appendChild(li);
      });
    }

    updateToolbarButton(
      document.querySelector('#pq-toolbar-button'),
      queueState.queue,
      queueState.running
    );
  }

  function saveQueueFn(previousScope = null) {
    const queue = queueState.queue;
    const failedQueue = includeFailedQueue ? queueState.failedQueue : null;
    saveQueueToStorage(queue, failedQueue, storageKey, loadedScope, previousScope);
    refreshChatManager(storageKey);
  }

  function syncQueuedItemsToCurrentScope(scope, previousScope = loadedScope) {
    if (!scope) return false;

    const queue = queueState.queue;
    const failedQueue = includeFailedQueue ? queueState.failedQueue : null;
    const updated = applyScopeToQueuedItems(queue, failedQueue, scope, previousScope);
    loadedScope = scope;
    saveQueueFn(previousScope);
    renderQueue();
    return updated;
  }

  function loadQueueFn() {
    loadedScope = getCurrentScope();
    const queue = queueState.queue;
    const failedQueue = includeFailedQueue ? queueState.failedQueue : null;
    loadQueueFromStorage(queue, failedQueue, storageKey, loadedScope);
  }

  function openChatManager() {
    openChatManagerWindow(storageKey, `${panelTitle} Prompt Manager`, document.querySelector('#pq-panel'));
  }

  async function processQueue(itemId = null) {
    const panel = queryPanel();
    if (!panel || processingController) return;

    const controller = new AbortController();
    const { signal } = controller;
    processingController = controller;
    queueState.running = true;
    renderQueue();

    try {
      while (queueState.running && queueState.queue.length > 0) {
        const item = itemId
          ? queueState.queue.find((candidate) => candidate.id === itemId)
          : queueState.queue[0];
        if (!item) break;
        if (queueState.recentErrorIds.has(item.id)) {
          setStatus(panel, 'Loop detected, stopping queue');
          queueState.running = false;
          break;
        }

        const settings = getSettings();
        let submitted = false;
        let failure = null;
        queueState.currentRetryCount = 0;

        const onSubmitted = () => {
          submitted = true;
          const index = queueState.queue.findIndex((candidate) => candidate.id === item.id);
          if (index !== -1) queueState.queue.splice(index, 1);
          saveQueueFn();
          renderQueue();
          setStatus(panel, 'Waiting for response');
        };

        while (true) {
          signal.throwIfAborted();
          const beforeScope = loadedScope;
          queueState.awaitingChatScopeSync = false;
          setStatus(panel, queueState.currentRetryCount
            ? `Retrying (${queueState.currentRetryCount}/${settings.maxRetries})`
            : 'Waiting to send');

          try {
            if (submitted) {
              const baseline = responseActivity.started;
              const retryButton = findRetryButton(item.prompt);
              if (!retryButton || !safeClick(retryButton)) {
                throw new Error('Retry button not available');
              }
              if (settings.waitForResponse) await waitForPromptProcessing({ signal, baseline });
            } else {
              await sendPrompt(item.prompt, {
                signal,
                waitForResponse: settings.waitForResponse,
                onSubmitted,
                onSubmitting: () => {
                  queueState.awaitingChatScopeSync = !beforeScope || !!beforeScope.pageId;
                },
              });
            }
            signal.throwIfAborted();

            const afterScope = getCurrentScope();
            if ((!beforeScope || beforeScope.pageId) && afterScope && !afterScope.pageId) {
              syncQueuedItemsToCurrentScope(afterScope, beforeScope);
            }
            queueState.awaitingChatScopeSync = false;

            await sleep(2000);
            signal.throwIfAborted();
            if (!settings.autoRetryEnabled || !hasErrorState(item.prompt)) {
              failure = null;
              queueState.recentErrorIds.delete(item.id);
              break;
            }
            failure = new Error('AI response failed');
          } catch (err) {
            if (signal.aborted) return;
            failure = err;
            error('Failed to process queued prompt:', formatError(err));
            if (err.name === 'ResponseTrackingError') break;
          }

          const retryLimit = settings.autoRetryEnabled ? settings.maxRetries : maxRetries;
          if (queueState.currentRetryCount >= retryLimit) break;
          queueState.currentRetryCount++;
        }

        signal.throwIfAborted();
        if (failure) {
          const trackingFailed = failure.name === 'ResponseTrackingError';
          if (submitted && !trackingFailed) {
            queueState.recentErrorIds.add(item.id);
            if (queueState.recentErrorIds.size > 5) {
              queueState.recentErrorIds.delete(queueState.recentErrorIds.values().next().value);
            }
          }
          item.attempts = queueState.currentRetryCount;
          if (submitted && !trackingFailed && settings.retryLimitAction === 'continue') {
            queueState.queue.push(item);
          } else {
            // Unsent prompts stay in their original queue, including on timeout.
            if (submitted && includeFailedQueue && !trackingFailed) {
              item.status = 'failed';
              queueState.failedQueue.push(item);
            }
            queueState.running = false;
            setStatus(panel, trackingFailed
              ? 'Cannot confirm response completion; queue paused'
              : 'Send failed; queue stopped');
          }
        }
        saveQueueFn();
        renderQueue();
        if (itemId) break;
      }

      if (queueState.running) setStatus(panel, 'Finished');
    } finally {
      if (processingController === controller) {
        processingController = null;
        queueState.running = false;
        queueState.awaitingChatScopeSync = false;
        if (signal.aborted) setStatus(panel, 'Stopped');
        renderQueue();
      }
    }
  }

  function ensureToolbarButton() {
    ensureToolbarStyles();

    installSelectionPromptMenu({
      createItem: provider.createItem,
      renderQueue,
      saveQueue: saveQueueFn,
      updateToolbarButton,
    });

    let button = document.querySelector('#pq-toolbar-button');
    if (!button) {
      button = document.createElement('button');
      button.id = 'pq-toolbar-button';
      button.type = 'button';
      button.textContent = 'Queue';
      button.addEventListener('click', () => showPanel(() => createPanel()));
    }

    if (toolbarButtonClass) {
      button.classList.add(toolbarButtonClass);
    }

    Object.assign(button.style, {
      position: 'fixed',
      bottom: '24px',
      right: '24px',
      padding: '10px 14px',
      borderRadius: '9999px',
      background: 'var(--pq-ui-bg)',
      color: 'var(--pq-ui-text)',
      border: '1px solid var(--pq-ui-border)',
      boxShadow: '0 10px 30px rgba(0,0,0,0.35)',
      zIndex: '2147483647',
      cursor: 'pointer',
    });

    if (button.parentElement !== document.body) {
      document.body.appendChild(button);
    }

    observeInputBoundary(button);
  }

  const provider = {
    storageKey,
    includeFailedQueue,
    getCurrentScope,
    createItem(text) {
      const scope = loadedScope;
      const baseItem = {
        id: crypto.randomUUID(),
        prompt: text,
        attempts: 0,
        status: 'queued',
        createdAt: Date.now(),
      };

      if (scope) {
        if (typeof scope === 'string') {
          baseItem.chatCode = scope;
        } else if (scope.chatId) {
          baseItem.chatId = scope.chatId;
          baseItem.chatCode = scope.chatId;
        }
        if (scope.groupId) {
          baseItem.groupId = scope.groupId;
        }
        if (scope.pageId) {
          baseItem.pageId = scope.pageId;
        }
      }

      return baseItem;
    },
    createPanel,
    renderQueue,
    saveQueue: saveQueueFn,
    loadQueue: loadQueueFn,
    processQueue,
    stopProcessing,
    syncQueuedItemsToCurrentScope,
    setupPanelControls,
    setupPanelDrag,
    ensureToolbarButton,
    openChatManager,
    isOwnMutation(target) {
      return !!target && (target.closest?.('#pq-panel') || target.closest?.('.pq-toolbar'));
    },
  };

  return provider;
}
