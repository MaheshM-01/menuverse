/**
 * WelcomeGreeting — Time-based personalized greeting.
 * Shows "Good Morning 🌅", "Good Afternoon ☀️", "Good Evening 🌆"
 * + customer name if available + loyalty badge for repeat visits.
 * ISOLATED COMPONENT — used in TenantLandingPage.
 */

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Crown, Heart, Sparkles } from "lucide-react";

interface WelcomeGreetingProps {
  customerName?: string;
  tenantName?: string;
}

function getTimeGreeting(): { text: string; emoji: string; gradient: string } {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return {
      text: "Good Morning",
      emoji: "🌅",
      gradient: "from-amber-400 via-orange-400 to-yellow-300",
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      text: "Good Afternoon",
      emoji: "☀️",
      gradient: "from-yellow-400 via-amber-400 to-orange-400",
    };
  }
  if (hour >= 17 && hour < 21) {
    return {
      text: "Good Evening",
      emoji: "🌆",
      gradient: "from-purple-400 via-pink-400 to-indigo-400",
    };
  }
  return {
    text: "Good Night",
    emoji: "🌙",
    gradient: "from-indigo-400 via-purple-500 to-blue-500",
  };
}

// Track visit count in localStorage
const VISIT_KEY = "menukit_visit_count";

function getVisitCount(): number {
  try {
    return parseInt(localStorage.getItem(VISIT_KEY) || "0", 10);
  } catch {
    return 0;
  }
}

function incrementVisitCount(): number {
  try {
    const count = getVisitCount() + 1;
    localStorage.setItem(VISIT_KEY, String(count));
    return count;
  } catch {
    return 1;
  }
}

export default function WelcomeGreeting({
  customerName,
  tenantName,
}: WelcomeGreetingProps) {
  const [visitCount, setVisitCount] = useState(0);
  const greeting = getTimeGreeting();

  useEffect(() => {
    const count = incrementVisitCount();
    setVisitCount(count);
  }, []);

  const isReturning = visitCount > 1;
  const isLoyal = visitCount >= 5;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="text-center space-y-2"
    >
      {/* Animated Emoji */}
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.2, type: "spring", stiffness: 300 }}
        className="text-4xl"
      >
        {greeting.emoji}
      </motion.div>

      {/* Greeting Text */}
      <motion.h2
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className={`text-2xl font-extrabold bg-gradient-to-r ${greeting.gradient} bg-clip-text text-transparent`}
      >
        {greeting.text}
        {customerName ? `, ${customerName}!` : "!"}
      </motion.h2>

      {/* Returning Customer Message */}
      {isReturning && (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.5 }}
          className="flex items-center justify-center gap-2"
        >
          {isLoyal ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-yellow-500/20 border border-amber-500/30 text-amber-300 text-xs font-bold">
              <Crown size={13} className="text-amber-400" />
              Loyal Guest • Visit #{visitCount}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-300 text-xs font-semibold">
              <Heart size={12} className="text-pink-400" />
              Welcome back! Visit #{visitCount}
            </span>
          )}
        </motion.div>
      )}

      {/* Restaurant Welcome */}
      {tenantName && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.6 }}
          className="text-sm text-gray-400 flex items-center justify-center gap-1.5"
        >
          <Sparkles size={14} className="text-purple-400" />
          Welcome to{" "}
          <span className="font-semibold text-white">{tenantName}</span>
        </motion.p>
      )}
    </motion.div>
  );
}
