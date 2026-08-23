/**
 * Targeted Offers & Promotions Management Page for Hotel Admins.
 * Allows creating special discounts targeted to VIP Tiers or Individual Customer Phone Numbers.
 */

import { useEffect, useState } from "react";
import { useAdminStore } from "../../store/admin-store";
import { Tag, Plus, CheckCircle, Lock, Percent, DollarSign, Users, UserCheck } from "lucide-react";
import { getApiHost } from "../../lib/api";

export default function OffersManagementPage() {
  const { tenant_id, tenant_name } = useAdminStore() as any;
  const activeTenantId = tenant_id || "default";

  const [offers, setOffers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Form fields
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"PERCENTAGE" | "FIXED_AMOUNT">("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState<number>(15);
  const [minOrderValue, setMinOrderValue] = useState<number>(0);
  const [targetType, setTargetType] = useState<"TIER" | "INDIVIDUAL">("TIER");
  const [targetVipTier, setTargetVipTier] = useState<string>("VIP");
  const [targetPhone, setTargetPhone] = useState<string>("");
  const [creating, setCreating] = useState(false);

  const fetchOffers = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${getApiHost()}/api/v1/offers/admin/${activeTenantId}`).then((r) => r.json());
      setOffers(res.offers || []);
    } catch (e) {
      console.error("Failed to fetch offers", e);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchOffers();
  }, [activeTenantId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreating(true);
    try {
      await fetch(`${getApiHost()}/api/v1/offers/admin/${activeTenantId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          discount_type: discountType,
          discount_value: discountValue,
          min_order_value: minOrderValue,
          target_type: targetType,
          target_vip_tier: targetType === "TIER" ? targetVipTier : undefined,
          target_customer_phone: targetType === "INDIVIDUAL" ? targetPhone.trim() : undefined,
        }),
      });
      setTitle("");
      setDescription("");
      setShowCreate(false);
      fetchOffers();
    } catch (e) {
      console.error("Failed to create offer", e);
    }
    setCreating(false);
  };

  if (loading) {
    return <div className="flex justify-center items-center h-80"><div className="spinner" /></div>;
  }

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex justify-between items-center flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-extrabold bg-gradient-to-r from-purple-400 to-pink-500 bg-clip-text text-transparent flex items-center gap-3">
            <Tag className="text-purple-400" /> Targeted VIP & Special Offers
          </h1>
          <p className="text-gray-400 text-sm mt-1">
            Create exclusive discounts for {tenant_name || "Restaurant"}. Offers are strictly hidden from non-eligible guests!
          </p>
        </div>
        <button
          onClick={() => setShowCreate(!showCreate)}
          className="px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl font-bold flex items-center gap-2 shadow-lg cursor-pointer transition-all"
        >
          <Plus size={18} /> Create New Offer
        </button>
      </div>

      {/* Create Offer Modal / Card */}
      {showCreate && (
        <div className="glass p-6 rounded-2xl border border-purple-500/30 space-y-4">
          <h2 className="text-lg font-bold text-purple-300">🎁 Create Targeted Discount Offer</h2>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-gray-400 mb-1">Offer Title *</label>
              <input
                type="text" placeholder="e.g. 20% Exclusive VIP Special" required
                value={title} onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-400 mb-1">Description</label>
              <input
                type="text" placeholder="e.g. Applicable on all dinner orders above ₹500"
                value={description} onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm outline-none"
              />
            </div>

            {/* Discount Type & Value */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Discount Type & Value</label>
              <div className="flex gap-2">
                <select
                  value={discountType} onChange={(e: any) => setDiscountType(e.target.value)}
                  className="px-3 py-2 bg-[var(--color-bg-primary)] border border-white/10 rounded-lg text-white text-sm outline-none"
                >
                  <option value="PERCENTAGE">% Percentage Off</option>
                  <option value="FIXED_AMOUNT">₹ Amount Off</option>
                </select>
                <input
                  type="number" min={1} max={10000} required
                  value={discountValue} onChange={(e) => setDiscountValue(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm outline-none"
                />
              </div>
            </div>

            {/* Target Audience Scope */}
            <div>
              <label className="block text-xs text-gray-400 mb-1">Target Audience</label>
              <select
                value={targetType} onChange={(e: any) => setTargetType(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--color-bg-primary)] border border-white/10 rounded-lg text-white text-sm outline-none"
              >
                <option value="TIER">🎯 By Customer VIP Tier (CHAMPION / VIP / REGULAR)</option>
                <option value="INDIVIDUAL">👤 Specific Individual Customer Phone</option>
              </select>
            </div>

            {/* Dynamic Target Selection */}
            {targetType === "TIER" ? (
              <div>
                <label className="block text-xs text-gray-400 mb-1">Select VIP Tier Target</label>
                <select
                  value={targetVipTier} onChange={(e) => setTargetVipTier(e.target.value)}
                  className="w-full px-3 py-2 bg-[var(--color-bg-primary)] border border-white/10 rounded-lg text-white text-sm outline-none"
                >
                  <option value="CHAMPION">👑 CHAMPIONS Only (Highest Spenders)</option>
                  <option value="VIP">⭐ VIP Customers Only</option>
                  <option value="REGULAR">🔹 REGULAR Customers</option>
                  <option value="ALL">🌐 ALL Customers (Public Offer)</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs text-gray-400 mb-1">Customer Phone Number</label>
                <input
                  type="tel" placeholder="e.g. 9876543210" required
                  value={targetPhone} onChange={(e) => setTargetPhone(e.target.value)}
                  className="w-full px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white text-sm outline-none"
                />
              </div>
            )}

            <div className="md:col-span-2 flex justify-end gap-3 pt-2">
              <button
                type="button" onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-sm text-gray-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit" disabled={creating}
                className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-sm"
              >
                {creating ? "Saving..." : "Publish Targeted Offer"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Offers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {offers.length === 0 ? (
          <div className="col-span-full text-center py-12 text-gray-500">
            📭 No active targeted offers created yet. Create your first VIP discount above!
          </div>
        ) : (
          offers.map((offer) => (
            <div
              key={offer.offer_id}
              className="glass p-6 rounded-2xl border border-purple-500/20 space-y-3 relative overflow-hidden"
            >
              <div className="flex justify-between items-start">
                <span className="px-3 py-1 bg-purple-500/20 text-purple-300 border border-purple-500/30 text-xs font-extrabold rounded-full">
                  {offer.discount_type === "PERCENTAGE" ? `${offer.discount_value}% OFF` : `₹${offer.discount_value} OFF`}
                </span>
                <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                  <CheckCircle size={12} /> Active
                </span>
              </div>

              <h3 className="text-lg font-bold text-white">{offer.title}</h3>
              {offer.description && <p className="text-xs text-gray-400">{offer.description}</p>}

              <div className="pt-3 border-t border-white/10 flex justify-between items-center text-xs text-gray-300">
                <span className="flex items-center gap-1">
                  {offer.target_type === "TIER" ? <Users size={14} className="text-amber-400" /> : <UserCheck size={14} className="text-cyan-400" />}
                  Target: <strong className="text-white">{offer.target_type === "TIER" ? offer.target_vip_tier : offer.target_customer_phone}</strong>
                </span>
                <span className="text-gray-500">Private & Exclusive</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
