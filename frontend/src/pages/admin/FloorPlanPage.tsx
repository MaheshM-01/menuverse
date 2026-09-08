/**
 * Floor Plan Page — Neuralz 4D MenuKit L'Architecture Luxury Light Theme
 * Enhanced with:
 * 1. BookMyShow-Style Real-Time Table Locking (5-minute hold with live countdown)
 * 2. 5-Minute Automated Cleaning Turnover (Auto-resets to EMPTY after 5 mins)
 * 3. Instant "Mark Cleaned Now" staff override
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Zap,
  Edit,
  Lock,
  Unlock,
  CheckCircle2,
  Clock,
  RefreshCw,
  X,
} from "lucide-react";
import { tableLockApi } from "../../lib/api";

interface FloorPlanProps {
  theme?: "gold" | "emerald";
}

type TableStatus = "empty" | "locked" | "browsing" | "cooking" | "dining" | "pay" | "cleaning";

interface FloorTable {
  id: number;
  label: string;
  status: TableStatus;
  x: number;
  y: number;
  w: number;
  h: number;
  secondsLeft?: number;
  lockedBy?: string;
}

export default function FloorPlanPage({ theme = "gold" }: FloorPlanProps) {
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
    locked: "#EAB308",
    cleaning: "#6366F1",
  };

  const statusColors: Record<TableStatus, { bg: string; border: string; text: string; label: string }> = {
    empty: { bg: "#F5F5F5", border: "#D1D5DB", text: "#9CA3AF", label: "Empty" },
    locked: { bg: "#FEF9C3", border: "#EAB308", text: "#A16207", label: "🔒 Held (Hold)" },
    browsing: { bg: "#FEF3C7", border: "#FCD34D", text: "#92400E", label: "Browsing" },
    cooking: { bg: "#DBEAFE", border: "#93C5FD", text: "#1E40AF", label: "Cooking" },
    dining: { bg: T.goldBg, border: T.gold, text: T.gold, label: "Dining" },
    pay: { bg: "#FEE2E2", border: "#FCA5A5", text: "#DC2626", label: "Awaiting Pay" },
    cleaning: { bg: "#EEF2FF", border: "#6366F1", text: "#4338CA", label: "🧹 Cleaning (5m)" },
  };

  const initialTables: FloorTable[] = [
    { id: 1, label: "01", status: "dining", x: 8, y: 15, w: 16, h: 18 },
    { id: 2, label: "02", status: "empty", x: 28, y: 15, w: 16, h: 18 },
    { id: 3, label: "03", status: "cooking", x: 48, y: 15, w: 16, h: 18 },
    { id: 4, label: "04", status: "cleaning", x: 68, y: 15, w: 16, h: 18, secondsLeft: 295 },
    { id: 5, label: "T1", status: "locked", x: 18, y: 52, w: 16, h: 18, secondsLeft: 280, lockedBy: "Guest Karthik" },
    { id: 6, label: "T2", status: "browsing", x: 42, y: 52, w: 16, h: 18 },
    { id: 7, label: "T3", status: "pay", x: 65, y: 52, w: 16, h: 18 },
  ];

  const [tables, setTables] = useState<FloorTable[]>(initialTables);
  const [selectedTable, setSelectedTable] = useState<FloorTable | null>(null);
  const [activeStatus, setActiveStatus] = useState(true);
  const [rushMode, setRushMode] = useState(false);

  // Live Countdown Timer (decreasing secondsLeft every second)
  useEffect(() => {
    const timer = setInterval(() => {
      setTables((prevTables) =>
        prevTables.map((tbl) => {
          if ((tbl.status === "cleaning" || tbl.status === "locked") && tbl.secondsLeft !== undefined) {
            if (tbl.secondsLeft <= 1) {
              // Timer expired! Auto-transition to empty
              return { ...tbl, status: "empty", secondsLeft: undefined, lockedBy: undefined };
            }
            return { ...tbl, secondsLeft: tbl.secondsLeft - 1 };
          }
          return tbl;
        })
      );
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  const formatTimer = (seconds?: number) => {
    if (seconds === undefined) return "";
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  // Staff mark cleaned
  const handleMarkCleaned = async (tableId: number) => {
    try {
      await tableLockApi.markCleaned(tableId);
    } catch {
      // Fallback local state update
    }
    setTables((prev) =>
      prev.map((tbl) =>
        tbl.id === tableId
          ? { ...tbl, status: "empty", secondsLeft: undefined }
          : tbl
      )
    );
    setSelectedTable(null);
  };

  // Simulate BookMyShow Lock
  const handleSimulateLock = (tableId: number) => {
    setTables((prev) =>
      prev.map((tbl) =>
        tbl.id === tableId
          ? { ...tbl, status: "locked", secondsLeft: 300, lockedBy: "Guest Online" }
          : tbl
      )
    );
  };

  // Simulate Payment Completed -> 5-min Cleaning
  const handleSimulatePaymentCleaning = (tableId: number) => {
    setTables((prev) =>
      prev.map((tbl) =>
        tbl.id === tableId
          ? { ...tbl, status: "cleaning", secondsLeft: 300 }
          : tbl
      )
    );
  };

  return (
    <div style={{ padding: "1.75rem 2rem", maxWidth: "1280px", margin: "0 auto", fontFamily: "'Inter', sans-serif" }}>
      {/* Header */}
      <div style={{ marginBottom: "1.5rem", display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "2rem", fontWeight: 700, color: T.textPrimary }}>
            Floor Plan & Table Turnover
          </h1>
          <p style={{ fontSize: "0.85rem", color: T.textSecondary, marginTop: "0.25rem" }}>
            BookMyShow-Style Real-Time Table Locking (5m Hold) & Automated 5-Minute Cleaning Turnover.
          </p>
        </div>

        {/* Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <button
            onClick={() => handleSimulateLock(2)}
            style={{
              padding: "0.55rem 1rem",
              borderRadius: "8px",
              border: "1px solid #EAB308",
              background: "#FEF9C3",
              color: "#A16207",
              fontSize: "0.78rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
            }}
          >
            <Lock size={14} /> Simulate BookMyShow Lock (T2)
          </button>

          <button
            onClick={() => handleSimulatePaymentCleaning(1)}
            style={{
              padding: "0.55rem 1rem",
              borderRadius: "8px",
              border: "1px solid #6366F1",
              background: "#EEF2FF",
              color: "#4338CA",
              fontSize: "0.78rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
            }}
          >
            <Clock size={14} /> Trigger 5m Cleaning (T1)
          </button>

          <button
            onClick={() => setRushMode(!rushMode)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
              padding: "0.55rem 1rem",
              borderRadius: "8px",
              border: `1px solid ${rushMode ? T.gold : T.border}`,
              background: rushMode ? T.goldBg : T.cardBg,
              color: rushMode ? T.gold : T.textSecondary,
              fontSize: "0.8rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            <Zap size={15} color={rushMode ? T.gold : T.textMuted} />
            Rush Mode
          </button>
        </div>
      </div>

      {/* Main Floor Plan Area */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: T.cardBg,
          borderRadius: "16px",
          border: `1px solid ${T.border}`,
          padding: "2rem",
          marginBottom: "1.5rem",
          position: "relative",
          minHeight: "480px",
          boxShadow: "0 2px 12px rgba(0,0,0,0.03)",
        }}
      >
        <div style={{ position: "absolute", top: "1rem", left: "1.5rem", fontSize: "0.65rem", color: T.textMuted, textTransform: "uppercase", letterSpacing: "0.1em" }}>
          Main Dining Hall — Live Seating Matrix
        </div>

        {/* Tables Matrix */}
        <div style={{ position: "relative", width: "100%", height: "420px" }}>
          {tables.map((table) => {
            const sc = statusColors[table.status];
            const isCleaning = table.status === "cleaning";
            const isLocked = table.status === "locked";

            return (
              <motion.div
                key={table.id}
                onClick={() => setSelectedTable(table)}
                whileHover={{ scale: 1.04 }}
                style={{
                  position: "absolute",
                  left: `${table.x}%`,
                  top: `${table.y}%`,
                  width: `${table.w}%`,
                  height: `${table.h}%`,
                  minWidth: "110px",
                  minHeight: "95px",
                  background: sc.bg,
                  border: `2px solid ${sc.border}`,
                  borderRadius: "14px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  transition: "all 0.2s",
                  boxShadow: isLocked || isCleaning ? "0 4px 14px rgba(0,0,0,0.08)" : "0 1px 4px rgba(0,0,0,0.04)",
                  padding: "0.5rem",
                }}
              >
                {/* Status Header */}
                <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", marginBottom: "0.2rem" }}>
                  {isLocked && <Lock size={12} color="#A16207" />}
                  {isCleaning && <RefreshCw size={12} color="#4338CA" className="animate-spin" />}
                  <span style={{ fontSize: "0.6rem", fontWeight: 800, color: sc.text, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                    {sc.label}
                  </span>
                </div>

                {/* Table Label */}
                <span style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.4rem", fontWeight: 700, color: sc.text }}>
                  {table.label}
                </span>

                {/* Live Countdown Timer for Locked or Cleaning */}
                {(isCleaning || isLocked) && table.secondsLeft !== undefined && (
                  <div style={{ marginTop: "0.25rem", padding: "0.15rem 0.5rem", borderRadius: "10px", background: isCleaning ? "#4338CA" : "#A16207", color: "#FFFFFF", fontSize: "0.68rem", fontWeight: 800, fontFamily: "monospace", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                    <Clock size={10} /> {formatTimer(table.secondsLeft)}
                  </div>
                )}

                {/* Instant "Mark Clean" button on card */}
                {isCleaning && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkCleaned(table.id);
                    }}
                    style={{
                      marginTop: "0.35rem",
                      padding: "0.2rem 0.5rem",
                      borderRadius: "6px",
                      border: "1px solid #6366F1",
                      background: "#FFFFFF",
                      color: "#4338CA",
                      fontSize: "0.62rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Mark Cleaned
                  </button>
                )}
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* Legend */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: "1.5rem",
          padding: "0.85rem 1.5rem",
          borderRadius: "12px",
          background: T.cardBg,
          border: `1px solid ${T.border}`,
          flexWrap: "wrap",
        }}
      >
        {Object.entries(statusColors).map(([key, val]) => (
          <div key={key} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <div
              style={{
                width: "12px",
                height: "12px",
                borderRadius: key === "cooking" ? "2px" : "50%",
                background: val.bg,
                border: `2px solid ${val.border}`,
              }}
            />
            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: T.textSecondary, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              {val.label}
            </span>
          </div>
        ))}
      </div>

      {/* Table Detail Modal */}
      <AnimatePresence>
        {selectedTable && (
          <div
            onClick={() => setSelectedTable(null)}
            style={{
              position: "fixed",
              inset: 0,
              background: "rgba(0,0,0,0.4)",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 100,
            }}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#FFFFFF",
                borderRadius: "16px",
                padding: "1.75rem",
                width: "360px",
                boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
                border: `1px solid ${T.border}`,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0, color: T.textPrimary }}>
                  Table {selectedTable.label} Details
                </h3>
                <button
                  onClick={() => setSelectedTable(null)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: T.textMuted }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ marginBottom: "1.25rem" }}>
                <div style={{ fontSize: "0.8rem", color: T.textSecondary }}>Current Status:</div>
                <div style={{ fontSize: "1rem", fontWeight: 800, color: statusColors[selectedTable.status].text, textTransform: "uppercase", marginTop: "0.2rem" }}>
                  {statusColors[selectedTable.status].label}
                </div>
                {selectedTable.secondsLeft !== undefined && (
                  <div style={{ fontSize: "0.82rem", color: "#6B6B6B", marginTop: "0.4rem" }}>
                    Remaining Countdown: <strong>{formatTimer(selectedTable.secondsLeft)}</strong>
                  </div>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                {selectedTable.status === "cleaning" && (
                  <button
                    onClick={() => handleMarkCleaned(selectedTable.id)}
                    style={{
                      padding: "0.65rem",
                      borderRadius: "8px",
                      border: "none",
                      background: "#22C55E",
                      color: "#FFFFFF",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.4rem",
                    }}
                  >
                    <CheckCircle2 size={16} /> Mark Cleaned & Ready Now
                  </button>
                )}

                {selectedTable.status === "locked" && (
                  <button
                    onClick={() => handleMarkCleaned(selectedTable.id)}
                    style={{
                      padding: "0.65rem",
                      borderRadius: "8px",
                      border: "none",
                      background: "#DC2626",
                      color: "#FFFFFF",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.4rem",
                    }}
                  >
                    <Unlock size={16} /> Force Unlock Table
                  </button>
                )}

                {selectedTable.status === "empty" && (
                  <button
                    onClick={() => {
                      handleSimulateLock(selectedTable.id);
                      setSelectedTable(null);
                    }}
                    style={{
                      padding: "0.65rem",
                      borderRadius: "8px",
                      border: "none",
                      background: "#B8962E",
                      color: "#FFFFFF",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Hold Table (BookMyShow Lock)
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
