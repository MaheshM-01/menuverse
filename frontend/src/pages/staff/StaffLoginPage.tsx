/**
 * StaffLoginPage — Dedicated login for restaurant staff (role: 'staff').
 * Redesigned to match L'Architecture Luxury Light Theme (split-screen layout).
 * Uses warm ivory/cream palette, Playfair Display typography, and role passes.
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ChefHat, Eye, EyeOff, LogIn, Loader2 } from "lucide-react";
import { useStaffStore } from "../../store/staff-store";
import { getApiHost } from "../../lib/api";

const T = {
  bg: "#FDFBF7",
  cardBg: "#FFFFFF",
  gold: "#B8962E",
  goldLight: "#C5A23D",
  goldBg: "rgba(184,150,46,0.08)",
  emerald: "#059669",
  emeraldBg: "rgba(5,150,105,0.08)",
  textPrimary: "#1A1A1A",
  textSecondary: "#6B6B6B",
  textMuted: "#9E9E9E",
  border: "#E5E0D5",
  danger: "#DC2626",
  panelBg: "#F5F0E0",
};

export default function StaffLoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { setStaffSession } = useStaffStore();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Please enter username and password");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${getApiHost()}/api/v1/admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Invalid credentials");
      }

      const data = await res.json();

      // Guard: Only allow 'staff' role
      if (data.role !== "staff") {
        setError(
          "Access denied. This login is for Staff (Menu Editors) only. Admins should use /admin/login."
        );
        setLoading(false);
        return;
      }

      setStaffSession({
        staffId: data.admin_id || "",
        staffName: data.admin_name,
        role: data.role,
        tenantId: data.tenant_id || "",
        tenantSlug: data.tenant_slug || "",
        tenantName: data.tenant_name || "",
        accessToken: data.access_token,
      });

      navigate("/staff/menu-editor", { replace: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Login failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        display: "flex",
        background: T.bg,
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* Left Branding Panel */}
      <div
        style={{
          flex: "0 0 42%",
          background: T.panelBg,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          padding: "3rem",
          position: "relative",
          overflow: "hidden",
        }}
        className="hidden lg:flex"
      >
        {/* Decorative elements */}
        <div
          style={{
            position: "absolute",
            top: "-10%",
            right: "-10%",
            width: "300px",
            height: "300px",
            borderRadius: "50%",
            border: `1px solid rgba(184,150,46,0.15)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-5%",
            left: "-5%",
            width: "200px",
            height: "200px",
            borderRadius: "50%",
            border: `1px solid rgba(184,150,46,0.12)`,
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          style={{ textAlign: "center", zIndex: 1 }}
        >
          <div
            style={{
              width: "72px",
              height: "72px",
              borderRadius: "16px",
              background: T.emerald,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1.5rem",
              boxShadow: "0 8px 24px rgba(5,150,105,0.25)",
            }}
          >
            <ChefHat size={36} color="#FFFFFF" strokeWidth={1.5} />
          </div>
          <h1
            style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: "2.2rem",
              fontWeight: 700,
              color: T.textPrimary,
              lineHeight: 1.2,
              marginBottom: "0.75rem",
            }}
          >
            Staff & Kitchen Portal
          </h1>
          <p
            style={{
              fontSize: "0.85rem",
              color: T.textSecondary,
              maxWidth: "320px",
              lineHeight: 1.6,
            }}
          >
            Dedicated access for menu editors, chefs, and restaurant staff.
            Manage daily menus, 86'd items, and order preparation queues.
          </p>
        </motion.div>
      </div>

      {/* Right Login Form */}
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "2rem",
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          style={{ width: "100%", maxWidth: "400px" }}
        >
          {/* Mobile header */}
          <div style={{ textAlign: "center", marginBottom: "2rem" }} className="lg:hidden">
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "14px",
                background: T.emerald,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "1rem",
              }}
            >
              <ChefHat size={28} color="#FFFFFF" />
            </div>
            <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.5rem", fontWeight: 700, color: T.textPrimary }}>
              Staff & Kitchen Portal
            </h1>
          </div>

          <div
            style={{
              background: T.cardBg,
              borderRadius: "16px",
              border: `1px solid ${T.border}`,
              padding: "2rem",
              boxShadow: "0 4px 24px rgba(0,0,0,0.04)",
            }}
          >
            <h2
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: "1.5rem",
                fontWeight: 700,
                color: T.textPrimary,
                marginBottom: "0.25rem",
              }}
            >
              Staff Sign In
            </h2>
            <p style={{ fontSize: "0.8rem", color: T.textMuted, marginBottom: "1.75rem" }}>
              Enter staff credentials for Menu Editor access
            </p>

            <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: T.textSecondary, marginBottom: "0.4rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Staff Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="staff"
                  autoFocus
                  style={{
                    width: "100%",
                    padding: "0.7rem 0.85rem",
                    borderRadius: "8px",
                    border: `1px solid ${T.border}`,
                    background: T.bg,
                    color: T.textPrimary,
                    fontSize: "0.85rem",
                    outline: "none",
                    fontFamily: "'Inter', sans-serif",
                    transition: "border-color 0.2s",
                    boxSizing: "border-box",
                  }}
                  onFocus={(e) => { e.currentTarget.style.borderColor = T.emerald; }}
                  onBlur={(e) => { e.currentTarget.style.borderColor = T.border; }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: T.textSecondary, marginBottom: "0.4rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Password
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    style={{
                      width: "100%",
                      padding: "0.7rem 2.5rem 0.7rem 0.85rem",
                      borderRadius: "8px",
                      border: `1px solid ${T.border}`,
                      background: T.bg,
                      color: T.textPrimary,
                      fontSize: "0.85rem",
                      outline: "none",
                      fontFamily: "'Inter', sans-serif",
                      transition: "border-color 0.2s",
                      boxSizing: "border-box",
                    }}
                    onFocus={(e) => { e.currentTarget.style.borderColor = T.emerald; }}
                    onBlur={(e) => { e.currentTarget.style.borderColor = T.border; }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: "absolute",
                      right: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      color: T.textMuted,
                      cursor: "pointer",
                      padding: "4px",
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {error && (
                <motion.p
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  style={{
                    color: T.danger,
                    fontSize: "0.8rem",
                    textAlign: "center",
                    background: "rgba(220,38,38,0.06)",
                    borderRadius: "8px",
                    padding: "0.6rem",
                    border: "1px solid rgba(220,38,38,0.15)",
                  }}
                >
                  {error}
                </motion.p>
              )}

              <motion.button
                type="submit"
                disabled={loading}
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
                style={{
                  width: "100%",
                  padding: "0.75rem",
                  borderRadius: "8px",
                  border: "none",
                  background: T.emerald,
                  color: "#FFFFFF",
                  fontSize: "0.85rem",
                  fontWeight: 700,
                  cursor: loading ? "wait" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  fontFamily: "'Inter', sans-serif",
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  transition: "background 0.2s",
                  opacity: loading ? 0.7 : 1,
                  boxShadow: "0 4px 12px rgba(5,150,105,0.2)",
                }}
              >
                {loading ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <>
                    <LogIn size={18} />
                    Sign In as Staff
                  </>
                )}
              </motion.button>
            </form>
          </div>

          {/* Role Switcher */}
          <div style={{ marginTop: "1.5rem", textAlign: "center" }}>
            <p style={{ fontSize: "0.65rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 600, marginBottom: "0.6rem" }}>
              Select Access Role Pass
            </p>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
              <button
                type="button"
                onClick={() => navigate("/admin/login")}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.4rem 0.85rem",
                  borderRadius: "6px",
                  border: `1px solid ${T.border}`,
                  background: "#FFFFFF",
                  color: T.textSecondary,
                  fontSize: "0.75rem",
                  fontWeight: 500,
                  cursor: "pointer",
                  fontFamily: "'Inter', sans-serif",
                  transition: "all 0.15s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = T.bg; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "#FFFFFF"; }}
              >
                🏢 Hotel Management
              </button>
              <button
                type="button"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.4rem 0.85rem",
                  borderRadius: "6px",
                  border: `1px solid rgba(5,150,105,0.3)`,
                  background: T.emeraldBg,
                  color: T.emerald,
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  cursor: "default",
                  fontFamily: "'Inter', sans-serif",
                }}
              >
                👨‍🍳 Menu Editors (Staff)
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
