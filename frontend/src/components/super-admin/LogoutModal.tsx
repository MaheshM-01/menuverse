/**
 * LogoutModal — Confirm logout dialog for Super Admin Portal.
 * Matches PDF page 13: centered card, logout icon, Cancel/Logout buttons.
 */

import { motion, AnimatePresence } from "framer-motion";
import { LogOut } from "lucide-react";

interface LogoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export default function LogoutModal({ isOpen, onClose, onConfirm }: LogoutModalProps) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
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
            background: "rgba(0,0,0,0.5)",
            backdropFilter: "blur(8px)",
          }}
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: "#FFFFFF",
              borderRadius: "16px",
              padding: "3rem 2.5rem 2rem",
              width: "100%",
              maxWidth: "420px",
              textAlign: "center",
              boxShadow: "0 25px 60px rgba(0,0,0,0.15)",
              border: "1px solid #E5E7EB",
            }}
          >
            {/* Logout Icon */}
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                background: "#F3F4F6",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 1.5rem",
                border: "1px solid #E5E7EB",
              }}
            >
              <LogOut size={24} color="#374151" />
            </div>

            {/* Title */}
            <h2
              style={{
                fontSize: "1.5rem",
                fontWeight: 700,
                color: "#111827",
                marginBottom: "0.5rem",
                fontFamily: "'Inter', sans-serif",
              }}
            >
              Confirm Logout
            </h2>

            {/* Description */}
            <p
              style={{
                fontSize: "0.875rem",
                color: "#6B7280",
                lineHeight: 1.6,
                marginBottom: "2rem",
              }}
            >
              Are you sure you want to log out of
              <br />
              the Menukit Admin console?
            </p>

            {/* Buttons */}
            <div
              style={{
                display: "flex",
                gap: "0.75rem",
                justifyContent: "center",
              }}
            >
              <button
                onClick={onClose}
                style={{
                  flex: 1,
                  padding: "0.75rem 1.5rem",
                  borderRadius: "10px",
                  border: "1px solid #D1D5DB",
                  background: "#FFFFFF",
                  color: "#374151",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "all 0.2s",
                  fontFamily: "'Inter', sans-serif",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "#F9FAFB";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "#FFFFFF";
                }}
              >
                Cancel
              </button>
              <button
                onClick={onConfirm}
                style={{
                  flex: 1,
                  padding: "0.75rem 1.5rem",
                  borderRadius: "10px",
                  border: "none",
                  background: "#6B5C2A",
                  color: "#FFFFFF",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "all 0.2s",
                  fontFamily: "'Inter', sans-serif",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "#7D6B32";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "#6B5C2A";
                }}
              >
                Logout
              </button>
            </div>

            {/* Watermark */}
            <p
              style={{
                marginTop: "2rem",
                fontSize: "0.7rem",
                letterSpacing: "0.2em",
                color: "#9CA3AF",
                fontWeight: 600,
                textTransform: "uppercase",
              }}
            >
              MENUKIT
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
