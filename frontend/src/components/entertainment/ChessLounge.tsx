/**
 * Dining Table Entertainment — Chef's Chess Lounge.
 * Features:
 * 1. 🎯 3-Move Checkmate Puzzles (Automated opponent defense, hints, step tracker).
 * 2. 🤖 Solo Player vs AI Chef Bot (Automatic counter-move response).
 * 3. 👥 Two-Player Pass & Play (Table companion head-to-head with Flip Board).
 * 4. Web Audio API gentle sound effects for moves, captures, and checkmate.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Chess, type Square } from "chess.js";
import {
  Trophy,
  RotateCcw,
  Sparkles,
  Bot,
  Users,
  Target,
  Lightbulb,
  HelpCircle,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Award,
  RefreshCw,
} from "lucide-react";
import { ChessBoardView } from "./ChessBoardView";
import {
  MATE_IN_3_PUZZLES,
  getBotMove,
  type ChessPuzzle,
} from "./chessEngine";

type GameMode = "puzzle" | "solo" | "twoplayer";

interface ChessLoungeProps {
  tableNumber?: number | string | null;
  defaultExpanded?: boolean;
}

// Gentle Web Audio API sound synthesizers
function playChime(type: "move" | "capture" | "check" | "victory") {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    if (type === "move") {
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(587, now + 0.08);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.1);
    } else if (type === "capture") {
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.12);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.15);
      osc.start(now);
      osc.stop(now + 0.15);
    } else if (type === "check") {
      osc.frequency.setValueAtTime(659, now);
      osc.frequency.setValueAtTime(880, now + 0.1);
      gain.gain.setValueAtTime(0.2, now);
      gain.gain.linearRampToValueAtTime(0.01, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.25);
    } else if (type === "victory") {
      // Royal celebratory fanfare
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g);
        g.connect(ctx.destination);
        o.frequency.setValueAtTime(freq, now + i * 0.09);
        g.gain.setValueAtTime(0.2, now + i * 0.09);
        g.gain.linearRampToValueAtTime(0.01, now + i * 0.09 + 0.35);
        o.start(now + i * 0.09);
        o.stop(now + i * 0.09 + 0.35);
      });
    }
  } catch {
    // Audio non-blocking
  }
}

export default function ChessLounge({ tableNumber = 2, defaultExpanded = true }: ChessLoungeProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [mode, setMode] = useState<GameMode>("puzzle");
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Active Chess Game instance
  const [chess] = useState<Chess>(() => new Chess());
  const [boardState, setBoardState] = useState(chess.board());
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [validTargets, setValidTargets] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [isFlipped, setIsFlipped] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>("Your Turn (White)");
  const [isBotThinking, setIsBotThinking] = useState(false);

  // 3-Move Puzzle Specific State
  const [currentPuzzleIdx, setCurrentPuzzleIdx] = useState(0);
  const [puzzleMoveStep, setPuzzleMoveStep] = useState(0); // 0, 1, 2
  const [puzzleSolved, setPuzzleSolved] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [puzzleError, setPuzzleError] = useState<string | null>(null);

  const activePuzzle = MATE_IN_3_PUZZLES[currentPuzzleIdx];

  // Refresh Board representation from chess engine
  const refreshBoard = useCallback(() => {
    setBoardState([...chess.board()]);
    setSelectedSquare(null);
    setValidTargets([]);
  }, [chess]);

  // Load a Puzzle
  const loadPuzzle = useCallback(
    (puzzle: ChessPuzzle) => {
      chess.load(puzzle.fen);
      refreshBoard();
      setLastMove(null);
      setPuzzleMoveStep(0);
      setPuzzleSolved(false);
      setShowHint(false);
      setPuzzleError(null);
      setIsFlipped(false);
      setStatusMessage("Find White's 1st Move (Move 1/3)");
    },
    [chess, refreshBoard]
  );

  // Start Solo or 2-Player Game
  const startStandardGame = useCallback(() => {
    chess.reset();
    refreshBoard();
    setLastMove(null);
    setPuzzleSolved(false);
    setShowHint(false);
    setPuzzleError(null);
    setIsBotThinking(false);
    setStatusMessage("Game Started — White to Move");
  }, [chess, refreshBoard]);

  // Initialize or handle mode change
  useEffect(() => {
    if (mode === "puzzle") {
      loadPuzzle(activePuzzle);
    } else {
      startStandardGame();
    }
  }, [mode, currentPuzzleIdx]);

  // Execute a move on the board
  const executeMove = useCallback(
    (from: Square, to: Square) => {
      try {
        const move = chess.move({ from, to, promotion: "q" });
        if (!move) return false;

        setLastMove({ from, to });
        refreshBoard();

        if (soundEnabled) {
          if (chess.isCheckmate()) {
            playChime("victory");
          } else if (chess.isCheck()) {
            playChime("check");
          } else if (move.captured) {
            playChime("capture");
          } else {
            playChime("move");
          }
        }

        return move;
      } catch {
        return false;
      }
    },
    [chess, refreshBoard, soundEnabled]
  );

  // Trigger Opponent Bot Move (Solo Mode)
  const triggerBotMove = useCallback(() => {
    if (chess.isGameOver()) return;
    setIsBotThinking(true);
    setStatusMessage("Chef Bot is thinking... 👨‍🍳♟️");

    setTimeout(() => {
      const bMove = getBotMove(chess, "casual");
      if (bMove) {
        executeMove(bMove.from as Square, bMove.to as Square);
      }
      setIsBotThinking(false);

      if (chess.isCheckmate()) {
        setStatusMessage("Checkmate! Chef Bot wins! 🏆");
      } else if (chess.isCheck()) {
        setStatusMessage("Check! Your Turn (White)");
      } else if (chess.isDraw()) {
        setStatusMessage("Game Draw / Stalemate 🤝");
      } else {
        setStatusMessage("Your Turn (White)");
      }
    }, 450);
  }, [chess, executeMove]);

  // Handle Square Click by User
  const handleSquareClick = (sq: Square) => {
    if (isBotThinking || puzzleSolved) return;

    // 1. If clicking on an already highlighted valid target square -> execute move
    if (selectedSquare && validTargets.includes(sq)) {
      if (mode === "puzzle") {
        handlePuzzleUserMove(selectedSquare, sq);
      } else if (mode === "solo") {
        // Player moves as White
        const moved = executeMove(selectedSquare, sq);
        if (moved) {
          if (chess.isCheckmate()) {
            setStatusMessage("🎉 Checkmate! You Win! Amazing tactical mastery!");
            if (soundEnabled) playChime("victory");
          } else if (chess.isGameOver()) {
            setStatusMessage("Game over (Draw / Stalemate)");
          } else {
            // Trigger automatic bot response!
            triggerBotMove();
          }
        }
      } else {
        // Two Player Pass & Play
        const moved = executeMove(selectedSquare, sq);
        if (moved) {
          const nextTurn = chess.turn() === "w" ? "White" : "Black";
          if (chess.isCheckmate()) {
            setStatusMessage(`🎉 Checkmate! ${moved.color === "w" ? "White" : "Black"} Wins!`);
          } else if (chess.isCheck()) {
            setStatusMessage(`Check! ${nextTurn}'s Turn`);
          } else {
            setStatusMessage(`${nextTurn}'s Turn`);
          }
        }
      }
      return;
    }

    // 2. Select piece
    const piece = chess.get(sq);
    if (piece) {
      // In Solo or Puzzle mode, player only moves White
      if ((mode === "solo" || mode === "puzzle") && piece.color !== "w") {
        return;
      }
      // In 2P mode, player must move piece matching current turn
      if (mode === "twoplayer" && piece.color !== chess.turn()) {
        return;
      }

      setSelectedSquare(sq);
      setPuzzleError(null);
      const legalMoves = chess.moves({ square: sq, verbose: true });
      setValidTargets(legalMoves.map((m) => m.to));
    } else {
      setSelectedSquare(null);
      setValidTargets([]);
    }
  };

  // Handle User Move in 3-Move Puzzle Mode
  const handlePuzzleUserMove = (from: Square, to: Square) => {
    setPuzzleError(null);
    setSelectedSquare(null);
    setValidTargets([]);

    const expectedWhiteSAN = activePuzzle.moves[puzzleMoveStep * 2];

    // Check if this move matches expected puzzle solution
    const cloned = new Chess(chess.fen());
    const testMove = cloned.move({ from, to, promotion: "q" });

    if (!testMove || testMove.san !== expectedWhiteSAN) {
      setPuzzleError("Not quite! That move doesn't force checkmate in 3. Try another move!");
      if (soundEnabled) playChime("move");
      return;
    }

    // Move is correct! Execute White move
    executeMove(from, to);

    // If this was the final 3rd checkmate move:
    if (puzzleMoveStep === 2) {
      setPuzzleSolved(true);
      setStatusMessage("👑 Checkmate in 3 Delivered! Puzzle Mastered!");
      if (soundEnabled) playChime("victory");
      return;
    }

    // Otherwise, advance step and play automatic opponent defense move
    const nextStep = puzzleMoveStep + 1;
    setPuzzleMoveStep(nextStep);
    setStatusMessage(`Move ${nextStep + 1}/3: Chef defending...`);
    setIsBotThinking(true);

    const blackDefenseSAN = activePuzzle.moves[puzzleMoveStep * 2 + 1];
    setTimeout(() => {
      const defMove = chess.move(blackDefenseSAN);
      if (defMove) {
        setLastMove({ from: defMove.from, to: defMove.to });
      }
      refreshBoard();
      setIsBotThinking(false);
      setStatusMessage(`Your Turn — Deliver Move ${nextStep + 1}/3!`);
      if (soundEnabled) playChime("move");
    }, 450);
  };

  // Find checked king square
  const getCheckedKingSquare = (): Square | null => {
    if (!chess.isCheck()) return null;
    const turn = chess.turn();
    const b = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = b[r][c];
        if (p && p.type === "k" && p.color === turn) {
          return `${String.fromCharCode(97 + c)}${8 - r}` as Square;
        }
      }
    }
    return null;
  };

  // Compute hint piece square and target destination for visual guidance
  const expectedWhiteSAN = activePuzzle.moves[puzzleMoveStep * 2];
  const expectedMoveObj = chess.moves({ verbose: true }).find((m) => m.san === expectedWhiteSAN);
  const hintSquare = showHint && mode === "puzzle" ? ((expectedMoveObj?.from as Square) || null) : null;
  const hintTargetSquare =
    showHint && mode === "puzzle" && selectedSquare === hintSquare
      ? ((expectedMoveObj?.to as Square) || null)
      : null;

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
          background: "linear-gradient(135deg, #2D2318 0%, #1A140E 100%)",
          padding: "0.9rem 1.15rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          color: "#FFFFFF",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
          <div
            style={{
              width: "34px",
              height: "34px",
              borderRadius: "10px",
              background: "rgba(197, 165, 114, 0.2)",
              border: "1px solid #C5A572",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "1.1rem",
            }}
          >
            ♟️
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <h3
                style={{
                  fontFamily: "'Playfair Display', Georgia, serif",
                  fontSize: "1.05rem",
                  fontWeight: 700,
                  margin: 0,
                  color: "#FDFBF7",
                  letterSpacing: "0.2px",
                }}
              >
                Chef's Chess Lounge
              </h3>
              <span
                style={{
                  fontSize: "0.62rem",
                  fontWeight: 800,
                  padding: "0.15rem 0.5rem",
                  borderRadius: "20px",
                  background: "#B8962E",
                  color: "#FFFFFF",
                }}
              >
                TABLE #{tableNumber}
              </span>
            </div>
            <p style={{ fontSize: "0.7rem", color: "#C5A572", margin: "2px 0 0" }}>
              Play Chess while chef cooks your meal!
            </p>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            title={soundEnabled ? "Mute Sound" : "Enable Sound"}
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "none",
              borderRadius: "8px",
              padding: "6px",
              color: soundEnabled ? "#C5A572" : "#888",
              cursor: "pointer",
            }}
          >
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            style={{
              background: "rgba(255,255,255,0.08)",
              border: "none",
              borderRadius: "8px",
              padding: "6px",
              color: "#FDFBF7",
              cursor: "pointer",
            }}
          >
            {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isExpanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            style={{ padding: "1.1rem" }}
          >
            {/* Mode Tabs */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr 1fr",
                gap: "0.4rem",
                background: "#F5EFE0",
                padding: "4px",
                borderRadius: "12px",
                marginBottom: "1rem",
              }}
            >
              <button
                onClick={() => setMode("puzzle")}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.35rem",
                  padding: "0.55rem 0.35rem",
                  borderRadius: "8px",
                  border: "none",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  background: mode === "puzzle" ? "#B8962E" : "transparent",
                  color: mode === "puzzle" ? "#FFFFFF" : "#554A3A",
                  boxShadow: mode === "puzzle" ? "0 2px 8px rgba(184, 150, 46, 0.3)" : "none",
                  transition: "all 0.2s ease",
                }}
              >
                <Target size={14} />
                <span>3-Move Mate</span>
              </button>

              <button
                onClick={() => setMode("solo")}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.35rem",
                  padding: "0.55rem 0.35rem",
                  borderRadius: "8px",
                  border: "none",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  background: mode === "solo" ? "#B8962E" : "transparent",
                  color: mode === "solo" ? "#FFFFFF" : "#554A3A",
                  boxShadow: mode === "solo" ? "0 2px 8px rgba(184, 150, 46, 0.3)" : "none",
                  transition: "all 0.2s ease",
                }}
              >
                <Bot size={14} />
                <span>Solo vs Bot</span>
              </button>

              <button
                onClick={() => setMode("twoplayer")}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.35rem",
                  padding: "0.55rem 0.35rem",
                  borderRadius: "8px",
                  border: "none",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  background: mode === "twoplayer" ? "#B8962E" : "transparent",
                  color: mode === "twoplayer" ? "#FFFFFF" : "#554A3A",
                  boxShadow: mode === "twoplayer" ? "0 2px 8px rgba(184, 150, 46, 0.3)" : "none",
                  transition: "all 0.2s ease",
                }}
              >
                <Users size={14} />
                <span>Pass & Play</span>
              </button>
            </div>

            {/* Mode Guide Banner */}
            <div
              style={{
                background: mode === "solo" ? "#EFF6FF" : mode === "puzzle" ? "#FEF3C7" : "#F3EDDF",
                border: `1px solid ${mode === "solo" ? "#BFDBFE" : mode === "puzzle" ? "#FDE68A" : "#E5DFD3"}`,
                borderRadius: "10px",
                padding: "0.45rem 0.75rem",
                marginBottom: "0.85rem",
                fontSize: "0.7rem",
                color: mode === "solo" ? "#1E40AF" : mode === "puzzle" ? "#92400E" : "#554A3A",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.5rem",
              }}
            >
              <span>
                {mode === "solo" && "🤖 Full Game: Move any piece! Chef Bot will automatically calculate & play Black's counter-move."}
                {mode === "puzzle" && "🎯 3-Move Mate: Find the forced tactical checkmate sequence!"}
                {mode === "twoplayer" && "👥 Pass & Play: Two companions take turns playing White and Black."}
              </span>
              {mode === "puzzle" && (
                <button
                  onClick={() => setMode("solo")}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#B45309",
                    fontWeight: 800,
                    textDecoration: "underline",
                    cursor: "pointer",
                    fontSize: "0.68rem",
                    whiteSpace: "nowrap",
                  }}
                >
                  Free Play vs Bot ➔
                </button>
              )}
            </div>

            {/* Mode-Specific Sub-Header */}
            {mode === "puzzle" && (
              <div
                style={{
                  background: "#FAF7EE",
                  border: "1px solid #E8DFCA",
                  borderRadius: "12px",
                  padding: "0.75rem",
                  marginBottom: "0.9rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.4rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#1A1A1A" }}>
                      Puzzle #{currentPuzzleIdx + 1}: {activePuzzle.title}
                    </span>
                    <span
                      style={{
                        fontSize: "0.6rem",
                        fontWeight: 700,
                        padding: "2px 6px",
                        borderRadius: "10px",
                        background:
                          activePuzzle.difficulty === "Easy"
                            ? "#DCFCE7"
                            : activePuzzle.difficulty === "Medium"
                            ? "#FEF3C7"
                            : "#FEE2E2",
                        color:
                          activePuzzle.difficulty === "Easy"
                            ? "#166534"
                            : activePuzzle.difficulty === "Medium"
                            ? "#92400E"
                            : "#991B1B",
                      }}
                    >
                      {activePuzzle.difficulty}
                    </span>
                  </div>

                  {/* Puzzle Nav & Hint button */}
                  <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                    <div style={{ display: "flex", gap: "0.25rem" }}>
                      {MATE_IN_3_PUZZLES.map((_, pIdx) => (
                        <button
                          key={pIdx}
                          onClick={() => setCurrentPuzzleIdx(pIdx)}
                          style={{
                            width: "22px",
                            height: "22px",
                            borderRadius: "50%",
                            border: currentPuzzleIdx === pIdx ? "2px solid #B8962E" : "1px solid #D5CBBB",
                            background: currentPuzzleIdx === pIdx ? "#B8962E" : "#FFFFFF",
                            color: currentPuzzleIdx === pIdx ? "#FFFFFF" : "#554A3A",
                            fontSize: "0.65rem",
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                        >
                          {pIdx + 1}
                        </button>
                      ))}
                    </div>

                    <button
                      onClick={() => setShowHint(!showHint)}
                      title="Toggle Tactical Hint"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.25rem",
                        padding: "0.2rem 0.55rem",
                        borderRadius: "6px",
                        border: `1px solid ${showHint ? "#D97706" : "#D5CBBB"}`,
                        background: showHint ? "#FEF3C7" : "#FFFFFF",
                        color: showHint ? "#92400E" : "#554A3A",
                        fontSize: "0.65rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                    >
                      <Lightbulb size={12} color={showHint ? "#D97706" : "#8A744B"} />
                      <span>{showHint ? "Hide Hint" : "Hint"}</span>
                    </button>
                  </div>
                </div>

                <p style={{ fontSize: "0.7rem", color: "#6B6557", margin: 0, lineHeight: 1.35 }}>
                  {activePuzzle.subtitle}
                </p>

                {/* Tactical Hint (Only shown when customer explicitly clicks Hint button) */}
                {showHint && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{
                      background: "#FFFBEB",
                      border: "1px solid #FDE68A",
                      borderRadius: "8px",
                      padding: "0.45rem 0.7rem",
                      marginTop: "0.45rem",
                      fontSize: "0.7rem",
                      color: "#92400E",
                      lineHeight: 1.35,
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "0.35rem",
                    }}
                  >
                    <Lightbulb size={13} style={{ flexShrink: 0, marginTop: "2px" }} />
                    <div>
                      <strong>Tactical Clue:</strong> {activePuzzle.stepHints?.[puzzleMoveStep] || activePuzzle.hint}
                    </div>
                  </motion.div>
                )}

                {/* Step progress bar */}
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", marginTop: "0.6rem" }}>
                  <div style={{ fontSize: "0.68rem", fontWeight: 700, color: "#B8962E" }}>
                    Step {puzzleMoveStep + 1}/3:
                  </div>
                  <div style={{ display: "flex", gap: "4px", flex: 1 }}>
                    {[0, 1, 2].map((s) => (
                      <div
                        key={s}
                        style={{
                          height: "6px",
                          flex: 1,
                          borderRadius: "3px",
                          background:
                            puzzleSolved || s < puzzleMoveStep
                              ? "#22C55E"
                              : s === puzzleMoveStep
                              ? "#B8962E"
                              : "#E0D7C3",
                          transition: "all 0.3s ease",
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Status / Game Feedback Banner */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0.55rem 0.85rem",
                borderRadius: "10px",
                background: puzzleSolved
                  ? "linear-gradient(135deg, #DCFCE7, #BBF7D0)"
                  : isBotThinking
                  ? "#FEF3C7"
                  : "#F3EDDF",
                marginBottom: "0.9rem",
                fontSize: "0.78rem",
                fontWeight: 700,
                color: puzzleSolved ? "#166534" : "#2E271D",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                {puzzleSolved ? (
                  <Trophy size={16} color="#166534" />
                ) : isBotThinking ? (
                  <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1 }}>
                    <RefreshCw size={14} color="#B8962E" />
                  </motion.div>
                ) : (
                  <Sparkles size={14} color="#B8962E" />
                )}
                <span>{statusMessage}</span>
              </div>

              {mode === "twoplayer" && (
                <button
                  onClick={() => setIsFlipped(!isFlipped)}
                  style={{
                    background: "#FFFFFF",
                    border: "1px solid #D5CBBB",
                    borderRadius: "6px",
                    padding: "3px 8px",
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    color: "#554A3A",
                    cursor: "pointer",
                  }}
                >
                  Flip Board 🔄
                </button>
              )}
            </div>

            {/* Tactical Clue Banner right above chessboard — always visible without scrolling */}
            {showHint && mode === "puzzle" && !puzzleSolved && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  background: "#FFFBEB",
                  border: "1.5px solid #FDE68A",
                  borderRadius: "10px",
                  padding: "0.55rem 0.85rem",
                  marginBottom: "0.85rem",
                  fontSize: "0.73rem",
                  color: "#92400E",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "0.5rem",
                  boxShadow: "0 2px 6px rgba(245, 158, 11, 0.08)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.45rem" }}>
                  <Lightbulb size={15} color="#D97706" style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Clue:</strong> {activePuzzle.stepHints?.[puzzleMoveStep] || activePuzzle.hint}
                  </span>
                </div>
                <button
                  onClick={() => setShowHint(false)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "#B45309",
                    cursor: "pointer",
                    fontWeight: 700,
                    fontSize: "0.68rem",
                    whiteSpace: "nowrap",
                    textDecoration: "underline",
                  }}
                >
                  Hide
                </button>
              </motion.div>
            )}

            {/* Puzzle Move Feedback — Clean, non-spoiling, lets customer think & retry */}
            {puzzleError && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                style={{
                  background: "#FEF2F2",
                  border: "1.5px solid #FCA5A5",
                  borderRadius: "10px",
                  padding: "0.55rem 0.85rem",
                  marginBottom: "0.85rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: "0.73rem",
                  color: "#991B1B",
                  gap: "0.5rem",
                  boxShadow: "0 2px 8px rgba(239, 68, 68, 0.08)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  <span style={{ fontSize: "0.85rem" }}>❌</span>
                  <span style={{ fontWeight: 600 }}>{puzzleError}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                  {!showHint && (
                    <button
                      onClick={() => setShowHint(true)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.25rem",
                        background: "#FEF3C7",
                        border: "1px solid #F59E0B",
                        borderRadius: "6px",
                        padding: "0.25rem 0.55rem",
                        color: "#92400E",
                        fontSize: "0.68rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <Lightbulb size={12} />
                      <span>Need a Hint?</span>
                    </button>
                  )}
                  <button
                    onClick={() => setPuzzleError(null)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "#991B1B",
                      cursor: "pointer",
                      fontWeight: 800,
                      fontSize: "0.85rem",
                      padding: "0 2px",
                    }}
                  >
                    ✕
                  </button>
                </div>
              </motion.div>
            )}

            {/* Chessboard Container */}
            <div style={{ display: "flex", justifyContent: "center", margin: "0.4rem 0" }}>
              <ChessBoardView
                board={boardState}
                selectedSquare={selectedSquare}
                validTargetSquares={validTargets}
                lastMove={lastMove}
                kingInCheckSquare={getCheckedKingSquare()}
                hintSquare={hintSquare}
                hintTargetSquare={hintTargetSquare}
                flipped={isFlipped}
                onSquareClick={handleSquareClick}
                disabled={isBotThinking || puzzleSolved}
              />
            </div>

            {/* Puzzle Explanation on Solve */}
            {puzzleSolved && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                style={{
                  background: "linear-gradient(135deg, #ECFDF5, #D1FAE5)",
                  border: "1.5px solid #10B981",
                  borderRadius: "12px",
                  padding: "0.85rem",
                  marginTop: "0.9rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "#065F46", fontWeight: 800, fontSize: "0.82rem" }}>
                  <Award size={18} />
                  <span>Brilliant Tactical Finish!</span>
                </div>
                <p style={{ fontSize: "0.72rem", color: "#047857", margin: "0.3rem 0 0.6rem", lineHeight: 1.4 }}>
                  {activePuzzle.explanation}
                </p>
                <button
                  onClick={() => {
                    const nextIdx = (currentPuzzleIdx + 1) % MATE_IN_3_PUZZLES.length;
                    setCurrentPuzzleIdx(nextIdx);
                  }}
                  style={{
                    width: "100%",
                    padding: "0.55rem",
                    borderRadius: "8px",
                    background: "#059669",
                    color: "#FFFFFF",
                    border: "none",
                    fontWeight: 700,
                    fontSize: "0.78rem",
                    cursor: "pointer",
                  }}
                >
                  Play Next Puzzle ➔
                </button>
              </motion.div>
            )}

            {/* Action Bar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: "0.9rem",
                paddingTop: "0.75rem",
                borderTop: "1px solid #EDE7DB",
              }}
            >
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button
                  onClick={() => {
                    if (mode === "puzzle") loadPuzzle(activePuzzle);
                    else startStandardGame();
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    padding: "0.45rem 0.75rem",
                    borderRadius: "8px",
                    border: "1px solid #D5CBBB",
                    background: "#FFFFFF",
                    color: "#554A3A",
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  <RotateCcw size={13} />
                  <span>Reset Board</span>
                </button>

                {mode === "puzzle" && !puzzleSolved && (
                  <button
                    onClick={() => setShowHint(!showHint)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.3rem",
                      padding: "0.45rem 0.75rem",
                      borderRadius: "8px",
                      border: "1px solid #E0D0B5",
                      background: showHint ? "#FEF3C7" : "#FFFFFF",
                      color: showHint ? "#92400E" : "#8A744B",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                  >
                    <Lightbulb size={13} />
                    <span>{showHint ? "Hide Hint" : "Need a Hint?"}</span>
                  </button>
                )}
              </div>

              <div style={{ fontSize: "0.68rem", color: "#8E8373", fontWeight: 600 }}>
                {mode === "solo"
                  ? "Bot: Chef Anand 👨‍🍳"
                  : mode === "puzzle"
                  ? "3-Move Mate"
                  : "Pass & Play"}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
