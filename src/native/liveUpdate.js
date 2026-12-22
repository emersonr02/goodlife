// Updates the app without a new APK. Each deploy of the site also publishes the same build as a
// zip (update/latest.json + update/bundle-<version>.zip). The app downloads a newer one in the
// background and switches to it the next time it starts; with no internet it keeps the last one.
// If a new version fails to start (notifyAppReady not called in time), the plugin goes back to the
// previous one. A new APK is only needed for native changes (permissions, plugins).
// From APK 69 the app holds a public key (capacitor.config.json, set by android.yml) and only
// accepts updates signed with the private key kept in the CI (update/latest-signed.json).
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

// A version that was switched to but is not the one running failed to start and was undone by the
// plugin. It is not tried again by itself (it would fail on every start); the button does.
const TRY = "avida-update-try", BAD = "avida-update-bad";
const get = k => { try { return localStorage.getItem(k) || "" } catch (_) { return "" } };
const put = (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k) } catch (_) { /* no storage */ } };
export function noteFailedUpdate(running = APP_VERSION) {
  const tried = get(TRY);
  if (tried && tried !== running) put(BAD, tried);
  put(TRY, "");
}
async function switchTo(U, next) {
  put(TRY, next.version);
  try { await U.set({ id: next.id }) } catch (e) { put(TRY, ""); throw e }
}

/** The last check, kept to show in Ajustes: { at, version, state: "up-to-date" | "ready" | "error", error }. */
export function lastUpdateCheck() {
  try { return JSON.parse(localStorage.getItem("avida-update-check") || "null") } catch (_) { return null }
}
function remember(x) { try { localStorage.setItem("avida-update-check", JSON.stringify({ at: Date.now(), ...x })) } catch (_) { /* no storage */ } }

/**
 * Looks for a newer version; downloads it and sets it for the next start. Returns its version or
 * null. With { loud: true } it throws the reason instead of hiding it (for the button in Ajustes).
 */
export async function checkForUpdate({ loud = false } = {}) {
  if (!Capacitor.isNativePlatform() || APP_VERSION === "dev") return null;
  let step = "ler a versão publicada";
  try {
    const r = await fetch(BASE + "latest.json?t=" + Date.now(), { cache: "no-store" });
    if (!r.ok) throw new Error("servidor respondeu " + r.status);
    const latest = await r.json();
    if (!latest || !latest.version || !latest.file) throw new Error("resposta sem versão");
    if (latest.version === APP_VERSION) { remember({ state: "up-to-date", version: latest.version }); return null }
    if (loud) put(BAD, ""); else if (latest.version === get(BAD)) { remember({ state: "error", error: "A versão " + latest.version + " não abriu e foi desfeita." }); return null }
    step = "abrir o atualizador";
    const U = (await mod()).CapacitorUpdater;
    const list = await U.list().catch(() => ({ bundles: [] }));
    let bundle = (list.bundles || []).find(b => b.version === latest.version && b.status !== "error");
    step = "baixar a versão " + latest.version;
    if (!bundle) {
      // Signed and encrypted copy first: an APK with the public key (69 or later) only accepts
      // this one. Older APKs cannot open it and take the plain copy.
      const signed = await fetch(BASE + "latest-signed.json?t=" + Date.now(), { cache: "no-store" }).then(x => (x.ok ? x.json() : null)).catch(() => null);
      if (signed && signed.version === latest.version && signed.sessionKey) {
        try { bundle = await U.download({ url: BASE + signed.file, version: latest.version, checksum: signed.checksum, sessionKey: signed.sessionKey }) } catch (_) { bundle = null }
      }
      if (!bundle) bundle = await U.download({ url: BASE + latest.file, version: latest.version, checksum: latest.checksum || "" });
    }
    step = "preparar a versão " + latest.version;
    await U.next({ id: bundle.id });
    remember({ state: "ready", version: latest.version });
    return latest.version;
  } catch (e) {
    const extra = e && e.data && (e.data.message || e.data.error) ? " (" + (e.data.message || e.data.error) + ")" : "";
    const error = "Falhou ao " + step + ": " + ((e && e.message) || String(e)) + extra;
    remember({ state: "error", error });
    if (loud) throw new Error(error);
    return null;
  }
}

/**
 * At start: a version downloaded earlier but not switched to yet is applied now (the plugin only
 * switches on its own when the app goes to the background, which can take days).
 */
export async function applyPendingUpdate() {
  if (!Capacitor.isNativePlatform()) return false;
  noteFailedUpdate();
  try {
    const U = (await mod()).CapacitorUpdater;
    const next = await U.getNextBundle().catch(() => null);
    if (next && next.id && next.version && next.version !== APP_VERSION && next.version !== get(BAD) && next.status !== "error") { await switchTo(U, next); return true }
  } catch (_) { /* keep this version */ }
  return false;
}

/** Switches to the downloaded version now (reloads the app). */
export async function applyUpdateNow() {
  const U = (await mod()).CapacitorUpdater;
  const next = await U.getNextBundle().catch(() => null);
  if (next && next.id) await switchTo(U, next);
}
