/**
 * InviteUserModal — Modal dialog to invite new platform administrators, editors, or support staff.
 * Integrates with backend endpoint POST /api/v1/super-admin/users/invite.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { UserPlus, X, Check, Loader2 } from "lucide-react";
import { getApiHost } from "../../lib/api";

interface InviteUserModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (newUser: { name: string; email: string; role: string }) => void;
}

export default function InviteUserModal({ isOpen, onClose, onSuccess }: InviteUserModalProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("Admin");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sentSuccess, setSentSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) {
      setError("Please fill in both name and email address.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const res = await fetch(`${getApiHost()}/api/v1/super-admin/users/invite`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), role }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "Failed to invite user");
      }

      setSentSuccess(true);
      setTimeout(() => {
        onSuccess({ name: name.trim(), email: email.trim(), role });
        setSentSuccess(false);
        setName("");
        setEmail("");
        setRole("Admin");
        onClose();
      }, 1200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to send invitation";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "rgba(0,0,0,0.65)",
          backdropFilter: "blur(8px)",
          padding: "1rem",
        }}
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            background: "#1A1A1A",
            borderRadius: "16px",
            border: "1px solid #2A2A2A",
            width: "100%",
            maxWidth: "440px",
            padding: "1.75rem",
            color: "#FFFFFF",
            boxShadow: "0 25px 50px rgba(0,0,0,0.5)",
            fontFamily: "'Inter', sans-serif",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1.25rem",
              paddingBottom: "0.85rem",
              borderBottom: "1px solid #2A2A2A",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: "rgba(197,165,114,0.15)",
                  border: "1px solid rgba(197,165,114,0.3)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#C5A572",
                }}
              >
                <UserPlus size={18} />
              </div>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700, margin: 0, color: "#FFFFFF" }}>
                Invite Platform User
              </h3>
            </div>
            <button
              onClick={onClose}
              style={{
                background: "transparent",
                border: "none",
                color: "#8A8A8A",
                cursor: "pointer",
                padding: "0.4rem",
              }}
            >
              <X size={18} />
            </button>
          </div>

          {sentSuccess ? (
            <div style={{ textAlign: "center", padding: "2rem 0" }}>
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  background: "rgba(34,197,94,0.15)",
                  color: "#22C55E",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 1rem",
                }}
              >
                <Check size={24} strokeWidth={3} />
              </div>
              <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#FFFFFF", marginBottom: "0.4rem" }}>
                Invitation Sent!
              </h4>
              <p style={{ fontSize: "0.8rem", color: "#8A8A8A" }}>
                An invite email has been dispatched to <strong style={{ color: "#C5A572" }}>{email}</strong>.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              {error && (
                <div
                  style={{
                    padding: "0.65rem 0.85rem",
                    borderRadius: "8px",
                    background: "rgba(239,68,68,0.15)",
                    border: "1px solid rgba(239,68,68,0.3)",
                    color: "#EF4444",
                    fontSize: "0.8rem",
                    marginBottom: "1rem",
                  }}
                >
                  {error}
                </div>
              )}

              {/* Full Name */}
              <div style={{ marginBottom: "1rem" }}>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: "#8A8A8A", marginBottom: "0.4rem" }}>
                  FULL NAME *
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Jordan Vance"
                  style={{
                    width: "100%",
                    padding: "0.7rem 0.85rem",
                    borderRadius: "8px",
                    border: "1px solid #2A2A2A",
                    background: "#141414",
                    color: "#FFFFFF",
                    fontSize: "0.85rem",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Email Address */}
              <div style={{ marginBottom: "1rem" }}>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: "#8A8A8A", marginBottom: "0.4rem" }}>
                  EMAIL ADDRESS *
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jordan@menukit.com"
                  style={{
                    width: "100%",
                    padding: "0.7rem 0.85rem",
                    borderRadius: "8px",
                    border: "1px solid #2A2A2A",
                    background: "#141414",
                    color: "#FFFFFF",
                    fontSize: "0.85rem",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Role Selection */}
              <div style={{ marginBottom: "1.5rem" }}>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: "#8A8A8A", marginBottom: "0.4rem" }}>
                  ROLE PERMISSIONS *
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem" }}>
                  {["Admin", "Editor", "Support"].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      style={{
                        padding: "0.6rem",
                        borderRadius: "8px",
                        border: `1px solid ${role === r ? "#C5A572" : "#2A2A2A"}`,
                        background: role === r ? "rgba(197,165,114,0.15)" : "#141414",
                        color: role === r ? "#C5A572" : "#8A8A8A",
                        fontSize: "0.8rem",
                        fontWeight: role === r ? 700 : 500,
                        cursor: "pointer",
                        transition: "all 0.15s",
                      }}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: "flex", gap: "0.75rem", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    padding: "0.65rem 1.25rem",
                    borderRadius: "8px",
                    border: "1px solid #2A2A2A",
                    background: "transparent",
                    color: "#8A8A8A",
                    fontSize: "0.8rem",
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    padding: "0.65rem 1.5rem",
                    borderRadius: "8px",
                    border: "none",
                    background: "#C5A572",
                    color: "#0D0D0D",
                    fontSize: "0.8rem",
                    fontWeight: 700,
                    cursor: loading ? "wait" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : "Send Invitation"}
                </button>
              </div>
            </form>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
