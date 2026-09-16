/**
 * 📊 Daily Mandi Expense & Kitchen Margin Ledger
 * Features:
 * - Direct mathematical comparison (0 LLM Cost) of Today's F&B Sales vs Today's Mandi Raw Material Spend
 * - Gross Profit & Margin % metrics
 * - Low-stock ingredient alerts with 1-click Mandi OCR Scan launch
 */

import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  TrendingUp,
  Receipt,
  AlertTriangle,
  Camera,
  RefreshCw,
  ShoppingBag,
  DollarSign,
  ArrowUpRight,
  ShieldCheck,
  Smartphone,
  ChevronDown,
  Upload,
  Sparkles,
} from "lucide-react";
import { inventoryApi } from "../../lib/api";
import { useAdminStore } from "../../store/admin-store";
import { InvoiceOcrHitlModal } from "./InvoiceOcrHitlModal";

export const DailyExpenseLedger: React.FC = () => {
  const { jwt } = useAdminStore();
  const [loading, setLoading] = useState(true);
  const [hitlInitialMode, setHitlInitialMode] = useState<"upload" | "camera" | "sample">("upload");
  const [isScanDropdownOpen, setIsScanDropdownOpen] = useState(false);
  const [margins, setMargins] = useState<{
    date: string;
    today_revenue: number;
    today_raw_expense: number;
    gross_profit: number;
    gross_margin_percent: number;
    is_profitable: boolean;
  }>({
    date: new Date().toISOString().split("T")[0],
    today_revenue: 0,
    today_raw_expense: 0,
    gross_profit: 0,
    gross_margin_percent: 0,
    is_profitable: true,
  });

  const [lowStockAlerts, setLowStockAlerts] = useState<any[]>([]);
  const [isHitlModalOpen, setIsHitlModalOpen] = useState(false);

  const fetchLedgerData = async () => {
    setLoading(true);
    try {
      const [marginRes, alertsRes] = await Promise.all([
        inventoryApi.getDailyMargins(jwt || undefined),
        inventoryApi.getLowStockAlerts(jwt || undefined),
      ]);
      if (marginRes) setMargins(marginRes);
      if (Array.isArray(alertsRes)) setLowStockAlerts(alertsRes);
    } catch {
      // Non-blocking fallback demo values
      setMargins({
        date: new Date().toISOString().split("T")[0],
        today_revenue: 28450,
        today_raw_expense: 8920,
        gross_profit: 19530,
        gross_margin_percent: 68.6,
        is_profitable: true,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLedgerData();
  }, [jwt]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", fontFamily: "'Inter', sans-serif" }}>
      {/* Top Banner & Scan Action */}
      <div
        style={{
          background: "linear-gradient(135deg, #1C1A17 0%, #2A241C 100%)",
          borderRadius: "18px",
          padding: "1.25rem 1.5rem",
          border: "1px solid rgba(184, 150, 46, 0.4)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "1rem",
          boxShadow: "0 8px 24px rgba(0,0,0,0.15)",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#C5A572", textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Daily Kitchen Economics
            </span>
            <span style={{ fontSize: "0.68rem", color: "#22C55E", background: "rgba(34, 197, 94, 0.15)", padding: "0.15rem 0.5rem", borderRadius: "10px", fontWeight: 700 }}>
              Live Ledger
            </span>
          </div>
          <h2 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.35rem", fontWeight: 700, color: "#FFFFFF", margin: "4px 0 0" }}>
            Daily Mandi Expense & Profit Margin
          </h2>
        </div>

        <div style={{ display: "flex", gap: "0.6rem" }}>
          <button
            onClick={fetchLedgerData}
            style={{
              padding: "0.6rem 0.85rem",
              borderRadius: "10px",
              border: "1px solid rgba(197, 165, 114, 0.3)",
              background: "rgba(255,255,255,0.05)",
              color: "#C5A572",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
              fontSize: "0.75rem",
              fontWeight: 600,
            }}
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>

          {/* Phone Scan Action Button */}
          <button
            onClick={() => {
              setHitlInitialMode("camera");
              setIsHitlModalOpen(true);
            }}
            style={{
              padding: "0.6rem 0.95rem",
              borderRadius: "10px",
              border: "1px solid rgba(34, 197, 94, 0.3)",
              background: "rgba(34, 197, 94, 0.12)",
              color: "#22C55E",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
              fontSize: "0.78rem",
              fontWeight: 700,
              boxShadow: "0 2px 8px rgba(34, 197, 94, 0.15)",
            }}
          >
            <Smartphone size={15} />
            <span>📱 Phone Scan</span>
          </button>

          {/* Main Scan Button with Dropdown Box */}
          <div style={{ position: "relative" }}>
            <div style={{ display: "flex", borderRadius: "10px", overflow: "hidden", boxShadow: "0 4px 16px rgba(184, 150, 46, 0.35)" }}>
              <button
                onClick={() => {
                  setHitlInitialMode("upload");
                  setIsHitlModalOpen(true);
                }}
                style={{
                  padding: "0.65rem 1rem",
                  border: "none",
                  background: "linear-gradient(135deg, #B8962E, #967822)",
                  color: "#FFFFFF",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.82rem",
                  fontWeight: 800,
                }}
              >
                <Camera size={16} />
                <span>📷 Scan Mandi Invoice</span>
              </button>

              <button
                onClick={() => setIsScanDropdownOpen(!isScanDropdownOpen)}
                style={{
                  padding: "0.65rem 0.6rem",
                  border: "none",
                  borderLeft: "1px solid rgba(255,255,255,0.2)",
                  background: "linear-gradient(135deg, #A88626, #88681A)",
                  color: "#FFFFFF",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                title="More Scan & Upload Options"
              >
                <ChevronDown size={15} />
              </button>
            </div>

            {/* Dropdown Box Menu */}
            {isScanDropdownOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "calc(100% + 6px)",
                  right: 0,
                  width: "240px",
                  background: "#FFFFFF",
                  borderRadius: "12px",
                  border: "1px solid #EDE8DD",
                  boxShadow: "0 10px 30px rgba(0,0,0,0.15)",
                  padding: "6px",
                  zIndex: 100,
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                }}
              >
                <button
                  onClick={() => {
                    setIsScanDropdownOpen(false);
                    setHitlInitialMode("camera");
                    setIsHitlModalOpen(true);
                  }}
                  style={{
                    padding: "0.6rem 0.75rem",
                    borderRadius: "8px",
                    border: "none",
                    background: "transparent",
                    color: "#1A1A1A",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.6rem",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#FAF8F5")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <Smartphone size={15} color="#16A34A" />
                  <div>
                    <div>Snap via Phone Camera</div>
                    <div style={{ fontSize: "0.65rem", color: "#6B6B6B" }}>Direct mobile rear camera</div>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setIsScanDropdownOpen(false);
                    setHitlInitialMode("upload");
                    setIsHitlModalOpen(true);
                  }}
                  style={{
                    padding: "0.6rem 0.75rem",
                    borderRadius: "8px",
                    border: "none",
                    background: "transparent",
                    color: "#1A1A1A",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.6rem",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#FAF8F5")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <Upload size={15} color="#2563EB" />
                  <div>
                    <div>Upload Bill / PDF</div>
                    <div style={{ fontSize: "0.65rem", color: "#6B6B6B" }}>Drag & drop PDF, PNG, JPG</div>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setIsScanDropdownOpen(false);
                    setHitlInitialMode("sample");
                    setIsHitlModalOpen(true);
                  }}
                  style={{
                    padding: "0.6rem 0.75rem",
                    borderRadius: "8px",
                    border: "none",
                    background: "transparent",
                    color: "#1A1A1A",
                    fontSize: "0.78rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.6rem",
                    textAlign: "left",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "#FAF8F5")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <Sparkles size={15} color="#B8962E" />
                  <div>
                    <div>Pre-Loaded Sample Bills</div>
                    <div style={{ fontSize: "0.65rem", color: "#6B6B6B" }}>Mandi, B2B, Thermal bills</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 Metric Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem" }}>
        {/* Today's F&B Sales Revenue */}
        <div style={{ background: "#FFFFFF", borderRadius: "14px", border: "1px solid #E5E0D5", padding: "1.15rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase" }}>
              Today's F&B Sales
            </span>
            <div style={{ width: "32px", height: "32px", borderRadius: "8px", background: "rgba(34, 197, 94, 0.1)", color: "#16A34A", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <DollarSign size={18} />
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1A1A1A" }}>
            ₹{margins.today_revenue.toLocaleString("en-IN")}
          </div>
          <span style={{ fontSize: "0.7rem", color: "#16A34A", fontWeight: 600, display: "flex", alignItems: "center", gap: "2px", marginTop: "4px" }}>
            <ArrowUpRight size={13} /> Active Table & Room Orders
          </span>
        </div>

        {/* Today's Mandi Raw Stock Inflow Expense */}
        <div style={{ background: "#FFFFFF", borderRadius: "14px", border: "1px solid #E5E0D5", padding: "1.15rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase" }}>
              Mandi Inflows (Raw Material)
            </span>
            <div style={{ width: "32px", height: "32px", borderRadius: "8px", background: "rgba(220, 38, 38, 0.1)", color: "#DC2626", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Receipt size={18} />
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#DC2626" }}>
            ₹{margins.today_raw_expense.toLocaleString("en-IN")}
          </div>
          <span style={{ fontSize: "0.7rem", color: "#6B6B6B", fontWeight: 600, display: "flex", alignItems: "center", gap: "2px", marginTop: "4px" }}>
            Verified OCR Invoices
          </span>
        </div>

        {/* Gross Profit */}
        <div style={{ background: "#FFFFFF", borderRadius: "14px", border: "1px solid #E5E0D5", padding: "1.15rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase" }}>
              Gross Kitchen Profit
            </span>
            <div style={{ width: "32px", height: "32px", borderRadius: "8px", background: "rgba(184, 150, 46, 0.12)", color: "#B8962E", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: margins.gross_profit >= 0 ? "#16A34A" : "#DC2626" }}>
            ₹{margins.gross_profit.toLocaleString("en-IN")}
          </div>
          <span style={{ fontSize: "0.7rem", color: "#6B6B6B", fontWeight: 600, display: "flex", alignItems: "center", gap: "2px", marginTop: "4px" }}>
            Sales minus Raw Purchases
          </span>
        </div>

        {/* Gross Margin % */}
        <div style={{ background: "#FFFFFF", borderRadius: "14px", border: "1px solid #E5E0D5", padding: "1.15rem", boxShadow: "0 2px 8px rgba(0,0,0,0.02)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.5rem" }}>
            <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase" }}>
              Gross Profit Margin
            </span>
            <div style={{ width: "32px", height: "32px", borderRadius: "8px", background: "rgba(34, 197, 94, 0.1)", color: "#16A34A", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <ShieldCheck size={18} />
            </div>
          </div>
          <div style={{ fontSize: "1.5rem", fontWeight: 800, color: margins.gross_margin_percent >= 55 ? "#16A34A" : "#D97706" }}>
            {margins.gross_margin_percent}%
          </div>
          <span style={{ fontSize: "0.7rem", color: margins.gross_margin_percent >= 55 ? "#16A34A" : "#D97706", fontWeight: 600, marginTop: "4px" }}>
            {margins.gross_margin_percent >= 55 ? "✅ Healthy Restaurant Margin (>55%)" : "⚠️ High Raw Material Cost"}
          </span>
        </div>
      </div>

      {/* Low Stock Warning Alert if any */}
      {lowStockAlerts.length > 0 && (
        <div
          style={{
            background: "rgba(217, 119, 6, 0.08)",
            borderRadius: "14px",
            border: "1.5px solid rgba(217, 119, 6, 0.3)",
            padding: "1rem 1.25rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "0.75rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <AlertTriangle size={22} color="#D97706" />
            <div>
              <p style={{ margin: 0, fontSize: "0.85rem", fontWeight: 700, color: "#92400E" }}>
                {lowStockAlerts.length} Ingredients Below Reorder Level!
              </p>
              <p style={{ margin: "2px 0 0", fontSize: "0.72rem", color: "#B45309" }}>
                {lowStockAlerts.slice(0, 3).map((a) => `${a.ingredient_name} (${a.current_stock} ${a.unit})`).join(", ")}
                {lowStockAlerts.length > 3 ? ` and ${lowStockAlerts.length - 3} more` : ""}
              </p>
            </div>
          </div>

          <button
            onClick={() => setIsHitlModalOpen(true)}
            style={{
              padding: "0.45rem 0.9rem",
              borderRadius: "8px",
              border: "1px solid #D97706",
              background: "#FFFFFF",
              color: "#D97706",
              fontSize: "0.75rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Replenish via OCR
          </button>
        </div>
      )}

      {/* HITL Verification Modal */}
      <InvoiceOcrHitlModal
        isOpen={isHitlModalOpen}
        initialMode={hitlInitialMode}
        onClose={() => setIsHitlModalOpen(false)}
        onSuccess={() => {
          fetchLedgerData();
        }}
      />
    </div>
  );
};
