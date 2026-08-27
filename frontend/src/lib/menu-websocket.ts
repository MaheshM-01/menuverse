/**
 * Menu WebSocket Client — Listen for live menu updates from admin.
 * ISOLATED MODULE — does not modify existing websocket.ts.
 */

import { getApiHost } from "./api";

type MenuUpdateHandler = (data: {
  type: "DISH_UPDATED" | "DISH_ADDED" | "DISH_DELETED" | "CATEGORY_UPDATED";
  payload: any;
}) => void;

let menuWs: WebSocket | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

export function connectMenuWebSocket(
  tenantSlug: string,
  onUpdate: MenuUpdateHandler
): void {
  if (menuWs?.readyState === WebSocket.OPEN) return;

  const host = getApiHost().replace("http://", "ws://").replace("https://", "wss://");
  const url = `${host}/ws/menu/${tenantSlug}`;

  try {
    menuWs = new WebSocket(url);

    menuWs.onopen = () => {
      console.log("[MenuWS] Connected for live menu preview");
    };

    menuWs.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        onUpdate(data);
      } catch {
        console.warn("[MenuWS] Invalid message:", event.data);
      }
    };

    menuWs.onclose = () => {
      console.log("[MenuWS] Disconnected, reconnecting in 5s...");
      reconnectTimer = setTimeout(() => {
        connectMenuWebSocket(tenantSlug, onUpdate);
      }, 5000);
    };

    menuWs.onerror = () => {
      // Will trigger onclose
    };
  } catch (err) {
    console.warn("[MenuWS] Connection failed:", err);
  }
}

export function disconnectMenuWebSocket(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (menuWs) {
    menuWs.close();
    menuWs = null;
  }
}
