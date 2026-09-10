/**
 * Screen 5: Cart & Active Table Bill Summary
 * - Displays unplaced cart items with quantity +/- controls
 * - Displays Active Table Bill & Placed Orders when customer has placed dishes in kitchen
 * - + Add More Dishes button for seamless re-ordering
 * - Animated Order Confirmation Transition Modal to Orders Tab
 */

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  Sparkles,
  ArrowRight,
  UtensilsCrossed,
  Utensils,
  CheckCircle,
  MessageSquare,
  Loader2,
  ChefHat,
  CheckCircle2,
  Hotel,
} from "lucide-react";
import { useCartStore } from "../../store/cart-store";
import { useSessionStore } from "../../store/session-store";
import { useOrderStore } from "../../store/order-store";
import { customerApi, orderApi, recommendationApi, tableLockApi } from "../../lib/api";
import { isOnline } from "../../lib/connectivity";
import { offlineDB } from "../../lib/offline-db";
import { refreshPendingCount } from "../../lib/offline-sync";
import VisualDiningTable from "../../components/VisualDiningTable";
import { TablePinModal } from "../../components/customer/TablePinModal";
import { CustomerPhoneOtpModal } from "../../components/customer/CustomerPhoneOtpModal";
import type {
  OrderResponse,
  RecommendationsRes,
  RecommendationItem,
  OrderTrackResponse,
  OrderItemResponse,
} from "../../lib/types";

export default function CartPage() {
  const navigate = useNavigate();
  const { items, running_total, updateQuantity, updateNotes, removeItem } =
    useCartStore();
  const { customer_id, table_id, destination, qr_mode, tenant_slug, tenant_name, order_mode, setTableId, name, phone_number, is_phone_verified, table_pin_token } = useSessionStore();
  const { active_order_id, setActiveOrderId } = useSessionStore();
  const { setOrder } = useOrderStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [expandedNotes, setExpandedNotes] = useState<string | null>(null);
  const [orderPlacingAnimation, setOrderPlacingAnimation] = useState(false);
  const [activeOrderTrack, setActiveOrderTrack] = useState<OrderTrackResponse | null>(null);
  const [showPinModal, setShowPinModal] = useState(false);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [otpRequiredReason, setOtpRequiredReason] = useState<string | undefined>(undefined);

  // Table number input & validation for Just-in-Time Dine-In assignment
  const [tableInput, setTableInput] = useState<string>(table_id ? String(table_id) : "");
  const [validatingTable, setValidatingTable] = useState(false);
  const [tableValidation, setTableValidation] = useState<{ valid: boolean; message: string; table_id?: number; is_companion?: boolean } | null>(null);
  const [isEditingTable, setIsEditingTable] = useState(!table_id && order_mode !== "TAKEAWAY" && !destination && qr_mode !== "ROOM" && qr_mode !== "ZONE");

  const getApiHost = () => {
    return (
      (typeof window !== "undefined" && (window as any).__API_HOST__) ||
      (import.meta as any).env?.VITE_API_BASE_URL?.replace(/\/api\/v1\/?$/, "") ||
      "http://localhost:8000"
    );
  };

  const handleValidateTable = async (inputNum: string) => {
    const tn = inputNum.trim();
    if (!tn) {
      setTableValidation({ valid: false, message: "Please enter your table number." });
      return null;
    }
    setValidatingTable(true);
    try {
      const host = getApiHost();
      const targetSlug = tenant_slug || window.location.pathname.split("/")[2] || "";
      const res = await fetch(`${host}/api/v1/admin/tables/public/${targetSlug}/validate/${encodeURIComponent(tn)}`);
      const data = await res.json();
      if (!res.ok || !data.valid) {
        const errorMsg =
          (typeof data.detail === "object" ? data.detail?.message : data.detail) ||
          data.message ||
          `Table ${tn} not found. Please check your table standee.`;
        setTableValidation({
          valid: false,
          message: errorMsg,
        });
        return null;
      }
      if (!data.can_join) {
        setTableValidation({
          valid: false,
          message: data.message || `Table ${tn} is currently being cleaned. Please wait a moment.`,
        });
        return null;
      }
      setTableValidation({
        valid: true,
        message: data.is_companion ? `Table ${tn}: Joining active table party!` : `Table ${tn} verified & ready!`,
        table_id: data.table_id,
        is_companion: data.is_companion,
      });
      setTableId(data.table_id);
      setIsEditingTable(false);
      return data.table_id as number;
    } catch {
      const parsedId = parseInt(tn, 10);
      if (!isNaN(parsedId) && parsedId > 0) {
        setTableValidation({ valid: true, message: `Table ${tn} confirmed.`, table_id: parsedId });
        setTableId(parsedId);
        setIsEditingTable(false);
        return parsedId;
      }
      setTableValidation({ valid: false, message: "Invalid table number. Please check your table standee." });
      return null;
    } finally {
      setValidatingTable(false);
    }
  };

  // Fetch live active order track details — ONLY for active order created in current customer session!
  useEffect(() => {
    const fetchActiveTrack = async () => {
      if (active_order_id) {
        try {
          const res = (await orderApi.track(active_order_id)) as OrderTrackResponse;
          if (res && res.order_id && res.items && res.items.length > 0) {
            setActiveOrderTrack(res);
            return;
          }
        } catch {
          setActiveOrderTrack(null);
        }
      } else {
        setActiveOrderTrack(null);
      }
    };

    fetchActiveTrack();
  }, [active_order_id, items]);

  // Fetch AI recommendations based on first item in cart
  useEffect(() => {
    if (items.length > 0) {
      loadRecommendations(items[0].dish_id);
    }
  }, [items]);

  const loadRecommendations = async (dishId: string) => {
    try {
      const data = (await recommendationApi.get(dishId)) as RecommendationsRes;
      const cartIds = new Set(items.map((i) => i.dish_id));
      setRecommendations(
        data.recommendations.filter((r) => !cartIds.has(r.id)).slice(0, 3)
      );
    } catch {
      // Silently fail
    }
  };

  const isUUID = (str?: string | null) =>
    !!str && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(str);

  const handlePlaceOrder = async () => {
    if (items.length === 0) return;

    setLoading(true);
    setError("");

    // Offline checkout mode
    if (!isOnline()) {
      const offlineKey = crypto.randomUUID();
      const targetSlug = tenant_slug || window.location.pathname.split("/")[2] || "";
      const orderItems = items.map((item) => ({
        dish_id: item.dish_id,
        quantity: item.quantity,
        special_instructions: (item as any).notes || "",
      }));

      await offlineDB.saveOrder(
        {
          idempotency_key: offlineKey,
          table_number: table_id || (tableInput ? parseInt(tableInput, 10) : 0),
          customer_name: "Guest",
          customer_phone: "0000000000",
          items: orderItems,
          payment_method: "CASH",
        },
        offlineKey
      );
      await refreshPendingCount();
      useCartStore.getState().clearCart();
      setLoading(false);
      setOrderPlacingAnimation(true);
      setTimeout(() => {
        navigate(`/r/${targetSlug}/menu`, { replace: true });
      }, 1200);
      return;
    }

    try {
      let activeCustomerId = customer_id;
      let activeTableId = table_id;

      // Validate Dine-In table before placing order
      if (order_mode !== "TAKEAWAY") {
        if (destination || qr_mode === "ROOM" || qr_mode === "ZONE") {
          // Room service & zone destination bypasses standee validation
          activeTableId = activeTableId && activeTableId > 0 ? activeTableId : 1;
        } else if (!activeTableId || isEditingTable) {
          const validatedId = await handleValidateTable(tableInput);
          if (!validatedId) {
            setError("Please enter a valid table number from your standee before placing your order.");
            setLoading(false);
            return;
          }
          activeTableId = validatedId;
        }
      } else {
        activeTableId = 0;
      }

      // Proactive Mobile Phone OTP Gate for Acrylic QR Standees (Master Plan v5.1)
      if (!is_phone_verified) {
        setOtpRequiredReason("Please verify your mobile number with a quick 6-digit OTP to place your order.");
        setShowOtpModal(true);
        setLoading(false);
        return;
      }

      // Acquire table lock for Dine-In
      if (activeTableId && activeTableId > 0) {
        try {
          await tableLockApi.lockTable(activeTableId, activeCustomerId || `cust_${Date.now()}`, name || "Guest", 300);
        } catch {
          // Non-blocking for companion joining
        }
      }

      const targetSlug = tenant_slug || window.location.pathname.split("/")[2] || "";

      // Auto-register guest if customer_id is missing or not a valid UUID
      if (!activeCustomerId || !isUUID(activeCustomerId)) {
        const guestRes = (await customerApi.onboard({
          name: "Guest",
          table_id: activeTableId,
          order_mode: "DINE_IN",
        } as any)) as { customer_id?: string; id?: string; name: string; table_id: number };

        activeCustomerId = guestRes.customer_id || guestRes.id || "";
        activeTableId = guestRes.table_id || activeTableId;
      }

      // Store valid UUID customer_id, tenant_slug, and isRegistered in session
      useSessionStore.setState({
        customer_id: activeCustomerId,
        table_id: activeTableId,
        isRegistered: true,
        tenant_slug: targetSlug,
        tenant_name: tenant_name || (targetSlug ? targetSlug.replace(/-/g, " ").toUpperCase() : "Restaurant"),
      });

      const orderItems = items.map((item) => ({
        dish_id: item.dish_id,
        quantity: item.quantity,
        notes: item.notes || "",
      }));

      let order: OrderResponse;

      if (active_order_id) {
        try {
          // Append to existing active order
          order = (await orderApi.addItems(active_order_id, {
            customer_id: activeCustomerId,
            items: orderItems,
          })) as OrderResponse;
        } catch {
          // Stale active_order_id returned 404 — fallback seamlessly to fresh checkout
          order = (await orderApi.checkout({
            customer_id: activeCustomerId,
            table_id: activeTableId,
            items: orderItems,
            customer_name: name || undefined,
            customer_phone: phone_number || undefined,
            qr_mode: qr_mode || (destination ? "ROOM" : "DINE"),
            destination: destination || "",
          })) as OrderResponse;
        }
      } else {
        // Create new order
        order = (await orderApi.checkout({
          customer_id: activeCustomerId,
          table_id: activeTableId,
          items: orderItems,
          customer_name: name || undefined,
          customer_phone: phone_number || undefined,
          qr_mode: qr_mode || (destination ? "ROOM" : "DINE"),
          destination: destination || "",
        })) as OrderResponse;
      }

      const targetOrderId = order.order_id || order.id;

      if (targetOrderId) {
        setActiveOrderId(targetOrderId);
      }

      setOrder({
        order_id: targetOrderId,
        status: (order.status as "CONFIRMED") || "CONFIRMED",
        eta: order.ai_predicted_eta_min || 15,
        total: typeof order.total_amount === "string" ? parseFloat(order.total_amount) : (order.total_amount || 0),
      });

      useCartStore.getState().clearCart();

      // Trigger Place Order Animation transition overlay!
      setOrderPlacingAnimation(true);

      setTimeout(() => {
        navigate(`/r/${targetSlug}/orders`, { replace: true });
      }, 1300);
    } catch (err: unknown) {
      console.error("Order Checkout Error:", err);
      const message = err instanceof Error ? err.message : "Failed to place order";

      if (
        message.includes("Table PIN") ||
        message.includes("TABLE_PIN_REQUIRED") ||
        message.includes("pin token")
      ) {
        setShowPinModal(true);
        setLoading(false);
        return;
      }

      if (
        message.includes("exceeding ₹1,500") ||
        message.includes("OTP_REQUIRED") ||
        message.includes("Frequent orders require") ||
        message.includes("mobile verification")
      ) {
        setOtpRequiredReason(message);
        setShowOtpModal(true);
        setLoading(false);
        return;
      }

      setError(message);
      setLoading(false);
    }
  };

  const handleAddRecommended = (rec: RecommendationItem) => {
    useCartStore.getState().addItem({
      dish_id: rec.id,
      name: rec.name,
      price: parseFloat(rec.price),
      is_veg: true,
    });
  };

  // If no unplaced cart items
  if (items.length === 0 && !orderPlacingAnimation) {
    if (activeOrderTrack && activeOrderTrack.items && activeOrderTrack.items.length > 0) {
      const groupedMap = new Map<string, { dish_name: string; quantity: number; subtotal: number; notes?: string }>();
      activeOrderTrack.items.forEach((item) => {
        const existing = groupedMap.get(item.dish_name);
        const qty = item.quantity || 1;
        const sub = parseFloat(item.unit_price || "0") * qty;
        if (existing) {
          existing.quantity += qty;
          existing.subtotal += sub;
        } else {
          groupedMap.set(item.dish_name, {
            dish_name: item.dish_name,
            quantity: qty,
            subtotal: sub,
            notes: item.special_notes || undefined,
          });
        }
      });
      const groupedList = Array.from(groupedMap.values());

      return (
        <div style={{ padding: "1.25rem", paddingBottom: "6rem", display: "flex", flexDirection: "column", gap: "1.25rem", fontFamily: "'Inter', sans-serif" }}>
          {/* LUXURY 3D VISUAL DINING TABLE */}
          <VisualDiningTable
            items={activeOrderTrack.items}
            orderStatus={activeOrderTrack.status || "CONFIRMED"}
          />

          <button
            onClick={() => navigate(tenant_slug ? `/r/${tenant_slug}/menu` : "/customer/menu")}
            style={{
              width: "100%",
              padding: "0.85rem 1rem",
              borderRadius: "12px",
              border: "none",
              background: "#B8962E",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.5rem",
              boxShadow: "0 4px 16px rgba(184, 150, 46, 0.25)",
            }}
          >
            <Plus size={16} />
            <span>+ Add More Dishes from Menu</span>
          </button>

          {/* Active Table Bill Card */}
          <div style={{ background: "#FFFFFF", borderRadius: "16px", border: "1px solid #E5E0D5", padding: "1.25rem", boxShadow: "0 4px 16px rgba(0,0,0,0.03)" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <UtensilsCrossed size={18} color="#B8962E" />
                <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.1rem", fontWeight: 700, color: "#1A1A1A", margin: 0 }}>
                  Already Placed Items {table_id ? `on Table #${table_id}` : "(My Order)"}
                </h3>
              </div>
              <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#22C55E", background: "rgba(34, 197, 94, 0.1)", padding: "0.2rem 0.6rem", borderRadius: "12px" }}>
                {activeOrderTrack.status}
              </span>
            </div>

            <div style={{ borderBottom: "1px solid #EDE8DD", paddingBottom: "0.5rem", marginBottom: "0.85rem" }}>
              {groupedList.map((item, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.4rem 0", fontSize: "0.85rem" }}>
                  <div>
                    <span style={{ fontWeight: 600, color: "#1A1A1A" }}>
                      x{item.quantity} {item.dish_name}
                    </span>
                    {item.notes && (
                      <p style={{ fontSize: "0.7rem", color: "#B8962E", fontStyle: "italic", margin: "2px 0 0" }}>
                        Note: {item.notes}
                      </p>
                    )}
                  </div>
                  <span style={{ fontWeight: 700, color: "#1A1A1A" }}>
                    ₹{item.subtotal}
                  </span>
                </div>
              ))}
            </div>

            {/* Total Summary Footer */}
            <div style={{ padding: "1rem", borderRadius: "12px", background: "linear-gradient(135deg, #F9F6EE 0%, #F3EDDF 100%)", border: "1px solid #E5E0D5", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <p style={{ fontSize: "0.65rem", textTransform: "uppercase", fontWeight: 700, color: "#6B6B6B", margin: 0 }}>
                  Total Table Bill
                </p>
                <p style={{ fontSize: "1.3rem", fontWeight: 800, color: "#B8962E", margin: "2px 0 0" }}>
                  ₹{activeOrderTrack.total_amount}
                </p>
              </div>
              <button
                onClick={() => navigate(tenant_slug ? `/r/${tenant_slug}/orders` : "/customer/orders")}
                style={{
                  padding: "0.6rem 1rem",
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
                <span>View Order Status</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      );
    }

    // Clean Empty Cart State in Light Theme
    return (
      <div style={{ padding: "3rem 1.5rem", textAlign: "center", fontFamily: "'Inter', sans-serif" }}>
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} style={{ maxWidth: "360px", margin: "0 auto" }}>
          <div style={{ width: "72px", height: "72px", borderRadius: "50%", background: "#F3EDDF", color: "#B8962E", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 1.25rem", boxShadow: "0 4px 16px rgba(184, 150, 46, 0.15)" }}>
            <ShoppingBag size={36} />
          </div>
          <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.4rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
            Your Cart is Empty
          </h2>
          <p style={{ fontSize: "0.85rem", color: "#6B6B6B", margin: "0 0 1.5rem" }}>
            Browse our gourmet menu and add your favorite dishes to get started!
          </p>
          <button
            onClick={() => navigate(tenant_slug ? `/r/${tenant_slug}/menu` : "/customer/menu")}
            style={{
              padding: "0.8rem 1.75rem",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: "pointer",
              boxShadow: "0 6px 20px rgba(184, 150, 46, 0.3)",
            }}
          >
            Browse Digital Menu
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div style={{ padding: "1.25rem", paddingBottom: "7rem", display: "flex", flexDirection: "column", gap: "1.25rem", fontFamily: "'Inter', sans-serif" }}>
      {/* 🚀 PLACE ORDER TRANSITION OVERLAY */}
      <AnimatePresence>
        {orderPlacingAnimation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 9999,
              background: "rgba(10,10,10,0.75)",
              backdropFilter: "blur(8px)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              padding: "1.5rem",
              textAlign: "center",
            }}
          >
            <motion.div
              initial={{ scale: 0.5, rotate: -20 }}
              animate={{ scale: 1.1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 200 }}
              style={{
                width: "90px",
                height: "90px",
                borderRadius: "50%",
                background: "linear-gradient(135deg, #B8962E, #967822)",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 10px 30px rgba(184, 150, 46, 0.4)",
                marginBottom: "1.5rem",
              }}
            >
              <ChefHat size={48} color="#FFFFFF" />
            </motion.div>

            <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.2 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.4rem", color: "#22C55E", fontWeight: 800, fontSize: "1.1rem" }}>
                <CheckCircle2 size={22} /> Order Sent to Kitchen!
              </div>
              <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.5rem", fontWeight: 700, color: "#FFFFFF", margin: "0.35rem 0" }}>
                Preparing Your Meal
              </h3>
              <p style={{ fontSize: "0.85rem", color: "#E5E0D5" }}>
                Redirecting to Live Order Status Stepper...
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LUXURY 3D VISUAL DINING TABLE */}
      {(() => {
        const cart3DItems: OrderItemResponse[] = [
          ...items.map((i, idx) => ({
            id: `cart_${i.dish_id}_${idx}`,
            dish_id: i.dish_id,
            dish_name: i.name,
            quantity: i.quantity,
            unit_price: String(i.price),
            subtotal: String(i.price * i.quantity),
            special_notes: i.special_notes || null,
          })),
          ...(activeOrderTrack?.items || []),
        ];

        return (
          <VisualDiningTable
            items={cart3DItems}
            orderStatus={activeOrderTrack?.status || "CONFIRMED"}
          />
        );
      })()}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.4rem", fontWeight: 700, color: "#1A1A1A", margin: 0 }}>
            Your Dining Cart
          </h1>
          <p style={{ fontSize: "0.75rem", color: "#6B6B6B", margin: "2px 0 0" }}>
            {destination ? `🏨 ${destination} • ` : table_id ? `Table #${table_id} • ` : ""}{items.length} items to order
          </p>
        </div>
      </div>

      {error && (
        <div style={{ padding: "0.75rem", borderRadius: "10px", background: "rgba(220, 38, 38, 0.08)", border: "1px solid #DC2626", color: "#DC2626", fontSize: "0.8rem", fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* DINE-IN / ROOM SERVICE / DESTINATION CARD */}
      {destination || qr_mode === "ROOM" || qr_mode === "ZONE" ? (
        <div
          style={{
            padding: "0.95rem 1.25rem",
            borderRadius: "16px",
            background: "linear-gradient(135deg, rgba(184, 150, 46, 0.12) 0%, rgba(184, 150, 46, 0.05) 100%)",
            border: "1.5px solid rgba(184, 150, 46, 0.35)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            boxShadow: "0 4px 14px rgba(184, 150, 46, 0.08)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div
              style={{
                width: "44px",
                height: "44px",
                borderRadius: "12px",
                background: "#B8962E",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 3px 10px rgba(184, 150, 46, 0.3)",
              }}
            >
              <Hotel size={22} />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: "0.7rem", color: "#846519", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                {qr_mode === "ZONE" ? "Resort Amenity Delivery" : "In-Room Dining Service"}
              </p>
              <p style={{ margin: "2px 0 0", fontSize: "1.1rem", fontWeight: 800, color: "#1A1A1A", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                {destination || (table_id ? `Room ${table_id}` : "Room Service")}
                <span style={{ fontSize: "0.75rem", color: "#16A34A", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "2px" }}>
                  <CheckCircle size={13} /> Verified
                </span>
              </p>
            </div>
          </div>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#B8962E", background: "#FFFFFF", padding: "0.3rem 0.7rem", borderRadius: "20px", border: "1px solid rgba(184, 150, 46, 0.3)" }}>
            Direct Delivery
          </span>
        </div>
      ) : order_mode === "TAKEAWAY" ? (
        <div
          style={{
            padding: "0.85rem 1.15rem",
            borderRadius: "14px",
            background: "rgba(184, 150, 46, 0.08)",
            border: "1px solid rgba(184, 150, 46, 0.25)",
            display: "flex",
            alignItems: "center",
            gap: "0.6rem",
            color: "#846519",
            fontSize: "0.85rem",
            fontWeight: 600,
          }}
        >
          <ShoppingBag size={18} color="#B8962E" />
          <span>🛍️ Takeaway Counter Pickup — No table required!</span>
        </div>
      ) : (
        <div
          style={{
            background: "#FFFFFF",
            borderRadius: "16px",
            border: isEditingTable || !table_id ? "1.5px solid #B8962E" : "1px solid #E5E0D5",
            padding: "1.15rem 1.25rem",
            boxShadow: isEditingTable || !table_id ? "0 6px 20px rgba(184, 150, 46, 0.12)" : "0 2px 10px rgba(0,0,0,0.02)",
            transition: "all 0.2s ease-in-out",
          }}
        >
          {table_id && !isEditingTable ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div
                  style={{
                    width: "42px",
                    height: "42px",
                    borderRadius: "12px",
                    background: "rgba(184, 150, 46, 0.12)",
                    color: "#B8962E",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Utensils size={20} />
                </div>
                <div>
                  <p style={{ margin: 0, fontSize: "0.7rem", color: "#6B6B6B", fontWeight: 700, textTransform: "uppercase" }}>
                    Dine-In Table
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: "1.05rem", fontWeight: 800, color: "#1A1A1A", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    Table #{table_id}
                    <span style={{ fontSize: "0.75rem", color: "#16A34A", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "2px" }}>
                      <CheckCircle size={13} /> Confirmed
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsEditingTable(true);
                  setTableInput(String(table_id));
                }}
                style={{
                  padding: "0.45rem 0.85rem",
                  borderRadius: "8px",
                  border: "1px solid #E5E0D5",
                  background: "#FDFBF7",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: "#B8962E",
                  cursor: "pointer",
                }}
              >
                Change Table
              </button>
            </div>
          ) : (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.35rem" }}>
                <Utensils size={18} color="#B8962E" />
                <span style={{ fontSize: "0.9rem", fontWeight: 800, color: "#1A1A1A" }}>
                  Which Table Are You Seated At? *
                </span>
              </div>
              <p style={{ fontSize: "0.75rem", color: "#6B6B6B", margin: "0 0 0.85rem", lineHeight: 1.4 }}>
                Enter the table number printed on your table standee or tent card before placing your order.
              </p>
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="e.g. 4"
                  value={tableInput}
                  onChange={(e) => {
                    setTableInput(e.target.value);
                    setTableValidation(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleValidateTable(tableInput);
                    }
                  }}
                  style={{
                    flex: 1,
                    padding: "0.65rem 0.85rem",
                    borderRadius: "10px",
                    border: "1px solid #E5E0D5",
                    fontSize: "0.95rem",
                    fontWeight: 700,
                    outline: "none",
                    background: "#FDFBF7",
                  }}
                  autoFocus={!table_id}
                />
                <button
                  type="button"
                  onClick={() => handleValidateTable(tableInput)}
                  disabled={validatingTable || !tableInput.trim()}
                  style={{
                    padding: "0.65rem 1.15rem",
                    borderRadius: "10px",
                    background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                    color: "#FFFFFF",
                    fontWeight: 700,
                    fontSize: "0.8rem",
                    border: "none",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.35rem",
                  }}
                >
                  {validatingTable ? <Loader2 size={14} className="animate-spin" /> : "Confirm"}
                </button>
              </div>
              {tableValidation && (
                <div
                  style={{
                    marginTop: "0.6rem",
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    color: tableValidation.valid ? "#16A34A" : "#DC2626",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem",
                  }}
                >
                  {tableValidation.valid ? <CheckCircle size={14} /> : null}
                  <span>{tableValidation.message}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Unplaced Items in Cart */}
      <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
        {items.map((item) => (
          <div
            key={item.dish_id}
            style={{
              padding: "1rem 1.15rem",
              borderRadius: "14px",
              background: "#FFFFFF",
              border: "1px solid #E5E0D5",
              boxShadow: "0 2px 8px rgba(0,0,0,0.03)",
              display: "flex",
              flexDirection: "column",
              gap: "0.6rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <h3 style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 2px" }}>
                  {item.name}
                </h3>
                <p style={{ fontSize: "0.85rem", fontWeight: 800, color: "#B8962E", margin: 0 }}>
                  ₹{item.price}
                </p>
              </div>

              {/* Quantity Controls */}
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <button
                  onClick={() => updateQuantity(item.dish_id, item.quantity - 1)}
                  style={{ width: "28px", height: "28px", borderRadius: "8px", border: "1px solid #E5E0D5", background: "#FDFBF7", color: "#1A1A1A", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                >
                  <Minus size={14} />
                </button>
                <span style={{ fontSize: "0.9rem", fontWeight: 700, color: "#1A1A1A", minWidth: "16px", textAlign: "center" }}>
                  {item.quantity}
                </span>
                <button
                  onClick={() => updateQuantity(item.dish_id, item.quantity + 1)}
                  style={{ width: "28px", height: "28px", borderRadius: "8px", border: "none", background: "#B8962E", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {/* Notes Trigger */}
            {expandedNotes === item.dish_id ? (
              <div style={{ paddingTop: "0.5rem", borderTop: "1px solid #EDE8DD" }}>
                <input
                  type="text"
                  value={item.notes || ""}
                  onChange={(e) => updateNotes(item.dish_id, e.target.value)}
                  placeholder="E.g. Extra spicy, less oil..."
                  style={{ width: "100%", padding: "0.5rem 0.75rem", borderRadius: "8px", border: "1px solid #E5E0D5", background: "#FDFBF7", fontSize: "0.75rem", outline: "none" }}
                  autoFocus
                />
              </div>
            ) : (
              <button
                onClick={() => setExpandedNotes(item.dish_id)}
                style={{ border: "none", background: "transparent", color: "#6B6B6B", fontSize: "0.7rem", fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: "0.3rem", alignSelf: "flex-start" }}
              >
                <MessageSquare size={12} color="#B8962E" />
                {item.notes ? `Note: ${item.notes}` : "+ Add Cooking Instructions"}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Sticky Bottom Total & Place Order Action */}
      <div
        style={{
          position: "fixed",
          bottom: "3.8rem",
          left: 0,
          right: 0,
          zIndex: 35,
          background: "rgba(253, 251, 247, 0.95)",
          backdropFilter: "blur(12px)",
          borderTop: "1px solid #E5E0D5",
          padding: "0.85rem 1.25rem",
          boxShadow: "0 -4px 16px rgba(0,0,0,0.05)",
        }}
      >
        <div style={{ maxWidth: "540px", margin: "0 auto", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <p style={{ fontSize: "0.65rem", color: "#6B6B6B", textTransform: "uppercase", fontWeight: 700, margin: 0 }}>
              Total Amount
            </p>
            <p style={{ fontSize: "1.35rem", fontWeight: 800, color: "#B8962E", margin: "2px 0 0" }}>
              ₹{running_total.toFixed(0)}
            </p>
          </div>

          <button
            onClick={handlePlaceOrder}
            disabled={loading}
            style={{
              padding: "0.85rem 1.5rem",
              borderRadius: "12px",
              border: "none",
              background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
              color: "#FFFFFF",
              fontSize: "0.85rem",
              fontWeight: 700,
              cursor: "pointer",
              boxShadow: "0 6px 20px rgba(184, 150, 46, 0.3)",
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            {loading ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <>
                <span>Place Order ({items.length} Items)</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Table PIN & Customer OTP Modals */}
      <TablePinModal
        isOpen={showPinModal}
        tableId={table_id || (tableInput ? parseInt(tableInput, 10) : 1)}
        onClose={() => setShowPinModal(false)}
        onSuccess={() => {
          setShowPinModal(false);
          setTimeout(() => handlePlaceOrder(), 150);
        }}
      />

      <CustomerPhoneOtpModal
        isOpen={showOtpModal}
        tableId={table_id || (tableInput ? parseInt(tableInput, 10) : 1)}
        requiredReason={otpRequiredReason}
        onClose={() => setShowOtpModal(false)}
        onSuccess={() => {
          setShowOtpModal(false);
          setTimeout(() => handlePlaceOrder(), 150);
        }}
      />
    </div>
  );
}
