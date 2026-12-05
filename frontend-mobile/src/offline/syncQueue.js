import { getCachedJson, setCachedJson } from './storage';

const QUEUE_KEY = 'pending_sync_queue';

export function generateIdempotencyKey() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function getSyncQueue(adapter = null) {
  return getCachedJson(QUEUE_KEY, [], adapter);
}

export async function enqueueOfflineAction(action, adapter = null) {
  const queue = await getSyncQueue(adapter);
  const entry = {
    id: generateIdempotencyKey(),
    type: action.type, // 'CREATE_APPOINTMENT' | 'UPDATE_PROFILE'
    payload: action.payload,
    idempotencyKey: action.idempotencyKey || generateIdempotencyKey(),
    status: 'PENDING_SYNC',
    retries: 0,
    nextRetryAt: 0,
    createdAt: new Date().toISOString(),
  };
  queue.push(entry);
  await setCachedJson(QUEUE_KEY, queue, adapter);
  return entry;
}

/**
 * Flush offline mutations sequentially with exponential backoff & server-wins conflict handling.
 */
export async function flushSyncQueue({ apiRequest, token, adapter = null, nowMs = Date.now() }) {
  if (!token) return { synced: 0, remaining: 0, conflicts: [] };

  const queue = await getSyncQueue(adapter);
  if (queue.length === 0) return { synced: 0, remaining: 0, conflicts: [] };

  const remaining = [];
  const conflicts = [];
  let synced = 0;

  for (const item of queue) {
    if (item.nextRetryAt && item.nextRetryAt > nowMs) {
      remaining.push(item);
      continue;
    }

    try {
      if (item.type === 'CREATE_APPOINTMENT') {
        await apiRequest('/appointments', {
          method: 'POST',
          token,
          body: {
            ...item.payload,
            idempotencyKey: item.idempotencyKey,
          },
        });
      } else if (item.type === 'UPDATE_PROFILE') {
        await apiRequest('/auth/profile', {
          method: 'PUT',
          token,
          body: item.payload,
        });
      }
      synced += 1;
    } catch (err) {
      // Server-wins: 4xx conflicts/validation errors are dropped and surfaced rather than retried forever.
      if (err.status >= 400 && err.status < 500) {
        conflicts.push({ id: item.id, type: item.type, message: err.message });
      } else {
        const retries = (item.retries || 0) + 1;
        const backoffMs = Math.min(60000, 2000 * Math.pow(2, retries - 1));
        remaining.push({
          ...item,
          retries,
          nextRetryAt: nowMs + backoffMs,
        });
      }
    }
  }

  await setCachedJson(QUEUE_KEY, remaining, adapter);
  return { synced, remaining: remaining.length, conflicts };
}
