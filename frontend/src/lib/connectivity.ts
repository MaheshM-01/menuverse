/**
 * Connectivity Monitor (iOS Safari Compatible).
 * Combines navigator.onLine with heartbeat HEAD requests & visibilitychange.
 */

import { useState, useEffect } from "react";

type ConnectionListener = (isOnline: boolean) => void;
const listeners = new Set<ConnectionListener>();

let currentOnlineState = typeof navigator !== "undefined" ? navigator.onLine : true;

export function isOnline(): boolean {
  return currentOnlineState;
}

export function subscribeConnectivity(listener: ConnectionListener): () => void {
  listeners.add(listener);
  listener(currentOnlineState);
  return () => listeners.delete(listener);
}

function updateState(newState: boolean) {
  if (currentOnlineState !== newState) {
    currentOnlineState = newState;
    listeners.forEach((l) => l(newState));
  }
}

// Active heartbeat probe
export async function checkServerReachable(): Promise<boolean> {
  try {
    const res = await fetch("/api/v1/health", {
      method: "HEAD",
      cache: "no-store",
    });
    const reachable = res.ok || res.status < 500;
    updateState(reachable);
    return reachable;
  } catch {
    updateState(false);
    return false;
  }
}

// Browser lifecycle listeners
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    checkServerReachable();
  });

  window.addEventListener("offline", () => {
    updateState(false);
  });

  // iOS Safari background wake-up
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      checkServerReachable();
    }
  });

  window.addEventListener("focus", () => {
    checkServerReachable();
  });

  // Periodic 30s heartbeat
  setInterval(checkServerReachable, 30000);
}

// React hook
export function useConnectivity() {
  const [online, setOnline] = useState<boolean>(currentOnlineState);

  useEffect(() => {
    return subscribeConnectivity(setOnline);
  }, []);

  return { online, checkNow: checkServerReachable };
}
