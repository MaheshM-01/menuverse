/**
 * AdminLayout — L'Architecture Luxury Light Theme.
 * Warm ivory sidebar, gold accents, serif headings, uppercase nav labels.
 * Matches the hotel management UI PDF design reference.
 */

import { useEffect, useState } from "react";
import { useLocation, useNavigate, Outlet, Navigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutGrid,
  ChefHat,
  CreditCard,
  UtensilsCrossed,
  BookOpen,
  LogOut,
  Menu,
  X,
  Wifi,
  WifiOff,
  BarChart3,
  Users,
  QrCode,
  Tag,
  Bell,
  Search,
  Settings,
  HelpCircle,
  Plus,
  Lock,
} from "lucide-react";
import { useAdminStore } from "../store/admin-store";
import { useHotelSubscriptionStore, HOTEL_MODULE_CATALOG } from "../store/hotel-subscription-store";
import SubscribeModal from "../components/SubscribeModal";

/* ── Design Tokens ─────────────────────────────────────── */
const T = {
  bg: "#FDFBF7",
  sidebarBg: "#FDFBF7",
  cardBg: "#FFFFFF",
  gold: "#B8962E",
  goldLight: "#C5A23D",
  goldBg: "rgba(184,150,46,0.10)",
  goldBorder: "rgba(184,150,46,0.25)",
  textPrimary: "#1A1A1A",
  textSecondary: "#6B6B6B",
  textMuted: "#9E9E9E",
  border: "#E5E0D5",
  borderLight: "#EDE8DD",
  success: "#22C55E",
  danger: "#DC2626",
};

const navItems = [
  { id: "floor", label: "Floor Plan", icon: LayoutGrid, path: "/admin" },
  { id: "kitchen", label: "Kitchen", icon: ChefHat, path: "/admin/kitchen" },
  { id: "payments", label: "Payments", icon: CreditCard, path: "/admin/payments" },
  { id: "menu", label: "Menu Manager", icon: UtensilsCrossed, path: "/admin/menu-manager" },
  { id: "recipes", label: "Recipe & BOM", icon: BookOpen, path: "/admin/recipes" },
  { id: "analytics", label: "AI Analytics", icon: BarChart3, path: "/admin/analytics" },
  { id: "customers", label: "Customer CRM", icon: Users, path: "/admin/customers" },
  { id: "qr", label: "QR Codes", icon: QrCode, path: "/admin/qr-codes" },
  { id: "offers", label: "VIP Offers", icon: Tag, path: "/admin/offers" },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAuthenticated, jwt, admin_name, role, tenant_name, logout } = useAdminStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [searchValue, setSearchValue] = useState("");

  if (!isAuthenticated || !jwt) {
    return <Navigate to="/admin/login" replace />;
  }

  useEffect(() => {
    const timer = setTimeout(() => setWsConnected(true), 1000);
    return () => clearTimeout(timer);
  }, []);

  if (pathname === "/admin/login") {
    return <Outlet />;
  }

  const handleLogout = () => {
    logout();
    navigate("/admin/login", { replace: true });
  };

  const activeNav = (() => {
    if (pathname.startsWith("/admin/kds") || pathname.startsWith("/admin/expo") || pathname.startsWith("/admin/kitchen")) {
      return "kitchen";
    }
    if (pathname === "/admin") {
      return "floor";
    }
    return navItems.find(
      (item) =>
        item.path === pathname ||
        (item.path !== "/admin" && pathname.startsWith(item.path))
    )?.id || "floor";
  })();

  const sidebarWidth = 260;

  /* ── Sidebar Content (shared desktop + mobile) ── */
  const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => {
    const { isSubscribed, isEnabled, openSubscribeModal } = useHotelSubscriptionStore();

    return (
      <>
        {/* Brand */}
        <div style={{ padding: "1.5rem 1.25rem 1rem", borderBottom: `1px solid ${T.border}` }}>
          <h1
            style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: "1.4rem",
              fontWeight: 700,
              color: T.gold,
              letterSpacing: "-0.01em",
              lineHeight: 1.2,
            }}
          >
            {tenant_name || "MenuKit AI"}
          </h1>
          <p style={{
            fontSize: "0.65rem",
            color: T.textMuted,
            textTransform: "uppercase",
            letterSpacing: "0.12em",
            fontWeight: 500,
            marginTop: "4px",
            fontFamily: "'Inter', sans-serif",
          }}>
            Premium Management
          </p>
        </div>

        {/* Main Nav — Shows ONLY enabled features */}
        <nav style={{ flex: 1, padding: "0.75rem 0.6rem", overflow: "auto" }}>
          {navItems
            .filter((item) => isEnabled(item.id))
            .map((item) => {
              const active = activeNav === item.id;
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    navigate(item.path);
                    onNavigate?.();
                  }}
                  style={{
                    width: "100%",
                    padding: "0.7rem 0.85rem",
                    borderRadius: "8px",
                    border: "none",
                    background: active ? T.goldBg : "transparent",
                    color: active ? T.gold : T.textSecondary,
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.7rem",
                    transition: "all 0.15s",
                    marginBottom: "2px",
                    fontFamily: "'Inter', sans-serif",
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    position: "relative",
                  }}
                  onMouseEnter={(e) => {
                    if (!active) {
                      e.currentTarget.style.background = "rgba(0,0,0,0.03)";
                      e.currentTarget.style.color = T.textPrimary;
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!active) {
                      e.currentTarget.style.background = "transparent";
                      e.currentTarget.style.color = T.textSecondary;
                    }
                  }}
                >
                  {active && (
                    <div
                      style={{
                        position: "absolute",
                        right: 0,
                        top: "20%",
                        width: "3px",
                        height: "60%",
                        background: T.gold,
                        borderRadius: "2px",
                      }}
                    />
                  )}
                  <Icon size={17} strokeWidth={1.8} />
                  {item.label}
                </button>
              );
            })}
        </nav>

        {/* Bottom Section */}
        <div style={{ borderTop: `1px solid ${T.border}`, padding: "0.6rem" }}>
          {/* Add New Property Button */}
          <button
            onClick={() => navigate("/admin")}
            style={{
              width: "100%",
              padding: "0.65rem 1rem",
              borderRadius: "8px",
              border: "none",
              background: T.gold,
              color: "#FFFFFF",
              fontSize: "0.7rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.4rem",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
              fontFamily: "'Inter', sans-serif",
              transition: "all 0.2s",
              marginBottom: "0.5rem",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = T.goldLight; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = T.gold; }}
          >
            <Plus size={14} strokeWidth={2.5} />
            Add New Property
          </button>

          {/* Settings — Navigates to /admin/settings */}
          <button
            onClick={() => {
              navigate("/admin/settings");
              onNavigate?.();
            }}
            style={{
              width: "100%",
              padding: "0.55rem 0.85rem",
              borderRadius: "6px",
              border: "none",
              background: pathname === "/admin/settings" ? T.goldBg : "transparent",
              color: pathname === "/admin/settings" ? T.gold : T.textSecondary,
              fontSize: "0.75rem",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              fontFamily: "'Inter', sans-serif",
              transition: "all 0.15s",
              textTransform: "uppercase",
              letterSpacing: "0.08em",
            }}
            onMouseEnter={(e) => {
              if (pathname !== "/admin/settings") {
                e.currentTarget.style.background = "rgba(0,0,0,0.03)";
                e.currentTarget.style.color = T.textPrimary;
              }
            }}
            onMouseLeave={(e) => {
              if (pathname !== "/admin/settings") {
                e.currentTarget.style.background = "transparent";
                e.currentTarget.style.color = T.textSecondary;
              }
            }}
          >
            <Settings size={16} strokeWidth={1.8} />
            Settings
          </button>

        {/* Support */}
        <button
          onClick={() => navigate("/admin")}
          style={{
            width: "100%",
            padding: "0.55rem 0.85rem",
            borderRadius: "6px",
            border: "none",
            background: "transparent",
            color: T.textSecondary,
            fontSize: "0.75rem",
            fontWeight: 500,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.65rem",
            fontFamily: "'Inter', sans-serif",
            transition: "all 0.15s",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(0,0,0,0.03)"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
        >
          <HelpCircle size={16} strokeWidth={1.5} />
          Support
        </button>

        {/* Sign Out */}
        <button
          onClick={handleLogout}
          style={{
            width: "100%",
            padding: "0.55rem 0.85rem",
            borderRadius: "6px",
            border: "none",
            background: "transparent",
            color: T.textSecondary,
            fontSize: "0.75rem",
            fontWeight: 500,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.65rem",
            fontFamily: "'Inter', sans-serif",
            transition: "all 0.15s",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "rgba(220,38,38,0.06)";
            e.currentTarget.style.color = T.danger;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "transparent";
            e.currentTarget.style.color = T.textSecondary;
          }}
        >
          <LogOut size={16} strokeWidth={1.5} />
          Sign Out
        </button>
      </div>
    </>
  );
};

  return (
    <div style={{ display: "flex", minHeight: "100dvh", background: T.bg }}>
      {/* ═══ DESKTOP SIDEBAR ═══ */}
      <aside
        style={{
          width: sidebarWidth,
          minWidth: sidebarWidth,
          background: T.sidebarBg,
          borderRight: `1px solid ${T.border}`,
          display: "flex",
          flexDirection: "column",
          position: "fixed",
          top: 0,
          left: 0,
          bottom: 0,
          zIndex: 40,
        }}
        className="hidden lg:flex"
      >
        <SidebarContent />
      </aside>

      {/* ═══ MOBILE SIDEBAR ═══ */}
      <AnimatePresence>
        {sidebarOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,0.3)",
                zIndex: 50,
              }}
              className="lg:hidden"
            />
            <motion.aside
              initial={{ x: -sidebarWidth }}
              animate={{ x: 0 }}
              exit={{ x: -sidebarWidth }}
              transition={{ type: "spring", damping: 25 }}
              style={{
                position: "fixed",
                left: 0,
                top: 0,
                bottom: 0,
                width: sidebarWidth,
                background: T.sidebarBg,
                borderRight: `1px solid ${T.border}`,
                zIndex: 60,
                display: "flex",
                flexDirection: "column",
              }}
              className="lg:hidden"
            >
              <div style={{ display: "flex", justifyContent: "flex-end", padding: "0.5rem" }}>
                <button
                  onClick={() => setSidebarOpen(false)}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: T.textSecondary,
                    padding: "0.5rem",
                  }}
                >
                  <X size={20} />
                </button>
              </div>
              <SidebarContent onNavigate={() => setSidebarOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* ═══ MAIN CONTENT ═══ */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          minHeight: "100dvh",
        }}
        className="lg:ml-[260px]"
      >
        {/* Top Bar */}
        <header
          style={{
            height: "56px",
            borderBottom: `1px solid ${T.border}`,
            background: T.sidebarBg,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 1.5rem",
            position: "sticky",
            top: 0,
            zIndex: 30,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            {/* Mobile hamburger */}
            <button
              onClick={() => setSidebarOpen(true)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: T.textSecondary,
                padding: "0.3rem",
              }}
              className="lg:hidden"
            >
              <Menu size={22} />
            </button>

            {/* Tenant Portal Name */}
            <span
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: "0.9rem",
                fontWeight: 600,
                color: T.textSecondary,
              }}
            >
              {tenant_name || "MenuKit"} Portal
            </span>

            {/* Search */}
            <div style={{ position: "relative", display: "flex", alignItems: "center" }} className="hidden md:flex">
              <Search size={14} color={T.textMuted} style={{ position: "absolute", left: "10px" }} />
              <input
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search..."
                style={{
                  width: "220px",
                  padding: "0.4rem 0.75rem 0.4rem 2rem",
                  borderRadius: "6px",
                  border: `1px solid ${T.borderLight}`,
                  background: "#FFFFFF",
                  color: T.textPrimary,
                  fontSize: "0.8rem",
                  outline: "none",
                  fontFamily: "'Inter', sans-serif",
                  transition: "border-color 0.2s",
                }}
                onFocus={(e) => { e.currentTarget.style.borderColor = T.gold; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = T.borderLight; }}
              />
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            {/* Booking Engine */}
            <button
              style={{
                padding: "0.35rem 0.75rem",
                borderRadius: "6px",
                border: `1px solid ${T.border}`,
                background: "#FFFFFF",
                color: T.textPrimary,
                fontSize: "0.7rem",
                fontWeight: 700,
                cursor: "pointer",
                fontFamily: "'Inter', sans-serif",
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                transition: "all 0.15s",
              }}
              className="hidden sm:block"
              onMouseEnter={(e) => { e.currentTarget.style.background = T.goldBg; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "#FFFFFF"; }}
            >
              Booking Engine
            </button>

            {/* WS Status */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                padding: "0.3rem 0.6rem",
                borderRadius: "12px",
                fontSize: "0.65rem",
                fontWeight: 600,
                color: wsConnected ? T.success : T.danger,
                background: wsConnected ? "rgba(34,197,94,0.08)" : "rgba(220,38,38,0.08)",
              }}
            >
              {wsConnected ? <Wifi size={11} /> : <WifiOff size={11} />}
              {wsConnected ? "Live" : "Offline"}
            </div>

            {/* Notification Bell */}
            <button
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "6px",
                border: "none",
                background: "transparent",
                color: T.textSecondary,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Bell size={18} strokeWidth={1.5} />
            </button>

            {/* Avatar */}
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                background: `linear-gradient(135deg, ${T.gold}, ${T.goldLight})`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFF",
                fontSize: "0.75rem",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {(admin_name || "A").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main
          style={{
            flex: 1,
            overflow: "auto",
            background: T.bg,
            padding: "1.5rem",
          }}
        >
          {(() => {
            const currentItem = (() => {
              if (pathname.startsWith("/admin/kds") || pathname.startsWith("/admin/expo")) {
                return navItems.find((i) => i.id === "kitchen");
              }
              return navItems.find(
                (item) =>
                  item.path === pathname ||
                  (item.path !== "/admin" && pathname.startsWith(item.path))
              );
            })();
            const { isEnabled } = useHotelSubscriptionStore();
            const isDisabled = currentItem ? !isEnabled(currentItem.id) : false;

            if (isDisabled && currentItem) {
              return (
                <div
                  style={{
                    maxWidth: "600px",
                    margin: "4rem auto",
                    padding: "2.5rem 2rem",
                    background: "#FFFFFF",
                    borderRadius: "16px",
                    border: "1px solid #E5E0D5",
                    boxShadow: "0 10px 30px rgba(0,0,0,0.05)",
                    textAlign: "center",
                    fontFamily: "'Inter', sans-serif",
                  }}
                >
                  <div
                    style={{
                      width: "60px",
                      height: "60px",
                      borderRadius: "50%",
                      background: "rgba(184, 150, 46, 0.12)",
                      color: "#B8962E",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "1.25rem",
                    }}
                  >
                    <Settings size={28} />
                  </div>
                  <h2
                    style={{
                      fontFamily: "'Playfair Display', Georgia, serif",
                      fontSize: "1.6rem",
                      fontWeight: 700,
                      color: "#1A1A1A",
                      margin: "0 0 0.5rem",
                    }}
                  >
                    {currentItem.label} is Disabled
                  </h2>
                  <p
                    style={{
                      fontSize: "0.85rem",
                      color: "#6B6B6B",
                      marginBottom: "1.75rem",
                      lineHeight: 1.5,
                    }}
                  >
                    This feature is currently turned off in your property settings. Enable it from the settings panel to restore sidebar access and functionality.
                  </p>
                  <button
                    onClick={() => navigate("/admin/settings")}
                    style={{
                      padding: "0.8rem 1.5rem",
                      borderRadius: "8px",
                      border: "none",
                      background: "#B8962E",
                      color: "#FFFFFF",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      boxShadow: "0 4px 12px rgba(184, 150, 46, 0.25)",
                    }}
                  >
                    <Settings size={16} /> Open Settings to Enable Feature
                  </button>
                </div>
              );
            }

            return <Outlet />;
          })()}
        </main>
      </div>
      <SubscribeModal />
    </div>
  );
}
