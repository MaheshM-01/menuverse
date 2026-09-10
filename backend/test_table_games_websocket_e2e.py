"""
End-to-End WebSocket Test for Multi-Companion Real-Time Table Games:
1. Presence synchronization across companions (5-A & 5-B).
2. Table-Mate Tic-Tac-Toe (Invitation, move validation, win detection).
3. Bill Roulette (Rock-Paper-Scissors simultaneous reveal, loser determination).
"""

import json
from starlette.testclient import TestClient
from main import app

def test_table_games_websocket_e2e():
    client = TestClient(app)

    # 1. Connect Player 5-A and Player 5-B to Table 5 Games room
    with client.websocket_connect("/ws/v1/hot-chill-resto/table/5/games?sub_tab=5-A&name=Anand") as ws_a:
        # 5-A receives initial presence sync
        msg_a1 = json.loads(ws_a.receive_text())
        assert msg_a1["type"] == "PRESENCE_SYNC"
        assert any(p["sub_tab"] == "5-A" for p in msg_a1["active_companions"])

        with client.websocket_connect("/ws/v1/hot-chill-resto/table/5/games?sub_tab=5-B&name=Karthik") as ws_b:
            # 5-B receives presence sync
            msg_b1 = json.loads(ws_b.receive_text())
            assert msg_b1["type"] == "PRESENCE_SYNC"
            assert any(p["sub_tab"] == "5-B" for p in msg_b1["active_companions"])

            # 5-A also receives updated presence sync with 5-B
            msg_a2 = json.loads(ws_a.receive_text())
            assert msg_a2["type"] == "PRESENCE_SYNC"
            active_tabs = [p["sub_tab"] for p in msg_a2["active_companions"]]
            assert "5-A" in active_tabs and "5-B" in active_tabs

            # -------------------------------------------------------------
            # 2. Test Tic-Tac-Toe Invite & Game Flow
            # -------------------------------------------------------------
            # 5-A invites 5-B
            ws_a.send_text(json.dumps({
                "action": "TTT_INVITE",
                "target_tab": "5-B",
            }))

            # 5-B receives invitation
            invite_msg = json.loads(ws_b.receive_text())
            assert invite_msg["type"] == "TTT_INVITATION"
            assert invite_msg["from_tab"] == "5-A"

            # 5-B accepts invitation
            ws_b.send_text(json.dumps({
                "action": "TTT_ACCEPT",
                "host_tab": "5-A",
            }))

            # Both receive TTT_GAME_START
            start_a = json.loads(ws_a.receive_text())
            start_b = json.loads(ws_b.receive_text())
            assert start_a["type"] == "TTT_GAME_START"
            assert start_b["type"] == "TTT_GAME_START"
            assert start_a["players"]["5-A"]["symbol"] == "X"
            assert start_a["players"]["5-B"]["symbol"] == "O"

            # 5-A plays position 0 (top-left)
            ws_a.send_text(json.dumps({"action": "TTT_MOVE", "position": 0}))
            upd1_a = json.loads(ws_a.receive_text())
            upd1_b = json.loads(ws_b.receive_text())
            assert upd1_a["type"] == "TTT_STATE_UPDATE"
            assert upd1_a["board"][0] == "X"
            assert upd1_a["turn"] == "O"

            # 5-B plays position 3 (middle-left)
            ws_b.send_text(json.dumps({"action": "TTT_MOVE", "position": 3}))
            upd2_a = json.loads(ws_a.receive_text())
            upd2_b = json.loads(ws_b.receive_text())
            assert upd2_a["board"][3] == "O"
            assert upd2_a["turn"] == "X"

            # 5-A plays position 1 (top-center)
            ws_a.send_text(json.dumps({"action": "TTT_MOVE", "position": 1}))
            json.loads(ws_a.receive_text())
            json.loads(ws_b.receive_text())

            # 5-B plays position 4 (center)
            ws_b.send_text(json.dumps({"action": "TTT_MOVE", "position": 4}))
            json.loads(ws_a.receive_text())
            json.loads(ws_b.receive_text())

            # 5-A plays position 2 (top-right) -> WINNER! (Row 0, 1, 2)
            ws_a.send_text(json.dumps({"action": "TTT_MOVE", "position": 2}))
            win_a = json.loads(ws_a.receive_text())
            win_b = json.loads(ws_b.receive_text())
            assert win_a["type"] == "TTT_GAME_OVER"
            assert win_a["winner"] == "X"
            assert win_a["winner_tab"] == "5-A"
            assert win_a["reward_coupon"] == "SWEET5"

            # -------------------------------------------------------------
            # 3. Test Bill Roulette (Rock-Paper-Scissors) Flow
            # -------------------------------------------------------------
            # 5-B starts Bill Roulette
            ws_b.send_text(json.dumps({"action": "ROULETTE_START"}))
            r_start_a = json.loads(ws_a.receive_text())
            r_start_b = json.loads(ws_b.receive_text())
            assert r_start_a["type"] == "ROULETTE_COUNTDOWN"
            assert r_start_a["initiated_by"] == "5-B"

            # 5-A picks ROCK
            ws_a.send_text(json.dumps({"action": "ROULETTE_PICK", "weapon": "ROCK"}))
            pick1_a = json.loads(ws_a.receive_text())
            pick1_b = json.loads(ws_b.receive_text())
            assert pick1_a["type"] == "ROULETTE_PICK_SUBMITTED"
            assert pick1_a["sub_tab"] == "5-A"

            # 5-B picks SCISSORS -> Triggers automatic evaluation and reveal!
            ws_b.send_text(json.dumps({"action": "ROULETTE_PICK", "weapon": "SCISSORS"}))
            # Pick submitted notification
            json.loads(ws_a.receive_text())
            json.loads(ws_b.receive_text())

            # Simultaneous reveal notification
            reveal_a = json.loads(ws_a.receive_text())
            reveal_b = json.loads(ws_b.receive_text())
            assert reveal_a["type"] == "ROULETTE_REVEAL"
            assert reveal_a["result"]["winners"] == ["5-A"]
            assert reveal_a["result"]["losers"] == ["5-B"]
            assert reveal_a["result"]["picks"]["5-A"] == "ROCK"
            assert reveal_a["result"]["picks"]["5-B"] == "SCISSORS"

    print(" ALL TABLE GAMES WEBSOCKET TESTS PASSED!")

if __name__ == "__main__":
    test_table_games_websocket_e2e()
