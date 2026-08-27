"""
WebSocket Menu Live Preview — Broadcast menu changes to customers in real-time.
ISOLATED ROUTER — Does NOT modify any existing WebSocket endpoints.
"""

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
import json
import logging

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Menu WebSocket"])

# Simple in-memory connection manager for menu preview
class MenuWSManager:
    def __init__(self):
        self.connections: dict[str, list[WebSocket]] = {}  # tenant_slug -> [ws]

    async def connect(self, ws: WebSocket, tenant_slug: str):
        await ws.accept()
        if tenant_slug not in self.connections:
            self.connections[tenant_slug] = []
        self.connections[tenant_slug].append(ws)
        logger.info(f"[MenuWS] Client connected for tenant: {tenant_slug}")

    def disconnect(self, ws: WebSocket, tenant_slug: str):
        if tenant_slug in self.connections:
            self.connections[tenant_slug] = [
                c for c in self.connections[tenant_slug] if c != ws
            ]

    async def broadcast_menu_update(self, tenant_slug: str, data: dict):
        """Broadcast menu change to all connected customers of a tenant."""
        if tenant_slug not in self.connections:
            return
        dead = []
        for ws in self.connections[tenant_slug]:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        # Cleanup dead connections
        for ws in dead:
            self.disconnect(ws, tenant_slug)


menu_ws_manager = MenuWSManager()


@router.websocket("/ws/menu/{tenant_slug}")
async def ws_menu_preview(websocket: WebSocket, tenant_slug: str):
    """Customer-facing WebSocket — receives live menu updates."""
    await menu_ws_manager.connect(websocket, tenant_slug)
    try:
        while True:
            await websocket.receive_text()  # Keep alive
    except WebSocketDisconnect:
        menu_ws_manager.disconnect(websocket, tenant_slug)
