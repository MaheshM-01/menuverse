/**
 * QR Code Management Page — Dynamic Live Multi-Tenant Table QR Engine
 * Features:
 * - Real PostgreSQL database tables & custom table names
 * - Instant Standee Preview Modal with scannable QR codes
 * - Direct table ordering, Welcome landing, and Cashless Pay flows
 * - 1-Click Table Tent Printouts and Bulk Batch Print
 */

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  QrCode,
  Search,
  Printer,
  RefreshCw,
  Eye,
  Sparkles,
  Copy,
  Check,
  CheckCircle2,
  ExternalLink,
  Download,
  X,
  Info,
  Layers,
  Hotel,
  UtensilsCrossed,
} from "lucide-react";
import { useAdminStore } from "../../store/admin-store";
import { adminApi } from "../../lib/api";
import type { FloorPlanTable } from "../../lib/types";

interface QRProps {
  theme?: "gold" | "emerald";
}

export default function QRManagementPage({ theme = "gold" }: QRProps) {
  const accent = theme === "emerald" ? "#059669" : "#B8962E";
  const accentBg = theme === "emerald" ? "rgba(5,150,105,0.10)" : "rgba(184,150,46,0.10)";

  const T = {
    bg: "#FDFBF7",
    cardBg: "#FFFFFF",
    gold: accent,
    goldLight: accent,
    goldBg: accentBg,
    textPrimary: "#1A1A1A",
    textSecondary: "#6B6B6B",
    textMuted: "#9E9E9E",
    border: "#E5E0D5",
    success: "#22C55E",
    danger: "#DC2626",
    info: "#3B82F6",
  };

  const { tenant_name, tenant_slug, jwt } = useAdminStore();
  const restaurantName = tenant_name || "Hot & Chill Resto";
  const restaurantSlug = tenant_slug || "hot-chill-resto";

  // Tables State
  const [tables, setTables] = useState<FloorPlanTable[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTable, setSelectedTable] = useState<FloorPlanTable | null>(null);
  const [previewModalTable, setPreviewModalTable] = useState<FloorPlanTable | null>(null);
  const [searchVal, setSearchVal] = useState("");
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [qrCategory, setQrCategory] = useState<"tables" | "rooms" | "amenities">("tables");

  const hotelRooms = useMemo(() => [
    { id: 101, label: "Room 101", table_name: "Ground Floor Deluxe King", capacity: 2, qr_mode: "ROOM", dest: "Room 101", status: "EMPTY", current_pin: "1234" },
    { id: 102, label: "Room 102", table_name: "Ground Floor Deluxe Twin", capacity: 2, qr_mode: "ROOM", dest: "Room 102", status: "EMPTY", current_pin: "1234" },
    { id: 201, label: "Room 201", table_name: "Second Floor Executive Suite", capacity: 3, qr_mode: "ROOM", dest: "Room 201", status: "EMPTY", current_pin: "1234" },
    { id: 304, label: "Room 304", table_name: "Oceanfront Sea View Room", capacity: 2, qr_mode: "ROOM", dest: "Room 304", status: "EMPTY", current_pin: "1234" },
    { id: 402, label: "Suite 402", table_name: "Royal Heritage Suite", capacity: 4, qr_mode: "ROOM", dest: "Suite 402", status: "EMPTY", current_pin: "1234" },
    { id: 501, label: "Penthouse 501", table_name: "Presidential Sky Penthouse", capacity: 6, qr_mode: "ROOM", dest: "Penthouse 501", status: "EMPTY", current_pin: "1234" },
  ], []);

  const resortAmenities = useMemo(() => [
    { id: 901, label: "Cabana A", table_name: "Poolside Luxury Cabana", capacity: 4, qr_mode: "ZONE", dest: "Cabana A", status: "EMPTY", current_pin: "1234" },
    { id: 902, label: "Cabana B", table_name: "Poolside Family Cabana", capacity: 6, qr_mode: "ZONE", dest: "Cabana B", status: "EMPTY", current_pin: "1234" },
    { id: 903, label: "Lobby Bar", table_name: "Central Atrium Lounge Bar", capacity: 4, qr_mode: "ZONE", dest: "Lobby Bar", status: "EMPTY", current_pin: "1234" },
    { id: 904, label: "Rooftop Deck", table_name: "Sunset Cocktail & Tapas Deck", capacity: 8, qr_mode: "ZONE", dest: "Rooftop Deck", status: "EMPTY", current_pin: "1234" },
  ], []);

  // Configuration
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [frameStyle, setFrameStyle] = useState<"minimal" | "serif">("minimal");
  const [customTagline, setCustomTagline] = useState("Scan with Camera to Explore Menu & Order");

  const [regeneratingId, setRegeneratingId] = useState<number | null>(null);

  // Fetch real tables from backend
  const fetchTables = async () => {
    try {
      const res = await adminApi.getFloorPlan(jwt || undefined);
      const data: FloorPlanTable[] = Array.isArray(res) ? res : (res?.tables || []);
      setTables(data);
      if (data.length > 0 && !selectedTable) {
        setSelectedTable(data[0]);
      } else if (selectedTable) {
        const stillPresent = data.find((t) => t.id === selectedTable.id);
        if (stillPresent) setSelectedTable(stillPresent);
      }
    } catch {
      // Non-blocking fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTables();
    const timer = setInterval(fetchTables, 10000);
    return () => clearInterval(timer);
  }, [jwt]);

  // Filtered tables based on search
  const filteredTables = useMemo(() => {
    if (!searchVal.trim()) return tables;
    const q = searchVal.toLowerCase();
    return tables.filter(
      (t) =>
        t.label?.toLowerCase().includes(q) ||
        t.table_name?.toLowerCase().includes(q) ||
        String(t.id).includes(q)
    );
  }, [tables, searchVal]);

  const activeList: any[] = useMemo(() => {
    if (qrCategory === "rooms") return hotelRooms;
    if (qrCategory === "amenities") return resortAmenities;
    return filteredTables;
  }, [qrCategory, hotelRooms, resortAmenities, filteredTables]);

  // Construct target URL for table: Directly binds table digital menu & in-app ordering
  const getTableUrl = (t: any | null) => {
    const origin = window.location.origin;
    if (!t) return `${origin}/r/${restaurantSlug}`;
    if (t.dest) {
      return `${origin}/r/${restaurantSlug}?dest=${encodeURIComponent(t.dest)}&mode=${t.qr_mode || "ROOM"}`;
    }
    return `${origin}/r/${restaurantSlug}/table/${t.id}`;
  };

  const currentQrUrl = getTableUrl(selectedTable || activeList[0]);
  const currentQrImage = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(currentQrUrl)}&margin=10`;

  // Regenerate QR Token
  const handleRegenerateQr = async (tableId: number) => {
    if (!confirm(`Are you sure you want to regenerate the QR code for Table ${tableId}? Previous physical printouts will be invalidated.`)) {
      return;
    }
    setRegeneratingId(tableId);
    try {
      await adminApi.regenerateTableQr(tableId, jwt || undefined);
      await fetchTables();
    } catch {
      alert("Failed to rotate QR code. Please check admin permissions.");
    } finally {
      setRegeneratingId(null);
    }
  };

  // Copy Link
  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  // Download QR PNG
  const handleDownloadQr = (table: FloorPlanTable) => {
    const url = getTableUrl(table);
    const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&data=${encodeURIComponent(url)}&margin=10`;
    window.open(qrImg, "_blank");
  };

  // Print Single Standee
  const handlePrintSingle = (table: FloorPlanTable) => {
    const url = getTableUrl(table);
    const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(url)}&margin=10`;
    const printWindow = window.open("", "_blank", "width=650,height=800");
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Table Standee - ${table.label}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Plus+Jakarta+Sans:wght@500;700;800&display=swap');
            body {
              margin: 0;
              padding: 40px;
              background: #FDFBF7;
              font-family: 'Plus Jakarta Sans', sans-serif;
              display: flex;
              justify-content: center;
              align-items: center;
              min-height: 90vh;
            }
            .standee {
              width: 360px;
              background: #FFFFFF;
              border: ${frameStyle === "serif" ? "3px double #B8962E" : "1px solid #E5E0D5"};
              border-radius: 20px;
              padding: 36px 28px;
              text-align: center;
              box-shadow: 0 10px 30px rgba(0,0,0,0.06);
            }
            .restaurant {
              font-family: 'Playfair Display', Georgia, serif;
              font-size: 24px;
              font-weight: 700;
              color: #1A1A1A;
              margin: 0 0 6px;
            }
            .tagline {
              font-size: 11px;
              text-transform: uppercase;
              letter-spacing: 0.12em;
              color: #B8962E;
              font-weight: 700;
              margin: 0 0 24px;
            }
            .qr-wrapper {
              width: 220px;
              height: 220px;
              margin: 0 auto 20px;
              padding: 12px;
              background: #FDFBF7;
              border-radius: 16px;
              border: 1px solid #E5E0D5;
            }
            .qr-wrapper img {
              width: 100%;
              height: 100%;
              display: block;
            }
            .table-number {
              font-family: 'Playfair Display', Georgia, serif;
              font-size: 28px;
              font-weight: 700;
              color: #1A1A1A;
              margin: 0;
            }
            .table-name {
              font-size: 13px;
              font-weight: 700;
              color: #B8962E;
              margin: 4px 0 0;
            }
            .instruction {
              font-size: 11px;
              color: #6B6B6B;
              font-weight: 600;
              margin-top: 14px;
            }
            @media print {
              body { background: #FFFFFF; padding: 0; }
              .standee { box-shadow: none; border-color: #B8962E; margin: 0 auto; page-break-inside: avoid; }
            }
          </style>
        </head>
        <body>
          <div class="standee">
            <div class="restaurant">${restaurantName}</div>
            <div class="tagline">Smart Dining & Bar</div>
            <div class="qr-wrapper">
              <img src="${qrImg}" alt="${table.label} QR" />
            </div>
            <div class="table-number">${table.label}</div>
            ${table.table_name ? `<div class="table-name">${table.table_name}</div>` : ""}
            <div class="instruction">${customTagline}</div>
          </div>
          <script>
            window.onload = () => { window.print(); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Batch Print All Tables
  const handlePrintBatch = () => {
    const printWindow = window.open("", "_blank", "width=900,height=900");
    if (!printWindow) return;

    const cardsHtml = tables.map((t) => {
      const url = getTableUrl(t);
      const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(url)}&margin=10`;
      return `
        <div class="standee-card">
          <div class="restaurant">${restaurantName}</div>
          <div class="qr-box"><img src="${qrImg}" alt="${t.label}" /></div>
          <div class="table-label">${t.label}</div>
          ${t.table_name ? `<div class="table-name">${t.table_name}</div>` : ""}
          <div class="instructions">Scan to Order • ${t.capacity || 4} Guests</div>
        </div>
      `;
    }).join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Batch QR Standees - ${restaurantName}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700&family=Plus+Jakarta+Sans:wght@500;700;800&display=swap');
            body { margin: 0; padding: 20px; font-family: 'Plus Jakarta Sans', sans-serif; background: #FFF; }
            .grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 20px;
            }
            .standee-card {
              border: 1.5px dashed #B8962E;
              border-radius: 12px;
              padding: 24px 16px;
              text-align: center;
              page-break-inside: avoid;
            }
            .restaurant { font-family: 'Playfair Display', Georgia, serif; font-size: 16px; font-weight: 700; color: #1A1A1A; }
            .qr-box { width: 140px; height: 140px; margin: 12px auto; }
            .qr-box img { width: 100%; height: 100%; }
            .table-label { font-family: 'Playfair Display', Georgia, serif; font-size: 20px; font-weight: 700; color: #1A1A1A; }
            .table-name { font-size: 11px; font-weight: 700; color: #B8962E; margin-top: 2px; }
            .instructions { font-size: 9px; color: #666; margin-top: 8px; text-transform: uppercase; letter-spacing: 0.05em; }
            @media print {
              body { padding: 0; }
              .grid { gap: 15px; }
            }
          </style>
        </head>
        <body>
          <div class="grid">${cardsHtml}</div>
          <script>
            window.onload = () => { window.print(); };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "start", justifyContent: "space-between", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "2rem", fontWeight: 700, color: T.textPrimary, margin: 0 }}>
            QR Code Management
          </h1>
          <p style={{ fontSize: "0.85rem", color: T.textSecondary, marginTop: "0.35rem" }}>
            Real-time table QR codes for <strong>{restaurantName}</strong>. Live guest scan triggers instant digital ordering.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button
            onClick={() => handlePrintBatch()}
            disabled={activeList.length === 0}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
              padding: "0.55rem 1.1rem",
              borderRadius: "8px",
              border: `1px solid ${T.gold}`,
              background: T.cardBg,
              color: T.gold,
              fontSize: "0.75rem",
              fontWeight: 700,
              cursor: "pointer",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
            }}
          >
            <Printer size={15} /> Batch Print ({activeList.length})
          </button>
        </div>
      </div>

      {/* Destination & Zone Mode Tabs */}
      <div style={{ display: "flex", gap: "0.6rem", marginBottom: "1.25rem", flexWrap: "wrap" }}>
        <button
          onClick={() => {
            setQrCategory("tables");
            setSelectedTable(tables[0] || null);
          }}
          style={{
            padding: "0.6rem 1.25rem",
            borderRadius: "10px",
            border: qrCategory === "tables" ? `1.5px solid ${T.gold}` : `1px solid ${T.border}`,
            background: qrCategory === "tables" ? T.goldBg : T.cardBg,
            color: qrCategory === "tables" ? T.gold : T.textSecondary,
            fontWeight: 700,
            fontSize: "0.82rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            transition: "all 0.15s",
          }}
        >
          <UtensilsCrossed size={16} />
          <span>Dining Tables ({tables.length})</span>
        </button>

        <button
          onClick={() => {
            setQrCategory("rooms");
            setSelectedTable(hotelRooms[0] as any);
          }}
          style={{
            padding: "0.6rem 1.25rem",
            borderRadius: "10px",
            border: qrCategory === "rooms" ? `1.5px solid ${T.gold}` : `1px solid ${T.border}`,
            background: qrCategory === "rooms" ? T.goldBg : T.cardBg,
            color: qrCategory === "rooms" ? T.gold : T.textSecondary,
            fontWeight: 700,
            fontSize: "0.82rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            transition: "all 0.15s",
          }}
        >
          <Hotel size={16} />
          <span>Hotel Rooms & Suites ({hotelRooms.length})</span>
        </button>

        <button
          onClick={() => {
            setQrCategory("amenities");
            setSelectedTable(resortAmenities[0] as any);
          }}
          style={{
            padding: "0.6rem 1.25rem",
            borderRadius: "10px",
            border: qrCategory === "amenities" ? `1.5px solid ${T.gold}` : `1px solid ${T.border}`,
            background: qrCategory === "amenities" ? T.goldBg : T.cardBg,
            color: qrCategory === "amenities" ? T.gold : T.textSecondary,
            fontWeight: 700,
            fontSize: "0.82rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            transition: "all 0.15s",
          }}
        >
          <Layers size={16} />
          <span>Resort Amenities & Cabanas ({resortAmenities.length})</span>
        </button>
      </div>

      {/* Config + Preview Row */}
      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: "1.25rem", marginBottom: "1.5rem" }}>
        {/* Global Configuration */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: T.goldBg,
            borderRadius: "14px",
            border: `1px solid rgba(184,150,46,0.2)`,
            padding: "1.5rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.25rem" }}>
            <QrCode size={18} color={T.gold} />
            <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.15rem", fontWeight: 700, color: T.textPrimary, margin: 0 }}>
              Global QR Configuration
            </h3>
          </div>

          <div style={{ marginBottom: "1.25rem" }}>
            <label style={{ fontSize: "0.68rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: "0.4rem" }}>
              Active QR Architecture
            </label>
            <div style={{
              padding: "0.85rem 1rem",
              borderRadius: "10px",
              background: T.cardBg,
              border: `1px solid ${T.gold}`,
              display: "flex",
              alignItems: "flex-start",
              gap: "0.6rem",
            }}>
              <CheckCircle2 size={18} color={T.gold} style={{ flexShrink: 0, marginTop: "2px" }} />
              <div>
                <div style={{ fontSize: "0.82rem", fontWeight: 700, color: T.textPrimary }}>
                  Single Scan End-to-End Dining Flow
                </div>
                <div style={{ fontSize: "0.72rem", color: T.textSecondary, marginTop: "0.2rem", lineHeight: 1.4 }}>
                  Guests scan the table standee once. They browse the 4D menu, place orders, and pay directly via the <strong>Pay Bill</strong> button inside their active order tab. No separate payment QR needed!
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.25rem" }}>
            <div>
              <p style={{ fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary, margin: 0 }}>Auto-Sync Live Floor Sessions</p>
              <p style={{ fontSize: "0.65rem", color: T.textMuted, margin: "0.15rem 0 0" }}>Binds customer session directly to physical table ID</p>
            </div>
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              style={{
                width: "44px",
                height: "24px",
                borderRadius: "12px",
                border: "none",
                cursor: "pointer",
                position: "relative",
                background: autoRefresh ? T.gold : T.border,
                transition: "background 0.2s",
              }}
            >
              <div
                style={{
                  width: "18px",
                  height: "18px",
                  borderRadius: "50%",
                  background: "#FFFFFF",
                  position: "absolute",
                  top: "3px",
                  left: autoRefresh ? "22px" : "4px",
                  transition: "left 0.2s",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                }}
              />
            </button>
          </div>

          {/* Standee Styling */}
          <div style={{ paddingTop: "1rem", borderTop: `1px solid rgba(184,150,46,0.2)` }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginBottom: "0.75rem" }}>
              <Sparkles size={15} color={T.gold} />
              <h4 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "0.95rem", fontWeight: 700, color: T.textPrimary, margin: 0 }}>
                Physical Standee Styling
              </h4>
            </div>

            <div style={{ marginBottom: "0.85rem" }}>
              <label style={{ fontSize: "0.68rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: "0.3rem" }}>
                Standee Tagline / Instruction
              </label>
              <input
                type="text"
                value={customTagline}
                onChange={(e) => setCustomTagline(e.target.value)}
                style={{
                  width: "100%",
                  padding: "0.55rem 0.75rem",
                  borderRadius: "8px",
                  border: `1px solid ${T.border}`,
                  background: T.cardBg,
                  fontSize: "0.8rem",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <label style={{ fontSize: "0.68rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", display: "block", marginBottom: "0.35rem" }}>
              Frame Theme
            </label>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              {[
                { val: "minimal" as const, label: "Minimalist Modern" },
                { val: "serif" as const, label: "Royal Classic Serif" },
              ].map((f) => (
                <button
                  key={f.val}
                  onClick={() => setFrameStyle(f.val)}
                  style={{
                    flex: 1,
                    padding: "0.5rem",
                    borderRadius: "8px",
                    border: `1px solid ${frameStyle === f.val ? T.gold : T.border}`,
                    background: frameStyle === f.val ? T.cardBg : "transparent",
                    color: frameStyle === f.val ? T.gold : T.textSecondary,
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Live Standee Preview (Top Right Card) */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          style={{
            background: T.cardBg,
            borderRadius: "14px",
            border: `1px solid ${T.border}`,
            padding: "1.5rem",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            boxShadow: "0 4px 16px rgba(0,0,0,0.03)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center", marginBottom: "1rem" }}>
            <p style={{ fontSize: "0.7rem", fontWeight: 700, color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", margin: 0 }}>
              Live Standee Preview
            </p>
            <span style={{ fontSize: "0.7rem", color: T.gold, fontWeight: 700, background: T.goldBg, padding: "0.15rem 0.5rem", borderRadius: "6px" }}>
              {selectedTable ? selectedTable.label : (tables[0]?.label || "Table 1")}
            </span>
          </div>

          {(selectedTable || tables[0]) ? (
            (() => {
              const tbl = selectedTable || tables[0];
              const targetUrl = getTableUrl(tbl);
              const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(targetUrl)}&margin=10`;

              return (
                <div
                  style={{
                    width: "230px",
                    padding: "1.5rem 1.25rem",
                    borderRadius: "16px",
                    border: frameStyle === "serif" ? "3px double #B8962E" : `1px solid ${T.border}`,
                    textAlign: "center",
                    background: "#FFFFFF",
                    boxShadow: "0 10px 25px rgba(0,0,0,0.06)",
                  }}
                >
                  <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.1rem", fontWeight: 700, color: T.textPrimary, margin: "0 0 0.2rem" }}>
                    {restaurantName}
                  </h3>
                  <p style={{ fontSize: "0.62rem", textTransform: "uppercase", letterSpacing: "0.1em", color: T.gold, fontWeight: 700, margin: "0 0 1rem" }}>
                    Smart QR Dining
                  </p>

                  {/* Scannable QR Code Image */}
                  <div
                    style={{
                      width: "140px",
                      height: "140px",
                      margin: "0 auto 1rem",
                      background: "#FDFBF7",
                      borderRadius: "10px",
                      border: `1px solid ${T.border}`,
                      padding: "6px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <img
                      src={qrImg}
                      alt={`${tbl.label} QR Code`}
                      style={{ width: "100%", height: "100%", display: "block" }}
                    />
                  </div>

                  <div style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.3rem", fontWeight: 700, color: T.textPrimary }}>
                    {tbl.label}
                  </div>

                  {tbl.table_name && (
                    <div style={{ fontSize: "0.72rem", fontWeight: 700, color: T.gold, marginTop: "0.1rem" }}>
                      {tbl.table_name}
                    </div>
                  )}

                  <p style={{ fontSize: "0.62rem", color: T.textSecondary, fontWeight: 600, marginTop: "0.6rem", lineHeight: 1.3 }}>
                    {customTagline}
                  </p>
                </div>
              );
            })()
          ) : (
            <div style={{ padding: "3rem 1rem", textAlign: "center", color: T.textMuted }}>
              Loading table preview...
            </div>
          )}

          {/* Action Row Under Preview */}
          {(selectedTable || tables[0]) && (
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1.25rem", width: "100%", justifyContent: "center", flexWrap: "wrap" }}>
              <button
                onClick={() => handlePrintSingle(selectedTable || tables[0])}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.45rem 0.85rem",
                  borderRadius: "8px",
                  border: `1px solid ${T.gold}`,
                  background: T.gold,
                  color: "#FFFFFF",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                <Printer size={13} /> Print Standee
              </button>
              <button
                onClick={() => handleCopyLink(getTableUrl(selectedTable || tables[0]))}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  padding: "0.45rem 0.85rem",
                  borderRadius: "8px",
                  border: `1px solid ${T.border}`,
                  background: T.cardBg,
                  color: T.textPrimary,
                  fontSize: "0.72rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {copiedUrl ? <Check size={13} color={T.success} /> : <Copy size={13} />}
                {copiedUrl ? "Copied!" : "Copy QR Link"}
              </button>
            </div>
          )}
        </motion.div>
      </div>

      {/* Active Dining Locations Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        style={{
          background: T.cardBg,
          borderRadius: "14px",
          border: `1px solid ${T.border}`,
          overflow: "hidden",
          boxShadow: "0 4px 16px rgba(0,0,0,0.03)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1.25rem 1.5rem", borderBottom: `1px solid ${T.border}`, flexWrap: "wrap", gap: "0.75rem" }}>
          <div>
            <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.15rem", fontWeight: 700, color: T.textPrimary, margin: 0 }}>
              Active Dining Tables & Locations
            </h3>
            <p style={{ fontSize: "0.72rem", color: T.textSecondary, margin: "0.2rem 0 0" }}>
              Live database records for restaurant floor management. Click <strong>Preview</strong> on any row to open the standee preview!
            </p>
          </div>
          <div style={{ position: "relative" }}>
            <Search size={14} color={T.textMuted} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              value={searchVal}
              onChange={(e) => setSearchVal(e.target.value)}
              placeholder="Search table number or name..."
              style={{
                width: "220px",
                padding: "0.45rem 0.6rem 0.45rem 2rem",
                borderRadius: "8px",
                border: `1px solid ${T.border}`,
                background: T.bg,
                fontSize: "0.78rem",
                outline: "none",
                color: T.textPrimary,
              }}
            />
          </div>
        </div>

        {loading ? (
          <div style={{ padding: "3rem", textAlign: "center", color: T.textMuted, fontSize: "0.85rem" }}>
            Loading live table configurations from database...
          </div>
        ) : filteredTables.length === 0 ? (
          <div style={{ padding: "3rem", textAlign: "center", color: T.textMuted }}>
            {tables.length === 0 ? "No tables configured yet. Create your tables from Floor Plan." : "No tables matching your search."}
          </div>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {["Table Code", "Table Name / Section", "Seating", "QR Status", "Live Sessions", "Actions"].map((h) => (
                    <th
                      key={h}
                      style={{
                        textAlign: "left",
                        padding: "0.7rem 1.25rem",
                        fontSize: "0.68rem",
                        fontWeight: 700,
                        color: T.textMuted,
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                        borderBottom: `1px solid ${T.border}`,
                        background: T.bg,
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeList.map((t) => {
                  const isSelected = selectedTable?.id === t.id;
                  const isRegen = regeneratingId === t.id;

                  return (
                    <tr
                      key={t.id}
                      onClick={() => {
                        setSelectedTable(t);
                        setPreviewModalTable(t);
                      }}
                      style={{
                        borderBottom: `1px solid ${T.border}`,
                        background: isSelected ? T.goldBg : "transparent",
                        cursor: "pointer",
                        transition: "background 0.15s",
                      }}
                    >
                      <td style={{ padding: "0.8rem 1.25rem", fontSize: "0.85rem", fontWeight: 700, color: T.textPrimary }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                          <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "0.95rem" }}>
                            {t.label}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: "0.8rem 1.25rem", fontSize: "0.8rem", color: t.table_name ? T.gold : T.textMuted, fontWeight: t.table_name ? 700 : 500 }}>
                        {t.table_name || "Standard Table"}
                      </td>

                      <td style={{ padding: "0.8rem 1.25rem", fontSize: "0.8rem", color: T.textSecondary, fontWeight: 600 }}>
                        {t.capacity || 4} Seats
                      </td>

                      <td style={{ padding: "0.8rem 1.25rem" }}>
                        <span
                          style={{
                            fontSize: "0.65rem",
                            fontWeight: 700,
                            padding: "0.15rem 0.5rem",
                            borderRadius: "6px",
                            background: t.status === "EMPTY" ? "#F5F5F5" : "rgba(184,150,46,0.15)",
                            color: t.status === "EMPTY" ? "#6B6B6B" : T.gold,
                            textTransform: "uppercase",
                          }}
                        >
                          {t.status}
                        </span>
                      </td>

                      <td style={{ padding: "0.8rem 1.25rem", fontSize: "0.8rem", fontWeight: 600, color: T.textPrimary }}>
                        {t.active_sessions_count > 0 ? (
                          <span style={{ color: T.gold, fontWeight: 700 }}>{t.active_sessions_count} Guest{t.active_sessions_count !== 1 ? "s" : ""} Seated</span>
                        ) : (
                          <span style={{ color: T.textMuted }}>0 Diners</span>
                        )}
                      </td>

                      <td style={{ padding: "0.8rem 1.25rem" }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                          <button
                            title="Preview Standee Modal"
                            onClick={() => {
                              setSelectedTable(t);
                              setPreviewModalTable(t);
                            }}
                            style={{
                              background: T.goldBg,
                              border: `1px solid ${T.gold}`,
                              borderRadius: "6px",
                              color: T.gold,
                              cursor: "pointer",
                              padding: "5px 9px",
                              display: "flex",
                              alignItems: "center",
                              gap: "0.25rem",
                              fontSize: "0.72rem",
                              fontWeight: 700,
                            }}
                          >
                            <Eye size={13} /> Preview
                          </button>

                          <button
                            title="Print Table Standee"
                            onClick={() => handlePrintSingle(t)}
                            style={{
                              background: "none",
                              border: `1px solid ${T.border}`,
                              borderRadius: "6px",
                              color: T.textPrimary,
                              cursor: "pointer",
                              padding: "5px 8px",
                              display: "flex",
                              alignItems: "center",
                              gap: "0.25rem",
                              fontSize: "0.7rem",
                              fontWeight: 600,
                            }}
                          >
                            <Printer size={13} /> Print
                          </button>

                          <button
                            title="Rotate / Regenerate QR Token"
                            disabled={isRegen}
                            onClick={() => handleRegenerateQr(t.id)}
                            style={{
                              background: "none",
                              border: `1px solid ${T.border}`,
                              borderRadius: "6px",
                              color: isRegen ? T.gold : T.textMuted,
                              cursor: "pointer",
                              padding: "5px 8px",
                              display: "flex",
                              alignItems: "center",
                            }}
                          >
                            <RefreshCw size={13} className={isRegen ? "animate-spin" : ""} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Real Dynamic Summary Footer */}
        <div
          style={{
            textAlign: "center",
            padding: "0.9rem 1.5rem",
            background: T.bg,
            borderTop: `1px solid ${T.border}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "0.5rem",
          }}
        >
          <span style={{ fontSize: "0.75rem", color: T.textSecondary, fontWeight: 600 }}>
            Showing <strong>{filteredTables.length}</strong> of <strong>{tables.length}</strong> Active Tables & Dining Locations
          </span>
          <button
            onClick={() => handlePrintBatch()}
            style={{
              background: "none",
              border: "none",
              color: T.gold,
              fontSize: "0.75rem",
              fontWeight: 700,
              cursor: "pointer",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              display: "flex",
              alignItems: "center",
              gap: "0.3rem",
            }}
          >
            <Printer size={14} /> Print All QR Standees
          </button>
        </div>
      </motion.div>

      {/* POPUP PREVIEW MODAL — Appears immediately when clicking "Preview" on any table */}
      <AnimatePresence>
        {previewModalTable && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.55)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 999,
              backdropFilter: "blur(6px)",
              padding: "1rem",
            }}
            onClick={() => setPreviewModalTable(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#FFFFFF",
                borderRadius: "20px",
                padding: "2rem",
                maxWidth: "420px",
                width: "100%",
                boxShadow: "0 25px 50px rgba(0,0,0,0.25)",
                border: `1px solid ${T.border}`,
                textAlign: "center",
              }}
            >
              {/* Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                <div style={{ textAlign: "left" }}>
                  <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.25rem", fontWeight: 700, color: T.textPrimary, margin: 0 }}>
                    {previewModalTable.label} Standee
                  </h3>
                  {previewModalTable.table_name && (
                    <span style={{ fontSize: "0.8rem", color: T.gold, fontWeight: 700 }}>
                      {previewModalTable.table_name}
                    </span>
                  )}
                </div>
                <button
                  onClick={() => setPreviewModalTable(null)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: T.textMuted }}
                >
                  <X size={20} />
                </button>
              </div>

              {/* Physical Acrylic Standee Mockup */}
              {(() => {
                const targetUrl = getTableUrl(previewModalTable);
                const qrImg = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(targetUrl)}&margin=10`;

                return (
                  <div>
                    <div
                      style={{
                        padding: "1.75rem 1.5rem",
                        borderRadius: "16px",
                        border: frameStyle === "serif" ? "3px double #B8962E" : "1.5px solid #E5E0D5",
                        background: "#FDFBF7",
                        boxShadow: "0 8px 24px rgba(0,0,0,0.06)",
                        marginBottom: "1.25rem",
                      }}
                    >
                      <h4 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.25rem", fontWeight: 700, color: T.textPrimary, margin: "0 0 0.25rem" }}>
                        {restaurantName}
                      </h4>
                      <p style={{ fontSize: "0.68rem", textTransform: "uppercase", letterSpacing: "0.12em", color: T.gold, fontWeight: 700, margin: "0 0 1.2rem" }}>
                        Scan To Order • Instant Dining
                      </p>

                      {/* Scannable Real QR Image */}
                      <div
                        style={{
                          width: "180px",
                          height: "180px",
                          margin: "0 auto 1.2rem",
                          background: "#FFFFFF",
                          borderRadius: "12px",
                          border: `1px solid ${T.border}`,
                          padding: "10px",
                          boxShadow: "0 4px 12px rgba(0,0,0,0.04)",
                        }}
                      >
                        <img
                          src={qrImg}
                          alt={`${previewModalTable.label} QR`}
                          style={{ width: "100%", height: "100%", display: "block" }}
                        />
                      </div>

                      <div style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.6rem", fontWeight: 700, color: T.textPrimary, margin: 0 }}>
                        {previewModalTable.label}
                      </div>

                      {previewModalTable.table_name && (
                        <div style={{ fontSize: "0.85rem", fontWeight: 700, color: T.gold, marginTop: "0.2rem" }}>
                          {previewModalTable.table_name}
                        </div>
                      )}

                      <p style={{ fontSize: "0.7rem", color: T.textSecondary, fontWeight: 600, marginTop: "0.75rem", lineHeight: 1.4 }}>
                        {customTagline}
                      </p>
                    </div>

                    {/* Target Link Box with Test Open */}
                    <div style={{
                      padding: "0.6rem 0.8rem",
                      borderRadius: "8px",
                      background: "#F5F5F5",
                      border: `1px solid ${T.border}`,
                      fontSize: "0.72rem",
                      color: T.textSecondary,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: "1.25rem",
                      textAlign: "left",
                      gap: "0.5rem",
                    }}>
                      <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        <span style={{ fontWeight: 700, color: T.textPrimary }}>Target URL: </span>
                        {targetUrl}
                      </div>
                      <a
                        href={targetUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ display: "flex", alignItems: "center", gap: "0.2rem", color: T.gold, fontWeight: 700, textDecoration: "none", flexShrink: 0 }}
                      >
                        <ExternalLink size={13} /> Test Open
                      </a>
                    </div>

                    {/* Action Buttons */}
                    <div style={{ display: "flex", gap: "0.6rem", justifyContent: "center" }}>
                      <button
                        onClick={() => handlePrintSingle(previewModalTable)}
                        style={{
                          flex: 1,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "0.4rem",
                          padding: "0.65rem 1rem",
                          borderRadius: "10px",
                          border: "none",
                          background: T.gold,
                          color: "#FFFFFF",
                          fontSize: "0.8rem",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        <Printer size={15} /> Print Standee
                      </button>

                      <button
                        onClick={() => handleCopyLink(targetUrl)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "0.4rem",
                          padding: "0.65rem 1rem",
                          borderRadius: "10px",
                          border: `1px solid ${T.border}`,
                          background: "#FFFFFF",
                          color: T.textPrimary,
                          fontSize: "0.8rem",
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        {copiedUrl ? <Check size={15} color={T.success} /> : <Copy size={15} />}
                        {copiedUrl ? "Copied" : "Copy Link"}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
