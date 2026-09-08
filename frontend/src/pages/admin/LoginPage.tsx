/**
 * Admin Login Page — L'Architecture Luxury Light Theme.
 * Clean split-screen: left branding panel + right login form.
 * Gold accent buttons, serif headings, warm ivory palette.
 */

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Shield, Eye, EyeOff, LogIn, Loader2 } from "lucide-react";
import { useAdminStore } from "../../store/admin-store";
import { adminApi } from "../../lib/api";
import type { AdminLoginRes } from "../../lib/types";

const T = {
  bg: "#FDFBF7",
  cardBg: "#FFFFFF",
  gold: "#B8962E",
  goldLight: "#C5A23D",
  goldBg: "rgba(184,150,46,0.08)",
  textPrimary: "#1A1A1A",
  textSecondary: "#6B6B6B",
  textMuted: "#9E9E9E",
  border: "#E5E0D5",
  danger: "#DC2626",
  panelBg: "#F5F0E0",
};

export default function LoginPage() {
  const navigate = useNavigate();
  const { isAuthenticated, setAuth } = useAdminStore();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isAuthenticated) {
      navigate("/admin", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Please fill in all fields");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = (await adminApi.login({
        username: username.trim(),
        password: password.trim(),
      })) as AdminLoginRes;

      setAuth({
        jwt: res.access_token,
        admin_name: res.admin_name,
        role: res.role,
        tenant_id: res.tenant_id,
        tenant_slug: res.tenant_slug,
        tenant_name: res.tenant_name,
      });

      navigate("/admin", { replace: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Invalid credentials";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  if (isAuthenticated) return null;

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
        {/* Decorative pattern */}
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
              background: T.gold,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1.5rem",
            }}
          >
            <Shield size={36} color="#FFFFFF" strokeWidth={1.5} />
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
            Hotel Management
          </h1>
          <p
            style={{
              fontSize: "0.85rem",
              color: T.textSecondary,
              maxWidth: "320px",
              lineHeight: 1.6,
            }}
          >
            Premium restaurant command center.
            Manage floor plans, kitchen orders, payments, and analytics — all in one place.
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
                background: T.gold,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "1rem",
              }}
            >
              <Shield size={28} color="#FFFFFF" />
            </div>
            <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.5rem", fontWeight: 700, color: T.textPrimary }}>
              Hotel Management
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
              Welcome Back
            </h2>
            <p style={{ fontSize: "0.8rem", color: T.textMuted, marginBottom: "1.75rem" }}>
              Sign in to your restaurant dashboard
            </p>

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: T.textSecondary, marginBottom: "0.4rem", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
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
                  onFocus={(e) => { e.currentTarget.style.borderColor = T.gold; }}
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
                    onFocus={(e) => { e.currentTarget.style.borderColor = T.gold; }}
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
                  background: T.gold,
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
                }}
              >
                {loading ? (
                  <Loader2 size={20} className="animate-spin" />
                ) : (
                  <>
                    <LogIn size={18} />
                    Sign In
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
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.4rem 0.85rem",
                  borderRadius: "6px",
                  border: `1px solid rgba(184,150,46,0.25)`,
                  background: T.goldBg,
                  color: T.gold,
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  cursor: "default",
                  fontFamily: "'Inter', sans-serif",
                }}
              >
                🏢 Hotel Management
              </button>
              <button
                type="button"
                onClick={() => navigate("/staff/login")}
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
                👨‍🍳 Menu Editors (Staff)
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
