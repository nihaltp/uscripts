import { error, log } from './logging.js';

const GLOBAL_CHAT_KEY = '__global__';
const DEFAULT_ITEM_STATUS = 'queued';
const DEFAULT_FAILED_STATUS = 'failed';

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

export function getQueueScopeKey(currentScope = null) {
  const scope = resolveScope(currentScope);
  return scope.chatId || scope.pageId || scope.groupId || GLOBAL_CHAT_KEY;
}

function hasItemScope(item) {
  return !!(item?.chatId || item?.chatCode || item?.pageId || item?.groupId);
}

export function applyScopeToQueuedItems(queue, failedQueue, currentScope = null, previousScope = null) {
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
    status: typeof item.status === 'string' && item.status.trim() ? item.status.trim() : defaultStatus,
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
  const seen = new Map();

  // Prefer each conversation's own bucket over the old project-wide mirrors.
  for (const canonical of [true, false]) {
    for (const [key, bucket] of Object.entries(buckets)) {
      for (const name of ['items', 'failedItems']) {
        for (const item of bucket[name]) {
          const target = item.chatId || item.pageId || item.chatCode || key;
          if ((target === key) !== canonical) continue;
          const identity = `${target}:${name}`;
          if (!seen.has(identity)) seen.set(identity, new Set());
          if (seen.get(identity).has(item.id)) continue;
          seen.get(identity).add(item.id);
          chats[target] ||= { items: [], failedItems: [] };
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

  const chatKey = toChatKey(normalizedItem.chatId || normalizedItem.pageId || normalizedItem.groupId);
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
    parsed.failedItems.forEach((item) => addLegacyItem(chats, item, DEFAULT_FAILED_STATUS, 'failedItems'));
  } else if (Array.isArray(parsed?.failedQueue)) {
    parsed.failedQueue.forEach((item) => addLegacyItem(chats, item, DEFAULT_FAILED_STATUS, 'failedItems'));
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

export function readScopedQueueData(storageKey = 'pq-queue-state') {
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

export function writeScopedQueueData(storageKey = 'pq-queue-state', data = {}) {
  try {
    const normalized = normalizeData(data);
    localStorage.setItem(storageKey, JSON.stringify(normalized));
  } catch (err) {
    error('Failed to write queue storage:', err);
  }
}

export function saveQueue(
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

export function loadQueue(
  queue,
  failedQueue,
  storageKey = 'pq-queue-state',
  currentScope = null
) {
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
