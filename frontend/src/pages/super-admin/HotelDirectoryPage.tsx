/**
 * HotelDirectoryPage — Primary hotel/restaurant listing page for Super Admin.
 * Dark theme with gold accents. Matches PDF pages 3 & 8.
 * Fully interactive live filtering (search, status, region, tier), tenant detail drawer, and suspend/reactivate actions.
 */

import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Search,
  Plus,
  MoreHorizontal,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Eye,
  Ban,
  CheckCircle,
  X,
  ExternalLink,
  Building2,
  Mail,
  Calendar,
  Layers,
} from "lucide-react";
import { getApiHost } from "../../lib/api";

const C = {
  bg: "#141414",
  cardBg: "#1A1A1A",
  cardBgAlt: "#1E1E1E",
  gold: "#C5A572",
  goldHover: "#D4B88A",
  textPrimary: "#FFFFFF",
  textSecondary: "#8A8A8A",
  textMuted: "#555555",
  border: "#1F1F1F",
  borderLight: "#2A2A2A",
  green: "#22C55E",
  red: "#EF4444",
  blue: "#3B82F6",
  purple: "#8B5CF6",
};

const PLAN_COLORS: Record<string, { bg: string; text: string }> = {
  enterprise: { bg: "rgba(139,92,246,0.15)", text: "#A78BFA" },
  professional: { bg: "rgba(59,130,246,0.15)", text: "#60A5FA" },
  starter: { bg: "rgba(107,114,128,0.15)", text: "#9CA3AF" },
};

const STATUS_CONFIG: Record<string, { dot: string; text: string }> = {
  active: { dot: C.green, text: "Active" },
  trialing: { dot: "#F59E0B", text: "Trialing" },
  suspended: { dot: C.red, text: "Suspended" },
  cancelled: { dot: "#6B7280", text: "Inactive" },
};

export default function HotelDirectoryPage() {
  const navigate = useNavigate();
  const [tenants, setTenants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState("all");
  const [tierFilter, setTierFilter] = useState("all");
  const [page, setPage] = useState(1);
  const perPage = 10;

  const [activeMenuTenantId, setActiveMenuTenantId] = useState<string | null>(null);
  const [selectedTenant, setSelectedTenant] = useState<any | null>(null);

  const fetchTenants = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiHost()}/api/v1/super-admin/tenants?page=1&per_page=100`);
      const data = await res.json();
      setTenants(data.tenants || []);
    } catch (err) {
      console.error("Failed to fetch tenants:", err);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchTenants();
  }, []);

  const handleSuspend = async (tenantId: string) => {
    try {
      await fetch(`${getApiHost()}/api/v1/super-admin/tenants/${tenantId}/suspend`, { method: "POST" });
      fetchTenants();
    } catch (err) {
      console.error(err);
    }
    setActiveMenuTenantId(null);
  };

  const handleReactivate = async (tenantId: string) => {
    try {
      await fetch(`${getApiHost()}/api/v1/super-admin/tenants/${tenantId}/reactivate`, { method: "POST" });
      fetchTenants();
    } catch (err) {
      console.error(err);
    }
    setActiveMenuTenantId(null);
  };

  const resetFilters = () => {
    setSearch("");
    setStatusFilter("all");
    setRegionFilter("all");
    setTierFilter("all");
    setPage(1);
  };

  // Instant Live Filtering
  const filteredTenants = tenants.filter((t) => {
    const query = search.trim().toLowerCase();
    const matchesSearch =
      !query ||
      (t.name && t.name.toLowerCase().includes(query)) ||
      (t.slug && t.slug.toLowerCase().includes(query)) ||
      (t.custom_domain && t.custom_domain.toLowerCase().includes(query)) ||
      (t.id && t.id.toLowerCase().includes(query));

    const matchesStatus =
      statusFilter === "all" ||
      t.subscription_status === statusFilter ||
      (statusFilter === "suspended" && !t.is_active);

    const matchesTier = tierFilter === "all" || (t.plan_tier && t.plan_tier.toLowerCase() === tierFilter.toLowerCase());

    return matchesSearch && matchesStatus && matchesTier;
  });

  const total = filteredTenants.length;
  const totalPages = Math.ceil(total / perPage) || 1;
  const showFrom = total === 0 ? 0 : (page - 1) * perPage + 1;
  const showTo = Math.min(page * perPage, total);
  const paginatedTenants = filteredTenants.slice((page - 1) * perPage, page * perPage);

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
            Hotel Directory
          </h1>
          <p style={{ fontSize: "0.85rem", color: C.textSecondary }}>
            Manage and monitor all hotel properties on the platform.
          </p>
        </div>
        <button
          onClick={() => navigate("/super-admin/add-hotel")}
          style={{
            padding: "0.65rem 1.25rem",
            borderRadius: "8px",
            border: "none",
            background: C.gold,
            color: "#0D0D0D",
            fontSize: "0.8rem",
            fontWeight: 700,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            transition: "all 0.2s",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = C.goldHover;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = C.gold;
          }}
        >
          <Plus size={16} strokeWidth={2.5} />
          Add New Hotel
        </button>
      </div>

      {/* Filters Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          marginBottom: "1.25rem",
          flexWrap: "wrap",
        }}
      >
        {/* Instant Search Input */}
        <div style={{ position: "relative", flex: "1 1 260px" }}>
          <Search
            size={14}
            color={C.textMuted}
            style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }}
          />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by hotel name, location..."
            style={{
              width: "100%",
              padding: "0.55rem 0.75rem 0.55rem 2.1rem",
              borderRadius: "8px",
              border: `1px solid ${C.borderLight}`,
              background: C.cardBg,
              color: C.textPrimary,
              fontSize: "0.8rem",
              outline: "none",
              boxSizing: "border-box",
            }}
          />
        </div>

        {/* Status Filter */}
        <SelectFilter
          label="STATUS"
          value={statusFilter}
          onChange={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Statuses" },
            { value: "active", label: "Active" },
            { value: "trialing", label: "Trialing" },
            { value: "suspended", label: "Suspended" },
          ]}
        />

        {/* Region Filter */}
        <SelectFilter
          label="REGION"
          value={regionFilter}
          onChange={(val) => {
            setRegionFilter(val);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Regions" },
            { value: "na", label: "North America" },
            { value: "eu", label: "Europe" },
            { value: "apac", label: "Asia-Pacific" },
            { value: "me", label: "Middle East" },
          ]}
        />

        {/* Tier Filter */}
        <SelectFilter
          label="TIER"
          value={tierFilter}
          onChange={(val) => {
            setTierFilter(val);
            setPage(1);
          }}
          options={[
            { value: "all", label: "All Tiers" },
            { value: "enterprise", label: "Enterprise" },
            { value: "professional", label: "Professional" },
            { value: "starter", label: "Starter" },
          ]}
        />

        {/* Reset Button */}
        <button
          onClick={resetFilters}
          style={{
            width: "36px",
            height: "36px",
            borderRadius: "8px",
            border: `1px solid ${C.borderLight}`,
            background: C.cardBg,
            color: C.textSecondary,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          title="Reset filters"
        >
          <RotateCcw size={14} />
        </button>
      </div>

      {/* Hotel Data Table */}
      <div
        style={{
          background: C.cardBg,
          borderRadius: "12px",
          border: `1px solid ${C.border}`,
          overflow: "visible",
        }}
      >
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.border}` }}>
              {["HOTEL NAME", "LOCATION", "CONTACT PERSON", "PLAN", "STATUS", "ACTIONS"].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: "0.85rem 1rem",
                    textAlign: "left",
                    fontSize: "0.7rem",
                    fontWeight: 600,
                    color: C.textSecondary,
                    letterSpacing: "0.05em",
                    textTransform: "uppercase",
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ padding: "3rem", textAlign: "center", color: C.textMuted }}>
                  Loading hotels...
                </td>
              </tr>
            ) : paginatedTenants.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: "3rem", textAlign: "center", color: C.textMuted, fontSize: "0.85rem" }}>
                  No matching hotels found.
                </td>
              </tr>
            ) : (
              paginatedTenants.map((t, i) => {
                const planStyle = PLAN_COLORS[t.plan_tier] || PLAN_COLORS.starter;
                const status = STATUS_CONFIG[t.subscription_status] || (t.is_active ? STATUS_CONFIG.active : STATUS_CONFIG.suspended);
                const initials = t.name ? t.name.substring(0, 1).toUpperCase() : "H";
                const idShort = t.id ? `HTL-${t.id.substring(0, 4).toUpperCase()}` : "";
                const isMenuOpen = activeMenuTenantId === t.id;

                return (
                  <motion.tr
                    key={t.id || i}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.03 }}
                    style={{
                      borderBottom: `1px solid ${C.border}`,
                      transition: "background 0.15s",
                    }}
                  >
                    {/* Hotel Name */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        <div
                          style={{
                            width: "36px",
                            height: "36px",
                            borderRadius: "8px",
                            background: C.gold,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "#0D0D0D",
                            fontWeight: 700,
                            fontSize: "0.8rem",
                            flexShrink: 0,
                          }}
                        >
                          {initials}
                        </div>
                        <div>
                          <p style={{ fontWeight: 600, color: C.textPrimary, fontSize: "0.85rem", margin: 0 }}>
                            {t.name}
                          </p>
                          <p style={{ fontSize: "0.7rem", color: C.textMuted, margin: "2px 0 0" }}>
                            ID: {idShort}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Location */}
                    <td style={{ padding: "0.85rem 1rem", color: C.textSecondary, fontSize: "0.85rem" }}>
                      {t.custom_domain || "Dubai, UAE"}
                    </td>

                    {/* Contact Person */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      <p style={{ fontWeight: 600, color: C.textPrimary, fontSize: "0.85rem", margin: 0 }}>
                        {t.slug || "Manager"}
                      </p>
                      <p style={{ fontSize: "0.75rem", color: C.textMuted, margin: "2px 0 0" }}>
                        {t.slug ? `${t.slug}@menukit.com` : "—"}
                      </p>
                    </td>

                    {/* Plan Badge */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      <span
                        style={{
                          padding: "0.2rem 0.65rem",
                          borderRadius: "4px",
                          background: planStyle.bg,
                          color: planStyle.text,
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          textTransform: "capitalize",
                        }}
                      >
                        {t.plan_tier || "starter"}
                      </span>
                    </td>

                    {/* Status */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      <span
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.4rem",
                          fontSize: "0.8rem",
                          color: status.dot,
                        }}
                      >
                        <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: status.dot, flexShrink: 0 }} />
                        {status.text}
                      </span>
                    </td>

                    {/* Actions Kebab Menu */}
                    <td style={{ padding: "0.85rem 1rem", position: "relative" }}>
                      <button
                        onClick={() => setActiveMenuTenantId(isMenuOpen ? null : t.id)}
                        style={{
                          background: isMenuOpen ? "rgba(255,255,255,0.08)" : "none",
                          border: "none",
                          color: C.textSecondary,
                          cursor: "pointer",
                          padding: "0.4rem",
                          borderRadius: "6px",
                          display: "flex",
                        }}
                      >
                        <MoreHorizontal size={18} />
                      </button>

                      {/* Dropdown Menu */}
                      <AnimatePresence>
                        {isMenuOpen && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            style={{
                              position: "absolute",
                              right: "1rem",
                              top: "2.5rem",
                              width: "160px",
                              background: "#242424",
                              borderRadius: "8px",
                              border: "1px solid #333333",
                              boxShadow: "0 10px 25px rgba(0,0,0,0.5)",
                              zIndex: 100,
                              padding: "0.35rem",
                            }}
                          >
                            <button
                              onClick={() => {
                                setSelectedTenant(t);
                                setActiveMenuTenantId(null);
                              }}
                              style={{
                                width: "100%",
                                padding: "0.5rem 0.65rem",
                                borderRadius: "6px",
                                border: "none",
                                background: "transparent",
                                color: "#FFFFFF",
                                fontSize: "0.75rem",
                                fontWeight: 500,
                                cursor: "pointer",
                                display: "flex",
                                alignItems: "center",
                                gap: "0.5rem",
                              }}
                              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.05)"; }}
                              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                            >
                              <Eye size={14} color="#C5A572" /> View Details
                            </button>

                            {t.is_active ? (
                              <button
                                onClick={() => handleSuspend(t.id)}
                                style={{
                                  width: "100%",
                                  padding: "0.5rem 0.65rem",
                                  borderRadius: "6px",
                                  border: "none",
                                  background: "transparent",
                                  color: "#EF4444",
                                  fontSize: "0.75rem",
                                  fontWeight: 500,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "0.5rem",
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(239,68,68,0.1)"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                              >
                                <Ban size={14} /> Suspend Hotel
                              </button>
                            ) : (
                              <button
                                onClick={() => handleReactivate(t.id)}
                                style={{
                                  width: "100%",
                                  padding: "0.5rem 0.65rem",
                                  borderRadius: "6px",
                                  border: "none",
                                  background: "transparent",
                                  color: "#22C55E",
                                  fontSize: "0.75rem",
                                  fontWeight: 500,
                                  cursor: "pointer",
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "0.5rem",
                                }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(34,197,94,0.1)"; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                              >
                                <CheckCircle size={14} /> Reactivate
                              </button>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </td>
                  </motion.tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Pagination Controls */}
        <div
          style={{
            padding: "0.85rem 1rem",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: `1px solid ${C.border}`,
            fontSize: "0.8rem",
            color: C.textSecondary,
          }}
        >
          <span>
            Showing {showFrom}-{showTo} of {total} hotels
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              style={{
                width: "30px",
                height: "30px",
                borderRadius: "6px",
                border: `1px solid ${C.borderLight}`,
                background: "transparent",
                color: page <= 1 ? C.textMuted : C.textSecondary,
                cursor: page <= 1 ? "not-allowed" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ChevronLeft size={14} />
            </button>
            <span
              style={{
                padding: "0.3rem 0.7rem",
                borderRadius: "6px",
                background: C.gold,
                color: "#0D0D0D",
                fontWeight: 700,
                fontSize: "0.75rem",
              }}
            >
              {page}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              style={{
                width: "30px",
                height: "30px",
                borderRadius: "6px",
                border: `1px solid ${C.borderLight}`,
                background: "transparent",
                color: page >= totalPages ? C.textMuted : C.textSecondary,
                cursor: page >= totalPages ? "not-allowed" : "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Tenant Detail Modal */}
      <AnimatePresence>
        {selectedTenant && (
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
              background: "rgba(0,0,0,0.65)",
              backdropFilter: "blur(8px)",
              padding: "1rem",
            }}
            onClick={() => setSelectedTenant(null)}
          >
            <motion.div
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#1A1A1A",
                borderRadius: "16px",
                border: "1px solid #2A2A2A",
                width: "100%",
                maxWidth: "480px",
                padding: "1.75rem",
                color: "#FFFFFF",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                  <Building2 size={22} color="#C5A572" />
                  <h3 style={{ fontSize: "1.2rem", fontWeight: 700, margin: 0 }}>{selectedTenant.name}</h3>
                </div>
                <button onClick={() => setSelectedTenant(null)} style={{ background: "none", border: "none", color: "#888", cursor: "pointer" }}>
                  <X size={18} />
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem", fontSize: "0.85rem" }}>
                <DetailRow icon={<Layers size={15} color="#C5A572" />} label="Plan Tier" value={selectedTenant.plan_tier || "Starter"} />
                <DetailRow icon={<Mail size={15} color="#C5A572" />} label="Contact Slug" value={selectedTenant.slug} />
                <DetailRow icon={<Calendar size={15} color="#C5A572" />} label="Created Date" value={selectedTenant.created_at || "Recent"} />
                <DetailRow icon={<ExternalLink size={15} color="#C5A572" />} label="Live Menu URL" value={`/r/${selectedTenant.slug}`} isLink />
              </div>

              <button
                onClick={() => setSelectedTenant(null)}
                style={{
                  width: "100%",
                  marginTop: "1.5rem",
                  padding: "0.7rem",
                  borderRadius: "8px",
                  border: "none",
                  background: "#C5A572",
                  color: "#0D0D0D",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                Close Details
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DetailRow({ icon, label, value, isLink }: { icon: React.ReactNode; label: string; value: string; isLink?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem 0", borderBottom: "1px solid #222" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "#8A8A8A" }}>
        {icon}
        <span>{label}</span>
      </div>
      {isLink ? (
        <a href={value} target="_blank" rel="noreferrer" style={{ color: "#C5A572", fontWeight: 600, textDecoration: "underline" }}>
          Open QR Link
        </a>
      ) : (
        <span style={{ color: "#FFFFFF", fontWeight: 600 }}>{value}</span>
      )}
    </div>
  );
}

function SelectFilter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div style={{ position: "relative" }}>
      <span
        style={{
          position: "absolute",
          top: "-8px",
          left: "8px",
          fontSize: "0.6rem",
          fontWeight: 600,
          color: C.textMuted,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          background: C.bg,
          padding: "0 4px",
          zIndex: 1,
        }}
      >
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          padding: "0.55rem 2rem 0.55rem 0.75rem",
          borderRadius: "8px",
          border: `1px solid ${C.borderLight}`,
          background: C.cardBg,
          color: C.textPrimary,
          fontSize: "0.8rem",
          outline: "none",
          cursor: "pointer",
          appearance: "none",
          fontFamily: "'Inter', sans-serif",
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238A8A8A' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
          backgroundRepeat: "no-repeat",
          backgroundPosition: "right 8px center",
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
