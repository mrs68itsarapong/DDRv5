export interface OfflineQueueItem {
  id: string;
  type: 'request' | 'evaluation' | 'satisfaction';
  endpoint: string;
  payload: Record<string, unknown>;
  createdAt: string;
  label: string;
}

const QUEUE_KEY = 'pch_offline_queue_v1';
const CACHE_TRACKER_KEY = 'pch_cached_tracker_v1';

export function getOfflineQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineItem(item: Omit<OfflineQueueItem, 'id' | 'createdAt'>): OfflineQueueItem[] {
  const queue = getOfflineQueue();
  const next: OfflineQueueItem[] = [
    ...queue,
    {
      ...item,
      id: `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
    },
  ];
  localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  return next;
}

export function saveOfflineQueue(items: OfflineQueueItem[]): void {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

export async function flushOfflineQueue(authToken?: string | null): Promise<{
  syncedCount: number;
  remainingCount: number;
}> {
  const queue = getOfflineQueue();
  if (queue.length === 0 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { syncedCount: 0, remainingCount: queue.length };
  }

  const remaining: OfflineQueueItem[] = [];
  let syncedCount = 0;

  for (const item of queue) {
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }
      const res = await fetch(item.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...item.payload,
          offlineQueuedAt: item.createdAt,
        }),
      });
      if (res.ok || (res.status >= 400 && res.status < 500)) {
        // Count ok as synced; discard unrecoverable 4xx client validation items so queue doesn't deadlock
        if (res.ok) syncedCount += 1;
      } else {
        remaining.push(item);
      }
    } catch {
      remaining.push(item);
    }
  }

  saveOfflineQueue(remaining);
  return { syncedCount, remainingCount: remaining.length };
}

export function cacheTrackingResults(results: unknown[]): void {
  try {
    localStorage.setItem(CACHE_TRACKER_KEY, JSON.stringify(results));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedTrackingResults<T>(): T[] {
  try {
    const raw = localStorage.getItem(CACHE_TRACKER_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}
