import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  Trophy,
  RotateCcw,
  Sparkles,
  CreditCard,
  ChefHat,
  Bot,
  PartyPopper,
  CheckCircle2,
  Clock,
  Flame,
  ArrowRight,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTableGameSocket } from "../../hooks/useTableGameSocket";
import { useSessionStore } from "../../store/session-store";

type Weapon = "ROCK" | "PAPER" | "SCISSORS";

const WEAPONS: { id: Weapon; name: string; icon: string; beats: string; color: string }[] = [
  {
    id: "ROCK",
    name: "Rock",
    icon: "✊",
    beats: "Scissors",
    color: "#D97706",
  },
  {
    id: "PAPER",
    name: "Paper",
    icon: "✋",
    beats: "Rock",
    color: "#2563EB",
  },
  {
    id: "SCISSORS",
    name: "Scissors",
    icon: "✌️",
    beats: "Paper",
    color: "#7C3AED",
  },
];

export default function BillRouletteGame() {
  const navigate = useNavigate();
  const { tenant_slug, table_id } = useSessionStore();
  const {
    isConnected,
    mySubTab,
    activeCompanions,
    rouletteState,
    startRoulette,
    sendRoulettePick,
    resetRoulette,
  } = useTableGameSocket();

  // Solo / AI dining companions fallback
  const [soloMode, setSoloMode] = useState(false);
  const [soloActive, setSoloActive] = useState(false);
  const [soloCountdown, setSoloCountdown] = useState(0);
  const [soloSavedPick, setSoloSavedPick] = useState<Weapon | null>(null);
  const [soloRevealed, setSoloRevealed] = useState(false);
  const [soloResult, setSoloResult] = useState<{
    picks: Record<string, string>;
    is_tie: boolean;
    losers: string[];
    winners: string[];
    message?: string;
  } | null>(null);

  // Solo countdown ticker
  useEffect(() => {
    let timer: number | undefined;
    if (soloActive && soloCountdown > 0) {
      timer = window.setInterval(() => {
        setSoloCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            resolveSoloRound(soloSavedPick);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [soloActive, soloCountdown, soloSavedPick]);

  const startSoloRound = () => {
    setSoloMode(true);
    setSoloActive(true);
    setSoloCountdown(5);
    setSoloSavedPick(null);
    setSoloRevealed(false);
    setSoloResult(null);
  };

  const handleSoloPick = (weapon: Weapon) => {
    setSoloSavedPick(weapon);
  };

  const resolveSoloRound = (userWeapon: Weapon | null) => {
    const finalUserWeapon: Weapon =
      userWeapon ||
      (["ROCK", "PAPER", "SCISSORS"][Math.floor(Math.random() * 3)] as Weapon);
    const weapons: Weapon[] = ["ROCK", "PAPER", "SCISSORS"];
    const bot1Weapon: Weapon = weapons[Math.floor(Math.random() * 3)];
    const bot2Weapon: Weapon = weapons[Math.floor(Math.random() * 3)];

    const allPicks: Record<string, string> = {
      [mySubTab ? `${mySubTab} (You)` : "You"]: finalUserWeapon,
      "5-B (Chef Bot)": bot1Weapon,
      "5-C (Sommelier)": bot2Weapon,
    };

    const uniqueWeapons = Array.from(
      new Set(Object.values(allPicks))
    );

    let is_tie = false;
    let losers: string[] = [];
    let winners: string[] = [];
    let message = "";

    if (uniqueWeapons.length === 1 || uniqueWeapons.length === 3) {
      is_tie = true;
      message =
        uniqueWeapons.length === 1
          ? "Everyone threw the exact same move! Standoff!"
          : "All 3 weapons in play! Triple deadlock tie!";
    } else {
      const [w1, w2] = uniqueWeapons as Weapon[];
      let winningWeapon: Weapon;
      let losingWeapon: Weapon;
      if (
        (w1 === "ROCK" && w2 === "SCISSORS") ||
        (w1 === "SCISSORS" && w2 === "PAPER") ||
        (w1 === "PAPER" && w2 === "ROCK")
      ) {
        winningWeapon = w1;
        losingWeapon = w2;
      } else {
        winningWeapon = w2;
        losingWeapon = w1;
      }

      losers = Object.keys(allPicks).filter(
        (key) => allPicks[key] === losingWeapon
      );
      winners = Object.keys(allPicks).filter(
        (key) => allPicks[key] === winningWeapon
      );
      message = `${winningWeapon} crushes ${losingWeapon}! Losers buy the feast! 👑`;
    }

    setSoloResult({
      picks: allPicks,
      is_tie,
      losers,
      winners,
      message,
    });
    setSoloRevealed(true);
    setSoloActive(false);
  };

  const resetSolo = () => {
    setSoloActive(false);
    setSoloCountdown(0);
    setSoloSavedPick(null);
    setSoloRevealed(false);
    setSoloResult(null);
  };

  // Determine active flow: Live WebSocket or Solo Mode
  const isLive = !soloMode;
  const isRoundActive = isLive ? rouletteState.active : soloActive;
  const currentCountdown = isLive ? rouletteState.countdown : soloCountdown;
  const currentPick = isLive ? rouletteState.myPick : soloSavedPick;
  const isRevealed = isLive ? rouletteState.revealed : soloRevealed;
  const currentResult = isLive ? rouletteState.result : soloResult;

  const handlePick = (weapon: Weapon) => {
    if (!isRoundActive || isRevealed) return;
    if (isLive) {
      sendRoulettePick(weapon);
    } else {
      handleSoloPick(weapon);
    }
  };

  const handleStart = () => {
    if (isLive) {
      startRoulette();
    } else {
      startSoloRound();
    }
  };

  const handleReset = () => {
    if (isLive) {
      resetRoulette();
    } else {
      resetSolo();
    }
  };

  const goToPayPage = () => {
    const slug = tenant_slug || window.location.pathname.split("/")[2] || "";
    const tbl = table_id || "2";
    navigate(`/r/${slug}/table/${tbl}/pay`);
  };

  const goToMenuPage = () => {
    const slug = tenant_slug || window.location.pathname.split("/")[2] || "";
    const tbl = table_id || "2";
    navigate(`/r/${slug}/table/${tbl}`);
  };

  return (
    <div
      style={{
        background: "linear-gradient(145deg, #1C1A17 0%, #12110F 100%)",
        borderRadius: "20px",
        border: "1.5px solid #C5A572",
        padding: "1.25rem",
        color: "#F5F0E6",
        boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      {/* Header Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid rgba(197, 165, 114, 0.25)",
          paddingBottom: "0.85rem",
          marginBottom: "1rem",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <div
            style={{
              width: "38px",
              height: "38px",
              borderRadius: "10px",
              background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.2rem",
              boxShadow: "0 4px 12px rgba(184, 150, 46, 0.3)",
            }}
          >
            🎲
          </div>
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
              }}
            >
              <h3
                style={{
                  margin: 0,
                  fontSize: "1.05rem",
                  fontWeight: 800,
                  fontFamily: "'Playfair Display', Georgia, serif",
                  color: "#FAF7EE",
                  letterSpacing: "-0.01em",
                }}
              >
                Bill Roulette
              </h3>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  padding: "0.15rem 0.45rem",
                  borderRadius: "10px",
                  background: isLive
                    ? "rgba(34, 197, 94, 0.15)"
                    : "rgba(184, 150, 46, 0.2)",
                  color: isLive ? "#4ADE80" : "#F5D77F",
                  border: isLive
                    ? "1px solid rgba(34, 197, 94, 0.3)"
                    : "1px solid rgba(184, 150, 46, 0.4)",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.25rem",
                }}
              >
                <span
                  style={{
                    width: "6px",
                    height: "6px",
                    borderRadius: "50%",
                    background: isLive ? "#4ADE80" : "#F5D77F",
                  }}
                />
                {isLive ? "Live Table Room" : "AI Table Mode"}
              </span>
            </div>
            <p
              style={{
                margin: 0,
                fontSize: "0.72rem",
                color: "#A89F91",
                marginTop: "0.15rem",
              }}
            >
              Rock • Paper • Scissors showdown — Loser sponsors the table! 👑
            </p>
          </div>
        </div>

        {/* Mode Toggle Button */}
        <button
          onClick={() => {
            if (soloMode) {
              setSoloMode(false);
              resetSolo();
            } else {
              setSoloMode(true);
              resetRoulette();
            }
          }}
          style={{
            background: "rgba(255,255,255,0.06)",
            border: "1px solid rgba(197, 165, 114, 0.3)",
            color: "#E2D9C8",
            borderRadius: "8px",
            padding: "0.35rem 0.6rem",
            fontSize: "0.68rem",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "0.3rem",
          }}
        >
          {soloMode ? <Users size={12} /> : <Bot size={12} />}
          {soloMode ? "Switch Live Table" : "Solo vs AI"}
        </button>
      </div>

      {/* Companions Bar (Live Mode) */}
      {isLive && (
        <div
          style={{
            background: "rgba(0,0,0,0.25)",
            borderRadius: "12px",
            padding: "0.6rem 0.85rem",
            marginBottom: "1rem",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "0.72rem",
            border: "1px solid rgba(255,255,255,0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Users size={14} color="#C5A572" />
            <span style={{ color: "#D1C7B7" }}>
              Your Sub-Tab: <strong style={{ color: "#FAF7EE" }}>{mySubTab || "Table 5-A"}</strong>
            </span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <span style={{ color: "#9CA3AF" }}>Companions:</span>
            {activeCompanions.length === 0 ? (
              <span style={{ color: "#FBBF24", fontWeight: 600 }}>
                1 (Just you — invite friends or try Solo vs AI)
              </span>
            ) : (
              <div style={{ display: "flex", gap: "0.3rem" }}>
                {activeCompanions.map((c) => (
                  <span
                    key={c.sub_tab}
                    style={{
                      background: "rgba(184, 150, 46, 0.2)",
                      border: "1px solid rgba(184, 150, 46, 0.4)",
                      color: "#F5D77F",
                      padding: "0.1rem 0.4rem",
                      borderRadius: "6px",
                      fontWeight: 700,
                      fontSize: "0.68rem",
                    }}
                  >
                    {c.sub_tab}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PHASE 1: LOBBY / PRE-ROUND */}
      {!isRoundActive && !isRevealed && (
        <div
          style={{
            textAlign: "center",
            padding: "1.25rem 0.75rem",
            background: "rgba(255, 255, 255, 0.02)",
            borderRadius: "16px",
            border: "1px dashed rgba(197, 165, 114, 0.3)",
          }}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            style={{ marginBottom: "1rem" }}
          >
            <div
              style={{
                fontSize: "2.8rem",
                marginBottom: "0.5rem",
                filter: "drop-shadow(0 6px 12px rgba(0,0,0,0.5))",
              }}
            >
              ✊ ✋ ✌️
            </div>
            <h4
              style={{
                margin: "0 0 0.4rem",
                fontSize: "1.2rem",
                fontFamily: "'Playfair Display', Georgia, serif",
                color: "#FAF7EE",
              }}
            >
              Who’s Paying the Bill?
            </h4>
            <p
              style={{
                margin: "0 auto",
                maxWidth: "340px",
                fontSize: "0.76rem",
                color: "#A89F91",
                lineHeight: 1.45,
              }}
            >
              Start a synchronized 5-second countdown. Every companion secretly picks a
              weapon. When time expires, all weapons reveal at once! The loser treats the
              table!
            </p>
          </motion.div>

          <div
            style={{
              display: "flex",
              justifyContent: "center",
              gap: "0.6rem",
              marginTop: "1.25rem",
            }}
          >
            <motion.button
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={handleStart}
              style={{
                background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                border: "none",
                borderRadius: "12px",
                padding: "0.75rem 1.75rem",
                color: "#FFFFFF",
                fontWeight: 800,
                fontSize: "0.85rem",
                cursor: "pointer",
                boxShadow: "0 6px 20px rgba(184, 150, 46, 0.35)",
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
              }}
            >
              <Flame size={18} />
              Start Table Showdown 🎲
            </motion.button>

            {isLive && activeCompanions.length === 0 && (
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={startSoloRound}
                style={{
                  background: "rgba(255,255,255,0.08)",
                  border: "1px solid rgba(197, 165, 114, 0.3)",
                  borderRadius: "12px",
                  padding: "0.75rem 1.25rem",
                  color: "#E2D9C8",
                  fontWeight: 700,
                  fontSize: "0.82rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.4rem",
                }}
              >
                <Bot size={16} /> Solo vs Bots
              </motion.button>
            )}
          </div>
        </div>
      )}

      {/* PHASE 2: COUNTDOWN & WEAPON SELECTION */}
      {isRoundActive && !isRevealed && (
        <div style={{ textAlign: "center", padding: "1rem 0" }}>
          {/* Animated Countdown Circle */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              marginBottom: "1.25rem",
            }}
          >
            <motion.div
              key={currentCountdown}
              initial={{ scale: 1.4, opacity: 0.5 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}
              style={{
                width: "72px",
                height: "72px",
                borderRadius: "50%",
                background:
                  currentCountdown <= 2
                    ? "linear-gradient(135deg, #EF4444 0%, #991B1B 100%)"
                    : "linear-gradient(135deg, #B8962E 0%, #785A18 100%)",
                border: "3px solid #FAF7EE",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "2rem",
                fontWeight: 900,
                color: "#FFFFFF",
                boxShadow:
                  currentCountdown <= 2
                    ? "0 0 25px rgba(239, 68, 68, 0.6)"
                    : "0 0 25px rgba(184, 150, 46, 0.5)",
              }}
            >
              {currentCountdown}
            </motion.div>
            <div
              style={{
                marginTop: "0.5rem",
                fontSize: "0.78rem",
                fontWeight: 700,
                color: currentCountdown <= 2 ? "#F87171" : "#F5D77F",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
              }}
            >
              {currentPick ? "Locked in! Waiting for time..." : "Quick! Pick your weapon!"}
            </div>
          </div>

          {/* Weapons 3-Way Grid */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: "0.75rem",
              maxWidth: "380px",
              margin: "0 auto",
            }}
          >
            {WEAPONS.map((w) => {
              const isSelected = currentPick === w.id;
              return (
                <motion.button
                  key={w.id}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handlePick(w.id)}
                  style={{
                    background: isSelected
                      ? "linear-gradient(145deg, #B8962E 0%, #785A18 100%)"
                      : "rgba(255, 255, 255, 0.05)",
                    border: isSelected
                      ? "2px solid #FAF7EE"
                      : "1.5px solid rgba(197, 165, 114, 0.25)",
                    borderRadius: "16px",
                    padding: "1rem 0.5rem",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "0.35rem",
                    boxShadow: isSelected
                      ? "0 8px 24px rgba(184, 150, 46, 0.4)"
                      : "none",
                    position: "relative",
                    transition: "all 0.2s ease",
                  }}
                >
                  <span style={{ fontSize: "2.4rem", lineHeight: 1 }}>{w.icon}</span>
                  <span
                    style={{
                      fontSize: "0.85rem",
                      fontWeight: 800,
                      color: isSelected ? "#FFFFFF" : "#E2D9C8",
                    }}
                  >
                    {w.name}
                  </span>
                  <span
                    style={{
                      fontSize: "0.62rem",
                      color: isSelected ? "#FAF7EE" : "#8E887B",
                    }}
                  >
                    Beats {w.beats}
                  </span>

                  {isSelected && (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      style={{
                        position: "absolute",
                        top: "6px",
                        right: "6px",
                        width: "18px",
                        height: "18px",
                        borderRadius: "50%",
                        background: "#10B981",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <CheckCircle2 size={12} color="#FFFFFF" />
                    </motion.div>
                  )}
                </motion.button>
              );
            })}
          </div>

          {/* Submission status note */}
          {isLive && (
            <div
              style={{
                marginTop: "1rem",
                fontSize: "0.72rem",
                color: "#9CA3AF",
              }}
            >
              Locked in companions:{" "}
              <strong style={{ color: "#F5D77F" }}>
                {rouletteState.picksCount} / {Math.max(2, rouletteState.expectedCount || (activeCompanions.length + 1))}
              </strong>
            </div>
          )}
        </div>
      )}

      {/* PHASE 3: REVEAL & RESULT */}
      {isRevealed && currentResult && (
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{ textAlign: "center" }}
          >
            {/* Header Outcome Banner */}
            <div
              style={{
                padding: "0.85rem 1rem",
                borderRadius: "14px",
                background: currentResult.is_tie
                  ? "rgba(234, 179, 8, 0.15)"
                  : "rgba(220, 38, 38, 0.15)",
                border: currentResult.is_tie
                  ? "1px solid rgba(234, 179, 8, 0.35)"
                  : "1px solid rgba(220, 38, 38, 0.35)",
                marginBottom: "1rem",
              }}
            >
              <div
                style={{
                  fontSize: "1.1rem",
                  fontWeight: 800,
                  fontFamily: "'Playfair Display', Georgia, serif",
                  color: currentResult.is_tie ? "#FBBF24" : "#F87171",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.4rem",
                }}
              >
                {currentResult.is_tie ? (
                  <>🤝 Deadlock Tie!</>
                ) : (
                  <>
                    <Trophy size={18} color="#EF4444" />
                    Table Sponsor Decided!
                  </>
                )}
              </div>
              <p
                style={{
                  margin: "0.25rem 0 0",
                  fontSize: "0.75rem",
                  color: "#E2D9C8",
                }}
              >
                {currentResult.message ||
                  (currentResult.is_tie
                    ? "Deadlock tie! Throw again!"
                    : "Loser sponsors the feast! 👑")}
              </p>
            </div>

            {/* Players Reveal Cards */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${Math.min(3, Object.keys(currentResult.picks).length)}, 1fr)`,
                gap: "0.6rem",
                marginBottom: "1.25rem",
              }}
            >
              {Object.entries(currentResult.picks).map(([subTab, weaponName], idx) => {
                const isLoser = currentResult.losers.includes(subTab);
                const isWinner = currentResult.winners.includes(subTab);
                const weaponDef = WEAPONS.find((w) => w.id === weaponName);

                return (
                  <motion.div
                    key={subTab}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: idx * 0.15 }}
                    style={{
                      background: isLoser
                        ? "linear-gradient(145deg, rgba(153, 27, 27, 0.35) 0%, rgba(69, 10, 10, 0.4) 100%)"
                        : isWinner
                        ? "linear-gradient(145deg, rgba(20, 83, 45, 0.35) 0%, rgba(6, 44, 23, 0.4) 100%)"
                        : "rgba(255, 255, 255, 0.04)",
                      border: isLoser
                        ? "2px solid #EF4444"
                        : isWinner
                        ? "2px solid #10B981"
                        : "1px solid rgba(197, 165, 114, 0.2)",
                      borderRadius: "14px",
                      padding: "0.85rem 0.5rem",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "0.3rem",
                      position: "relative",
                    }}
                  >
                    {isLoser && (
                      <span
                        style={{
                          position: "absolute",
                          top: "-10px",
                          background: "#EF4444",
                          color: "#FFFFFF",
                          fontSize: "0.58rem",
                          fontWeight: 800,
                          padding: "0.15rem 0.5rem",
                          borderRadius: "10px",
                          boxShadow: "0 2px 8px rgba(239, 68, 68, 0.5)",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.2rem",
                        }}
                      >
                        👑 SPONSOR
                      </span>
                    )}

                    {isWinner && (
                      <span
                        style={{
                          position: "absolute",
                          top: "-10px",
                          background: "#10B981",
                          color: "#FFFFFF",
                          fontSize: "0.58rem",
                          fontWeight: 800,
                          padding: "0.15rem 0.5rem",
                          borderRadius: "10px",
                          boxShadow: "0 2px 8px rgba(16, 185, 129, 0.5)",
                        }}
                      >
                        ✨ SAFE
                      </span>
                    )}

                    <div style={{ fontSize: "2.2rem", margin: "0.2rem 0" }}>
                      {weaponDef?.icon || "❓"}
                    </div>

                    <div
                      style={{
                        fontSize: "0.78rem",
                        fontWeight: 800,
                        color: "#FAF7EE",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        maxWidth: "100%",
                      }}
                    >
                      {subTab}
                    </div>

                    <div
                      style={{
                        fontSize: "0.68rem",
                        fontWeight: 700,
                        color: isLoser ? "#FCA5A5" : isWinner ? "#86EFAC" : "#D1D5DB",
                      }}
                    >
                      {weaponName}
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Loser Sponsor Callout Card */}
            {!currentResult.is_tie && currentResult.losers.length > 0 && (
              <div
                style={{
                  background: "linear-gradient(135deg, rgba(184, 150, 46, 0.15) 0%, rgba(150, 120, 34, 0.1) 100%)",
                  border: "1px solid rgba(184, 150, 46, 0.4)",
                  borderRadius: "14px",
                  padding: "0.85rem 1rem",
                  marginBottom: "1rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ textAlign: "left" }}>
                  <div
                    style={{
                      fontSize: "0.82rem",
                      fontWeight: 800,
                      color: "#F5D77F",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.3rem",
                    }}
                  >
                    <PartyPopper size={15} color="#F5D77F" />
                    The Royal Sponsor Honour!
                  </div>
                  <div style={{ fontSize: "0.7rem", color: "#C5BCAE", marginTop: "0.15rem" }}>
                    Loser pays the bill or orders a round of desserts for the table!
                  </div>
                </div>

                <button
                  onClick={goToPayPage}
                  style={{
                    background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                    border: "none",
                    borderRadius: "10px",
                    padding: "0.5rem 0.85rem",
                    color: "#FFFFFF",
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    whiteSpace: "nowrap",
                  }}
                >
                  <CreditCard size={13} /> Pay Bill <ArrowRight size={13} />
                </button>
              </div>
            )}

            {/* Action Buttons */}
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                gap: "0.6rem",
              }}
            >
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleStart}
                style={{
                  background: "linear-gradient(135deg, #B8962E 0%, #967822 100%)",
                  border: "none",
                  borderRadius: "10px",
                  padding: "0.65rem 1.4rem",
                  color: "#FFFFFF",
                  fontWeight: 800,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.4rem",
                  boxShadow: "0 4px 14px rgba(184, 150, 46, 0.3)",
                }}
              >
                <RotateCcw size={15} /> Play Again 🎲
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={handleReset}
                style={{
                  background: "rgba(255, 255, 255, 0.08)",
                  border: "1px solid rgba(197, 165, 114, 0.3)",
                  borderRadius: "10px",
                  padding: "0.65rem 1.1rem",
                  color: "#E2D9C8",
                  fontWeight: 700,
                  fontSize: "0.8rem",
                  cursor: "pointer",
                }}
              >
                Reset Lobby
              </motion.button>
            </div>
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
