// Android-only behaviour (Capacitor). Every function is a no-op in the browser.
import { Capacitor } from "@capacitor/core";

export const isNative = () => Capacitor.isNativePlatform();

/* ---------- back button: closes the top sheet first, then goes to Hoje, then exits ---------- */
const backStack = [];
export function pushBack(handler) {
  backStack.push(handler);
  return () => { const i = backStack.lastIndexOf(handler); if (i >= 0) backStack.splice(i, 1) };
}

export async function initNative() {
  if (!isNative()) return;
  const { App } = await import("@capacitor/app");
  App.addListener("backButton", () => {
    const top = backStack[backStack.length - 1];
    if (top) { top(); return }
    const h = (location.hash || "").replace("#", "");
    if (h && h !== "hoje") { location.hash = "hoje"; return }
    App.exitApp();
  });
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  LocalNotifications.addListener("localNotificationActionPerformed", e => {
    const hash = e.notification && e.notification.extra && e.notification.extra.hash;
    if (hash) location.hash = hash;
  });
}
