import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Users,
  Trophy,
  RotateCcw,
  Sparkles,
  Zap,
  Check,
  Award,
  Bot,
} from "lucide-react";
import { useTableGameSocket } from "../../hooks/useTableGameSocket";

export default function TicTacToeGame() {
  const {
    isConnected,
    mySubTab,
    activeCompanions,
    incomingInvite,
    tttState,
    sendInvite,
    acceptInvite,
    declineInvite,
    sendTttMove,
    resetTtt,
  } = useTableGameSocket();

  const [selectedTarget, setSelectedTarget] = useState<string>("");
  const [copiedCoupon, setCopiedCoupon] = useState(false);

  // Fallback offline / solo practice state
  const [soloMode, setSoloMode] = useState(false);
  const [soloBoard, setSoloBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const [soloTurn, setSoloTurn] = useState<"X" | "O">("X");
  const [soloWinner, setSoloWinner] = useState<string | null>(null);
  const [soloWinLine, setSoloWinLine] = useState<number[] | null>(null);

  const WIN_COMBOS = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  const checkSoloWin = (board: (string | null)[]) => {
    for (const [a, b, c] of WIN_COMBOS) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: [a, b, c] };
      }
    }
    if (board.every((c) => c !== null)) {
      return { winner: "DRAW", line: null };
    }
    return null;
  };

  const handleSoloMove = (pos: number) => {
    if (soloBoard[pos] || soloWinner) return;
    const newBoard = [...soloBoard];
    newBoard[pos] = "X";
    const win = checkSoloWin(newBoard);
    if (win) {
      setSoloBoard(newBoard);
      setSoloWinner(win.winner);
      setSoloWinLine(win.line);
      return;
    }

    // Bot move
    const emptyIndices = newBoard
      .map((val, idx) => (val === null ? idx : null))
      .filter((v): v is number => v !== null);

    if (emptyIndices.length > 0) {
      const botPick = emptyIndices[Math.floor(Math.random() * emptyIndices.length)];
      newBoard[botPick] = "O";
      const botWin = checkSoloWin(newBoard);
      setSoloBoard(newBoard);
      if (botWin) {
        setSoloWinner(botWin.winner);
        setSoloWinLine(botWin.line);
      }
    } else {
      setSoloBoard(newBoard);
    }
  };

  const resetSoloGame = () => {
    setSoloBoard(Array(9).fill(null));
    setSoloTurn("X");
    setSoloWinner(null);
    setSoloWinLine(null);
  };

  const isMyTurn = tttState.active && tttState.turn === tttState.mySymbol;
  const isWinner = tttState.winner === tttState.mySymbol;

  const handleCellClick = (idx: number) => {
    if (soloMode) {
      handleSoloMove(idx);
    } else if (tttState.active && isMyTurn && !tttState.board[idx] && !tttState.winner) {
      sendTttMove(idx);
    }
  };

  const currentBoard = soloMode ? soloBoard : tttState.board;
  const currentWinningLine = soloMode ? soloWinLine : tttState.winningLine;
  const currentWinner = soloMode ? soloWinner : tttState.winner;

  return (
    <div
      style={{
        background: "#FFFFFF",
        borderRadius: "18px",
        border: "1.5px solid #E5DFD3",
        boxShadow: "0 6px 20px rgba(184, 150, 46, 0.08)",
        overflow: "hidden",
        margin: "1rem 0",
      }}
    >
      {/* Header Bar */}
      <div
        style={{
          background: "linear-gradient(135deg, #1A1815 0%, #2A241B 100%)",
          padding: "0.85rem 1.15rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          color: "#FFFFFF",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <div
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "10px",
              background: "rgba(184, 150, 46, 0.2)",
              border: "1px solid #C5A572",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.1rem",
            }}
          >
            ⭕
          </div>
          <div>
            <h3
              style={{
                fontFamily: "'Playfair Display', Georgia, serif",
                fontSize: "1rem",
                fontWeight: 700,
                margin: 0,
                color: "#FDFBF7",
              }}
            >
              Table Tic-Tac-Toe
            </h3>
            <p style={{ fontSize: "0.68rem", color: "#C5A572", margin: "2px 0 0" }}>
              Live 1-on-1 battle vs Table Companion
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span
            style={{
              fontSize: "0.62rem",
              fontWeight: 800,
              padding: "0.2rem 0.5rem",
              borderRadius: "12px",
              background: isConnected ? "rgba(34, 197, 94, 0.2)" : "rgba(239, 68, 68, 0.2)",
              color: isConnected ? "#4ADE80" : "#F87171",
              border: `1px solid ${isConnected ? "rgba(34, 197, 94, 0.4)" : "rgba(239, 68, 68, 0.4)"}`,
            }}
          >
            {isConnected ? "LIVE TABLE" : "CONNECTING..."}
          </span>
        </div>
      </div>

      <div style={{ padding: "1.15rem" }}>
        {/* INCOMING INVITATION BANNER */}
        <AnimatePresence>
          {incomingInvite && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              style={{
                background: "linear-gradient(135deg, #FEF3C7, #FDE68A)",
                border: "1.5px solid #F59E0B",
                borderRadius: "12px",
                padding: "0.85rem 1rem",
                marginBottom: "1rem",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                boxShadow: "0 4px 14px rgba(245, 158, 11, 0.2)",
              }}
            >
              <div>
                <div style={{ fontSize: "0.82rem", fontWeight: 800, color: "#92400E" }}>
                  ⚡ Companion Challenge!
                </div>
                <div style={{ fontSize: "0.72rem", color: "#78350F", marginTop: "2px" }}>
                  <strong>{incomingInvite.from_name}</strong> ({incomingInvite.from_tab}) challenged you to Tic-Tac-Toe!
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button
                  onClick={() => declineInvite(incomingInvite.from_tab)}
                  style={{
                    padding: "0.35rem 0.65rem",
                    borderRadius: "8px",
                    border: "1px solid #D97706",
                    background: "#FFFFFF",
                    color: "#92400E",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Decline
                </button>
                <button
                  onClick={() => acceptInvite(incomingInvite.from_tab)}
                  style={{
                    padding: "0.35rem 0.75rem",
                    borderRadius: "8px",
                    border: "none",
                    background: "#D97706",
                    color: "#FFFFFF",
                    fontSize: "0.72rem",
                    fontWeight: 800,
                    cursor: "pointer",
                    boxShadow: "0 2px 6px rgba(217, 119, 6, 0.3)",
                  }}
                >
                  Accept & Play ➔
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* LOBBY / COMPANION SELECTOR (When no game is active) */}
        {!tttState.active && !soloMode && (
          <div
            style={{
              background: "#FAF7EE",
              border: "1px solid #E8DFCA",
              borderRadius: "14px",
              padding: "1rem",
              marginBottom: "1rem",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.6rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <Users size={16} color="#B8962E" />
                <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "#1A1A1A" }}>
                  Table Companions ({activeCompanions.length})
                </span>
              </div>
              <span style={{ fontSize: "0.65rem", color: "#8E8373", fontWeight: 600 }}>
                Your Tab: {mySubTab}
              </span>
            </div>

            {activeCompanions.length > 0 ? (
              <div>
                <p style={{ fontSize: "0.72rem", color: "#6B6557", margin: "0 0 0.6rem" }}>
                  Pick a companion dining with you at this table to challenge:
                </p>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.75rem" }}>
                  {activeCompanions.map((comp) => {
                    const isTarget = selectedTarget === comp.sub_tab;
                    return (
                      <button
                        key={comp.sub_tab}
                        onClick={() => setSelectedTarget(comp.sub_tab)}
                        style={{
                          padding: "0.45rem 0.8rem",
                          borderRadius: "10px",
                          border: isTarget ? "1.5px solid #B8962E" : "1px solid #D5CBBB",
                          background: isTarget ? "#FEF3C7" : "#FFFFFF",
                          color: isTarget ? "#92400E" : "#4A3F2C",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {comp.name} ({comp.sub_tab})
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button
                    disabled={!selectedTarget}
                    onClick={() => sendInvite(selectedTarget)}
                    style={{
                      flex: 2,
                      padding: "0.6rem",
                      borderRadius: "10px",
                      border: "none",
                      background: selectedTarget
                        ? "linear-gradient(135deg, #B8962E 0%, #967822 100%)"
                        : "#D5CBBB",
                      color: "#FFFFFF",
                      fontSize: "0.78rem",
                      fontWeight: 800,
                      cursor: selectedTarget ? "pointer" : "not-allowed",
                      boxShadow: selectedTarget ? "0 4px 12px rgba(184, 150, 46, 0.3)" : "none",
                    }}
                  >
                    Send Challenge ➔
                  </button>

                  <button
                    onClick={() => {
                      setSoloMode(true);
                      resetSoloGame();
                    }}
                    style={{
                      flex: 1,
                      padding: "0.6rem",
                      borderRadius: "10px",
                      border: "1px solid #D5CBBB",
                      background: "#FFFFFF",
                      color: "#554A3A",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    Play vs Bot 🤖
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "0.5rem 0" }}>
                <p style={{ fontSize: "0.75rem", color: "#6B6557", margin: "0 0 0.75rem" }}>
                  No companion has scanned this table's QR on another phone yet.
                </p>
                <button
                  onClick={() => {
                    setSoloMode(true);
                    resetSoloGame();
                  }}
                  style={{
                    padding: "0.5rem 1rem",
                    borderRadius: "10px",
                    border: "none",
                    background: "#B8962E",
                    color: "#FFFFFF",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <Bot size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                  Practice vs Chef Bot
                </button>
              </div>
            )}
          </div>
        )}

        {/* IN-GAME STATUS BAR */}
        {(tttState.active || soloMode) && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "0.6rem 0.85rem",
              borderRadius: "10px",
              background: currentWinner
                ? "linear-gradient(135deg, #DCFCE7, #BBF7D0)"
                : isMyTurn || (soloMode && soloTurn === "X")
                ? "#FEF3C7"
                : "#F3EDDF",
              marginBottom: "1rem",
              fontSize: "0.78rem",
              fontWeight: 700,
              color: currentWinner ? "#166534" : "#2E271D",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
              {currentWinner ? (
                <Trophy size={16} color="#166534" />
              ) : (
                <Sparkles size={16} color="#B8962E" />
              )}
              <span>
                {currentWinner === "DRAW"
                  ? "Game Drawn! 🤝"
                  : currentWinner
                  ? `Winner: ${currentWinner}! 🎉`
                  : soloMode
                  ? "Your Turn (X) vs Chef Bot (O)"
                  : isMyTurn
                  ? `Your Turn (${tttState.mySymbol})! Tap a square.`
                  : "Companion's Turn... Waiting"}
              </span>
            </div>

            <button
              onClick={() => {
                if (soloMode) resetSoloGame();
                else resetTtt();
              }}
              style={{
                background: "#FFFFFF",
                border: "1px solid #D5CBBB",
                borderRadius: "6px",
                padding: "3px 8px",
                fontSize: "0.68rem",
                fontWeight: 700,
                color: "#554A3A",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "2px",
              }}
            >
              <RotateCcw size={11} /> Reset
            </button>
          </div>
        )}

        {/* 3x3 TIC-TAC-TOE BOARD */}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(3, 1fr)",
              gap: "8px",
              width: "min(80vw, 270px)",
              height: "min(80vw, 270px)",
              background: "#E8DFCA",
              padding: "8px",
              borderRadius: "16px",
              boxShadow: "inset 0 2px 6px rgba(0,0,0,0.08)",
            }}
          >
            {currentBoard.map((cell, idx) => {
              const isWinningCell = currentWinningLine?.includes(idx);
              return (
                <motion.button
                  key={idx}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handleCellClick(idx)}
                  disabled={!!cell || (!!currentWinner)}
                  style={{
                    background: isWinningCell
                      ? "#FEF08A"
                      : cell
                      ? "#FFFFFF"
                      : "#FAF7EE",
                    borderRadius: "12px",
                    border: "none",
                    cursor: cell || currentWinner ? "default" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "2.4rem",
                    fontWeight: 900,
                    fontFamily: "'Playfair Display', serif",
                    color: cell === "X" ? "#B8962E" : "#2563EB",
                    boxShadow: isWinningCell
                      ? "0 0 12px 2px rgba(234, 179, 8, 0.7)"
                      : "0 2px 6px rgba(0,0,0,0.04)",
                    transition: "all 0.15s ease",
                  }}
                >
                  {cell && (
                    <motion.span
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 400, damping: 20 }}
                    >
                      {cell}
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* VICTORY DESSERT REWARD CARD */}
        {currentWinner && currentWinner !== "DRAW" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            style={{
              background: "linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)",
              border: "1.5px solid #10B981",
              borderRadius: "14px",
              padding: "0.9rem 1.15rem",
              marginTop: "1.2rem",
              textAlign: "center",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "0.4rem", color: "#065F46", fontWeight: 800, fontSize: "0.9rem" }}>
              <Award size={20} />
              <span>{isWinner || soloMode ? "Victory! Chef's Reward Unlocked!" : "Great Match!"}</span>
            </div>
            <p style={{ fontSize: "0.72rem", color: "#047857", margin: "4px 0 0.75rem" }}>
              Show this code to your waiter or apply in checkout for 5% off dessert:
            </p>
            <div
              onClick={() => {
                navigator.clipboard.writeText("SWEET5");
                setCopiedCoupon(true);
                setTimeout(() => setCopiedCoupon(false), 2000);
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
                background: "#059669",
                color: "#FFFFFF",
                padding: "0.4rem 1rem",
                borderRadius: "8px",
                fontWeight: 900,
                fontSize: "0.85rem",
                letterSpacing: "0.05em",
                cursor: "pointer",
              }}
            >
              <span>SWEET5</span>
              {copiedCoupon ? <Check size={14} /> : <Sparkles size={14} />}
            </div>
            {copiedCoupon && (
              <div style={{ fontSize: "0.65rem", color: "#059669", marginTop: "3px", fontWeight: 700 }}>
                Copied to clipboard!
              </div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
}
