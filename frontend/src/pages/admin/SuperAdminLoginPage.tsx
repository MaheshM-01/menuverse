/**
 * SuperAdminLoginPage — Premium split-screen login for CEO Portal.
 * Left: luxury ambiance image with overlay text.
 * Right: dark login form with gold accents.
 * Includes splash/loading screen animation before login form appears.
 * Matches PDF pages 1 & 2.
 */

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useSuperAdminStore } from "../../store/super-admin-store";
import { getApiHost } from "../../lib/api";

const C = {
  bg: "#0D0D0D",
  gold: "#C5A572",
  goldDark: "#6B5C2A",
  goldHover: "#D4B88A",
  textPrimary: "#FFFFFF",
  textSecondary: "#8A8A8A",
  inputBg: "#FFFFFF",
  inputBorder: "#D1D5DB",
};

export default function SuperAdminLoginPage() {
  const [showSplash, setShowSplash] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const { setSuperAdminSession, isAuthenticated } = useSuperAdminStore();

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      navigate("/super-admin", { replace: true });
    }
  }, [isAuthenticated, navigate]);

  // Splash screen timer
  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 2800);
    return () => clearTimeout(timer);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError("Please enter email and password");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${getApiHost()}/api/v1/super-admin/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || "Invalid credentials");
      }

      const data = await res.json();
      setSuperAdminSession({
        accessToken: data.access_token,
        adminName: data.admin_name,
        email: data.email,
        role: data.role,
      });

      navigate("/super-admin", { replace: true });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Authentication failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* ═══ SPLASH SCREEN (Page 1) ═══ */}
      <AnimatePresence>
        {showSplash && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 100,
              background: "#0B0E13",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {/* Logo Icon */}
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3, duration: 0.5 }}
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "12px",
                background: "rgba(197,165,114,0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "1.5rem",
                border: "1px solid rgba(197,165,114,0.2)",
              }}
            >
              <span style={{ fontSize: "1.5rem" }}>✕</span>
            </motion.div>

            {/* Brand Name */}
            <motion.h1
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6, duration: 0.5 }}
              style={{
                fontSize: "2.5rem",
                fontWeight: 700,
                color: C.gold,
                fontFamily: "'Georgia', 'Times New Roman', serif",
                letterSpacing: "0.02em",
                marginBottom: "0.5rem",
              }}
            >
              Menukit
            </motion.h1>

            {/* Tagline */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.0, duration: 0.5 }}
              style={{
                fontSize: "0.7rem",
                letterSpacing: "0.35em",
                color: "#6B7280",
                textTransform: "uppercase",
                fontWeight: 500,
                fontFamily: "'Inter', sans-serif",
                marginBottom: "2.5rem",
              }}
            >
              CULINARY ARCHITECTURE
            </motion.p>

            {/* Loading Bar */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.4 }}
              style={{
                width: "120px",
                height: "2px",
                background: "rgba(255,255,255,0.06)",
                borderRadius: "2px",
                overflow: "hidden",
                marginBottom: "1rem",
              }}
            >
              <motion.div
                initial={{ width: "0%" }}
                animate={{ width: "100%" }}
                transition={{ delay: 1.5, duration: 1.2, ease: "easeInOut" }}
                style={{
                  height: "100%",
                  background: `linear-gradient(90deg, ${C.gold}, ${C.goldHover})`,
                  borderRadius: "2px",
                }}
              />
            </motion.div>

            {/* Status Text */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              transition={{ delay: 1.6 }}
              style={{
                fontSize: "0.6rem",
                letterSpacing: "0.15em",
                color: "#4B5563",
                textTransform: "uppercase",
                fontFamily: "'Inter', sans-serif",
              }}
            >
              ESTABLISHING SECURE CONNECTION
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ═══ LOGIN SCREEN (Page 2) ═══ */}
      <div
        style={{
          minHeight: "100dvh",
          display: "flex",
          fontFamily: "'Inter', sans-serif",
        }}
      >
        {/* Left Half — Ambiance Image */}
        <div
          style={{
            flex: 1,
            position: "relative",
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            justifyContent: "flex-end",
          }}
        >
          {/* Background Image */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              backgroundImage:
                "url('https://images.unsplash.com/photo-1590490360182-c33d57733427?w=1200&q=80')",
              backgroundSize: "cover",
              backgroundPosition: "center",
              filter: "brightness(0.5)",
            }}
          />
          {/* Gradient Overlay */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.3) 50%, rgba(0,0,0,0.1) 100%)",
            }}
          />

          {/* Text Overlay */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 3.2, duration: 0.6 }}
            style={{
              position: "relative",
              zIndex: 2,
              padding: "3rem",
            }}
          >
            <h2
              style={{
                fontSize: "1.5rem",
                fontWeight: 700,
                color: C.gold,
                marginBottom: "0.5rem",
                fontFamily: "'Georgia', serif",
              }}
            >
              Menukit Super Admin
            </h2>
            <p
              style={{
                fontSize: "0.85rem",
                color: "rgba(255,255,255,0.7)",
                lineHeight: 1.6,
                maxWidth: "320px",
              }}
            >
              Manage the bespoke digital experience with unparalleled precision
              and control.
            </p>
          </motion.div>
        </div>

        {/* Right Half — Login Form */}
        <div
          style={{
            flex: 1,
            background: C.bg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "2rem",
          }}
        >
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 3.0, duration: 0.5 }}
            style={{ width: "100%", maxWidth: "380px" }}
          >
            {/* Brand */}
            <h1
              style={{
                fontSize: "2.25rem",
                fontWeight: 700,
                color: C.gold,
                fontFamily: "'Georgia', 'Times New Roman', serif",
                marginBottom: "0.5rem",
              }}
            >
              Menukit
            </h1>
            <p
              style={{
                fontSize: "0.875rem",
                color: C.textSecondary,
                marginBottom: "2.5rem",
              }}
            >
              Welcome back. Please enter your credentials.
            </p>

            {/* Error */}
            {error && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  padding: "0.75rem 1rem",
                  borderRadius: "8px",
                  background: "rgba(239,68,68,0.1)",
                  border: "1px solid rgba(239,68,68,0.25)",
                  color: "#EF4444",
                  fontSize: "0.8rem",
                  marginBottom: "1.5rem",
                }}
              >
                {error}
              </motion.div>
            )}

            {/* Form */}
            <form onSubmit={handleLogin}>
              {/* Email */}
              <div style={{ marginBottom: "1.25rem" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.7rem",
                    color: C.textSecondary,
                    marginBottom: "0.4rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    fontWeight: 500,
                  }}
                >
                  Email Address
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin@aureliannoir.com"
                  autoComplete="username"
                  autoFocus
                  style={{
                    width: "100%",
                    padding: "0.8rem 1rem",
                    borderRadius: "6px",
                    border: "none",
                    background: C.inputBg,
                    color: "#111827",
                    fontSize: "0.875rem",
                    outline: "none",
                    fontFamily: "'Inter', sans-serif",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Password */}
              <div style={{ marginBottom: "1rem" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.7rem",
                    color: C.textSecondary,
                    marginBottom: "0.4rem",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    fontWeight: 500,
                  }}
                >
                  Password
                </label>
                <div style={{ position: "relative" }}>
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    style={{
                      width: "100%",
                      padding: "0.8rem 2.5rem 0.8rem 1rem",
                      borderRadius: "6px",
                      border: "none",
                      background: C.inputBg,
                      color: "#111827",
                      fontSize: "0.875rem",
                      outline: "none",
                      fontFamily: "'Inter', sans-serif",
                      boxSizing: "border-box",
                    }}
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
                      cursor: "pointer",
                      color: "#9CA3AF",
                      display: "flex",
                    }}
                  >
                    {showPassword ? (
                      <Eye size={16} />
                    ) : (
                      <EyeOff size={16} />
                    )}
                  </button>
                </div>
              </div>

              {/* Remember Me + Forgot */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "2rem",
                }}
              >
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                    cursor: "pointer",
                    fontSize: "0.8rem",
                    color: C.textSecondary,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    style={{
                      width: "15px",
                      height: "15px",
                      accentColor: C.gold,
                      cursor: "pointer",
                    }}
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  style={{
                    background: "none",
                    border: "none",
                    color: C.gold,
                    fontSize: "0.8rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: "'Inter', sans-serif",
                  }}
                >
                  Forgot password?
                </button>
              </div>

              {/* Sign In Button */}
              <button
                type="submit"
                disabled={loading}
                style={{
                  width: "100%",
                  padding: "0.9rem",
                  borderRadius: "6px",
                  border: "none",
                  background: C.gold,
                  color: "#0D0D0D",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  letterSpacing: "0.15em",
                  textTransform: "uppercase",
                  cursor: loading ? "not-allowed" : "pointer",
                  opacity: loading ? 0.7 : 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  transition: "all 0.2s",
                  fontFamily: "'Inter', sans-serif",
                }}
                onMouseEnter={(e) => {
                  if (!loading) e.currentTarget.style.background = C.goldHover;
                }}
                onMouseLeave={(e) => {
                  if (!loading) e.currentTarget.style.background = C.gold;
                }}
              >
                {loading ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  "SIGN IN"
                )}
              </button>
            </form>
          </motion.div>
        </div>
      </div>

      {/* Responsive: Stack on mobile */}
      <style>{`
        @media (max-width: 768px) {
          div[style*="minHeight: 100dvh"] {
            flex-direction: column !important;
          }
          div[style*="minHeight: 100dvh"] > div:first-child {
            min-height: 200px;
            flex: none !important;
          }
        }
      `}</style>
    </>
  );
}
