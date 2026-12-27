import { error, throwError, formatError } from './logging.js';
import { isAttached } from './utils.js';
import {
  getComposerEditor,
  getSendButton,
  safeClick,
  throwIfAborted,
  waitForCondition,
  waitForElement,
} from './dom.js';
import { waitForIdle, waitForPromptProcessing } from './generation.js';
import { responseActivity } from './response-tracking.js';

function isScrollableElement(element) {
  if (!element || !(element instanceof HTMLElement)) return false;

  const style = window.getComputedStyle(element);
  if (!style) return false;

  const overflowY = style.overflowY;
  const overflowX = style.overflowX;
  const canScrollY = /(auto|scroll|overlay)/i.test(overflowY) && element.scrollHeight > element.clientHeight;
  const canScrollX = /(auto|scroll|overlay)/i.test(overflowX) && element.scrollWidth > element.clientWidth;

  return canScrollY || canScrollX;
}

function getScrollTargets(element) {
  const targets = [];
  const seen = new Set();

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

export async function withPreservedViewport(action, targets = []) {
  const scrollTargets = targets.length > 0 ? targets : [window];
  const scrollPositions = new Map(scrollTargets.map((target) => [target, getScrollPosition(target)]));
  const originalAnchors = new Map();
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

  // Track short-lived user interactions so we don't fight user-initiated scrolls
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

export function dispatchEnterKey(target, { signal, onSubmitting, onSubmitted } = {}) {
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

// Set editor value
export function setEditorValue(editor, prompt, { signal } = {}) {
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
        clearData: () => {}
      };

      Object.defineProperty(pasteEvent, 'clipboardData', { value: mockDataTransfer });
      
      throwIfAborted(signal);
      const notCancelled = editor.dispatchEvent(pasteEvent);
      
      if (notCancelled) {
        throwIfAborted(signal);
        // If Lexical didn't intercept it, fallback to naive insertion
        editor.textContent = prompt;
        editor.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: prompt }));
      }
    } catch (err) {
      throwIfAborted(signal);
      if (err?.name === 'AbortError') throw err;
      editor.textContent = prompt;
      editor.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText', data: prompt }));
    }

    editor.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }

  throwError('Unsupported editor type');
}

// Send prompt
export async function sendPrompt(
  prompt,
  { signal, waitForResponse = true, onSubmitting, onSubmitted } = {}
) {
  throwIfAborted(signal);
  if (waitForResponse) await waitForIdle({ signal });

  const editor = await waitForElement(() => getComposerEditor(), {
    signal,
    timeoutMs: 15000,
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
        timeoutMs: 5000,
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
      // Acknowledge keydown before later events can observe cancellation.
      dispatchEnterKey(editor, { signal, onSubmitting, onSubmitted });
    }

    if (waitForResponse) await waitForPromptProcessing({ signal, baseline });
    throwIfAborted(signal);
  }, scrollTargets);
}
