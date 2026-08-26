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
  MessageSquare,
  Loader2,
  ChefHat,
  CheckCircle2,
} from "lucide-react";
import { useCartStore } from "../../store/cart-store";
import { useSessionStore } from "../../store/session-store";
import { useOrderStore } from "../../store/order-store";
import { customerApi, orderApi, recommendationApi } from "../../lib/api";
import type {
  OrderResponse,
  RecommendationsRes,
  RecommendationItem,
  OrderTrackResponse,
} from "../../lib/types";

export default function CartPage() {
  const navigate = useNavigate();
  const { items, running_total, updateQuantity, updateNotes, removeItem } =
    useCartStore();
  const { customer_id, table_id, tenant_slug, tenant_name } = useSessionStore();
  const { active_order_id, setActiveOrderId } = useSessionStore();
  const { setOrder } = useOrderStore();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [recommendations, setRecommendations] = useState<RecommendationItem[]>([]);
  const [expandedNotes, setExpandedNotes] = useState<string | null>(null);
  const [orderPlacingAnimation, setOrderPlacingAnimation] = useState(false);
  const [activeOrderTrack, setActiveOrderTrack] = useState<OrderTrackResponse | null>(null);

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

    try {
      let activeCustomerId = customer_id;
      let activeTableId = table_id || 1;

      const targetSlug = tenant_slug || "grand-palace-hotel";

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
        tenant_name: tenant_name || "Grand Palace Hotel",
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
          })) as OrderResponse;
        }
      } else {
        // Create new order
        order = (await orderApi.checkout({
          customer_id: activeCustomerId,
          table_id: activeTableId,
          items: orderItems,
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
      return (
        <div className="p-4 pb-28 space-y-5">
          {/* Header Card */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-purple-900/40 via-purple-950/60 to-black border border-purple-500/30 shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-purple-500/10 rounded-full blur-2xl pointer-events-none" />

            <div className="flex items-center justify-between mb-3">
              <span className="px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/30 text-purple-300 text-[10px] font-bold tracking-wider uppercase flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                Active Session Bill • Table {table_id || 1}
              </span>
            </div>

            <h2 className="text-xl font-black text-white tracking-tight flex items-center gap-2">
              <span>Running Kitchen Order</span>
              <CheckCircle2 size={18} className="text-emerald-400" />
            </h2>
            <p className="text-xs text-gray-400 mt-1">
              Your dishes are being prepared. You can add more dishes to this bill at any time!
            </p>

            <button
              onClick={() =>
                navigate(tenant_slug ? `/r/${tenant_slug}/menu` : "/menu")
              }
              className="mt-4 w-full py-3 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-purple-900/40 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-[0.98]"
            >
              <Plus size={16} />
              <span>+ Add More Dishes from Menu</span>
            </button>
          </div>

          {/* Placed Items Card */}
          {(() => {
            const groupedMap = new Map<string, { dish_name: string; quantity: number; subtotal: number; notes?: string }>();
            activeOrderTrack.items.forEach((item) => {
              const key = item.dish_name || `Dish #${item.dish_id}`;
              const subtotalNum = typeof item.subtotal === "number" ? item.subtotal : (parseFloat(item.subtotal as any) || item.unit_price * item.quantity);
              const existing = groupedMap.get(key);
              if (existing) {
                existing.quantity += item.quantity;
                existing.subtotal += subtotalNum;
              } else {
                groupedMap.set(key, {
                  dish_name: key,
                  quantity: item.quantity,
                  subtotal: subtotalNum,
                  notes: item.special_notes,
                });
              }
            });
            const groupedList = Array.from(groupedMap.values());

            return (
              <div className="p-4 rounded-2xl bg-gray-900/60 border border-gray-800 space-y-3">
                <div className="flex items-center justify-between border-b border-gray-800/80 pb-2">
                  <h3 className="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
                    <UtensilsCrossed size={14} />
                    Already Placed Items on Table #{table_id || 1}
                  </h3>
                  <span className="text-xs font-bold text-emerald-400">
                    Rs. {activeOrderTrack.total_amount}
                  </span>
                </div>

                <div className="divide-y divide-gray-800/50">
                  {groupedList.map((item, idx) => (
                    <div key={idx} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-gray-200">
                          x{item.quantity} {item.dish_name}
                        </span>
                        {item.notes && (
                          <p className="text-[10px] text-amber-400/80 italic mt-0.5">
                            Note: {item.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-medium text-gray-400">
                        Rs. {item.subtotal}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Total Summary Footer */}
          <div className="p-4 rounded-2xl bg-purple-950/40 border border-purple-800/40 flex items-center justify-between">
            <div>
              <p className="text-[10px] uppercase font-bold tracking-wider text-purple-300">
                Total Bill Amount
              </p>
              <p className="text-lg font-black text-emerald-400">
                Rs. {activeOrderTrack.total_amount}
              </p>
            </div>
            <button
              onClick={() =>
                navigate(tenant_slug ? `/r/${tenant_slug}/orders` : "/orders")
              }
              className="px-4 py-2.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 border border-purple-500/40 text-purple-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <span>View 3D Dining Table</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-4 text-center">
        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="space-y-4"
        >
          <div className="w-20 h-20 rounded-3xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mx-auto text-purple-400">
            <ShoppingBag size={40} />
          </div>
          <h2 className="text-xl font-bold text-white">Your cart is empty</h2>
          <p className="text-xs text-gray-400 max-w-xs mx-auto">
            Browse our menu and add some delicious dishes to get started!
          </p>
          <button
            onClick={() =>
              navigate(tenant_slug ? `/r/${tenant_slug}/menu` : "/menu")
            }
            className="px-6 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs cursor-pointer shadow-lg transition-all"
          >
            Browse Menu
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="p-4 pb-24 space-y-5 relative">
      {/* 🚀 PLACE ORDER TRANSITION OVERLAY ANIMATION */}
      <AnimatePresence>
        {orderPlacingAnimation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-2xl flex flex-col items-center justify-center p-6 text-center"
          >
            <motion.div
              initial={{ scale: 0.5, rotate: -20 }}
              animate={{ scale: 1.1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 200 }}
              className="relative w-28 h-28 rounded-full bg-gradient-to-tr from-purple-600 via-indigo-600 to-amber-500 flex items-center justify-center text-white shadow-2xl mb-6"
            >
              <ChefHat size={56} className="animate-bounce text-amber-300" />
              <div className="absolute inset-0 rounded-full border-4 border-purple-400/40 animate-ping" />
            </motion.div>

            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.2 }}
              className="space-y-2"
            >
              <div className="flex items-center justify-center gap-2 text-emerald-400 font-extrabold text-lg">
                <CheckCircle2 size={24} />
                Order Confirmed!
              </div>
              <h3 className="text-xl font-black text-white">Sending to Kitchen...</h3>
              <p className="text-xs text-purple-300 max-w-xs">
                Redirecting to Live Order Preparation Status Stepper
              </p>
            </motion.div>

            {/* Floating food icons animation */}
            <div className="mt-8 flex gap-3 text-2xl animate-pulse">
              <span>🍗</span>
              <span>🍛</span>
              <span>🍹</span>
              <span>🍨</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-white">Your Cart</h1>
          <p className="text-xs text-gray-400">
            Table {table_id || 1} • {items.length} items to order
          </p>
        </div>
        {active_order_id && (
          <span className="px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-medium">
            Adding to Active Bill
          </span>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs font-medium">
          {error}
        </div>
      )}

      {/* Unplaced Items in Cart */}
      <div className="space-y-3">
        {items.map((item) => (
          <div
            key={item.dish_id}
            className="p-3.5 rounded-2xl glass border border-white/10 flex flex-col gap-2"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">{item.name}</h3>
                <p className="text-xs font-semibold text-emerald-400">
                  Rs. {item.price}
                </p>
              </div>

              {/* Quantity Controls */}
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updateQuantity(item.dish_id, item.quantity - 1)}
                  className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 text-white flex items-center justify-center transition-all cursor-pointer"
                >
                  <Minus size={14} />
                </button>
                <span className="text-sm font-bold text-white w-4 text-center">
                  {item.quantity}
                </span>
                <button
                  onClick={() => updateQuantity(item.dish_id, item.quantity + 1)}
                  className="w-7 h-7 rounded-lg bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center transition-all cursor-pointer"
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>

            {/* Notes Trigger */}
            {expandedNotes === item.dish_id ? (
              <div className="pt-2 border-t border-white/5">
                <input
                  type="text"
                  value={item.notes || ""}
                  onChange={(e) => updateNotes(item.dish_id, e.target.value)}
                  placeholder="E.g. Extra spicy, less oil..."
                  className="w-full px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-white placeholder:text-gray-500 focus:outline-none focus:border-purple-500/50"
                  autoFocus
                />
              </div>
            ) : (
              <button
                onClick={() => setExpandedNotes(item.dish_id)}
                className="text-[10px] text-gray-400 hover:text-purple-300 flex items-center gap-1 self-start cursor-pointer transition-colors"
              >
                <MessageSquare size={10} />
                {item.notes ? `Note: ${item.notes}` : "+ Add Note"}
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Already Placed Orders Summary (if any) */}
      {activeOrderTrack && activeOrderTrack.items && activeOrderTrack.items.length > 0 && (
        <div className="p-3.5 rounded-2xl glass border border-purple-500/20 bg-purple-950/20 space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-purple-300">
              Already Placed Items on Table #{activeOrderTrack.table_number}
            </h4>
            <span className="text-[10px] text-emerald-400 font-bold">
              Rs. {parseFloat(activeOrderTrack.total_amount).toFixed(0)}
            </span>
          </div>
          <div className="space-y-1">
            {activeOrderTrack.items.map((pItem, pIdx) => (
              <div
                key={pItem.id || pIdx}
                className="text-[11px] text-gray-300 flex items-center justify-between"
              >
                <span>
                  x{pItem.quantity} {pItem.dish_name}
                </span>
                <span className="text-[10px] text-purple-400 font-medium">
                  {pItem.item_status || "COOKING"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Apriori AI Recommendations */}
      {recommendations.length > 0 && (
        <div className="space-y-2 pt-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
            <Sparkles size={14} />
            <span>Frequently Paired Together</span>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {recommendations.map((rec) => (
              <div
                key={rec.id}
                className="p-3 rounded-xl glass border border-amber-500/20 flex items-center justify-between"
              >
                <div>
                  <h4 className="text-xs font-bold text-white">{rec.name}</h4>
                  <p className="text-[10px] text-emerald-400 font-semibold">
                    Rs. {rec.price}
                  </p>
                </div>
                <button
                  onClick={() => handleAddRecommended(rec)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold hover:bg-amber-500/30 transition-all cursor-pointer flex items-center gap-1"
                >
                  <Plus size={12} />
                  Add
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sticky Bottom Total & Place Order Action */}
      <div className="fixed bottom-16 left-0 right-0 p-4 glass border-t border-white/10 z-30 flex items-center justify-between max-w-md mx-auto">
        <div>
          <p className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">
            Total Amount
          </p>
          <p className="text-lg font-black text-emerald-400">
            Rs. {running_total.toFixed(0)}
          </p>
        </div>

        <button
          onClick={handlePlaceOrder}
          disabled={loading}
          className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 via-purple-500 to-indigo-600 hover:scale-105 active:scale-95 text-white font-extrabold text-xs cursor-pointer shadow-lg shadow-purple-500/30 flex items-center gap-2 transition-all disabled:opacity-50"
        >
          {loading ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <>
              <span>Place Order ({items.length} Items)</span>
              <ArrowRight size={14} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
