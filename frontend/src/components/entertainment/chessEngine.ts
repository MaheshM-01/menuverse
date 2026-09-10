/**
 * Dining Table Chess Engine & Tactical Mate-in-3 Puzzles.
 * Powered by chess.js standard FEN & legal move validation.
 */

import { Chess } from "chess.js";

export interface ChessPuzzle {
  id: string;
  title: string;
  subtitle: string;
  difficulty: "Easy" | "Medium" | "Master";
  fen: string;
  moves: string[]; // Sequential SAN moves: [W1, B1, W2, B2, W3]
  hint: string;
  stepHints?: string[];
  explanation: string;
}

export const MATE_IN_3_PUZZLES: ChessPuzzle[] = [
  {
    id: "smothered_legacy",
    title: "Philidor's Smothered Mate",
    subtitle: "Sacrifice the Queen to suffocate the enemy King!",
    difficulty: "Medium",
    fen: "5rk1/5Npp/8/8/2Q5/8/5PPP/6K1 w - - 0 1",
    moves: ["Nh6+", "Kh8", "Qg8+", "Rxg8", "Nf7#"],
    hint: "Deliver a double check with the Knight, then sacrifice the Queen to force Black's Rook to trap their own King!",
    stepHints: [
      "Move 1/3: Deliver a double check by jumping your Knight to h6 (Nh6+) to force the King into the corner!",
      "Move 2/3: Sacrifice your Queen on g8 (Qg8+) to lure Black's Rook into trapping their own King!",
      "Move 3/3: Do not take the Rook! The King is suffocated — jump your Knight to f7 (Nf7#) for smothered checkmate!",
    ],
    explanation:
      "Philidor's Legacy: The Queen sacrifice lures Black's Rook to g8, completely trapping the King inside his own pieces so the Knight delivers a suffocating smothered mate.",
  },
  {
    id: "anastasia_corridor",
    title: "Anastasia's Corridor Mate",
    subtitle: "Seal the escape squares and strike down the h-file!",
    difficulty: "Master",
    fen: "5rk1/6pp/3p4/3N4/4Q3/3R4/5PP1/6K1 w - - 0 1",
    moves: ["Ne7+", "Kh8", "Qxh7+", "Kxh7", "Rh3#"],
    hint: "Jump the Knight to e7 to seal the King's escape on g8 and g6, then sacrifice the Queen on h7 to swing the Rook to h3!",
    stepHints: [
      "Move 1/3: Jump your Knight to e7 (Ne7+) with check to seal off the King's escape route!",
      "Move 2/3: Sacrifice your Queen on h7 (Qxh7+) to drag the King out into the open h-file!",
      "Move 3/3: Swing your Rook over to h3 (Rh3#) to deliver the decisive corridor checkmate!",
    ],
    explanation:
      "Anastasia's Mate: The Knight forms an iron cage preventing the King from moving, allowing the Rook to deliver checkmate along the open h-file.",
  },
  {
    id: "backrank_deflection",
    title: "Back-Rank Rook Deflection",
    subtitle: "Overload the defensive rook on the 8th rank!",
    difficulty: "Easy",
    fen: "3rr1k1/5ppp/8/8/8/8/3Q1PPP/3RR1K1 w - - 0 1",
    moves: ["Rxe8+", "Rxe8", "Qd8", "Rxd8", "Rxd8#"],
    hint: "Trade the first rook on e8, then deflect the remaining rook by dropping your Queen directly to d8!",
    stepHints: [
      "Move 1/3: Trade rooks on e8 with check (Rxe8+) to eliminate Black's first defender!",
      "Move 2/3: Deflect Black's only remaining defender by dropping your Queen to d8 (Qd8)!",
      "Move 3/3: Capture Black's rook on d8 with your second Rook (Rxd8#) for back-rank checkmate!",
    ],
    explanation:
      "Deflection & Overload: Sacrificing Queen to d8 forces Black's only remaining defender to vacate e8, leaving the back rank defenseless against White's second Rook.",
  },
  {
    id: "battery_infiltration",
    title: "Queen & Bishop Battery Infiltration",
    subtitle: "Pincer assault piercing the King's royal guard!",
    difficulty: "Medium",
    fen: "7k/5B1p/8/7Q/8/8/5PPP/6K1 w - - 0 1",
    moves: ["Bg6", "Kg8", "Qxh7+", "Kf8", "Qf7#"],
    hint: "Move the Bishop to g6 to pin the h7 pawn and threaten mate. Once the King steps to g8, break through on h7!",
    stepHints: [
      "Move 1/3: Slide your Bishop to g6 (Bg6) to pin the h-pawn and create a lethal battery!",
      "Move 2/3: Break through with Queen taking the pawn on h7 with check (Qxh7+)!",
      "Move 3/3: Deliver checkmate by plunging the Queen into f7 (Qf7#) right in front of the King!",
    ],
    explanation:
      "Battery Coordination: White's Bishop and Queen operate in tandem to strip away the pawn guard and deliver checkmate on f7.",
  },
];

// Piece values for lightweight AI evaluation
const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Simple positional bias: encourage center control
const CENTER_SQUARES = new Set(["d4", "d5", "e4", "e5", "c4", "c5", "f4", "f5"]);

/**
 * Evaluate board state from perspective of the side to move.
 */
function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === "w" ? -100000 : 100000;
  }
  if (chess.isDraw() || chess.isStalemate()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;

      let val = PIECE_VALUES[piece.type] || 0;
      const square = `${String.fromCharCode(97 + c)}${8 - r}`;
      if (CENTER_SQUARES.has(square)) {
        val += 25;
      }

      if (piece.color === "w") {
        score += val;
      } else {
        score -= val;
      }
    }
  }

  return score;
}

/**
 * Intelligent client-side Bot move selector.
 * Returns best legal move for the current side to move with optional casual randomization.
 */
export function getBotMove(
  chess: Chess,
  difficulty: "casual" | "master" = "casual"
): { from: string; to: string; promotion?: string } | null {
  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) return null;

  const isBlack = chess.turn() === "b";

  // Score each legal move
  const scoredMoves: { move: typeof legalMoves[0]; score: number }[] = [];

  for (const m of legalMoves) {
    chess.move(m);
    let score = evaluateBoard(chess);

    // If opponent is black, we want minimal score (negative), so invert for black
    if (isBlack) score = -score;

    // Favor checks / captures
    if (m.captured) score += (PIECE_VALUES[m.captured] || 50) * 1.2;
    if (chess.isCheck()) score += 75;

    scoredMoves.push({ move: m, score });
    chess.undo();
  }

  // Sort by score descending (highest score best for current player)
  scoredMoves.sort((a, b) => b.score - a.score);

  if (difficulty === "master") {
    return {
      from: scoredMoves[0].move.from,
      to: scoredMoves[0].move.to,
      promotion: scoredMoves[0].move.promotion || "q",
    };
  }

  // Casual Chef bot: pick among the top 3 best moves with small variety
  const pool = scoredMoves.slice(0, Math.min(3, scoredMoves.length));
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  return {
    from: chosen.move.from,
    to: chosen.move.to,
    promotion: chosen.move.promotion || "q",
  };
}
