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
  const { table_id, active_order_id, session_token, customer_id, tenant_slug, isRegistered, setActiveOrderId } = useSessionStore();
  const [trackData, setTrackData] = useState<OrderTrackResponse | null>(null);
  const [etaCountdown, setEtaCountdown] = useState<number | null>(eta_remaining);
  const [loadingTrack, setLoadingTrack] = useState(true);
  const [approvalCountdown, setApprovalCountdown] = useState<number | null>(null);

  // Load order details — ONLY for active order created in current customer session!
  useEffect(() => {
    const oid = order_id || active_order_id;

    if (!oid) {
      if (session_token || customer_id) {
        setLoadingTrack(true);
        orderApi
          .getMyActive(session_token || undefined, customer_id || undefined)
          .then((data: any) => {
            if (data && data.order_id) {
              setActiveOrderId(data.order_id);
              setTrackData(data);
              updateStatus(data.status as "CONFIRMED" | "COOKING" | "READY" | "SERVED");
              if (data.ai_predicted_eta_min) {
                setEtaCountdown(data.ai_predicted_eta_min);
              }
              if (data.approval_time_left_sec != null) {
                setApprovalCountdown(data.approval_time_left_sec);
              }
            } else {
              setTrackData(null);
            }
          })
          .catch(() => {
            setTrackData(null);
          })
          .finally(() => {
            setLoadingTrack(false);
          });
        return;
      }
      setLoadingTrack(false);
      setTrackData(null);
      return;
    }

    const fetchOrder = async () => {
      setLoadingTrack(true);
      try {
        const data = (await orderApi.track(oid)) as OrderTrackResponse;
        if (data && data.order_id) {
          setTrackData(data);
          updateStatus(data.status as "CONFIRMED" | "COOKING" | "READY" | "SERVED");
          if (data.ai_predicted_eta_min) {
            setEtaCountdown(data.ai_predicted_eta_min);
          }
          if (data.approval_time_left_sec != null) {
            setApprovalCountdown(data.approval_time_left_sec);
          }
        } else {
          clearStaleOrder();
        }
      } catch {
        clearStaleOrder();
      } finally {
        setLoadingTrack(false);
      }
    };

    fetchOrder();
  }, [order_id, active_order_id, session_token, customer_id]);

  const clearStaleOrder = () => {
    clearOrder();
    setActiveOrderId(null);
    setTrackData(null);
  };

  // WebSocket for real-time updates
  const handleWSMessage = useCallback(
    (event: WSEvent) => {
      if (event.event === "order_approved") {
        setTrackData((prev) => (prev ? { ...prev, approval_status: "APPROVED" } : null));
        updateStatus("CONFIRMED");
        if (event.eta) {
          setEtaCountdown(event.eta as number);
        }
      }

      if (event.event === "order_rejected") {
        setTrackData((prev) =>
          prev ? { ...prev, approval_status: "REJECTED", status: "CANCELLED", reject_reason: (event as any).reason } : null
        );
        updateStatus("CANCELLED" as any);
      }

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

  // 60-second approval grace countdown
  useEffect(() => {
    if (approvalCountdown != null && approvalCountdown > 0 && trackData?.approval_status === "PENDING") {
      const interval = setInterval(() => {
        setApprovalCountdown((prev) => {
          if (prev != null && prev > 1) return prev - 1;
          // Timer expired — auto-approve on client side
          setTrackData((td) => td ? { ...td, approval_status: "APPROVED" } : null);
          return 0;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [approvalCountdown, trackData?.approval_status]);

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
      <div style={{ padding: "3rem 1.5rem", textAlign: "center", fontFamily: "'Inter', sans-serif" }}>
        <div style={{ width: "70px", height: "70px", borderRadius: "50%", background: "#F3EDDF", color: "#B8962E", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1.25rem" }}>
          <UtensilsCrossed size={36} />
        </div>
        <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.4rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
          No Active Orders Tracked
        </h2>
        <p style={{ fontSize: "0.85rem", color: "#6B6B6B", maxWidth: "320px", margin: "0 auto 1.5rem" }}>
          Browse our menu and place an order to track live kitchen preparation!
        </p>
        <button
          onClick={() => navigate(tenant_slug ? `/r/${tenant_slug}/menu` : "/customer/menu")}
          style={{
            padding: "0.8rem 1.5rem",
            borderRadius: "12px",
            border: "none",
            background: "#B8962E",
            color: "#FFFFFF",
            fontWeight: 700,
            fontSize: "0.85rem",
            cursor: "pointer",
          }}
        >
          Browse Menu & Order Now
        </button>

        <div
          onClick={() =>
            navigate(
              tenant_slug
                ? `/r/${tenant_slug}/entertainment`
                : "/customer/entertainment"
            )
          }
          style={{
            marginTop: "1.5rem",
            padding: "0.85rem 1.15rem",
            background: "#FFFFFF",
            border: "1.5px solid #E5DFD3",
            borderRadius: "14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            cursor: "pointer",
            boxShadow: "0 4px 14px rgba(0,0,0,0.03)",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              textAlign: "left",
            }}
          >
            <span style={{ fontSize: "1.3rem" }}>♟️</span>
            <div>
              <div
                style={{
                  fontSize: "0.82rem",
                  fontWeight: 700,
                  color: "#1A1A1A",
                }}
              >
                Chef's Entertainment Hub 🎪
              </div>
              <div style={{ fontSize: "0.7rem", color: "#8E8373" }}>
                Play 3-Move Chess & Games on your table
              </div>
            </div>
          </div>
          <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#B8962E" }}>
            Play ➔
          </span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: "1.25rem", paddingBottom: "6rem", display: "flex", flexDirection: "column", gap: "1.25rem", fontFamily: "'Inter', sans-serif" }}>
      {/* TOP FLOATING COMPACT ETA WIDGET */}
      {status !== "SERVED" && (
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          style={{
            position: "fixed",
            top: "4.5rem",
            right: "1rem",
            zIndex: 40,
            padding: "0.4rem 0.85rem",
            background: "linear-gradient(135deg, #B8962E, #967822)",
            borderRadius: "20px",
            boxShadow: "0 4px 16px rgba(184, 150, 46, 0.3)",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            color: "#FFFFFF",
          }}
        >
          <Timer size={14} color="#FFFFFF" />
          <div>
            <div style={{ fontSize: "0.6rem", textTransform: "uppercase", fontWeight: 700, opacity: 0.9 }}>
              Kitchen ETA
            </div>
            <div style={{ fontSize: "0.75rem", fontWeight: 800 }}>
              ~{displayEtaMin} mins left
            </div>
          </div>
        </motion.div>
      )}

      {/* ORDER CALLING TOKEN BANNER */}
      {trackData && (trackData.token_display || trackData.sub_table_tab) && trackData.approval_status !== "REJECTED" && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: "linear-gradient(135deg, #1A1A1A 0%, #2D2D2D 100%)",
            borderRadius: "18px",
            padding: "1.15rem 1.25rem",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "0.5rem",
            boxShadow: "0 6px 20px rgba(0,0,0,0.15)",
            border: "1px solid rgba(184, 150, 46, 0.3)",
          }}
        >
          {/* Sub-table tab badge */}
          {trackData.sub_table_tab && (
            <div style={{ fontSize: "0.65rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.12em", color: "#B8962E", background: "rgba(184, 150, 46, 0.15)", padding: "0.2rem 0.7rem", borderRadius: "12px" }}>
              TABLE {trackData.sub_table_tab}
            </div>
          )}

          {/* Big token display */}
          {trackData.token_display && (
            <div style={{ fontSize: "2.5rem", fontWeight: 900, color: "#FFFFFF", fontFamily: "'Inter', monospace", letterSpacing: "-0.02em", lineHeight: 1 }}>
              {trackData.token_display}
            </div>
          )}

          {/* Diner name */}
          {trackData.customer_name && (
            <div style={{ fontSize: "0.8rem", fontWeight: 700, color: "#E5E0D5" }}>
              Diner: {trackData.customer_name}
            </div>
          )}

          {/* Instruction */}
          <div style={{ fontSize: "0.7rem", color: "#9E9E9E", textAlign: "center", lineHeight: 1.35, maxWidth: "280px", marginTop: "0.15rem" }}>
            Show Token {trackData.token_display || ""} or state your name to your server when dishes arrive.
          </div>
        </motion.div>
      )}

      {/* Waiter Eye Gate Status Banner */}
      {trackData?.approval_status === "PENDING" && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          style={{
            background: "linear-gradient(135deg, #FFFBEB, #FEF3C7)",
            border: "1.5px solid #F59E0B",
            borderRadius: "16px",
            padding: "1rem",
            display: "flex",
            alignItems: "center",
            gap: "0.85rem",
            boxShadow: "0 4px 12px rgba(245, 158, 11, 0.12)",
          }}
        >
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "12px",
              background: "rgba(245, 158, 11, 0.18)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#D97706",
              flexShrink: 0,
            }}
          >
            <Clock size={22} className="animate-spin" style={{ animationDuration: "4s" }} />
          </div>
          <div>
          <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#1A1A1A" }}>
              Awaiting Waiter 1-Tap Confirmation
            </div>
            <div style={{ fontSize: "0.75rem", color: "#B45309", marginTop: "2px", lineHeight: "1.2" }}>
              {approvalCountdown != null && approvalCountdown > 0
                ? `Auto-confirming to kitchen in ${approvalCountdown}s (or waiter 1-tap glance)...`
                : "Our server will glance at your table to confirm. Cooking begins right after!"}
            </div>
          </div>
        </motion.div>
      )}

      {trackData?.approval_status === "REJECTED" && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          style={{
            background: "linear-gradient(135deg, #FEF2F2, #FEE2E2)",
            border: "1.5px solid #EF4444",
            borderRadius: "16px",
            padding: "1rem",
            display: "flex",
            alignItems: "center",
            gap: "0.85rem",
          }}
        >
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "12px",
              background: "rgba(239, 68, 68, 0.18)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#DC2626",
              flexShrink: 0,
            }}
          >
            <UtensilsCrossed size={22} />
          </div>
          <div>
            <div style={{ fontSize: "0.85rem", fontWeight: 800, color: "#991B1B" }}>
              Order Not Confirmed
            </div>
            <div style={{ fontSize: "0.75rem", color: "#B91C1C", marginTop: "2px" }}>
              {trackData.reject_reason === "EMPTY_TABLE"
                ? "Table appeared empty or unoccupied. Please alert your server."
                : "One or more items became unavailable. Please speak with your server."}
            </div>
          </div>
        </motion.div>
      )}

      {/* ---- Order Status Stepper ---- */}
      <div style={{ background: "#FFFFFF", borderRadius: "16px", border: "1px solid #E5E0D5", padding: "1.25rem", boxShadow: "0 4px 16px rgba(0,0,0,0.03)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.25rem" }}>
          <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.2rem", fontWeight: 700, color: "#1A1A1A", margin: 0 }}>
            Order Preparation Status
          </h2>
          <button
            onClick={() => navigate(tenant_slug ? `/r/${tenant_slug}/menu` : "/customer/menu")}
            style={{
              padding: "0.45rem 0.85rem",
              borderRadius: "8px",
              border: "none",
              background: "#B8962E",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: "0.75rem",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.35rem",
            }}
          >
            <Plus size={14} strokeWidth={2.5} />
            + Add Dishes
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
          {steps.map((step, index) => {
            const isCompleted = index < currentStepIndex;
            const isCurrent = index === currentStepIndex;
            const isPending = index > currentStepIndex;
            const Icon = step.icon;

            return (
              <div key={step.key} style={{ display: "flex", gap: "1rem" }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: index * 0.1 }}
                    style={{
                      width: "36px",
                      height: "36px",
                      borderRadius: "50%",
                      background: isCompleted
                        ? "#22C55E"
                        : isCurrent
                        ? "#B8962E"
                        : "#F3EDDF",
                      color: isCompleted || isCurrent ? "#FFFFFF" : "#6B6B6B",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      boxShadow: isCurrent ? "0 4px 12px rgba(184, 150, 46, 0.3)" : "none",
                    }}
                  >
                    <Icon size={18} />
                  </motion.div>
                  {index < steps.length - 1 && (
                    <div style={{ width: "2px", height: "32px", background: isCompleted ? "#22C55E" : "#E5E0D5" }} />
                  )}
                </div>

                <div style={{ paddingTop: "0.25rem", paddingBottom: "1.25rem" }}>
                  <p style={{ fontSize: "0.85rem", fontWeight: 700, color: isPending ? "#9E9E9E" : "#1A1A1A", margin: 0 }}>
                    {step.label}
                    {isCurrent && (
                      <span style={{ marginLeft: "6px", fontSize: "0.65rem", color: "#B8962E", fontWeight: 800 }}>
                        (ACTIVE)
                      </span>
                    )}
                  </p>
                  <p style={{ fontSize: "0.75rem", color: "#6B6B6B", margin: "2px 0 0" }}>{step.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ---- Dining Table Entertainment Hub Callout ---- */}
      <motion.div
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.99 }}
        onClick={() =>
          navigate(
            tenant_slug
              ? `/r/${tenant_slug}/entertainment`
              : "/customer/entertainment"
          )
        }
        style={{
          background: "linear-gradient(135deg, #2D2318 0%, #1A140E 100%)",
          borderRadius: "18px",
          padding: "1rem 1.25rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          color: "#FFFFFF",
          cursor: "pointer",
          boxShadow: "0 6px 20px rgba(184, 150, 46, 0.15)",
          border: "1.5px solid #C5A572",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
          <div
            style={{
              width: "42px",
              height: "42px",
              borderRadius: "12px",
              background: "rgba(197, 165, 114, 0.2)",
              border: "1px solid #C5A572",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.3rem",
            }}
          >
            ♟️
          </div>
          <div>
            <div
              style={{
                fontWeight: 800,
                fontSize: "0.92rem",
                color: "#FDFBF7",
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
              }}
            >
              <span>Chef's Entertainment Hub 🎪</span>
              <span
                style={{
                  fontSize: "0.6rem",
                  background: "#B8962E",
                  padding: "1px 6px",
                  borderRadius: "10px",
                  fontWeight: 800,
                }}
              >
                GAMES
              </span>
            </div>
            <div
              style={{
                fontSize: "0.72rem",
                color: "#C5A572",
                marginTop: "2px",
              }}
            >
              Play Table Tic-Tac-Toe, Bill Roulette & Chess while your food is cooking!
            </div>
          </div>
        </div>
        <button
          style={{
            background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
            border: "none",
            borderRadius: "8px",
            padding: "0.45rem 0.85rem",
            color: "#FFFFFF",
            fontSize: "0.75rem",
            fontWeight: 700,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          Play Games ➔
        </button>
      </motion.div>

      {/* ---- Order Items ---- */}
      {trackData && trackData.items && trackData.items.length > 0 && (() => {
        const groupedItemsMap = new Map<string, { dish_name: string; quantity: number; subtotal: number }>();
        trackData.items.forEach((item) => {
          const key = item.dish_name || `Dish #${item.dish_id}`;
          const qty = item.quantity || 1;
          const sub = parseFloat(item.unit_price || "0") * qty;
          const existing = groupedItemsMap.get(key);
          if (existing) {
            existing.quantity += qty;
            existing.subtotal += sub;
          } else {
            groupedItemsMap.set(key, { dish_name: key, quantity: qty, subtotal: sub });
          }
        });
        const groupedItems = Array.from(groupedItemsMap.values());

        return (
          <div style={{ background: "#FFFFFF", borderRadius: "16px", border: "1px solid #E5E0D5", padding: "1.25rem" }}>
            <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.05rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.85rem" }}>
              Itemized Order List
            </h3>
            <div style={{ borderBottom: "1px solid #EDE8DD", paddingBottom: "0.5rem", marginBottom: "0.85rem" }}>
              {groupedItems.map((gItem, gIdx) => (
                <div key={gIdx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.35rem 0", fontSize: "0.8rem" }}>
                  <span style={{ fontWeight: 600, color: "#1A1A1A" }}>
                    x{gItem.quantity} {gItem.dish_name}
                  </span>
                  <span style={{ fontWeight: 700, color: "#1A1A1A" }}>
                    ₹{gItem.subtotal}
                  </span>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: "0.75rem", color: "#6B6B6B", fontWeight: 600 }}>Total Order Value</span>
              <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "#B8962E" }}>
                ₹{trackData.total_amount}
              </span>
            </div>
          </div>
        );
      })()}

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
