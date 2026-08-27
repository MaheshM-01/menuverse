/**
 * ConversionFunnel — Visualizes customer journey conversion rates.
 * Scan QR → Browse Menu → Add to Cart → Place Order → Pay → Review
 * ISOLATED COMPONENT — Does NOT modify AnalyticsDashboardPage internals.
 */

import { motion } from "framer-motion";
import { Eye, ShoppingCart, CreditCard, Star, QrCode, UtensilsCrossed } from "lucide-react";

interface FunnelStep {
  label: string;
  value: number;
  icon: React.ReactNode;
  color: string;
}

interface ConversionFunnelProps {
  steps: FunnelStep[];
  title?: string;
}

export default function ConversionFunnel({
  steps,
  title = "Customer Journey Funnel",
}: ConversionFunnelProps) {
  const maxValue = Math.max(...steps.map((s) => s.value), 1);

  return (
    <div className="glass rounded-2xl p-5 border border-white/5">
      <h3 className="text-sm font-bold text-white mb-5">{title}</h3>

      <div className="space-y-3">
        {steps.map((step, i) => {
          const pct = Math.round((step.value / maxValue) * 100);
          const convRate =
            i > 0 ? Math.round((step.value / steps[i - 1].value) * 100) : 100;

          return (
            <motion.div
              key={step.label}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
              className="flex items-center gap-3"
            >
              {/* Icon */}
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: `${step.color}20` }}
              >
                {step.icon}
              </div>

              {/* Bar */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-gray-300">
                    {step.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">
                      {step.value.toLocaleString()}
                    </span>
                    {i > 0 && (
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                          convRate >= 70
                            ? "bg-emerald-500/20 text-emerald-300"
                            : convRate >= 40
                              ? "bg-amber-500/20 text-amber-300"
                              : "bg-red-500/20 text-red-300"
                        }`}
                      >
                        {convRate}%
                      </span>
                    )}
                  </div>
                </div>
                <div className="h-2 bg-white/5 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ delay: i * 0.1 + 0.2, duration: 0.6 }}
                    className="h-full rounded-full"
                    style={{
                      background: `linear-gradient(90deg, ${step.color}, ${step.color}88)`,
                    }}
                  />
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Generate sample funnel data from analytics counts.
 */
export function buildFunnelSteps(analytics: {
  total_scans?: number;
  total_menu_views?: number;
  total_cart_adds?: number;
  total_orders?: number;
  total_payments?: number;
  total_reviews?: number;
}): FunnelStep[] {
  return [
    {
      label: "QR Scans",
      value: analytics.total_scans || 0,
      icon: <QrCode size={14} style={{ color: "#818cf8" }} />,
      color: "#818cf8",
    },
    {
      label: "Menu Views",
      value: analytics.total_menu_views || 0,
      icon: <UtensilsCrossed size={14} style={{ color: "#a78bfa" }} />,
      color: "#a78bfa",
    },
    {
      label: "Cart Adds",
      value: analytics.total_cart_adds || 0,
      icon: <ShoppingCart size={14} style={{ color: "#c084fc" }} />,
      color: "#c084fc",
    },
    {
      label: "Orders Placed",
      value: analytics.total_orders || 0,
      icon: <Eye size={14} style={{ color: "#e879f9" }} />,
      color: "#e879f9",
    },
    {
      label: "Payments",
      value: analytics.total_payments || 0,
      icon: <CreditCard size={14} style={{ color: "#f472b6" }} />,
      color: "#f472b6",
    },
    {
      label: "Reviews",
      value: analytics.total_reviews || 0,
      icon: <Star size={14} style={{ color: "#fb923c" }} />,
      color: "#fb923c",
    },
  ];
}
