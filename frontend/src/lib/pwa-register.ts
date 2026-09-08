/**
 * PWA Registration — Register service worker and handle install prompt.
 * ISOLATED MODULE — called from main.tsx.
 */

export function registerPWA(): void {
  if ("serviceWorker" in navigator) {
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
      navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) {
          registration.unregister();
        }
      });
      if ("caches" in window) {
        caches.keys().then((names) => {
          for (const name of names) {
            caches.delete(name);
          }
        });
      }
      return;
    }

    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          console.log("[PWA] Service Worker registered:", reg.scope);
        })
        .catch((err) => {
          console.warn("[PWA] SW registration failed:", err);
        });
    });
  }
}

let deferredPrompt: any = null;

export function setupInstallPrompt(): void {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    console.log("[PWA] Install prompt available");
  });
}

export function showInstallPrompt(): boolean {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then((choiceResult: any) => {
      console.log("[PWA] User choice:", choiceResult.outcome);
      deferredPrompt = null;
    });
    return true;
  }
  return false;
}

export function isInstallable(): boolean {
  return deferredPrompt !== null;
}
