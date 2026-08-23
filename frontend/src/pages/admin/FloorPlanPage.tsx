/**
 * Admin View 1: Floor Plan & Crowd Control
 * - Color-coded 4x5 table grid
 * - Rush Mode toggle + Order Pause button
 * - Station Load bars
 * - Live via ws:admin/crowd
 */

import { useEffect, useState, useCallback } from "react";
import { motion } from "framer-motion";
import {
  Zap,
  Pause,
  Play,
  Users,
  Clock,
  Loader2,
  Trash2,
} from "lucide-react";
import { useAdminStore } from "../../store/admin-store";
import { adminApi } from "../../lib/api";
import { useWebSocket } from "../../lib/websocket";
import type {
  FloorPlanResponse,
  CrowdStatusResponse,
  TableStatus,
  WSEvent,
} from "../../lib/types";

const statusConfig: Record<
  string,
  { color: string; bg: string; label: string; border: string }
> = {
  EMPTY: {
    color: "text-slate-400",
    bg: "bg-slate-800/50",
    label: "Empty",
    border: "border-slate-600/30",
  },
  OCCUPIED_BROWSING: {
    color: "text-blue-400",
    bg: "bg-blue-900/40",
    label: "Browsing",
    border: "border-blue-500/30",
  },
  FOOD_COOKING: {
    color: "text-orange-400",
    bg: "bg-orange-900/40",
    label: "Cooking",
    border: "border-orange-500/30",
  },
  FOOD_SERVED: {
    color: "text-emerald-400",
    bg: "bg-emerald-900/40",
    label: "Dining",
    border: "border-emerald-500/30",
  },
  AWAITING_PAYMENT: {
    color: "text-purple-400",
    bg: "bg-purple-900/40",
    label: "Awaiting Pay",
    border: "border-purple-500/30",
  },
  CASH_VERIFICATION: {
    color: "text-yellow-400",
    bg: "bg-yellow-900/40",
    label: "Cash Verify",
    border: "border-yellow-500/30",
  },
  PAID: {
    color: "text-green-400",
    bg: "bg-green-900/40",
    label: "Paid",
    border: "border-green-500/30",
  },
};

export default function FloorPlanPage() {
  const { jwt, floor_plan, setFloorPlan, updateTableStatus } = useAdminStore();

  const [crowdStatus, setCrowdStatus] = useState<CrowdStatusResponse | null>(
    null
  );
  const [stationLoads, setStationLoads] = useState<
    { name: string; count: number }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Load floor plan and crowd status
  useEffect(() => {
    if (jwt) {
      loadData();
    }
  }, [jwt]);

  const loadData = async () => {
    try {
      const [fpData, csData, slData] = await Promise.all([
        adminApi.getFloorPlan(jwt!) as Promise<FloorPlanResponse>,
        adminApi.getCrowdStatus(jwt!) as Promise<CrowdStatusResponse>,
        adminApi.getStationLoads(jwt!) as Promise<{
          stations: { name: string; count: number }[];
        }>,
      ]);
      setFloorPlan(fpData.tables);
      setCrowdStatus(csData);
      setStationLoads(slData.stations || []);
    } catch {
      // Use default empty state
    } finally {
      setLoading(false);
    }
  };

  // WebSocket for real-time table updates
  const handleWSMessage = useCallback(
    (event: WSEvent) => {
      if (event.event === "table_status") {
        updateTableStatus(
          event.table_id as number,
          event.status as string,
          event.customer_name as string | undefined
        );
      }
    },
    [updateTableStatus]
  );

  useWebSocket({
    channel: "admin/crowd",
    onMessage: handleWSMessage,
    enabled: !!jwt,
  });

  const handleToggleRush = async () => {
    if (!jwt || !crowdStatus) return;
    setActionLoading("rush");
    try {
      const newEnabled = !crowdStatus.rush_mode_active;
      await adminApi.toggleRushMode(
        { enabled: newEnabled, buffer_min: 10 },
        jwt
      );
      setCrowdStatus((prev) =>
        prev
          ? {
              ...prev,
              rush_mode_active: newEnabled,
              rush_buffer_min: newEnabled ? 10 : 0,
            }
          : prev
      );
    } catch {
      // Error silently
    } finally {
      setActionLoading(null);
    }
  };

  const handlePauseOrders = async () => {
    if (!jwt) return;
    setActionLoading("pause");
    try {
      await adminApi.pauseOrders({ duration_min: 10 }, jwt);
      setCrowdStatus((prev) =>
        prev
          ? { ...prev, orders_paused: true, pause_remaining_sec: 600 }
          : prev
      );
    } catch {
      // Error silently
    } finally {
      setActionLoading(null);
    }
  };

  const handleClearTable = async (tableId: number) => {
    if (!jwt) return;
    setActionLoading(`clear-${tableId}`);
    try {
      await adminApi.clearTable(tableId, jwt);
      updateTableStatus(tableId, "EMPTY");
    } catch {
      // Error silently
    } finally {
      setActionLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={32} className="animate-spin text-purple-400" />
      </div>
    );
  }

  const occupied = floor_plan.filter((t) => t.status !== "EMPTY").length;

  return (
    <div className="space-y-6">
      {/* ---- KPI Cards ---- */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          label="Total Tables"
          value={floor_plan.length.toString()}
          icon={<Users size={18} />}
          color="text-purple-400"
        />
        <KPICard
          label="Occupied"
          value={occupied.toString()}
          icon={<Users size={18} />}
          color="text-blue-400"
        />
        <KPICard
          label="Active Orders"
          value={(crowdStatus?.active_orders_count || 0).toString()}
          icon={<Clock size={18} />}
          color="text-orange-400"
        />
        <KPICard
          label="Rush Mode"
          value={crowdStatus?.rush_mode_active ? "ACTIVE" : "OFF"}
          icon={<Zap size={18} />}
          color={
            crowdStatus?.rush_mode_active
              ? "text-red-400"
              : "text-emerald-400"
          }
        />
      </div>

      {/* ---- Crowd Controls ---- */}
      <div className="glass rounded-2xl p-5">
        <h3 className="text-sm font-semibold mb-4 flex items-center gap-2">
          <Zap size={16} className="text-amber-400" />
          Crowd Control
        </h3>
        <div className="flex flex-wrap gap-3">
          <motion.button
            onClick={handleToggleRush}
            disabled={actionLoading === "rush"}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`px-5 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 transition-all cursor-pointer ${
              crowdStatus?.rush_mode_active
                ? "bg-red-500/20 text-red-400 border border-red-500/30"
                : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
            }`}
          >
            {actionLoading === "rush" ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Zap size={14} />
            )}
            {crowdStatus?.rush_mode_active
              ? "Disable Rush Mode"
              : "Enable Rush Mode (+10m)"}
          </motion.button>

          <motion.button
            onClick={handlePauseOrders}
            disabled={
              actionLoading === "pause" || crowdStatus?.orders_paused
            }
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className={`px-5 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 transition-all cursor-pointer ${
              crowdStatus?.orders_paused
                ? "bg-red-500/20 text-red-400 border border-red-500/30"
                : "bg-white/5 text-[var(--color-text-secondary)] border border-[var(--color-border)]"
            }`}
          >
            {actionLoading === "pause" ? (
              <Loader2 size={14} className="animate-spin" />
            ) : crowdStatus?.orders_paused ? (
              <Play size={14} />
            ) : (
              <Pause size={14} />
            )}
            {crowdStatus?.orders_paused
              ? "Orders Paused"
              : "Pause Orders (10m)"}
          </motion.button>
        </div>
      </div>

      {/* ---- Station Loads ---- */}
      {stationLoads.length > 0 && (
        <div className="glass rounded-2xl p-5">
          <h3 className="text-sm font-semibold mb-4">Station Load</h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {stationLoads.map((station) => (
              <div
                key={station.name}
                className="bg-white/5 rounded-xl p-3 text-center"
              >
                <p className="text-xs text-[var(--color-text-muted)] mb-1">
                  {station.name}
                </p>
                <p className="text-xl font-bold">{station.count}</p>
                <div className="mt-2 h-1.5 rounded-full bg-white/5 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 to-cyan-500 transition-all"
                    style={{
                      width: `${Math.min(
                        (station.count / 20) * 100,
                        100
                      )}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---- Floor Plan Grid ---- */}
      <div className="glass rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold">Floor Plan</h3>
          <div className="flex gap-3 flex-wrap">
            {Object.entries(statusConfig).map(([key, cfg]) => (
              <span
                key={key}
                className={`flex items-center gap-1 text-[10px] ${cfg.color}`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${cfg.bg.replace(
                    /\/\d+/,
                    ""
                  )} ${key === "CASH_VERIFICATION" ? "animate-pulse" : ""}`}
                  style={{
                    backgroundColor:
                      key === "EMPTY"
                        ? "#475569"
                        : key === "OCCUPIED_BROWSING"
                        ? "#3b82f6"
                        : key === "FOOD_COOKING"
                        ? "#f97316"
                        : key === "FOOD_SERVED"
                        ? "#10b981"
                        : key === "AWAITING_PAYMENT"
                        ? "#a855f7"
                        : key === "CASH_VERIFICATION"
                        ? "#eab308"
                        : "#22c55e",
                  }}
                />
                {cfg.label}
              </span>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-4 lg:grid-cols-5 gap-3">
          {(floor_plan.length > 0
            ? floor_plan
            : Array.from({ length: 20 }, (_, i) => ({
                table_id: i + 1,
                status: "EMPTY",
                capacity: 4,
                is_occupied: false,
                customer_name: null,
                current_order_id: null,
              }))
          ).map((table: TableStatus) => {
            const cfg = statusConfig[table.status] || statusConfig.EMPTY;
            const isCashVerify = table.status === "CASH_VERIFICATION";
            const isPaid = table.status === "PAID";

            return (
              <motion.div
                key={table.table_id}
                whileHover={{ scale: 1.05 }}
                className={`rounded-xl p-3 border cursor-pointer transition-all ${cfg.bg} ${cfg.border} ${
                  isCashVerify ? "animate-pulse-glow" : ""
                }`}
              >
                <div className="text-center">
                  <p className={`text-lg font-bold ${cfg.color}`}>
                    #{table.table_id}
                  </p>
                  <p className="text-[10px] text-[var(--color-text-muted)] mt-0.5">
                    {cfg.label}
                  </p>
                  {table.customer_name && (
                    <p className="text-[10px] text-[var(--color-text-secondary)] mt-1 truncate">
                      {table.customer_name}
                    </p>
                  )}
                  {isPaid && (
                    <button
                      onClick={() => handleClearTable(table.table_id)}
                      disabled={actionLoading === `clear-${table.table_id}`}
                      className="mt-2 px-2 py-1 rounded-lg bg-slate-700/50 text-[10px] text-slate-300 flex items-center gap-1 mx-auto hover:bg-slate-600/50 transition-colors cursor-pointer"
                    >
                      {actionLoading === `clear-${table.table_id}` ? (
                        <Loader2 size={10} className="animate-spin" />
                      ) : (
                        <Trash2 size={10} />
                      )}
                      Clear
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// KPI Card component
function KPICard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  color: string;
}) {
  return (
    <div className="glass rounded-xl p-4">
      <div className={`flex items-center gap-2 mb-2 ${color}`}>{icon}</div>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs text-[var(--color-text-muted)] mt-1">{label}</p>
    </div>
  );
}
