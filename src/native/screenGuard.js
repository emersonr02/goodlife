// Screen time on Android: usage per app, limits (also on Reels and Shorts), focus mode and the
// strict mode, through the native ScreenGuard plugin (GuardService does the blocking).
import { Capacitor, registerPlugin } from "@capacitor/core";

const SG = registerPlugin("ScreenGuard");
export const guardAvailable = () => Capacitor.getPlatform() === "android";

export const SECTIONS = [["ig_reels", "Reels do Instagram"], ["yt_shorts", "Shorts do YouTube"], ["fb_reels", "Reels do Facebook"]];
/** Waiting time before anything can be loosened while strict mode is on. */
export const UNLOCK_MINUTES = 10;
/** After the wait, how long changes stay open. */
export const UNLOCKED_MINUTES = 5;

export async function guardStatus() {
  if (!guardAvailable()) return { usage: false, accessibility: false, admin: false };
  try { return await SG.status() } catch (_) { return { usage: false, accessibility: false, admin: false } }
}
export const openUsageSettings = () => SG.openUsageSettings();
export const openAccessibilitySettings = () => SG.openAccessibilitySettings();
export const requestAdmin = () => SG.requestAdmin();
export const removeAdmin = () => SG.removeAdmin();

/** Rules for the guard, from the saved settings and the running focus session. */
export function guardRules(screen = {}) {
  const focus = screen.focusUntil && screen.focusUntil > Date.now() ? { until: screen.focusUntil, allowed: screen.focusApps || [] } : null;
  return { appLimits: screen.appLimits || {}, sections: screen.sections || {}, focus, strict: !!screen.strict };
}

export async function pushRules(screen) {
  if (!guardAvailable()) return;
  try { await SG.setRules({ rules: JSON.stringify(guardRules(screen)) }) } catch (_) { /* old APK without the plugin */ }
}

export async function usageDays(days = 7) {
  const r = await SG.usage({ days });
  return r.days || [];
}
export async function launcherApps() {
  const r = await SG.apps();
  return (r.apps || []).sort((a, b) => a.label.localeCompare(b.label));
}
export async function sectionMinutes() {
  try { return await SG.sections() } catch (_) { return {} }
}

/** Strict mode: can limits be loosened right now? */
export function canLoosen(screen, now = Date.now()) {
  if (!screen || !screen.strict) return true;
  const until = Number(localStorage.getItem("avida-unlocked-until") || 0);
  return until > now;
}
export function unlockState(now = Date.now()) {
  const at = Number(localStorage.getItem("avida-unlock-at") || 0);
  if (!at) return { waiting: false };
  if (at > now) return { waiting: true, left: at - now };
  localStorage.removeItem("avida-unlock-at");
  localStorage.setItem("avida-unlocked-until", String(now + UNLOCKED_MINUTES * 60000));
  return { waiting: false, opened: true };
}
export function askUnlock(now = Date.now()) {
  localStorage.setItem("avida-unlock-at", String(now + UNLOCK_MINUTES * 60000));
}
