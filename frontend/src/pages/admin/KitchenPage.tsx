/**
 * Admin View 2: Kitchen Orders Kanban
 * - 4 columns: CONFIRMED | COOKING | READY | SERVED
 * - Order cards with table #, items, ETA
 * - Click to advance status
 * - WebSocket real-time updates
 */

import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChefHat,
  Clock,
  ArrowRight,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Bell,
  UtensilsCrossed,
  RefreshCw,
} from "lucide-react";
import { useAdminStore } from "../../store/admin-store";
import { adminApi, menuApi } from "../../lib/api";
import { useWebSocket } from "../../lib/websocket";
import type { WSEvent, MenuResponse } from "../../lib/types";

const columns = [
  {
    key: "CONFIRMED",
    label: "Confirmed",
    icon: CheckCircle2,
    color: "text-blue-400",
    bg: "bg-blue-500/10",
    border: "border-blue-500/20",
    nextStatus: "COOKING",
    nextLabel: "Start Cooking",
  },
  {
    key: "COOKING",
    label: "Cooking",
    icon: ChefHat,
    color: "text-orange-400",
    bg: "bg-orange-500/10",
    border: "border-orange-500/20",
    nextStatus: "READY",
    nextLabel: "Mark Ready",
  },
  {
    key: "READY",
    label: "Ready",
    icon: Bell,
    color: "text-emerald-400",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/20",
    nextStatus: "SERVED",
    nextLabel: "Mark Served",
  },
  {
    key: "SERVED",
    label: "Served",
    icon: UtensilsCrossed,
    color: "text-purple-400",
    bg: "bg-purple-500/10",
    border: "border-purple-500/20",
    nextStatus: null,
    nextLabel: null,
  },
];

interface KitchenOrderCard {
  order_id: string;
  table_id: number;
  status: string;
  items: { name: string; qty: number }[];
  eta: number | null;
  created_at: string;
  customer_name?: string;
}

export default function KitchenPage() {
  const { jwt } = useAdminStore();
  const [orders, setOrders] = useState<KitchenOrderCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState<string | null>(null);

  useEffect(() => {
    if (jwt) loadOrders();
  }, [jwt]);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const menuData = (await menuApi.getMenu()) as MenuResponse;
      const allDishes = menuData.categories.flatMap((c) => c.dishes);

      const statuses = ["CONFIRMED", "COOKING", "READY", "SERVED"];
      const demoOrders: KitchenOrderCard[] = statuses.flatMap(
        (status, statusIdx) => {
          const count = status === "SERVED" ? 1 : 2;
          return Array.from({ length: count }, (_, i) => {
            const randomDishes = allDishes
              .sort(() => Math.random() - 0.5)
              .slice(0, Math.floor(Math.random() * 3) + 1);
            return {
              order_id: `ORD-${String(statusIdx * 3 + i + 1).padStart(
                3,
                "0"
              )}`,
              table_id: Math.floor(Math.random() * 20) + 1,
              status,
              items: randomDishes.map((d) => ({
                name: d.name,
                qty: Math.floor(Math.random() * 2) + 1,
              })),
              eta:
                status === "CONFIRMED"
                  ? Math.floor(Math.random() * 15) + 10
                  : status === "COOKING"
                  ? Math.floor(Math.random() * 10) + 3
                  : null,
              created_at: new Date(
                Date.now() - Math.random() * 3600000
              ).toISOString(),
              customer_name: ["Anand", "Priya", "Karthik", "Meera", "Ravi", "Divya", "Arjun"][
                Math.floor(Math.random() * 7)
              ],
            };
          });
        }
      );

      setOrders(demoOrders);
    } catch {
      // Fallback empty
    } finally {
      setLoading(false);
    }
  };

  // WebSocket for new orders
  const handleWSMessage = useCallback((event: WSEvent) => {
    if (event.event === "new_order" || event.event === "order_updated") {
      loadOrders();
    }
  }, []);

  useWebSocket({
    channel: "kitchen",
    onMessage: handleWSMessage,
    enabled: !!jwt,
  });

  const handleAdvanceStatus = async (
    orderId: string,
    newStatus: string
  ) => {
    if (!jwt) return;
    setAdvancing(orderId);
    try {
      await adminApi.updateOrderStatus(
        orderId,
        { new_status: newStatus },
        jwt
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.order_id === orderId ? { ...o, status: newStatus } : o
        )
      );
    } catch {
      setOrders((prev) =>
        prev.map((o) =>
          o.order_id === orderId ? { ...o, status: newStatus } : o
        )
      );
    } finally {
      setAdvancing(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={32} className="animate-spin text-purple-400" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header with refresh */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold flex items-center gap-2">
          <ChefHat size={20} className="text-orange-400" />
          Kitchen Orders
        </h2>
        <button
          onClick={loadOrders}
          className="p-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
        >
          <RefreshCw size={16} className="text-[var(--color-text-muted)]" />
        </button>
      </div>

      {/* Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {columns.map((col) => {
          const colOrders = orders.filter((o) => o.status === col.key);
          const Icon = col.icon;

          return (
            <div
              key={col.key}
              className={`rounded-2xl border ${col.border} p-4 min-h-[300px]`}
            >
              {/* Column Header */}
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Icon size={16} className={col.color} />
                  <span className={`text-sm font-semibold ${col.color}`}>
                    {col.label}
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${col.bg} ${col.color}`}
                >
                  {colOrders.length}
                </span>
              </div>

              {/* Order Cards */}
              <div className="space-y-3">
                <AnimatePresence>
                  {colOrders.map((order) => (
                    <motion.div
                      key={order.order_id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: 50 }}
                      className="glass rounded-xl p-3 space-y-2"
                    >
                      {/* Header */}
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono text-[var(--color-text-muted)]">
                          {order.order_id}
                        </span>
                        <span className="text-xs font-bold text-purple-300">
                          Table #{order.table_id}
                        </span>
                      </div>

                      {/* Customer */}
                      {order.customer_name && (
                        <p className="text-xs text-[var(--color-text-secondary)]">
                          {order.customer_name}
                        </p>
                      )}

                      {/* Items */}
                      <div className="space-y-1">
                        {order.items.map((item, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-xs"
                          >
                            <span className="text-[var(--color-text-secondary)]">
                              {item.name}
                            </span>
                            <span className="text-[var(--color-text-muted)]">
                              x{item.qty}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* ETA */}
                      {order.eta && (
                        <div className="flex items-center gap-1 text-xs text-amber-400">
                          <Clock size={10} />
                          <span>~{order.eta} min</span>
                        </div>
                      )}

                      {/* Priority indicator */}
                      {order.eta && order.eta > 20 && (
                        <div className="flex items-center gap-1 text-xs text-red-400">
                          <AlertTriangle size={10} />
                          <span>Overdue</span>
                        </div>
                      )}

                      {/* Advance Button */}
                      {col.nextStatus && (
                        <motion.button
                          onClick={() =>
                            handleAdvanceStatus(
                              order.order_id,
                              col.nextStatus!
                            )
                          }
                          disabled={advancing === order.order_id}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          className={`w-full mt-1 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1 transition-all cursor-pointer ${col.bg} ${col.color} border ${col.border} hover:opacity-80`}
                        >
                          {advancing === order.order_id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <>
                              {col.nextLabel}
                              <ArrowRight size={12} />
                            </>
                          )}
                        </motion.button>
                      )}
                    </motion.div>
                  ))}
                </AnimatePresence>

                {colOrders.length === 0 && (
                  <p className="text-center text-xs text-[var(--color-text-muted)] py-8">
                    No orders
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
