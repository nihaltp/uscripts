import { log } from './logging.js';
import { queueState, resetQueueState } from './state.js';
import { startDomObserver, startUrlWatcher } from './ui.js';
import { getQueueScopeKey } from './storage.js';
import { refreshChatManager } from './chat-manager.js';
import { setupPanelResize } from './resize.js';

export function bootstrapQueueApp(provider) {
  globalThis.aiQueue = queueState;
  log('AI_Queue running', true);

  const storageKey = provider.storageKey;

  const syncFromStorage = () => {
    provider.stopProcessing?.();
    resetQueueState({ includeFailedQueue: !!provider.includeFailedQueue });
    provider.loadQueue?.();
    provider.renderQueue?.();
    provider.ensureToolbarButton?.();
    if (storageKey) {
      refreshChatManager(storageKey);
    }
  };

  queueState.syncFromStorage = syncFromStorage;

  const refreshForCurrentUrl = (previousUrl = location.href, currentUrl = location.href) => {
    const getScope = provider.getCurrentScope;
    const previousScope = typeof getScope === 'function' ? getScope(previousUrl) : null;
    const currentScope = typeof getScope === 'function' ? getScope(currentUrl) : null;
    if (getQueueScopeKey(previousScope) === getQueueScopeKey(currentScope)) return;

    const isNewConversation = (!previousScope || previousScope.pageId) &&
      currentScope && !currentScope.pageId;
    if (queueState.running && queueState.awaitingChatScopeSync && isNewConversation) {
      provider.syncQueuedItemsToCurrentScope?.(currentScope, previousScope);
      queueState.awaitingChatScopeSync = false;
      return;
    }

    provider.stopProcessing?.();
    const input = document.querySelector('#pq-input');
    const addButton = document.querySelector('#pq-add');
    if (input) input.value = '';
    if (addButton) addButton.textContent = 'Add To Queue';

    syncFromStorage();
  };

  syncFromStorage();
  provider.createPanel();
  provider.setupPanelControls?.({
    createItem: provider.createItem,
    renderQueue: provider.renderQueue,
    saveQueue: provider.saveQueue,
    processQueue: provider.processQueue,
    stopProcessing: provider.stopProcessing,
    openChatManager: provider.openChatManager,
  });
  provider.setupPanelDrag?.();
  setupPanelResize();
  provider.renderQueue?.();
  provider.ensureToolbarButton?.();

  if (storageKey) {
    window.addEventListener('storage', (event) => {
      if (event.storageArea !== localStorage) return;
      if (event.key !== storageKey) return;
      const scopeKey = getQueueScopeKey(provider.getCurrentScope?.());
      try {
        const oldBucket = JSON.parse(event.oldValue || '{}').chats?.[scopeKey];
        const newBucket = JSON.parse(event.newValue || '{}').chats?.[scopeKey];
        if (JSON.stringify(oldBucket) === JSON.stringify(newBucket)) return;
      } catch {
        // A malformed or legacy storage event needs a full reload.
      }
      syncFromStorage();
    });
  }

  startDomObserver(
    provider.createPanel,
    () =>
      provider.setupPanelControls?.({
        createItem: provider.createItem,
        renderQueue: provider.renderQueue,
        saveQueue: provider.saveQueue,
        processQueue: provider.processQueue,
        stopProcessing: provider.stopProcessing,
        openChatManager: provider.openChatManager,
      }),
    () => { provider.setupPanelDrag?.(); setupPanelResize(); },
    provider.ensureToolbarButton,
    provider.isOwnMutation
  );
  startUrlWatcher(
    provider.createPanel,
    () =>
      provider.setupPanelControls?.({
        createItem: provider.createItem,
        renderQueue: provider.renderQueue,
        saveQueue: provider.saveQueue,
        processQueue: provider.processQueue,
        stopProcessing: provider.stopProcessing,
        openChatManager: provider.openChatManager,
      }),
    () => { provider.setupPanelDrag?.(); setupPanelResize(); },
    provider.ensureToolbarButton,
    refreshForCurrentUrl
  );
}
