/**
 * CEODashboardPage — Analytics overview with KPI cards, ARR chart, recent onboarding.
 * Matches PDF page 9. Dark theme with gold accents.
 */

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Building2,
  Users,
  DollarSign,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ShieldCheck,
  CreditCard,
} from "lucide-react";
import { getApiHost } from "../../lib/api";

const C = {
  bg: "#141414",
  cardBg: "#1A1A1A",
  gold: "#C5A572",
  goldDark: "#6B5C2A",
  textPrimary: "#FFFFFF",
  textSecondary: "#8A8A8A",
  textMuted: "#555555",
  border: "#1F1F1F",
  green: "#22C55E",
  red: "#EF4444",
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const CHART_DATA = [0.8, 1.0, 1.2, 1.5, 1.8, 2.0, 2.3, 2.6, 3.0, 3.3, 3.6, 4.2]; // millions
const TARGET_DATA = [1.0, 1.3, 1.5, 1.8, 2.0, 2.2, 2.5, 2.8, 3.0, 3.2, 3.5, 3.8];

interface KPIData {
  label: string;
  value: string;
  change: string;
  isPositive: boolean;
  icon: React.ReactNode;
  bg: string;
}

export default function CEODashboardPage() {
  const [metrics, setMetrics] = useState<any>(null);
  const [tenants, setTenants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [metricsRes, tenantsRes] = await Promise.all([
          fetch(`${getApiHost()}/api/v1/super-admin/metrics`).then((r) => r.json()),
          fetch(`${getApiHost()}/api/v1/super-admin/tenants?page=1&per_page=5`).then((r) => r.json()),
        ]);
        setMetrics(metricsRes);
        setTenants(tenantsRes.tenants || []);
      } catch (err) {
        console.error(err);
      }
      setLoading(false);
    };
    fetchData();
  }, []);

  const kpis: KPIData[] = metrics
    ? [
        {
          label: "PLATFORM ARR (SAAS)",
          value: `₹${(((metrics.arr || (metrics.mrr || 0) * 12)) / 1000).toFixed(1)}K`,
          change: "100% Software Subscriptions",
          isPositive: true,
          icon: <DollarSign size={18} color="#FFF" />,
          bg: "linear-gradient(135deg, #252020 0%, #1A1518 100%)",
        },
        {
          label: "HOTEL FOOD GMV",
          value: `₹${((metrics.hotel_gmv || 0) > 999 ? `${((metrics.hotel_gmv || 0) / 1000).toFixed(1)}K` : `${metrics.hotel_gmv || 0}`)}`,
          change: "0% Platform Cut • Direct to Hotel",
          isPositive: true,
          icon: <CreditCard size={18} color="#FFF" />,
          bg: "linear-gradient(135deg, #1B2A1E 0%, #111A13 100%)",
        },
        {
          label: "ACTIVE HOTELS",
          value: (metrics.active_tenants || 0).toLocaleString(),
          change: "+12% vs last month",
          isPositive: true,
          icon: <Building2 size={18} color="#FFF" />,
          bg: "linear-gradient(135deg, #2A2520 0%, #1A1815 100%)",
        },
        {
          label: "BYOG GATEWAYS",
          value: `${metrics.byog_tenants || metrics.active_tenants || 0} Connected`,
          change: "Direct UPI & Razorpay BYOG",
          isPositive: true,
          icon: <ShieldCheck size={18} color="#FFF" />,
          bg: "linear-gradient(135deg, #202528 0%, #151820 100%)",
        },
      ]
    : [];

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "60vh",
          color: C.textMuted,
        }}
      >
        <div className="spinner" />
      </div>
    );
  }

  return (
    <div style={{ padding: "1.75rem 2rem", fontFamily: "'Inter', sans-serif" }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: "1.5rem",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <h1
            style={{
              fontSize: "1.75rem",
              fontWeight: 700,
              color: C.textPrimary,
              marginBottom: "0.25rem",
            }}
          >
            CEO Dashboard
          </h1>
          <p style={{ fontSize: "0.85rem", color: C.textSecondary }}>
            High-level platform overview and operational metrics.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <select
            style={{
              padding: "0.5rem 1.5rem 0.5rem 0.75rem",
              borderRadius: "8px",
              border: `1px solid #2A2A2A`,
              background: C.cardBg,
              color: C.textPrimary,
              fontSize: "0.8rem",
              outline: "none",
              cursor: "pointer",
              fontFamily: "'Inter', sans-serif",
            }}
          >
            <option>Last 30 Days</option>
            <option>Last 90 Days</option>
            <option>This Year</option>
          </select>
          <select
            style={{
              padding: "0.5rem 1.5rem 0.5rem 0.75rem",
              borderRadius: "8px",
              border: `1px solid #2A2A2A`,
              background: C.cardBg,
              color: C.textPrimary,
              fontSize: "0.8rem",
              outline: "none",
              cursor: "pointer",
              fontFamily: "'Inter', sans-serif",
            }}
          >
            <option>All Regions</option>
          </select>
        </div>
      </div>

            {/* SaaS Architecture & RBI Compliance Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, rgba(34, 197, 94, 0.08) 0%, rgba(197, 165, 114, 0.08) 100%)",
          border: "1px solid rgba(34, 197, 94, 0.25)",
          borderRadius: "12px",
          padding: "1rem 1.25rem",
          marginBottom: "1.5rem",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <div
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "50%",
              background: "rgba(34, 197, 94, 0.15)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#22C55E",
            }}
          >
            <ShieldCheck size={20} />
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <span style={{ fontSize: "0.9rem", fontWeight: 700, color: "#FFFFFF" }}>
                Zero-Custody SaaS Architecture — Direct Hotel Settlement (PA License Not Required under RBI Guidelines)
              </span>
              <span
                style={{
                  fontSize: "0.65rem",
                  fontWeight: 700,
                  color: "#22C55E",
                  background: "rgba(34, 197, 94, 0.15)",
                  padding: "0.15rem 0.5rem",
                  borderRadius: "9999px",
                  border: "1px solid rgba(34, 197, 94, 0.3)",
                }}
              >
                100% Direct Merchant Settlement
              </span>
            </div>
            <p style={{ fontSize: "0.75rem", color: "#A0AEC0", margin: "0.2rem 0 0 0" }}>
              Pure Software as a Service: Platform operates strictly as an un-escrowed technology provider. All guest payments process directly through each hotel's merchant credentials (BYOG / Direct UPI) to their respective bank accounts with zero platform custody.
            </p>
          </div>
        </div>
        <div style={{ display: "flex", gap: "1.5rem", fontSize: "0.75rem" }}>
          <div>
            <span style={{ color: "#8A8A8A" }}>Platform Take Rate: </span>
            <span style={{ color: "#22C55E", fontWeight: 700 }}>0.0% (Zero Cut)</span>
          </div>
          <div>
            <span style={{ color: "#8A8A8A" }}>Settlement Custody: </span>
            <span style={{ color: "#C5A572", fontWeight: 700 }}>Direct Hotel Bank</span>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: "1rem",
          marginBottom: "1.5rem",
        }}
      >
        {kpis.map((kpi, i) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            style={{
              padding: "1.25rem",
              borderRadius: "12px",
              background: kpi.bg,
              border: `1px solid ${C.border}`,
              position: "relative",
              overflow: "hidden",
            }}
          >
            {/* Icon */}
            <div
              style={{
                position: "absolute",
                top: "1rem",
                right: "1rem",
                width: "32px",
                height: "32px",
                borderRadius: "8px",
                background: "rgba(255,255,255,0.06)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {kpi.icon}
            </div>

            <p
              style={{
                fontSize: "0.65rem",
                fontWeight: 600,
                color: C.gold,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                marginBottom: "0.5rem",
              }}
            >
              {kpi.label}
            </p>
            <p
              style={{
                fontSize: "2.25rem",
                fontWeight: 800,
                color: C.textPrimary,
                lineHeight: 1,
                marginBottom: "0.5rem",
              }}
            >
              {kpi.value}
            </p>
            <p
              style={{
                fontSize: "0.7rem",
                color: kpi.isPositive ? C.green : C.red,
                display: "flex",
                alignItems: "center",
                gap: "0.25rem",
              }}
            >
              {kpi.isPositive ? (
                <TrendingUp size={12} />
              ) : (
                <TrendingDown size={12} />
              )}
              {kpi.change}
            </p>
          </motion.div>
        ))}
      </div>

      {/* Chart + Recent Onboarding */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 1fr",
          gap: "1rem",
        }}
      >
        {/* Platform Growth Chart */}
        <div
          style={{
            padding: "1.25rem",
            borderRadius: "12px",
            background: C.cardBg,
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1.5rem",
            }}
          >
            <h3
              style={{
                fontWeight: 700,
                fontSize: "1.1rem",
                color: C.textPrimary,
              }}
            >
              Platform Growth (ARR)
            </h3>
            <div style={{ display: "flex", gap: "0.4rem" }}>
              {["MRR", "ARR", "LTV"].map((toggle, i) => (
                <span
                  key={toggle}
                  style={{
                    padding: "0.25rem 0.6rem",
                    borderRadius: "4px",
                    background: i === 1 ? C.textSecondary : "transparent",
                    color: i === 1 ? "#0D0D0D" : C.textMuted,
                    fontSize: "0.65rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  {toggle}
                </span>
              ))}
            </div>
          </div>

          {/* SVG Chart */}
          <svg
            viewBox="0 0 600 200"
            style={{ width: "100%", height: "auto" }}
          >
            {/* Grid lines */}
            {[0, 1, 2, 3, 4, 5].map((val, i) => {
              const y = 180 - (i * 180) / 5;
              return (
                <g key={val}>
                  <line
                    x1="40"
                    y1={y}
                    x2="580"
                    y2={y}
                    stroke="rgba(255,255,255,0.05)"
                    strokeWidth="0.5"
                  />
                  <text
                    x="32"
                    y={y + 4}
                    fill={C.textMuted}
                    fontSize="8"
                    textAnchor="end"
                  >
                    ${val}M
                  </text>
                </g>
              );
            })}

            {/* Target line (dashed) */}
            <polyline
              points={TARGET_DATA.map(
                (v, i) =>
                  `${40 + (i * 540) / 11},${180 - (v / 5) * 180}`
              ).join(" ")}
              fill="none"
              stroke="rgba(255,255,255,0.12)"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />

            {/* Area fill */}
            <defs>
              <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={C.gold} stopOpacity="0.2" />
                <stop offset="100%" stopColor={C.gold} stopOpacity="0.01" />
              </linearGradient>
            </defs>
            <polygon
              points={
                `40,180 ` +
                CHART_DATA.map(
                  (v, i) =>
                    `${40 + (i * 540) / 11},${180 - (v / 5) * 180}`
                ).join(" ") +
                ` 580,180`
              }
              fill="url(#areaGrad)"
            />

            {/* Data line */}
            <polyline
              points={CHART_DATA.map(
                (v, i) =>
                  `${40 + (i * 540) / 11},${180 - (v / 5) * 180}`
              ).join(" ")}
              fill="none"
              stroke={C.gold}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Data points */}
            {CHART_DATA.map((v, i) => (
              <circle
                key={i}
                cx={40 + (i * 540) / 11}
                cy={180 - (v / 5) * 180}
                r="3"
                fill={C.gold}
                stroke="#1A1A1A"
                strokeWidth="2"
              />
            ))}

            {/* X-axis labels */}
            {MONTHS.map((m, i) => (
              <text
                key={m}
                x={40 + (i * 540) / 11}
                y="196"
                fill={C.textMuted}
                fontSize="7"
                textAnchor="middle"
              >
                {m}
              </text>
            ))}
          </svg>
        </div>

        {/* Recent Onboarding */}
        <div
          style={{
            padding: "1.25rem",
            borderRadius: "12px",
            background: C.cardBg,
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "1rem",
            }}
          >
            <h3
              style={{
                fontWeight: 700,
                fontSize: "1.1rem",
                color: C.textPrimary,
              }}
            >
              Recent Onboarding
            </h3>
            <button
              style={{
                background: "none",
                border: "none",
                color: C.gold,
                fontSize: "0.75rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              View All
            </button>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.6rem",
            }}
          >
            {tenants.length > 0
              ? tenants.map((t, i) => {
                  const statuses = ["Completed", "In Progress", "Pending"];
                  const statusColors = [C.green, "#F59E0B", C.textMuted];
                  const si = i % 3;
                  return (
                    <div
                      key={t.id || i}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.75rem",
                        padding: "0.7rem",
                        borderRadius: "8px",
                        background: "rgba(255,255,255,0.02)",
                        border: `1px solid ${C.border}`,
                      }}
                    >
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "8px",
                          background: "#2A2A2A",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: C.textSecondary,
                          flexShrink: 0,
                        }}
                      >
                        <Building2 size={16} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p
                          style={{
                            fontWeight: 600,
                            fontSize: "0.85rem",
                            color: C.textPrimary,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {t.name}
                        </p>
                        <p
                          style={{
                            fontSize: "0.7rem",
                            color: C.textMuted,
                          }}
                        >
                          {t.custom_domain || t.slug || "—"}
                        </p>
                      </div>
                      <span
                        style={{
                          padding: "0.2rem 0.5rem",
                          borderRadius: "4px",
                          fontSize: "0.65rem",
                          fontWeight: 600,
                          color: statusColors[si],
                          background: `${statusColors[si]}15`,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {statuses[si]}
                      </span>
                    </div>
                  );
                })
              : (
                <p
                  style={{
                    color: C.textMuted,
                    fontSize: "0.85rem",
                    textAlign: "center",
                    padding: "2rem 0",
                  }}
                >
                  No recent onboarding activity.
                </p>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}
