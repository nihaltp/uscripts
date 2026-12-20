import { log } from './logging.js';
import { responseActivity } from './response-tracking.js';
import {
  findStopButton,
  getComposerEditor,
  getEditorText,
  getSendButton,
  hasBusyIndicators,
  throwIfAborted,
  waitForCondition,
} from './dom.js';

let lastGenerationLabel = '';

export function getGenerationState() {
  const editor = getComposerEditor();
  const sendButton = getSendButton({ includeDisabled: true });
  const stopButton = findStopButton();
  const hasPrompt = !!getEditorText(editor).trim();
  const busyIndicators = hasBusyIndicators();
  const generating = Boolean(
    responseActivity.pending > 0 ||
    stopButton || busyIndicators || (sendButton && sendButton.disabled && hasPrompt)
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

export function isGenerating() {
  return getGenerationState().generating;
}

// Wait for idle
export async function waitForIdle({ signal, timeoutMs = 0, intervalMs = 200 } = {}) {
  let idleSince = null;
  await waitForCondition(
    () => {
      if (getGenerationState().generating) {
        idleSince = null;
        return false;
      }
      idleSince ??= Date.now();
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

// Wait for generation start
export async function waitForGenerationStart({ signal, timeoutMs = 8000, intervalMs = 100 } = {}) {
  return waitForCondition(() => getGenerationState().generating, {
    signal,
    timeoutMs,
    intervalMs,
    description: 'Generation to start',
  });
}

// Wait for prompt processing
export async function waitForPromptProcessing({
  signal,
  baseline = responseActivity.started,
} = {}) {
  const startedAt = Date.now();
  let sawGeneration = false;
  let idleSince = null;

  const result = await waitForCondition(() => {
    const state = getGenerationState();
    sawGeneration ||= Boolean(state.stopButton || state.busyIndicators);
    const requestStarted = responseActivity.started > baseline;
    const requestCompleted = responseActivity.completed > baseline;

    if (responseActivity.failed > baseline) {
      return { error: responseActivity.error };
    }
    if (requestStarted && responseActivity.pending === 0 &&
        !requestCompleted && !sawGeneration) {
      return { error: 'The client did not expose a verifiable response stream.' };
    }
    if (!requestStarted && !sawGeneration && Date.now() - startedAt >= 8000) {
      return { error: 'No response activity was detected after sending.' };
    }

    if (state.generating || (!requestCompleted && !sawGeneration)) {
      idleSince = null;
      return false;
    }
    idleSince ??= Date.now();
    return Date.now() - idleSince >= 600;
  }, {
    signal,
    timeoutMs: 0,
    intervalMs: 100,
    description: 'AI response completion',
  });

  if (result.error) {
    const error = new Error(`${result.error} Queue paused; remaining prompts were not sent.`);
    error.name = 'ResponseTrackingError';
    throw error;
  }
  throwIfAborted(signal);
}
