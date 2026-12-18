import { error, log } from './logging.js';
import { isActionButtonElement, isAttached, isVisible } from './utils.js';

export function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw signal.reason?.name === 'AbortError'
      ? signal.reason
      : new DOMException('The operation was aborted.', 'AbortError');
  }
}

export function waitForCondition(
  predicate,
  { signal, timeoutMs = 10000, intervalMs = 100, description = 'condition' } = {}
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

export function waitForElement(getter, options = {}) {
  return waitForCondition(() => getter(), options);
}

export function safeClick(element, { signal, onSubmitting } = {}) {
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
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return true;
}

export function getEditorText(editor) {
  if (!editor) return '';
  if ('value' in editor) return String(editor.value || '');
  return String(editor.textContent || '');
}

export function isEditableCandidate(element) {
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

export function scoreEditor(editor) {
  const rect = editor.getBoundingClientRect();
  let score = rect.top;

  if (editor === document.activeElement) score += 1000;
  if (editor.matches('textarea')) score += 100;
  if (editor.matches('[contenteditable="true"]')) score += 80;
  if ((editor.getAttribute('role') || '').toLowerCase() === 'textbox') score += 60;
  if (editor.closest('form')) score += 30;
  if (editor.closest('[role="form"]')) score += 20;
  if (rect.bottom > window.innerHeight * 0.5) score += 50;

  return score;
}

export function getComposerEditor() {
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

export function getComposerHost(editor = getComposerEditor()) {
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

export function getButtonLabel(button) {
  return [button.getAttribute('aria-label'), button.getAttribute('title'), button.textContent]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isActionButtonVisible(button) {
  return isAttached(button) && isVisible(button);
}

export function getSendButton({ includeDisabled = false } = {}) {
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
  if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
  // An answer may still be streaming while the user is scrolled away from it.
  return element.getClientRects().length > 0;
}

export function findStopButton() {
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
      const button = [...root.querySelectorAll(selector)].find(isGenerationIndicatorVisible) || null;
      if (button) {
        log('stop button found', button);
        return button;
      }
    }
  }

  return null;
}

export function hasBusyIndicators() {
  const selectors =
    '[data-is-streaming="true"], [data-is-generating="true"], .result-streaming, ' +
    '[aria-busy="true"], [data-loading="true"], [role="progressbar"]';
  return getGenerationRoots().some(
    (root) =>
      (root.matches(selectors) && isGenerationIndicatorVisible(root)) ||
      [...root.querySelectorAll(selectors)].some(isGenerationIndicatorVisible)
  );
}

export function findRetryButton(promptText = null) {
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

      if (previousLower.includes(promptLower) || promptLower.includes(previousLower.slice(0, 50))) {
        log('retry button found and correlated with prompt', button);
        return button;
      }
    }
  }

  return null;
}

export function hasErrorState(promptText = null) {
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
        log('error state detected (no prompt correlation)', { selector, text: text.slice(0, 50) });
        return true;
      }

      const messageContainer = element.closest('[data-message-author-role="assistant"]');
      if (!messageContainer) continue;

      const previousSibling = messageContainer.previousElementSibling;
      if (!previousSibling) continue;

      const previousText = previousSibling.textContent || '';
      const promptLower = promptText.toLowerCase().trim();
      const previousLower = previousText.toLowerCase();

      if (previousLower.includes(promptLower) || promptLower.includes(previousLower.slice(0, 50))) {
        log('error state detected and correlated with prompt', { selector, text: text.slice(0, 50) });
        return true;
      }
    }
  }

  return false;
}
