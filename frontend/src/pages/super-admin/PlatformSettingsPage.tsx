/**
 * PlatformSettingsPage — Multi-tab settings: General, Security, Notifications, API, Branding.
 * Matches PDF page 11. Dark theme with sub-navigation tabs.
 */

import { useState } from "react";

const C = {
  bg: "#141414",
  cardBg: "#1A1A1A",
  gold: "#C5A572",
  goldHover: "#D4B88A",
  goldDark: "#6B5C2A",
  goldLight: "rgba(197,165,114,0.1)",
  textPrimary: "#FFFFFF",
  textSecondary: "#8A8A8A",
  textMuted: "#555555",
  border: "#1F1F1F",
  borderLight: "#2A2A2A",
  inputBg: "#242424",
};

const SUB_TABS = ["General", "Security", "Notifications", "API", "Branding"];

export default function PlatformSettingsPage() {
  const [activeTab, setActiveTab] = useState("General");
  const [platformName, setPlatformName] = useState("Menukit");
  const [supportEmail, setSupportEmail] = useState("admin@menukit.com");
  const [timezone, setTimezone] = useState("EST (Eastern Standard Time)");
  const [require2FA, setRequire2FA] = useState(true);
  const [strictPwReset, setStrictPwReset] = useState(false);

  return (
    <div style={{ padding: "1.75rem 2rem", fontFamily: "'Inter', sans-serif" }}>
      {/* Header */}
      <h1
        style={{
          fontSize: "1.75rem",
          fontWeight: 700,
          color: C.textPrimary,
          marginBottom: "1.5rem",
        }}
      >
        Platform Settings
      </h1>

      <div
        style={{
          display: "flex",
          gap: "2rem",
          alignItems: "flex-start",
        }}
      >
        {/* Sub Navigation */}
        <div
          style={{
            minWidth: "160px",
            display: "flex",
            flexDirection: "column",
            gap: "0.25rem",
          }}
        >
          {SUB_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              style={{
                padding: "0.65rem 0.85rem",
                borderRadius: "6px",
                border: "none",
                background: activeTab === tab ? C.goldLight : "transparent",
                color: activeTab === tab ? C.gold : C.textSecondary,
                fontSize: "0.85rem",
                fontWeight: activeTab === tab ? 600 : 500,
                cursor: "pointer",
                textAlign: "left",
                transition: "all 0.15s",
                borderLeft: activeTab === tab ? `3px solid ${C.gold}` : "3px solid transparent",
                fontFamily: "'Inter', sans-serif",
              }}
              onMouseEnter={(e) => {
                if (activeTab !== tab) e.currentTarget.style.background = "rgba(255,255,255,0.03)";
              }}
              onMouseLeave={(e) => {
                if (activeTab !== tab) e.currentTarget.style.background = "transparent";
              }}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Content */}
        <div style={{ flex: 1 }}>
          {activeTab === "General" && (
            <>
              {/* General Details */}
              <div
                style={{
                  background: C.cardBg,
                  borderRadius: "12px",
                  border: `1px solid ${C.border}`,
                  padding: "1.5rem",
                  marginBottom: "1.5rem",
                }}
              >
                <h2
                  style={{
                    fontWeight: 700,
                    fontSize: "1.1rem",
                    color: C.textPrimary,
                    marginBottom: "0.25rem",
                  }}
                >
                  General Details
                </h2>
                <p
                  style={{
                    fontSize: "0.8rem",
                    color: C.textSecondary,
                    marginBottom: "1.5rem",
                  }}
                >
                  Manage the core identity and global settings for the Menukit platform.
                </p>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "1.25rem",
                  }}
                >
                  <SettingsInput
                    label="Platform Name"
                    value={platformName}
                    onChange={setPlatformName}
                  />
                  <SettingsInput
                    label="Support Email"
                    value={supportEmail}
                    onChange={setSupportEmail}
                  />
                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: C.textSecondary,
                        marginBottom: "0.4rem",
                      }}
                    >
                      System Timezone
                    </label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "0.7rem 0.85rem",
                        borderRadius: "8px",
                        border: `1px solid ${C.borderLight}`,
                        background: C.inputBg,
                        color: C.textPrimary,
                        fontSize: "0.875rem",
                        outline: "none",
                        cursor: "pointer",
                        fontFamily: "'Inter', sans-serif",
                        boxSizing: "border-box",
                      }}
                    >
                      <option>EST (Eastern Standard Time)</option>
                      <option>PST (Pacific Standard Time)</option>
                      <option>CST (Central Standard Time)</option>
                      <option>GMT (Greenwich Mean Time)</option>
                      <option>IST (India Standard Time)</option>
                      <option>CET (Central European Time)</option>
                      <option>JST (Japan Standard Time)</option>
                    </select>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    marginTop: "1.5rem",
                  }}
                >
                  <button
                    style={{
                      padding: "0.65rem 1.5rem",
                      borderRadius: "8px",
                      border: "none",
                      background: C.gold,
                      color: "#0D0D0D",
                      fontWeight: 700,
                      fontSize: "0.8rem",
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = C.goldHover; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = C.gold; }}
                  >
                    Save Changes
                  </button>
                </div>
              </div>

              {/* Security Protocols */}
              <div
                style={{
                  background: C.cardBg,
                  borderRadius: "12px",
                  border: `1px solid ${C.border}`,
                  padding: "1.5rem",
                }}
              >
                <h2
                  style={{
                    fontWeight: 700,
                    fontSize: "1.1rem",
                    color: C.textPrimary,
                    marginBottom: "0.25rem",
                  }}
                >
                  Security Protocols
                </h2>
                <p
                  style={{
                    fontSize: "0.8rem",
                    color: C.textSecondary,
                    marginBottom: "1.5rem",
                  }}
                >
                  Enforce platform-wide security measures for all administrator accounts.
                </p>

                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "1rem",
                  }}
                >
                  <ToggleRow
                    title="Require Two-Factor Authentication"
                    description="Force all admin users to configure 2FA upon their next login."
                    checked={require2FA}
                    onChange={setRequire2FA}
                  />
                  <ToggleRow
                    title="Strict Password Reset Protocol"
                    description="Require Super Admin approval for standard user password resets."
                    checked={strictPwReset}
                    onChange={setStrictPwReset}
                  />
                </div>
              </div>
            </>
          )}

          {activeTab === "Security" && (
            <PlaceholderTab title="Security Settings" desc="Advanced security configurations, IP whitelisting, and session management." />
          )}
          {activeTab === "Notifications" && (
            <PlaceholderTab title="Notification Preferences" desc="Configure email, SMS, and push notification settings for platform events." />
          )}
          {activeTab === "API" && (
            <PlaceholderTab title="API Configuration" desc="Manage API keys, rate limits, and webhook endpoints." />
          )}
          {activeTab === "Branding" && (
            <PlaceholderTab title="Branding & White-Label" desc="Customize platform appearance, logos, and color themes for tenant-facing interfaces." />
          )}
        </div>
      </div>
    </div>
  );
}

/* ── Settings Input ── */
function SettingsInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div>
      <label
        style={{
          display: "block",
          fontSize: "0.75rem",
          fontWeight: 600,
          color: C.textSecondary,
          marginBottom: "0.4rem",
        }}
      >
        {label}
      </label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: "100%",
          padding: "0.7rem 0.85rem",
          borderRadius: "8px",
          border: `1px solid ${C.borderLight}`,
          background: C.inputBg,
          color: C.textPrimary,
          fontSize: "0.875rem",
          outline: "none",
          fontFamily: "'Inter', sans-serif",
          boxSizing: "border-box",
          transition: "border-color 0.2s",
        }}
        onFocus={(e) => { e.currentTarget.style.borderColor = C.gold; }}
        onBlur={(e) => { e.currentTarget.style.borderColor = C.borderLight; }}
      />
    </div>
  );
}

/* ── Toggle Row ── */
function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "1rem",
        borderRadius: "8px",
        background: "rgba(255,255,255,0.02)",
        border: `1px solid ${C.border}`,
      }}
    >
      <div>
        <p style={{ fontWeight: 600, fontSize: "0.875rem", color: C.textPrimary, marginBottom: "0.2rem" }}>
          {title}
        </p>
        <p style={{ fontSize: "0.75rem", color: C.textMuted }}>
          {description}
        </p>
      </div>
      <button
        onClick={() => onChange(!checked)}
        style={{
          width: "44px",
          height: "24px",
          borderRadius: "12px",
          border: "none",
          background: checked ? C.gold : "#3A3A3A",
          cursor: "pointer",
          position: "relative",
          transition: "background 0.2s",
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: "18px",
            height: "18px",
            borderRadius: "50%",
            background: "#FFF",
            position: "absolute",
            top: "3px",
            left: checked ? "23px" : "3px",
            transition: "left 0.2s",
            boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
          }}
        />
      </button>
    </div>
  );
}

/* ── Placeholder Tab ── */
function PlaceholderTab({ title, desc }: { title: string; desc: string }) {
  return (
    <div
      style={{
        background: C.cardBg,
        borderRadius: "12px",
        border: `1px solid ${C.border}`,
        padding: "3rem 2rem",
        textAlign: "center",
      }}
    >
      <h2
        style={{
          fontWeight: 700,
          fontSize: "1.25rem",
          color: C.textPrimary,
          marginBottom: "0.5rem",
        }}
      >
        {title}
      </h2>
      <p
        style={{
          fontSize: "0.85rem",
          color: C.textSecondary,
          maxWidth: "400px",
          margin: "0 auto",
        }}
      >
        {desc}
      </p>
      <p
        style={{
          marginTop: "1.5rem",
          fontSize: "0.75rem",
          color: C.textMuted,
        }}
      >
        Coming soon in the next release.
      </p>
    </div>
  );
}
