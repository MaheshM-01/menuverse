/**
 * Admin Dashboard Shell Layout
 * - Left sidebar with icon navigation
 * - Top header with restaurant name + admin name + logout
 * - WebSocket status indicator
 * - Responsive — collapses sidebar on mobile
 */

import { useEffect, useState } from "react";
import { useLocation, useNavigate, Outlet, Navigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutGrid,
  ChefHat,
  CreditCard,
  UtensilsCrossed,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  ChevronRight,
  BarChart3,
  Users,
  QrCode,
  Tag,
} from "lucide-react";
import { useAdminStore } from "../store/admin-store";

const navItems = [
  {
    id: "floor",
    label: "Floor Plan",
    icon: LayoutGrid,
    path: "/admin",
  },
  {
    id: "kitchen",
    label: "Kitchen",
    icon: ChefHat,
    path: "/admin/kitchen",
  },
  {
    id: "payments",
    label: "Payments",
    icon: CreditCard,
    path: "/admin/payments",
  },
  {
    id: "menu",
    label: "Menu Manager",
    icon: UtensilsCrossed,
    path: "/admin/menu-manager",
  },
  {
    id: "analytics",
    label: "AI Analytics",
    icon: BarChart3,
    path: "/admin/analytics",
  },
  {
    id: "customers",
    label: "Customer CRM",
    icon: Users,
    path: "/admin/customers",
  },
  {
    id: "qr",
    label: "QR Codes",
    icon: QrCode,
    path: "/admin/qr-codes",
  },
  {
    id: "offers",
    label: "VIP Offers",
    icon: Tag,
    path: "/admin/offers",
  },
];


export default function AdminLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAuthenticated, jwt, admin_name, role, tenant_name, logout } = useAdminStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);

  // Strict Auth Guard — Redirect to login if not authenticated
  if (!isAuthenticated || !jwt) {
    return <Navigate to="/admin/login" replace />;
  }

  // Simulate WS status
  useEffect(() => {
    const timer = setTimeout(() => setWsConnected(true), 1000);
    return () => clearTimeout(timer);
  }, []);

  // If on login page, don't show shell
  if (pathname === "/admin/login") {
    return <Outlet />;
  }

  const handleLogout = () => {
    logout();
    navigate("/admin/login", { replace: true });
  };

  if (!isAuthenticated) return null;

  const activeNav =
    navItems.find(
      (item) =>
        item.path === pathname ||
        (item.path !== "/admin" && pathname.startsWith(item.path))
    )?.id || "floor";

  return (
    <div className="min-h-dvh flex bg-[var(--color-bg-primary)]">
      {/* ---- Sidebar (Desktop) ---- */}
      <aside className="hidden lg:flex flex-col w-64 glass border-r border-[var(--color-border)]">
        {/* Logo */}
        <div className="p-6 border-b border-[var(--color-border)]">
          <h1 className="text-xl font-bold gradient-text">{tenant_name || "MenuKit AI"}</h1>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            Restaurant Command Center
          </p>
        </div>

        {/* Nav Items */}
        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => {
            const isActive = activeNav === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => navigate(item.path)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                  isActive
                    ? "bg-purple-500/20 text-purple-300 border border-purple-500/30"
                    : "text-[var(--color-text-secondary)] hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon size={18} />
                {item.label}
                {isActive && (
                  <ChevronRight size={14} className="ml-auto" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Admin info + Logout */}
        <div className="p-4 border-t border-[var(--color-border)]">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center text-sm font-bold">
              {admin_name?.[0]?.toUpperCase()}
            </div>
            <div>
              <p className="text-sm font-medium">{admin_name}</p>
              <p className="text-xs text-[var(--color-text-muted)] capitalize">
                {role}
              </p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
          >
            <LogOut size={16} />
            Sign Out
          </button>
        </div>
      </aside>

      {/* ---- Mobile Sidebar Overlay ---- */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className="fixed inset-0 bg-black/60 z-40 lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", damping: 25 }}
              className="fixed left-0 top-0 bottom-0 w-72 glass border-r border-[var(--color-border)] z-50 lg:hidden flex flex-col"
            >
              <div className="p-4 flex items-center justify-between border-b border-[var(--color-border)]">
                <h1 className="text-lg font-bold gradient-text">
                  Neural Bites
                </h1>
                <button
                  onClick={() => setSidebarOpen(false)}
                  className="p-2 rounded-lg hover:bg-white/5"
                >
                  <X size={20} />
                </button>
              </div>
              <nav className="flex-1 p-4 space-y-1">
                {navItems.map((item) => {
                  const isActive = activeNav === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        navigate(item.path);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                        isActive
                          ? "bg-purple-500/20 text-purple-300"
                          : "text-[var(--color-text-secondary)] hover:bg-white/5"
                      }`}
                    >
                      <Icon size={18} />
                      {item.label}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[var(--color-border)]">
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                >
                  <LogOut size={16} />
                  Sign Out
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ---- Main Content ---- */}
      <div className="flex-1 flex flex-col min-h-dvh">
        {/* Top Header */}
        <header className="sticky top-0 z-30 glass border-b border-[var(--color-border)]">
          <div className="px-4 lg:px-6 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-2 rounded-lg hover:bg-white/5 lg:hidden cursor-pointer"
              >
                <Menu size={20} />
              </button>
              <div>
                <h2 className="font-semibold text-sm">
                  {navItems.find((n) => n.id === activeNav)?.label ||
                    "Dashboard"}
                </h2>
                <p className="text-xs text-[var(--color-text-muted)]">
                  Real-time management console
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {/* WS Status */}
              <div
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs ${
                  wsConnected
                    ? "bg-emerald-500/10 text-emerald-400"
                    : "bg-red-500/10 text-red-400"
                }`}
              >
                {wsConnected ? (
                  <Wifi size={12} />
                ) : (
                  <WifiOff size={12} />
                )}
                {wsConnected ? "Live" : "Offline"}
              </div>

              {/* Admin badge (mobile) */}
              <div className="lg:hidden w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-cyan-500 flex items-center justify-center text-xs font-bold">
                {admin_name?.[0]?.toUpperCase()}
              </div>
            </div>
          </div>
        </header>

        {/* Page Content (Outlet) */}
        <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
          <Outlet />
        </main>

        {/* Bottom Status Bar */}
        <footer className="glass border-t border-[var(--color-border)] px-4 py-2 flex items-center justify-between text-xs text-[var(--color-text-muted)]">
          <span>MenuKit AI v2.0</span>
          <span className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                wsConnected ? "bg-emerald-400" : "bg-red-400"
              }`}
            />
            WebSocket {wsConnected ? "Connected" : "Disconnected"}
          </span>
        </footer>
      </div>
    </div>
  );
}
