/**
 * Customer Layout Shell — Bottom tab navigation + FAB + header banner.
 * Wraps /customer/* routes via React Router <Outlet />.
 */

import { useLocation, useNavigate, Outlet } from "react-router-dom";
import { motion } from "framer-motion";
import {
  UtensilsCrossed,
  ShoppingBag,
  Package,
  CreditCard,
  Star,
  Plus,
} from "lucide-react";
import { useSessionStore } from "../store/session-store";
import { useCartStore } from "../store/cart-store";
import { useOrderStore } from "../store/order-store";
import { useEffect } from "react";

const tabs = [
  { id: "menu", label: "Menu", icon: UtensilsCrossed, path: "/customer/menu" },
  { id: "cart", label: "Cart", icon: ShoppingBag, path: "/customer/cart" },
  { id: "orders", label: "Orders", icon: Package, path: "/customer/orders" },
  { id: "pay", label: "Pay", icon: CreditCard, path: "/customer/pay" },
  { id: "review", label: "Review", icon: Star, path: "/customer/review" },
];

export default function CustomerLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { name, table_id, isRegistered } = useSessionStore();
  const { running_total, items } = useCartStore();
  const { status } = useOrderStore();

  // Auto-initialize default guest session if not registered to prevent routing locks
  useEffect(() => {
    if (!isRegistered) {
      useSessionStore.getState().setSession({
        customer_id: "guest-default",
        name: "Guest",
        table_id: 1,
        tenant_slug: "grand-palace-hotel",
        tenant_name: "Grand Palace Hotel",
      });
    }
  }, [isRegistered]);

  const activeTab = tabs.find((t) => pathname.startsWith(t.path))?.id || "menu";
  const cartCount = items.length;

  const rushLabel =
    status === "COOKING"
      ? "Cooking..."
      : status === "READY"
      ? "Ready!"
      : "Normal (~15m)";

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg-primary)]">
      {/* ---- Top Header Banner ---- */}
      <header className="sticky top-0 z-40 glass border-b border-[var(--color-border)]">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center text-sm font-bold">
              {name?.[0]?.toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-semibold">{name}</p>
              <p className="text-xs text-[var(--color-text-muted)]">
                Table #{table_id}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* ➕ CUSTOMER PLUS (+) ADD MORE DISHES TO ORDER BUTTON */}
            <button
              onClick={() => navigate(useSessionStore.getState().tenant_slug ? `/r/${useSessionStore.getState().tenant_slug}/menu` : "/menu")}
              title="Browse Menu & Add Additional Dishes to Order"
              className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer border border-purple-400/40 flex items-center gap-1.5"
            >
              <Plus size={14} strokeWidth={3} className="text-amber-300 animate-pulse" />
              <span>+ Add Dishes</span>
            </button>

            <div className="text-right">
              <p className="text-sm font-semibold text-emerald-400">
                Rs. {running_total.toFixed(0)}
              </p>
              <p className="text-xs text-[var(--color-text-muted)]">
                Kitchen: {rushLabel}
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* ---- Main Content (Outlet) ---- */}
      <main className="flex-1 overflow-y-auto pb-24">
        <Outlet />
      </main>

      {/* ---- Floating Action Button (+) ---- */}
      <motion.button
        onClick={() => navigate("/customer/menu")}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        className="fixed bottom-24 right-4 z-50 w-14 h-14 rounded-full bg-gradient-to-r from-purple-600 to-cyan-600 text-white flex items-center justify-center shadow-lg shadow-purple-500/30 hover:shadow-purple-500/50 transition-shadow cursor-pointer"
      >
        <Plus size={28} />
      </motion.button>

      {/* ---- Bottom Tab Navigation ---- */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 glass border-t border-[var(--color-border)]">
        <div className="flex items-center justify-around py-2 px-2 max-w-lg mx-auto">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => navigate(tab.path)}
                className="relative flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl transition-all cursor-pointer"
              >
                <div className="relative">
                  <Icon
                    size={22}
                    className={
                      isActive
                        ? "text-purple-400"
                        : "text-[var(--color-text-muted)]"
                    }
                  />
                  {/* Cart badge */}
                  {tab.id === "cart" && cartCount > 0 && (
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      className="absolute -top-1.5 -right-2.5 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center"
                    >
                      {cartCount}
                    </motion.span>
                  )}
                </div>
                <span
                  className={`text-[10px] font-medium ${
                    isActive
                      ? "text-purple-400"
                      : "text-[var(--color-text-muted)]"
                  }`}
                >
                  {tab.label}
                </span>
                {isActive && (
                  <motion.div
                    layoutId="activeTab"
                    className="absolute -bottom-1 w-6 h-0.5 rounded-full bg-purple-500"
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
