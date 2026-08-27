/**
 * HeatmapChart — Peak hours visualization for restaurant analytics.
 * ISOLATED COMPONENT — Does NOT modify AnalyticsDashboardPage internals.
 */

import { useMemo } from "react";
import { motion } from "framer-motion";

interface HeatmapData {
  hour: number;
  day: string;
  value: number;
}

interface HeatmapChartProps {
  data: HeatmapData[];
  title?: string;
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

function getColor(value: number, max: number): string {
  if (max === 0) return "rgba(99, 102, 241, 0.05)";
  const intensity = value / max;
  if (intensity < 0.2) return "rgba(99, 102, 241, 0.08)";
  if (intensity < 0.4) return "rgba(99, 102, 241, 0.2)";
  if (intensity < 0.6) return "rgba(168, 85, 247, 0.4)";
  if (intensity < 0.8) return "rgba(236, 72, 153, 0.6)";
  return "rgba(236, 72, 153, 0.85)";
}

export default function HeatmapChart({ data, title = "Peak Hours" }: HeatmapChartProps) {
  const maxValue = useMemo(
    () => Math.max(...data.map((d) => d.value), 1),
    [data]
  );

  const dataMap = useMemo(() => {
    const map: Record<string, number> = {};
    data.forEach((d) => {
      map[`${d.day}-${d.hour}`] = d.value;
    });
    return map;
  }, [data]);

  return (
    <div className="glass rounded-2xl p-5 border border-white/5">
      <h3 className="text-sm font-bold text-white mb-4">{title}</h3>

      <div className="overflow-x-auto">
        <div className="min-w-[600px]">
          {/* Hour Labels */}
          <div className="flex items-center gap-0.5 mb-1 pl-10">
            {HOURS.filter((h) => h % 3 === 0).map((h) => (
              <span
                key={h}
                className="text-[9px] text-gray-500 text-center"
                style={{ width: `${(100 / 8)}%` }}
              >
                {h}:00
              </span>
            ))}
          </div>

          {/* Grid */}
          {DAYS.map((day) => (
            <div key={day} className="flex items-center gap-0.5 mb-0.5">
              <span className="text-[10px] text-gray-400 w-10 text-right pr-2 font-medium">
                {day}
              </span>
              <div className="flex-1 flex gap-0.5">
                {HOURS.map((hour) => {
                  const val = dataMap[`${day}-${hour}`] || 0;
                  return (
                    <motion.div
                      key={`${day}-${hour}`}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: (DAYS.indexOf(day) * 24 + hour) * 0.002 }}
                      className="flex-1 h-5 rounded-sm cursor-crosshair"
                      style={{ backgroundColor: getColor(val, maxValue) }}
                      title={`${day} ${hour}:00 — ${val} orders`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-end gap-2 mt-3">
        <span className="text-[9px] text-gray-500">Less</span>
        {[0.08, 0.2, 0.4, 0.6, 0.85].map((opacity, i) => (
          <div
            key={i}
            className="w-3 h-3 rounded-sm"
            style={{
              backgroundColor:
                i < 2
                  ? `rgba(99, 102, 241, ${opacity})`
                  : `rgba(236, 72, 153, ${opacity})`,
            }}
          />
        ))}
        <span className="text-[9px] text-gray-500">More</span>
      </div>
    </div>
  );
}
