/**
 * VIP Offers & Campaigns Page — L'Architecture Light Theme
 * Supports "gold" (admin) and "emerald" (staff) themes
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, TrendingUp, ArrowRight, X, Sparkles } from "lucide-react";

interface OffersProps {
  theme?: "gold" | "emerald";
}

interface Campaign {
  id: string;
  name: string;
  tier: "Platinum" | "Gold" | "Silver";
  status: "Active" | "Scheduled" | "Ended";
  conversion: string;
  bookings: number;
}

const mockCampaigns: Campaign[] = [
  { id: "c1", name: "Summer Solstice Retreat", tier: "Platinum", status: "Active", conversion: "24.5%", bookings: 142 },
  { id: "c2", name: "Wellness Weekend Upgrade", tier: "Gold", status: "Active", conversion: "12.1%", bookings: 58 },
  { id: "c3", name: "Early Bird Dining Special", tier: "Silver", status: "Scheduled", conversion: "—", bookings: 0 },
];

const tierPerf = [
  { name: "Platinum", pct: 45, color: "#B8962E" },
  { name: "Gold", pct: 32, color: "#F59E0B" },
  { name: "Silver", pct: 23, color: "#6B6B6B" },
];

export default function OffersManagementPage({ theme = "gold" }: OffersProps) {
  const accent = theme === "emerald" ? "#059669" : "#B8962E";
  const accentBg = theme === "emerald" ? "rgba(5,150,105,0.10)" : "rgba(184,150,46,0.10)";

  const T = {
    bg: "#FDFBF7", cardBg: "#FFFFFF", gold: accent,
    goldBg: accentBg, textPrimary: "#1A1A1A", textSecondary: "#6B6B6B",
    textMuted: "#9E9E9E", border: "#E5E0D5", success: "#22C55E",
    warning: "#F59E0B",
  };

  const tierColors: Record<string, { bg: string; color: string; border: string }> = {
    Platinum: { bg: T.goldBg, color: T.gold, border: T.gold },
    Gold: { bg: "rgba(245,158,11,0.08)", color: T.warning, border: T.warning },
    Silver: { bg: "rgba(107,107,107,0.08)", color: T.textSecondary, border: T.textSecondary },
  };

  const [showCreateModal, setShowCreateModal] = useState(false);

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "start", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "2rem", fontWeight: 700, color: T.textPrimary }}>
            VIP Offers & Campaigns
          </h1>
          <p style={{ fontSize: "0.85rem", color: T.textSecondary, marginTop: "0.25rem" }}>
            Curate exclusive experiences and targeted promotions for our most valued guests.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          style={{
            display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.5rem 1rem", borderRadius: "8px",
            border: `1px solid ${T.gold}`, background: T.cardBg, color: T.gold,
            fontSize: "0.7rem", fontWeight: 700, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.06em",
          }}
        >
          <Plus size={14} /> Create Offer
        </button>
      </div>

      {/* Main Grid: Campaigns + Tier Performance */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 300px", gap: "1rem", marginBottom: "1.5rem" }}>
        {/* Active Campaigns */}
        <div>
          <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.75rem" }}>
            Active Campaigns
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {mockCampaigns.map((campaign, i) => {
              const tc = tierColors[campaign.tier];
              return (
                <motion.div
                  key={campaign.id}
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.08 }}
                  style={{
                    background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
                    padding: "1.25rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", marginBottom: "0.75rem" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.4rem" }}>
                        <span style={{
                          padding: "0.15rem 0.45rem", borderRadius: "4px",
                          background: tc.bg, color: tc.color,
                          fontSize: "0.6rem", fontWeight: 700, textTransform: "uppercase",
                        }}>
                          {campaign.tier} Tier
                        </span>
                        {campaign.status === "Active" && (
                          <span style={{
                            display: "flex", alignItems: "center", gap: "0.25rem",
                            fontSize: "0.6rem", color: T.success, fontWeight: 600,
                          }}>
                            <TrendingUp size={10} /> Active
                          </span>
                        )}
                        {campaign.status === "Scheduled" && (
                          <span style={{ fontSize: "0.6rem", color: T.textMuted, fontWeight: 600 }}>
                            Scheduled
                          </span>
                        )}
                      </div>
                      <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.1rem", fontWeight: 700, color: T.textPrimary }}>
                        {campaign.name}
                      </h3>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <div>
                      <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                        Conversion
                      </p>
                      <span style={{ fontSize: "1rem", fontWeight: 700, color: T.textPrimary }}>
                        {campaign.conversion}
                      </span>
                      {campaign.bookings > 0 && (
                        <span style={{ fontSize: "0.7rem", color: T.textMuted, marginLeft: "0.4rem" }}>
                          {campaign.bookings} bookings
                        </span>
                      )}
                    </div>
                    <button style={{
                      display: "flex", alignItems: "center", gap: "0.3rem",
                      background: "none", border: "none", color: T.textMuted,
                      fontSize: "0.7rem", fontWeight: 600, cursor: "pointer",
                    }}>
                      Manage <ArrowRight size={12} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Tier Performance */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          style={{
            background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
            padding: "1.5rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)", alignSelf: "start",
          }}
        >
          <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.25rem" }}>
            Tier Performance
          </p>
          <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "1rem" }}>
            Total Revenue Lift
          </p>

          <div style={{ display: "flex", alignItems: "baseline", gap: "0.4rem", marginBottom: "1.25rem" }}>
            <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.8rem", fontWeight: 700, color: T.textPrimary }}>
              +$12,500
            </span>
            <span style={{ fontSize: "0.75rem", color: T.success, fontWeight: 600 }}>+14% MoM</span>
          </div>

          <div style={{ height: "1px", background: T.border, marginBottom: "1rem" }} />

          {tierPerf.map((t) => (
            <div key={t.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.5rem 0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span style={{ width: "10px", height: "10px", borderRadius: "50%", background: t.color }} />
                <span style={{ fontSize: "0.8rem", color: T.textSecondary, fontWeight: 500 }}>{t.name}</span>
              </div>
              <span style={{ fontSize: "0.8rem", fontWeight: 700, color: T.textPrimary }}>{t.pct}%</span>
            </div>
          ))}
        </motion.div>
      </div>

      {/* Create Offer Modal */}
      <AnimatePresence>
        {showCreateModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowCreateModal(false)}
              style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.3)", zIndex: 100 }}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              style={{
                position: "fixed", top: "50%", left: "50%",
                transform: "translate(-50%, -50%)", zIndex: 110,
                background: T.cardBg, borderRadius: "16px",
                border: `1px solid ${T.border}`,
                padding: "2rem", width: "90%", maxWidth: "480px",
                boxShadow: "0 20px 60px rgba(0,0,0,0.12)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
                <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.3rem", fontWeight: 700, color: T.textPrimary }}>
                  Create New Offer
                </h2>
                <button onClick={() => setShowCreateModal(false)} style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer" }}>
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {["Campaign Name", "Description", "Target Tier", "Duration (Days)"].map((label) => (
                  <div key={label}>
                    <label style={{ display: "block", fontSize: "0.7rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.3rem" }}>
                      {label}
                    </label>
                    <input
                      placeholder={label}
                      style={{
                        width: "100%", padding: "0.6rem 0.75rem", borderRadius: "8px",
                        border: `1px solid ${T.border}`, background: T.bg, color: T.textPrimary,
                        fontSize: "0.85rem", outline: "none", boxSizing: "border-box",
                      }}
                    />
                  </div>
                ))}
                <button style={{
                  width: "100%", padding: "0.7rem", borderRadius: "8px",
                  border: "none", background: T.gold, color: "#FFFFFF",
                  fontSize: "0.8rem", fontWeight: 700, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center", gap: "0.4rem",
                  textTransform: "uppercase", letterSpacing: "0.06em",
                }}>
                  <Sparkles size={16} /> Launch Campaign
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
