import { useEffect, useState } from "react";
import { analyticsApi } from "../../lib/api";

export default function AnalyticsDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    analyticsApi.getDashboard().then(setData).catch(console.error).finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "100vh" }}><div className="spinner" /></div>;

  return (
    <div style={{ padding: "2rem", maxWidth: "1400px", margin: "0 auto" }}>
      <h1 style={{ fontSize: "2rem", fontWeight: 800, marginBottom: "0.5rem", background: "linear-gradient(135deg, #6366f1, #8b5cf6)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
        📊 AI Analytics Dashboard
      </h1>
      <p style={{ color: "#94a3b8", marginBottom: "2rem" }}>AI-powered insights to maximize your restaurant's profitability</p>

      {/* Peak Hours */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "1.5rem", marginBottom: "2rem" }}>
        <StatCard icon="📈" title="Peak Rush Hours" color="#6366f1">
          {data?.demand?.peak_hours?.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {data.demand.peak_hours.slice(0, 3).map((p: any, i: number) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem", borderRadius: "8px", background: "rgba(99,102,241,0.1)" }}>
                  <span>{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][p.day_of_week]} {p.hour}:00</span>
                  <span style={{ fontWeight: 700, color: "#6366f1" }}>{p.avg_orders} orders/hr</span>
                </div>
              ))}
            </div>
          ) : <EmptyState text="Order more to see peak hours" />}
        </StatCard>

        <StatCard icon="🎨" title="3D/AR Conversion" color="#ec4899">
          <div style={{ textAlign: "center", padding: "1rem" }}>
            <div style={{ fontSize: "3rem", fontWeight: 900, color: "#ec4899" }}>
              {data?.ar_conversion?.overall_conversion_rate_pct || 0}%
            </div>
            <div style={{ color: "#94a3b8", fontSize: "0.875rem" }}>View-to-Order Rate</div>
            <div style={{ marginTop: "0.75rem", display: "flex", justifyContent: "center", gap: "1.5rem" }}>
              <MiniStat label="3D Views" value={data?.ar_conversion?.total_3d_views || 0} />
              <MiniStat label="Converted" value={data?.ar_conversion?.total_converted_to_order || 0} />
            </div>
          </div>
        </StatCard>

        <StatCard icon="👥" title="Customer Segments" color="#10b981">
          {data?.customer_segments && Object.keys(data.customer_segments).length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              {Object.entries(data.customer_segments).map(([status, info]: [string, any]) => (
                <div key={status} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.5rem", borderRadius: "8px", background: "rgba(16,185,129,0.1)" }}>
                  <span>{getVIPBadge(status)} {status}</span>
                  <span style={{ fontWeight: 700 }}>{info.count} ({info.percentage}%)</span>
                </div>
              ))}
            </div>
          ) : <EmptyState text="Customer data builds with orders" />}
        </StatCard>
      </div>

      {/* Profit Margins */}
      <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.5rem", marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1rem" }}>💰 Dish Profit Margins</h2>
        {data?.margins?.top_5_highest?.length > 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "1rem" }}>
            {data.margins.top_5_highest.map((d: any, i: number) => (
              <div key={i} style={{ padding: "1rem", borderRadius: "12px", background: "rgba(99,102,241,0.05)", border: "1px solid rgba(255,255,255,0.05)" }}>
                <div style={{ fontWeight: 700, marginBottom: "0.25rem" }}>{d.dish_name}</div>
                <div style={{ display: "flex", justifyContent: "space-between", color: "#94a3b8", fontSize: "0.875rem" }}>
                  <span>Price: ₹{d.price}</span>
                  <span>Cost: ₹{d.estimated_cost}</span>
                </div>
                <div style={{ marginTop: "0.5rem" }}>
                  <div style={{ height: "8px", borderRadius: "4px", background: "rgba(255,255,255,0.05)", overflow: "hidden" }}>
                    <div style={{ height: "100%", width: `${Math.min(d.margin_pct, 100)}%`, borderRadius: "4px", background: d.margin_pct > 60 ? "#10b981" : d.margin_pct > 30 ? "#f59e0b" : "#ef4444" }} />
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "#10b981", marginTop: "0.25rem", fontWeight: 700 }}>{d.margin_pct}% margin</div>
                </div>
              </div>
            ))}
          </div>
        ) : <EmptyState text="Add dishes and cost estimates to see margin analysis" />}
      </div>

      {/* Upsell Combos */}
      <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.5rem" }}>
        <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1rem" }}>💡 Smart Upsell Combos</h2>
        {data?.upsell_combos?.length > 0 ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1rem" }}>
            {data.upsell_combos.map((c: any, i: number) => (
              <div key={i} style={{ padding: "1rem", borderRadius: "12px", background: "linear-gradient(135deg, rgba(245,158,11,0.1), rgba(239,68,68,0.1))", border: "1px solid rgba(245,158,11,0.2)" }}>
                <div style={{ fontWeight: 700, marginBottom: "0.5rem" }}>🍽️ {c.item_a} + {c.item_b}</div>
                <div style={{ color: "#94a3b8", fontSize: "0.875rem" }}>{c.recommendation}</div>
                <div style={{ marginTop: "0.5rem", fontSize: "0.75rem", color: "#f59e0b" }}>Ordered together {c.co_occurrence_count}× </div>
              </div>
            ))}
          </div>
        ) : <EmptyState text="Upsell combos appear as order history grows" />}
      </div>

      {/* Daily Revenue */}
      <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.5rem", marginTop: "2rem" }}>
        <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1rem" }}>📅 Daily Revenue (Last 7 Days)</h2>
        {data?.demand?.daily_revenue?.length > 0 ? (
          <div style={{ display: "flex", alignItems: "flex-end", gap: "0.5rem", height: "200px" }}>
            {data.demand.daily_revenue.map((d: any, i: number) => {
              const maxRev = Math.max(...data.demand.daily_revenue.map((x: any) => x.revenue));
              const pct = maxRev > 0 ? (d.revenue / maxRev) * 100 : 0;
              return (
                <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
                  <div style={{ fontSize: "0.7rem", color: "#6366f1", fontWeight: 700, marginBottom: "0.25rem" }}>₹{Math.round(d.revenue)}</div>
                  <div style={{ width: "100%", height: `${pct}%`, minHeight: "4px", borderRadius: "6px 6px 0 0", background: "linear-gradient(180deg, #6366f1, #8b5cf6)" }} />
                  <div style={{ fontSize: "0.65rem", color: "#64748b", marginTop: "0.25rem" }}>{d.date?.slice(5)}</div>
                </div>
              );
            })}
          </div>
        ) : <EmptyState text="Revenue data appears after first orders" />}
      </div>
    </div>
  );
}

function StatCard({ icon, title, color, children }: { icon: string; title: string; color: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.5rem" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1rem" }}>
        <span style={{ fontSize: "1.5rem" }}>{icon}</span>
        <h3 style={{ fontWeight: 700, color }}>{title}</h3>
      </div>
      {children}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: number | string }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontWeight: 700, fontSize: "1.25rem" }}>{value}</div>
      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{label}</div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return <div style={{ textAlign: "center", color: "#64748b", padding: "1.5rem", fontSize: "0.875rem" }}>📭 {text}</div>;
}

function getVIPBadge(status: string) {
  switch (status) {
    case "CHAMPION": return "👑";
    case "VIP": return "💎";
    case "REGULAR": return "🔄";
    default: return "🆕";
  }
}
