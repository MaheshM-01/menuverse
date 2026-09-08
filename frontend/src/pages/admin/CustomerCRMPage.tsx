/**
 * Customer CRM Page — L'Architecture Light Theme
 * Guest profiles, visit history, VIP status indicators
 */

import { useState } from "react";
import { motion } from "framer-motion";
import { Search, Download, Mail, ArrowUpDown } from "lucide-react";

const T = {
  bg: "#FDFBF7", cardBg: "#FFFFFF", gold: "#B8962E", goldLight: "#C5A23D",
  goldBg: "rgba(184,150,46,0.10)", textPrimary: "#1A1A1A", textSecondary: "#6B6B6B",
  textMuted: "#9E9E9E", border: "#E5E0D5", success: "#22C55E",
  warning: "#F59E0B",
};

interface Guest {
  id: string;
  name: string;
  email: string;
  phone: string;
  visits: number;
  totalSpend: string;
  tier: "Platinum" | "Gold" | "Silver" | "Standard";
  lastVisit: string;
  preferences: string[];
}

const tierColors: Record<string, { bg: string; color: string }> = {
  Platinum: { bg: "rgba(184,150,46,0.12)", color: T.gold },
  Gold: { bg: "rgba(245,158,11,0.1)", color: T.warning },
  Silver: { bg: "rgba(107,107,107,0.1)", color: T.textSecondary },
  Standard: { bg: "rgba(0,0,0,0.04)", color: T.textMuted },
};

const mockGuests: Guest[] = [
  { id: "g1", name: "Elena Rostova", email: "elena@example.com", phone: "+1 555-0101", visits: 42, totalSpend: "$18,450", tier: "Platinum", lastVisit: "Today", preferences: ["Suite 402", "Spa Regular"] },
  { id: "g2", name: "Marcus Thorne", email: "marcus@thornecorp.com", phone: "+1 555-0202", visits: 28, totalSpend: "$12,200", tier: "Gold", lastVisit: "Yesterday", preferences: ["Corner Table", "Wagyu"] },
  { id: "g3", name: "Sophia Chen", email: "sophia.chen@gmail.com", phone: "+1 555-0303", visits: 15, totalSpend: "$6,800", tier: "Silver", lastVisit: "Sep 01", preferences: ["Vegan Menu"] },
  { id: "g4", name: "James Harrington", email: "j.harrington@biz.com", phone: "+1 555-0404", visits: 8, totalSpend: "$3,200", tier: "Standard", lastVisit: "Aug 28", preferences: ["Wine Pairing"] },
  { id: "g5", name: "Isabella Moretti", email: "bella@moretti.it", phone: "+39 02-8800", visits: 36, totalSpend: "$15,600", tier: "Platinum", lastVisit: "Today", preferences: ["Terrace Seating", "Champagne"] },
];

const kpis = [
  { label: "Total Guests", value: "2,847", change: "+12%" },
  { label: "VIP Members", value: "342", change: "+8%" },
  { label: "Avg. Spend/Visit", value: "$285", change: "+5%" },
  { label: "Return Rate", value: "68%", change: "+3%" },
];

export default function CustomerCRMPage() {
  const [searchVal, setSearchVal] = useState("");
  const [filterTier, setFilterTier] = useState<string | null>(null);

  const filtered = mockGuests.filter((g) => {
    const matchSearch = g.name.toLowerCase().includes(searchVal.toLowerCase());
    const matchTier = !filterTier || g.tier === filterTier;
    return matchSearch && matchTier;
  });

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "start", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "2rem", fontWeight: 700, color: T.textPrimary }}>
            Customer CRM
          </h1>
          <p style={{ fontSize: "0.85rem", color: T.textSecondary, marginTop: "0.25rem" }}>
            Guest profiles, preferences, and loyalty management.
          </p>
        </div>
        <button style={{
          display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.5rem 1rem", borderRadius: "8px",
          border: "none", background: T.gold, color: "#FFFFFF",
          fontSize: "0.7rem", fontWeight: 700, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.06em",
        }}>
          <Download size={14} /> Export CRM
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.75rem", marginBottom: "1.5rem" }}>
        {kpis.map((k, i) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            style={{
              background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
              padding: "1rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
            }}
          >
            <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.4rem" }}>
              {k.label}
            </p>
            <div style={{ display: "flex", alignItems: "baseline", gap: "0.4rem" }}>
              <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.5rem", fontWeight: 700, color: T.textPrimary }}>{k.value}</span>
              <span style={{ fontSize: "0.7rem", color: T.success, fontWeight: 600 }}>↗ {k.change}</span>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1rem", flexWrap: "wrap" }}>
        <div style={{ position: "relative" }}>
          <Search size={14} color={T.textMuted} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
          <input
            value={searchVal}
            onChange={(e) => setSearchVal(e.target.value)}
            placeholder="Search guests..."
            style={{
              width: "220px", padding: "0.45rem 0.75rem 0.45rem 2rem", borderRadius: "8px",
              border: `1px solid ${T.border}`, background: T.cardBg, color: T.textPrimary,
              fontSize: "0.8rem", outline: "none",
            }}
          />
        </div>
        <div style={{ display: "flex", gap: "0.25rem" }}>
          {["All", "Platinum", "Gold", "Silver"].map((tier) => (
            <button
              key={tier}
              onClick={() => setFilterTier(tier === "All" ? null : tier)}
              style={{
                padding: "0.35rem 0.65rem", borderRadius: "6px",
                border: `1px solid ${(!filterTier && tier === "All") || filterTier === tier ? T.gold : T.border}`,
                background: (!filterTier && tier === "All") || filterTier === tier ? T.goldBg : "transparent",
                color: (!filterTier && tier === "All") || filterTier === tier ? T.gold : T.textMuted,
                fontSize: "0.7rem", fontWeight: 600, cursor: "pointer",
              }}
            >
              {tier}
            </button>
          ))}
        </div>
      </div>

      {/* Guest Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
          overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
        }}
      >
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {["Guest", "Contact", "Visits", "Total Spend", "Tier", "Last Visit", "Preferences"].map((h) => (
                  <th key={h} style={{
                    textAlign: "left", padding: "0.75rem 1rem", fontSize: "0.65rem", fontWeight: 700,
                    color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em",
                    borderBottom: `1px solid ${T.border}`, background: T.bg,
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.25rem", cursor: "pointer" }}>
                      {h} <ArrowUpDown size={10} />
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((guest) => {
                const tc = tierColors[guest.tier];
                return (
                  <tr key={guest.id} style={{ borderBottom: `1px solid ${T.border}`, cursor: "pointer" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = "rgba(0,0,0,0.015)"; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = "transparent"; }}
                  >
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                        <div style={{
                          width: "32px", height: "32px", borderRadius: "50%",
                          background: `linear-gradient(135deg, ${T.gold}, ${T.goldLight})`,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          color: "#FFF", fontSize: "0.7rem", fontWeight: 700,
                        }}>
                          {guest.name.charAt(0)}
                        </div>
                        <span style={{ fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary }}>{guest.name}</span>
                      </div>
                    </td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem" }}>
                        <span style={{ fontSize: "0.7rem", color: T.textSecondary, display: "flex", alignItems: "center", gap: "0.25rem" }}>
                          <Mail size={10} /> {guest.email}
                        </span>
                      </div>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary }}>{guest.visits}</td>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary }}>{guest.totalSpend}</td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <span style={{
                        padding: "0.2rem 0.5rem", borderRadius: "4px",
                        background: tc.bg, color: tc.color,
                        fontSize: "0.65rem", fontWeight: 700, textTransform: "uppercase",
                      }}>
                        {guest.tier}
                      </span>
                    </td>
                    <td style={{ padding: "0.75rem 1rem", fontSize: "0.8rem", color: T.textSecondary }}>{guest.lastVisit}</td>
                    <td style={{ padding: "0.75rem 1rem" }}>
                      <div style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap" }}>
                        {guest.preferences.map((p) => (
                          <span key={p} style={{
                            padding: "0.15rem 0.4rem", borderRadius: "4px",
                            background: T.bg, color: T.textSecondary,
                            fontSize: "0.6rem", fontWeight: 500, border: `1px solid ${T.border}`,
                          }}>
                            {p}
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
}
