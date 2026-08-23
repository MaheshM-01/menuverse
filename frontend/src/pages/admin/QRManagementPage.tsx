import { useEffect, useState } from "react";
import { useAdminStore } from "../../store/admin-store";
import { getApiHost } from "../../lib/api";

export default function QRManagementPage() {
  const { tenant_id, tenant_slug, tenant_name } = useAdminStore() as any;
  const [qrCodes, setQrCodes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [newTableLabel, setNewTableLabel] = useState("");
  const [newTableCapacity, setNewTableCapacity] = useState(4);
  const [addingTable, setAddingTable] = useState(false);

  // Fallback tenant id for dev
  const activeTenantId = tenant_id || "default";
  const slug = tenant_slug || "hot-chill-resto";
  const frontendHost = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const masterQrUrl = `${frontendHost}/r/${slug}`;
  const masterQrImageUrl = `https://quickchart.io/qr?text=${encodeURIComponent(masterQrUrl)}&size=240&margin=1`;

  const fetchQRCodes = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiHost()}/api/v1/tenants/${activeTenantId}/qr-codes`).then(r => r.json());
      setQrCodes(res.qr_codes || []);
    } catch (e) {
      console.error("Failed to fetch QR codes", e);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchQRCodes();
  }, [activeTenantId]);

  const handleRegenerate = async () => {
    if (!confirm("Regenerating QR codes will invalidate older stickers. Continue?")) return;
    setRegenerating(true);
    try {
      await fetch(`${getApiHost()}/api/v1/tenants/${activeTenantId}/qr-codes/regenerate`, { method: "POST" });
      fetchQRCodes();
    } catch (e) {
      console.error(e);
    }
    setRegenerating(false);
  };

  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTableLabel.trim()) return;
    setAddingTable(true);
    try {
      await fetch(`${getApiHost()}/api/v1/tenants/${activeTenantId}/tables`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: newTableLabel, capacity: newTableCapacity }),
      });
      setNewTableLabel("");
      fetchQRCodes();
    } catch (e) {
      console.error(e);
    }
    setAddingTable(false);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return <div style={{ display: "flex", justifyContent: "center", alignItems: "center", height: "80vh" }}><div className="spinner" /></div>;
  }

  return (
    <div style={{ padding: "2rem", maxWidth: "1400px", margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem", flexWrap: "wrap", gap: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "2rem", fontWeight: 800, background: "linear-gradient(135deg, #a855f7, #ec4899)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
            📱 QR Code Center — {tenant_name || "Restaurant"}
          </h1>
          <p style={{ color: "#94a3b8" }}>Manage Single Master QR or Individual Table Stickers</p>
        </div>
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button
            onClick={handlePrint}
            style={{ padding: "0.75rem 1.5rem", background: "rgba(99,102,241,0.2)", border: "1px solid #6366f1", borderRadius: "12px", color: "white", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "0.5rem" }}
          >
            🖨️ Print QR Sheet
          </button>
          <button
            onClick={handleRegenerate} disabled={regenerating}
            style={{ padding: "0.75rem 1.5rem", background: "rgba(239,68,68,0.2)", border: "1px solid #ef4444", borderRadius: "12px", color: "#fca5a5", fontWeight: 700, cursor: "pointer" }}
          >
            {regenerating ? "Regenerating..." : "🔄 Regenerate All QRs"}
          </button>
        </div>
      </div>

      {/* 🌟 MASTER SINGLE RESTAURANT QR CODE CARD */}
      <div style={{ background: "linear-gradient(135deg, rgba(99,102,241,0.15), rgba(236,72,153,0.15))", backdropFilter: "blur(20px)", border: "1px solid rgba(168,85,247,0.4)", borderRadius: "24px", padding: "2rem", marginBottom: "2.5rem", display: "flex", gap: "2rem", alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ background: "white", padding: "1rem", borderRadius: "20px", boxShadow: "0 10px 30px rgba(0,0,0,0.5)" }}>
          <img src={masterQrImageUrl} alt="Master QR" style={{ width: "180px", height: "180px", display: "block" }} />
        </div>
        <div style={{ flex: 1, minWidth: "280px" }}>
          <div style={{ background: "rgba(245,158,11,0.2)", color: "#f59e0b", padding: "0.3rem 0.8rem", borderRadius: "20px", fontSize: "0.75rem", fontWeight: 800, display: "inline-block", marginBottom: "0.75rem" }}>
            ⭐ RECOMMENDED FOR EASY ONBOARDING
          </div>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, color: "white", marginBottom: "0.5rem" }}>
            Single Master Restaurant QR Code
          </h2>
          <p style={{ color: "#cbd5e1", fontSize: "0.9rem", lineHeight: 1.5, marginBottom: "1rem" }}>
            Print <strong>just 1 single QR code</strong> for your entire restaurant! Put it on table stands, physical menus, or your entrance.
            When customers scan this QR, they select their table number from a clean dropdown.
          </p>
          <div style={{ display: "flex", gap: "1rem", alignItems: "center", flexWrap: "wrap" }}>
            <a
              href={masterQrUrl} target="_blank" rel="noreferrer"
              style={{ background: "#6366f1", color: "white", padding: "0.6rem 1.25rem", borderRadius: "10px", textDecoration: "none", fontWeight: 700, fontSize: "0.85rem" }}
            >
              🚀 Test Master QR Link
            </a>
            <span style={{ fontFamily: "monospace", fontSize: "0.8rem", color: "#94a3b8" }}>{masterQrUrl}</span>
          </div>
        </div>
      </div>

      {/* Add New Table Form */}
      <div style={{ background: "rgba(15,23,42,0.6)", backdropFilter: "blur(20px)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "16px", padding: "1.25rem", marginBottom: "2rem" }}>
        <h2 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "0.75rem" }}>➕ Add New Table</h2>
        <form onSubmit={handleAddTable} style={{ display: "flex", gap: "1rem", flexWrap: "wrap", alignItems: "flex-end" }}>
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Table Label</label>
            <input
              type="text" placeholder="e.g. Table 11 or VIP Room" required
              value={newTableLabel} onChange={e => setNewTableLabel(e.target.value)}
              style={{ padding: "0.6rem 0.8rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white", outline: "none" }}
            />
          </div>
          <div>
            <label style={{ display: "block", fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.25rem" }}>Capacity (Seats)</label>
            <input
              type="number" min={1} max={20}
              value={newTableCapacity} onChange={e => setNewTableCapacity(parseInt(e.target.value) || 4)}
              style={{ padding: "0.6rem 0.8rem", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "white", outline: "none", width: "100px" }}
            />
          </div>
          <button
            type="submit" disabled={addingTable}
            style={{ padding: "0.6rem 1.25rem", background: "#10b981", border: "none", borderRadius: "8px", color: "white", fontWeight: 700, cursor: "pointer" }}
          >
            {addingTable ? "Adding..." : "Add Table & Generate QR"}
          </button>
        </form>
      </div>

      <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "1rem" }}>📌 Individual Table Stickers (Fixed Table QR)</h2>

      {/* Printable Grid of Table QR Code Cards */}
      <div className="printable-qr-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "1.5rem" }}>
        {qrCodes.length === 0 ? (
          <div style={{ gridColumn: "1 / -1", textAlign: "center", padding: "3rem", color: "#64748b" }}>
            📭 No tables or QR codes generated yet. Add your first table above!
          </div>
        ) : (
          qrCodes.map((qr: any, idx: number) => {
            // Generate QR Code image url using quickchart api or fallback
            const qrImageUrl = `https://quickchart.io/qr?text=${encodeURIComponent(qr.qr_url)}&size=200&margin=1`;
            return (
              <div
                key={idx}
                style={{
                  background: "rgba(15,23,42,0.8)",
                  backdropFilter: "blur(20px)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  borderRadius: "20px",
                  padding: "1.5rem",
                  textAlign: "center",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  position: "relative",
                  boxShadow: "0 8px 32px rgba(0,0,0,0.3)",
                }}
              >
                <div style={{ fontSize: "0.75rem", color: "#6366f1", textTransform: "uppercase", fontWeight: 700, letterSpacing: "1px", marginBottom: "0.25rem" }}>
                  MenuKit AI Sticker
                </div>
                <h3 style={{ fontSize: "1.5rem", fontWeight: 900, marginBottom: "0.5rem", color: "white" }}>
                  {qr.table_label}
                </h3>
                <div style={{ background: "white", padding: "0.75rem", borderRadius: "16px", marginBottom: "1rem" }}>
                  <img src={qrImageUrl} alt={qr.table_label} style={{ width: "160px", height: "160px", display: "block" }} />
                </div>
                <div style={{ fontSize: "0.75rem", color: "#94a3b8", marginBottom: "0.5rem", wordBreak: "break-all" }}>
                  Scan to View 3D Menu & Order
                </div>
                <a
                  href={qr.qr_url}
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    fontSize: "0.75rem",
                    color: "#3b82f6",
                    fontFamily: "monospace",
                    textDecoration: "none",
                    background: "rgba(59,130,246,0.1)",
                    padding: "0.3rem 0.6rem",
                    borderRadius: "6px",
                  }}
                >
                  🔗 {qr.qr_url}
                </a>
              </div>
            );
          })
        )}
      </div>

      {/* CSS for print styling */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          .printable-qr-grid, .printable-qr-grid * { visibility: visible; }
          .printable-qr-grid { position: absolute; left: 0; top: 0; width: 100%; grid-template-columns: repeat(2, 1fr) !important; gap: 2rem !important; }
        }
      `}</style>
    </div>
  );
}
