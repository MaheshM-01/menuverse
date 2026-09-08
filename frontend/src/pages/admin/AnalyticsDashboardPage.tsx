/**
 * AI Analytics Dashboard — L'Architecture Light Theme
 * Predictive intelligence, revenue trends, guest archetypes
 */

import { useState } from "react";
import { motion } from "framer-motion";
import { Brain, Calendar, MoreHorizontal, Sparkles, Target, MapPin } from "lucide-react";

const T = {
  bg: "#FDFBF7", cardBg: "#FFFFFF", gold: "#B8962E", goldLight: "#C5A23D",
  goldBg: "rgba(184,150,46,0.10)", textPrimary: "#1A1A1A", textSecondary: "#6B6B6B",
  textMuted: "#9E9E9E", border: "#E5E0D5", success: "#22C55E",
  warning: "#F59E0B",
};

const archetypes = [
  { name: "Leisure / Luxury", pct: 45, color: T.gold },
  { name: "Business Executive", pct: 30, color: T.textPrimary },
  { name: "Event Attendees", pct: 15, color: T.textMuted },
  { name: "Walk-ins", pct: 10, color: T.border },
];

const trendWeeks = [
  { label: "Wk 1", actual: 65, predicted: 62, occ: 72 },
  { label: "Wk 2", actual: 78, predicted: 75, occ: 78 },
  { label: "Wk 3", actual: 88, predicted: 85, occ: 82 },
  { label: "Wk 4", actual: 95, predicted: 92, occ: 88 },
  { label: "Pred 1", actual: null, predicted: 105, occ: 92 },
  { label: "Pred 2", actual: null, predicted: 112, occ: 95 },
];

const popularItems = [
  { name: "Signature Truffle Pasta", dept: "Restaurant", orders: 342, trend: "Trending ↑", trendColor: T.success },
  { name: "Deep Tissue Massage", dept: "Spa Services", orders: 128, trend: "Stable", trendColor: T.textMuted },
];

export default function AnalyticsDashboardPage() {
  const [period, setPeriod] = useState<"7D" | "30D" | "YTD">("30D");

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: "1rem" }}>
        <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "2rem", fontWeight: 700, color: T.textPrimary }}>
          Predictive Intelligence
        </h1>
        <p style={{ fontSize: "0.85rem", color: T.textSecondary, marginTop: "0.25rem" }}>
          AI-driven forecasting and behavioral analysis for September 2024.
        </p>
      </div>

      {/* Period Selector */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.5rem" }}>
        <div style={{ display: "flex", gap: "0.25rem" }}>
          {(["7D", "30D", "YTD"] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              style={{
                padding: "0.35rem 0.65rem", borderRadius: "6px",
                border: `1px solid ${period === p ? T.gold : T.border}`,
                background: period === p ? T.goldBg : "transparent",
                color: period === p ? T.gold : T.textMuted,
                fontSize: "0.7rem", fontWeight: 600, cursor: "pointer",
              }}
            >
              {p}
            </button>
          ))}
        </div>
        <button style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer" }}>
          <Calendar size={16} />
        </button>
      </div>

      {/* AI Executive Summary */}
      <motion.div
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: T.goldBg, borderRadius: "12px", border: `1px solid rgba(184,150,46,0.2)`,
          padding: "1.5rem", marginBottom: "1.5rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
          <Sparkles size={16} color={T.gold} />
          <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.1rem", fontWeight: 700, color: T.textPrimary }}>
            AI Executive Summary
          </h3>
        </div>
        <p style={{ fontSize: "0.65rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "1rem" }}>
          Generated Today, 08:00 AM
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
          <div style={{ borderRight: `1px solid rgba(184,150,46,0.2)`, paddingRight: "1rem" }}>
            <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em" }}>Revenue Forecast</p>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.4rem", marginTop: "0.3rem" }}>
              <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.8rem", fontWeight: 700, color: T.textPrimary }}>$124.5k</span>
              <span style={{ fontSize: "0.75rem", color: T.success, fontWeight: 600 }}>↑ 14%</span>
            </div>
            <p style={{ fontSize: "0.7rem", color: T.textSecondary, marginTop: "0.25rem" }}>Expected 30-day yield based on current booking velocity.</p>
          </div>

          <div style={{ borderRight: `1px solid rgba(184,150,46,0.2)`, paddingRight: "1rem" }}>
            <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em" }}>Peak Occupancy Prediction</p>
            <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.5rem", fontWeight: 700, color: T.textPrimary }}>Oct 12 – 15</span>
            <p style={{ fontSize: "0.7rem", color: T.textSecondary, marginTop: "0.25rem" }}>High probability of 98% capacity due to regional events.</p>
          </div>

          <div>
            <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em" }}>Anomaly Detected</p>
            <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.5rem", fontWeight: 700, color: T.warning }}>Spa Usage</span>
            <p style={{ fontSize: "0.7rem", color: T.textSecondary, marginTop: "0.25rem" }}>Unusual 23% spike in morning bookings. Suggesting staff reallocation.</p>
          </div>
        </div>
      </motion.div>

      {/* Revenue Trend + Guest Archetypes */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: "1rem", marginBottom: "1.5rem" }}>
        {/* Revenue vs Occupancy Trend */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          style={{
            background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
            padding: "1.5rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <div>
              <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.1rem", fontWeight: 700, color: T.textPrimary }}>
                Revenue vs Occupancy Trend
              </h3>
              <p style={{ fontSize: "0.7rem", color: T.textMuted }}>Historical data with AI predictive curve</p>
            </div>
            <button style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer" }}>
              <MoreHorizontal size={18} />
            </button>
          </div>

          {/* Legend */}
          <div style={{ display: "flex", gap: "1.25rem", marginBottom: "1rem" }}>
            {[
              { label: "Actual Revenue", color: T.gold },
              { label: "Predicted Revenue", color: T.goldLight, dash: true },
              { label: "Occupancy %", color: T.success },
            ].map((l) => (
              <div key={l.label} style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <div style={{
                  width: "14px", height: "2px",
                  background: l.color,
                  borderStyle: l.dash ? "dashed" : "solid",
                  borderWidth: l.dash ? "1px 0 0 0" : "0",
                  borderColor: l.color,
                }} />
                <span style={{ fontSize: "0.65rem", color: T.textMuted }}>{l.label}</span>
              </div>
            ))}
          </div>

          {/* Chart Bars */}
          <div style={{ display: "flex", alignItems: "end", gap: "0.75rem", height: "200px" }}>
            {trendWeeks.map((w, i) => (
              <div key={w.label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "0.3rem" }}>
                <span style={{ fontSize: "0.55rem", color: T.textMuted }}>${w.predicted}k</span>
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: `${(w.predicted / 120) * 160}px` }}
                  transition={{ delay: i * 0.08, duration: 0.5 }}
                  style={{
                    width: "100%",
                    borderRadius: "4px 4px 2px 2px",
                    background: w.actual ? T.goldBg : "transparent",
                    border: w.actual ? `1px solid rgba(184,150,46,0.25)` : `2px dashed rgba(184,150,46,0.3)`,
                  }}
                />
                <span style={{ fontSize: "0.6rem", color: T.textMuted, fontWeight: 600 }}>{w.label}</span>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Guest Archetypes */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          style={{
            background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
            padding: "1.5rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
          }}
        >
          <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1rem", fontWeight: 700, color: T.textPrimary, marginBottom: "0.25rem" }}>
            Guest Archetypes
          </h3>
          <p style={{ fontSize: "0.7rem", color: T.textMuted, marginBottom: "1.25rem" }}>AI segmentation analysis</p>

          {/* Donut Representation */}
          <div style={{ textAlign: "center", marginBottom: "1.25rem" }}>
            <div style={{
              width: "120px", height: "120px", borderRadius: "50%",
              border: `8px solid ${T.border}`, borderTopColor: T.gold,
              borderRightColor: T.textPrimary,
              margin: "0 auto",
              display: "flex", alignItems: "center", justifyContent: "center",
              flexDirection: "column",
            }}>
              <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.5rem", fontWeight: 700, color: T.textPrimary }}>4</span>
              <span style={{ fontSize: "0.55rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em" }}>Segments</span>
            </div>
          </div>

          {archetypes.map((a) => (
            <div key={a.name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.35rem 0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: a.color }} />
                <span style={{ fontSize: "0.75rem", color: T.textSecondary }}>{a.name}</span>
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: T.textPrimary }}>{a.pct}%</span>
            </div>
          ))}
        </motion.div>
      </div>

      {/* Facility Heatmap + Menu Popularity */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
        {/* Heatmap */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          style={{
            background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
            padding: "1.5rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
            <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1rem", fontWeight: 700, color: T.textPrimary }}>
              Facility Heatmap
            </h3>
            <span style={{
              padding: "0.15rem 0.45rem", borderRadius: "4px",
              background: "rgba(34,197,94,0.1)", color: T.success,
              fontSize: "0.6rem", fontWeight: 700,
            }}>
              Live
            </span>
          </div>

          <div style={{
            height: "160px", borderRadius: "8px",
            background: `linear-gradient(135deg, rgba(184,150,46,0.05), rgba(184,150,46,0.15))`,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: `1px solid ${T.border}`, position: "relative",
          }}>
            <MapPin size={32} color={T.gold} strokeWidth={1} />
            {/* Heat dots */}
            <div style={{ position: "absolute", top: "30%", left: "30%", width: "20px", height: "20px", borderRadius: "50%", background: "rgba(184,150,46,0.3)" }} />
            <div style={{ position: "absolute", top: "60%", right: "25%", width: "14px", height: "14px", borderRadius: "50%", background: "rgba(34,197,94,0.3)" }} />
          </div>

          <div style={{ display: "flex", gap: "1.25rem", marginTop: "0.75rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: T.gold }} />
              <span style={{ fontSize: "0.65rem", color: T.textMuted }}>High Activity: Dining</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
              <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: T.success }} />
              <span style={{ fontSize: "0.65rem", color: T.textMuted }}>Moderate: Lounge</span>
            </div>
          </div>
        </motion.div>

        {/* Menu & Service Popularity */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          style={{
            background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
            padding: "1.5rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
          }}
        >
          <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1rem", fontWeight: 700, color: T.textPrimary, marginBottom: "0.25rem" }}>
            Menu & Service Popularity
          </h3>
          <p style={{ fontSize: "0.7rem", color: T.textMuted, marginBottom: "1rem" }}>AI-driven cross-sell recommendations</p>

          {popularItems.map((item) => (
            <div key={item.name} style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "0.75rem 0", borderBottom: `1px solid ${T.border}`,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div style={{
                  width: "36px", height: "36px", borderRadius: "8px",
                  background: T.goldBg, display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <Target size={16} color={T.gold} />
                </div>
                <div>
                  <p style={{ fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary }}>{item.name}</p>
                  <p style={{ fontSize: "0.65rem", color: T.textMuted }}>{item.dept}</p>
                </div>
              </div>
              <div style={{ textAlign: "right" }}>
                <p style={{ fontSize: "0.8rem", fontWeight: 700, color: T.textPrimary }}>{item.orders}</p>
                <p style={{ fontSize: "0.6rem", color: item.trendColor, fontWeight: 600 }}>{item.trend}</p>
              </div>
            </div>
          ))}

          {/* AI Suggestion */}
          <div style={{
            marginTop: "1rem", padding: "0.75rem", borderRadius: "8px",
            background: T.goldBg, border: `1px solid rgba(184,150,46,0.15)`,
          }}>
            <div style={{ display: "flex", alignItems: "start", gap: "0.5rem" }}>
              <Brain size={14} color={T.gold} style={{ marginTop: "2px" }} />
              <p style={{ fontSize: "0.7rem", color: T.textSecondary, lineHeight: 1.6 }}>
                <strong style={{ color: T.gold }}>AI Suggestion:</strong> Pair the Truffle Pasta with the premium Barolo wine selection.
                Historic data shows a 65% conversion rate when suggested by serving staff.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
