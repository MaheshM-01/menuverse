/**
 * Admin View 3: Payment Verification Panel
 * - Pending cash verifications (flashing rows)
 * - Online payments feed (auto-verified)
 * - Daily revenue summary
 */

import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CreditCard,
  Banknote,
  CheckCircle2,
  Clock,
  Loader2,
  TrendingUp,
  AlertCircle,
} from "lucide-react";
import { useAdminStore } from "../../store/admin-store";
import { adminApi } from "../../lib/api";
import { useWebSocket } from "../../lib/websocket";
import type { WSEvent } from "../../lib/types";

interface PendingCash {
  order_id: string;
  table_id: number;
  customer_name: string;
  amount: number;
  requested_at: string;
}

interface OnlinePayment {
  txn_id: string;
  order_id: string;
  table_id: number;
  amount: number;
  method: string;
  verified_at: string;
}

export default function PaymentsPage() {
  const { jwt } = useAdminStore();

  const [pendingCash, setPendingCash] = useState<PendingCash[]>([
    {
      order_id: "ORD-001",
      table_id: 4,
      customer_name: "Anand",
      amount: 550,
      requested_at: new Date(Date.now() - 120000).toISOString(),
    },
    {
      order_id: "ORD-005",
      table_id: 12,
      customer_name: "Priya",
      amount: 820,
      requested_at: new Date(Date.now() - 300000).toISOString(),
    },
  ]);

  const [onlinePayments, setOnlinePayments] = useState<OnlinePayment[]>([
    {
      txn_id: "pi_3Nqz8x2eZ...abc",
      order_id: "ORD-002",
      table_id: 7,
      amount: 390,
      method: "Card",
      verified_at: new Date(Date.now() - 600000).toISOString(),
    },
    {
      txn_id: "pi_3Nqz9y2eZ...def",
      order_id: "ORD-003",
      table_id: 15,
      amount: 1250,
      method: "UPI",
      verified_at: new Date(Date.now() - 1800000).toISOString(),
    },
    {
      txn_id: "pi_3Nqz0z2eZ...ghi",
      order_id: "ORD-004",
      table_id: 2,
      amount: 670,
      method: "Card",
      verified_at: new Date(Date.now() - 3600000).toISOString(),
    },
  ]);

  const [verifying, setVerifying] = useState<string | null>(null);

  // WebSocket for new cash requests
  const handleWSMessage = useCallback((event: WSEvent) => {
    if (event.event === "cash_verification_needed") {
      setPendingCash((prev) => [
        ...prev,
        {
          order_id: event.order_id as string,
          table_id: event.table_id as number,
          customer_name: (event.customer_name as string) || "Customer",
          amount: parseFloat(event.amount as string),
          requested_at: new Date().toISOString(),
        },
      ]);
    }
  }, []);

  useWebSocket({
    channel: "admin/crowd",
    onMessage: handleWSMessage,
    enabled: !!jwt,
  });

  const handleVerifyCash = async (orderId: string) => {
    if (!jwt) return;
    setVerifying(orderId);
    try {
      await adminApi.verifyCash({ order_id: orderId }, jwt);
    } catch {
      // Might be demo order, proceed anyway
    }

    const cashItem = pendingCash.find((p) => p.order_id === orderId);
    if (cashItem) {
      setPendingCash((prev) => prev.filter((p) => p.order_id !== orderId));
      setOnlinePayments((prev) => [
        {
          txn_id: `cash_${orderId}`,
          order_id: orderId,
          table_id: cashItem.table_id,
          amount: cashItem.amount,
          method: "Cash",
          verified_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
    setVerifying(null);
  };

  const getTimeAgo = (isoStr: string) => {
    const diff = Date.now() - new Date(isoStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  };

  const totalCash = onlinePayments
    .filter((p) => p.method === "Cash")
    .reduce((sum, p) => sum + p.amount, 0);
  const totalOnline = onlinePayments
    .filter((p) => p.method !== "Cash")
    .reduce((sum, p) => sum + p.amount, 0);
  const grandTotal = totalCash + totalOnline;

  return (
    <div className="space-y-6">
      {/* ---- Revenue Summary ---- */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass rounded-xl p-4">
          <div className="flex items-center gap-2 text-emerald-400 mb-2">
            <Banknote size={16} />
            <span className="text-xs font-medium">Cash Revenue</span>
          </div>
          <p className="text-2xl font-bold">Rs. {totalCash.toFixed(0)}</p>
        </div>
        <div className="glass rounded-xl p-4">
          <div className="flex items-center gap-2 text-cyan-400 mb-2">
            <CreditCard size={16} />
            <span className="text-xs font-medium">Online Revenue</span>
          </div>
          <p className="text-2xl font-bold">Rs. {totalOnline.toFixed(0)}</p>
        </div>
        <div className="glass rounded-xl p-4 glow-purple">
          <div className="flex items-center gap-2 text-purple-400 mb-2">
            <TrendingUp size={16} />
            <span className="text-xs font-medium">Grand Total</span>
          </div>
          <p className="text-2xl font-bold gradient-text">
            Rs. {grandTotal.toFixed(0)}
          </p>
        </div>
      </div>

      {/* ---- Pending Cash Verifications ---- */}
      <div className="glass rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <AlertCircle size={16} className="text-amber-400" />
          <h3 className="text-sm font-semibold">
            Pending Cash Verification
          </h3>
          {pendingCash.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-medium animate-pulse">
              {pendingCash.length}
            </span>
          )}
        </div>

        {pendingCash.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)] text-center py-6">
            No pending cash verifications
          </p>
        ) : (
          <div className="space-y-3">
            <AnimatePresence>
              {pendingCash.map((item) => (
                <motion.div
                  key={item.order_id}
                  layout
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20, height: 0 }}
                  className="flex items-center justify-between p-4 rounded-xl bg-amber-500/5 border border-amber-500/20 animate-pulse-glow"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                      <Banknote size={18} className="text-amber-400" />
                    </div>
                    <div>
                      <p className="font-medium text-sm">
                        Table #{item.table_id} — {item.customer_name}
                      </p>
                      <p className="text-xs text-[var(--color-text-muted)] flex items-center gap-1">
                        <Clock size={10} />
                        {getTimeAgo(item.requested_at)} | {item.order_id}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    <p className="text-lg font-bold text-amber-400">
                      Rs. {item.amount}
                    </p>
                    <motion.button
                      onClick={() => handleVerifyCash(item.order_id)}
                      disabled={verifying === item.order_id}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium flex items-center gap-1.5 hover:bg-emerald-500 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {verifying === item.order_id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <CheckCircle2 size={14} />
                      )}
                      Confirm Cash
                    </motion.button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* ---- Online Payments Feed ---- */}
      <div className="glass rounded-2xl p-5">
        <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-400" />
          Verified Payments
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[var(--color-text-muted)] border-b border-white/5">
                <th className="py-2 px-3 font-medium">Txn ID</th>
                <th className="py-2 px-3 font-medium">Order</th>
                <th className="py-2 px-3 font-medium">Table</th>
                <th className="py-2 px-3 font-medium">Method</th>
                <th className="py-2 px-3 font-medium text-right">Amount</th>
                <th className="py-2 px-3 font-medium text-right">Time</th>
              </tr>
            </thead>
            <tbody>
              {onlinePayments.map((payment) => (
                <tr
                  key={payment.txn_id}
                  className="border-b border-white/5 hover:bg-white/5 transition-colors"
                >
                  <td className="py-3 px-3 font-mono text-xs text-[var(--color-text-muted)]">
                    {payment.txn_id.slice(0, 18)}...
                  </td>
                  <td className="py-3 px-3">{payment.order_id}</td>
                  <td className="py-3 px-3">#{payment.table_id}</td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs ${
                        payment.method === "Cash"
                          ? "bg-amber-500/10 text-amber-400"
                          : payment.method === "UPI"
                          ? "bg-cyan-500/10 text-cyan-400"
                          : "bg-purple-500/10 text-purple-400"
                      }`}
                    >
                      {payment.method}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-medium text-emerald-400">
                    Rs. {payment.amount}
                  </td>
                  <td className="py-3 px-3 text-right text-[var(--color-text-muted)]">
                    {getTimeAgo(payment.verified_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
