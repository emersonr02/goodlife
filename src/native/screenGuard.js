// Screen time on Android: usage per app, limits (also on Reels and Shorts), focus mode and the
// strict mode, through the native ScreenGuard plugin (GuardService does the blocking).
import { Capacitor, registerPlugin } from "@capacitor/core";

// In development, localStorage "avida-fake-guard" stands in for the phone (screenshots, e2e).
const fake = () => { try { return !!(import.meta.env && import.meta.env.DEV) && localStorage.getItem("avida-fake-guard") === "1" } catch (_) { return false } };
const FAKE = {
  status: async () => ({ usage: true, accessibility: true, admin: false }),
  usage: async ({ days }) => ({ days: Array.from({ length: days }, (_, i) => ({ date: new Date(Date.now() - i * 86400000).toISOString().slice(0, 10), apps: [{ package: "com.instagram.android", label: "Instagram", minutes: 70 - i * 5 }, { package: "com.google.android.youtube", label: "YouTube", minutes: 40 + i }, { package: "com.whatsapp", label: "WhatsApp", minutes: 25 }] })) }),
  sections: async () => ({ ig_reels: 22, yt_shorts: 4, fb_reels: 0 }),
  apps: async () => ({ apps: [{ package: "com.instagram.android", label: "Instagram" }, { package: "com.whatsapp", label: "WhatsApp" }, { package: "com.google.android.youtube", label: "YouTube" }] }),
  setRules: async () => {}, openUsageSettings: async () => {}, openAccessibilitySettings: async () => {}, requestAdmin: async () => {}, removeAdmin: async () => {}
};
const NATIVE = registerPlugin("ScreenGuard");
const SG = new Proxy({}, { get: (_, k) => (fake() ? FAKE : NATIVE)[k] });
export const guardAvailable = () => fake() || Capacitor.getPlatform() === "android";

export const SECTIONS = [["ig_reels", "Reels do Instagram"], ["yt_shorts", "Shorts do YouTube"], ["fb_reels", "Reels do Facebook"]];
/** Waiting times to choose from before anything can be loosened while the lock is on. */
export const WAIT_OPTIONS = [10, 30, 60];
export const waitMinutes = screen => (WAIT_OPTIONS.includes(Number(screen && screen.strictWait)) ? Number(screen.strictWait) : 10);
/** Locked until a time: nothing can be loosened before it. */
export const lockedUntil = (screen, now = Date.now()) => (screen && screen.lockUntil > now ? screen.lockUntil : 0);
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
  return { appLimits: screen.appLimits || {}, sections: screen.sections || {}, focus, strict: !!screen.strict, lockUntil: lockedUntil(screen) || 0 };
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

/** Can limits be loosened right now? Not while locked until a time; with the wait lock, only after the wait. */
export function canLoosen(screen, now = Date.now()) {
  if (lockedUntil(screen, now)) return false;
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
export function askUnlock(minutes = 10, now = Date.now()) {
  localStorage.setItem("avida-unlock-at", String(now + minutes * 60000));
}
