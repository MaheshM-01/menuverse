import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check, Lock, Sparkles, ShieldCheck, Zap } from "lucide-react";
import { useHotelSubscriptionStore, FeatureModule } from "../store/hotel-subscription-store";

interface SubscribeModalProps {
  feature?: FeatureModule | null;
  onClose?: () => void;
}

export default function SubscribeModal({ feature: propFeature, onClose }: SubscribeModalProps) {
  const { modalFeature, closeSubscribeModal, subscribeToFeature, upgradePlan } = useHotelSubscriptionStore();

  const feature = propFeature ?? modalFeature;

  if (!feature) return null;

  const handleClose = () => {
    if (onClose) onClose();
    else closeSubscribeModal();
  };

  const handleSubscribe = () => {
    if (feature.requiredTier === "ENTERPRISE") {
      upgradePlan("ENTERPRISE");
    } else if (feature.requiredTier === "PRO") {
      upgradePlan("PRO");
    } else {
      subscribeToFeature(feature.id);
    }
    handleClose();
  };

  return (
    <AnimatePresence>
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 9999,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "1rem",
          background: "rgba(10, 10, 10, 0.65)",
          backdropFilter: "blur(6px)",
        }}
        onClick={handleClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 20 }}
          transition={{ type: "spring", stiffness: 300, damping: 25 }}
          style={{
            width: "100%",
            maxWidth: "520px",
            background: "#FDFBF7",
            borderRadius: "16px",
            border: "1px solid #E5E0D5",
            boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(184, 150, 46, 0.15)",
            overflow: "hidden",
            position: "relative",
            fontFamily: "'Inter', sans-serif",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top Gold Banner / Close Button */}
          <div
            style={{
              padding: "1.75rem 1.75rem 1.25rem",
              background: "linear-gradient(135deg, #F9F6EE 0%, #F3EDDF 100%)",
              borderBottom: "1px solid #E5E0D5",
              position: "relative",
            }}
          >
            <button
              onClick={handleClose}
              style={{
                position: "absolute",
                right: "1.25rem",
                top: "1.25rem",
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                border: "1px solid #E5E0D5",
                background: "#FFFFFF",
                color: "#6B6B6B",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                transition: "all 0.15s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = "#1A1A1A";
                e.currentTarget.style.borderColor = "#B8962E";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = "#6B6B6B";
                e.currentTarget.style.borderColor = "#E5E0D5";
              }}
            >
              <X size={16} strokeWidth={2} />
            </button>

            {/* Tier Badge */}
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                padding: "0.35rem 0.75rem",
                borderRadius: "20px",
                background: "rgba(184, 150, 46, 0.12)",
                border: "1px solid rgba(184, 150, 46, 0.3)",
                color: "#B8962E",
                fontSize: "0.7rem",
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                marginBottom: "0.75rem",
              }}
            >
              <Sparkles size={13} strokeWidth={2} />
              {feature.requiredTier} PLAN FEATURE
            </div>

            <h3
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: "1.5rem",
                fontWeight: 700,
                color: "#1A1A1A",
                margin: "0 0 0.35rem",
                lineHeight: 1.25,
              }}
            >
              Subscribe to Enable {feature.name}
            </h3>
            <p
              style={{
                fontSize: "0.85rem",
                color: "#6B6B6B",
                margin: 0,
                lineHeight: 1.45,
              }}
            >
              {feature.description}
            </p>
          </div>

          {/* Body Content */}
          <div style={{ padding: "1.5rem 1.75rem" }}>
            {/* Feature Benefits List */}
            <h4
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "#9E9E9E",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                margin: "0 0 0.85rem",
              }}
            >
              Unlocked Benefits & Power Features:
            </h4>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "1.5rem" }}>
              {feature.benefits.map((benefit, idx) => (
                <div
                  key={idx}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "0.75rem",
                    fontSize: "0.85rem",
                    color: "#1A1A1A",
                    lineHeight: 1.4,
                  }}
                >
                  <div
                    style={{
                      width: "20px",
                      height: "20px",
                      borderRadius: "50%",
                      background: "rgba(184, 150, 46, 0.15)",
                      color: "#B8962E",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      marginTop: "1px",
                    }}
                  >
                    <Check size={12} strokeWidth={3} />
                  </div>
                  <span>{benefit}</span>
                </div>
              ))}
            </div>

            {/* Pricing Summary Card */}
            <div
              style={{
                padding: "1rem 1.25rem",
                borderRadius: "12px",
                background: "#FFFFFF",
                border: "1px solid #E5E0D5",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "1.5rem",
              }}
            >
              <div>
                <div style={{ fontSize: "0.7rem", color: "#6B6B6B", textTransform: "uppercase", letterSpacing: "0.06em", fontWeight: 600 }}>
                  Subscription Price
                </div>
                <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#B8962E", marginTop: "2px" }}>
                  {feature.monthlyPriceINR === 0 ? "FREE" : `₹${feature.monthlyPriceINR.toLocaleString("en-IN")}`}
                  <span style={{ fontSize: "0.75rem", fontWeight: 500, color: "#6B6B6B" }}> / month</span>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  fontSize: "0.75rem",
                  color: "#22C55E",
                  fontWeight: 600,
                  background: "rgba(34, 197, 94, 0.08)",
                  padding: "0.4rem 0.75rem",
                  borderRadius: "20px",
                }}
              >
                <Zap size={14} /> Instant Activation
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: "flex", gap: "0.85rem" }}>
              <button
                onClick={handleClose}
                style={{
                  flex: 1,
                  padding: "0.85rem 1rem",
                  borderRadius: "10px",
                  border: "1px solid #E5E0D5",
                  background: "#FFFFFF",
                  color: "#6B6B6B",
                  fontSize: "0.85rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "#F9F6EE";
                  e.currentTarget.style.color = "#1A1A1A";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "#FFFFFF";
                  e.currentTarget.style.color = "#6B6B6B";
                }}
              >
                Cancel
              </button>

              <button
                onClick={handleSubscribe}
                style={{
                  flex: 2,
                  padding: "0.85rem 1.25rem",
                  borderRadius: "10px",
                  border: "none",
                  background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                  color: "#FFFFFF",
                  fontSize: "0.85rem",
                  fontWeight: 700,
                  letterSpacing: "0.02em",
                  cursor: "pointer",
                  boxShadow: "0 4px 12px rgba(184, 150, 46, 0.3)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-1px)";
                  e.currentTarget.style.boxShadow = "0 6px 16px rgba(184, 150, 46, 0.4)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "0 4px 12px rgba(184, 150, 46, 0.3)";
                }}
              >
                <ShieldCheck size={18} />
                Upgrade & Enable Feature Now
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
