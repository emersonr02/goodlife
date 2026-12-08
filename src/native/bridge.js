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
  // goodlife://gasto and goodlife://hoje from the home-screen widget
  App.addListener("appUrlOpen", e => {
    const path = String(e.url || "").replace(/^goodlife:\/\//, "").replace(/\/$/, "");
    if (path === "gasto") { location.hash = "hoje"; window.dispatchEvent(new CustomEvent("goodlife-quick", { detail: "expense" })) }
    else if (path) location.hash = path;
  });
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  LocalNotifications.addListener("localNotificationActionPerformed", e => {
    const extra = (e.notification && e.notification.extra) || {};
    if (e.actionId && e.actionId !== "tap") { emitAction({ actionId: e.actionId, input: e.inputValue || "", extra }); return }
    if (extra.hash) location.hash = extra.hash;
  });
}

/* ---------- buttons on notifications ("Paguei", "Não gastei nada"…) ----------
   A button can be pressed before the app has its data (cold start), so actions wait in a
   queue until the shell registers its handler. */
const queue = [];
let handler = null;
function emitAction(a) { if (handler) handler(a); else queue.push(a) }
export function onNotificationAction(fn) {
  handler = fn;
  while (queue.length) fn(queue.shift());
  return () => { if (handler === fn) handler = null };
}
