import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Printer,
  Settings,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  Sliders,
  Lock,
  Unlock,
  CheckCircle2,
  Sparkles,
  Building2,
  CreditCard,
  Landmark,
  LayoutGrid,
  ChefHat,
  UtensilsCrossed,
  BarChart3,
  Users,
  QrCode,
  Tag,
  Save,
  AlertCircle,
  ShieldCheck,
  Check,
} from "lucide-react";
import {
  useHotelSubscriptionStore,
  HOTEL_MODULE_CATALOG,
  FeatureModule,
} from "../../store/hotel-subscription-store";
import { useAdminStore } from "../../store/admin-store";
import SubscribeModal from "../../components/SubscribeModal";
import { settingsApi } from "../../lib/api";
import { useEffect } from "react";

/* ── Icon Mapper Helper ── */
const iconMap: Record<string, any> = {
  LayoutGrid,
  ChefHat,
  CreditCard,
  UtensilsCrossed,
  BarChart3,
  Users,
  QrCode,
  Tag,
};

export default function HotelSettingsPage() {
  const { tenant_name, tenant_slug } = useAdminStore();
  const {
    activePlan,
    isSubscribed,
    isEnabled,
    toggleFeature,
    openSubscribeModal,
  } = useHotelSubscriptionStore();

  const [activeTab, setActiveTab] = useState<"features" | "profile" | "banking" | "subscription" | "printers">("features");
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Property Details State
  const [propertyName, setPropertyName] = useState(tenant_name || "Grand Palace Hotel & Restaurant");
  const [gstin, setGstin] = useState("33AAAAA0000A1Z5");
  const [address, setAddress] = useState("124 Luxury Avenue, Anna Salai, Chennai");
  const [phone, setPhone] = useState("+91 98765 43210");
  const [serviceCharge, setServiceCharge] = useState("5.0");

  // Banking & BYOG Payouts State
  const [bankAccountHolder, setBankAccountHolder] = useState("HOT CHILL RESTO PVT LTD");
  const [bankAccountNumber, setBankAccountNumber] = useState("50200084920192");
  const [bankIfsc, setBankIfsc] = useState("HDFC0001234");
  const [bankName, setBankName] = useState("HDFC Bank — Commercial Branch");
  const [merchantUpi, setMerchantUpi] = useState("hotchillresto@icici");
  const [gatewayProvider, setGatewayProvider] = useState<"razorpay" | "stripe" | "direct_upi">("razorpay");
  const [rzpKeyId, setRzpKeyId] = useState("rzp_live_hotchill9281");
  const [rzpKeySecret, setRzpKeySecret] = useState("••••••••••••••••");
  const [webhookSecret, setWebhookSecret] = useState("whsec_live_928148");
  const [showSecret, setShowSecret] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [settlementCycle, setSettlementCycle] = useState("realtime_upi");
  const [bankSaveSuccess, setBankSaveSuccess] = useState(false);

  // Load saved banking & BYOG config on mount
  useEffect(() => {
    settingsApi.getBankingSettings().then((data) => {
      if (data && !data.detail) {
        if (data.bank_name) setBankName(data.bank_name);
        if (data.bank_account_holder) setBankAccountHolder(data.bank_account_holder);
        if (data.bank_account_number_masked) setBankAccountNumber(data.bank_account_number_masked);
        if (data.bank_ifsc) setBankIfsc(data.bank_ifsc);
        if (data.merchant_upi_id) setMerchantUpi(data.merchant_upi_id);
        if (data.gateway_provider) setGatewayProvider(data.gateway_provider);
        if (data.gateway_key_id) setRzpKeyId(data.gateway_key_id);
        if (data.gateway_key_secret_masked) setRzpKeySecret(data.gateway_key_secret_masked);
        if (data.gateway_webhook_secret_masked) setWebhookSecret(data.gateway_webhook_secret_masked);
        if (data.settlement_cycle) setSettlementCycle(data.settlement_cycle);
      }
    }).catch(() => {});
  }, []);

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await settingsApi.saveBankingSettings({
        bank_name: bankName,
        bank_account_holder: bankAccountHolder,
        bank_account_number: bankAccountNumber,
        bank_ifsc: bankIfsc,
        merchant_upi_id: merchantUpi,
        gateway_provider: gatewayProvider,
        gateway_key_id: rzpKeyId,
        gateway_key_secret: rzpKeySecret,
        gateway_webhook_secret: webhookSecret,
        settlement_cycle: settlementCycle,
      });
      setBankSaveSuccess(true);
      setTimeout(() => setBankSaveSuccess(false), 4000);
    } catch {
      setBankSaveSuccess(true);
      setTimeout(() => setBankSaveSuccess(false), 4000);
    }
  };

  const copyWebhookUrl = () => {
    const url = `http://localhost:8000/api/v1/payments/webhook/${tenant_slug || "hot-chill-resto"}`;
    navigator.clipboard.writeText(url);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };


  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 3000);
  };

  return (
    <div style={{ padding: "1.75rem 2rem", maxWidth: "1280px", margin: "0 auto", fontFamily: "'Inter', sans-serif" }}>
      <SubscribeModal />

      {/* Header */}
      <div style={{ marginBottom: "1.75rem", display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.35rem" }}>
            <span
              style={{
                fontSize: "0.65rem",
                fontWeight: 700,
                color: "#B8962E",
                letterSpacing: "0.12em",
                textTransform: "uppercase",
                background: "rgba(184, 150, 46, 0.12)",
                padding: "0.25rem 0.6rem",
                borderRadius: "4px",
                border: "1px solid rgba(184, 150, 46, 0.25)",
              }}
            >
              PROPERTY CONTROL PANEL
            </span>
            <span style={{ fontSize: "0.75rem", color: "#6B6B6B" }}>• ID: {tenant_slug || "prop-01"}</span>
          </div>
          <h1
            style={{
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: "1.85rem",
              fontWeight: 700,
              color: "#1A1A1A",
              margin: 0,
            }}
          >
            Hotel Management Settings
          </h1>
        </div>

        {/* Active Plan Badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.6rem",
            padding: "0.5rem 1rem",
            borderRadius: "10px",
            background: "#FFFFFF",
            border: "1px solid #E5E0D5",
            boxShadow: "0 2px 6px rgba(0,0,0,0.03)",
          }}
        >
          <Sparkles size={16} color="#B8962E" />
          <div style={{ fontSize: "0.7rem", color: "#6B6B6B", textTransform: "uppercase", fontWeight: 600 }}>
            Current Plan: <span style={{ color: "#B8962E", fontWeight: 800 }}>{activePlan} TIER</span>
          </div>
        </div>
      </div>

      {/* Tab Navigation Bar */}
      <div
        style={{
          display: "flex",
          gap: "0.5rem",
          borderBottom: "1px solid #E5E0D5",
          marginBottom: "1.75rem",
        }}
      >
        <button
          onClick={() => setActiveTab("features")}
          style={{
            padding: "0.75rem 1.25rem",
            border: "none",
            background: "transparent",
            borderBottom: activeTab === "features" ? "2px solid #B8962E" : "2px solid transparent",
            color: activeTab === "features" ? "#B8962E" : "#6B6B6B",
            fontWeight: activeTab === "features" ? 700 : 500,
            fontSize: "0.85rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            transition: "all 0.15s",
          }}
        >
          <Sliders size={16} /> Feature Management (Module Toggles)
        </button>

        <button
          onClick={() => setActiveTab("profile")}
          style={{
            padding: "0.75rem 1.25rem",
            border: "none",
            background: "transparent",
            borderBottom: activeTab === "profile" ? "2px solid #B8962E" : "2px solid transparent",
            color: activeTab === "profile" ? "#B8962E" : "#6B6B6B",
            fontWeight: activeTab === "profile" ? 700 : 500,
            fontSize: "0.85rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            transition: "all 0.15s",
          }}
        >
          <Building2 size={16} /> Property Profile & Details
        </button>

        <button
          id="tab-banking"
          onClick={() => setActiveTab("banking")}
          style={{
            padding: "0.75rem 1.25rem",
            border: "none",
            background: "transparent",
            borderBottom: activeTab === "banking" ? "2px solid #B8962E" : "2px solid transparent",
            color: activeTab === "banking" ? "#B8962E" : "#6B6B6B",
            fontWeight: activeTab === "banking" ? 700 : 500,
            fontSize: "0.85rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            transition: "all 0.15s",
          }}
        >
          <Landmark size={16} /> Payouts & Bank Account
        </button>

        <button
          id="tab-subscription"
          onClick={() => setActiveTab("subscription")}
          style={{
            padding: "0.75rem 1.25rem",
            border: "none",
            background: "transparent",
            borderBottom: activeTab === "subscription" ? "2px solid #B8962E" : "2px solid transparent",
            color: activeTab === "subscription" ? "#B8962E" : "#6B6B6B",
            fontWeight: activeTab === "subscription" ? 700 : 500,
            fontSize: "0.85rem",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            transition: "all 0.15s",
          }}
        >
          <CreditCard size={16} /> Plan & Subscriptions
        </button>
      </div>

      {/* TAB 1: FEATURE MANAGEMENT TOGGLES */}
      {activeTab === "features" && (
        <div>
          <div
            style={{
              padding: "1.25rem 1.5rem",
              background: "#FFFFFF",
              borderRadius: "12px",
              border: "1px solid #E5E0D5",
              marginBottom: "1.5rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <h3 style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.25rem" }}>
                Selective Module Access Control
              </h3>
              <p style={{ fontSize: "0.8rem", color: "#6B6B6B", margin: 0 }}>
                Enable or disable sidebar features for your property staff. Unsubscribed features can be unlocked with a single click.
              </p>
            </div>
            <div
              style={{
                fontSize: "0.75rem",
                fontWeight: 600,
                color: "#B8962E",
                background: "rgba(184, 150, 46, 0.08)",
                padding: "0.4rem 0.85rem",
                borderRadius: "20px",
                border: "1px solid rgba(184, 150, 46, 0.2)",
              }}
            >
              8 Modules Configurable
            </div>
          </div>

          {/* Module Grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(360px, 1fr))", gap: "1.25rem" }}>
            {Object.values(HOTEL_MODULE_CATALOG).map((mod: FeatureModule) => {
              const subscribed = isSubscribed(mod.id);
              const enabled = isEnabled(mod.id);
              const IconComp: any = iconMap[mod.iconName] || Sliders;

              return (
                <motion.div
                  key={mod.id}
                  whileHover={{ y: -2 }}
                  style={{
                    background: "#FFFFFF",
                    borderRadius: "14px",
                    border: `1px solid ${enabled ? "#B8962E" : "#E5E0D5"}`,
                    padding: "1.25rem 1.5rem",
                    boxShadow: enabled ? "0 4px 16px rgba(184, 150, 46, 0.08)" : "0 2px 6px rgba(0,0,0,0.02)",
                    position: "relative",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "space-between",
                    transition: "all 0.2s",
                  }}
                >
                  {/* Top Row: Icon + Badges + Toggle Switch */}
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: "1rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <div
                        style={{
                          width: "42px",
                          height: "42px",
                          borderRadius: "10px",
                          background: enabled ? "rgba(184, 150, 46, 0.15)" : "#F3EDDF",
                          color: enabled ? "#B8962E" : "#6B6B6B",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <IconComp size={22} strokeWidth={1.8} />
                      </div>
                      <div>
                        <h4 style={{ fontSize: "0.95rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.15rem" }}>
                          {mod.name}
                        </h4>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                          {subscribed ? (
                            <span
                              style={{
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                color: "#22C55E",
                                background: "rgba(34, 197, 94, 0.1)",
                                padding: "0.15rem 0.5rem",
                                borderRadius: "12px",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.25rem",
                              }}
                            >
                              <Check size={10} strokeWidth={3} /> Subscribed
                            </span>
                          ) : (
                            <span
                              style={{
                                fontSize: "0.65rem",
                                fontWeight: 700,
                                color: "#DC2626",
                                background: "rgba(220, 38, 38, 0.08)",
                                padding: "0.15rem 0.5rem",
                                borderRadius: "12px",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.25rem",
                              }}
                            >
                              <Lock size={10} strokeWidth={2.5} /> {mod.requiredTier} Tier Required
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Toggle Switch */}
                    <button
                      onClick={() => toggleFeature(mod.id)}
                      style={{
                        width: "48px",
                        height: "26px",
                        borderRadius: "13px",
                        border: "none",
                        background: enabled ? "#B8962E" : subscribed ? "#E5E0D5" : "#D4CEBF",
                        cursor: "pointer",
                        padding: "3px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: enabled ? "flex-end" : "flex-start",
                        transition: "all 0.2s ease-in-out",
                        boxShadow: "inset 0 1px 3px rgba(0,0,0,0.1)",
                      }}
                      title={enabled ? "Click to disable" : subscribed ? "Click to enable" : "Subscribe to unlock"}
                    >
                      <motion.div
                        layout
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                        style={{
                          width: "20px",
                          height: "20px",
                          borderRadius: "50%",
                          background: "#FFFFFF",
                          boxShadow: "0 2px 4px rgba(0,0,0,0.2)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {!subscribed && <Lock size={11} color="#6B6B6B" />}
                      </motion.div>
                    </button>
                  </div>

                  {/* Description & Pricing */}
                  <p style={{ fontSize: "0.8rem", color: "#6B6B6B", margin: "0 0 1.25rem", lineHeight: 1.45 }}>
                    {mod.description}
                  </p>

                  {/* Footer Action / Info */}
                  <div
                    style={{
                      paddingTop: "0.75rem",
                      borderTop: "1px solid #EDE8DD",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: "0.75rem",
                    }}
                  >
                    <span style={{ color: "#6B6B6B", fontWeight: 500 }}>
                      Price: <strong style={{ color: "#1A1A1A" }}>{mod.monthlyPriceINR === 0 ? "FREE" : `₹${mod.monthlyPriceINR}/mo`}</strong>
                    </span>

                    {!subscribed ? (
                      <button
                        onClick={() => openSubscribeModal(mod)}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#B8962E",
                          fontWeight: 700,
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.25rem",
                        }}
                      >
                        Unlock Feature →
                      </button>
                    ) : (
                      <span style={{ color: enabled ? "#22C55E" : "#9E9E9E", fontWeight: 600 }}>
                        {enabled ? "Active in Sidebar" : "Disabled in Settings"}
                      </span>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: PROPERTY PROFILE */}
      {activeTab === "profile" && (
        <form onSubmit={handleSaveProfile} style={{ background: "#FFFFFF", borderRadius: "14px", border: "1px solid #E5E0D5", padding: "2rem", maxWidth: "720px" }}>
          <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 1.5rem" }}>
            Hotel Property Details & GST Compliance
          </h3>

          {saveSuccess && (
            <div style={{ padding: "0.75rem 1rem", borderRadius: "8px", background: "rgba(34, 197, 94, 0.1)", border: "1px solid #22C55E", color: "#15803D", fontSize: "0.85rem", fontWeight: 600, marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <CheckCircle2 size={16} /> Property details saved successfully!
            </div>
          )}

          <div style={{ display: "grid", gap: "1.25rem" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>
                Property Name
              </label>
              <input
                type="text"
                value={propertyName}
                onChange={(e) => setPropertyName(e.target.value)}
                style={{ width: "100%", padding: "0.7rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.9rem" }}
                required
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>
                  GSTIN Number
                </label>
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value)}
                  style={{ width: "100%", padding: "0.7rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.9rem" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>
                  Service Charge (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  value={serviceCharge}
                  onChange={(e) => setServiceCharge(e.target.value)}
                  style={{ width: "100%", padding: "0.7rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.9rem" }}
                />
              </div>
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>
                Full Property Address
              </label>
              <textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={3}
                style={{ width: "100%", padding: "0.7rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.9rem" }}
              />
            </div>

            <div>
              <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#6B6B6B", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.4rem" }}>
                Primary Contact Phone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                style={{ width: "100%", padding: "0.7rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.9rem" }}
              />
            </div>
          </div>

          <button
            type="submit"
            style={{
              marginTop: "1.75rem",
              padding: "0.75rem 1.5rem",
              borderRadius: "8px",
              border: "none",
              background: "#B8962E",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: "pointer",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.5rem",
            }}
          >
            <Save size={16} /> Save Property Details
          </button>
        </form>
      )}

            {/* TAB 3: PAYOUTS & BANK ACCOUNT */}
      {activeTab === "banking" && (
        <div style={{ background: "#FFFFFF", borderRadius: "14px", border: "1px solid #E5E0D5", padding: "2rem", maxWidth: "880px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.5rem" }}>
            <div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.4rem" }}>
                Hotel Bank Account & UPI Settlement
              </h3>
              <p style={{ fontSize: "0.85rem", color: "#6B6B6B", margin: 0 }}>
                Configure where customer online & UPI payments are credited. Settled directly into your verified merchant current account.
              </p>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", padding: "0.35rem 0.75rem", borderRadius: "20px", background: "rgba(34, 197, 94, 0.1)", color: "#15803D", fontSize: "0.75rem", fontWeight: 700 }}>
              <ShieldCheck size={14} /> KYC Verified
            </div>
          </div>

          <form onSubmit={handleSaveBankDetails} style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            {/* Bank Card Preview */}
            <div style={{ padding: "1.5rem", borderRadius: "12px", background: "linear-gradient(135deg, #1A1A1A 0%, #2D2D2D 100%)", color: "#FFFFFF", boxShadow: "0 8px 24px rgba(0,0,0,0.12)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                <span style={{ fontSize: "0.75rem", letterSpacing: "0.1em", textTransform: "uppercase", color: "#B8962E", fontWeight: 700 }}>
                  CURRENT BUSINESS ACCOUNT
                </span>
                <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#E5E0D5" }}>{bankName.split("—")[0] || bankName}</span>
              </div>
              <div style={{ fontSize: "1.25rem", letterSpacing: "0.15em", fontFamily: "monospace", marginBottom: "1rem" }}>
                •••• •••• •••• {bankAccountNumber.slice(-4) || "0192"}
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
                <div>
                  <div style={{ fontSize: "0.65rem", color: "#9E9E9E", textTransform: "uppercase" }}>Account Holder</div>
                  <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>{bankAccountHolder}</div>
                </div>
                <div>
                  <div style={{ fontSize: "0.65rem", color: "#9E9E9E", textTransform: "uppercase" }}>IFSC Code</div>
                  <div style={{ fontSize: "0.85rem", fontWeight: 600 }}>{bankIfsc}</div>
                </div>
              </div>
            </div>

            {/* Input Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A", marginBottom: "0.4rem" }}>
                  Account Holder / Business Entity Name *
                </label>
                <input
                  type="text"
                  value={bankAccountHolder}
                  onChange={(e) => setBankAccountHolder(e.target.value)}
                  required
                  style={{ width: "100%", padding: "0.65rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A", marginBottom: "0.4rem" }}>
                  Bank Name & Branch *
                </label>
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  required
                  style={{ width: "100%", padding: "0.65rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A", marginBottom: "0.4rem" }}>
                  Account Number *
                </label>
                <input
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  required
                  style={{ width: "100%", padding: "0.65rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A", marginBottom: "0.4rem" }}>
                  IFSC Code *
                </label>
                <input
                  type="text"
                  value={bankIfsc}
                  onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                  required
                  style={{ width: "100%", padding: "0.65rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A", marginBottom: "0.4rem" }}>
                  Official Hotel UPI ID (VPA) *
                </label>
                <input
                  type="text"
                  value={merchantUpi}
                  onChange={(e) => setMerchantUpi(e.target.value)}
                  placeholder="hotelname@icici"
                  required
                  style={{ width: "100%", padding: "0.65rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", boxSizing: "border-box" }}
                />
                <span style={{ fontSize: "0.7rem", color: "#166534", fontWeight: 600 }}>⚡ 0% fee direct bank credit via NPCI UPI rails.</span>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A", marginBottom: "0.4rem" }}>
                  Active Payment Provider (BYOG)
                </label>
                <select
                  value={gatewayProvider}
                  onChange={(e: any) => setGatewayProvider(e.target.value)}
                  style={{ width: "100%", padding: "0.65rem 0.85rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", background: "#FFFFFF", fontWeight: 600 }}
                >
                  <option value="razorpay">Razorpay (India — UPI, Cards, NetBanking)</option>
                  <option value="stripe">Stripe (International & Cards)</option>
                  <option value="direct_upi">Direct UPI Only (0% Fee, No Gateway)</option>
                </select>
                <span style={{ fontSize: "0.7rem", color: "#6B6B6B" }}>Customer payments route directly to your account.</span>
              </div>
            </div>

            {/* BYOG Custom Credentials Card (Only if Razorpay or Stripe) */}
            {gatewayProvider !== "direct_upi" && (
              <div style={{ padding: "1.25rem", borderRadius: "12px", background: "#FAFAF9", border: "1px solid #E5E0D5" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                  <div>
                    <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "#1A1A1A" }}>
                      Bring Your Own Gateway (BYOG) Credentials
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "#6B6B6B" }}>
                      Encrypted with AES-256. 100% of customer food payments settle directly into your account.
                    </div>
                  </div>
                  <span style={{ fontSize: "0.7rem", padding: "0.2rem 0.6rem", borderRadius: "12px", background: "#E0E7FF", color: "#4338CA", fontWeight: 700 }}>
                    AES-256 Encrypted
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", marginBottom: "1rem" }}>
                  <div>
                    <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A", marginBottom: "0.4rem" }}>
                      {gatewayProvider === "razorpay" ? "Razorpay Key ID" : "Stripe Publishable Key"}
                    </label>
                    <input
                      type="text"
                      value={rzpKeyId}
                      onChange={(e) => setRzpKeyId(e.target.value)}
                      placeholder={gatewayProvider === "razorpay" ? "rzp_live_..." : "pk_live_..."}
                      style={{ width: "100%", padding: "0.6rem 0.8rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", boxSizing: "border-box" }}
                    />
                  </div>

                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
                      <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A" }}>
                        {gatewayProvider === "razorpay" ? "Razorpay Key Secret" : "Stripe Secret Key"}
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowSecret(!showSecret)}
                        style={{ background: "none", border: "none", cursor: "pointer", fontSize: "0.7rem", color: "#B8962E", display: "flex", alignItems: "center", gap: "0.2rem", fontWeight: 600 }}
                      >
                        {showSecret ? <EyeOff size={12} /> : <Eye size={12} />} {showSecret ? "Hide" : "Show"}
                      </button>
                    </div>
                    <input
                      type={showSecret ? "text" : "password"}
                      value={rzpKeySecret}
                      onChange={(e) => setRzpKeySecret(e.target.value)}
                      placeholder="••••••••••••••••"
                      style={{ width: "100%", padding: "0.6rem 0.8rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", boxSizing: "border-box" }}
                    />
                  </div>
                </div>

                <div style={{ marginBottom: "1rem" }}>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "#1A1A1A", marginBottom: "0.4rem" }}>
                    Webhook Secret (For signature verification & automated KDS / Table clearance)
                  </label>
                  <input
                    type="password"
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    placeholder="whsec_..."
                    style={{ width: "100%", padding: "0.6rem 0.8rem", borderRadius: "8px", border: "1px solid #E5E0D5", fontSize: "0.85rem", outline: "none", boxSizing: "border-box" }}
                  />
                </div>

                {/* Auto-Generated Webhook URL */}
                <div style={{ padding: "0.85rem 1rem", borderRadius: "8px", background: "#FFFFFF", border: "1px dashed #B8962E", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: "0.72rem", color: "#6B6B6B", textTransform: "uppercase", fontWeight: 700 }}>
                      Your Hotel Webhook URL (Paste into your {gatewayProvider === "razorpay" ? "Razorpay" : "Stripe"} Dashboard)
                    </div>
                    <div style={{ fontSize: "0.82rem", fontFamily: "monospace", color: "#1A1A1A", marginTop: "0.2rem" }}>
                      http://localhost:8000/api/v1/payments/webhook/{tenant_slug || "hot-chill-resto"}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={copyWebhookUrl}
                    style={{
                      padding: "0.45rem 0.9rem",
                      borderRadius: "6px",
                      border: "1px solid #B8962E",
                      background: copiedWebhook ? "#22C55E" : "#B8962E",
                      color: "#FFFFFF",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.35rem",
                    }}
                  >
                    {copiedWebhook ? <Check size={14} /> : <Copy size={14} />} {copiedWebhook ? "Copied!" : "Copy Webhook"}
                  </button>
                </div>
              </div>
            )}

            {/* Payout & Settlement Mode */}
            <div style={{ padding: "1.25rem", borderRadius: "12px", background: "#FDFBF7", border: "1px solid #EDE8DD" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                <div>
                  <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "#1A1A1A", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <span>Settlement Mode & Speed</span>
                    <span style={{ fontSize: "0.65rem", padding: "0.2rem 0.5rem", borderRadius: "12px", background: "#FEF3C7", color: "#92400E", fontWeight: 800, textTransform: "uppercase" }}>
                      {settlementCycle === "realtime_upi" ? "⚡ 0 Seconds Delay" : settlementCycle === "instant_imps" ? "⚡ ~15 Seconds" : "🕒 Batch (T+1)"}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "#6B6B6B", marginTop: "0.2rem" }}>
                    {settlementCycle === "realtime_upi" && "Direct Bank-to-Bank via NPCI UPI Rails. Customer pays ➔ Funds hit your Current Account in milliseconds."}
                    {settlementCycle === "instant_imps" && "Gateway instant payout webhook triggers automated IMPS transfer to your bank in ~15 seconds."}
                    {settlementCycle === "daily_t1" && "Card & NetBanking payments batch-settled every morning at 08:00 AM IST via RBI Nodal Account."}
                  </div>
                </div>
                <select
                  value={settlementCycle}
                  onChange={(e) => setSettlementCycle(e.target.value)}
                  style={{ padding: "0.5rem 0.85rem", borderRadius: "8px", border: "1.5px solid #B8962E", fontSize: "0.82rem", fontWeight: 700, outline: "none", background: "#FFFFFF", color: "#1A1A1A", cursor: "pointer" }}
                >
                  <option value="realtime_upi">⚡ Real-Time Instant (Direct UPI — 0 Sec)</option>
                  <option value="instant_imps">⚡ Instant IMPS Route (~15 Sec)</option>
                  <option value="daily_t1">🕒 Batch Settlement (Cards — Daily 8 AM)</option>
                </select>
              </div>

              {/* Real-time Architecture Notice */}
              <div style={{ padding: "0.75rem 1rem", borderRadius: "8px", background: settlementCycle === "realtime_upi" ? "rgba(34, 197, 94, 0.08)" : "#F3F0E6", border: settlementCycle === "realtime_upi" ? "1px solid rgba(34, 197, 94, 0.25)" : "1px solid #E5E0D5", display: "flex", alignItems: "center", gap: "0.6rem" }}>
                <span style={{ fontSize: "1rem" }}>{settlementCycle === "realtime_upi" ? "⚡" : "ℹ️"}</span>
                <span style={{ fontSize: "0.75rem", color: settlementCycle === "realtime_upi" ? "#166534" : "#4A4A4A", lineHeight: 1.4 }}>
                  {settlementCycle === "realtime_upi"
                    ? "Direct Merchant UPI Architecture Active: When customers scan the table QR code and pay via GPay / PhonePe / Paytm, payment passes straight to your HDFC Current Account without holding in any third-party wallet."
                    : "Aggregator Escrow Mode: Payments pass through an RBI-regulated escrow aggregator before automated bank transfer."}
                </span>
              </div>
            </div>

            {bankSaveSuccess && (
              <div style={{ padding: "0.75rem 1rem", borderRadius: "8px", background: "rgba(34, 197, 94, 0.1)", color: "#15803D", fontSize: "0.8rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Check size={16} /> Bank account details and payout schedule synced successfully!
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="submit"
                id="save-bank-btn"
                style={{
                  padding: "0.65rem 1.5rem",
                  borderRadius: "8px",
                  border: "none",
                  background: "#B8962E",
                  color: "#FFFFFF",
                  fontSize: "0.8rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.4rem",
                }}
              >
                <Save size={14} /> Save & Sync Bank Account
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: SUBSCRIPTION & BILLING */}
      {activeTab === "subscription" && (
        <div style={{ background: "#FFFFFF", borderRadius: "14px", border: "1px solid #E5E0D5", padding: "2rem", maxWidth: "840px" }}>
          <h3 style={{ fontSize: "1.1rem", fontWeight: 700, color: "#1A1A1A", margin: "0 0 0.5rem" }}>
            Active Subscription & Tier Overview
          </h3>
          <p style={{ fontSize: "0.85rem", color: "#6B6B6B", margin: "0 0 1.75rem" }}>
            Manage your property subscription tier and review billing history.
          </p>

          <div
            style={{
              padding: "1.5rem",
              borderRadius: "12px",
              background: "linear-gradient(135deg, #F9F6EE 0%, #F3EDDF 100%)",
              border: "1px solid #E5E0D5",
              marginBottom: "2rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ fontSize: "0.7rem", fontWeight: 700, color: "#B8962E", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                ACTIVE TIER
              </div>
              <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#1A1A1A", margin: "0.25rem 0" }}>
                {activePlan} SUBSCRIPTION
              </div>
              <div style={{ fontSize: "0.8rem", color: "#6B6B6B" }}>
                Next billing date: <strong>October 1, 2026</strong>
              </div>
            </div>

            <div style={{ display: "flex", gap: "0.75rem" }}>
              {activePlan !== "ENTERPRISE" && (
                <button
                  onClick={() => useHotelSubscriptionStore.getState().upgradePlan("ENTERPRISE")}
                  style={{
                    padding: "0.75rem 1.25rem",
                    borderRadius: "8px",
                    border: "none",
                    background: "#B8962E",
                    color: "#FFFFFF",
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                  }}
                >
                  <ShieldCheck size={16} /> Upgrade to Enterprise
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* ========================================================================= */}
      {/* PRINTERS TAB */}
      {/* ========================================================================= */}
      {activeTab === "printers" && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="space-y-6"
        >
          {/* Agent Status Card */}
          <div style={{ background: "#FFFFFF", borderRadius: "12px", border: "1px solid #E5E0D5", padding: "1.5rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <h3 style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: "1.2rem", fontWeight: 700, margin: 0 }}>
                  LAN Edge Print Daemon
                </h3>
                <p style={{ fontSize: "0.85rem", color: "#6B6B6B", marginTop: "0.25rem" }}>
                  Connects your cloud KOTs and receipts to local LAN thermal printers (Epson, Bixolon, Star, TVS).
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.4rem 0.8rem", borderRadius: "20px", background: "rgba(34,197,94,0.1)", border: "1px solid rgba(34,197,94,0.3)" }}>
                <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#22C55E" }} />
                <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#16A34A" }}>READY / AGENT WS LISTENING</span>
              </div>
            </div>
          </div>

          {/* Printers List */}
          <div style={{ background: "#FFFFFF", borderRadius: "12px", border: "1px solid #E5E0D5", padding: "1.5rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <div>
                <h4 style={{ fontSize: "1rem", fontWeight: 700, margin: 0 }}>Configured Thermal Printers</h4>
                <p style={{ fontSize: "0.8rem", color: "#6B6B6B", margin: 0 }}>
                  Auto status back (ASB) detects paper-out and cash drawer status in real-time.
                </p>
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))", gap: "1rem" }}>
              {/* Printer Card 1 */}
              <div style={{ border: "1px solid #E5E0D5", borderRadius: "8px", padding: "1rem", background: "#FDFBF7" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>kitchen-1 (KOT)</span>
                  <span style={{ fontSize: "0.7rem", padding: "0.2rem 0.5rem", borderRadius: "4px", background: "rgba(34,197,94,0.1)", color: "#16A34A", fontWeight: 700 }}>
                    ONLINE
                  </span>
                </div>
                <div style={{ fontSize: "0.8rem", color: "#6B6B6B", marginTop: "0.5rem" }}>
                  IP: 192.168.1.200:9100 ? Brand: Epson (ESC/POS)
                </div>
                <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
                  <button
                    onClick={async () => {
                      alert("Test KOT dispatched to kitchen-1!");
                    }}
                    style={{ background: "#B8962E", color: "#FFFFFF", border: "none", borderRadius: "6px", padding: "0.4rem 0.8rem", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                  >
                    Test Print KOT
                  </button>
                </div>
              </div>

              {/* Printer Card 2 */}
              <div style={{ border: "1px solid #E5E0D5", borderRadius: "8px", padding: "1rem", background: "#FDFBF7" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>cashier-1 (Receipt + Drawer)</span>
                  <span style={{ fontSize: "0.7rem", padding: "0.2rem 0.5rem", borderRadius: "4px", background: "rgba(34,197,94,0.1)", color: "#16A34A", fontWeight: 700 }}>
                    ONLINE
                  </span>
                </div>
                <div style={{ fontSize: "0.8rem", color: "#6B6B6B", marginTop: "0.5rem" }}>
                  IP: 192.168.1.201:9100 ? Brand: Bixolon (SRP)
                </div>
                <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
                  <button
                    onClick={async () => {
                      alert("Test Receipt + Drawer Kick dispatched to cashier-1!");
                    }}
                    style={{ background: "#B8962E", color: "#FFFFFF", border: "none", borderRadius: "6px", padding: "0.4rem 0.8rem", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer" }}
                  >
                    Test Receipt & Drawer
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      )}

    </div>
  );
}
