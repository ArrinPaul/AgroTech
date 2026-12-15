import { useEffect, useState } from "react";

export interface QueuedAction {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: number;
}

const QUEUE_KEY = "stockledger_offline_queue";

export function getOfflineQueue(): QueuedAction[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as QueuedAction[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineAction(type: string, payload: Record<string, unknown>): QueuedAction {
  const entry: QueuedAction = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    type,
    payload,
    createdAt: Date.now(),
  };
  const next = [...getOfflineQueue(), entry];
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  } catch {
    /* storage full or unavailable */
  }
  return entry;
}

export function removeOfflineAction(id: string) {
  const next = getOfflineQueue().filter((a) => a.id !== id);
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export async function flushOfflineQueue(
  handler: (action: QueuedAction) => Promise<void>
): Promise<{ synced: number; failed: number }> {
  const queue = getOfflineQueue();
  let synced = 0;
  let failed = 0;
  for (const item of queue) {
    try {
      await handler(item);
      removeOfflineAction(item.id);
      synced++;
    } catch {
      failed++;
    }
  }
  return { synced, failed };
}

export function useOnlineStatus(): boolean {
  const [online, setOnline] = useState(() =>
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  return online;
}
