/**
 * StaffLayout — Layout wrapper for Staff & Kitchen Portal.
 * Redesigned to L'Architecture Luxury Light Theme with Emerald Green Accent Palette.
 * Full access to Floor Plan, Kitchen, Payments, Menu Manager, QR Codes, and VIP Offers.
 * EXCLUDES AI Analytics & Customer CRM.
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
  QrCode,
  Tag,
  Bell,
  Search,
} from "lucide-react";
import { useStaffStore } from "../store/staff-store";

/* ── Staff Emerald Design Tokens ───────────────────────── */
const T = {
  bg: "#FDFBF7",
  sidebarBg: "#FDFBF7",
  cardBg: "#FFFFFF",
  emerald: "#059669",
  emeraldLight: "#10B981",
  emeraldBg: "rgba(5,150,105,0.10)",
  emeraldBorder: "rgba(5,150,105,0.25)",
  textPrimary: "#1A1A1A",
  textSecondary: "#6B6B6B",
  textMuted: "#9E9E9E",
  border: "#E5E0D5",
  borderLight: "#EDE8DD",
  success: "#22C55E",
  danger: "#DC2626",
};

const navItems = [
  { id: "floor", label: "Floor Plan", icon: LayoutGrid, path: "/staff" },
  { id: "kitchen", label: "Kitchen", icon: ChefHat, path: "/staff/kitchen" },
  { id: "payments", label: "Payments", icon: CreditCard, path: "/staff/payments" },
  { id: "menu", label: "Menu Manager", icon: UtensilsCrossed, path: "/staff/menu-manager" },
  { id: "qr", label: "QR Codes", icon: QrCode, path: "/staff/qr-codes" },
  { id: "offers", label: "VIP Offers", icon: Tag, path: "/staff/offers" },
];

export default function StaffLayout() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { isAuthenticated, staffName, tenantName, clearStaffSession } = useStaffStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [searchValue, setSearchValue] = useState("");

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/staff/login", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    const timer = setTimeout(() => setWsConnected(true), 1000);
    return () => clearTimeout(timer);
  }, []);

  if (!isAuthenticated) {
    return <Navigate to="/staff/login" replace />;
  }

  const handleLogout = () => {
    clearStaffSession();
    navigate("/staff/login", { replace: true });
  };

  const activeNav =
    navItems.find(
      (item) =>
        item.path === pathname ||
        (item.path !== "/staff" && pathname.startsWith(item.path))
    )?.id || "floor";

  const sidebarWidth = 260;

  /* ── Sidebar Content ── */
  const SidebarContent = ({ onNavigate }: { onNavigate?: () => void }) => (
    <>
      {/* Brand */}
      <div style={{ padding: "1.5rem 1.25rem 1rem", borderBottom: `1px solid ${T.border}` }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <div
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "8px",
              background: T.emerald,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 2px 8px rgba(5,150,105,0.2)",
            }}
          >
            <ChefHat size={18} color="#FFFFFF" />
          </div>
          <div>
            <h1
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: "1.2rem",
                fontWeight: 700,
                color: T.emerald,
                letterSpacing: "-0.01em",
                lineHeight: 1.2,
              }}
            >
              {tenantName || "MenuKit"} Staff
            </h1>
            <p style={{
              fontSize: "0.6rem",
              color: T.textMuted,
              textTransform: "uppercase",
              letterSpacing: "0.12em",
              fontWeight: 600,
              marginTop: "2px",
              fontFamily: "'Inter', sans-serif",
            }}>
              Kitchen & Menu Staff
            </p>
          </div>
        </div>
      </div>

      {/* Main Nav */}
      <nav style={{ flex: 1, padding: "0.75rem 0.6rem", overflow: "auto" }}>
        {navItems.map((item) => {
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
                background: active ? T.emeraldBg : "transparent",
                color: active ? T.emerald : T.textSecondary,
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
                    background: T.emerald,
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
        <div style={{
          padding: "0.6rem 0.85rem", borderRadius: "8px", background: T.emeraldBg,
          marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.5rem",
        }}>
          <ChefHat size={16} color={T.emerald} />
          <div>
            <p style={{ fontSize: "0.75rem", fontWeight: 700, color: T.emerald }}>{staffName || "Staff User"}</p>
            <p style={{ fontSize: "0.6rem", color: T.textMuted }}>Menu & Kitchen Editor</p>
          </div>
        </div>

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
                color: T.emerald,
              }}
            >
              {tenantName || "Staff"} Portal
            </span>

            {/* Search */}
            <div style={{ position: "relative", display: "flex", alignItems: "center" }} className="hidden md:flex">
              <Search size={14} color={T.textMuted} style={{ position: "absolute", left: "10px" }} />
              <input
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                placeholder="Search staff tools..."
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
                onFocus={(e) => { e.currentTarget.style.borderColor = T.emerald; }}
                onBlur={(e) => { e.currentTarget.style.borderColor = T.borderLight; }}
              />
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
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

            {/* Staff Avatar */}
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                background: T.emerald,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFF",
                fontSize: "0.75rem",
                fontWeight: 700,
                cursor: "pointer",
                boxShadow: "0 2px 6px rgba(5,150,105,0.3)",
              }}
            >
              {(staffName || "S").charAt(0).toUpperCase()}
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
          <Outlet />
        </main>
      </div>
    </div>
  );
}
