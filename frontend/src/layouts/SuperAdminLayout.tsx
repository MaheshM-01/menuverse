/**
 * SuperAdminLayout — Production-grade sidebar + topbar layout for CEO Portal.
 * Dark theme with gold (#C5A572) accents on near-black backgrounds.
 * Matches PDF pages 3/8/9: persistent sidebar with navigation + top header bar.
 * Fully interactive with System Status modal, Notifications popover, Activity History popover, and Profile menu.
 */

import { useState, useEffect } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  BarChart3,
  Users,
  Settings,
  HelpCircle,
  LogOut,
  Plus,
  Search,
  Bell,
  Clock,
  Activity,
  CheckCircle2,
  AlertTriangle,
  X,
  UserCheck,
  ShieldCheck,
} from "lucide-react";
import { useSuperAdminStore } from "../store/super-admin-store";
import LogoutModal from "../components/super-admin/LogoutModal";
import SystemStatusModal from "../components/super-admin/SystemStatusModal";

/* ── colour tokens ─────────────────────────────────────────────── */
const C = {
  sidebarBg: "#0D0D0D",
  contentBg: "#141414",
  cardBg: "#1A1A1A",
  gold: "#C5A572",
  goldHover: "#D4B88A",
  goldDark: "#6B5C2A",
  textPrimary: "#FFFFFF",
  textSecondary: "#8A8A8A",
  textMuted: "#555555",
  border: "#1F1F1F",
  borderLight: "#2A2A2A",
  activeNav: "rgba(197,165,114,0.12)",
  hoverNav: "rgba(255,255,255,0.04)",
};

/* ── navigation items ──────────────────────────────────────────── */
const NAV_ITEMS = [
  { label: "CEO Command Center", icon: BarChart3, path: "/super-admin" },
  { label: "Hotels & Restaurants", icon: Building2, path: "/super-admin/hotels" },
  { label: "Users", icon: Users, path: "/super-admin/users" },
  { label: "Settings", icon: Settings, path: "/super-admin/settings" },
];

export default function SuperAdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, adminName, email, clearSuperAdminSession } =
    useSuperAdminStore();

  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showSystemStatusModal, setShowSystemStatusModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");

  const [notifications, setNotifications] = useState([
    { id: "1", title: "New Property Onboarded", time: "10m ago", read: false, type: "success" },
    { id: "2", title: "TripoSR AI Render Completed", time: "45m ago", read: false, type: "info" },
    { id: "3", title: "Monthly ARR Passed $3.8M", time: "2h ago", read: true, type: "gold" },
  ]);

  const [auditLogs] = useState([
    { id: "1", action: "Tenant Onboarded", detail: "The Grand Aurelian registered", time: "12 mins ago" },
    { id: "2", action: "Settings Updated", detail: "Require 2FA enabled globally", time: "1 hour ago" },
    { id: "3", action: "User Invited", detail: "Jordan Vance added as Editor", time: "3 hours ago" },
    { id: "4", action: "System Check", detail: "All core services operational", time: "6 hours ago" },
  ]);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/super-admin/login", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleLogout = () => {
    clearSuperAdminSession();
    navigate("/super-admin/login", { replace: true });
  };

  const isActive = (path: string) => {
    if (path === "/super-admin") return location.pathname === "/super-admin";
    return location.pathname.startsWith(path);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  if (!isAuthenticated) return null;

  const sidebarWidth = 240;

  return (
    <div style={{ display: "flex", minHeight: "100dvh", background: C.contentBg }}>
      {/* ═══ SIDEBAR ═══ */}
      <aside
        style={{
          width: sidebarWidth,
          minWidth: sidebarWidth,
          background: C.sidebarBg,
          borderRight: `1px solid ${C.border}`,
          display: "flex",
          flexDirection: "column",
          position: "fixed",
          top: 0,
          left: 0,
          bottom: 0,
          zIndex: 40,
        }}
      >
        {/* Logo Area */}
        <div
          style={{
            padding: "1.25rem 1.25rem",
            borderBottom: `1px solid ${C.border}`,
          }}
        >
          <h1
            style={{
              fontSize: "1.1rem",
              fontWeight: 700,
              color: C.gold,
              fontFamily: "'Inter', sans-serif",
              letterSpacing: "-0.01em",
            }}
          >
            Menukit Admin
          </h1>
          <p
            style={{
              fontSize: "0.7rem",
              color: C.textSecondary,
              marginTop: "2px",
            }}
          >
            Super Admin Console
          </p>
        </div>

        {/* New Property Button */}
        <div style={{ padding: "0.75rem 1rem" }}>
          <button
            onClick={() => navigate("/super-admin/add-hotel")}
            style={{
              width: "100%",
              padding: "0.6rem 1rem",
              borderRadius: "8px",
              border: "none",
              background: C.gold,
              color: "#0D0D0D",
              fontSize: "0.8rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.4rem",
              transition: "all 0.2s",
              fontFamily: "'Inter', sans-serif",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = C.goldHover;
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = C.gold;
            }}
          >
            <Plus size={16} strokeWidth={2.5} />
            New Property
          </button>
        </div>

        {/* Main Nav */}
        <nav style={{ flex: 1, padding: "0.5rem 0.5rem", overflow: "auto" }}>
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.path);
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                onClick={() => navigate(item.path)}
                style={{
                  width: "100%",
                  padding: "0.65rem 0.75rem",
                  borderRadius: "8px",
                  border: "none",
                  background: active ? C.activeNav : "transparent",
                  color: active ? C.gold : C.textSecondary,
                  fontSize: "0.85rem",
                  fontWeight: active ? 600 : 500,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "flex-start",
                  gap: "0.65rem",
                  transition: "all 0.15s",
                  marginBottom: "2px",
                  fontFamily: "'Inter', sans-serif",
                  position: "relative",
                }}
                onMouseEnter={(e) => {
                  if (!active) e.currentTarget.style.background = C.hoverNav;
                }}
                onMouseLeave={(e) => {
                  if (!active) e.currentTarget.style.background = "transparent";
                }}
              >
                {active && (
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: "20%",
                      width: "3px",
                      height: "60%",
                      background: C.gold,
                      borderRadius: "2px",
                    }}
                  />
                )}
                <Icon size={18} />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Bottom Section */}
        <div
          style={{
            borderTop: `1px solid ${C.border}`,
            padding: "0.5rem",
          }}
        >
          {/* System Status Button */}
          <button
            onClick={() => setShowSystemStatusModal(true)}
            style={{
              width: "100%",
              padding: "0.6rem 0.75rem",
              borderRadius: "8px",
              border: "none",
              background: "transparent",
              color: C.textSecondary,
              fontSize: "0.8rem",
              fontWeight: 500,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-start",
              gap: "0.65rem",
              transition: "all 0.15s",
              marginBottom: "2px",
              fontFamily: "'Inter', sans-serif",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = C.hoverNav;
              e.currentTarget.style.color = "#22C55E";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = C.textSecondary;
            }}
          >
            <Activity size={16} color="#22C55E" />
            System Status
          </button>

          {/* Support */}
          <button
            onClick={() => navigate("/super-admin/support")}
            style={{
              width: "100%",
              padding: "0.6rem 0.75rem",
              borderRadius: "8px",
              border: "none",
              background: isActive("/super-admin/support") ? C.activeNav : "transparent",
              color: isActive("/super-admin/support") ? C.gold : C.textSecondary,
              fontSize: "0.8rem",
              fontWeight: 500,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-start",
              gap: "0.65rem",
              transition: "all 0.15s",
              marginBottom: "2px",
              fontFamily: "'Inter', sans-serif",
            }}
            onMouseEnter={(e) => {
              if (!isActive("/super-admin/support")) e.currentTarget.style.background = C.hoverNav;
            }}
            onMouseLeave={(e) => {
              if (!isActive("/super-admin/support")) e.currentTarget.style.background = "transparent";
            }}
          >
            <HelpCircle size={16} />
            Support
          </button>

          {/* Logout */}
          <button
            onClick={() => setShowLogoutModal(true)}
            style={{
              width: "100%",
              padding: "0.6rem 0.75rem",
              borderRadius: "8px",
              border: "none",
              background: "transparent",
              color: C.textSecondary,
              fontSize: "0.8rem",
              fontWeight: 500,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-start",
              gap: "0.65rem",
              transition: "all 0.15s",
              marginBottom: "4px",
              fontFamily: "'Inter', sans-serif",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = "rgba(239,68,68,0.08)";
              e.currentTarget.style.color = "#EF4444";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = "transparent";
              e.currentTarget.style.color = C.textSecondary;
            }}
          >
            <LogOut size={16} />
            Logout
          </button>

          {/* Admin Info */}
          <div
            style={{
              padding: "0.75rem",
              display: "flex",
              alignItems: "center",
              gap: "0.6rem",
              borderTop: `1px solid ${C.border}`,
              marginTop: "0.25rem",
            }}
          >
            <div
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                background: `linear-gradient(135deg, ${C.gold}, ${C.goldDark})`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFF",
                fontSize: "0.75rem",
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {(adminName || "A").charAt(0).toUpperCase()}
            </div>
            <div style={{ minWidth: 0 }}>
              <p
                style={{
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color: C.textPrimary,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {adminName || "Admin User"}
              </p>
              <p
                style={{
                  fontSize: "0.65rem",
                  color: C.textMuted,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {email || "admin@menukit.com"}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* ═══ MAIN CONTENT ═══ */}
      <div
        style={{
          flex: 1,
          marginLeft: sidebarWidth,
          display: "flex",
          flexDirection: "column",
          minHeight: "100dvh",
        }}
      >
        {/* Top Bar */}
        <header
          style={{
            height: "56px",
            borderBottom: `1px solid ${C.border}`,
            background: C.sidebarBg,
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
            <h2
              style={{
                fontSize: "0.95rem",
                fontWeight: 700,
                color: C.textPrimary,
                fontFamily: "'Inter', sans-serif",
              }}
            >
              Super Admin
            </h2>
            {/* Search */}
            <div
              style={{
                position: "relative",
                display: "flex",
                alignItems: "center",
              }}
            >
              <Search
                size={14}
                color={C.textMuted}
                style={{ position: "absolute", left: "10px" }}
              />
              <input
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Search hotels, users..."
                style={{
                  width: "260px",
                  padding: "0.45rem 0.75rem 0.45rem 2rem",
                  borderRadius: "8px",
                  border: `1px solid ${C.borderLight}`,
                  background: C.cardBg,
                  color: C.textPrimary,
                  fontSize: "0.8rem",
                  outline: "none",
                  fontFamily: "'Inter', sans-serif",
                  transition: "border-color 0.2s",
                }}
                onFocus={(e) => {
                  e.currentTarget.style.borderColor = C.gold;
                }}
                onBlur={(e) => {
                  e.currentTarget.style.borderColor = C.borderLight;
                }}
              />
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", position: "relative" }}>
            {/* Notification Bell */}
            <button
              onClick={() => {
                setShowNotifications(!showNotifications);
                setShowHistory(false);
                setShowProfileMenu(false);
              }}
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                border: "none",
                background: showNotifications ? C.hoverNav : "transparent",
                color: unreadCount > 0 ? C.gold : C.textSecondary,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.15s",
                position: "relative",
              }}
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: "6px",
                    right: "6px",
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    background: C.gold,
                  }}
                />
              )}
            </button>

            {/* Notifications Popover */}
            <AnimatePresence>
              {showNotifications && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "45px",
                    width: "320px",
                    background: "#1A1A1A",
                    borderRadius: "12px",
                    border: "1px solid #2A2A2A",
                    boxShadow: "0 20px 40px rgba(0,0,0,0.5)",
                    zIndex: 50,
                    padding: "1rem",
                    color: "#FFFFFF",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "0.75rem",
                      paddingBottom: "0.5rem",
                      borderBottom: "1px solid #2A2A2A",
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: "0.85rem", color: C.gold }}>Notifications</span>
                    <button
                      onClick={() => setNotifications(notifications.map((n) => ({ ...n, read: true })))}
                      style={{ background: "none", border: "none", color: "#8A8A8A", fontSize: "0.7rem", cursor: "pointer" }}
                    >
                      Mark all read
                    </button>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    {notifications.map((n) => (
                      <div
                        key={n.id}
                        style={{
                          padding: "0.6rem 0.75rem",
                          borderRadius: "8px",
                          background: n.read ? "transparent" : "rgba(197,165,114,0.08)",
                          border: `1px solid ${n.read ? "#222" : "rgba(197,165,114,0.2)"}`,
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <div>
                          <p style={{ fontSize: "0.8rem", fontWeight: 600, margin: 0, color: "#FFF" }}>{n.title}</p>
                          <p style={{ fontSize: "0.65rem", color: "#666", margin: "2px 0 0" }}>{n.time}</p>
                        </div>
                        {!n.read && <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: C.gold }} />}
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* History Clock Button */}
            <button
              onClick={() => {
                setShowHistory(!showHistory);
                setShowNotifications(false);
                setShowProfileMenu(false);
              }}
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                border: "none",
                background: showHistory ? C.hoverNav : "transparent",
                color: C.textSecondary,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transition: "all 0.15s",
              }}
            >
              <Clock size={18} />
            </button>

            {/* History Popover */}
            <AnimatePresence>
              {showHistory && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  style={{
                    position: "absolute",
                    right: "40px",
                    top: "45px",
                    width: "320px",
                    background: "#1A1A1A",
                    borderRadius: "12px",
                    border: "1px solid #2A2A2A",
                    boxShadow: "0 20px 40px rgba(0,0,0,0.5)",
                    zIndex: 50,
                    padding: "1rem",
                    color: "#FFFFFF",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: "0.75rem",
                      paddingBottom: "0.5rem",
                      borderBottom: "1px solid #2A2A2A",
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: "0.85rem", color: C.gold }}>Platform Activity Log</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        style={{
                          padding: "0.5rem 0.65rem",
                          borderRadius: "6px",
                          background: "#141414",
                          border: "1px solid #222",
                        }}
                      >
                        <p style={{ fontSize: "0.75rem", fontWeight: 600, color: "#FFF", margin: 0 }}>{log.action}</p>
                        <p style={{ fontSize: "0.7rem", color: "#8A8A8A", margin: "2px 0" }}>{log.detail}</p>
                        <span style={{ fontSize: "0.65rem", color: "#555" }}>{log.time}</span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Avatar Dropdown Button */}
            <div
              onClick={() => {
                setShowProfileMenu(!showProfileMenu);
                setShowNotifications(false);
                setShowHistory(false);
              }}
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "50%",
                background: `linear-gradient(135deg, ${C.gold}, ${C.goldDark})`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#FFF",
                fontSize: "0.8rem",
                fontWeight: 700,
                cursor: "pointer",
                border: "2px solid rgba(197,165,114,0.3)",
              }}
            >
              {(adminName || "A").charAt(0).toUpperCase()}
            </div>

            {/* Profile Popover Menu */}
            <AnimatePresence>
              {showProfileMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "45px",
                    width: "220px",
                    background: "#1A1A1A",
                    borderRadius: "12px",
                    border: "1px solid #2A2A2A",
                    boxShadow: "0 20px 40px rgba(0,0,0,0.5)",
                    zIndex: 50,
                    padding: "0.5rem",
                    color: "#FFFFFF",
                  }}
                >
                  <div style={{ padding: "0.5rem 0.75rem", borderBottom: "1px solid #2A2A2A", marginBottom: "0.25rem" }}>
                    <p style={{ fontSize: "0.8rem", fontWeight: 700, margin: 0, color: "#FFF" }}>{adminName || "Super Admin"}</p>
                    <p style={{ fontSize: "0.65rem", color: C.gold, margin: "2px 0 0" }}>Role: CEO Administrator</p>
                  </div>
                  <button
                    onClick={() => {
                      setShowProfileMenu(false);
                      navigate("/super-admin/settings");
                    }}
                    style={{
                      width: "100%",
                      padding: "0.5rem 0.75rem",
                      borderRadius: "6px",
                      border: "none",
                      background: "transparent",
                      color: "#8A8A8A",
                      fontSize: "0.8rem",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    ⚙️ Settings
                  </button>
                  <button
                    onClick={() => {
                      setShowProfileMenu(false);
                      setShowLogoutModal(true);
                    }}
                    style={{
                      width: "100%",
                      padding: "0.5rem 0.75rem",
                      borderRadius: "6px",
                      border: "none",
                      background: "transparent",
                      color: "#EF4444",
                      fontSize: "0.8rem",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    🚪 Logout
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </header>

        {/* Page Content */}
        <main
          style={{
            flex: 1,
            overflow: "auto",
            background: C.contentBg,
          }}
        >
          <Outlet />
        </main>

        {/* Footer */}
        <footer
          style={{
            padding: "0.75rem 1.5rem",
            borderTop: `1px solid ${C.border}`,
            textAlign: "center",
            fontSize: "0.7rem",
            color: C.textMuted,
            background: C.sidebarBg,
            fontFamily: "'Inter', sans-serif",
          }}
        >
          Menukit Admin Console v2.4.1 © 2024
        </footer>
      </div>

      {/* System Status Modal */}
      <SystemStatusModal
        isOpen={showSystemStatusModal}
        onClose={() => setShowSystemStatusModal(false)}
      />

      {/* Logout Confirmation Modal */}
      <LogoutModal
        isOpen={showLogoutModal}
        onClose={() => setShowLogoutModal(false)}
        onConfirm={handleLogout}
      />
    </div>
  );
}
