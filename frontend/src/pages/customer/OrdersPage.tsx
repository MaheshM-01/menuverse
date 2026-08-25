/**
 * Screen 6: Live Order Tracking
 * - Order Status Stepper & Real-time WebSocket updates
 * - Itemized Order Summary & Bill status
 * - Order Preparation Status displayed ONLY when a valid active order exists
 */

import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  CheckCircle2,
  ChefHat,
  Bell,
  UtensilsCrossed,
  Clock,
  Timer,
  ArrowRight,
  Utensils,
  Loader2,
  Plus,
} from "lucide-react";
import { useOrderStore } from "../../store/order-store";
import { useSessionStore } from "../../store/session-store";
import { useWebSocket } from "../../lib/websocket";
import { orderApi } from "../../lib/api";
import type { OrderTrackResponse, WSEvent } from "../../lib/types";
import VisualDiningTable from "../../components/VisualDiningTable";

const steps = [
  {
    key: "CONFIRMED",
    label: "Order Confirmed",
    desc: "Order received by kitchen",
    icon: CheckCircle2,
    color: "text-blue-400",
    bg: "bg-blue-500/20",
  },
  {
    key: "COOKING",
    label: "Cooking",
    desc: "Chef is preparing your food",
    icon: ChefHat,
    color: "text-orange-400",
    bg: "bg-orange-500/20",
  },
  {
    key: "READY",
    label: "Ready",
    desc: "Your food is ready! Heading to your table",
    icon: Bell,
    color: "text-emerald-400",
    bg: "bg-emerald-500/20",
  },
  {
    key: "SERVED",
    label: "Served",
    desc: "Enjoy your meal!",
    icon: UtensilsCrossed,
    color: "text-purple-400",
    bg: "bg-purple-500/20",
  },
];

export default function OrdersPage() {
  const navigate = useNavigate();
  const { order_id, status, eta_remaining, updateStatus, clearOrder } = useOrderStore();
  const { table_id, active_order_id, tenant_slug, isRegistered, setActiveOrderId } = useSessionStore();
  const [trackData, setTrackData] = useState<OrderTrackResponse | null>(null);
  const [etaCountdown, setEtaCountdown] = useState<number | null>(eta_remaining);
  const [loadingTrack, setLoadingTrack] = useState(true);

  // Load order details — active customer session order tracking & recovery!
  useEffect(() => {
    const oid = order_id || active_order_id;
    const activeTable = table_id || 1;

    const fetchOrder = async () => {
      setLoadingTrack(true);

      if (oid) {
        try {
          const data = (await orderApi.track(oid)) as OrderTrackResponse;
          if (data && data.order_id) {
            setTrackData(data);
            setActiveOrderId(data.order_id);
            updateStatus(data.status as "CONFIRMED" | "COOKING" | "READY" | "SERVED");
            if (data.ai_predicted_eta_min) {
              setEtaCountdown(data.ai_predicted_eta_min);
            }
            setLoadingTrack(false);
            return;
          }
        } catch {
          // Track by order ID failed — try table lookup below if session registered
        }
      }

      // If registered for an active table session, check for active kitchen order
      if (isRegistered) {
        try {
          const tableData = (await orderApi.getActiveTableOrder(activeTable)) as OrderTrackResponse;
          if (tableData && tableData.order_id) {
            setTrackData(tableData);
            setActiveOrderId(tableData.order_id);
            useOrderStore.getState().setOrder({
              order_id: tableData.order_id,
              status: tableData.status as "CONFIRMED",
              eta: tableData.ai_predicted_eta_min,
              total: typeof tableData.total_amount === "string" ? parseFloat(tableData.total_amount) : (tableData.total_amount || 0),
            });
            updateStatus(tableData.status as "CONFIRMED" | "COOKING" | "READY" | "SERVED");
            if (tableData.ai_predicted_eta_min) {
              setEtaCountdown(tableData.ai_predicted_eta_min);
            }
            setLoadingTrack(false);
            return;
          }
        } catch {
          // No active order on table
        }
      }

      clearStaleOrder();
      setLoadingTrack(false);
    };

    fetchOrder();
  }, [order_id, active_order_id, isRegistered, table_id]);

  const clearStaleOrder = () => {
    clearOrder();
    setActiveOrderId(null);
    setTrackData(null);
  };

  // WebSocket for real-time updates
  const handleWSMessage = useCallback(
    (event: WSEvent) => {
      if (event.event === "status_update" || event.event === "order_confirmed") {
        const newStatus = event.status as string;
        updateStatus(newStatus as "CONFIRMED" | "COOKING" | "READY" | "SERVED");

        if (newStatus === "READY" && navigator.vibrate) {
          navigator.vibrate([200, 100, 200]);
        }

        if (event.eta) {
          setEtaCountdown(event.eta as number);
        }
      }

      if (event.event === "payment_verified") {
        updateStatus("PAID" as "CONFIRMED");
        clearStaleOrder();
        navigate(tenant_slug ? `/r/${tenant_slug}/review` : "/customer/review");
      }
    },
    [updateStatus, navigate, tenant_slug]
  );

  useWebSocket({
    channel: `table/${table_id}`,
    onMessage: handleWSMessage,
    enabled: !!table_id,
  });

  // ETA countdown timer
  useEffect(() => {
    if (etaCountdown && etaCountdown > 0 && status === "COOKING") {
      const interval = setInterval(() => {
        setEtaCountdown((prev) => (prev && prev > 1 ? prev - 1 : 1));
      }, 60000);
      return () => clearInterval(interval);
    }
  }, [etaCountdown, status]);

  // Cap ETA dynamically to 1 to 5 minutes range for realistic fast dining experience
  const displayEtaMin = Math.min(5, Math.max(1, etaCountdown || 3));
  const currentStepIndex = steps.findIndex((s) => s.key === (status || "CONFIRMED"));

  if (loadingTrack) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4 text-purple-400 gap-3">
        <Loader2 size={36} className="animate-spin" />
        <p className="text-xs font-semibold text-gray-300">Checking kitchen status...</p>
      </div>
    );
  }

  // If NO active order exists or trackData is null, show clean empty state
  if (!trackData || (!order_id && !active_order_id)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="text-center space-y-4"
        >
          <div className="w-16 h-16 rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mx-auto text-purple-400 shadow-inner">
            <Utensils size={32} />
          </div>
          <h2 className="text-xl font-bold text-white">No Active Orders Currently</h2>
          <p className="text-xs text-gray-400 max-w-xs mx-auto">
            Browse our menu and place an order to track live kitchen preparation!
          </p>
          <button
            onClick={() => navigate(tenant_slug ? `/r/${tenant_slug}/menu` : "/menu")}
            className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer shadow-lg transition-all"
          >
            Browse Menu & Order Now
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-6 relative">
      {/* 📌 TOP-RIGHT FLOATING COMPACT ETA CORNER WIDGET */}
      {status !== "SERVED" && (
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="fixed top-16 right-4 z-40 px-3.5 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 border border-purple-400/40 rounded-full shadow-2xl flex items-center gap-2 text-white"
        >
          <div className="w-7 h-7 rounded-full bg-white/20 flex items-center justify-center animate-pulse">
            <Timer size={14} className="text-amber-300" />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider font-extrabold text-purple-200">
              Kitchen ETA
            </div>
            <div className="text-xs font-black text-white leading-tight">
              ~{displayEtaMin} mins left
            </div>
          </div>
        </motion.div>
      )}

      {/* 🪑 LUXURY INTERACTIVE VISUAL DINING TABLE WITH DYNAMIC ORDERED DISHES */}
      {trackData && trackData.items && trackData.items.length > 0 && (
        <VisualDiningTable
          items={trackData.items}
          orderStatus={status || "CONFIRMED"}
        />
      )}

      {/* ---- Order Status Stepper ---- */}
      <div className="glass rounded-2xl p-5 border border-purple-500/20 shadow-xl">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h2 className="text-base font-bold text-white">Order Preparation Status</h2>
          <button
            onClick={() => navigate(tenant_slug ? `/r/${tenant_slug}/menu` : "/menu")}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:scale-105 text-white font-bold text-xs cursor-pointer shadow-lg shadow-purple-500/25 flex items-center gap-1.5 transition-all"
          >
            <Plus size={14} strokeWidth={3} />
            <span>+ Add More Dishes</span>
          </button>
        </div>
        <div className="space-y-0">
          {steps.map((step, index) => {
            const isCompleted = index < currentStepIndex;
            const isCurrent = index === currentStepIndex;
            const isPending = index > currentStepIndex;
            const Icon = step.icon;

            return (
              <div key={step.key} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: index * 0.1 }}
                    className={`w-9 h-9 rounded-full flex items-center justify-center ${
                      isCompleted
                        ? "bg-emerald-500 text-white"
                        : isCurrent
                        ? step.bg + " ring-2 ring-current " + step.color
                        : "bg-white/5 text-gray-500"
                    }`}
                  >
                    <Icon size={16} />
                  </motion.div>
                  {index < steps.length - 1 && (
                    <div className={`w-0.5 h-10 ${isCompleted ? "bg-emerald-500" : "bg-white/10"}`} />
                  )}
                </div>

                <div className="pt-1.5 pb-5">
                  <p className={`font-semibold text-xs ${isPending ? "text-gray-500" : "text-white"}`}>
                    {step.label}
                    {isCurrent && (
                      <span className="ml-2 text-[10px] text-amber-400 font-bold font-mono">
                        (ACTIVE)
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-gray-400 mt-0.5">{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ---- Order Items ---- */}
      {trackData && trackData.items && trackData.items.length > 0 && (
        <div className="glass rounded-2xl p-4 border border-white/10 shadow-xl">
          <h3 className="text-xs font-semibold mb-2.5 flex items-center gap-1.5 text-gray-300">
            <Clock size={13} />
            Ordered Items ({trackData.items.length})
          </h3>
          <div className="space-y-1.5">
            {trackData.items.map((item, idx) => {
              const subtotalNum = typeof item.subtotal === "number" ? item.subtotal : (parseFloat(item.subtotal as any) || 0);
              return (
                <div key={item.id || idx} className="flex items-center justify-between py-1.5 border-b border-white/5 text-xs">
                  <div>
                    <p className="font-medium text-white">{item.dish_name || "Dish"}</p>
                    <p className="text-[10px] text-gray-400">Qty: {item.quantity}</p>
                  </div>
                  <p className="font-semibold text-white">Rs. {subtotalNum.toFixed(0)}</p>
                </div>
              );
            })}
            <div className="flex items-center justify-between pt-2 mt-1 border-t border-white/10 text-xs">
              <p className="font-bold text-gray-300">Total Active Bill</p>
              <p className="font-extrabold text-emerald-400 text-sm">
                Rs. {(typeof trackData.total_amount === "number" ? trackData.total_amount : (parseFloat(trackData.total_amount as any) || 0)).toFixed(0)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Served state — proceed to pay */}
      {status === "SERVED" && (
        <motion.button
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          onClick={() => navigate(tenant_slug ? `/r/${tenant_slug}/pay` : "/customer/pay")}
          className="w-full py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-cyan-600 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg"
        >
          Proceed to Bill & Payment
          <ArrowRight size={18} />
        </motion.button>
      )}
    </div>
  );
}
