/**
 * Offline Sync Orchestrator.
 * Replays queued orders with rate-limiting & conflict handling upon reconnection.
 */

import { offlineDB, OfflineOrderRecord } from "./offline-db";
import { isOnline, subscribeConnectivity } from "./connectivity";

type SyncCallback = (pendingCount: number, syncing: boolean) => void;
const syncListeners = new Set<SyncCallback>();

let isSyncing = false;
let pendingCount = 0;

function notify() {
  syncListeners.forEach((l) => l(pendingCount, isSyncing));
}

export function subscribeSyncStatus(cb: SyncCallback): () => void {
  syncListeners.add(cb);
  cb(pendingCount, isSyncing);
  return () => syncListeners.delete(cb);
}

export async function refreshPendingCount(): Promise<number> {
  const pending = await offlineDB.getPendingOrders();
  pendingCount = pending.length;
  notify();
  return pendingCount;
}

export async function syncOfflineQueue(): Promise<{ synced: number; failed: number }> {
  if (isSyncing || !isOnline()) {
    return { synced: 0, failed: 0 };
  }

  isSyncing = true;
  notify();

  let synced = 0;
  let failed = 0;

  try {
    const pendingOrders = await offlineDB.getPendingOrders();

    for (const order of pendingOrders) {
      if (order.sync_status === "CONFLICT") continue;

      try {
        const res = await fetch("/api/v1/kot/orders", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Idempotency-Key": order.idempotency_key,
          },
          body: JSON.stringify(order.order_payload),
        });

        if (res.ok || res.status === 409) {
          // 409 means already processed earlier (idempotent duplicate)
          await offlineDB.markOrderSynced(order.idempotency_key);
          synced++;
        } else if (res.status === 422 || res.status === 400) {
          const errData = await res.json().catch(() => ({ detail: "Order validation error" }));
          await offlineDB.markOrderConflict(order.idempotency_key, errData.detail);
          failed++;
        } else {
          // Network issue or 5xx, halt replay
          failed++;
          break;
        }

        // Rate-limiting: 250ms spacing between order replays
        await new Promise((r) => setTimeout(r, 250));

      } catch {
        failed++;
        break;
      }
    }
  } finally {
    isSyncing = false;
    await refreshPendingCount();
  }

  return { synced, failed };
}

// Auto-sync on reconnection
if (typeof window !== "undefined") {
  subscribeConnectivity((online) => {
    if (online) {
      syncOfflineQueue();
    }
  });
  refreshPendingCount();
}
