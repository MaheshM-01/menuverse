/**
 * Interactive 8x8 Luxury Restaurant Themed Chessboard.
 * Responsive, crisp SVG pieces, move highlight dots, and check indicator.
 */

import React from "react";
import { motion } from "framer-motion";
import type { PieceSymbol, Color, Square } from "chess.js";

// SVG Chess Piece representations
const PIECE_GLYPHS: Record<string, string> = {
  // White Pieces
  wp: "♙",
  wn: "♘",
  wb: "♗",
  wr: "♖",
  wq: "♕",
  wk: "♔",
  // Black Pieces
  bp: "♟",
  bn: "♞",
  bb: "♝",
  br: "♜",
  bq: "♛",
  bk: "♚",
};

interface ChessBoardViewProps {
  board: ({ square: Square; type: PieceSymbol; color: Color } | null)[][];
  selectedSquare: Square | null;
  validTargetSquares: string[];
  lastMove: { from: string; to: string } | null;
  kingInCheckSquare: Square | null;
  hintSquare?: Square | null;
  hintTargetSquare?: Square | null;
  flipped?: boolean;
  onSquareClick: (sq: Square) => void;
  disabled?: boolean;
}

export const ChessBoardView: React.FC<ChessBoardViewProps> = ({
  board,
  selectedSquare,
  validTargetSquares,
  lastMove,
  kingInCheckSquare,
  hintSquare = null,
  hintTargetSquare = null,
  flipped = false,
  onSquareClick,
  disabled = false,
}) => {
  // Ranks 8 down to 1 (or 1 to 8 if flipped)
  const rankIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const fileIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  return (
    <div
      style={{
        display: "inline-block",
        padding: "8px",
        borderRadius: "16px",
        background: "linear-gradient(145deg, #2A1F13, #18120B)",
        boxShadow: "0 10px 30px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.1)",
        border: "2px solid #C5A572",
        userSelect: "none",
        touchAction: "manipulation",
        maxWidth: "100%",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(8, 1fr)",
          gridTemplateRows: "repeat(8, 1fr)",
          width: "min(82vw, 360px)",
          height: "min(82vw, 360px)",
          borderRadius: "8px",
          overflow: "hidden",
        }}
      >
        {rankIndices.map((r) =>
          fileIndices.map((c) => {
            const squareName = `${String.fromCharCode(97 + c)}${8 - r}` as Square;
            const piece = board[r][c];

            const isLight = (r + c) % 2 === 0;
            const isSelected = selectedSquare === squareName;
            const isValidTarget = validTargetSquares.includes(squareName);
            const isLastMoveSquare =
              lastMove && (lastMove.from === squareName || lastMove.to === squareName);
            const isCheckSquare = kingInCheckSquare === squareName;
            const isHintSquare = hintSquare === squareName;
            const isHintTarget = hintTargetSquare === squareName;

            // Luxury cream and royal walnut wood palette
            let squareBg = isLight ? "#F5EFE0" : "#8E6930";
            if (isLastMoveSquare) {
              squareBg = isLight ? "#FFF3B0" : "#A37A2C";
            }
            if (isSelected) {
              squareBg = "#ECC94B";
            }

            const pieceKey = piece ? `${piece.color}${piece.type}` : null;
            const pieceGlyph = pieceKey ? PIECE_GLYPHS[pieceKey] : null;

            return (
              <button
                key={squareName}
                onClick={() => !disabled && onSquareClick(squareName)}
                disabled={disabled}
                style={{
                  position: "relative",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: squareBg,
                  border: "none",
                  padding: 0,
                  cursor: disabled ? "default" : "pointer",
                  outline: "none",
                  boxShadow: isCheckSquare
                    ? "inset 0 0 12px 3px rgba(220, 38, 38, 0.85)"
                    : "none",
                  transition: "background-color 0.15s ease",
                }}
              >
                {/* Coordinates Label on board edges */}
                {c === (flipped ? 7 : 0) && (
                  <span
                    style={{
                      position: "absolute",
                      top: "2px",
                      left: "3px",
                      fontSize: "0.55rem",
                      fontWeight: 700,
                      color: isLight ? "#8E6930" : "#F5EFE0",
                      opacity: 0.8,
                      lineHeight: 1,
                    }}
                  >
                    {8 - r}
                  </span>
                )}
                {r === (flipped ? 0 : 7) && (
                  <span
                    style={{
                      position: "absolute",
                      bottom: "2px",
                      right: "3px",
                      fontSize: "0.55rem",
                      fontWeight: 700,
                      color: isLight ? "#8E6930" : "#F5EFE0",
                      opacity: 0.8,
                      lineHeight: 1,
                    }}
                  >
                    {String.fromCharCode(97 + c)}
                  </span>
                )}

                {/* Valid Target indicator */}
                {isValidTarget && !piece && (
                  <div
                    style={{
                      width: "12px",
                      height: "12px",
                      borderRadius: "50%",
                      background: "rgba(34, 197, 94, 0.75)",
                      boxShadow: "0 0 6px rgba(34, 197, 94, 0.6)",
                      zIndex: 3,
                    }}
                  />
                )}

                {/* Valid Capture Target indicator */}
                {isValidTarget && piece && (
                  <div
                    style={{
                      position: "absolute",
                      inset: "3px",
                      borderRadius: "6px",
                      border: "3px solid rgba(239, 68, 68, 0.85)",
                      zIndex: 3,
                    }}
                  />
                )}

                {/* Hint Piece Beacon */}
                {isHintSquare && (
                  <motion.div
                    animate={{ scale: [1, 1.08, 1], opacity: [0.8, 1, 0.8] }}
                    transition={{ repeat: Infinity, duration: 1.2 }}
                    style={{
                      position: "absolute",
                      inset: "2px",
                      borderRadius: "6px",
                      border: "3px solid #EAB308",
                      boxShadow: "0 0 14px 4px rgba(234, 179, 8, 0.8)",
                      pointerEvents: "none",
                      zIndex: 4,
                    }}
                  />
                )}

                {/* Hint Target Destination Beacon */}
                {isHintTarget && (
                  <motion.div
                    animate={{ scale: [0.95, 1.05, 0.95], opacity: [0.75, 1, 0.75] }}
                    transition={{ repeat: Infinity, duration: 1.1 }}
                    style={{
                      position: "absolute",
                      inset: "4px",
                      borderRadius: "8px",
                      border: "2.5px dashed #D97706",
                      boxShadow: "0 0 10px 2px rgba(217, 119, 6, 0.5)",
                      pointerEvents: "none",
                      zIndex: 4,
                    }}
                  />
                )}

                {/* Piece Rendering with subtle lift effect */}
                {pieceGlyph && (
                  <motion.span
                    initial={{ scale: 0.85 }}
                    animate={{ scale: isSelected ? 1.15 : 1 }}
                    transition={{ type: "spring", stiffness: 400, damping: 25 }}
                    style={{
                      fontSize: "min(7vw, 32px)",
                      lineHeight: 1,
                      zIndex: 2,
                      color: piece?.color === "w" ? "#FFFFFF" : "#1A1A1A",
                      filter:
                        piece?.color === "w"
                          ? "drop-shadow(0 2px 3px rgba(0,0,0,0.65)) drop-shadow(0 0 1px #8E6930)"
                          : "drop-shadow(0 2px 3px rgba(255,255,255,0.45))",
                    }}
                  >
                    {pieceGlyph}
                  </motion.span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
