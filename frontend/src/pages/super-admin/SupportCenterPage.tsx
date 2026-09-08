/**
 * SupportCenterPage — Knowledge base, FAQ, priority support, ticket submission.
 * Matches PDF page 12. Dark theme with gold accents.
 */

import { useState } from "react";
import {
  Search,
  ChevronDown,
  ChevronUp,
  Phone,
  Mail,
  Send,
  Shield,
} from "lucide-react";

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

const POPULAR_TAGS = ["Billing", "User Roles", "API Access"];

const FAQS = [
  {
    q: "How do I reset a hotel manager's password?",
    a: "Navigate to Users → find the user → click the kebab menu → select 'Reset Password'. An email will be sent with instructions.",
  },
  {
    q: "Where can I view platform-wide analytics?",
    a: "Go to the Analytics tab in the sidebar. You can filter by date range, region, and tier to see platform-wide performance metrics.",
  },
  {
    q: "How to handle a suspected security breach?",
    a: "Immediately navigate to Settings → Security to enable lockdown mode. Contact the security team at security@menukit.com and follow the incident response playbook.",
  },
];

export default function SupportCenterPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [openFAQ, setOpenFAQ] = useState<number | null>(null);
  const [issueType, setIssueType] = useState("Bug Report");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");

  const toggleFAQ = (i: number) => setOpenFAQ(openFAQ === i ? null : i);

  return (
    <div style={{ padding: "1.75rem 2rem", fontFamily: "'Inter', sans-serif" }}>
      {/* Header */}
      <h1
        style={{
          fontSize: "1.75rem",
          fontWeight: 700,
          color: C.textPrimary,
          marginBottom: "0.25rem",
        }}
      >
        Support Center
      </h1>
      <p
        style={{
          fontSize: "0.85rem",
          color: C.textSecondary,
          marginBottom: "1.5rem",
        }}
      >
        How can we help you today, Super Admin?
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 1fr",
          gap: "1.25rem",
          alignItems: "start",
        }}
      >
        {/* Left Column */}
        <div>
          {/* Knowledge Base Search */}
          <div
            style={{
              background: C.cardBg,
              borderRadius: "12px",
              border: `1px solid ${C.border}`,
              padding: "1.5rem",
              marginBottom: "1rem",
            }}
          >
            <h3
              style={{
                fontWeight: 700,
                fontSize: "1rem",
                color: C.textPrimary,
                marginBottom: "1rem",
              }}
            >
              Find answers quickly
            </h3>
            <div
              style={{
                display: "flex",
                gap: "0.5rem",
                marginBottom: "1rem",
              }}
            >
              <div style={{ position: "relative", flex: 1 }}>
                <Search
                  size={14}
                  color={C.textMuted}
                  style={{
                    position: "absolute",
                    left: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                  }}
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search the knowledge base..."
                  style={{
                    width: "100%",
                    padding: "0.65rem 0.75rem 0.65rem 2.25rem",
                    borderRadius: "8px",
                    border: `1px solid ${C.borderLight}`,
                    background: C.inputBg,
                    color: C.textPrimary,
                    fontSize: "0.85rem",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </div>
              <button
                style={{
                  padding: "0.65rem 1.25rem",
                  borderRadius: "8px",
                  border: "none",
                  background: C.gold,
                  color: "#0D0D0D",
                  fontWeight: 700,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                }}
              >
                Search
              </button>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <span style={{ fontSize: "0.75rem", color: C.textMuted }}>Popular:</span>
              {POPULAR_TAGS.map((tag) => (
                <span
                  key={tag}
                  style={{
                    padding: "0.25rem 0.6rem",
                    borderRadius: "6px",
                    border: `1px solid ${C.borderLight}`,
                    background: "transparent",
                    color: C.textSecondary,
                    fontSize: "0.7rem",
                    fontWeight: 500,
                    cursor: "pointer",
                    transition: "all 0.15s",
                  }}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* FAQ */}
          <div
            style={{
              background: C.cardBg,
              borderRadius: "12px",
              border: `1px solid ${C.border}`,
              padding: "1.5rem",
            }}
          >
            <h3
              style={{
                fontWeight: 700,
                fontSize: "1rem",
                color: C.textPrimary,
                marginBottom: "1rem",
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              💬 Frequently Asked Questions
            </h3>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.5rem",
              }}
            >
              {FAQS.map((faq, i) => (
                <div
                  key={i}
                  style={{
                    borderRadius: "8px",
                    border: `1px solid ${C.border}`,
                    overflow: "hidden",
                  }}
                >
                  <button
                    onClick={() => toggleFAQ(i)}
                    style={{
                      width: "100%",
                      padding: "0.85rem 1rem",
                      background: "transparent",
                      border: "none",
                      color: C.textPrimary,
                      fontSize: "0.85rem",
                      fontWeight: 500,
                      cursor: "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      textAlign: "left",
                      fontFamily: "'Inter', sans-serif",
                    }}
                  >
                    {faq.q}
                    {openFAQ === i ? (
                      <ChevronUp size={16} color={C.textMuted} />
                    ) : (
                      <ChevronDown size={16} color={C.textMuted} />
                    )}
                  </button>
                  {openFAQ === i && (
                    <div
                      style={{
                        padding: "0 1rem 0.85rem",
                        fontSize: "0.8rem",
                        color: C.textSecondary,
                        lineHeight: 1.6,
                        borderTop: `1px solid ${C.border}`,
                        paddingTop: "0.75rem",
                      }}
                    >
                      {faq.a}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div>
          {/* Priority Support Card */}
          <div
            style={{
              background: `linear-gradient(135deg, ${C.goldDark}, #3D3420)`,
              borderRadius: "12px",
              padding: "1.5rem",
              marginBottom: "1rem",
              border: `1px solid rgba(197,165,114,0.3)`,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginBottom: "0.75rem",
              }}
            >
              <Shield size={16} color={C.gold} />
              <h3
                style={{
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  color: C.gold,
                }}
              >
                Priority Support
              </h3>
            </div>
            <p
              style={{
                fontSize: "0.8rem",
                color: "rgba(255,255,255,0.7)",
                lineHeight: 1.6,
                marginBottom: "1.25rem",
              }}
            >
              As a Super Admin, you have access to 24/7 dedicated engineering support for critical platform issues.
            </p>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "0.6rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Phone size={14} color={C.gold} />
                <div>
                  <p style={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.5)" }}>Direct Line</p>
                  <p style={{ fontSize: "0.85rem", color: C.textPrimary, fontWeight: 600 }}>+1 (800) 555-0199</p>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Mail size={14} color={C.gold} />
                <div>
                  <p style={{ fontSize: "0.7rem", color: "rgba(255,255,255,0.5)" }}>Dedicated Email</p>
                  <p style={{ fontSize: "0.85rem", color: C.textPrimary, fontWeight: 600 }}>admin-ops@menukit.com</p>
                </div>
              </div>
            </div>
          </div>

          {/* Submit Ticket */}
          <div
            style={{
              background: C.cardBg,
              borderRadius: "12px",
              border: `1px solid ${C.border}`,
              padding: "1.5rem",
            }}
          >
            <h3
              style={{
                fontWeight: 700,
                fontSize: "0.95rem",
                color: C.textPrimary,
                marginBottom: "0.25rem",
              }}
            >
              Submit a Ticket
            </h3>
            <p
              style={{
                fontSize: "0.75rem",
                color: C.textMuted,
                marginBottom: "1.25rem",
              }}
            >
              For non-urgent issues or feature requests.
            </p>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
              }}
            >
              {/* Issue Type */}
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: C.textSecondary, marginBottom: "0.3rem" }}>Issue Type</label>
                <select
                  value={issueType}
                  onChange={(e) => setIssueType(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "0.6rem 0.75rem",
                    borderRadius: "8px",
                    border: `1px solid ${C.borderLight}`,
                    background: C.inputBg,
                    color: C.textPrimary,
                    fontSize: "0.85rem",
                    outline: "none",
                    cursor: "pointer",
                    fontFamily: "'Inter', sans-serif",
                    boxSizing: "border-box",
                  }}
                >
                  <option>Bug Report</option>
                  <option>Feature Request</option>
                  <option>Account Issue</option>
                  <option>Security Concern</option>
                  <option>Other</option>
                </select>
              </div>

              {/* Subject */}
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: C.textSecondary, marginBottom: "0.3rem" }}>Subject</label>
                <input
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary"
                  style={{
                    width: "100%",
                    padding: "0.6rem 0.75rem",
                    borderRadius: "8px",
                    border: `1px solid ${C.borderLight}`,
                    background: C.inputBg,
                    color: C.textPrimary,
                    fontSize: "0.85rem",
                    outline: "none",
                    fontFamily: "'Inter', sans-serif",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Description */}
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, color: C.textSecondary, marginBottom: "0.3rem" }}>Description</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Provide details here..."
                  rows={4}
                  style={{
                    width: "100%",
                    padding: "0.6rem 0.75rem",
                    borderRadius: "8px",
                    border: `1px solid ${C.borderLight}`,
                    background: C.inputBg,
                    color: C.textPrimary,
                    fontSize: "0.85rem",
                    outline: "none",
                    resize: "vertical",
                    fontFamily: "'Inter', sans-serif",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Submit */}
              <button
                style={{
                  width: "100%",
                  padding: "0.7rem",
                  borderRadius: "8px",
                  border: "none",
                  background: C.gold,
                  color: "#0D0D0D",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.4rem",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => { e.currentTarget.style.background = C.goldHover; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = C.gold; }}
              >
                <Send size={14} />
                Submit Ticket
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
