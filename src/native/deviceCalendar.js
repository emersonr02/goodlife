// The phone's own calendar (Android). Every account added to the phone shows up here:
// Google, Outlook/Exchange (through the Outlook or Samsung app), Samsung, iCloud via apps,
// so this one permission covers most people without any sign-in inside GoodLife.
import { isNative } from "./bridge.js";
import { parseDay, shiftDay, todayKey } from "../lib/dates.js";
import { fromDevice, isGoodLifeCalendar } from "../lib/calendarSync.js";

const PREF = "goodlife-device-calendars";
const plugin = async () => (await import("@ebarooni/capacitor-calendar")).CapacitorCalendar;

export const deviceCalendarSupported = () => isNative();

/** { on, ids: [calendar ids] | null (all), last: ISO } kept per device. */
export function devicePrefs() {
  try { return { on: false, ids: null, last: "", ...JSON.parse(localStorage.getItem(PREF) || "{}") } } catch (_) { return { on: false, ids: null, last: "" } }
}
export function setDevicePrefs(p) {
  try { localStorage.setItem(PREF, JSON.stringify({ ...devicePrefs(), ...p })) } catch (_) { /* storage blocked */ }
}

export async function askCalendarAccess() {
  const C = await plugin();
  const r = await C.requestReadOnlyCalendarAccess();
  return r && r.result === "granted";
}

export async function deviceCalendars() {
  const C = await plugin();
  const { result } = await C.listCalendars();
  return (result || []).map(c => ({ id: String(c.id), name: c.title || c.internalTitle || "Calendário", account: c.accountName || "", color: c.color || null, visible: c.visible !== false }));
}

/** Events of the chosen calendars from a week ago to `days` ahead, in the shared shape. */
export async function deviceEvents(ids = null, days = 90) {
  const C = await plugin();
  const cals = await deviceCalendars();
  const names = new Map(cals.map(c => [c.id, c.name]));
  // GoodLife's own calendar (where it publishes the plan) is never read back as commitments.
  const own = new Set(cals.filter(c => isGoodLifeCalendar(c.name)).map(c => c.id));
  const want = new Set((ids ? ids.map(String) : cals.filter(c => c.visible).map(c => c.id)).filter(id => !own.has(id)));
  const from = parseDay(shiftDay(todayKey(), -7)).getTime();
  const to = parseDay(shiftDay(todayKey(), days)).getTime();
  const { result } = await C.listEventsInRange({ from, to });
  return (result || []).filter(e => want.has(String(e.calendarId))).map(e => fromDevice(e, names.get(String(e.calendarId)) || "")).filter(Boolean);
}

/** Puts a GoodLife commitment in the phone's default calendar (asks for write access once). */
export async function addToDeviceCalendar({ title, start, end, location = "" }) {
  const C = await plugin();
  const r = await C.requestFullCalendarAccess();
  if (!r || r.result !== "granted") return false;
  await C.createEvent({ title, location, startDate: new Date(start).getTime(), endDate: new Date(end).getTime(), isAllDay: false });
  return true;
}
