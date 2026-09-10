import { useState, useEffect, useRef, useCallback } from "react";
import { useSessionStore } from "../store/session-store";

export interface ActiveCompanion {
  sub_tab: string;
  name: string;
}

export interface TTTState {
  active: boolean;
  players: Record<string, { symbol: "X" | "O"; name: string }>;
  board: (string | null)[];
  turn: "X" | "O";
  winner: string | null;
  winningLine: number[] | null;
  winnerTab: string | null;
  rewardCoupon: string | null;
  mySymbol: "X" | "O" | null;
}

export interface RouletteState {
  active: boolean;
  initiatedBy: string | null;
  countdown: number;
  myPick: "ROCK" | "PAPER" | "SCISSORS" | null;
  picksCount: number;
  expectedCount: number;
  revealed: boolean;
  result: {
    picks: Record<string, string>;
    winners: string[];
    losers: string[];
    is_tie: boolean;
    message?: string;
  } | null;
}

export function useTableGameSocket() {
  const { tenant_slug, table_id, name, active_order_id } = useSessionStore();
  const subTab = active_order_id ? `${table_id || 2}-A` : `${table_id || 2}-A`; // Default to table sub-tab

  const [isConnected, setIsConnected] = useState(false);
  const [activeCompanions, setActiveCompanions] = useState<ActiveCompanion[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<{
    from_tab: string;
    from_name: string;
  } | null>(null);

  const [tttState, setTttState] = useState<TTTState>({
    active: false,
    players: {},
    board: Array(9).fill(null),
    turn: "X",
    winner: null,
    winningLine: null,
    winnerTab: null,
    rewardCoupon: null,
    mySymbol: null,
  });

  const [rouletteState, setRouletteState] = useState<RouletteState>({
    active: false,
    initiatedBy: null,
    countdown: 0,
    myPick: null,
    picksCount: 0,
    expectedCount: 0,
    revealed: false,
    result: null,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const countdownTimerRef = useRef<number | null>(null);

  const effectiveSlug = tenant_slug || "hot-chill-resto";
  const effectiveTable = table_id || 2;
  const effectiveName = name || "Guest";

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.hostname || "localhost";
    const port = "8000";
    const wsUrl = `${protocol}//${host}:${port}/ws/v1/${effectiveSlug}/table/${effectiveTable}/games?sub_tab=${encodeURIComponent(
      subTab
    )}&name=${encodeURIComponent(effectiveName)}`;

    let ws: WebSocket;
    let shouldReconnect = true;

    function connect() {
      try {
        ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          setIsConnected(true);
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);

            switch (data.type) {
              case "PRESENCE_SYNC":
                if (Array.isArray(data.active_companions)) {
                  // Filter out self so activeCompanions only shows other companions
                  setActiveCompanions(
                    data.active_companions.filter(
                      (c: ActiveCompanion) => c.sub_tab !== subTab
                    )
                  );
                }
                break;

              case "TTT_INVITATION":
                setIncomingInvite({
                  from_tab: data.from_tab,
                  from_name: data.from_name,
                });
                break;

              case "TTT_INVITE_DECLINED":
                alert(`${data.from_name || data.from_tab} declined the game.`);
                break;

              case "TTT_GAME_START":
                setIncomingInvite(null);
                const mySym =
                  data.players?.[subTab]?.symbol ||
                  (data.players ? Object.values(data.players)[0] : "X");
                setTttState({
                  active: true,
                  players: data.players || {},
                  board: data.board || Array(9).fill(null),
                  turn: data.turn || "X",
                  winner: null,
                  winningLine: null,
                  winnerTab: null,
                  rewardCoupon: null,
                  mySymbol: mySym,
                });
                break;

              case "TTT_STATE_UPDATE":
                setTttState((prev) => ({
                  ...prev,
                  board: data.board,
                  turn: data.turn,
                }));
                break;

              case "TTT_GAME_OVER":
                setTttState((prev) => ({
                  ...prev,
                  board: data.board,
                  winner: data.winner,
                  winningLine: data.winning_line,
                  winnerTab: data.winner_tab,
                  rewardCoupon: data.reward_coupon,
                }));
                break;

              case "TTT_RESET":
                setTttState({
                  active: false,
                  players: {},
                  board: Array(9).fill(null),
                  turn: "X",
                  winner: null,
                  winningLine: null,
                  winnerTab: null,
                  rewardCoupon: null,
                  mySymbol: null,
                });
                break;

              case "ROULETTE_COUNTDOWN":
                setRouletteState((prev) => ({
                  ...prev,
                  active: true,
                  initiatedBy: data.initiated_by,
                  countdown: data.countdown_seconds || 5,
                  myPick: null,
                  picksCount: 0,
                  expectedCount: 0,
                  revealed: false,
                  result: null,
                }));

                // Run local countdown ticker
                if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
                countdownTimerRef.current = window.setInterval(() => {
                  setRouletteState((prev) => {
                    if (prev.countdown <= 1) {
                      if (countdownTimerRef.current)
                        clearInterval(countdownTimerRef.current);
                      // Force reveal if needed
                      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                        wsRef.current.send(
                          JSON.stringify({ action: "ROULETTE_FORCE_REVEAL" })
                        );
                      }
                      return { ...prev, countdown: 0 };
                    }
                    return { ...prev, countdown: prev.countdown - 1 };
                  });
                }, 1000);
                break;

              case "ROULETTE_PICK_SUBMITTED":
                setRouletteState((prev) => ({
                  ...prev,
                  picksCount: data.total_picks || prev.picksCount + 1,
                  expectedCount: data.expected_players || prev.expectedCount,
                }));
                break;

              case "ROULETTE_REVEAL":
                if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
                setRouletteState((prev) => ({
                  ...prev,
                  revealed: true,
                  countdown: 0,
                  result: data.result,
                }));
                break;

              case "ROULETTE_RESET":
                if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
                setRouletteState({
                  active: false,
                  initiatedBy: null,
                  countdown: 0,
                  myPick: null,
                  picksCount: 0,
                  expectedCount: 0,
                  revealed: false,
                  result: null,
                });
                break;
            }
          } catch {
            // Non-blocking parse error
          }
        };

        ws.onclose = () => {
          setIsConnected(false);
          if (shouldReconnect) {
            setTimeout(connect, 2500);
          }
        };
      } catch {
        setIsConnected(false);
      }
    }

    connect();

    return () => {
      shouldReconnect = false;
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [effectiveSlug, effectiveTable, subTab, effectiveName]);

  // Actions
  const sendInvite = useCallback((targetTab: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ action: "TTT_INVITE", target_tab: targetTab })
      );
    }
  }, []);

  const acceptInvite = useCallback((hostTab: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ action: "TTT_ACCEPT", host_tab: hostTab })
      );
    }
  }, []);

  const declineInvite = useCallback((hostTab: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ action: "TTT_DECLINE", host_tab: hostTab })
      );
    }
    setIncomingInvite(null);
  }, []);

  const sendTttMove = useCallback((position: number) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ action: "TTT_MOVE", position })
      );
    }
  }, []);

  const resetTtt = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: "TTT_RESET" }));
    }
  }, []);

  const startRoulette = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: "ROULETTE_START" }));
    }
  }, []);

  const sendRoulettePick = useCallback((weapon: "ROCK" | "PAPER" | "SCISSORS") => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      setRouletteState((prev) => ({ ...prev, myPick: weapon }));
      wsRef.current.send(
        JSON.stringify({ action: "ROULETTE_PICK", weapon })
      );
    }
  }, []);

  const resetRoulette = useCallback(() => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ action: "ROULETTE_RESET" }));
    }
  }, []);

  return {
    isConnected,
    mySubTab: subTab,
    activeCompanions,
    incomingInvite,
    tttState,
    rouletteState,
    sendInvite,
    acceptInvite,
    declineInvite,
    sendTttMove,
    resetTtt,
    startRoulette,
    sendRoulettePick,
    resetRoulette,
  };
}
