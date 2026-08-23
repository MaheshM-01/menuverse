import { useEffect, useState } from "react";
import { crmApi } from "../../lib/api";

export default function CustomerCRMPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [vipFilter, setVipFilter] = useState<string | undefined>();
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [custData, statsData] = await Promise.all([
        crmApi.getCustomers(page, 20, vipFilter, search || undefined),
        crmApi.getStats(),
      ]);
      setCustomers(custData.customers || []);
      setTotalPages(custData.total_pages || 1);
      setStats(statsData);
    } catch (e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [page, vipFilter]);

  const handleSearch = () => { setPage(1); fetchData(); };

  const handleExport = async () => {
    const csv = await crmApi.exportCSV(vipFilter);
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "customers.csv";
    a.click();
  };

  return (
    <div style={{ padding: "2rem", maxWidth: "1400px", margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "2rem", fontWeight: 800, background: "linear-gradient(135deg, #10b981, #06b6d4)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            👤 Customer CRM
          </h1>
          <p style={{ color: "#94a3b8" }}>Guest intelligence, lifetime value tracking & VIP management</p>
        </div>
        <button onClick={handleExport} style={{ padding: "0.75rem 1.5rem", background: "linear-gradient(135deg, #10b981, #06b6d4)", border: "none", borderRadius: "12px", color: "white", fontWeight: 700, cursor: "pointer" }}>
          📥 Export CSV
        </button>
      </div>

      {/* Summary Stats */}
      {stats && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
          <SummaryCard icon="👥" label="Total Guests" value={stats.total_customers} color="#6366f1" />
          <SummaryCard icon="💰" label="Lifetime Revenue" value={`₹${Math.round(stats.total_lifetime_revenue).toLocaleString()}`} color="#10b981" />
          <SummaryCard icon="🧾" label="Avg Bill Value" value={`₹${stats.avg_bill_value}`} color="#f59e0b" />
          <SummaryCard icon="🔁" label="Avg Visits" value={stats.avg_visits_per_customer} color="#ec4899" />
        </div>
      )}

      {/* VIP Badges */}
      {stats?.segments && (
        <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1.5rem", flexWrap: "wrap" }}>
          <VIPBadge label="All" icon="📋" active={!vipFilter} onClick={() => { setVipFilter(undefined); setPage(1); }} count={stats.total_customers} />
          {Object.entries(stats.segments).map(([status, count]: [string, any]) => (
            <VIPBadge key={status} label={status} icon={getVIPIcon(status)} active={vipFilter === status} onClick={() => { setVipFilter(status); setPage(1); }} count={count} />
          ))}
        </div>
      )}

      {/* Search Bar */}
      <div style={{ display: "flex", gap: "0.75rem", marginBottom: "1.5rem" }}>
        <input
          type="text" placeholder="🔍 Search by name or phone..."
          value={search} onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          style={{ flex: 1, padding: "0.75rem 1rem", background: "rgba(15,23,42,0.6)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "12px", color: "white", fontSize: "0.875rem", outline: "none" }}
        />
        <button onClick={handleSearch} style={{ padding: "0.75rem 1.5rem", background: "#6366f1", border: "none", borderRadius: "12px", color: "white", fontWeight: 700, cursor: "pointer" }}>Search</button>
      </div>

      {/* Customer Table */}
      <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
              {["Guest", "Phone", "Visits", "Total Spend", "Avg Bill", "VIP Status", "Favorite", "Last Visit"].map(h => (
                <th key={h} style={{ padding: "1rem", textAlign: "left", fontSize: "0.75rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} style={{ padding: "3rem", textAlign: "center", color: "#64748b" }}>Loading...</td></tr>
            ) : customers.length === 0 ? (
              <tr><td colSpan={8} style={{ padding: "3rem", textAlign: "center", color: "#64748b" }}>📭 No customers found</td></tr>
            ) : (
              customers.map((c, i) => (
                <tr key={i} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)", transition: "background 0.2s" }} onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(99,102,241,0.05)")} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                  <td style={{ padding: "0.875rem 1rem", fontWeight: 600 }}>{c.name}</td>
                  <td style={{ padding: "0.875rem 1rem", color: "#94a3b8" }}>{c.phone || "—"}</td>
                  <td style={{ padding: "0.875rem 1rem" }}>{c.total_visits}</td>
                  <td style={{ padding: "0.875rem 1rem", fontWeight: 700, color: "#10b981" }}>₹{Math.round(c.total_spend).toLocaleString()}</td>
                  <td style={{ padding: "0.875rem 1rem" }}>₹{Math.round(c.avg_bill_value)}</td>
                  <td style={{ padding: "0.875rem 1rem" }}><VIPTag status={c.vip_status} /></td>
                  <td style={{ padding: "0.875rem 1rem", color: "#94a3b8", fontSize: "0.875rem" }}>{c.favorite_dish || "—"}</td>
                  <td style={{ padding: "0.875rem 1rem", color: "#64748b", fontSize: "0.8rem" }}>{c.last_visit ? new Date(c.last_visit).toLocaleDateString() : "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div style={{ display: "flex", justifyContent: "center", gap: "0.5rem", marginTop: "1.5rem" }}>
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} style={{ padding: "0.5rem 1rem", background: "rgba(99,102,241,0.2)", border: "none", borderRadius: "8px", color: "white", cursor: page > 1 ? "pointer" : "not-allowed", opacity: page > 1 ? 1 : 0.5 }}>← Prev</button>
          <span style={{ padding: "0.5rem 1rem", color: "#94a3b8" }}>Page {page} of {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} style={{ padding: "0.5rem 1rem", background: "rgba(99,102,241,0.2)", border: "none", borderRadius: "8px", color: "white", cursor: page < totalPages ? "pointer" : "not-allowed", opacity: page < totalPages ? 1 : 0.5 }}>Next →</button>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ icon, label, value, color }: { icon: string; label: string; value: string | number; color: string }) {
  return (
    <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.25rem", textAlign: "center" }}>
      <div style={{ fontSize: "1.5rem", marginBottom: "0.5rem" }}>{icon}</div>
      <div style={{ fontSize: "1.75rem", fontWeight: 900, color }}>{value}</div>
      <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "0.25rem" }}>{label}</div>
    </div>
  );
}

function VIPBadge({ label, icon, active, onClick, count }: { label: string; icon: string; active: boolean; onClick: () => void; count: number }) {
  return (
    <button onClick={onClick} style={{ padding: "0.5rem 1rem", background: active ? "rgba(99,102,241,0.3)" : "rgba(15,23,42,0.4)", border: active ? "1px solid #6366f1" : "1px solid rgba(255,255,255,0.08)", borderRadius: "20px", color: "white", cursor: "pointer", display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.85rem", transition: "all 0.2s" }}>
      {icon} {label} <span style={{ background: "rgba(255,255,255,0.1)", padding: "0.1rem 0.4rem", borderRadius: "8px", fontSize: "0.75rem" }}>{count}</span>
    </button>
  );
}

function VIPTag({ status }: { status: string }) {
  const config: Record<string, { bg: string; color: string; icon: string }> = {
    CHAMPION: { bg: "rgba(245,158,11,0.2)", color: "#f59e0b", icon: "👑" },
    VIP: { bg: "rgba(168,85,247,0.2)", color: "#a855f7", icon: "💎" },
    REGULAR: { bg: "rgba(59,130,246,0.2)", color: "#3b82f6", icon: "🔄" },
    NEW: { bg: "rgba(100,116,139,0.2)", color: "#94a3b8", icon: "🆕" },
  };
  const c = config[status] || config.NEW;
  return <span style={{ padding: "0.25rem 0.75rem", borderRadius: "12px", background: c.bg, color: c.color, fontSize: "0.8rem", fontWeight: 700 }}>{c.icon} {status}</span>;
}

function getVIPIcon(status: string) {
  switch (status) { case "CHAMPION": return "👑"; case "VIP": return "💎"; case "REGULAR": return "🔄"; default: return "🆕"; }
}
