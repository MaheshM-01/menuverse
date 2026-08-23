/**
 * Tenant Customer Layout — wraps all /r/:slug/* routes.
 * Provides tenant-branded header and passes tenant context to child routes.
 */

import { useEffect, useState } from "react";
import { Outlet, useParams, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import {
  UtensilsCrossed,
  ShoppingCart,
  ClipboardList,
  CreditCard,
  Star,
  LogOut,
  Plus,
} from "lucide-react";
import { useSessionStore } from "../store/session-store";

const navItems = [
  { id: "menu", label: "Menu", icon: UtensilsCrossed, path: "menu" },
  { id: "cart", label: "Cart", icon: ShoppingCart, path: "cart" },
  { id: "orders", label: "Orders", icon: ClipboardList, path: "orders" },
  { id: "pay", label: "Pay", icon: CreditCard, path: "pay" },
  { id: "review", label: "Review", icon: Star, path: "review" },
];

export default function TenantCustomerLayout() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isRegistered, tenant_slug, tenant_name, name, table_id, clearSession } =
    useSessionStore();

  // If not registered for this tenant, redirect to landing
  useEffect(() => {
    if (!isRegistered || tenant_slug !== slug) {
      // Allow access to tenant landing page
      if (!pathname.includes("/table/")) {
        navigate(`/r/${slug}/table/1`, { replace: true });
      }
    }
  }, [isRegistered, tenant_slug, slug, navigate, pathname]);

  const activeTab =
    navItems.find((item) => pathname.endsWith(`/${item.path}`))?.id || "menu";

  const handleLogout = () => {
    clearSession();
    navigate(`/r/${slug}/table/1`, { replace: true });
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg-primary)]">
      {/* Top Header — Tenant Branded */}
      <header className="sticky top-0 z-30 glass border-b border-[var(--color-border)]">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "10px",
                background: "linear-gradient(135deg, #6366f1, #ec4899)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.1rem",
              }}
            >
              🍽️
            </div>
            <div>
              <h1 className="text-sm font-bold gradient-text">
                {tenant_name || slug || "Restaurant"}
              </h1>
              <p className="text-xs text-[var(--color-text-muted)]">
                {name ? `Hi ${name}` : ""} • Table {table_id}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* ➕ CUSTOMER PLUS (+) ADD MORE DISHES TO ORDER BUTTON */}
            <button
              onClick={() => navigate(`/r/${slug}/menu`)}
              title="Browse Menu & Add Additional Dishes to Order"
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 via-purple-500 to-indigo-600 text-white text-xs font-bold shadow-md hover:scale-105 active:scale-95 transition-all cursor-pointer border border-purple-400/40 flex items-center gap-1.5"
            >
              <Plus size={15} strokeWidth={3} className="text-amber-300 animate-pulse" />
              <span>+ Add Dishes</span>
            </button>

            <button
              onClick={handleLogout}
              className="p-2 rounded-lg hover:bg-white/5 text-[var(--color-text-muted)] cursor-pointer"
              title="End session"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </header>

      {/* Page Content */}
      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>

      {/* Bottom Navigation — Tenant Scoped (PWA & iOS Home Indicator Safe Area) */}
      <nav className="sticky bottom-0 z-30 glass border-t border-[var(--color-border)] safe-area-bottom">
        <div className="flex items-center justify-around py-2 px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => navigate(`/r/${slug}/${item.path}`)}
                className={`flex flex-col items-center gap-0.5 px-3 py-1.5 rounded-xl text-xs transition-all cursor-pointer ${
                  isActive
                    ? "text-purple-400"
                    : "text-[var(--color-text-muted)] hover:text-white"
                }`}
              >
                <Icon size={18} />
                <span className="font-medium">{item.label}</span>
                {isActive && (
                  <motion.div
                    layoutId="tenant-tab-indicator"
                    className="w-1 h-1 rounded-full bg-purple-400"
                    transition={{ type: "spring", stiffness: 500, damping: 30 }}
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
