"""
Multi-Companion Real-Time Table Games WebSocket Hub.
Enables diners at the same physical dining table (e.g. 5-A, 5-B, 5-C)
to play multiplayer Tic-Tac-Toe and Bill Roulette (Rock-Paper-Scissors).
"""

import json
import asyncio
from collections import defaultdict
from typing import Any
from fastapi import WebSocket, WebSocketDisconnect

# Standard Tic-Tac-Toe winning lines
TTT_WIN_COMBOS = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],  # Rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8],  # Columns
    [0, 4, 8], [2, 4, 6],             # Diagonals
]

def check_ttt_winner(board: list[str | None]) -> tuple[str | None, list[int] | None]:
    for combo in TTT_WIN_COMBOS:
        a, b, c = combo
        if board[a] and board[a] == board[b] and board[a] == board[c]:
            return board[a], combo
    if all(cell is not None for cell in board):
        return "DRAW", None
    return None, None

def evaluate_rps(picks: dict[str, str]) -> tuple[list[str], list[str]]:
    """
    Evaluates Rock-Paper-Scissors among 2 or more players.
    Returns (winners, losers).
    """
    unique_choices = set(picks.values())
    players = list(picks.keys())

    # All same choice or all 3 choices present -> Tie
    if len(unique_choices) == 1 or len(unique_choices) == 3:
        return [], []

    # Exactly 2 choices present: determine which beats which
    # Rock beats Scissors, Scissors beats Paper, Paper beats Rock
    if "ROCK" in unique_choices and "SCISSORS" in unique_choices:
        winning_weapon = "ROCK"
        losing_weapon = "SCISSORS"
    elif "SCISSORS" in unique_choices and "PAPER" in unique_choices:
        winning_weapon = "SCISSORS"
        losing_weapon = "PAPER"
    elif "PAPER" in unique_choices and "ROCK" in unique_choices:
        winning_weapon = "PAPER"
        losing_weapon = "ROCK"
    else:
        return [], []

    winners = [p for p, w in picks.items() if w == winning_weapon]
    losers = [p for p, w in picks.items() if w == losing_weapon]
    return winners, losers


class TableGameRoom:
    def __init__(self, room_key: str):
        self.room_key = room_key
        # sub_tab -> { "ws": WebSocket, "name": str }
        self.players: dict[str, dict[str, Any]] = {}

        # Tic-Tac-Toe state
        self.ttt_active = False
        self.ttt_players: dict[str, str] = {}  # sub_tab -> "X" or "O"
        self.ttt_board: list[str | None] = [None] * 9
        self.ttt_turn: str = "X"
        self.ttt_winner: str | None = None
        self.ttt_winning_line: list[int] | None = None

        # Bill Roulette (RPS) state
        self.roulette_active = False
        self.roulette_picks: dict[str, str] = {}  # sub_tab -> weapon
        self.roulette_revealed = False
        self.roulette_result: dict[str, Any] | None = None

    def get_companions_list(self) -> list[dict[str, str]]:
        return [
            {"sub_tab": sub_tab, "name": data["name"]}
            for sub_tab, data in self.players.items()
        ]

    def reset_ttt(self):
        self.ttt_active = False
        self.ttt_players = {}
        self.ttt_board = [None] * 9
        self.ttt_turn = "X"
        self.ttt_winner = None
        self.ttt_winning_line = None

    def reset_roulette(self):
        self.roulette_active = False
        self.roulette_picks = {}
        self.roulette_revealed = False
        self.roulette_result = None


class TableGameManager:
    def __init__(self):
        self.rooms: dict[str, TableGameRoom] = defaultdict(lambda: None)

    def _get_room(self, room_key: str) -> TableGameRoom:
        if room_key not in self.rooms or self.rooms[room_key] is None:
            self.rooms[room_key] = TableGameRoom(room_key)
        return self.rooms[room_key]

    async def connect(self, ws: WebSocket, tenant_slug: str, table_id: int, sub_tab: str, name: str):
        await ws.accept()
        room_key = f"{tenant_slug}:table:{table_id}:games"
        room = self._get_room(room_key)
        room.players[sub_tab] = {"ws": ws, "name": name or f"Guest ({sub_tab})"}

        # Broadcast active companions to everyone in room
        await self.broadcast(room_key, {
            "type": "PRESENCE_SYNC",
            "active_companions": room.get_companions_list(),
            "joined": sub_tab,
        })

    def disconnect(self, tenant_slug: str, table_id: int, sub_tab: str):
        room_key = f"{tenant_slug}:table:{table_id}:games"
        if room_key in self.rooms and self.rooms[room_key]:
            room = self.rooms[room_key]
            if sub_tab in room.players:
                del room.players[sub_tab]
                # If room is empty, clean up
                if not room.players:
                    del self.rooms[room_key]
                    return

    async def broadcast(self, room_key: str, payload: dict):
        if room_key in self.rooms and self.rooms[room_key]:
            room = self.rooms[room_key]
            msg = json.dumps(payload)
            stale_tabs = []
            for sub_tab, data in room.players.items():
                try:
                    await data["ws"].send_text(msg)
                except Exception:
                    stale_tabs.append(sub_tab)
            for st in stale_tabs:
                if st in room.players:
                    del room.players[st]

    async def handle_message(self, tenant_slug: str, table_id: int, sub_tab: str, raw_text: str):
        room_key = f"{tenant_slug}:table:{table_id}:games"
        room = self._get_room(room_key)
        try:
            data = json.loads(raw_text)
        except Exception:
            return

        action = data.get("action")

        # -------------------------------------------------------------
        # 1. TIC-TAC-TOE ACTIONS
        # -------------------------------------------------------------
        if action == "TTT_INVITE":
            target_tab = data.get("target_tab")
            if target_tab and target_tab in room.players:
                target_ws = room.players[target_tab]["ws"]
                await target_ws.send_text(json.dumps({
                    "type": "TTT_INVITATION",
                    "from_tab": sub_tab,
                    "from_name": room.players[sub_tab]["name"],
                }))

        elif action == "TTT_ACCEPT":
            host_tab = data.get("host_tab")
            if host_tab and host_tab in room.players:
                room.reset_ttt()
                room.ttt_active = True
                room.ttt_players = {
                    host_tab: "X",   # Host plays X
                    sub_tab: "O",    # Challenger plays O
                }
                room.ttt_turn = "X"
                await self.broadcast(room_key, {
                    "type": "TTT_GAME_START",
                    "players": {
                        host_tab: {"symbol": "X", "name": room.players[host_tab]["name"]},
                        sub_tab: {"symbol": "O", "name": room.players[sub_tab]["name"]},
                    },
                    "turn": "X",
                    "board": room.ttt_board,
                })

        elif action == "TTT_DECLINE":
            host_tab = data.get("host_tab")
            if host_tab and host_tab in room.players:
                await room.players[host_tab]["ws"].send_text(json.dumps({
                    "type": "TTT_INVITE_DECLINED",
                    "from_tab": sub_tab,
                    "from_name": room.players[sub_tab]["name"],
                }))

        elif action == "TTT_MOVE":
            if not room.ttt_active or room.ttt_winner:
                return
            player_symbol = room.ttt_players.get(sub_tab)
            if not player_symbol or player_symbol != room.ttt_turn:
                return  # Not this player's turn

            position = data.get("position")
            if position is None or not (0 <= position <= 8) or room.ttt_board[position] is not None:
                return  # Invalid move

            room.ttt_board[position] = player_symbol
            winner, win_line = check_ttt_winner(room.ttt_board)

            if winner:
                room.ttt_winner = winner
                room.ttt_winning_line = win_line
                await self.broadcast(room_key, {
                    "type": "TTT_GAME_OVER",
                    "board": room.ttt_board,
                    "winner": winner,
                    "winning_line": win_line,
                    "winner_tab": [tab for tab, sym in room.ttt_players.items() if sym == winner][0] if winner != "DRAW" else None,
                    "reward_coupon": "SWEET5" if winner != "DRAW" else None,
                })
            else:
                room.ttt_turn = "O" if room.ttt_turn == "X" else "X"
                await self.broadcast(room_key, {
                    "type": "TTT_STATE_UPDATE",
                    "board": room.ttt_board,
                    "turn": room.ttt_turn,
                    "last_move": {"position": position, "player": sub_tab, "symbol": player_symbol},
                })

        elif action == "TTT_RESET":
            room.reset_ttt()
            await self.broadcast(room_key, {
                "type": "TTT_RESET",
            })

        # -------------------------------------------------------------
        # 2. BILL ROULETTE (ROCK-PAPER-SCISSORS) ACTIONS
        # -------------------------------------------------------------
        elif action == "ROULETTE_START":
            room.reset_roulette()
            room.roulette_active = True
            await self.broadcast(room_key, {
                "type": "ROULETTE_COUNTDOWN",
                "initiated_by": sub_tab,
                "countdown_seconds": 5,
            })

        elif action == "ROULETTE_PICK":
            if not room.roulette_active or room.roulette_revealed:
                return
            weapon = data.get("weapon")
            if weapon in ["ROCK", "PAPER", "SCISSORS"]:
                room.roulette_picks[sub_tab] = weapon

                # Broadcast pick status (weapon hidden, just indicates player submitted)
                await self.broadcast(room_key, {
                    "type": "ROULETTE_PICK_SUBMITTED",
                    "sub_tab": sub_tab,
                    "total_picks": len(room.roulette_picks),
                    "expected_players": len(room.players),
                })

                # If all connected companions have submitted their picks
                if len(room.roulette_picks) >= len(room.players) and len(room.players) >= 2:
                    winners, losers = evaluate_rps(room.roulette_picks)
                    room.roulette_revealed = True
                    is_tie = len(winners) == 0 and len(losers) == 0
                    msg = "Deadlock tie! Throw again!" if is_tie else f"Loser {', '.join(losers)} sponsors the table! 👑"
                    room.roulette_result = {
                        "picks": room.roulette_picks,
                        "winners": winners,
                        "losers": losers,
                        "is_tie": is_tie,
                        "message": msg,
                    }
                    await self.broadcast(room_key, {
                        "type": "ROULETTE_REVEAL",
                        "result": room.roulette_result,
                    })

        elif action == "ROULETTE_FORCE_REVEAL":
            # Can be triggered by countdown expiry on frontend
            if room.roulette_active and not room.roulette_revealed and len(room.roulette_picks) >= 1:
                winners, losers = evaluate_rps(room.roulette_picks)
                room.roulette_revealed = True
                is_tie = len(winners) == 0 and len(losers) == 0
                msg = "Deadlock tie! Throw again!" if is_tie else f"Loser {', '.join(losers)} sponsors the table! 👑"
                room.roulette_result = {
                    "picks": room.roulette_picks,
                    "winners": winners,
                    "losers": losers,
                    "is_tie": is_tie,
                    "message": msg,
                }
                await self.broadcast(room_key, {
                    "type": "ROULETTE_REVEAL",
                    "result": room.roulette_result,
                })

        elif action == "ROULETTE_RESET":
            room.reset_roulette()
            await self.broadcast(room_key, {
                "type": "ROULETTE_RESET",
            })


game_manager = TableGameManager()
