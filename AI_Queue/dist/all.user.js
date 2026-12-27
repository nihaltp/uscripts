// ==UserScript==
// @name         AI Prompt Queue
// @description  A userscript to manage prompt queues for AI chats.
// @author       nihaltp
// @namespace    https://github.com/nihaltp/uscripts
// @supportURL   https://github.com/nihaltp/uscripts/issues/new?template=bug.yml
// @homepageURL  https://github.com/nihaltp/uscripts
// @homepage     https://github.com/nihaltp/uscripts
// @license      MIT
// @match        https://chatgpt.com/*
// @match        https://gemini.google.com/app
// @match        https://gemini.google.com/app/*
// @match        https://notebook.google.com/notebook/*
// @match        https://notebooklm.google.com/notebook/*
// @exclude      https://chatgpt.com/auth/*
// @exclude      https://chatgpt.com/apps/*
// @exclude      https://chatgpt.com/atlas/*
// @exclude      https://chatgpt.com/codex/*
// @exclude      https://chatgpt.com/business/*
// @exclude      https://chatgpt.com/features/*
// @exclude      https://chatgpt.com/learn/*
// @exclude      https://chatgpt.com/parent-resources/*
// @exclude      https://chatgpt.com/plans/*
// @exclude      https://chatgpt.com/use-cases/*
// @exclude      https://chatgpt.com/backend-anon/*
// @exclude      https://chatgpt.com/account-link/*
// @exclude      https://chatgpt.com/gpts/*
// @exclude      https://gemini.google.com/signin/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=chatgpt.com
// @version      0.0.1
// @grant        none
// @downloadURL  https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/all.user.js
// @updateURL    https://raw.githubusercontent.com/nihaltp/uscripts/main/AI_Queue/dist/all.user.js
// @run-at       document-start
// ==/UserScript==
globalThis['__AI_QUEUE_ALL_BUNDLE__'] = true;
document.documentElement?.setAttribute('data-ai-queue-all', 'true');

(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) =>
    function __init() {
      if (err) throw err[0];
      try {
        return (fn && (res = (0, fn[__getOwnPropNames(fn)[0]])((fn = 0))), res);
      } catch (e) {
        throw ((err = [e]), e);
      }
    };
  var __export = (target, all) => {
    for (var name in all) __defProp(target, name, { get: all[name], enumerable: true });
  };

  // AI_Queue/core/state.js
  var state_exports = {};
  __export(state_exports, {
    queueState: () => queueState,
    resetQueueState: () => resetQueueState,
  });
  function resetQueueState({ includeFailedQueue = false } = {}) {
    queueState.queue.length = 0;
    if (includeFailedQueue) {
      queueState.failedQueue.length = 0;
    }
    queueState.running = false;
    queueState.editingId = null;
    queueState.draggedId = null;
    queueState.awaitingChatScopeSync = false;
    queueState.recentErrorIds.clear();
    queueState.currentRetryCount = 0;
  }
  var queueState;
  var init_state = __esm({
    'AI_Queue/core/state.js'() {
      queueState = {
        queue: [],
        failedQueue: [],
        running: false,
        editingId: null,
        draggedId: null,
        awaitingChatScopeSync: false,
        recentErrorIds: /* @__PURE__ */ new Set(),
        currentRetryCount: 0,
      };
    },
  });

  // AI_Queue/core/logging.js
  function isDebugEnabled() {
    return Boolean(globalThis.aiQueueDebug);
  }
  function log(...args) {
    const force = typeof args[args.length - 1] === 'boolean' ? args.pop() : false;
    if (!force && !isDebugEnabled()) return;
    console.log('[AI QUEUE]', ...args);
  }
  function error(...args) {
    console.error('[AI QUEUE]', ...args);
  }
  function formatError(err) {
    if (err instanceof Error) {
      return err.message;
    }
    if (typeof err === 'string') {
      return err;
    }
    if (err && typeof err.message === 'string') {
      return err.message;
    }
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  function throwError(...args) {
    error(...args);
    throw new Error(args.join(' '));
  }
  var init_logging = __esm({
    'AI_Queue/core/logging.js'() {
      window.aiQueueDebug = false;
    },
  });

  // AI_Queue/core/utils.js
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  function isAttached(element) {
    return !!element && document.contains(element);
  }
  function isVisible(element) {
    if (!isAttached(element)) return false;
    if (!(element instanceof HTMLElement)) return false;
    const style = window.getComputedStyle(element);
    if (!style) return false;
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return false;
    }
    const rect = element.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;
    return (
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < window.innerHeight &&
      rect.left < window.innerWidth
    );
  }
  function isActionButtonElement(element) {
    return (
      !!element &&
      element instanceof HTMLElement &&
      element.matches('button, [role="button"], input[type="button"], input[type="submit"]')
    );
  }
  function isOwnMutation(target) {
    return (
      !!target &&
      (target.closest?.('#pq-panel') || target.closest?.('.pq-toolbar') || target.id === 'pq-panel')
    );
  }
  var init_utils = __esm({
    'AI_Queue/core/utils.js'() {},
  });

  // AI_Queue/styles/ui.css
  var ui_default;
  var init_ui = __esm({
    'AI_Queue/styles/ui.css'() {
      ui_default =
        '@keyframes pq-pulse {\n  0% {\n    transform: scale(1);\n    opacity: 1;\n  }\n\n  50% {\n    transform: scale(1.06);\n    opacity: 0.75;\n  }\n\n  100% {\n    transform: scale(1);\n    opacity: 1;\n  }\n}\n\n:root {\n  --pq-ui-bg: #202123;\n  --pq-ui-border: #444;\n  --pq-ui-text: white;\n  --pq-ui-btn-bg: #2a2a2a;\n  --pq-ui-btn-border: #555;\n  --pq-ui-input-bg: #222;\n  --pq-ui-accent: #7dd3fc;\n  --pq-ui-danger: #ff6b6b;\n}\n\n@media (prefers-color-scheme: light) {\n  :root {\n    --pq-ui-bg: #ffffff;\n    --pq-ui-border: #e5e7eb;\n    --pq-ui-text: #111827;\n    --pq-ui-btn-bg: #f3f4f6;\n    --pq-ui-btn-border: #d1d5db;\n    --pq-ui-input-bg: #f9fafb;\n    --pq-ui-accent: #0284c7;\n    --pq-ui-danger: #ef4444;\n  }\n}';
    },
  });

  // AI_Queue/core/dom.js
  var dom_exports = {};
  __export(dom_exports, {
    findRetryButton: () => findRetryButton,
    findStopButton: () => findStopButton,
    getButtonLabel: () => getButtonLabel,
    getComposerEditor: () => getComposerEditor,
    getComposerHost: () => getComposerHost,
    getEditorText: () => getEditorText,
    getSendButton: () => getSendButton,
    hasBusyIndicators: () => hasBusyIndicators,
    hasErrorState: () => hasErrorState,
    isActionButtonVisible: () => isActionButtonVisible,
    isEditableCandidate: () => isEditableCandidate,
    safeClick: () => safeClick,
    scoreEditor: () => scoreEditor,
    throwIfAborted: () => throwIfAborted,
    waitForCondition: () => waitForCondition,
    waitForElement: () => waitForElement,
  });
  function throwIfAborted(signal) {
    if (signal?.aborted) {
      throw signal.reason?.name === 'AbortError'
        ? signal.reason
        : new DOMException('The operation was aborted.', 'AbortError');
    }
  }
  function waitForCondition(
    predicate,
    { signal, timeoutMs = 1e4, intervalMs = 100, description = 'condition' } = {}
  ) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let pollTimer = null;
      let timeoutTimer = null;
      const finish = (settle, result) => {
        if (settled) return;
        settled = true;
        clearTimeout(pollTimer);
        clearTimeout(timeoutTimer);
        signal?.removeEventListener('abort', onAbort);
        settle(result);
      };
      const onAbort = () => {
        try {
          throwIfAborted(signal);
        } catch (err) {
          finish(reject, err);
        }
      };
      const check = async () => {
        if (settled) return;
        try {
          const result = await predicate();
          if (settled) return;
          if (result) {
            finish(resolve, result);
            return;
          }
        } catch (err) {
          if (settled) return;
          if (err?.name === 'AbortError') {
            finish(reject, err);
            return;
          }
          error('waitForCondition check error:', err);
        }
        pollTimer = setTimeout(check, intervalMs);
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) {
        onAbort();
        return;
      }
      if (timeoutMs > 0) {
        timeoutTimer = setTimeout(() => {
          const message = `Timeout waiting for ${description} (${timeoutMs}ms)`;
          error(message);
          finish(reject, new DOMException(message, 'TimeoutError'));
        }, timeoutMs);
      }
      check();
    });
  }
  function waitForElement(getter, options = {}) {
    return waitForCondition(() => getter(), options);
  }
  function safeClick(element, { signal, onSubmitting } = {}) {
    throwIfAborted(signal);
    if (!isAttached(element) || !isVisible(element)) return false;
    element.focus?.({ preventScroll: true });
    throwIfAborted(signal);
    onSubmitting?.();
    throwIfAborted(signal);
    if (typeof element.click === 'function') {
      element.click();
      return true;
    }
    element.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window })
    );
    throwIfAborted(signal);
    element.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, cancelable: true, view: window })
    );
    throwIfAborted(signal);
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
    );
    return true;
  }
  function getEditorText(editor) {
    if (!editor) return '';
    if ('value' in editor) return String(editor.value || '');
    return String(editor.textContent || '');
  }
  function isEditableCandidate(element) {
    if (!element) return false;
    if (!(element instanceof HTMLElement)) return false;
    if (!isAttached(element)) return false;
    if (!isVisible(element)) return false;
    const isTextarea = element instanceof HTMLTextAreaElement;
    const isContentEditable =
      element.isContentEditable || element.getAttribute('contenteditable') === 'true';
    if (!isTextarea && !isContentEditable) return false;
    if (element.matches('button, [role="button"], input[type="button"], input[type="submit"]'))
      return false;
    if (element.disabled || element.getAttribute('aria-disabled') === 'true') return false;
    if (element.closest('#pq-panel')) return false;
    return true;
  }
  function scoreEditor(editor) {
    const rect = editor.getBoundingClientRect();
    let score = rect.top;
    if (editor === document.activeElement) score += 1e3;
    if (editor.matches('textarea')) score += 100;
    if (editor.matches('[contenteditable="true"]')) score += 80;
    if ((editor.getAttribute('role') || '').toLowerCase() === 'textbox') score += 60;
    if (editor.closest('form')) score += 30;
    if (editor.closest('[role="form"]')) score += 20;
    if (rect.bottom > window.innerHeight * 0.5) score += 50;
    return score;
  }
  function getComposerEditor() {
    const activeElement = document.activeElement;
    if (isEditableCandidate(activeElement)) {
      if (isActionButtonElement(activeElement)) return null;
      return activeElement;
    }
    const candidates = [
      ...document.querySelectorAll(
        'textarea:not(#pq-input), [contenteditable="true"][role="textbox"], [contenteditable="true"]'
      ),
    ]
      .filter(isEditableCandidate)
      .sort((left, right) => scoreEditor(right) - scoreEditor(left));
    const editor = candidates[0] || null;
    if (editor && editor.matches('button, [role="button"]')) return null;
    return editor;
  }
  function getComposerHost(editor = getComposerEditor()) {
    if (!editor) return null;
    const host =
      editor.parentElement?.closest(
        'form, [role="form"], [aria-label*="prompt" i], [aria-label*="composer" i], [aria-label*="message" i], [data-testid*="prompt" i], [data-testid*="composer" i]'
      ) ||
      editor.parentElement ||
      null;
    if (!host || host === editor || !host.contains(editor)) return null;
    if (
      host.isContentEditable ||
      host.matches?.(
        '[contenteditable="true"], textarea, input, button, [role="button"], input[type="button"], input[type="submit"]'
      )
    )
      return null;
    return host;
  }
  function getButtonLabel(button) {
    return [button.getAttribute('aria-label'), button.getAttribute('title'), button.textContent]
      .filter(Boolean)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function isActionButtonVisible(button) {
    return isAttached(button) && isVisible(button);
  }
  function getSendButton({ includeDisabled = false } = {}) {
    const host = getComposerHost();
    const selectors = [
      'button[data-testid="send-button"]',
      '[role="button"][data-testid="send-button"]',
      'button[aria-label*="Send" i]',
      'button[title*="Send" i]',
      '[role="button"][aria-label*="Send" i]',
      '[role="button"][title*="Send" i]',
    ];
    const candidates = [];
    for (const selector of selectors) {
      candidates.push(...document.querySelectorAll(selector));
    }
    if (host) {
      candidates.push(...host.querySelectorAll('button, [role="button"]'));
    }
    const button =
      candidates.find((candidate) => {
        if (!candidate || !(candidate instanceof HTMLElement)) return false;
        if (!isActionButtonVisible(candidate)) return false;
        const label = getButtonLabel(candidate);
        const exactSend = candidate.matches('[data-testid="send-button"]');
        const looksLikeSend = /\bsend\b/i.test(label) || /\bsubmit\b/i.test(label);
        if (!exactSend && !looksLikeSend) return false;
        if (!includeDisabled && candidate.disabled) return false;
        return true;
      }) || null;
    if (button) log('send button found', button);
    return button;
  }
  function getGenerationRoots() {
    const roots = [...document.querySelectorAll('main, [role="main"]')];
    if (roots.length === 0) return [document.body];
    const composer = getComposerHost();
    if (composer && !roots.some((root) => root.contains(composer))) roots.push(composer);
    return roots;
  }
  function isGenerationIndicatorVisible(element) {
    if (!isAttached(element) || !(element instanceof HTMLElement)) return false;
    if (element.closest('#pq-panel, .pq-toolbar, nav, aside, [role="navigation"]')) return false;
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0')
      return false;
    return element.getClientRects().length > 0;
  }
  function findStopButton() {
    const selectors = [
      'button[data-testid="stop-button"]',
      '[role="button"][data-testid="stop-button"]',
      'button[aria-label*="Stop" i]',
      'button[title*="Stop" i]',
      '[role="button"][aria-label*="Stop" i]',
      '[role="button"][title*="Stop" i]',
    ];
    const roots = getGenerationRoots();
    for (const selector of selectors) {
      for (const root of roots) {
        const button =
          [...root.querySelectorAll(selector)].find(isGenerationIndicatorVisible) || null;
        if (button) {
          log('stop button found', button);
          return button;
        }
      }
    }
    return null;
  }
  function hasBusyIndicators() {
    const selectors =
      '[data-is-streaming="true"], [data-is-generating="true"], .result-streaming, [aria-busy="true"], [data-loading="true"], [role="progressbar"]';
    return getGenerationRoots().some(
      (root) =>
        (root.matches(selectors) && isGenerationIndicatorVisible(root)) ||
        [...root.querySelectorAll(selectors)].some(isGenerationIndicatorVisible)
    );
  }
  function findRetryButton(promptText = null) {
    const selectors = [
      'button[data-testid="regenerate-thread-error-button"]',
      'button[aria-label*="Retry" i]',
      'button[aria-label*="Regenerate" i]',
      'button[title*="Retry" i]',
      'button[title*="Regenerate" i]',
      'button[data-testid*="retry" i]',
    ];
    for (const selector of selectors) {
      const retryButtons = [...document.querySelectorAll(selector)].filter(isActionButtonVisible);
      for (const button of retryButtons) {
        if (!promptText) {
          log('retry button found (no prompt correlation)', button);
          return button;
        }
        const messageContainer = button.closest('[data-message-author-role="assistant"]');
        if (!messageContainer) continue;
        const previousSibling = messageContainer.previousElementSibling;
        if (!previousSibling) continue;
        const previousText = previousSibling.textContent || '';
        const promptLower = promptText.toLowerCase().trim();
        const previousLower = previousText.toLowerCase();
        if (
          previousLower.includes(promptLower) ||
          promptLower.includes(previousLower.slice(0, 50))
        ) {
          log('retry button found and correlated with prompt', button);
          return button;
        }
      }
    }
    return null;
  }
  function hasErrorState(promptText = null) {
    const errorSelectors = [
      'div.text-token-text-error',
      'div[class*="bg-token-surface-error"]',
      '[role="alert"]',
    ];
    for (const selector of errorSelectors) {
      const errorElements = document.querySelectorAll(selector);
      for (const element of errorElements) {
        if (!isAttached(element) || !isVisible(element)) continue;
        const text = element.textContent || '';
        if (!text.includes('wrong') && !text.includes('error') && !text.includes('Error')) continue;
        if (!promptText) {
          log('error state detected (no prompt correlation)', {
            selector,
            text: text.slice(0, 50),
          });
          return true;
        }
        const messageContainer = element.closest('[data-message-author-role="assistant"]');
        if (!messageContainer) continue;
        const previousSibling = messageContainer.previousElementSibling;
        if (!previousSibling) continue;
        const previousText = previousSibling.textContent || '';
        const promptLower = promptText.toLowerCase().trim();
        const previousLower = previousText.toLowerCase();
        if (
          previousLower.includes(promptLower) ||
          promptLower.includes(previousLower.slice(0, 50))
        ) {
          log('error state detected and correlated with prompt', {
            selector,
            text: text.slice(0, 50),
          });
          return true;
        }
      }
    }
    return false;
  }
  var init_dom = __esm({
    'AI_Queue/core/dom.js'() {
      init_logging();
      init_utils();
    },
  });

  // AI_Queue/core/ui.js
  var ui_exports = {};
  __export(ui_exports, {
    ensurePanelAttached: () => ensurePanelAttached,
    ensureToolbarStyles: () => ensureToolbarStyles,
    forceShowPanel: () => forceShowPanel,
    getPanel: () => getPanel,
    hidePanel: () => hidePanel,
    observeInputBoundary: () => observeInputBoundary,
    patchHistoryMethod: () => patchHistoryMethod,
    repairUi: () => repairUi,
    requestRepair: () => requestRepair,
    showPanel: () => showPanel,
    startDomObserver: () => startDomObserver,
    startUrlWatcher: () => startUrlWatcher,
    updateToolbarButton: () => updateToolbarButton,
  });
  function ensureToolbarStyles() {
    if (document.querySelector('#pq-styles')) return;
    const style = document.createElement('style');
    style.id = 'pq-styles';
    style.textContent = ui_default;
    document.head.appendChild(style);
  }
  function getPanel() {
    return document.querySelector('#pq-panel');
  }
  function forceShowPanel(panel) {
    if (!panel) return;
    panel.hidden = false;
    panel.style.visibility = 'visible';
    panel.style.opacity = '1';
    panel.style.setProperty('display', 'block', 'important');
    panel.style.setProperty('pointer-events', 'auto', 'important');
  }
  function ensurePanelAttached(panel = getPanel()) {
    const currentPanel3 = getPanel() || panel || null;
    if (!currentPanel3) return false;
    const root = document.documentElement || document.body;
    if (!root) return false;
    if (!root.contains(currentPanel3)) {
      root.appendChild(currentPanel3);
    }
    log('attached', root.contains(currentPanel3));
    log('parent node', currentPanel3.parentNode);
    return true;
  }
  function showPanel(createPanel) {
    log('TOGGLE PANEL');
    let panel = getPanel();
    if (!panel) {
      createPanel?.();
      panel = getPanel();
    }
    if (!panel) {
      error('panel missing');
      return;
    }
    const isHidden = panel.hidden || getComputedStyle(panel).display === 'none';
    if (isHidden) {
      if (!ensurePanelAttached(panel)) {
        error('failed to attach panel');
        return;
      }
      panel.hidden = false;
      panel.style.setProperty('display', 'block', 'important');
      panel.style.setProperty('visibility', 'visible', 'important');
      panel.style.setProperty('opacity', '1', 'important');
      panel.style.setProperty('pointer-events', 'auto', 'important');
      panel.style.setProperty('z-index', '2147483647', 'important');
      log('final state', {
        display: getComputedStyle(panel).display,
        visibility: getComputedStyle(panel).visibility,
        rect: panel.getBoundingClientRect(),
      });
      return;
    }
    panel.hidden = true;
    panel.style.setProperty('display', 'none', 'important');
    panel.style.setProperty('pointer-events', 'none', 'important');
    log('panel hidden');
  }
  function hidePanel(panel = getPanel()) {
    if (!panel) return;
    panel.hidden = true;
    panel.style.setProperty('display', 'none', 'important');
    panel.style.setProperty('pointer-events', 'none', 'important');
    log('panel hidden');
  }
  function updateToolbarButton(toolbarButton, queue, running) {
    if (!toolbarButton || !isAttached(toolbarButton)) return;
    const count = queue.length;
    toolbarButton.textContent = count > 0 ? `Queue (${count})` : 'Queue';
    toolbarButton.style.animation = running ? 'pq-pulse 1.2s infinite' : '';
    toolbarButton.style.opacity = running ? '1' : count > 0 ? '1' : '0.8';
  }
  function observeInputBoundary(button) {
    if (!button || button.__pq_boundary_interval) return;
    button.__pq_boundary_interval = setInterval(async () => {
      if (!button.parentElement) return;
      try {
        const dom = await Promise.resolve().then(() => (init_dom(), dom_exports));
        const state = await Promise.resolve().then(() => (init_state(), state_exports));
        const editor = dom.getComposerEditor();
        if (!editor) {
          if (!state.queueState.running) {
            button.style.bottom = '24px';
          }
          return;
        }
        const host = editor.closest('form, [role="form"]') || editor.parentElement;
        if (state.queueState.running) {
          if (host.style.opacity !== '0.001') {
            host.dataset.pqOriginalOpacity = host.style.opacity;
            host.dataset.pqOriginalPointerEvents = host.style.pointerEvents;
            host.style.opacity = '0.001';
            host.style.pointerEvents = 'none';
          }
        } else if (host.style.opacity === '0.001') {
          host.style.opacity = host.dataset.pqOriginalOpacity || '';
          host.style.pointerEvents = host.dataset.pqOriginalPointerEvents || '';
        }
        if (!state.queueState.running) {
          const target = host || editor;
          const rect = target.getBoundingClientRect();
          const buttonRect = button.getBoundingClientRect();
          const windowHeight = window.innerHeight;
          const isOverlappingHorizontally =
            rect.right > buttonRect.left - 16 && rect.left < buttonRect.right + 16;
          if (rect.top > windowHeight / 2 && isOverlappingHorizontally) {
            const distanceToTop = windowHeight - rect.top;
            const newBottom = Math.max(24, distanceToTop + 16);
            button.style.bottom = `${newBottom}px`;
          } else {
            button.style.bottom = '24px';
          }
        }
      } catch (err) {}
    }, 200);
  }
  function repairUi(
    reason = 'repair',
    createPanel,
    setupPanelEvents,
    setupPanelDrag2,
    ensureToolbarButton
  ) {
    if (repairing) return;
    repairing = true;
    try {
      log('repair', reason);
      createPanel?.();
      setupPanelEvents?.();
      setupPanelDrag2?.();
      ensureToolbarButton?.();
    } finally {
      repairing = false;
    }
  }
  function requestRepair(
    reason = 'repair',
    createPanel,
    setupPanelEvents,
    setupPanelDrag2,
    ensureToolbarButton
  ) {
    const now = Date.now();
    const delay = Math.max(0, 2e3 - (now - lastRepairAt));
    if (repairTimer) {
      clearTimeout(repairTimer);
    }
    repairTimer = setTimeout(() => {
      lastRepairAt = Date.now();
      repairUi(reason, createPanel, setupPanelEvents, setupPanelDrag2, ensureToolbarButton);
    }, delay);
  }
  function startDomObserver(
    createPanel,
    setupPanelEvents,
    setupPanelDrag2,
    ensureToolbarButton,
    isOwnMutationOverride
  ) {
    if (mutationObserver) return;
    const target = document.body || document.documentElement;
    if (!target) return;
    mutationObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === 'childList') {
          const hasExternalChange = [...mutation.addedNodes, ...mutation.removedNodes].some(
            (node) => node && !isOwnMutation(node)
          );
          if (hasExternalChange) {
            requestRepair(
              'dom-mutation',
              createPanel,
              setupPanelEvents,
              setupPanelDrag2,
              ensureToolbarButton
            );
            break;
          }
        }
        if (mutation.type === 'attributes') {
          if (!isOwnMutationOverride?.(mutation.target)) {
            requestRepair(
              'attribute-mutation',
              createPanel,
              setupPanelEvents,
              setupPanelDrag2,
              ensureToolbarButton
            );
            break;
          }
        }
      }
    });
    mutationObserver.observe(target, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-busy', 'aria-disabled', 'disabled'],
    });
  }
  function patchHistoryMethod(methodName, callback) {
    const original = history[methodName];
    if (typeof original !== 'function' || original.__pqPatched) return;
    const patched = function (...args) {
      const result = original.apply(this, args);
      callback?.();
      return result;
    };
    patched.__pqPatched = true;
    history[methodName] = patched;
  }
  function startUrlWatcher(
    createPanel,
    setupPanelEvents,
    setupPanelDrag2,
    ensureToolbarButton,
    onUrlChange
  ) {
    const handleUrlChange = (reason, previousUrl, currentUrl) => {
      onUrlChange?.(previousUrl, currentUrl, reason);
      requestRepair(reason, createPanel, setupPanelEvents, setupPanelDrag2, ensureToolbarButton);
    };
    patchHistoryMethod('pushState', () => {
      const previousUrl = lastKnownUrl;
      lastKnownUrl = location.href;
      handleUrlChange('history-pushState', previousUrl, lastKnownUrl);
    });
    patchHistoryMethod('replaceState', () => {
      const previousUrl = lastKnownUrl;
      lastKnownUrl = location.href;
      handleUrlChange('history-replaceState', previousUrl, lastKnownUrl);
    });
    window.addEventListener('popstate', () => {
      const previousUrl = lastKnownUrl;
      lastKnownUrl = location.href;
      handleUrlChange('popstate', previousUrl, lastKnownUrl);
    });
    window.addEventListener('hashchange', () => {
      const previousUrl = lastKnownUrl;
      lastKnownUrl = location.href;
      handleUrlChange('hashchange', previousUrl, lastKnownUrl);
    });
    if (urlWatcher) clearInterval(urlWatcher);
    urlWatcher = setInterval(() => {
      if (location.href !== lastKnownUrl) {
        const previousUrl = lastKnownUrl;
        lastKnownUrl = location.href;
        handleUrlChange('url-change', previousUrl, lastKnownUrl);
      }
    }, 1e3);
  }
  var repairTimer, lastRepairAt, repairing, urlWatcher, lastKnownUrl, mutationObserver;
  var init_ui2 = __esm({
    'AI_Queue/core/ui.js'() {
      init_logging();
      init_utils();
      init_ui();
      repairTimer = null;
      lastRepairAt = 0;
      repairing = false;
      urlWatcher = null;
      lastKnownUrl = location.href;
      mutationObserver = null;
    },
  });

  // AI_Queue/providers/provider-base.js
  init_state();

  // AI_Queue/core/panel.js
  init_ui2();
  init_logging();

  // AI_Queue/core/help-modal.js
  function showHelpModal() {
    const overlay = document.createElement('div');
    Object.assign(overlay.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: '100vw',
      height: '100vh',
      background: 'rgba(0, 0, 0, 0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: '10002',
    });
    const modal = document.createElement('div');
    Object.assign(modal.style, {
      background: 'var(--pq-ui-bg)',
      color: 'var(--pq-ui-text)',
      padding: '20px',
      borderRadius: '8px',
      border: '1px solid var(--pq-ui-border)',
      boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
      maxWidth: '400px',
      width: '90%',
      fontFamily: 'sans-serif',
    });
    modal.innerHTML = `
    <h3 style="margin-top: 0; margin-bottom: 15px;">How to use AI Queue</h3>
    <ul style="padding-left: 20px; line-height: 1.6; font-size: 14px; margin-bottom: 15px;">
      <li>Type your prompt in the text area.</li>
      <li>Press <strong>Ctrl + Enter</strong> to add prompt to queue.</li>
      <li>Press <strong>Shift + Enter</strong> for next line.</li>
      <li>Click <strong>'Add To Queue'</strong> as an alternative.</li>
      <li>Add as many prompts as you like.</li>
      <li>Click <strong>'Start Queue'</strong> to process them automatically.</li>
      <li>Right Click and hold Prompt Queue window to move it around.</li>
    </ul>
    <p style="font-size: 13px; opacity: 0.9; margin-bottom: 15px;">The script will wait for the AI to finish each response before sending the next one.</p>
    <div style="text-align: right;">
      <button id="pq-info-close" style="
        padding: 6px 12px;
        border-radius: 4px;
        border: 1px solid var(--pq-ui-btn-border);
        background: var(--pq-ui-btn-bg);
        color: var(--pq-ui-text);
        cursor: pointer;
      ">Close</button>
    </div>
  `;
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    overlay.querySelector('#pq-info-close').addEventListener('click', () => {
      document.body.removeChild(overlay);
    });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        document.body.removeChild(overlay);
      }
    });
  }

  // AI_Queue/core/settings.js
  init_logging();
  var STORAGE_KEY = 'pq-settings';
  var DEFAULT_SETTINGS = {
    waitForResponse: true,
    autoRetryEnabled: true,
    maxRetries: 1,
    retryLimitAction: 'stop',
    // 'stop' or 'continue'
  };
  function loadSettings() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) {
        return { ...DEFAULT_SETTINGS };
      }
      const parsed = JSON.parse(stored);
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
      };
    } catch (err) {
      error('Failed to load settings:', err);
      return { ...DEFAULT_SETTINGS };
    }
  }
  function saveSettings(settings) {
    try {
      const normalized = {
        ...DEFAULT_SETTINGS,
        ...settings,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      log('Settings saved:', normalized);
    } catch (err) {
      error('Failed to save settings:', err);
    }
  }
  function getSettings() {
    return loadSettings();
  }

  // AI_Queue/styles/settings.css
  var settings_default =
    "#pq-settings-dialog {\n  --pq-settings-muted: color-mix(in srgb, var(--pq-ui-text) 76%, var(--pq-ui-bg));\n  box-sizing: border-box;\n  width: min(480px, calc(100vw - 32px));\n  max-width: none;\n  max-height: calc(100dvh - 32px);\n  margin: auto;\n  padding: 0;\n  border: 1px solid var(--pq-ui-border);\n  border-radius: 16px;\n  background: var(--pq-ui-bg);\n  color: var(--pq-ui-text);\n  box-shadow: 0 20px 60px rgb(0 0 0 / 35%);\n  font: 14px/1.5 ui-sans-serif, system-ui, sans-serif;\n  text-align: left;\n  overflow: hidden;\n  color-scheme: dark;\n  caret-color: var(--pq-ui-accent);\n  accent-color: var(--pq-ui-accent);\n}\n\n#pq-settings-dialog[open] {\n  display: grid;\n  grid-template-rows: auto minmax(0, 1fr) auto;\n}\n\n#pq-settings-dialog::backdrop {\n  background: rgb(0 0 0 / 60%);\n}\n\n#pq-settings-dialog *,\n#pq-settings-dialog *::before,\n#pq-settings-dialog *::after {\n  box-sizing: border-box;\n}\n\n#pq-settings-dialog [hidden] {\n  display: none !important;\n}\n\n#pq-settings-dialog .pq-settings-header {\n  padding: 24px 24px 20px;\n  border-bottom: 1px solid var(--pq-ui-border);\n}\n\n#pq-settings-dialog h2 {\n  margin: 0 0 4px;\n  color: inherit;\n  font: inherit;\n  font-size: 20px;\n  font-weight: 650;\n  line-height: 1.3;\n}\n\n#pq-settings-dialog p {\n  margin: 0;\n}\n\n#pq-settings-dialog #pq-settings-description,\n#pq-settings-dialog .pq-settings-hint {\n  display: block;\n  color: var(--pq-settings-muted);\n  font-size: 13px;\n  font-weight: 400;\n  line-height: 1.5;\n}\n\n#pq-settings-dialog .pq-settings-body {\n  min-height: 0;\n  margin: 0;\n  padding: 0 24px 24px;\n  overflow-y: auto;\n  overscroll-behavior: contain;\n  scrollbar-width: thin;\n  scrollbar-color: var(--pq-ui-btn-border) var(--pq-ui-bg);\n}\n\n#pq-settings-dialog .pq-settings-switch-row {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 24px;\n  min-height: 88px;\n  padding: 20px 0;\n  cursor: pointer;\n}\n\n#pq-settings-dialog .pq-settings-copy {\n  display: block;\n  min-width: 0;\n}\n\n#pq-settings-dialog .pq-settings-label {\n  display: block;\n  margin: 0 0 4px;\n  font-size: 14px;\n  font-weight: 600;\n}\n\n#pq-settings-dialog .pq-settings-retry-row {\n  border-top: 1px solid var(--pq-ui-border);\n}\n\n#pq-settings-dialog .pq-settings-switch-control {\n  display: flex;\n  flex: 0 0 48px;\n  flex-direction: column;\n  align-items: center;\n  gap: 4px;\n}\n\n#pq-settings-dialog .pq-settings-switch {\n  position: relative;\n  display: block;\n  width: 48px;\n  height: 28px;\n}\n\n#pq-settings-dialog .pq-settings-switch input {\n  position: absolute;\n  z-index: 1;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  margin: 0;\n  opacity: 0;\n  cursor: pointer;\n}\n\n#pq-settings-dialog .pq-settings-track {\n  position: absolute;\n  inset: 0;\n  border: 1px solid color-mix(in srgb, var(--pq-ui-text) 50%, var(--pq-ui-bg));\n  border-radius: 999px;\n  background: var(--pq-ui-btn-bg);\n  transition: background-color 140ms ease-out, border-color 140ms ease-out;\n}\n\n#pq-settings-dialog .pq-settings-track::after {\n  position: absolute;\n  top: 3px;\n  left: 3px;\n  width: 20px;\n  height: 20px;\n  border-radius: 50%;\n  background: var(--pq-ui-text);\n  content: '';\n  transition: transform 140ms ease-out, background-color 140ms ease-out;\n}\n\n#pq-settings-dialog .pq-settings-switch input:checked + .pq-settings-track {\n  border-color: var(--pq-ui-accent);\n  background: var(--pq-ui-accent);\n}\n\n#pq-settings-dialog .pq-settings-switch input:checked + .pq-settings-track::after {\n  background: var(--pq-ui-bg);\n  transform: translateX(20px);\n}\n\n#pq-settings-dialog .pq-settings-switch input:focus-visible + .pq-settings-track,\n#pq-settings-dialog :is(button, select, input[type='number']):focus-visible {\n  outline: 2px solid var(--pq-ui-accent);\n  outline-offset: 3px;\n}\n\n#pq-settings-dialog .pq-settings-switch-state {\n  color: var(--pq-settings-muted);\n  font-size: 12px;\n  line-height: 1.25;\n}\n\n#pq-settings-dialog .pq-settings-notice {\n  margin: -4px 0 20px;\n  color: var(--pq-ui-text);\n  font-size: 13px;\n  line-height: 1.5;\n}\n\n#pq-settings-dialog .pq-settings-retry-options {\n  min-width: 0;\n  margin: 0;\n  padding: 0;\n  border: 0;\n}\n\n#pq-settings-dialog .pq-settings-retry-options:disabled {\n  opacity: 0.5;\n}\n\n#pq-settings-dialog .pq-settings-number-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 20px;\n  margin-bottom: 20px;\n}\n\n#pq-settings-dialog :is(input[type='number'], select) {\n  min-height: 44px;\n  margin: 0;\n  padding: 10px 12px;\n  border: 1px solid var(--pq-ui-btn-border);\n  border-radius: 8px;\n  background: var(--pq-ui-input-bg);\n  color: var(--pq-ui-text);\n  font: inherit;\n}\n\n#pq-settings-dialog input[type='number'] {\n  flex: 0 0 76px;\n  width: 76px;\n  font-variant-numeric: tabular-nums;\n}\n\n#pq-settings-dialog select {\n  display: block;\n  width: 100%;\n  cursor: pointer;\n}\n\n#pq-settings-dialog :disabled:is(select, input) {\n  cursor: not-allowed;\n}\n\n#pq-settings-dialog #pq-setting-action-description {\n  margin-top: 8px;\n}\n\n#pq-settings-dialog .pq-settings-retry-note {\n  margin-top: 12px;\n}\n\n#pq-settings-dialog .pq-settings-footer {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 16px;\n  padding: 16px 24px;\n  border-top: 1px solid var(--pq-ui-border);\n}\n\n#pq-settings-dialog button {\n  min-width: 76px;\n  min-height: 44px;\n  margin: 0;\n  padding: 10px 20px;\n  border: 1px solid var(--pq-ui-btn-border);\n  border-radius: 8px;\n  background: var(--pq-ui-btn-bg);\n  color: var(--pq-ui-text);\n  font: inherit;\n  font-weight: 600;\n  cursor: pointer;\n}\n\n#pq-settings-dialog button:hover {\n  border-color: var(--pq-ui-accent);\n}\n\n#pq-settings-dialog ::selection {\n  background: var(--pq-ui-accent);\n  color: var(--pq-ui-bg);\n}\n\n#pq-settings-dialog .pq-settings-sr-only {\n  position: absolute;\n  width: 1px;\n  height: 1px;\n  padding: 0;\n  overflow: hidden;\n  clip-path: inset(50%);\n  white-space: nowrap;\n}\n\n@media (prefers-color-scheme: light) {\n  #pq-settings-dialog {\n    color-scheme: light;\n  }\n}\n\n@media (max-width: 400px) {\n  #pq-settings-dialog .pq-settings-header {\n    padding: 20px 20px 16px;\n  }\n\n  #pq-settings-dialog .pq-settings-body {\n    padding: 0 20px 20px;\n  }\n\n  #pq-settings-dialog .pq-settings-footer {\n    padding: 12px 20px;\n  }\n}\n\n@media (prefers-reduced-motion: reduce) {\n  #pq-settings-dialog .pq-settings-track,\n  #pq-settings-dialog .pq-settings-track::after {\n    transition: none;\n  }\n}\n\n@media (forced-colors: active) {\n  #pq-settings-dialog .pq-settings-track {\n    border-color: ButtonText;\n    background: Canvas;\n  }\n\n  #pq-settings-dialog .pq-settings-track::after {\n    background: ButtonText;\n  }\n\n  #pq-settings-dialog .pq-settings-switch input:checked + .pq-settings-track {\n    background: Highlight;\n  }\n\n  #pq-settings-dialog .pq-settings-switch input:checked + .pq-settings-track::after {\n    background: HighlightText;\n  }\n}\n";

  // AI_Queue/core/settings-modal.js
  function showSettingsModal() {
    const existing = document.querySelector('#pq-settings-dialog');
    if (existing) {
      existing.focus();
      return;
    }
    if (!document.querySelector('#pq-settings-styles')) {
      const style = document.createElement('style');
      style.id = 'pq-settings-styles';
      style.textContent = settings_default;
      document.head.appendChild(style);
    }
    const settings = loadSettings();
    const opener = document.activeElement;
    const dialog = document.createElement('dialog');
    dialog.id = 'pq-settings-dialog';
    dialog.setAttribute('aria-labelledby', 'pq-settings-title');
    dialog.setAttribute('aria-describedby', 'pq-settings-description');
    dialog.innerHTML = `
    <header class="pq-settings-header">
      <h2 id="pq-settings-title">Queue settings</h2>
      <p id="pq-settings-description">Applies to all conversations on this site.</p>
    </header>
    <form class="pq-settings-body">
      <label class="pq-settings-switch-row">
        <span class="pq-settings-copy">
          <span class="pq-settings-label" id="pq-setting-wait-label">Wait for AI responses</span>
          <span class="pq-settings-hint" id="pq-setting-wait-description">Send the next prompt only after the current response finishes.</span>
        </span>
        <span class="pq-settings-switch-control">
          <span class="pq-settings-switch">
            <input id="pq-setting-wait-for-response" type="checkbox" role="switch"
              aria-labelledby="pq-setting-wait-label"
              aria-describedby="pq-setting-wait-description pq-setting-wait-warning">
            <span class="pq-settings-track" aria-hidden="true"></span>
          </span>
          <span class="pq-settings-switch-state" aria-hidden="true"></span>
        </span>
      </label>
      <p id="pq-setting-wait-warning" class="pq-settings-notice" hidden>Sends will be attempted immediately. The client may still block them while a response is running.</p>
      <label class="pq-settings-switch-row pq-settings-retry-row">
        <span class="pq-settings-copy">
          <span class="pq-settings-label" id="pq-setting-retry-label">Retry failed prompts</span>
          <span class="pq-settings-hint" id="pq-setting-retry-description">Try again automatically when a prompt or response fails.</span>
        </span>
        <span class="pq-settings-switch-control">
          <span class="pq-settings-switch">
            <input id="pq-setting-auto-retry" type="checkbox" role="switch"
              aria-labelledby="pq-setting-retry-label" aria-describedby="pq-setting-retry-description">
            <span class="pq-settings-track" aria-hidden="true"></span>
          </span>
          <span class="pq-settings-switch-state" aria-hidden="true"></span>
        </span>
      </label>
      <fieldset class="pq-settings-retry-options">
        <legend class="pq-settings-sr-only">Retry options</legend>
        <div class="pq-settings-number-row">
          <label class="pq-settings-copy" for="pq-setting-max-retries">
            <span class="pq-settings-label" id="pq-setting-attempts-label">Retry attempts</span>
            <span class="pq-settings-hint" id="pq-setting-attempts-description">Per prompt, from 0 to 10. Set 0 for no retries.</span>
          </label>
          <input id="pq-setting-max-retries" type="number" min="0" max="10" step="1"
            inputmode="numeric" aria-labelledby="pq-setting-attempts-label"
            aria-describedby="pq-setting-attempts-description">
        </div>
        <label class="pq-settings-label" for="pq-setting-retry-action">If retries still fail</label>
        <select id="pq-setting-retry-action" aria-describedby="pq-setting-action-description">
          <option value="stop">Stop the queue</option>
          <option value="continue">Send next prompt; requeue failed</option>
        </select>
        <p class="pq-settings-hint" id="pq-setting-action-description"></p>
      </fieldset>
      <p class="pq-settings-hint pq-settings-retry-note" id="pq-setting-retry-note" role="status" hidden></p>
    </form>
    <footer class="pq-settings-footer">
      <span class="pq-settings-hint">Changes save automatically.</span>
      <button id="pq-settings-close" type="button">Done</button>
    </footer>
  `;
    const form = dialog.querySelector('form');
    const waitInput = dialog.querySelector('#pq-setting-wait-for-response');
    const retryInput = dialog.querySelector('#pq-setting-auto-retry');
    const attemptsInput = dialog.querySelector('#pq-setting-max-retries');
    const actionInput = dialog.querySelector('#pq-setting-retry-action');
    const retryOptions = dialog.querySelector('fieldset');
    const retryNote = dialog.querySelector('#pq-setting-retry-note');
    waitInput.checked = settings.waitForResponse;
    retryInput.checked = settings.autoRetryEnabled;
    attemptsInput.value = settings.maxRetries;
    actionInput.value = settings.retryLimitAction;
    const updateControls = () => {
      for (const input of [waitInput, retryInput]) {
        input
          .closest('.pq-settings-switch-control')
          .querySelector('.pq-settings-switch-state').textContent = input.checked ? 'On' : 'Off';
      }
      dialog.querySelector('#pq-setting-wait-warning').hidden = waitInput.checked;
      retryOptions.disabled = !retryInput.checked;
      retryNote.hidden = retryInput.checked && Number(attemptsInput.value) > 0;
      retryNote.textContent = retryInput.checked
        ? 'No retries will run while retry attempts is set to 0.'
        : 'Turn on retries to change these options.';
      dialog.querySelector('#pq-setting-action-description').textContent =
        actionInput.value === 'continue'
          ? 'Move the failed prompt to the end of the queue, then try the next one.'
          : 'Stop sending prompts so you can review the error.';
    };
    form.addEventListener('submit', (event) => event.preventDefault());
    attemptsInput.addEventListener('input', () => {
      if (attemptsInput.value === '' || !attemptsInput.validity.valid) return;
      settings.maxRetries = attemptsInput.valueAsNumber;
      saveSettings(settings);
      updateControls();
    });
    form.addEventListener('change', () => {
      const attempts = attemptsInput.valueAsNumber;
      attemptsInput.value = Number.isFinite(attempts)
        ? Math.max(0, Math.min(10, Math.trunc(attempts)))
        : settings.maxRetries;
      Object.assign(settings, {
        waitForResponse: waitInput.checked,
        autoRetryEnabled: retryInput.checked,
        maxRetries: Number(attemptsInput.value),
        retryLimitAction: actionInput.value,
      });
      saveSettings(settings);
      updateControls();
    });
    updateControls();
    dialog.querySelector('#pq-settings-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      ) {
        dialog.close();
      }
    });
    dialog.addEventListener(
      'close',
      () => {
        dialog.remove();
        if (opener?.isConnected) opener.focus({ preventScroll: true });
      },
      { once: true }
    );
    (document.documentElement || document.body).appendChild(dialog);
    dialog.showModal();
  }

  // AI_Queue/core/panel.js
  function createBasePanel(titleText, includeFailedList = false) {
    log('createBasePanel called');
    let panel = document.querySelector('#pq-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'pq-panel';
      Object.assign(panel.style, {
        position: 'fixed',
        top: '80px',
        left: '24px',
        bottom: 'auto',
        right: 'auto',
        width: '320px',
        maxWidth: 'calc(100vw - 48px)',
        boxSizing: 'border-box',
        minHeight: '200px',
        maxHeight: '70vh',
        overflowX: 'hidden',
        overflowY: 'auto',
        resize: 'both',
        background: 'var(--pq-ui-bg)',
        color: 'var(--pq-ui-text)',
        border: '1px solid var(--pq-ui-border)',
        borderRadius: '16px',
        padding: '12px',
        zIndex: '2147483647',
        boxShadow: '0 10px 40px rgba(0,0,0,0.6)',
        display: 'none',
        transform: 'none',
      });
      const title = document.createElement('div');
      title.style.display = 'flex';
      title.style.alignItems = 'center';
      title.style.justifyContent = 'space-between';
      title.style.gap = '12px';
      title.style.fontSize = '18px';
      title.style.fontWeight = 'bold';
      title.style.marginBottom = '10px';
      const titleLabel = document.createElement('span');
      titleLabel.textContent = titleText;
      const rightControls = document.createElement('div');
      rightControls.style.display = 'flex';
      rightControls.style.gap = '8px';
      const infoBtn = document.createElement('button');
      infoBtn.id = 'pq-info';
      infoBtn.type = 'button';
      infoBtn.textContent = 'i';
      infoBtn.title = 'Help';
      Object.assign(infoBtn.style, {
        width: '24px',
        height: '24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '50%',
        border: '1px solid var(--pq-ui-btn-border)',
        background: 'var(--pq-ui-btn-bg)',
        color: 'var(--pq-ui-text)',
        cursor: 'pointer',
        fontFamily: 'serif',
        fontStyle: 'italic',
        fontWeight: 'bold',
        fontSize: '14px',
        padding: '0',
      });
      infoBtn.addEventListener('click', () => {
        showHelpModal();
      });
      const settingsBtn = document.createElement('button');
      settingsBtn.id = 'pq-settings';
      settingsBtn.type = 'button';
      settingsBtn.textContent = '\u2699';
      settingsBtn.title = 'Settings';
      Object.assign(settingsBtn.style, {
        width: '24px',
        height: '24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '50%',
        border: '1px solid var(--pq-ui-btn-border)',
        background: 'var(--pq-ui-btn-bg)',
        color: 'var(--pq-ui-text)',
        cursor: 'pointer',
        fontSize: '14px',
        padding: '0',
      });
      settingsBtn.addEventListener('click', () => {
        showSettingsModal();
      });
      const closeBtn = document.createElement('button');
      closeBtn.id = 'pq-close';
      closeBtn.type = 'button';
      closeBtn.textContent = 'Close';
      Object.assign(closeBtn.style, {
        padding: '4px 10px',
        borderRadius: '9999px',
        border: '1px solid var(--pq-ui-btn-border)',
        background: 'var(--pq-ui-btn-bg)',
        color: 'var(--pq-ui-text)',
        cursor: 'pointer',
      });
      closeBtn.addEventListener('click', () => hidePanel(panel));
      rightControls.appendChild(infoBtn);
      rightControls.appendChild(settingsBtn);
      rightControls.appendChild(closeBtn);
      title.appendChild(titleLabel);
      title.appendChild(rightControls);
      const textarea = document.createElement('textarea');
      textarea.id = 'pq-input';
      textarea.placeholder = 'Enter prompt...';
      Object.assign(textarea.style, {
        width: '100%',
        height: '80px',
        resize: 'vertical',
        color: 'var(--pq-ui-text)',
        background: 'var(--pq-ui-input-bg)',
        border: '1px solid var(--pq-ui-border)',
        borderRadius: '6px',
        padding: '8px',
        boxSizing: 'border-box',
      });
      const btnStyle = {
        marginTop: '10px',
        width: '100%',
        padding: '8px',
        borderRadius: '6px',
        border: '1px solid var(--pq-ui-btn-border)',
        background: 'var(--pq-ui-btn-bg)',
        color: 'var(--pq-ui-text)',
        cursor: 'pointer',
      };
      const addBtn = document.createElement('button');
      addBtn.id = 'pq-add';
      Object.assign(addBtn.style, btnStyle);
      addBtn.textContent = 'Add To Queue';
      const manageChatsBtn = document.createElement('button');
      manageChatsBtn.id = 'pq-manage-chats';
      Object.assign(manageChatsBtn.style, btnStyle);
      manageChatsBtn.textContent = 'Manage Chat Prompts';
      const startBtn = document.createElement('button');
      startBtn.id = 'pq-start';
      Object.assign(startBtn.style, btnStyle);
      startBtn.textContent = 'Start Queue';
      const status = document.createElement('div');
      status.id = 'pq-status';
      status.style.marginTop = '10px';
      status.textContent = 'Idle';
      const list = document.createElement('ol');
      list.id = 'pq-list';
      list.style.marginTop = '10px';
      list.style.paddingLeft = '20px';
      panel.appendChild(title);
      panel.appendChild(textarea);
      panel.appendChild(addBtn);
      panel.appendChild(manageChatsBtn);
      panel.appendChild(startBtn);
      panel.appendChild(status);
      panel.appendChild(list);
      if (includeFailedList) {
        const failedTitle = document.createElement('div');
        failedTitle.id = 'pq-failed-title';
        failedTitle.style.marginTop = '12px';
        failedTitle.style.fontSize = '13px';
        failedTitle.style.opacity = '0.8';
        failedTitle.textContent = 'Failed Prompts';
        const failedList = document.createElement('ol');
        failedList.id = 'pq-failed-list';
        failedList.style.marginTop = '6px';
        failedList.style.paddingLeft = '20px';
        panel.appendChild(failedTitle);
        panel.appendChild(failedList);
      }
      const root = document.documentElement || document.body;
      if (root) {
        root.appendChild(panel);
      }
    } else {
      ensurePanelAttached(panel);
    }
    log('createBasePanel panel', panel);
    setTimeout(() => {
      log('panel element', panel);
      log('computed display', getComputedStyle(panel).display);
      log('computed visibility', getComputedStyle(panel).visibility);
      log('rect', panel.getBoundingClientRect());
      log('parent', panel.parentElement);
    }, 0);
    return panel;
  }

  // AI_Queue/core/queue-ui.js
  init_logging();

  // AI_Queue/core/queue.js
  init_logging();
  function deleteQueueItem(id, queue, renderQueue, saveQueue2) {
    const index = queue.findIndex((item) => item.id === id);
    if (index === -1) {
      log('Item to delete not found in queue:', id);
      return;
    }
    queue.splice(index, 1);
    renderQueue();
    saveQueue2?.();
  }
  function editQueueItem(id, queue, updateUI) {
    const item = queue.find((item2) => item2.id === id);
    if (!item) {
      log('Item to edit not found in queue:', id);
      return;
    }
    updateUI(id, item.prompt);
  }
  function moveQueueItem(fromId, toId, queue, renderQueue, saveQueue2) {
    const fromIndex = queue.findIndex((item) => item.id === fromId);
    const toIndex = queue.findIndex((item) => item.id === toId);
    if (fromIndex === -1 || toIndex === -1) return;
    const [movedItem] = queue.splice(fromIndex, 1);
    queue.splice(toIndex, 0, movedItem);
    renderQueue();
    saveQueue2?.();
  }
  function setStatus(panel, text) {
    if (!panel) return;
    const status = panel.querySelector('#pq-status');
    if (status) {
      status.textContent = text;
    }
  }

  // AI_Queue/core/queue-ui.js
  init_state();
  function createQueueItemElement(item, { renderQueue, saveQueue: saveQueue2 }) {
    const li = document.createElement('li');
    li.style.marginBottom = '10px';
    li.draggable = false;
    li.style.border = '1px solid var(--pq-ui-btn-border)';
    li.style.borderRadius = '8px';
    li.style.padding = '8px';
    li.style.background = 'var(--pq-ui-btn-bg)';
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.gap = '6px';
    row.style.alignItems = 'flex-start';
    const text = document.createElement('div');
    text.textContent = item.prompt;
    text.style.flex = '1';
    text.style.wordBreak = 'break-word';
    text.style.whiteSpace = 'pre-wrap';
    text.style.fontSize = '14px';
    const iconBtnStyle = {
      cursor: 'pointer',
      display: 'none',
      background: 'var(--pq-ui-btn-bg)',
      border: '1px solid var(--pq-ui-btn-border)',
      borderRadius: '4px',
      padding: '2px 6px',
      fontSize: '12px',
    };
    const editBtn = document.createElement('button');
    editBtn.textContent = '\u{1F589}';
    editBtn.title = 'Edit';
    Object.assign(editBtn.style, iconBtnStyle, { color: 'var(--pq-ui-accent)' });
    const sendBtn = document.createElement('button');
    sendBtn.textContent = '\u27A4';
    sendBtn.title = 'Send';
    Object.assign(sendBtn.style, iconBtnStyle, { color: 'var(--pq-ui-accent)' });
    const deleteBtn = document.createElement('button');
    deleteBtn.textContent = '\u2715';
    deleteBtn.title = 'Delete';
    Object.assign(deleteBtn.style, iconBtnStyle, { color: 'var(--pq-ui-danger)' });
    row.appendChild(text);
    row.appendChild(editBtn);
    row.appendChild(sendBtn);
    row.appendChild(deleteBtn);
    const dragHandle = document.createElement('span');
    dragHandle.textContent = '\u2630';
    dragHandle.title = 'Drag to reorder';
    dragHandle.style.cursor = 'grab';
    dragHandle.style.userSelect = 'none';
    dragHandle.style.alignSelf = 'center';
    dragHandle.style.marginLeft = '6px';
    dragHandle.style.display = 'none';
    dragHandle.addEventListener('dragstart', (e) => {
      queueState.draggedId = item.id;
      try {
        e.dataTransfer.setData('text/plain', item.id);
        e.dataTransfer.effectAllowed = 'move';
      } catch (err) {
        error('Drag start dataTransfer error:', err);
      }
      li.style.opacity = '0.6';
    });
    dragHandle.addEventListener('dragend', () => {
      queueState.draggedId = null;
      li.style.opacity = '';
    });
    row.appendChild(dragHandle);
    li.appendChild(row);
    li.addEventListener('mouseenter', () => {
      editBtn.style.display = 'inline-block';
      sendBtn.style.display = 'inline-block';
      deleteBtn.style.display = 'inline-block';
      dragHandle.style.display = 'inline-block';
    });
    li.addEventListener('mouseleave', () => {
      if (queueState.editingId === item.id) return;
      editBtn.style.display = 'none';
      sendBtn.style.display = 'none';
      deleteBtn.style.display = 'none';
      if (queueState.draggedId === item.id) return;
      dragHandle.style.display = 'none';
    });
    li.addEventListener('dragover', (e) => {
      e.preventDefault();
      try {
        e.dataTransfer.dropEffect = 'move';
      } catch (err) {
        error('Drag over dataTransfer error:', err);
      }
      li.style.borderTop = '2px solid var(--pq-ui-accent)';
    });
    li.addEventListener('dragleave', () => {
      li.style.borderTop = '';
    });
    li.addEventListener('drop', (e) => {
      e.preventDefault();
      li.style.borderTop = '';
      const draggedId =
        queueState.draggedId ||
        (e.dataTransfer && e.dataTransfer.getData && e.dataTransfer.getData('text/plain'));
      if (draggedId && draggedId !== item.id) {
        moveQueueItem(draggedId, item.id, queueState.queue, renderQueue, saveQueue2);
      }
    });
    return { li, text, editBtn, sendBtn, deleteBtn };
  }

  // AI_Queue/core/storage.js
  init_logging();
  var GLOBAL_CHAT_KEY = '__global__';
  var DEFAULT_ITEM_STATUS = 'queued';
  var DEFAULT_FAILED_STATUS = 'failed';
  function toChatCode(value) {
    if (typeof value !== 'string') return null;
    const normalized = value.trim();
    return normalized ? normalized : null;
  }
  function resolveScope(currentScope = null) {
    if (typeof currentScope === 'string') {
      return {
        chatId: toChatCode(currentScope),
        pageId: null,
      };
    }
    if (!currentScope || typeof currentScope !== 'object') {
      return {
        chatId: null,
        pageId: null,
      };
    }
    const chatId = toChatCode(currentScope.chatId || currentScope.chatCode || null);
    const groupId = toChatCode(currentScope.groupId || null);
    const pageId = toChatCode(currentScope.pageId);
    return {
      chatId,
      groupId,
      pageId,
    };
  }
  function getQueueScopeKey(currentScope = null) {
    const scope = resolveScope(currentScope);
    return scope.chatId || scope.pageId || scope.groupId || GLOBAL_CHAT_KEY;
  }
  function hasItemScope(item) {
    return !!(item?.chatId || item?.chatCode || item?.pageId || item?.groupId);
  }
  function applyScopeToQueuedItems(queue, failedQueue, currentScope = null, previousScope = null) {
    const scope = resolveScope(currentScope);
    if (!scope.chatId && !scope.pageId && !scope.groupId) return false;
    let updated = false;
    const applyScope = (item) => {
      if (!item) return;
      const isDraftItem = previousScope?.pageId && item.pageId === previousScope.pageId;
      if (hasItemScope(item) && !isDraftItem) return;
      if (scope.chatId) {
        item.chatId = scope.chatId;
        item.chatCode = scope.chatId;
      }
      if (scope.pageId) {
        item.pageId = scope.pageId;
      } else {
        delete item.pageId;
      }
      if (scope.groupId) {
        item.groupId = scope.groupId;
      }
      updated = true;
    };
    (queue || []).forEach(applyScope);
    if (Array.isArray(failedQueue)) {
      failedQueue.forEach(applyScope);
    }
    return updated;
  }
  function toChatKey(value) {
    return toChatCode(value) || GLOBAL_CHAT_KEY;
  }
  function generateId() {
    if (globalThis.crypto?.randomUUID) {
      return globalThis.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
  function toCreatedAt(value) {
    const timestamp = Number(value);
    return Number.isFinite(timestamp) ? timestamp : Date.now();
  }
  function sanitizeItem(item, defaultStatus = DEFAULT_ITEM_STATUS) {
    if (!item || typeof item.prompt !== 'string') return null;
    const chatId = toChatCode(item.chatId || item.chatCode || null);
    const groupId = toChatCode(item.groupId || null);
    const pageId = toChatCode(item.pageId);
    const normalized = {
      id: typeof item.id === 'string' && item.id ? item.id : generateId(),
      prompt: item.prompt,
      attempts: Number.isFinite(Number(item.attempts)) ? Number(item.attempts) : 0,
      status:
        typeof item.status === 'string' && item.status.trim() ? item.status.trim() : defaultStatus,
      createdAt: toCreatedAt(item.createdAt),
    };
    if (chatId) {
      normalized.chatId = chatId;
      normalized.chatCode = chatId;
    }
    if (groupId) {
      normalized.groupId = groupId;
    }
    if (pageId) {
      normalized.pageId = pageId;
    }
    return normalized;
  }
  function sanitizeItems(items, defaultStatus = DEFAULT_ITEM_STATUS) {
    if (!Array.isArray(items)) return [];
    return items.map((item) => sanitizeItem(item, defaultStatus)).filter(Boolean);
  }
  function emptyChats() {
    return {};
  }
  function sanitizeChatBuckets(chats) {
    const normalized = emptyChats();
    if (!chats || typeof chats !== 'object' || Array.isArray(chats)) {
      return normalized;
    }
    for (const [chatKey, bucket] of Object.entries(chats)) {
      normalized[toChatKey(chatKey)] = {
        items: sanitizeItems(bucket?.items, DEFAULT_ITEM_STATUS),
        failedItems: sanitizeItems(bucket?.failedItems, DEFAULT_FAILED_STATUS),
      };
    }
    return normalized;
  }
  function migrateChatBuckets(buckets) {
    const chats = emptyChats();
    const seen = /* @__PURE__ */ new Map();
    for (const canonical of [true, false]) {
      for (const [key, bucket] of Object.entries(buckets)) {
        for (const name of ['items', 'failedItems']) {
          for (const item of bucket[name]) {
            const target = item.chatId || item.pageId || item.chatCode || key;
            if ((target === key) !== canonical) continue;
            const identity = `${target}:${name}`;
            if (!seen.has(identity)) seen.set(identity, /* @__PURE__ */ new Set());
            if (seen.get(identity).has(item.id)) continue;
            seen.get(identity).add(item.id);
            chats[target] || (chats[target] = { items: [], failedItems: [] });
            chats[target][name].push(item);
          }
        }
      }
    }
    return chats;
  }
  function addLegacyItem(chats, item, defaultStatus, bucketName) {
    const normalizedItem = sanitizeItem(item, defaultStatus);
    if (!normalizedItem) return;
    const chatKey = toChatKey(
      normalizedItem.chatId || normalizedItem.pageId || normalizedItem.groupId
    );
    if (!chats[chatKey]) {
      chats[chatKey] = { items: [], failedItems: [] };
    }
    chats[chatKey][bucketName].push(normalizedItem);
  }
  function buildLegacyData(parsed) {
    const chats = emptyChats();
    if (Array.isArray(parsed?.items)) {
      parsed.items.forEach((item) => addLegacyItem(chats, item, DEFAULT_ITEM_STATUS, 'items'));
    } else if (Array.isArray(parsed?.queue)) {
      parsed.queue.forEach((item) => addLegacyItem(chats, item, DEFAULT_ITEM_STATUS, 'items'));
    }
    if (Array.isArray(parsed?.failedItems)) {
      parsed.failedItems.forEach((item) =>
        addLegacyItem(chats, item, DEFAULT_FAILED_STATUS, 'failedItems')
      );
    } else if (Array.isArray(parsed?.failedQueue)) {
      parsed.failedQueue.forEach((item) =>
        addLegacyItem(chats, item, DEFAULT_FAILED_STATUS, 'failedItems')
      );
    }
    return { chats };
  }
  function normalizeData(parsed) {
    if (!parsed || typeof parsed !== 'object') {
      return { version: 2, chats: emptyChats() };
    }
    if (parsed.chats && typeof parsed.chats === 'object' && !Array.isArray(parsed.chats)) {
      const buckets = sanitizeChatBuckets(parsed.chats);
      return {
        version: 2,
        chats: parsed.version === 2 ? buckets : migrateChatBuckets(buckets),
      };
    }
    return { version: 2, ...buildLegacyData(parsed) };
  }
  function readScopedQueueData(storageKey = 'pq-queue-state') {
    try {
      const stored = localStorage.getItem(storageKey);
      if (!stored) {
        return { version: 2, chats: emptyChats() };
      }
      const parsed = JSON.parse(stored);
      return normalizeData(parsed);
    } catch (err) {
      error('Failed to read queue storage:', err);
      return { version: 2, chats: emptyChats() };
    }
  }
  function writeScopedQueueData(storageKey = 'pq-queue-state', data = {}) {
    try {
      const normalized = normalizeData(data);
      localStorage.setItem(storageKey, JSON.stringify(normalized));
    } catch (err) {
      error('Failed to write queue storage:', err);
    }
  }
  function saveQueue(
    queue,
    failedQueue,
    storageKey = 'pq-queue-state',
    currentScope = null,
    previousScope = null
  ) {
    try {
      const scope = resolveScope(currentScope);
      const scopeKey = getQueueScopeKey(currentScope);
      const data = readScopedQueueData(storageKey);
      const existingBucket = data.chats[scopeKey] || { items: [], failedItems: [] };
      const nextItems = sanitizeItems(queue || [], DEFAULT_ITEM_STATUS).map((item) => ({
        ...item,
        ...(scope.chatId
          ? {
              chatId: scope.chatId,
              chatCode: scope.chatId,
            }
          : {}),
        ...(scope.groupId ? { groupId: scope.groupId } : {}),
        ...(scope.pageId ? { pageId: scope.pageId } : {}),
      }));
      const nextFailedItems = Array.isArray(failedQueue)
        ? sanitizeItems(failedQueue || [], DEFAULT_FAILED_STATUS).map((item) => ({
            ...item,
            ...(scope.chatId
              ? {
                  chatId: scope.chatId,
                  chatCode: scope.chatId,
                }
              : {}),
            ...(scope.groupId ? { groupId: scope.groupId } : {}),
            ...(scope.pageId ? { pageId: scope.pageId } : {}),
          }))
        : sanitizeItems(existingBucket.failedItems, DEFAULT_FAILED_STATUS);
      const nextBucket = {
        items: nextItems,
        failedItems: nextFailedItems,
      };
      const nextChats = { ...data.chats };
      if (previousScope?.pageId && scope.chatId) {
        delete nextChats[getQueueScopeKey(previousScope)];
      }
      nextChats[scopeKey] = nextBucket;
      writeScopedQueueData(storageKey, {
        version: 2,
        chats: nextChats,
      });
      log('queue saved to storage', {
        storageKey,
        currentChatCode: scopeKey,
        visibleItems: nextBucket.items.length,
      });
    } catch (err) {
      error('Failed to save queue:', err);
    }
  }
  function loadQueue(queue, failedQueue, storageKey = 'pq-queue-state', currentScope = null) {
    try {
      const scopeKey = getQueueScopeKey(currentScope);
      const data = readScopedQueueData(storageKey);
      const bucket = data.chats[scopeKey] || { items: [], failedItems: [] };
      const visibleQueueItems = bucket.items;
      queue.push(...visibleQueueItems.map((item) => ({ ...item })));
      if (Array.isArray(failedQueue)) {
        failedQueue.push(...bucket.failedItems.map((item) => ({ ...item })));
      }
      log('queue loaded from storage', {
        storageKey,
        currentChatCode: scopeKey,
        visibleItems: visibleQueueItems.length,
      });
    } catch (err) {
      error('Failed to load queue:', err);
    }
  }

  // AI_Queue/providers/provider-base.js
  init_ui2();

  // AI_Queue/core/panel-controls.js
  init_logging();
  init_ui2();
  init_state();

  // AI_Queue/core/chat-manager.js
  init_logging();

  // AI_Queue/styles/chat-manager.css
  var chat_manager_default =
    '#pq-chat-manager-panel {\n  position: fixed;\n  top: 6vh;\n  left: 50%;\n  transform: translateX(-50%);\n  width: min(1100px, calc(100vw - 32px));\n  height: min(760px, calc(100vh - 32px));\n  z-index: 2147483647;\n  display: flex;\n  flex-direction: column;\n  background: var(--pq-ui-bg);\n  color: var(--pq-ui-text);\n  border: 1px solid var(--pq-ui-border);\n  border-radius: 16px;\n  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.6);\n  overflow: hidden;\n}\n\n.pq-manager-shell {\n  display: flex;\n  flex-direction: column;\n  height: 100%;\n  min-height: 0;\n}\n\n.pq-manager-header {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 16px;\n  padding: 16px 18px 12px;\n  border-bottom: 1px solid var(--pq-ui-border);\n  background: var(--pq-ui-bg);\n}\n\n.pq-manager-title {\n  font-size: 18px;\n  font-weight: 700;\n  line-height: 1.2;\n  margin: 0;\n}\n\n.pq-manager-subtitle {\n  margin-top: 4px;\n  opacity: 0.8;\n  font-size: 13px;\n  line-height: 1.4;\n  max-width: 72ch;\n}\n\n.pq-manager-actions {\n  display: flex;\n  gap: 8px;\n  flex-shrink: 0;\n}\n\n.pq-manager-actions button {\n  appearance: none;\n  border: 1px solid var(--pq-ui-btn-border);\n  background: var(--pq-ui-btn-bg);\n  color: var(--pq-ui-text);\n  border-radius: 999px;\n  padding: 8px 12px;\n  font: inherit;\n  cursor: pointer;\n}\n\n.pq-manager-actions button:hover {\n  border-color: var(--pq-ui-accent);\n}\n\n.pq-manager-body {\n  display: flex;\n  flex-direction: column;\n  min-height: 0;\n  padding: 16px 18px 18px;\n  gap: 12px;\n  overflow: hidden;\n  background: var(--pq-ui-bg);\n}\n\n.pq-manager-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));\n  gap: 12px;\n  align-items: start;\n  flex: 1;\n  min-height: 0;\n  overflow-y: auto;\n  overflow-x: hidden;\n  padding-right: 4px;\n}\n\n.chat-card {\n  background: var(--pq-ui-bg);\n  border: 1px solid var(--pq-ui-border);\n  border-radius: 12px;\n  overflow: hidden;\n  min-height: 140px;\n}\n\n.chat-title {\n  padding: 10px 12px;\n  border-bottom: 1px solid var(--pq-ui-border);\n  font-size: 12px;\n  letter-spacing: 0.2px;\n  text-transform: uppercase;\n  color: var(--pq-ui-text);\n  display: flex;\n  justify-content: space-between;\n  gap: 8px;\n}\n\n.chat-title .chat-controls {\n  display: inline-flex;\n  gap: 8px;\n  align-items: center;\n}\n\n.chat-delete {\n  appearance: none;\n  border: 1px solid transparent;\n  background: transparent;\n  color: var(--pq-ui-danger);\n  border-radius: 8px;\n  padding: 4px 8px;\n  font-size: 12px;\n  cursor: pointer;\n  opacity: 0.8;\n}\n\n.chat-delete:hover {\n  opacity: 1;\n}\n\n.chat-list {\n  list-style: none;\n  margin: 0;\n  padding: 8px;\n  min-height: 90px;\n}\n\n.chat-item {\n  background: var(--pq-ui-btn-bg);\n  border: 1px solid var(--pq-ui-btn-border);\n  border-radius: 8px;\n  padding: 8px;\n  margin-bottom: 8px;\n  cursor: grab;\n  user-select: none;\n  font-size: 13px;\n  line-height: 1.35;\n  word-break: break-word;\n}\n\n.chat-item.dragging {\n  opacity: 0.5;\n}\n\n.chat-list.drag-over,\n.chat-item.drag-over {\n  outline: 2px dashed var(--pq-ui-accent);\n  outline-offset: 2px;\n}\n\n.empty {\n  opacity: 0.6;\n  font-size: 12px;\n  padding: 8px;\n  border: 1px dashed var(--pq-ui-border);\n  border-radius: 8px;\n  text-align: center;\n}\n\n.pq-manager-footer {\n  opacity: 0.8;\n  font-size: 12px;\n  border-top: 1px solid var(--pq-ui-border);\n  padding-top: 12px;\n}\n';

  // AI_Queue/core/chat-manager.js
  init_state();

  // AI_Queue/core/resize.js
  init_logging();
  var isResizing = false;
  var currentPanel = null;
  var currentHandle = null;
  var startX = 0;
  var startY = 0;
  var startWidth = 0;
  var startHeight = 0;
  var startLeft = 0;
  var startTop = 0;
  var listenersBound = false;
  function onMouseMove(e) {
    if (!isResizing || !currentPanel) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (currentHandle.includes('right')) {
      currentPanel.style.width = startWidth + dx + 'px';
    }
    if (currentHandle.includes('bottom')) {
      currentPanel.style.height = startHeight + dy + 'px';
    }
    if (currentHandle.includes('left')) {
      currentPanel.style.width = startWidth - dx + 'px';
      currentPanel.style.left = startLeft + dx + 'px';
    }
    if (currentHandle.includes('top')) {
      currentPanel.style.height = startHeight - dy + 'px';
      currentPanel.style.top = startTop + dy + 'px';
    }
  }
  function onMouseUp() {
    if (isResizing) {
      isResizing = false;
      currentPanel = null;
      document.body.style.cursor = 'default';
      log('panel resize ended');
    }
  }
  function setupPanelResize(panel) {
    if (!panel) {
      Promise.resolve()
        .then(() => (init_ui2(), ui_exports))
        .then((m) => {
          const defaultPanel = m.getPanel();
          if (defaultPanel) setupPanelResize(defaultPanel);
        });
      return;
    }
    if (panel._resizeSetupDone) return;
    panel._resizeSetupDone = true;
    const handles = [
      'top',
      'right',
      'bottom',
      'left',
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
    ];
    const handleSize = 8;
    handles.forEach((handle) => {
      const el = document.createElement('div');
      el.style.position = 'absolute';
      el.style.zIndex = '2147483647';
      if (handle.includes('top')) {
        el.style.top = '-4px';
        el.style.height = `${handleSize}px`;
      }
      if (handle.includes('bottom')) {
        el.style.bottom = '-4px';
        el.style.height = `${handleSize}px`;
      }
      if (handle.includes('left')) {
        el.style.left = '-4px';
        el.style.width = `${handleSize}px`;
      }
      if (handle.includes('right')) {
        el.style.right = '-4px';
        el.style.width = `${handleSize}px`;
      }
      if (handle === 'top' || handle === 'bottom') {
        el.style.left = '4px';
        el.style.right = '4px';
        el.style.cursor = 'ns-resize';
      } else if (handle === 'left' || handle === 'right') {
        el.style.top = '4px';
        el.style.bottom = '4px';
        el.style.cursor = 'ew-resize';
      } else if (handle === 'top-left' || handle === 'bottom-right') {
        el.style.width = `${handleSize}px`;
        el.style.height = `${handleSize}px`;
        el.style.cursor = 'nwse-resize';
      } else if (handle === 'top-right' || handle === 'bottom-left') {
        el.style.width = `${handleSize}px`;
        el.style.height = `${handleSize}px`;
        el.style.cursor = 'nesw-resize';
      }
      el.addEventListener('mousedown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        isResizing = true;
        currentPanel = panel;
        currentHandle = handle;
        startX = e.clientX;
        startY = e.clientY;
        const computedStyle = window.getComputedStyle(panel);
        if (computedStyle.transform !== 'none') {
          const matrix = new DOMMatrix(computedStyle.transform);
          panel.style.transform = 'none';
          panel.style.left = panel.offsetLeft + matrix.m41 + 'px';
          panel.style.top = panel.offsetTop + matrix.m42 + 'px';
        }
        const rect = panel.getBoundingClientRect();
        startWidth = rect.width;
        startHeight = rect.height;
        startLeft = rect.left;
        startTop = rect.top;
        document.body.style.cursor = el.style.cursor;
        log(`panel resize started: ${handle}`);
      });
      panel.appendChild(el);
    });
    if (!listenersBound) {
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
      listenersBound = true;
    }
  }

  // AI_Queue/core/drag.js
  init_logging();
  var listenersBound2 = false;
  var dragging = false;
  var currentPanel2 = null;
  var dragStartX = 0;
  var dragStartY = 0;
  var panelStartX = 0;
  var panelStartY = 0;
  function onMouseMove2(e) {
    if (!dragging || !currentPanel2) return;
    const deltaX = e.clientX - dragStartX;
    const deltaY = e.clientY - dragStartY;
    currentPanel2.style.left = panelStartX + deltaX + 'px';
    currentPanel2.style.top = panelStartY + deltaY + 'px';
    currentPanel2.style.right = 'auto';
    currentPanel2.style.bottom = 'auto';
    currentPanel2.style.transform = 'none';
  }
  function onMouseUp2() {
    if (dragging) {
      dragging = false;
      currentPanel2 = null;
      log('panel drag ended');
    }
  }
  function bindDocumentListeners() {
    if (listenersBound2) return;
    document.addEventListener('mousemove', onMouseMove2);
    document.addEventListener('mouseup', onMouseUp2);
    listenersBound2 = true;
  }
  function setupPanelDrag(panel) {
    if (!panel) {
      Promise.resolve()
        .then(() => (init_ui2(), ui_exports))
        .then((m) => {
          const defaultPanel = m.getPanel();
          if (defaultPanel) setupPanelDrag(defaultPanel);
        });
      return;
    }
    bindDocumentListeners();
    if (panel._dragSetupDone) return;
    panel._dragSetupDone = true;
    panel.addEventListener(
      'mousedown',
      (e) => {
        if (e.button !== 2) return;
        e.preventDefault();
        e.stopPropagation();
        dragging = true;
        currentPanel2 = panel;
        dragStartX = e.clientX;
        dragStartY = e.clientY;
        panelStartX = panel.offsetLeft;
        panelStartY = panel.offsetTop;
        const computedStyle = window.getComputedStyle(panel);
        if (computedStyle.transform !== 'none') {
          const matrix = new DOMMatrix(computedStyle.transform);
          panelStartX += matrix.m41;
          panelStartY += matrix.m42;
          panel.style.transform = 'none';
          panel.style.left = panelStartX + 'px';
          panel.style.top = panelStartY + 'px';
        }
        log('panel drag started');
      },
      true
    );
    panel.addEventListener('contextmenu', (e) => {
      if (dragging) {
        e.preventDefault();
      }
    });
  }

  // AI_Queue/core/chat-manager.js
  var GLOBAL_CHAT_KEY2 = '__global__';
  var MANAGER_PANEL_ID = 'pq-chat-manager-panel';
  var MANAGER_GRID_ID = 'pq-chat-manager-grid';
  var MANAGER_BODY_ID = 'pq-chat-manager-body';
  var activeManagers = /* @__PURE__ */ new Map();
  function toChatCode2(chatKey) {
    return chatKey === GLOBAL_CHAT_KEY2 ? null : chatKey;
  }
  function chatLabel(chatKey) {
    if (chatKey === GLOBAL_CHAT_KEY2) {
      return 'Global Chat';
    }
    if (chatKey.startsWith('__draft__:')) {
      return `New chat (${chatKey.slice(10, 18)})`;
    }
    return chatKey;
  }
  function cloneItem(item) {
    return { ...item };
  }
  function cloneItems(items) {
    return Array.isArray(items) ? items.map((item) => cloneItem(item)) : [];
  }
  function groupItems(chats) {
    const grouped = { [GLOBAL_CHAT_KEY2]: [] };
    Object.entries(chats || {}).forEach(([chatKey, bucket]) => {
      if (!grouped[chatKey]) {
        grouped[chatKey] = [];
      }
      grouped[chatKey].push(...cloneItems(bucket?.items));
    });
    return grouped;
  }
  function orderedKeys(groups) {
    const keys = Object.keys(groups).filter((key) => groups[key]?.length > 0);
    const nonGlobal = keys
      .filter((key) => key !== GLOBAL_CHAT_KEY2)
      .sort((a, b) => a.localeCompare(b));
    return [GLOBAL_CHAT_KEY2, ...nonGlobal];
  }
  function flattenGroups(groups, existingChats = {}) {
    const nextChats = {};
    orderedKeys(groups).forEach((key) => {
      nextChats[key] = {
        items: cloneItems(groups[key]),
        failedItems: cloneItems(existingChats[key]?.failedItems),
      };
    });
    Object.entries(existingChats).forEach(([chatKey, bucket]) => {
      if (nextChats[chatKey]) return;
      if (Array.isArray(bucket?.failedItems) && bucket.failedItems.length > 0) {
        nextChats[chatKey] = {
          items: [],
          failedItems: cloneItems(bucket.failedItems),
        };
      }
    });
    return nextChats;
  }
  function findItemIndex(groups, chatKey, itemId) {
    const list = groups[chatKey] || [];
    return list.findIndex((item) => item.id === itemId);
  }
  function ensureManagerStyles(doc) {
    if (doc.querySelector('#pq-chat-manager-styles')) return;
    const style = doc.createElement('style');
    style.id = 'pq-chat-manager-styles';
    style.textContent = chat_manager_default;
    doc.head.appendChild(style);
  }
  function ensureManagerShell(doc, title, mountTarget) {
    ensureManagerStyles(doc);
    let panel = doc.getElementById(MANAGER_PANEL_ID);
    if (!panel) {
      panel = doc.createElement('section');
      panel.id = MANAGER_PANEL_ID;
      const shell = doc.createElement('div');
      shell.className = 'pq-manager-shell';
      const header = doc.createElement('div');
      header.className = 'pq-manager-header';
      const titleWrap = doc.createElement('div');
      const heading = doc.createElement('div');
      heading.className = 'pq-manager-title';
      const subtitle = doc.createElement('div');
      subtitle.className = 'pq-manager-subtitle';
      titleWrap.appendChild(heading);
      titleWrap.appendChild(subtitle);
      const actions = doc.createElement('div');
      actions.className = 'pq-manager-actions';
      const refreshButton = doc.createElement('button');
      refreshButton.type = 'button';
      refreshButton.id = 'pq-chat-manager-refresh';
      refreshButton.textContent = 'Refresh';
      const closeButton = doc.createElement('button');
      closeButton.type = 'button';
      closeButton.id = 'pq-chat-manager-close';
      closeButton.textContent = 'Close';
      actions.appendChild(refreshButton);
      actions.appendChild(closeButton);
      header.appendChild(titleWrap);
      header.appendChild(actions);
      const body = doc.createElement('div');
      body.className = 'pq-manager-body';
      body.id = MANAGER_BODY_ID;
      const grid = doc.createElement('div');
      grid.className = 'pq-manager-grid';
      grid.id = MANAGER_GRID_ID;
      const footer = doc.createElement('div');
      footer.className = 'pq-manager-footer';
      footer.textContent =
        'Drag prompts between chats. Changes are saved immediately to localStorage.';
      body.appendChild(grid);
      body.appendChild(footer);
      shell.appendChild(header);
      shell.appendChild(body);
      panel.appendChild(shell);
      closeButton.addEventListener('click', () => {
        panel.hidden = true;
        panel.style.display = 'none';
      });
    }
    const titleNode = panel.querySelector('.pq-manager-title');
    const subtitleNode = panel.querySelector('.pq-manager-subtitle');
    if (titleNode) {
      titleNode.textContent = title;
    }
    if (subtitleNode) {
      subtitleNode.textContent =
        'Reorder prompts within a chat or move them into another chat card. This panel stays inside the page instead of opening a popup.';
    }
    const root = mountTarget || doc.documentElement || doc.body;
    if (root && !root.contains(panel)) {
      root.appendChild(panel);
    }
    panel.hidden = false;
    panel.style.display = 'flex';
    setupPanelResize(panel);
    setupPanelDrag(panel);
    return panel;
  }
  function moveByDrop(state, fromChatKey, itemId, toChatKey2, toIndex) {
    const fromList = state.groups[fromChatKey] || [];
    const fromIndex = findItemIndex(state.groups, fromChatKey, itemId);
    if (fromIndex === -1) {
      return false;
    }
    const [movedItem] = fromList.splice(fromIndex, 1);
    if (!state.groups[toChatKey2]) {
      state.groups[toChatKey2] = [];
    }
    const targetList = state.groups[toChatKey2];
    let normalizedIndex = Number.isInteger(toIndex) ? toIndex : targetList.length;
    if (normalizedIndex < 0) normalizedIndex = 0;
    if (normalizedIndex > targetList.length) normalizedIndex = targetList.length;
    if (fromChatKey === toChatKey2 && normalizedIndex > fromIndex) {
      normalizedIndex -= 1;
    }
    delete movedItem.chatId;
    delete movedItem.chatCode;
    delete movedItem.pageId;
    delete movedItem.groupId;
    const targetCode = toChatCode2(toChatKey2);
    if (targetCode?.startsWith('__draft__:')) {
      movedItem.pageId = targetCode;
    } else if (targetCode) {
      movedItem.chatId = targetCode;
      movedItem.chatCode = targetCode;
    }
    targetList.splice(normalizedIndex, 0, movedItem);
    if (fromChatKey !== GLOBAL_CHAT_KEY2 && (state.groups[fromChatKey] || []).length === 0) {
      delete state.groups[fromChatKey];
    }
    return true;
  }
  function persistState(storageKey, state) {
    state.data.chats = flattenGroups(state.groups, state.data.chats);
    writeScopedQueueData(storageKey, state.data);
    if (queueState.syncFromStorage) {
      queueState.syncFromStorage?.();
    }
  }
  function renderCards(grid, storageKey, state, rerender) {
    if (!grid) return;
    grid.replaceChildren();
    const keys = orderedKeys(state.groups);
    if (keys.length === 0) {
      const doc2 = grid.ownerDocument;
      const empty = doc2.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'No prompts found in storage.';
      grid.appendChild(empty);
      return;
    }
    const doc = grid.ownerDocument;
    keys.forEach((chatKey) => {
      const card = doc.createElement('section');
      card.className = 'chat-card';
      const title = doc.createElement('div');
      title.className = 'chat-title';
      const label = doc.createElement('span');
      label.textContent = chatLabel(chatKey);
      const count = doc.createElement('span');
      count.textContent = String(state.groups[chatKey].length);
      const controls = doc.createElement('span');
      controls.className = 'chat-controls';
      const deleteButton = doc.createElement('button');
      deleteButton.type = 'button';
      deleteButton.className = 'chat-delete';
      deleteButton.textContent = 'Delete';
      deleteButton.title = 'Delete all prompts in this chat';
      deleteButton.addEventListener('click', () => {
        const chatName = chatLabel(chatKey);
        if (
          !doc.defaultView?.confirm(`Delete all prompts in "${chatName}"? This cannot be undone.`)
        )
          return;
        if (state.groups[chatKey]) {
          delete state.groups[chatKey];
        }
        persistState(storageKey, state);
        rerender();
        if (queueState.syncFromStorage) {
          queueState.syncFromStorage?.();
        }
      });
      controls.appendChild(count);
      controls.appendChild(deleteButton);
      title.appendChild(label);
      title.appendChild(controls);
      const list = doc.createElement('ul');
      list.className = 'chat-list';
      list.dataset.chatKey = chatKey;
      const items = state.groups[chatKey];
      if (!items || items.length === 0) {
        const empty = doc.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'Drop a prompt here.';
        list.appendChild(empty);
      } else {
        items.forEach((item, index) => {
          const entry = doc.createElement('li');
          entry.className = 'chat-item';
          entry.draggable = true;
          entry.dataset.chatKey = chatKey;
          entry.dataset.itemId = item.id;
          entry.dataset.index = String(index);
          entry.textContent = item.prompt;
          entry.addEventListener('dragstart', (event) => {
            state.drag = {
              itemId: item.id,
              fromChatKey: chatKey,
            };
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', item.id);
            entry.classList.add('dragging');
          });
          entry.addEventListener('dragend', () => {
            state.drag = null;
            entry.classList.remove('dragging');
            doc.querySelectorAll(`#${MANAGER_PANEL_ID} .drag-over`).forEach((element) => {
              element.classList.remove('drag-over');
            });
          });
          entry.addEventListener('dragover', (event) => {
            event.preventDefault();
            entry.classList.add('drag-over');
          });
          entry.addEventListener('dragleave', () => {
            entry.classList.remove('drag-over');
          });
          entry.addEventListener('drop', (event) => {
            event.preventDefault();
            entry.classList.remove('drag-over');
            if (!state.drag) return;
            const moved = moveByDrop(
              state,
              state.drag.fromChatKey,
              state.drag.itemId,
              chatKey,
              Number(entry.dataset.index)
            );
            if (!moved) return;
            persistState(storageKey, state);
            rerender();
          });
          list.appendChild(entry);
        });
      }
      list.addEventListener('dragover', (event) => {
        event.preventDefault();
        list.classList.add('drag-over');
      });
      list.addEventListener('dragleave', () => {
        list.classList.remove('drag-over');
      });
      list.addEventListener('drop', (event) => {
        event.preventDefault();
        list.classList.remove('drag-over');
        if (!state.drag) return;
        const moved = moveByDrop(
          state,
          state.drag.fromChatKey,
          state.drag.itemId,
          chatKey,
          state.groups[chatKey]?.length
        );
        if (!moved) return;
        persistState(storageKey, state);
        rerender();
      });
      card.appendChild(title);
      card.appendChild(list);
      grid.appendChild(card);
    });
  }
  function openChatManagerWindow(storageKey, title = 'Prompt Queue Chat Manager', mountTarget) {
    const data = readScopedQueueData(storageKey);
    const state = {
      data,
      groups: groupItems(data.chats),
      drag: null,
    };
    const doc = mountTarget?.ownerDocument || document;
    const panel = ensureManagerShell(doc, title, mountTarget);
    panel.dataset.storageKey = storageKey;
    const rerender = () => {
      const grid = panel.querySelector(`#${MANAGER_GRID_ID}`);
      renderCards(grid, storageKey, state, rerender);
    };
    rerender();
    const refreshButton = panel.querySelector('#pq-chat-manager-refresh');
    if (refreshButton) {
      refreshButton.onclick = () => {
        if (queueState.syncFromStorage) {
          queueState.syncFromStorage?.();
          return;
        }
        const refreshedData = readScopedQueueData(storageKey);
        state.data = refreshedData;
        state.groups = groupItems(refreshedData.chats);
        state.drag = null;
        rerender();
      };
    }
    panel.scrollIntoView?.({ block: 'start', inline: 'nearest', behavior: 'smooth' });
    log('chat manager opened in-page', { storageKey });
    activeManagers.set(storageKey, {
      panel,
      state,
      title,
      rerender,
    });
  }
  function refreshChatManager(storageKey) {
    const manager = activeManagers.get(storageKey);
    if (!manager || !manager.panel || manager.panel.hidden) return false;
    const refreshedData = readScopedQueueData(storageKey);
    manager.state.data = refreshedData;
    manager.state.groups = groupItems(refreshedData.chats);
    manager.state.drag = null;
    const grid = manager.panel.querySelector(`#${MANAGER_GRID_ID}`);
    renderCards(grid, storageKey, manager.state, manager.rerender);
    return true;
  }
  function toggleChatManager(openManagerFn) {
    let panel = document.getElementById(MANAGER_PANEL_ID);
    if (!panel) {
      if (typeof openManagerFn === 'function') {
        openManagerFn();
      }
      return;
    }
    panel.style.display = panel.hidden ? 'flex' : 'none';
    panel.hidden = !panel.hidden;
  }

  // AI_Queue/core/panel-controls.js
  var boundPanels = /* @__PURE__ */ new WeakSet();
  function setupPanelControls({
    createItem,
    renderQueue,
    saveQueue: saveQueue2,
    processQueue,
    stopProcessing,
    openChatManager,
  }) {
    const panel = getPanel();
    if (!panel) return;
    if (boundPanels.has(panel)) return;
    const input = panel.querySelector('#pq-input');
    const addBtn = panel.querySelector('#pq-add');
    const manageChatsBtn = panel.querySelector('#pq-manage-chats');
    const startBtn = panel.querySelector('#pq-start');
    const getToolbarButton = () => document.querySelector('#pq-toolbar-button');
    const handleAddClick = () => {
      const text = input.value.trim();
      if (!text) {
        log('Empty prompt, not adding to queue');
        return;
      }
      if (queueState.editingId !== null) {
        const item = queueState.queue.find((item2) => item2.id === queueState.editingId);
        if (!item) {
          log('Editing item not found in queue:', queueState.editingId);
          queueState.queue.push(createItem(text));
        } else {
          item.prompt = text;
        }
        queueState.editingId = null;
        addBtn.textContent = 'Add To Queue';
      } else {
        queueState.queue.push(createItem(text));
      }
      updateToolbarButton(getToolbarButton(), queueState.queue, queueState.running);
      input.value = '';
      renderQueue();
      saveQueue2();
    };
    addBtn.addEventListener('click', handleAddClick);
    if (manageChatsBtn) {
      manageChatsBtn.addEventListener('click', () => {
        toggleChatManager(openChatManager);
      });
    }
    input.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        handleAddClick();
      }
    });
    function updateStartStopButtons() {
      if (!startBtn) return;
      startBtn.textContent = queueState.running ? 'Stop Queue' : 'Start Queue';
      startBtn.disabled = false;
    }
    startBtn.addEventListener('click', async () => {
      if (queueState.running) {
        stopProcessing?.();
        setStatus(panel, 'Stopped');
        updateStartStopButtons();
        updateToolbarButton(getToolbarButton(), queueState.queue, queueState.running);
        return;
      }
      queueState.running = true;
      updateStartStopButtons();
      updateToolbarButton(getToolbarButton(), queueState.queue, queueState.running);
      try {
        await processQueue();
      } catch (err) {
        error('Queue processor error:', formatError(err));
      } finally {
        updateStartStopButtons();
        updateToolbarButton(getToolbarButton(), queueState.queue, queueState.running);
      }
    });
    boundPanels.add(panel);
    updateStartStopButtons();
  }

  // AI_Queue/core/keyboard.js
  init_logging();
  init_utils();
  init_dom();

  // AI_Queue/core/generation.js
  init_logging();

  // AI_Queue/core/response-tracking.js
  var responseActivity = {
    started: 0,
    pending: 0,
    completed: 0,
    failed: 0,
    error: '',
  };
  var installed = false;
  function isConversationRequest(input, init, origin) {
    const method = init?.method || input?.method || 'GET';
    if (method.toUpperCase() !== 'POST') return false;
    try {
      const url = new URL(input?.url || input, origin);
      return (
        ['chatgpt.com', 'chat.openai.com'].includes(url.hostname) &&
        /^\/(?:backend-api|backend-anon)\/(?:f\/)?conversation\/?$/.test(url.pathname)
      );
    } catch {
      return false;
    }
  }
  function installResponseTracking(target = globalThis) {
    if (installed || typeof target.fetch !== 'function') return;
    installed = true;
    const originalFetch = target.fetch;
    target.fetch = async function (input, init) {
      if (!isConversationRequest(input, init, target.location?.href)) {
        return originalFetch.call(this, input, init);
      }
      const id = ++responseActivity.started;
      responseActivity.pending++;
      const fail = (message) => {
        if (id >= responseActivity.failed) {
          responseActivity.failed = id;
          responseActivity.error = message;
        }
      };
      let response;
      try {
        response = await originalFetch.call(this, input, init);
      } catch (error2) {
        fail('The ChatGPT request failed before a response was received.');
        responseActivity.pending--;
        throw error2;
      }
      if (!response.ok) {
        fail(`The ChatGPT request failed (HTTP ${response.status}).`);
        responseActivity.pending--;
        return response;
      }
      if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
        responseActivity.pending--;
        return response;
      }
      let reader;
      try {
        reader = response.clone().body.getReader();
      } catch {
        fail('The ChatGPT response stream could not be observed.');
        responseActivity.pending--;
        return response;
      }
      void (async () => {
        try {
          const decoder = new TextDecoder();
          let tail = '';
          let completed = false;
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            const framing = tail + decoder.decode(value, { stream: true });
            completed || (completed = /(?:^|\r?\n)data:\s*\[DONE\](?:\r?\n|$)/.test(framing));
            tail = framing.slice(-64);
          }
          if (completed) {
            responseActivity.completed = Math.max(responseActivity.completed, id);
          } else {
            fail('The ChatGPT stream closed without a completion marker.');
          }
        } catch {
          fail('The ChatGPT response stream ended with an error.');
        } finally {
          reader.releaseLock();
          responseActivity.pending--;
        }
      })();
      return response;
    };
  }

  // AI_Queue/core/generation.js
  init_dom();
  var lastGenerationLabel = '';
  function getGenerationState() {
    const editor = getComposerEditor();
    const sendButton = getSendButton({ includeDisabled: true });
    const stopButton = findStopButton();
    const hasPrompt = !!getEditorText(editor).trim();
    const busyIndicators = hasBusyIndicators();
    const generating = Boolean(
      responseActivity.pending > 0 ||
      stopButton ||
      busyIndicators ||
      (sendButton && sendButton.disabled && hasPrompt)
    );
    const label = JSON.stringify({
      generating,
      hasPrompt,
      busyIndicators,
      sendDisabled: !!(sendButton && sendButton.disabled),
      stopButton: !!stopButton,
    });
    if (label !== lastGenerationLabel) {
      lastGenerationLabel = label;
      log('generation state', {
        generating,
        hasPrompt,
        busyIndicators,
        sendDisabled: !!(sendButton && sendButton.disabled),
        stopButton: !!stopButton,
      });
    }
    return { generating, editor, sendButton, stopButton, busyIndicators, hasPrompt };
  }
  async function waitForIdle({ signal, timeoutMs = 0, intervalMs = 200 } = {}) {
    let idleSince = null;
    await waitForCondition(
      () => {
        if (getGenerationState().generating) {
          idleSince = null;
          return false;
        }
        idleSince ?? (idleSince = Date.now());
        return Date.now() - idleSince >= 600;
      },
      {
        signal,
        timeoutMs,
        intervalMs,
        description: 'AI to become idle',
      }
    );
    throwIfAborted(signal);
  }
  async function waitForPromptProcessing({ signal, baseline = responseActivity.started } = {}) {
    const startedAt = Date.now();
    let sawGeneration = false;
    let idleSince = null;
    const result = await waitForCondition(
      () => {
        const state = getGenerationState();
        sawGeneration || (sawGeneration = Boolean(state.stopButton || state.busyIndicators));
        const requestStarted = responseActivity.started > baseline;
        const requestCompleted = responseActivity.completed > baseline;
        if (responseActivity.failed > baseline) {
          return { error: responseActivity.error };
        }
        if (
          requestStarted &&
          responseActivity.pending === 0 &&
          !requestCompleted &&
          !sawGeneration
        ) {
          return { error: 'The client did not expose a verifiable response stream.' };
        }
        if (!requestStarted && !sawGeneration && Date.now() - startedAt >= 8e3) {
          return { error: 'No response activity was detected after sending.' };
        }
        if (state.generating || (!requestCompleted && !sawGeneration)) {
          idleSince = null;
          return false;
        }
        idleSince ?? (idleSince = Date.now());
        return Date.now() - idleSince >= 600;
      },
      {
        signal,
        timeoutMs: 0,
        intervalMs: 100,
        description: 'AI response completion',
      }
    );
    if (result.error) {
      const error2 = new Error(`${result.error} Queue paused; remaining prompts were not sent.`);
      error2.name = 'ResponseTrackingError';
      throw error2;
    }
    throwIfAborted(signal);
  }

  // AI_Queue/core/keyboard.js
  function isScrollableElement(element) {
    if (!element || !(element instanceof HTMLElement)) return false;
    const style = window.getComputedStyle(element);
    if (!style) return false;
    const overflowY = style.overflowY;
    const overflowX = style.overflowX;
    const canScrollY =
      /(auto|scroll|overlay)/i.test(overflowY) && element.scrollHeight > element.clientHeight;
    const canScrollX =
      /(auto|scroll|overlay)/i.test(overflowX) && element.scrollWidth > element.clientWidth;
    return canScrollY || canScrollX;
  }
  function getScrollTargets(element) {
    const targets = [];
    const seen = /* @__PURE__ */ new Set();
    const addTarget = (target) => {
      if (!target || seen.has(target)) return;
      seen.add(target);
      targets.push(target);
    };
    addTarget(window);
    const scrollingElement = document.scrollingElement || document.documentElement;
    if (scrollingElement) {
      addTarget(scrollingElement);
    }
    if (document.body) {
      addTarget(document.body);
    }
    let current = element?.parentElement || null;
    while (current) {
      if (isScrollableElement(current)) {
        addTarget(current);
      }
      current = current.parentElement;
    }
    const root = document.body || document.documentElement;
    if (root) {
      for (const candidate of root.querySelectorAll('*')) {
        if (isScrollableElement(candidate)) {
          addTarget(candidate);
        }
      }
    }
    return targets;
  }
  function getScrollPosition(target) {
    if (target === window) {
      return { x: window.scrollX, y: window.scrollY };
    }
    return {
      x: target.scrollLeft,
      y: target.scrollTop,
    };
  }
  function restoreScrollPosition(target, position) {
    if (target === window) {
      window.scrollTo(position.x, position.y);
      return;
    }
    target.scrollLeft = position.x;
    target.scrollTop = position.y;
  }
  function createScrollApiSuppressor() {
    const restorers = [];
    const patch = (target, key, replacement) => {
      if (!target || typeof target[key] !== 'function') return;
      const original = target[key];
      target[key] = replacement;
      restorers.push(() => {
        target[key] = original;
      });
    };
    patch(Element.prototype, 'scrollIntoView', function () {});
    patch(window, 'scrollTo', function () {});
    patch(window, 'scrollBy', function () {});
    patch(Element.prototype, 'scroll', function () {});
    patch(Element.prototype, 'scrollTo', function () {});
    patch(Element.prototype, 'scrollBy', function () {});
    return () => {
      for (let index = restorers.length - 1; index >= 0; index -= 1) {
        restorers[index]();
      }
    };
  }
  async function withPreservedViewport(action, targets = []) {
    const scrollTargets = targets.length > 0 ? targets : [window];
    const scrollPositions = new Map(
      scrollTargets.map((target) => [target, getScrollPosition(target)])
    );
    const originalAnchors = /* @__PURE__ */ new Map();
    let restoring = false;
    const restoreScrollApis = createScrollApiSuppressor();
    for (const target of scrollTargets) {
      if (target instanceof HTMLElement) {
        originalAnchors.set(target, target.style.overflowAnchor);
        target.style.overflowAnchor = 'none';
      }
    }
    const restoreScroll = () => {
      if (restoring || userInteracting) return;
      restoring = true;
      for (const target of scrollTargets) {
        const position = scrollPositions.get(target);
        if (!position) continue;
        const currentPosition = getScrollPosition(target);
        if (currentPosition.x === position.x && currentPosition.y === position.y) continue;
        restoreScrollPosition(target, position);
      }
      restoring = false;
    };
    const keepViewportStable = () => {
      restoreScroll();
    };
    let userInteracting = false;
    let userInteractTimer = null;
    const onUserInteraction = (ev) => {
      userInteracting = true;
      if (userInteractTimer) clearTimeout(userInteractTimer);
      userInteractTimer = setTimeout(() => {
        userInteracting = false;
        userInteractTimer = null;
        try {
          for (const t of scrollTargets) {
            scrollPositions.set(t, getScrollPosition(t));
          }
        } catch (err) {
          error('Error updating scroll positions after user interaction:', formatError(err));
        }
      }, 300);
    };
    window.addEventListener('wheel', onUserInteraction, { passive: true, capture: true });
    window.addEventListener('touchstart', onUserInteraction, { passive: true, capture: true });
    window.addEventListener('touchmove', onUserInteraction, { passive: true, capture: true });
    window.addEventListener('pointerdown', onUserInteraction, { passive: true, capture: true });
    window.addEventListener('keydown', onUserInteraction, true);
    window.addEventListener('scroll', keepViewportStable, true);
    window.addEventListener('resize', keepViewportStable);
    const restoreTimer = window.setInterval(restoreScroll, 50);
    try {
      return await action();
    } finally {
      window.clearInterval(restoreTimer);
      window.removeEventListener('scroll', keepViewportStable, true);
      window.removeEventListener('resize', keepViewportStable);
      window.removeEventListener('wheel', onUserInteraction, true);
      window.removeEventListener('touchstart', onUserInteraction, true);
      window.removeEventListener('touchmove', onUserInteraction, true);
      window.removeEventListener('pointerdown', onUserInteraction, true);
      window.removeEventListener('keydown', onUserInteraction, true);
      if (userInteractTimer) {
        clearTimeout(userInteractTimer);
        try {
          for (const t of scrollTargets) {
            scrollPositions.set(t, getScrollPosition(t));
          }
        } catch (err) {
          error('Error updating scroll positions during cleanup:', formatError(err));
        }
        userInteractTimer = null;
      }
      restoreScrollApis();
      for (const target of scrollTargets) {
        if (target instanceof HTMLElement && originalAnchors.has(target)) {
          target.style.overflowAnchor = originalAnchors.get(target);
        }
      }
      restoreScroll();
    }
  }
  function dispatchEnterKey(target, { signal, onSubmitting, onSubmitted } = {}) {
    const eventInit = {
      bubbles: true,
      cancelable: true,
      key: 'Enter',
      code: 'Enter',
      keyCode: 13,
      which: 13,
    };
    for (const type of ['keydown', 'keypress', 'keyup']) {
      throwIfAborted(signal);
      if (type === 'keydown') {
        onSubmitting?.();
        throwIfAborted(signal);
      }
      target.dispatchEvent(new KeyboardEvent(type, eventInit));
      if (type === 'keydown') onSubmitted?.();
    }
  }
  function setEditorValue(editor, prompt, { signal } = {}) {
    throwIfAborted(signal);
    if (!editor) throwError('Editor not found');
    if (!isAttached(editor)) throwError('Editor is detached');
    editor.focus?.({ preventScroll: true });
    throwIfAborted(signal);
    if ('value' in editor) {
      const setter =
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set ||
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      if (setter) {
        setter.call(editor, prompt);
      } else {
        editor.value = prompt;
      }
      if ('selectionStart' in editor) {
        editor.selectionStart = editor.selectionEnd = editor.value.length;
      }
      editor.dispatchEvent(
        new InputEvent('beforeinput', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: prompt,
        })
      );
      editor.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          cancelable: true,
          inputType: 'insertText',
          data: prompt,
        })
      );
      editor.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (editor.isContentEditable) {
      editor.focus?.({ preventScroll: true });
      throwIfAborted(signal);
      const selection = window.getSelection();
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(editor);
        selection.removeAllRanges();
        selection.addRange(range);
        throwIfAborted(signal);
        if (document.execCommand('insertText', false, prompt)) {
          editor.dispatchEvent(new Event('change', { bubbles: true }));
          return;
        }
        throwIfAborted(signal);
        document.execCommand('delete', false);
      }
      try {
        const pasteEvent = new ClipboardEvent('paste', {
          bubbles: true,
          cancelable: true,
          composed: true,
        });
        const mockDataTransfer = {
          getData: (type) => (type.toLowerCase() === 'text/plain' ? prompt : ''),
          types: ['text/plain'],
          items: [{ kind: 'string', type: 'text/plain' }],
          files: [],
          setData: () => {},
          clearData: () => {},
        };
        Object.defineProperty(pasteEvent, 'clipboardData', { value: mockDataTransfer });
        throwIfAborted(signal);
        const notCancelled = editor.dispatchEvent(pasteEvent);
        if (notCancelled) {
          throwIfAborted(signal);
          editor.textContent = prompt;
          editor.dispatchEvent(
            new InputEvent('input', {
              bubbles: true,
              composed: true,
              inputType: 'insertText',
              data: prompt,
            })
          );
        }
      } catch (err) {
        throwIfAborted(signal);
        if (err?.name === 'AbortError') throw err;
        editor.textContent = prompt;
        editor.dispatchEvent(
          new InputEvent('input', {
            bubbles: true,
            composed: true,
            inputType: 'insertText',
            data: prompt,
          })
        );
      }
      editor.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    throwError('Unsupported editor type');
  }
  async function sendPrompt(
    prompt,
    { signal, waitForResponse = true, onSubmitting, onSubmitted } = {}
  ) {
    throwIfAborted(signal);
    if (waitForResponse) await waitForIdle({ signal });
    const editor = await waitForElement(() => getComposerEditor(), {
      signal,
      timeoutMs: 15e3,
      intervalMs: 200,
      description: 'Composer editor',
    });
    throwIfAborted(signal);
    const scrollTargets = getScrollTargets(editor);
    return withPreservedViewport(async () => {
      throwIfAborted(signal);
      setEditorValue(editor, prompt, { signal });
      let sendButton = null;
      try {
        sendButton = await waitForCondition(() => getSendButton(), {
          signal,
          timeoutMs: 5e3,
          intervalMs: 100,
          description: 'send button to enable',
        });
      } catch (err) {
        throwIfAborted(signal);
        if (err?.name !== 'TimeoutError') throw err;
        error('send button unavailable, falling back to Enter', formatError(err));
      }
      throwIfAborted(signal);
      const baseline = responseActivity.started;
      if (sendButton && safeClick(sendButton, { signal, onSubmitting })) {
        onSubmitted?.();
      } else if (editor.form && typeof editor.form.requestSubmit === 'function') {
        throwIfAborted(signal);
        onSubmitting?.();
        throwIfAborted(signal);
        editor.form.requestSubmit();
        onSubmitted?.();
      } else {
        dispatchEnterKey(editor, { signal, onSubmitting, onSubmitted });
      }
      if (waitForResponse) await waitForPromptProcessing({ signal, baseline });
      throwIfAborted(signal);
    }, scrollTargets);
  }

  // AI_Queue/providers/provider-base.js
  init_logging();

  // AI_Queue/core/selection-menu.js
  init_state();

  // AI_Queue/styles/selection-menu.css
  var selection_menu_default =
    ':root {\n  --pq-menu-bg: #202123;\n  --pq-menu-border: #444;\n  --pq-menu-btn-bg: #2a2a2a;\n  --pq-menu-btn-border: #555;\n  --pq-menu-btn-hover-bg: #343434;\n  --pq-menu-text: #fff;\n  --pq-menu-shadow: rgba(0, 0, 0, 0.45);\n}\n\n@media (prefers-color-scheme: light) {\n  :root {\n    --pq-menu-bg: #ffffff;\n    --pq-menu-border: #e5e7eb;\n    --pq-menu-btn-bg: #f3f4f6;\n    --pq-menu-btn-border: #d1d5db;\n    --pq-menu-btn-hover-bg: #e5e7eb;\n    --pq-menu-text: #111827;\n    --pq-menu-shadow: rgba(0, 0, 0, 0.15);\n  }\n}\n\n#pq-selection-menu {\n  position: fixed;\n  z-index: 2147483647;\n  display: none;\n  min-width: 180px;\n  padding: 6px;\n  border: 1px solid var(--pq-menu-border);\n  border-radius: 12px;\n  background: var(--pq-menu-bg);\n  box-shadow: 0 12px 30px var(--pq-menu-shadow);\n}\n\n#pq-selection-menu button {\n  appearance: none;\n  display: block;\n  width: 100%;\n  padding: 8px 12px;\n  border: 1px solid var(--pq-menu-btn-border);\n  border-radius: 10px;\n  background: var(--pq-menu-btn-bg);\n  color: var(--pq-menu-text);\n  cursor: pointer;\n  font: inherit;\n  text-align: left;\n}\n\n#pq-selection-menu button:hover {\n  background: var(--pq-menu-btn-hover-bg);\n}';

  // AI_Queue/core/selection-menu.js
  var SELECTION_MENU_ID = 'pq-selection-menu';
  var installed2 = false;
  function getSelectedPageText() {
    const selection = window.getSelection?.();
    if (!selection || selection.isCollapsed) return '';
    return selection.toString().trim();
  }
  function hideSelectionMenu() {
    const menu = document.querySelector(`#${SELECTION_MENU_ID}`);
    if (!menu) return;
    menu.hidden = true;
    menu.style.display = 'none';
  }
  function ensureSelectionMenu(onAddSelection) {
    let menu = document.querySelector(`#${SELECTION_MENU_ID}`);
    if (menu) return menu;
    if (!document.querySelector('#pq-selection-menu-styles')) {
      const style = document.createElement('style');
      style.id = 'pq-selection-menu-styles';
      style.textContent = selection_menu_default;
      document.head.appendChild(style);
    }
    menu = document.createElement('div');
    menu.id = SELECTION_MENU_ID;
    menu.hidden = true;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Add to Prompt Queue';
    button.addEventListener('click', () => {
      const prompt = menu.dataset.prompt || '';
      if (prompt) {
        onAddSelection(prompt);
      }
      hideSelectionMenu();
    });
    menu.appendChild(button);
    document.body.appendChild(menu);
    return menu;
  }
  function showSelectionMenu(selectionText, x, y, onAddSelection) {
    const menu = ensureSelectionMenu(onAddSelection);
    menu.dataset.prompt = selectionText;
    const margin = 12;
    const left = Math.min(x + margin, window.innerWidth - 200);
    const top = Math.min(y + margin, window.innerHeight - 64);
    menu.style.left = `${Math.max(8, left)}px`;
    menu.style.top = `${Math.max(8, top)}px`;
    menu.hidden = false;
    menu.style.display = 'block';
  }
  function addSelectionToQueue(createItem, renderQueue, saveQueue2, updateToolbarButton2) {
    return (selectionText) => {
      const prompt = selectionText.trim();
      if (!prompt) return;
      queueState.queue.push(createItem(prompt));
      updateToolbarButton2(
        document.querySelector('#pq-toolbar-button'),
        queueState.queue,
        queueState.running
      );
      renderQueue?.();
      saveQueue2();
    };
  }
  function installSelectionPromptMenu({
    createItem,
    renderQueue,
    saveQueue: saveQueue2,
    updateToolbarButton: updateToolbarButton2,
  }) {
    if (installed2) return;
    installed2 = true;
    const onAddSelection = addSelectionToQueue(
      createItem,
      renderQueue,
      saveQueue2,
      updateToolbarButton2
    );
    document.addEventListener(
      'contextmenu',
      (event) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.closest('#pq-panel') || target.closest(`#${SELECTION_MENU_ID}`)) {
          hideSelectionMenu();
          return;
        }
        const selectionText = getSelectedPageText();
        if (!selectionText) {
          hideSelectionMenu();
          return;
        }
        showSelectionMenu(selectionText, event.clientX, event.clientY, onAddSelection);
      },
      true
    );
    document.addEventListener('click', (event) => {
      const menu = document.querySelector(`#${SELECTION_MENU_ID}`);
      if (!menu) return;
      if (menu.contains(event.target)) return;
      hideSelectionMenu();
    });
    window.addEventListener('blur', hideSelectionMenu);
    window.addEventListener('scroll', hideSelectionMenu, true);
    window.addEventListener('resize', hideSelectionMenu);
  }

  // AI_Queue/providers/provider-base.js
  init_dom();
  init_utils();
  function queryPanel() {
    return document.querySelector('#pq-panel');
  }
  function queryInput() {
    return queryPanel()?.querySelector('#pq-input');
  }
  function queryAddButton() {
    return queryPanel()?.querySelector('#pq-add');
  }
  function createProvider(config) {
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
          retryBtn.textContent = '\u{1F504}';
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
          deleteBtn.textContent = '\u2715';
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
      saveQueue(queue, failedQueue, storageKey, loadedScope, previousScope);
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
      loadQueue(queue, failedQueue, storageKey, loadedScope);
    }
    function openChatManager() {
      openChatManagerWindow(
        storageKey,
        `${panelTitle} Prompt Manager`,
        document.querySelector('#pq-panel')
      );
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
            setStatus(
              panel,
              queueState.currentRetryCount
                ? `Retrying (${queueState.currentRetryCount}/${settings.maxRetries})`
                : 'Waiting to send'
            );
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
              await sleep(2e3);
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
              if (submitted && includeFailedQueue && !trackingFailed) {
                item.status = 'failed';
                queueState.failedQueue.push(item);
              }
              queueState.running = false;
              setStatus(
                panel,
                trackingFailed
                  ? 'Cannot confirm response completion; queue paused'
                  : 'Send failed; queue stopped'
              );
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

  // AI_Queue/core/bootstrap.js
  init_logging();
  init_state();
  init_ui2();
  function bootstrapQueueApp(provider) {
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
      const isNewConversation =
        (!previousScope || previousScope.pageId) && currentScope && !currentScope.pageId;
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
        } catch {}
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
      () => {
        provider.setupPanelDrag?.();
        setupPanelResize();
      },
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
      () => {
        provider.setupPanelDrag?.();
        setupPanelResize();
      },
      provider.ensureToolbarButton,
      refreshForCurrentUrl
    );
  }

  // AI_Queue/providers/chatgpt.js
  init_logging();

  // AI_Queue/providers/activation.js
  var ALL_BUNDLE_FLAG = '__AI_QUEUE_ALL_BUNDLE__';
  var ALL_BUNDLE_MARKER = 'data-ai-queue-all';
  function shouldBootstrapProvider() {
    return (
      globalThis[ALL_BUNDLE_FLAG] === true ||
      !globalThis.document?.documentElement?.hasAttribute(ALL_BUNDLE_MARKER)
    );
  }

  // AI_Queue/providers/chatgpt.js
  installResponseTracking();
  var STORAGE_KEY2 = 'pq-chatgpt-queue';
  var DOMAINS = ['chatgpt.com', 'chat.openai.com'];
  var draftPageIds = /* @__PURE__ */ new Map();
  function getDraftPageId(pathname) {
    if (!draftPageIds.has(pathname)) {
      const key = `pq-chatgpt-draft:${pathname}`;
      let id;
      try {
        id = sessionStorage.getItem(key) || crypto.randomUUID();
        sessionStorage.setItem(key, id);
      } catch {
        id = crypto.randomUUID();
      }
      draftPageIds.set(pathname, `__draft__:${id}`);
    }
    return draftPageIds.get(pathname);
  }
  function normalizeCode(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  function getCurrentChatGPTScope(url = globalThis.location?.href || '') {
    try {
      const parsedUrl = new URL(url, globalThis.location?.origin || 'https://example.com');
      const host = parsedUrl.hostname.toLowerCase();
      if (!DOMAINS.includes(host)) {
        return null;
      }
      const segments = parsedUrl.pathname.split('/').filter(Boolean);
      if (segments[0] === 'g' && segments[2] === 'c') {
        return {
          groupId: normalizeCode(segments[1]),
          chatId: normalizeCode(segments[3]),
        };
      }
      if (segments[0] === 'c') {
        return {
          chatId: normalizeCode(segments[1]),
        };
      }
      return {
        pageId: getDraftPageId(parsedUrl.pathname),
        ...(segments[0] === 'g' && segments[1] ? { groupId: segments[1] } : {}),
      };
    } catch (err) {
      error('Failed to parse URL for chat code:', err.message);
      return null;
    }
  }
  var chatgptProvider = createProvider({
    storageKey: STORAGE_KEY2,
    panelTitle: 'ChatGPT Prompt Queue',
    getCurrentScope: getCurrentChatGPTScope,
    includeFailedQueue: false,
    maxRetries: 0,
  });
  var bootstrap = () => {
    if (
      shouldBootstrapProvider() &&
      DOMAINS.includes(globalThis.location?.hostname.toLowerCase())
    ) {
      bootstrapQueueApp(chatgptProvider);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
  } else {
    bootstrap();
  }

  // AI_Queue/providers/gemini.js
  var STORAGE_KEY3 = 'pq-gemini-queue';
  var DOMAINS2 = ['gemini.google.com'];
  function normalizeCode2(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  function getCurrentGeminiChatCode(url = globalThis.location?.href || '') {
    try {
      const parsedUrl = new URL(url, globalThis.location?.origin || 'https://example.com');
      if (!DOMAINS2.includes(parsedUrl.hostname.toLowerCase())) {
        return null;
      }
      const segments = parsedUrl.pathname.split('/').filter(Boolean);
      if (segments[0] !== 'app') return null;
      return normalizeCode2(segments[1]);
    } catch {
      return null;
    }
  }
  var geminiProvider = createProvider({
    storageKey: STORAGE_KEY3,
    panelTitle: 'Gemini Prompt Queue',
    getCurrentScope: getCurrentGeminiChatCode,
    includeFailedQueue: true,
    maxRetries: 3,
    toolbarButtonClass: 'pq-toolbar',
  });
  var bootstrap2 = () => {
    if (
      shouldBootstrapProvider() &&
      DOMAINS2.includes(globalThis.location?.hostname.toLowerCase())
    ) {
      bootstrapQueueApp(geminiProvider);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap2, { once: true });
  } else {
    bootstrap2();
  }

  // AI_Queue/providers/notebook.js
  var STORAGE_KEY4 = 'pq-notebook-queue';
  var DOMAINS3 = ['notebook.google.com', 'notebooklm.google.com'];
  function normalizeCode3(value) {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  function getCurrentNotebookScope(url = globalThis.location?.href || '') {
    try {
      const parsedUrl = new URL(url, globalThis.location?.origin || 'https://example.com');
      if (!DOMAINS3.includes(parsedUrl.hostname.toLowerCase())) {
        return null;
      }
      const segments = parsedUrl.pathname.split('/').filter(Boolean);
      if (segments[0] !== 'notebook') return null;
      return normalizeCode3(segments[1]);
    } catch {
      return null;
    }
  }
  var notebookProvider = createProvider({
    storageKey: STORAGE_KEY4,
    panelTitle: 'Gemini Notebook Prompt Queue',
    getCurrentScope: getCurrentNotebookScope,
    includeFailedQueue: true,
    maxRetries: 3,
    toolbarButtonClass: 'pq-toolbar',
  });
  var bootstrap3 = () => {
    if (
      shouldBootstrapProvider() &&
      DOMAINS3.includes(globalThis.location?.hostname.toLowerCase())
    ) {
      bootstrapQueueApp(notebookProvider);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap3, { once: true });
  } else {
    bootstrap3();
  }
})();
//# sourceMappingURL=all.user.js.map
