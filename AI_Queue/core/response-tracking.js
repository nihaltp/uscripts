// Track responses independently of ChatGPT's changing DOM. Keep only a small
// framing tail, never prompts or answer text; return the original response intact.
export const responseActivity = {
  started: 0,
  pending: 0,
  completed: 0,
  failed: 0,
  error: '',
};

let installed = false;

function isConversationRequest(input, init, origin) {
  const method = init?.method || input?.method || 'GET';
  if (method.toUpperCase() !== 'POST') return false;
  try {
    const url = new URL(input?.url || input, origin);
    return ['chatgpt.com', 'chat.openai.com'].includes(url.hostname) &&
      /^\/(?:backend-api|backend-anon)\/(?:f\/)?conversation\/?$/.test(url.pathname);
  } catch {
    return false;
  }
}

export function installResponseTracking(target = globalThis) {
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
    } catch (error) {
      fail('The ChatGPT request failed before a response was received.');
      responseActivity.pending--;
      throw error;
    }

    if (!response.ok) {
      fail(`The ChatGPT request failed (HTTP ${response.status}).`);
      responseActivity.pending--;
      return response;
    }
    if (!response.body || !response.headers.get('content-type')?.includes('text/event-stream')) {
      // A JSON/websocket handshake is not evidence that the answer is finished.
      // The DOM must confirm completion, or processing will pause safely.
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
          completed ||= /(?:^|\r?\n)data:\s*\[DONE\](?:\r?\n|$)/.test(framing);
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
