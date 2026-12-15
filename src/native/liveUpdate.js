// Updates the app without a new APK. Each deploy of the site also publishes the same build as a
// zip (update/latest.json + update/bundle-<version>.zip). The app downloads a newer one in the
// background and switches to it the next time it starts; with no internet it keeps the last one.
// If a new version fails to start (notifyAppReady not called in time), the plugin goes back to the
// previous one. A new APK is only needed for native changes (permissions, plugins).
import { Capacitor } from "@capacitor/core";

export const APP_VERSION = (import.meta.env && import.meta.env.VITE_APP_VERSION) || "dev";
const BASE = "https://goodlife-49327.web.app/update/";

// Await the module, never the plugin proxy (it answers "then" and the promise never settles).
const mod = () => import("@capgo/capacitor-updater");

/** Call as soon as the app has started: confirms this version works. */
export async function markAppReady() {
  if (!Capacitor.isNativePlatform()) return;
  try { await (await mod()).CapacitorUpdater.notifyAppReady() } catch (_) { /* nothing to confirm */ }
}

/** Looks for a newer version; downloads it and sets it for the next start. Returns its version or null. */
export async function checkForUpdate() {
  if (!Capacitor.isNativePlatform() || APP_VERSION === "dev") return null;
  try {
    const r = await fetch(BASE + "latest.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) return null;
    const latest = await r.json();
    if (!latest || !latest.version || !latest.file || latest.version === APP_VERSION) return null;
    const U = (await mod()).CapacitorUpdater;
    const list = await U.list().catch(() => ({ bundles: [] }));
    let bundle = (list.bundles || []).find(b => b.version === latest.version && b.status !== "error");
    if (!bundle) bundle = await U.download({ url: BASE + latest.file, version: latest.version });
    await U.next({ id: bundle.id });
    return latest.version;
  } catch (_) { return null }
}

/** Switches to the downloaded version now (reloads the app). */
export async function applyUpdateNow() {
  const U = (await mod()).CapacitorUpdater;
  const next = await U.getNextBundle().catch(() => null);
  if (next && next.id) await U.set({ id: next.id });
}
