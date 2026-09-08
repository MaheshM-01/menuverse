/**
 * UserManagementPage — Manage platform admins, editors, support staff.
 * Matches PDF page 10. Light theme sidebar variant.
 * Connected to backend API and InviteUserModal.
 */

import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Search, UserPlus, Filter } from "lucide-react";
import InviteUserModal from "../../components/super-admin/InviteUserModal";
import { getApiHost } from "../../lib/api";

const C = {
  bg: "#141414",
  cardBg: "#1A1A1A",
  gold: "#C5A572",
  goldHover: "#D4B88A",
  textPrimary: "#FFFFFF",
  textSecondary: "#8A8A8A",
  textMuted: "#555555",
  border: "#1F1F1F",
  green: "#22C55E",
  red: "#EF4444",
};

const ROLE_BADGES: Record<string, { bg: string; text: string }> = {
  Admin: { bg: "rgba(197,165,114,0.15)", text: "#C5A572" },
  Editor: { bg: "rgba(59,130,246,0.15)", text: "#60A5FA" },
  Support: { bg: "rgba(34,197,94,0.15)", text: "#4ADE80" },
};

const INITIAL_USERS = [
  { name: "Alex Mercer", email: "alex.mercer@menukit.com", role: "Admin", status: "Active", lastLogin: "Today, 09:41 AM" },
  { name: "Sarah Jenkins", email: "sarah.j@menukit.com", role: "Editor", status: "Active", lastLogin: "Yesterday, 14:20 PM" },
  { name: "Emily Chen", email: "emily.chen@menukit.com", role: "Support", status: "Inactive", lastLogin: "Oct 12, 2023" },
  { name: "Marcus Wright", email: "marcus.w@menukit.com", role: "Admin", status: "Active", lastLogin: "Today, 11:03 AM" },
  { name: "Priya Sharma", email: "priya.s@menukit.com", role: "Editor", status: "Active", lastLogin: "Aug 24, 2024" },
];

export default function UserManagementPage() {
  const [users, setUsers] = useState<any[]>(INITIAL_USERS);
  const [tab, setTab] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showInviteModal, setShowInviteModal] = useState(false);

  useEffect(() => {
    fetch(`${getApiHost()}/api/v1/super-admin/users`)
      .then((r) => r.json())
      .then((data) => {
        if (data.users && data.users.length > 0) {
          setUsers(
            data.users.map((u: any) => ({
              name: u.name,
              email: u.email,
              role: u.role,
              status: u.status,
              lastLogin: u.last_login,
            }))
          );
        }
      })
      .catch((err) => console.error(err));
  }, []);

  const handleUserInvited = (newUser: { name: string; email: string; role: string }) => {
    setUsers((prev) => [
      {
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        status: "Active",
        lastLogin: "Just now (Invited)",
      },
      ...prev,
    ]);
  };

  const tabs = [
    { id: "all", label: `All (${users.length})` },
    { id: "active", label: "Active" },
    { id: "inactive", label: "Inactive" },
  ];

  const filtered = users
    .filter((u) => {
      if (tab === "active") return u.status === "Active";
      if (tab === "inactive") return u.status === "Inactive";
      return true;
    })
    .filter(
      (u) =>
        !searchQuery ||
        u.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.email.toLowerCase().includes(searchQuery.toLowerCase())
    );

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
            User Management
          </h1>
          <p style={{ fontSize: "0.85rem", color: C.textSecondary }}>
            Manage administrators, editors, and support staff across the platform.
          </p>
        </div>
        <button
          onClick={() => setShowInviteModal(true)}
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
          <UserPlus size={16} />
          Invite New User
        </button>
      </div>

      {/* Table Card */}
      <div
        style={{
          background: C.cardBg,
          borderRadius: "12px",
          border: `1px solid ${C.border}`,
          overflow: "hidden",
        }}
      >
        {/* Tabs + Filter */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "0.75rem 1rem",
            borderBottom: `1px solid ${C.border}`,
          }}
        >
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                style={{
                  padding: "0.4rem 0.75rem",
                  borderRadius: "6px",
                  border: tab === t.id ? `1px solid ${C.gold}` : `1px solid ${C.border}`,
                  background: tab === t.id ? "rgba(197,165,114,0.1)" : "transparent",
                  color: tab === t.id ? C.gold : C.textSecondary,
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  transition: "all 0.15s",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div style={{ position: "relative" }}>
            <Search size={14} color="#8A8A8A" style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }} />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search users..."
              style={{
                padding: "0.4rem 0.75rem 0.4rem 2rem",
                borderRadius: "6px",
                border: `1px solid ${C.border}`,
                background: "#141414",
                color: "#FFF",
                fontSize: "0.8rem",
                outline: "none",
              }}
            />
          </div>
        </div>

        {/* Table */}
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr style={{ borderBottom: `1px solid ${C.border}` }}>
              {["NAME", "ROLE", "STATUS", "LAST LOGIN"].map((h) => (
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
            {filtered.map((user, i) => {
              const roleBadge = ROLE_BADGES[user.role] || ROLE_BADGES.Support;
              const isActive = user.status === "Active";
              const initials = user.name
                .split(" ")
                .map((n: string) => n.charAt(0))
                .join("")
                .toUpperCase();

              return (
                <motion.tr
                  key={user.email + i}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: i * 0.05 }}
                  style={{
                    borderBottom: `1px solid ${C.border}`,
                    transition: "background 0.15s",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.02)";
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background = "transparent";
                  }}
                >
                  {/* Name + Email */}
                  <td style={{ padding: "0.85rem 1rem" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "50%",
                          background: `linear-gradient(135deg, ${C.gold}, ${C.goldHover})`,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#0D0D0D",
                          fontWeight: 700,
                          fontSize: "0.7rem",
                          flexShrink: 0,
                        }}
                      >
                        {initials}
                      </div>
                      <div>
                        <p style={{ fontWeight: 600, color: C.textPrimary, fontSize: "0.85rem", margin: 0 }}>
                          {user.name}
                        </p>
                        <p style={{ fontSize: "0.75rem", color: C.textMuted, margin: "2px 0 0" }}>
                          {user.email}
                        </p>
                      </div>
                    </div>
                  </td>

                  {/* Role */}
                  <td style={{ padding: "0.85rem 1rem" }}>
                    <span
                      style={{
                        padding: "0.2rem 0.6rem",
                        borderRadius: "4px",
                        background: roleBadge.bg,
                        color: roleBadge.text,
                        fontSize: "0.7rem",
                        fontWeight: 600,
                      }}
                    >
                      {user.role}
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
                        color: isActive ? C.green : C.textMuted,
                      }}
                    >
                      <span style={{ width: "7px", height: "7px", borderRadius: "50%", background: isActive ? C.green : "#6B7280" }} />
                      {user.status}
                    </span>
                  </td>

                  {/* Last Login */}
                  <td style={{ padding: "0.85rem 1rem", color: C.textSecondary, fontSize: "0.8rem" }}>
                    {user.lastLogin}
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>

        {/* Pagination */}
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
            Showing 1 to {filtered.length} of {users.length} entries
          </span>
        </div>
      </div>

      {/* Invite User Modal */}
      <InviteUserModal
        isOpen={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        onSuccess={handleUserInvited}
      />
    </div>
  );
}
