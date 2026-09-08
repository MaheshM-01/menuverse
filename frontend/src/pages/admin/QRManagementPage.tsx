/**
 * QR Code Management Page — L'Architecture Light Theme
 * Supports "gold" (admin) and "emerald" (staff) themes
 */

import { useState } from "react";
import { motion } from "framer-motion";
import { QrCode, Download, Edit, Search, Upload } from "lucide-react";

interface QRProps {
  theme?: "gold" | "emerald";
}

interface QRLocation {
  location: string;
  menu: string;
  scans: number;
}

const mockLocations: QRLocation[] = [
  { location: "Table 01", menu: "Main Dining (Dinner)", scans: 24 },
  { location: "Table 02", menu: "Main Dining (Dinner)", scans: 18 },
  { location: "Cabana A", menu: "Poolside Drinks", scans: 42 },
  { location: "Lobby Bar 1", menu: "Lounge Menu", scans: 5 },
  { location: "Table 03", menu: "Main Dining (Lunch)", scans: 31 },
  { location: "Terrace 1", menu: "Brunch Special", scans: 27 },
];

export default function QRManagementPage({ theme = "gold" }: QRProps) {
  const accent = theme === "emerald" ? "#059669" : "#B8962E";
  const accentBg = theme === "emerald" ? "rgba(5,150,105,0.10)" : "rgba(184,150,46,0.10)";

  const T = {
    bg: "#FDFBF7", cardBg: "#FFFFFF", gold: accent, goldLight: accent,
    goldBg: accentBg, textPrimary: "#1A1A1A", textSecondary: "#6B6B6B",
    textMuted: "#9E9E9E", border: "#E5E0D5", success: "#22C55E",
  };

  const [destination, setDestination] = useState("Digital Menu (Main Dining)");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [frameStyle, setFrameStyle] = useState<"minimal" | "serif">("minimal");
  const [searchVal, setSearchVal] = useState("");

  const filteredLocs = mockLocations.filter((l) =>
    l.location.toLowerCase().includes(searchVal.toLowerCase())
  );

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "start", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "2rem", fontWeight: 700, color: T.textPrimary }}>
            QR Code Management
          </h1>
          <p style={{ fontSize: "0.85rem", color: T.textSecondary, marginTop: "0.25rem" }}>
            Generate, customize, and deploy table-specific codes for seamless guest ordering and engagement.
          </p>
        </div>
        <button style={{
          display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.5rem 1rem", borderRadius: "8px",
          border: `1px solid ${T.gold}`, background: T.cardBg, color: T.gold,
          fontSize: "0.7rem", fontWeight: 700, cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.06em",
        }}>
          Generate New Batch
        </button>
      </div>

      {/* Config + Preview Row */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1.5rem" }}>
        {/* Global Configuration */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: T.goldBg, borderRadius: "12px", border: `1px solid rgba(184,150,46,0.2)`,
            padding: "1.5rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.25rem" }}>
            <QrCode size={18} color={T.gold} />
            <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.1rem", fontWeight: 700, color: T.textPrimary }}>
              Global Configuration
            </h3>
          </div>

          <div style={{ marginBottom: "1rem" }}>
            <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.4rem" }}>
              Default Destination
            </p>
            <select
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              style={{
                width: "100%", padding: "0.55rem 0.75rem", borderRadius: "8px",
                border: `1px solid ${T.border}`, background: T.cardBg, color: T.textPrimary,
                fontSize: "0.8rem", outline: "none", cursor: "pointer",
              }}
            >
              <option>Digital Menu (Main Dining)</option>
              <option>Poolside Drinks</option>
              <option>Lounge Menu</option>
            </select>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div>
              <p style={{ fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary }}>Auto-Refresh Daily specials</p>
              <p style={{ fontSize: "0.65rem", color: T.textMuted }}>Updates linked menu automatically</p>
            </div>
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              style={{
                width: "44px", height: "24px", borderRadius: "12px",
                border: "none", cursor: "pointer", position: "relative",
                background: autoRefresh ? T.gold : T.border, transition: "background 0.2s",
              }}
            >
              <div style={{
                width: "18px", height: "18px", borderRadius: "50%",
                background: "#FFFFFF", position: "absolute", top: "3px",
                left: autoRefresh ? "22px" : "4px", transition: "left 0.2s",
                boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
              }} />
            </button>
          </div>

          {/* Standee Branding */}
          <div style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: `1px solid rgba(184,150,46,0.2)` }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.75rem" }}>
              <span style={{ fontSize: "0.9rem" }}>✨</span>
              <h4 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "0.95rem", fontWeight: 700, color: T.textPrimary }}>
                Standee Branding
              </h4>
            </div>

            <div style={{
              border: `2px dashed ${T.border}`, borderRadius: "10px",
              padding: "1.25rem", textAlign: "center", cursor: "pointer",
              marginBottom: "0.75rem",
            }}>
              <Upload size={20} color={T.textMuted} style={{ margin: "0 auto 0.4rem" }} />
              <p style={{ fontSize: "0.75rem", fontWeight: 600, color: T.textSecondary }}>Upload center logo</p>
              <p style={{ fontSize: "0.6rem", color: T.textMuted }}>SVG or high-res PNG (Max 2MB)</p>
            </div>

            <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: "0.4rem" }}>
              Frame Style
            </p>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {[{ val: "minimal" as const, label: "Minimal" }, { val: "serif" as const, label: "Classic Serif" }].map((f) => (
                <button
                  key={f.val}
                  onClick={() => setFrameStyle(f.val)}
                  style={{
                    flex: 1, padding: "0.5rem", borderRadius: "8px",
                    border: `1px solid ${frameStyle === f.val ? T.gold : T.border}`,
                    background: frameStyle === f.val ? T.goldBg : T.cardBg,
                    color: frameStyle === f.val ? T.gold : T.textSecondary,
                    fontSize: "0.75rem", fontWeight: 600, cursor: "pointer",
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Live Preview */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          style={{
            background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
            padding: "1.5rem", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
          }}
        >
          <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "1rem" }}>
            Live Preview: Table 12
          </p>

          <div style={{
            width: "200px", padding: "1.5rem", borderRadius: "12px",
            border: `2px solid ${T.border}`, textAlign: "center",
          }}>
            <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1rem", fontWeight: 700, color: T.textPrimary, marginBottom: "1rem" }}>
              L'Architecture
            </h3>
            {/* QR Placeholder */}
            <div style={{
              width: "120px", height: "120px", margin: "0 auto 1rem",
              background: T.bg, borderRadius: "8px",
              display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gridTemplateRows: "repeat(5, 1fr)", gap: "2px",
              padding: "8px",
            }}>
              {Array.from({ length: 25 }).map((_, i) => (
                <div key={i} style={{
                  background: [0, 1, 2, 4, 5, 6, 10, 12, 14, 18, 20, 22, 23, 24].includes(i) ? T.textPrimary : "transparent",
                  borderRadius: "1px",
                }} />
              ))}
            </div>
            <p style={{ fontSize: "0.65rem", fontWeight: 700, color: T.textSecondary, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Scan to Order
            </p>
            <p style={{ fontSize: "0.6rem", color: T.textMuted }}>Table 12</p>
          </div>
        </motion.div>
      </div>

      {/* Active Locations Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        style={{
          background: T.cardBg, borderRadius: "12px", border: `1px solid ${T.border}`,
          overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,0.02)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1.25rem 1.5rem", borderBottom: `1px solid ${T.border}` }}>
          <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.1rem", fontWeight: 700, color: T.textPrimary }}>
            Active Locations
          </h3>
          <div style={{ position: "relative" }}>
            <Search size={13} color={T.textMuted} style={{ position: "absolute", left: "8px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
              placeholder="Search tables..."
              style={{
                width: "160px", padding: "0.35rem 0.5rem 0.35rem 1.75rem", borderRadius: "6px",
                border: `1px solid ${T.border}`, background: T.bg, fontSize: "0.75rem", outline: "none", color: T.textPrimary,
              }}
            />
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["Location", "Assigned Menu", "Scans (Today)", "Actions"].map((h) => (
                <th key={h} style={{
                  textAlign: "left", padding: "0.6rem 1rem", fontSize: "0.65rem", fontWeight: 700,
                  color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em",
                  borderBottom: `1px solid ${T.border}`, background: T.bg,
                }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredLocs.map((loc) => (
              <tr key={loc.location} style={{ borderBottom: `1px solid ${T.border}` }}>
                <td style={{ padding: "0.7rem 1rem", fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary }}>{loc.location}</td>
                <td style={{ padding: "0.7rem 1rem", fontSize: "0.8rem", color: T.textSecondary }}>{loc.menu}</td>
                <td style={{ padding: "0.7rem 1rem", fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary, textAlign: "center" }}>{loc.scans}</td>
                <td style={{ padding: "0.7rem 1rem" }}>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    <button style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: "4px" }}>
                      <Download size={14} />
                    </button>
                    <button style={{ background: "none", border: "none", color: T.textMuted, cursor: "pointer", padding: "4px" }}>
                      <Edit size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ textAlign: "center", padding: "0.75rem" }}>
          <button style={{
            background: "none", border: "none", color: T.gold, fontSize: "0.7rem", fontWeight: 700,
            cursor: "pointer", textTransform: "uppercase", letterSpacing: "0.06em",
          }}>
            View All 142 Locations
          </button>
        </div>
      </motion.div>
    </div>
  );
}
