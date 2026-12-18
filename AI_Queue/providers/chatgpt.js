import { createProvider } from './provider-base.js';
import { bootstrapQueueApp } from '../core/bootstrap.js';
import { error } from '../core/logging.js';
import { shouldBootstrapProvider } from './activation.js';
import { installResponseTracking } from '../core/response-tracking.js';

// Install before the app starts requests, including manually submitted prompts.
installResponseTracking();

const STORAGE_KEY = 'pq-chatgpt-queue';
const DOMAINS = ['chatgpt.com', 'chat.openai.com'];
const draftPageIds = new Map();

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

export function getCurrentChatGPTScope(url = globalThis.location?.href || '') {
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

export const chatgptProvider = createProvider({
  storageKey: STORAGE_KEY,
  panelTitle: 'ChatGPT Prompt Queue',
  getCurrentScope: getCurrentChatGPTScope,
  includeFailedQueue: false,
  maxRetries: 0,
});

const bootstrap = () => {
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
