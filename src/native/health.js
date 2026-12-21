// Health Connect (Android): reads sleep, steps and weight that the watch app (Zepp, Samsung
// Health, Google Fit…) already writes there. Nothing is written back.
import { isNative } from "./bridge.js";
import { nightsFrom, stepsFrom, weightsFrom, healthWrites } from "../lib/healthSync.js";

const PREF = "goodlife-health";
const TYPES = ["SleepSession", "Steps", "Weight"];
// Not an async function returning the plugin: awaiting a Capacitor plugin proxy calls a native
// "then" that does not exist, and the promise never settles. Await the module instead.
const mod = () => import("@kiwi-health/capacitor-health-connect");

export const healthSupported = () => isNative();
export function healthPrefs() { try { return { on: false, last: "", ...JSON.parse(localStorage.getItem(PREF) || "{}") } } catch (_) { return { on: false, last: "" } } }
export function setHealthPrefs(p) { try { localStorage.setItem(PREF, JSON.stringify({ ...healthPrefs(), ...p })) } catch (_) { /* storage blocked */ } }

/** "Available", "NotInstalled" (Health Connect app missing) or "NotSupported". */
export async function healthAvailability() {
  try { return (await ((await mod()).HealthConnect).checkAvailability()).availability } catch (_) { return "NotSupported" }
}

export async function askHealthAccess() {
  const H = (await mod()).HealthConnect;
  const r = await H.requestHealthPermissions({ read: TYPES, write: [] });
  return r && (r.hasAllPermissions || (r.grantedPermissions || []).length > 0);
}

export async function openHealthSettings() { try { await ((await mod()).HealthConnect).openHealthConnectSetting() } catch (_) { /* not installed */ } }

async function readAll(H, type, startTime, endTime) {
  const out = [];
  let pageToken;
  for (let i = 0; i < 20; i++) {
    const r = await H.readRecords({ type, timeRangeFilter: { type: "between", startTime, endTime }, pageSize: 500, pageToken, failSafe: { mode: "inProcess" } });
    out.push(...(r.records || []));
    if (!r.pageToken) break;
    pageToken = r.pageToken;
  }
  return out;
}

/**
 * Reads the last `days` days and saves what changed. Returns { nights, steps, weights, written }.
 * Steps are read one day at a time: watch apps write one record per minute, and reading two
 * weeks at once ran past the page limit and lost the most recent minutes.
 */
export async function syncHealth(d, days = 14, stepDays = days) {
  const H = (await mod()).HealthConnect;
  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - days * 864e5);
  const safe = async (type, a = startTime, b = endTime) => { try { return await readAll(H, type, a, b) } catch (_) { return [] } };
  const stepRecords = [];
  for (let i = stepDays - 1; i >= 0; i--) {
    const a = new Date(endTime.getFullYear(), endTime.getMonth(), endTime.getDate() - i);
    const b = i === 0 ? endTime : new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1);
    stepRecords.push(...(await safe("Steps", a, b)));
  }
  const data = { nights: nightsFrom(await safe("SleepSession")), steps: stepsFrom(stepRecords), weights: weightsFrom(await safe("Weight")) };
  const writes = healthWrites(data, { sleep: d.sleep, steps: d.steps, weights: d.weights });
  await Promise.all(writes.map(([path, doc]) => d.save(path, doc, { quiet: true })));
  setHealthPrefs({ last: new Date().toISOString() });
  return { nights: data.nights.length, steps: data.steps.length, weights: data.weights.length, written: writes.length };
}

let running = false;
/**
 * On opening the app and every 15 minutes while it is open: today, yesterday and the day before
 * (yesterday's last steps arrive after midnight). The full two weeks once a day.
 */
export async function autoHealth(d, minMinutes = 15) {
  if (running || !d.loaded || !isNative()) return;
  const p = healthPrefs();
  if (!p.on || (p.last && Date.now() - new Date(p.last).getTime() < minMinutes * 60000)) return;
  running = true;
  const full = !p.lastFull || Date.now() - new Date(p.lastFull).getTime() > 20 * 3600000;
  try {
    await syncHealth(d, full ? 14 : 3, full ? 14 : 3);
    if (full) setHealthPrefs({ lastFull: new Date().toISOString() });
  } catch (_) { /* permission removed: try next time */ }
  running = false;
}

/** "Sincronizar agora": the last 3 days right away. */
export async function syncHealthNow(d) {
  if (running) return null;
  running = true;
  try { return await syncHealth(d, 3, 3) } finally { running = false }
}
