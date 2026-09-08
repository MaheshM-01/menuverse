/**
 * Floating Offline Mode & Sync Banner.
 * Displays connection state, pending order queue, and manual "Sync Now" trigger.
 */

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { WifiOff, RefreshCw, CheckCircle2, AlertTriangle } from "lucide-react";
import { useConnectivity } from "../lib/connectivity";
import { subscribeSyncStatus, syncOfflineQueue, refreshPendingCount } from "../lib/offline-sync";

export default function OfflineBanner() {
  const { online, checkNow } = useConnectivity();
  const [pendingOrders, setPendingOrders] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSyncedToast, setShowSyncedToast] = useState(false);

  useEffect(() => {
    return subscribeSyncStatus((count, syncing) => {
      setPendingOrders(count);
      setIsSyncing(syncing);
    });
  }, []);

  const handleManualSync = async () => {
    await checkNow();
    const res = await syncOfflineQueue();
    if (res.synced > 0) {
      setShowSyncedToast(true);
      setTimeout(() => setShowSyncedToast(false), 3000);
    }
  };

  if (online && pendingOrders === 0 && !showSyncedToast) {
    return null;
  }

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md pointer-events-none">
      <AnimatePresence>
        {!online && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="p-3.5 rounded-xl border shadow-xl bg-amber-950/90 text-amber-100 backdrop-blur-md flex items-center justify-between pointer-events-auto border-amber-700/50"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-900/60 flex items-center justify-center text-amber-400">
                <WifiOff size={16} />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Offline Mode Active
                </div>
                <div className="text-xs text-amber-200/80">
                  {pendingOrders > 0
                    ? `${pendingOrders} order(s) queued locally`
                    : "Browsing cached menu"}
                </div>
              </div>
            </div>

            <button
              onClick={handleManualSync}
              disabled={isSyncing}
              className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              <RefreshCw size={12} className={isSyncing ? "animate-spin" : ""} />
              {isSyncing ? "Syncing..." : "Sync"}
            </button>
          </motion.div>
        )}

        {online && showSyncedToast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="p-3 rounded-xl border shadow-xl bg-emerald-950/90 text-emerald-100 backdrop-blur-md flex items-center gap-2.5 pointer-events-auto border-emerald-700/50"
          >
            <CheckCircle2 size={16} className="text-emerald-400" />
            <span className="text-xs font-medium">All queued offline orders synced successfully!</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
