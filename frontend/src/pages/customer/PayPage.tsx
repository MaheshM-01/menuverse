/**
 * Screen 7: Payment — Before OR After Food
 * - Bill summary with tax breakdown
 * - Two paths: Online (Stripe mock) and Cash at Table
 * - Both paths end at Review modal via WebSocket
 */

import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CreditCard,
  Banknote,
  CheckCircle2,
  Loader2,
  ArrowRight,
  Receipt,
  Shield,
} from "lucide-react";
import { useSessionStore } from "../../store/session-store";
import { useOrderStore } from "../../store/order-store";
import { useWebSocket } from "../../lib/websocket";
import { paymentApi } from "../../lib/api";
import type { WSEvent } from "../../lib/types";

type PaymentState = "select" | "processing" | "waiting_cash" | "success";

export default function PayPage() {
  const navigate = useNavigate();
  const { customer_id, table_id, active_order_id } = useSessionStore();
  const { total_amount, markPaid } = useOrderStore();

  const [payState, setPayState] = useState<PaymentState>("select");
  const [error, setError] = useState("");

  // WebSocket for payment confirmation
  const handleWSMessage = useCallback(
    (event: WSEvent) => {
      if (event.event === "payment_verified" && event.status === "PAID") {
        setPayState("success");
        markPaid();
        // Auto-redirect to review after 2s
        setTimeout(() => navigate("/customer/review"), 2000);
      }
    },
    [markPaid, navigate]
  );

  useWebSocket({
    channel: `table/${table_id}`,
    onMessage: handleWSMessage,
    enabled: !!table_id,
  });

  const handleOnlinePayment = async () => {
    if (!active_order_id) return;
    setPayState("processing");
    setError("");

    try {
      await paymentApi.createIntent({ order_id: active_order_id });
      setPayState("success");
      markPaid();
      setTimeout(() => navigate("/customer/review"), 2000);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Payment failed";
      setError(message);
      setPayState("select");
    }
  };

  const handleCashPayment = async () => {
    if (!active_order_id || !customer_id) return;
    setPayState("processing");
    setError("");

    try {
      await paymentApi.requestCash({
        order_id: active_order_id,
        customer_id,
      });
      setPayState("waiting_cash");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Cash request failed";
      setError(message);
      setPayState("select");
    }
  };

  const tax = total_amount * 0.05;
  const grandTotal = total_amount + tax;

  // Success state
  if (payState === "success") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 200 }}
          className="text-center"
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring" }}
            className="w-20 h-20 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-4"
          >
            <CheckCircle2 size={48} className="text-emerald-400" />
          </motion.div>
          <h2 className="text-2xl font-bold mb-2">Payment Successful!</h2>
          <p className="text-[var(--color-text-secondary)]">
            Redirecting to review...
          </p>
        </motion.div>
      </div>
    );
  }

  // Waiting for cash verification
  if (payState === "waiting_cash") {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center glass rounded-2xl p-8 max-w-sm mx-auto"
        >
          <motion.div
            animate={{ scale: [1, 1.1, 1] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="w-16 h-16 rounded-full bg-amber-500/20 flex items-center justify-center mx-auto mb-4"
          >
            <Banknote size={32} className="text-amber-400" />
          </motion.div>
          <h2 className="text-xl font-bold mb-2">Waiting for Verification</h2>
          <p className="text-[var(--color-text-secondary)] text-sm mb-4">
            The manager has been notified. Please hand over{" "}
            <strong className="text-emerald-400">
              Rs. {grandTotal.toFixed(0)}
            </strong>{" "}
            cash to the staff.
          </p>
          <motion.div
            animate={{ opacity: [0.3, 1, 0.3] }}
            transition={{ duration: 1.5, repeat: Infinity }}
            className="flex items-center justify-center gap-2 text-sm text-amber-400"
          >
            <Loader2 size={16} className="animate-spin" />
            Awaiting confirmation...
          </motion.div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-4">
      {/* ---- Bill Summary ---- */}
      <div className="glass rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <Receipt size={18} className="text-purple-400" />
          <h2 className="text-lg font-bold">Bill Summary</h2>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-sm">
            <span className="text-[var(--color-text-secondary)]">Subtotal</span>
            <span>Rs. {total_amount.toFixed(0)}</span>
          </div>
          <div className="flex items-center justify-between text-sm">
            <span className="text-[var(--color-text-secondary)]">
              GST (5%)
            </span>
            <span>Rs. {tax.toFixed(0)}</span>
          </div>
          <div className="border-t border-white/10 pt-3 flex items-center justify-between">
            <span className="font-semibold">Grand Total</span>
            <span className="text-xl font-bold text-emerald-400">
              Rs. {grandTotal.toFixed(0)}
            </span>
          </div>
        </div>
      </div>

      {/* ---- Payment Methods ---- */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-[var(--color-text-secondary)] px-1">
          Choose Payment Method
        </h3>

        {/* Online Payment */}
        <motion.button
          onClick={handleOnlinePayment}
          disabled={payState === "processing" || !active_order_id}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="w-full glass rounded-2xl p-5 flex items-center gap-4 glass-hover transition-all disabled:opacity-50 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-cyan-500/20 flex items-center justify-center">
            <CreditCard size={24} className="text-cyan-400" />
          </div>
          <div className="flex-1 text-left">
            <p className="font-semibold">Pay Online</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              Card / UPI — Auto verified
            </p>
          </div>
          <div className="flex items-center gap-1 text-xs text-emerald-400">
            <Shield size={12} />
            Secure
          </div>
          <ArrowRight
            size={18}
            className="text-[var(--color-text-muted)]"
          />
        </motion.button>

        {/* Cash Payment */}
        <motion.button
          onClick={handleCashPayment}
          disabled={payState === "processing" || !active_order_id}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="w-full glass rounded-2xl p-5 flex items-center gap-4 glass-hover transition-all disabled:opacity-50 cursor-pointer"
        >
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 flex items-center justify-center">
            <Banknote size={24} className="text-amber-400" />
          </div>
          <div className="flex-1 text-left">
            <p className="font-semibold">Pay Cash</p>
            <p className="text-xs text-[var(--color-text-muted)]">
              Cash at table — Manager verified
            </p>
          </div>
          <ArrowRight
            size={18}
            className="text-[var(--color-text-muted)]"
          />
        </motion.button>
      </div>

      {/* Processing spinner */}
      {payState === "processing" && (
        <div className="text-center py-4">
          <Loader2 size={24} className="animate-spin text-purple-400 mx-auto" />
          <p className="text-sm text-[var(--color-text-muted)] mt-2">
            Processing payment...
          </p>
        </div>
      )}

      {/* Error */}
      {error && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center"
        >
          {error}
        </motion.div>
      )}

      {!active_order_id && (
        <div className="text-center py-4">
          <p className="text-sm text-[var(--color-text-muted)]">
            No active order to pay. Place an order first.
          </p>
        </div>
      )}
    </div>
  );
}
