/**
 * AddHotelWizard — 4-step onboarding wizard + success screen.
 * Step 1: Property Details (PDF page 4)
 * Step 2: Account Details (PDF page 5)
 * Step 3: Module Configuration (PDF page 6)
 * Step 4: Review & Submit (user screenshot)
 * Step 5: Setup Complete (PDF page 7)
 */

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  ChevronRight,
  ChevronLeft,
  Building2,
  User,
  Settings,
  ClipboardCheck,
  Globe,
  X,
} from "lucide-react";
import { getApiHost } from "../../lib/api";

const C = {
  bg: "#FAFAFA",
  white: "#FFFFFF",
  gold: "#C5A572",
  goldDark: "#6B5C2A",
  goldHover: "#D4B88A",
  goldLight: "rgba(197,165,114,0.1)",
  textPrimary: "#111827",
  textSecondary: "#6B7280",
  textMuted: "#9CA3AF",
  border: "#E5E7EB",
  borderDark: "#D1D5DB",
  green: "#22C55E",
  greenBg: "rgba(34,197,94,0.1)",
  blue: "#3B82F6",
  blueBg: "rgba(59,130,246,0.08)",
};

const STEPS = [
  { label: "Property", icon: Building2 },
  { label: "Account", icon: User },
  { label: "Configuration", icon: Settings },
  { label: "Review", icon: ClipboardCheck },
];

const PLANS = [
  {
    id: "standard",
    name: "Standard",
    subtitle: "Essential toolkit",
    price: 49,
    features: ["Digital Menu", "Basic Analytics", "5 Staff Accounts"],
  },
  {
    id: "professional",
    name: "Professional",
    subtitle: "Core ecosystem access",
    price: 149,
    features: ["Everything in Standard", "AI Analytics", "Unlimited Staff", "API Access"],
    recommended: true,
  },
  {
    id: "max",
    name: "Max",
    subtitle: "Enterprise suite",
    price: 399,
    features: ["Everything in Pro", "Custom Domain", "Priority Support", "White-label"],
  },
];

const MODULES = [
  { id: "digital_menu", name: "Digital Menu Management", icon: "🍽", desc: "Dynamic QR menus and real-time updates." },
  { id: "payments", name: "Payments & Billing", icon: "💳", desc: "Integrated POS and secure payment processing." },
  { id: "kot_cot", name: "KOT & COT", icon: "📋", desc: "Kitchen and counter order ticket automation." },
  { id: "ai_analytics", name: "AI Analytics & Reports", icon: "📊", desc: "Deep insights into sales and performance." },
  { id: "inventory", name: "Inventory Management", icon: "📦", desc: "Stock tracking and automated reordering." },
  { id: "guest_ai", name: "Guest AI Dashboard", icon: "🤖", desc: "Personalized guest experiences and AI chat." },
  { id: "room_service", name: "Room Service & Housekeeping", icon: "🛎", desc: "Streamlined staff tasks and guest requests." },
  { id: "loyalty", name: "Loyalty & Offers", icon: "🎁", desc: "Reward programs and targeted promotions." },
];

const CURRENCIES = [
  "USD - US Dollar",
  "EUR - Euro",
  "GBP - British Pound",
  "INR - Indian Rupee",
  "AED - UAE Dirham",
  "SGD - Singapore Dollar",
  "JPY - Japanese Yen",
];

const CATEGORIES = [
  "Luxury Resort",
  "Business Hotel",
  "Boutique Hotel",
  "Fine Dining Restaurant",
  "Casual Dining",
  "Quick Service Restaurant",
  "Cafe & Bistro",
  "Cloud Kitchen",
];

interface WizardData {
  hotelName: string;
  businessLicense: string;
  category: string;
  address: string;
  website: string;
  adminName: string;
  adminEmail: string;
  password: string;
  confirmPassword: string;
  phone: string;
  plan: string;
  modules: string[];
  currency: string;
  languages: string[];
}

export default function AddHotelWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [newLang, setNewLang] = useState("");
  const [data, setData] = useState<WizardData>({
    hotelName: "",
    businessLicense: "",
    category: "",
    address: "",
    website: "",
    adminName: "",
    adminEmail: "",
    password: "",
    confirmPassword: "",
    phone: "",
    plan: "professional",
    modules: ["digital_menu", "payments"],
    currency: "USD - US Dollar",
    languages: ["English"],
  });

  const update = (field: keyof WizardData, value: any) =>
    setData((prev) => ({ ...prev, [field]: value }));

  const toggleModule = (id: string) => {
    setData((prev) => ({
      ...prev,
      modules: prev.modules.includes(id)
        ? prev.modules.filter((m) => m !== id)
        : [...prev.modules, id],
    }));
  };

  const addLanguage = () => {
    if (newLang.trim() && !data.languages.includes(newLang.trim())) {
      update("languages", [...data.languages, newLang.trim()]);
      setNewLang("");
    }
  };

  const removeLanguage = (lang: string) => {
    update("languages", data.languages.filter((l) => l !== lang));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const plan = PLANS.find((p) => p.id === data.plan);
      await fetch(`${getApiHost()}/api/v1/tenants/onboard`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.hotelName,
          num_tables: 10,
          plan_tier: data.plan === "max" ? "enterprise" : data.plan === "standard" ? "starter" : "professional",
          owner_username: data.adminEmail || "admin",
          owner_password: data.password || "admin123",
          merchant_upi_id: null,
          service_charge_pct: 5.0,
        }),
      });
      setStep(5);
    } catch (err) {
      console.error("Onboard failed:", err);
    }
    setSubmitting(false);
  };

  const canGoNext = () => {
    switch (step) {
      case 1: return data.hotelName.trim().length > 0;
      case 2: return data.adminName.trim().length > 0 && data.adminEmail.trim().length > 0;
      case 3: return data.plan.length > 0;
      case 4: return confirmed;
      default: return true;
    }
  };

  const selectedPlan = PLANS.find((p) => p.id === data.plan);

  return (
    <div
      style={{
        minHeight: "100vh",
        background: step === 5 ? "#F5F3FF" : C.bg,
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* ═══ SUCCESS SCREEN (Step 5) ═══ */}
      {step === 5 ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "100vh",
            padding: "2rem",
          }}
        >
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 15 }}
            style={{
              width: "80px",
              height: "80px",
              borderRadius: "50%",
              background: "linear-gradient(135deg, #3B82F6, #2563EB)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "1.5rem",
              boxShadow: "0 8px 30px rgba(59,130,246,0.3)",
            }}
          >
            <Check size={40} color="#FFF" strokeWidth={3} />
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            style={{
              fontSize: "2rem",
              fontWeight: 700,
              color: C.textPrimary,
              marginBottom: "0.5rem",
            }}
          >
            Setup Complete
          </motion.h1>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            style={{
              color: C.textSecondary,
              fontSize: "0.9rem",
              textAlign: "center",
              maxWidth: "380px",
              marginBottom: "2rem",
              lineHeight: 1.6,
            }}
          >
            Congratulations! Your hotel account is now live and ready for operation.
          </motion.p>
          <motion.button
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.7 }}
            onClick={() => navigate("/super-admin")}
            style={{
              padding: "0.85rem 2rem",
              borderRadius: "8px",
              border: "none",
              background: C.gold,
              color: "#0D0D0D",
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.4rem",
            }}
          >
            Go to Dashboard <ChevronRight size={16} />
          </motion.button>
        </div>
      ) : (
        <>
          {/* Header Bar */}
          <div
            style={{
              padding: "0.75rem 2rem",
              borderBottom: `1px solid ${C.border}`,
              background: C.white,
            }}
          >
            <h1
              style={{
                fontSize: "1.1rem",
                fontWeight: 700,
                color: C.gold,
                fontFamily: "'Georgia', serif",
                textAlign: "center",
              }}
            >
              Menukit
            </h1>
          </div>

          {/* Step Progress */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0rem",
              padding: "2rem 2rem 1rem",
              maxWidth: "600px",
              margin: "0 auto",
            }}
          >
            {STEPS.map((s, i) => {
              const stepNum = i + 1;
              const isCompleted = step > stepNum;
              const isCurrent = step === stepNum;

              return (
                <div
                  key={s.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    flex: i < STEPS.length - 1 ? 1 : "none",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "0.4rem",
                    }}
                  >
                    <div
                      style={{
                        width: "36px",
                        height: "36px",
                        borderRadius: "50%",
                        background: isCompleted
                          ? C.goldDark
                          : isCurrent
                          ? "transparent"
                          : "transparent",
                        border: `2px solid ${
                          isCompleted
                            ? C.goldDark
                            : isCurrent
                            ? C.gold
                            : C.borderDark
                        }`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: isCompleted
                          ? "#FFF"
                          : isCurrent
                          ? C.gold
                          : C.textMuted,
                        fontWeight: 700,
                        fontSize: "0.8rem",
                        transition: "all 0.3s",
                      }}
                    >
                      {isCompleted ? (
                        <Check size={16} strokeWidth={3} />
                      ) : (
                        stepNum
                      )}
                    </div>
                    <span
                      style={{
                        fontSize: "0.65rem",
                        fontWeight: isCurrent ? 700 : 500,
                        color: isCurrent ? C.gold : C.textMuted,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {s.label}
                    </span>
                  </div>
                  {i < STEPS.length - 1 && (
                    <div
                      style={{
                        flex: 1,
                        height: "2px",
                        background: isCompleted ? C.gold : C.border,
                        margin: "0 0.5rem",
                        marginBottom: "1.2rem",
                        transition: "background 0.3s",
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Step Content */}
          <div
            style={{
              maxWidth: "640px",
              margin: "0 auto",
              padding: "0 1.5rem 3rem",
            }}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.25 }}
              >
                {/* ═══ STEP 1: Property ═══ */}
                {step === 1 && (
                  <div>
                    <h2
                      style={{
                        fontSize: "1.5rem",
                        fontWeight: 700,
                        color: C.textPrimary,
                        marginBottom: "0.25rem",
                        textAlign: "center",
                      }}
                    >
                      Property Information
                    </h2>
                    <p
                      style={{
                        color: C.textSecondary,
                        fontSize: "0.85rem",
                        textAlign: "center",
                        marginBottom: "2rem",
                      }}
                    >
                      Enter the details for the new hotel property.
                    </p>
                    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                      <FormField label="Hotel Name *" value={data.hotelName} onChange={(v) => update("hotelName", v)} placeholder="The Grand Aurelian" />
                      <FormField label="Business License" value={data.businessLicense} onChange={(v) => update("businessLicense", v)} placeholder="LIC-2023-8942A" />
                      <FormSelect label="Category" value={data.category} onChange={(v) => update("category", v)} options={CATEGORIES} placeholder="Select category..." />
                      <FormField label="Address" value={data.address} onChange={(v) => update("address", v)} placeholder="123 Luxury Lane, Dubai" />
                      <FormField label="Website" value={data.website} onChange={(v) => update("website", v)} placeholder="https://grandaurelian.com" />
                    </div>
                  </div>
                )}

                {/* ═══ STEP 2: Account ═══ */}
                {step === 2 && (
                  <div>
                    <h2
                      style={{
                        fontSize: "1.5rem",
                        fontWeight: 700,
                        color: C.textPrimary,
                        marginBottom: "0.25rem",
                        textAlign: "center",
                      }}
                    >
                      Account Details
                    </h2>
                    <p
                      style={{
                        color: C.textSecondary,
                        fontSize: "0.85rem",
                        textAlign: "center",
                        marginBottom: "2rem",
                      }}
                    >
                      Create the primary administrator account for this property.
                    </p>
                    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                      <FormField label="Administrator Name *" value={data.adminName} onChange={(v) => update("adminName", v)} placeholder="Eleanor Vance" />
                      <FormField label="Administrator Email *" value={data.adminEmail} onChange={(v) => update("adminEmail", v)} placeholder="admin@grandaurelian.com" type="email" />
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                        <FormField label="Password" value={data.password} onChange={(v) => update("password", v)} placeholder="••••••••" type="password" />
                        <FormField label="Confirm Password" value={data.confirmPassword} onChange={(v) => update("confirmPassword", v)} placeholder="••••••••" type="password" />
                      </div>
                      <FormField label="Phone Number (Optional)" value={data.phone} onChange={(v) => update("phone", v)} placeholder="+1 (555) 000-0000" />
                    </div>
                    <p
                      style={{
                        marginTop: "2rem",
                        textAlign: "center",
                        fontSize: "0.7rem",
                        color: C.textMuted,
                      }}
                    >
                      🔒 Secure Onboarding Powered by Menukit
                    </p>
                  </div>
                )}

                {/* ═══ STEP 3: Configuration ═══ */}
                {step === 3 && (
                  <div>
                    <h2
                      style={{
                        fontSize: "1.5rem",
                        fontWeight: 700,
                        color: C.textPrimary,
                        marginBottom: "0.25rem",
                        textAlign: "center",
                      }}
                    >
                      Configuration
                    </h2>
                    <p
                      style={{
                        color: C.textSecondary,
                        fontSize: "0.85rem",
                        textAlign: "center",
                        marginBottom: "2rem",
                      }}
                    >
                      Select the foundation plan and modules for this property.
                    </p>

                    {/* Plan Cards */}
                    <p
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: C.textSecondary,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        marginBottom: "0.75rem",
                      }}
                    >
                      Foundation Plan
                    </p>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(3, 1fr)",
                        gap: "0.75rem",
                        marginBottom: "2rem",
                      }}
                    >
                      {PLANS.map((plan) => (
                        <div
                          key={plan.id}
                          onClick={() => update("plan", plan.id)}
                          style={{
                            padding: "1rem",
                            borderRadius: "10px",
                            border: `2px solid ${data.plan === plan.id ? C.gold : C.border}`,
                            background: data.plan === plan.id ? C.goldLight : C.white,
                            cursor: "pointer",
                            transition: "all 0.2s",
                            position: "relative",
                          }}
                        >
                          {plan.recommended && (
                            <span
                              style={{
                                position: "absolute",
                                top: "-8px",
                                right: "8px",
                                fontSize: "0.55rem",
                                fontWeight: 700,
                                padding: "1px 6px",
                                borderRadius: "4px",
                                background: C.gold,
                                color: "#FFF",
                                textTransform: "uppercase",
                              }}
                            >
                              Recommended
                            </span>
                          )}
                          <p
                            style={{
                              fontWeight: 700,
                              fontSize: "0.9rem",
                              color: C.textPrimary,
                              marginBottom: "0.15rem",
                            }}
                          >
                            {plan.name}
                          </p>
                          <p
                            style={{
                              fontSize: "0.7rem",
                              color: C.textSecondary,
                              marginBottom: "0.5rem",
                            }}
                          >
                            {plan.subtitle}
                          </p>
                          <p
                            style={{
                              fontSize: "1.5rem",
                              fontWeight: 800,
                              color: C.textPrimary,
                            }}
                          >
                            ${plan.price}
                            <span
                              style={{
                                fontSize: "0.8rem",
                                fontWeight: 400,
                                color: C.textSecondary,
                              }}
                            >
                              /mo
                            </span>
                          </p>
                        </div>
                      ))}
                    </div>

                    {/* Modules */}
                    <p
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: C.textSecondary,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        marginBottom: "0.75rem",
                      }}
                    >
                      Select Modules
                    </p>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "0.6rem",
                        marginBottom: "2rem",
                      }}
                    >
                      {MODULES.map((mod) => {
                        const isSelected = data.modules.includes(mod.id);
                        return (
                          <div
                            key={mod.id}
                            onClick={() => toggleModule(mod.id)}
                            style={{
                              padding: "0.75rem",
                              borderRadius: "8px",
                              border: `1px solid ${isSelected ? C.gold : C.border}`,
                              background: isSelected ? C.goldLight : C.white,
                              cursor: "pointer",
                              transition: "all 0.15s",
                              display: "flex",
                              alignItems: "flex-start",
                              gap: "0.5rem",
                            }}
                          >
                            <div
                              style={{
                                width: "18px",
                                height: "18px",
                                borderRadius: "4px",
                                border: `2px solid ${isSelected ? C.gold : C.borderDark}`,
                                background: isSelected ? C.gold : "transparent",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                flexShrink: 0,
                                marginTop: "2px",
                              }}
                            >
                              {isSelected && <Check size={12} color="#FFF" strokeWidth={3} />}
                            </div>
                            <div>
                              <p
                                style={{
                                  fontWeight: 600,
                                  fontSize: "0.8rem",
                                  color: C.textPrimary,
                                  marginBottom: "0.1rem",
                                }}
                              >
                                {mod.icon} {mod.name}
                              </p>
                              <p
                                style={{
                                  fontSize: "0.7rem",
                                  color: C.textMuted,
                                }}
                              >
                                {mod.desc}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Currency & Languages */}
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "1fr 1fr",
                        gap: "1rem",
                      }}
                    >
                      <FormSelect
                        label="Primary Operating Currency"
                        value={data.currency}
                        onChange={(v) => update("currency", v)}
                        options={CURRENCIES}
                      />
                      <div>
                        <label
                          style={{
                            display: "block",
                            fontSize: "0.7rem",
                            fontWeight: 600,
                            color: C.textSecondary,
                            marginBottom: "0.4rem",
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                          }}
                        >
                          Supported Guest Languages
                        </label>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "0.4rem",
                            marginBottom: "0.4rem",
                          }}
                        >
                          {data.languages.map((lang) => (
                            <span
                              key={lang}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "0.3rem",
                                padding: "0.25rem 0.5rem",
                                borderRadius: "4px",
                                background: C.goldLight,
                                border: `1px solid ${C.gold}`,
                                fontSize: "0.7rem",
                                fontWeight: 500,
                                color: C.goldDark,
                              }}
                            >
                              {lang}
                              <X
                                size={12}
                                style={{ cursor: "pointer" }}
                                onClick={() => removeLanguage(lang)}
                              />
                            </span>
                          ))}
                        </div>
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                          <input
                            value={newLang}
                            onChange={(e) => setNewLang(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addLanguage();
                              }
                            }}
                            placeholder="Add language..."
                            style={{
                              flex: 1,
                              padding: "0.45rem 0.65rem",
                              borderRadius: "6px",
                              border: `1px solid ${C.border}`,
                              background: C.white,
                              fontSize: "0.8rem",
                              color: C.textPrimary,
                              outline: "none",
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* ═══ STEP 4: Review & Submit ═══ */}
                {step === 4 && (
                  <div>
                    <h2
                      style={{
                        fontSize: "1.5rem",
                        fontWeight: 700,
                        color: C.textPrimary,
                        marginBottom: "0.25rem",
                        textAlign: "center",
                      }}
                    >
                      Review & Submit
                    </h2>
                    <p
                      style={{
                        color: C.textSecondary,
                        fontSize: "0.85rem",
                        textAlign: "center",
                        marginBottom: "2rem",
                        lineHeight: 1.6,
                      }}
                    >
                      Please carefully review the details below before submitting your application for the Menukit environment.
                    </p>

                    {/* Property Details Card */}
                    <ReviewCard
                      icon="🏨"
                      title="Property Details"
                      onEdit={() => setStep(1)}
                    >
                      <ReviewRow label="Hotel Name" value={data.hotelName || "—"} />
                      <ReviewRow label="License Number" value={data.businessLicense || "—"} />
                      <ReviewRow label="Category" value={data.category || "—"} />
                    </ReviewCard>

                    {/* Account Details Card */}
                    <ReviewCard
                      icon="👤"
                      title="Account Details"
                      onEdit={() => setStep(2)}
                    >
                      <ReviewRow label="Admin Name" value={data.adminName || "—"} />
                      <ReviewRow label="Email Address" value={data.adminEmail || "—"} />
                    </ReviewCard>

                    {/* Plan & Modules Card */}
                    <ReviewCard
                      icon="📦"
                      title="Plan & Modules"
                      onEdit={() => setStep(3)}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "0.6rem 0.85rem",
                          borderRadius: "6px",
                          background: "#F9FAFB",
                          borderLeft: `3px solid ${C.gold}`,
                          marginBottom: "0.75rem",
                        }}
                      >
                        <div>
                          <p
                            style={{
                              fontWeight: 700,
                              fontSize: "0.9rem",
                              color: C.textPrimary,
                            }}
                          >
                            {selectedPlan?.name} Plan
                          </p>
                          <p
                            style={{
                              fontSize: "0.75rem",
                              color: C.textSecondary,
                            }}
                          >
                            {selectedPlan?.subtitle}
                          </p>
                        </div>
                        <p
                          style={{
                            fontWeight: 800,
                            fontSize: "1.1rem",
                            color: C.textPrimary,
                          }}
                        >
                          ${selectedPlan?.price}
                          <span
                            style={{
                              fontSize: "0.75rem",
                              fontWeight: 400,
                              color: C.textSecondary,
                            }}
                          >
                            /mo
                          </span>
                        </p>
                      </div>

                      <p
                        style={{
                          fontSize: "0.75rem",
                          color: C.textSecondary,
                          marginBottom: "0.4rem",
                          fontWeight: 600,
                        }}
                      >
                        Selected Modules
                      </p>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: "0.4rem",
                        }}
                      >
                        {data.modules.map((modId) => {
                          const mod = MODULES.find((m) => m.id === modId);
                          if (!mod) return null;
                          return (
                            <span
                              key={modId}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "0.3rem",
                                padding: "0.3rem 0.65rem",
                                borderRadius: "6px",
                                background: "#111827",
                                color: "#FFF",
                                fontSize: "0.7rem",
                                fontWeight: 600,
                              }}
                            >
                              {mod.icon} {mod.name.split(" ")[0]}
                            </span>
                          );
                        })}
                      </div>
                    </ReviewCard>

                    {/* Confirmation */}
                    <div
                      style={{
                        padding: "1rem",
                        borderRadius: "10px",
                        border: `1px solid ${C.border}`,
                        background: C.white,
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "0.75rem",
                        marginTop: "1rem",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) => setConfirmed(e.target.checked)}
                        style={{
                          width: "18px",
                          height: "18px",
                          accentColor: C.gold,
                          cursor: "pointer",
                          marginTop: "2px",
                          flexShrink: 0,
                        }}
                      />
                      <div>
                        <p
                          style={{
                            fontWeight: 600,
                            fontSize: "0.85rem",
                            color: C.textPrimary,
                            marginBottom: "0.2rem",
                          }}
                        >
                          I confirm that the details provided are accurate
                        </p>
                        <p
                          style={{
                            fontSize: "0.75rem",
                            color: C.textMuted,
                            lineHeight: 1.5,
                          }}
                        >
                          By submitting, you agree to our Terms of Service and acknowledge that you are authorized to act on behalf of the listed property.
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {/* Navigation Buttons */}
            {step <= 4 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: "2rem",
                  paddingTop: "1.5rem",
                  borderTop: `1px solid ${C.border}`,
                }}
              >
                <button
                  onClick={() => {
                    if (step === 1) navigate("/super-admin");
                    else setStep(step - 1);
                  }}
                  style={{
                    padding: "0.7rem 1.5rem",
                    borderRadius: "8px",
                    border: `1px solid ${C.borderDark}`,
                    background: C.white,
                    color: C.textPrimary,
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    transition: "all 0.2s",
                  }}
                >
                  {step === 1 ? "Cancel" : (
                    <>
                      <ChevronLeft size={16} />
                      Back
                    </>
                  )}
                </button>
                <button
                  onClick={() => {
                    if (step === 4) handleSubmit();
                    else setStep(step + 1);
                  }}
                  disabled={!canGoNext() || submitting}
                  style={{
                    padding: "0.7rem 1.5rem",
                    borderRadius: "8px",
                    border: "none",
                    background: canGoNext() && !submitting ? C.gold : C.borderDark,
                    color: canGoNext() && !submitting ? "#0D0D0D" : C.textMuted,
                    fontSize: "0.85rem",
                    fontWeight: 700,
                    cursor: canGoNext() && !submitting ? "pointer" : "not-allowed",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    transition: "all 0.2s",
                  }}
                >
                  {step === 4
                    ? submitting
                      ? "Submitting..."
                      : "Submit Application →"
                    : (
                      <>
                        Continue
                        <ChevronRight size={16} />
                      </>
                    )}
                </button>
              </div>
            )}
          </div>

          {/* Footer */}
          {step === 4 && (
            <div
              style={{
                borderTop: `1px solid ${C.border}`,
                padding: "1rem 2rem",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: "0.7rem",
                color: C.textMuted,
                maxWidth: "640px",
                margin: "0 auto",
                flexWrap: "wrap",
                gap: "0.5rem",
              }}
            >
              <span style={{ fontWeight: 700, color: C.textSecondary }}>Menukit</span>
              <div style={{ display: "flex", gap: "1rem" }}>
                <span style={{ cursor: "pointer" }}>Privacy Policy</span>
                <span style={{ cursor: "pointer" }}>Terms of Service</span>
                <span style={{ cursor: "pointer" }}>Security Standards</span>
              </div>
              <span>© 2024 Menukit. All rights reserved. Secure Onboarding Environment.</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}

/* ── Reusable Form Field ── */
function FormField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div>
      <label
        style={{
          display: "block",
          fontSize: "0.7rem",
          fontWeight: 600,
          color: C.textSecondary,
          marginBottom: "0.4rem",
          textTransform: "uppercase",
          letterSpacing: "0.04em",
        }}
      >
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          width: "100%",
          padding: "0.7rem 0.85rem",
          borderRadius: "6px",
          border: `1px solid ${C.border}`,
          background: C.white,
          color: C.textPrimary,
          fontSize: "0.875rem",
          outline: "none",
          fontFamily: "'Inter', sans-serif",
          boxSizing: "border-box",
          transition: "border-color 0.2s",
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = C.gold; }}
        onBlur={(e) => { e.currentTarget.style.borderColor = C.border; }}
      />
    </div>
  );
}

/* ── Reusable Select ── */
function FormSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
}) {
  return (
    <div>
      <label
        style={{
          display: "block",
          fontSize: "0.7rem",
          fontWeight: 600,
          color: C.textSecondary,
          marginBottom: "0.4rem",
          textTransform: "uppercase",
          letterSpacing: "0.04em",
        }}
      >
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: "100%",
          padding: "0.7rem 0.85rem",
          borderRadius: "6px",
          border: `1px solid ${C.border}`,
          background: C.white,
          color: value ? C.textPrimary : C.textMuted,
          fontSize: "0.875rem",
          outline: "none",
          fontFamily: "'Inter', sans-serif",
          cursor: "pointer",
          boxSizing: "border-box",
        }}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    </div>
  );
}

/* ── Review Card ── */
function ReviewCard({
  icon,
  title,
  onEdit,
  children,
}: {
  icon: string;
  title: string;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        padding: "1.25rem",
        borderRadius: "10px",
        border: `1px solid ${C.border}`,
        background: C.white,
        marginBottom: "1rem",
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
            fontSize: "0.95rem",
            color: C.textPrimary,
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
          }}
        >
          {icon} {title}
        </h3>
        <button
          onClick={onEdit}
          style={{
            background: "none",
            border: "none",
            color: C.gold,
            fontWeight: 600,
            fontSize: "0.8rem",
            cursor: "pointer",
          }}
        >
          Edit
        </button>
      </div>
      {children}
    </div>
  );
}

/* ── Review Row ── */
function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        padding: "0.35rem 0",
      }}
    >
      <span
        style={{ fontSize: "0.8rem", color: C.textSecondary, fontWeight: 500 }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: "0.8rem",
          color: C.textPrimary,
          fontWeight: 600,
          textAlign: "right",
        }}
      >
        {value}
      </span>
    </div>
  );
}
