/**
 * Custom WebSocket hook for real-time channels:
 * - ws://localhost:8000/ws/table/{table_id}
 * - ws://localhost:8000/ws/kitchen
 * - ws://localhost:8000/ws/admin/crowd
 */

import { useEffect, useRef, useState, useCallback } from "react";
import type { WSEvent } from "./types";

const WS_BASE = "ws://localhost:8000/ws";

interface UseWebSocketOptions {
  channel: string; // e.g., "table/4", "kitchen", "admin/crowd"
  onMessage?: (event: WSEvent) => void;
  enabled?: boolean;
}

export function useWebSocket({
  channel,
  onMessage,
  enabled = true,
}: UseWebSocketOptions) {
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WSEvent | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptsRef = useRef(0);

  const connect = useCallback(() => {
    if (!enabled || !channel) return;

    try {
      const url = `${WS_BASE}/${channel}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        reconnectAttemptsRef.current = 0;
      };

      ws.onmessage = (evt) => {
        try {
          const data: WSEvent = JSON.parse(evt.data);
          setLastMessage(data);
          if (onMessage) onMessage(data);
        } catch {
          // Ignore non-JSON messages
        }
      };

      ws.onclose = () => {
        setIsConnected(false);

        // Exponential backoff reconnect
        if (enabled && reconnectAttemptsRef.current < 10) {
          const delay = Math.min(
            1000 * Math.pow(2, reconnectAttemptsRef.current),
            30000
          );
          reconnectAttemptsRef.current += 1;
          reconnectTimeoutRef.current = setTimeout(connect, delay);
        }
      };

      ws.onerror = (err) => {
        console.error(`[WS] Error on ${channel}:`, err);
        ws.close();
      };
    } catch {
      setIsConnected(false);
    }
  }, [channel, enabled, onMessage]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  const sendMessage = useCallback((msg: unknown) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  return { isConnected, lastMessage, sendMessage };
}
