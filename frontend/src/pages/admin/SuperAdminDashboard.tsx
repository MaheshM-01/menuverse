import { useEffect, useState } from "react";
import { superAdminApi, getApiHost } from "../../lib/api";

export default function SuperAdminDashboard() {
  const [metrics, setMetrics] = useState<any>(null);
  const [tenants, setTenants] = useState<any[]>([]);
  const [aiHealth, setAiHealth] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string | undefined>();

  // Add Tenant Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTenant, setNewTenant] = useState({
    name: "", num_tables: 10, plan_tier: "starter",
    owner_username: "admin", owner_password: "admin123",
    merchant_upi_id: "", service_charge_pct: 5.0,
  });
  const [onboarding, setOnboarding] = useState(false);
  const [onboardResult, setOnboardResult] = useState<any>(null);

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      superAdminApi.getMetrics(),
      superAdminApi.getTenants(1, statusFilter, search || undefined),
      superAdminApi.getAIHealth(),
    ]).then(([m, t, a]) => {
      setMetrics(m);
      setTenants(t.tenants || []);
      setAiHealth(a);
    }).catch(console.error).finally(() => setLoading(false));
  };

  useEffect(() => { fetchData(); }, [statusFilter]);

  const handleSuspend = async (id: string) => {
    if (!confirm("Are you sure you want to suspend this tenant?")) return;
    await superAdminApi.suspendTenant(id);
    fetchData();
  };

  const handleReactivate = async (id: string) => {
    await superAdminApi.reactivateTenant(id);
    fetchData();
  };

  const handleOnboard = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTenant.name.trim()) return;
    setOnboarding(true);
    try {
      const res = await fetch(`${getApiHost()}/api/v1/tenants/onboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newTenant,
          merchant_upi_id: newTenant.merchant_upi_id || null,
        }),
      }).then(r => r.json());
      setOnboardResult(res.tenant);
      fetchData();
    } catch (err) { console.error(err); }
    setOnboarding(false);
  };

  if (loading) return <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}><div className="spinner" /></div>;

  return (
    <div style={{ padding: "2rem", maxWidth: "1400px", margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "2.5rem", fontWeight: 900, background: "linear-gradient(135deg, #f59e0b, #ef4444)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            👑 CEO Command Center
          </h1>
          <p style={{ color: "#94a3b8" }}>Platform-wide metrics, tenant management & AI health monitoring</p>
        </div>
        <button
          onClick={() => { setShowAddForm(!showAddForm); setOnboardResult(null); }}
          style={{ padding: "0.75rem 1.5rem", background: "linear-gradient(135deg, #6366f1, #8b5cf6)", border: "none", borderRadius: "12px", color: "white", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "0.5rem", boxShadow: "0 4px 14px rgba(99,102,241,0.4)" }}
        >
          ➕ Onboard New Restaurant
        </button>
      </div>

      {/* Onboard Form Modal / Card */}
      {showAddForm && (
        <div style={{ background: "rgba(15,23,42,0.8)", backdropFilter: "blur(20px)", border: "1px solid rgba(99,102,241,0.3)", borderRadius: "20px", padding: "1.5rem", marginBottom: "2rem" }}>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1rem", color: "#6366f1" }}>🏢 Onboard New Restaurant Tenant</h2>
          <form onSubmit={handleOnboard} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Restaurant Name *</label>
              <input
                type="text" placeholder="e.g. Spicy Bites Fine Dining" required
                value={newTenant.name} onChange={e => setNewTenant({ ...newTenant, name: e.target.value })}
                style={{ width: "100%", padding: "0.6rem 0.8rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white", outline: "none" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Number of Tables</label>
              <input
                type="number" min={1} max={100}
                value={newTenant.num_tables} onChange={e => setNewTenant({ ...newTenant, num_tables: parseInt(e.target.value) || 10 })}
                style={{ width: "100%", padding: "0.6rem 0.8rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white", outline: "none" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Subscription Plan Tier</label>
              <select
                value={newTenant.plan_tier} onChange={e => setNewTenant({ ...newTenant, plan_tier: e.target.value })}
                style={{ width: "100%", padding: "0.6rem 0.8rem", background: "rgba(15,23,42,0.9)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white", outline: "none" }}
              >
                <option value="starter">Starter ($79/mo)</option>
                <option value="professional">Professional ($199/mo)</option>
                <option value="enterprise">Enterprise ($499/mo)</option>
              </select>
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Merchant UPI ID (Optional)</label>
              <input
                type="text" placeholder="e.g. spicybites@upi"
                value={newTenant.merchant_upi_id} onChange={e => setNewTenant({ ...newTenant, merchant_upi_id: e.target.value })}
                style={{ width: "100%", padding: "0.6rem 0.8rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white", outline: "none" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Owner Username</label>
              <input
                type="text" required
                value={newTenant.owner_username} onChange={e => setNewTenant({ ...newTenant, owner_username: e.target.value })}
                style={{ width: "100%", padding: "0.6rem 0.8rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white", outline: "none" }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Owner Password</label>
              <input
                type="password" required
                value={newTenant.owner_password} onChange={e => setNewTenant({ ...newTenant, owner_password: e.target.value })}
                style={{ width: "100%", padding: "0.6rem 0.8rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white", outline: "none" }}
              />
            </div>

            <div style={{ gridColumn: "1 / -1", display: "flex", justifyContent: "flex-end", gap: "0.75rem", marginTop: "0.5rem" }}>
              <button
                type="button" onClick={() => setShowAddForm(false)}
                style={{ padding: "0.6rem 1.25rem", background: "transparent", border: "1px solid rgba(255,255,255,0.2)", borderRadius: "8px", color: "#94a3b8", cursor: "pointer" }}
              >
                Cancel
              </button>
              <button
                type="submit" disabled={onboarding}
                style={{ padding: "0.6rem 1.5rem", background: "#10b981", border: "none", borderRadius: "8px", color: "white", fontWeight: 700, cursor: "pointer" }}
              >
                {onboarding ? "Creating Tenant & QRs..." : "✨ Complete Onboarding"}
              </button>
            </div>
          </form>

          {/* Result with generated QR URLs */}
          {onboardResult && (
            <div style={{ marginTop: "1.5rem", padding: "1rem", borderRadius: "12px", background: "rgba(16,185,129,0.1)", border: "1px solid #10b981" }}>
              <h3 style={{ fontWeight: 700, color: "#10b981", marginBottom: "0.5rem" }}>🎉 Tenant '{onboardResult.name}' Successfully Onboarded!</h3>
              <p style={{ fontSize: "0.85rem", color: "#94a3b8", marginBottom: "0.75rem" }}>
                Slug: <strong style={{ color: "#6366f1" }}>{onboardResult.slug}</strong> • Generated {onboardResult.num_tables} Table QR Codes.
              </p>
              <div style={{ maxHeight: "150px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                {onboardResult.qr_codes?.map((qr: any, idx: number) => (
                  <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.8rem", padding: "0.4rem 0.6rem", background: "rgba(0,0,0,0.3)", borderRadius: "6px" }}>
                    <span>📌 {qr.table_label}</span>
                    <a href={qr.qr_url} target="_blank" rel="noreferrer" style={{ color: "#3b82f6", fontFamily: "monospace" }}>
                      {qr.qr_url}
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Revenue Metrics */}
      {metrics && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
            <MetricCard icon="💰" label="Monthly Recurring Revenue" value={`$${metrics.mrr.toLocaleString()}`} color="#10b981" />
            <MetricCard icon="📊" label="Annual Run Rate" value={`$${metrics.arr.toLocaleString()}`} color="#6366f1" />
            <MetricCard icon="🏢" label="Active Tenants" value={metrics.active_tenants} color="#3b82f6" />
            <MetricCard icon="🧪" label="Free Trials" value={metrics.trialing_tenants} color="#f59e0b" />
            <MetricCard icon="📈" label="Trial → Paid" value={`${metrics.trial_conversion_pct}%`} color="#8b5cf6" />
            <MetricCard icon="📉" label="Monthly Churn" value={`${metrics.churn_rate_pct}%`} color="#ef4444" />
          </div>

          {/* Plan Breakdown */}
          {metrics.plan_breakdown && Object.keys(metrics.plan_breakdown).length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "1rem", marginBottom: "2rem" }}>
              {Object.entries(metrics.plan_breakdown).map(([tier, info]: [string, any]) => (
                <div key={tier} style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.25rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                    <span style={{ fontWeight: 700, textTransform: "capitalize" }}>{getPlanIcon(tier)} {tier}</span>
                    <span style={{ color: "#10b981", fontWeight: 700 }}>${info.price}/mo</span>
                  </div>
                  <div style={{ fontSize: "2rem", fontWeight: 900, color: "#6366f1" }}>{info.count}</div>
                  <div style={{ color: "#64748b", fontSize: "0.8rem" }}>tenants → ${info.revenue.toLocaleString()}/mo</div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* AI Health */}
      {aiHealth && (
        <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.5rem", marginBottom: "2rem" }}>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1rem" }}>🤖 AI 3D Generation Health</h2>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "1rem" }}>
            <MiniMetric label="Total 3D Models" value={aiHealth.total_3d_models_generated} />
            <MiniMetric label="AR Interactions" value={aiHealth.total_ar_interactions} />
            <MiniMetric label="TripoSR Status" value={aiHealth.triposr_status === "healthy" ? "✅ Healthy" : "⚠️ Degraded"} />
            <MiniMetric label="Avg Gen Time" value={`${aiHealth.avg_generation_time_sec}s`} />
            <MiniMetric label="Cost / Render" value={`$${aiHealth.estimated_cost_per_render_usd}`} />
          </div>
        </div>
      )}

      {/* Tenant Directory */}
      <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.75rem" }}>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 700 }}>🏢 Tenant Directory</h2>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            {["all", "active", "trialing", "suspended", "cancelled"].map(s => (
              <button key={s} onClick={() => setStatusFilter(s === "all" ? undefined : s)}
                style={{ padding: "0.4rem 0.8rem", borderRadius: "8px", border: statusFilter === s || (!statusFilter && s === "all") ? "1px solid #6366f1" : "1px solid rgba(255,255,255,0.08)", background: statusFilter === s || (!statusFilter && s === "all") ? "rgba(99,102,241,0.2)" : "transparent", color: "white", fontSize: "0.8rem", cursor: "pointer", textTransform: "capitalize" }}>
                {s}
              </button>
            ))}
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
              {["Restaurant", "Slug", "Plan", "Status", "Created", "Actions"].map(h => (
                <th key={h} style={{ padding: "0.75rem 1rem", textAlign: "left", fontSize: "0.75rem", fontWeight: 600, color: "#64748b", textTransform: "uppercase" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {tenants.length === 0 ? (
              <tr><td colSpan={6} style={{ padding: "3rem", textAlign: "center", color: "#64748b" }}>📭 No tenants found</td></tr>
            ) : (
              tenants.map((t, i) => (
                <tr key={i} style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                  <td style={{ padding: "0.75rem 1rem", fontWeight: 600 }}>{t.name}</td>
                  <td style={{ padding: "0.75rem 1rem", color: "#6366f1", fontFamily: "monospace", fontSize: "0.85rem" }}>{t.slug}</td>
                  <td style={{ padding: "0.75rem 1rem" }}><PlanBadge tier={t.plan_tier} /></td>
                  <td style={{ padding: "0.75rem 1rem" }}><StatusBadge status={t.subscription_status} /></td>
                  <td style={{ padding: "0.75rem 1rem", color: "#64748b", fontSize: "0.8rem" }}>{t.created_at ? new Date(t.created_at).toLocaleDateString() : "—"}</td>
                  <td style={{ padding: "0.75rem 1rem" }}>
                    {t.subscription_status === "suspended" ? (
                      <button onClick={() => handleReactivate(t.id)} style={{ padding: "0.3rem 0.75rem", background: "#10b981", border: "none", borderRadius: "6px", color: "white", fontSize: "0.75rem", cursor: "pointer" }}>Reactivate</button>
                    ) : (
                      <button onClick={() => handleSuspend(t.id)} style={{ padding: "0.3rem 0.75rem", background: "#ef4444", border: "none", borderRadius: "6px", color: "white", fontSize: "0.75rem", cursor: "pointer" }}>Suspend</button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MetricCard({ icon, label, value, color }: { icon: string; label: string; value: string | number; color: string }) {
  return (
    <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.25rem" }}>
      <div style={{ fontSize: "1.25rem", marginBottom: "0.5rem" }}>{icon}</div>
      <div style={{ fontSize: "2rem", fontWeight: 900, color }}>{value}</div>
      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{label}</div>
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div style={{ textAlign: "center", padding: "0.75rem", background: "rgba(99,102,241,0.05)", borderRadius: "12px" }}>
      <div style={{ fontWeight: 700, fontSize: "1.25rem" }}>{value}</div>
      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{label}</div>
    </div>
  );
}

function PlanBadge({ tier }: { tier: string }) {
  const colors: Record<string, string> = { starter: "#64748b", professional: "#6366f1", enterprise: "#f59e0b" };
  return <span style={{ padding: "0.2rem 0.6rem", borderRadius: "6px", background: `${colors[tier] || "#64748b"}22`, color: colors[tier] || "#64748b", fontSize: "0.75rem", fontWeight: 700, textTransform: "capitalize" }}>{getPlanIcon(tier)} {tier}</span>;
}

function StatusBadge({ status }: { status: string }) {
  const config: Record<string, { bg: string; color: string }> = {
    active: { bg: "rgba(16,185,129,0.2)", color: "#10b981" },
    trialing: { bg: "rgba(245,158,11,0.2)", color: "#f59e0b" },
    suspended: { bg: "rgba(239,68,68,0.2)", color: "#ef4444" },
    cancelled: { bg: "rgba(100,116,139,0.2)", color: "#94a3b8" },
    past_due: { bg: "rgba(239,68,68,0.2)", color: "#ef4444" },
  };
  const c = config[status] || config.cancelled;
  return <span style={{ padding: "0.2rem 0.6rem", borderRadius: "6px", background: c.bg, color: c.color, fontSize: "0.75rem", fontWeight: 700, textTransform: "capitalize" }}>{status}</span>;
}

function getPlanIcon(tier: string) {
  switch (tier) { case "starter": return "🥉"; case "professional": return "🥈"; case "enterprise": return "🥇"; default: return "📋"; }
}
