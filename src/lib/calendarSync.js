// Keeps the `events` collection in step with one calendar source (an .ics file, the phone's
// calendar, Google or Outlook): what the source no longer has is removed, the rest is written.
import { shiftDay } from "./dates.js";
import { toHM, toMin } from "./agenda.js";

/** Firestore-safe document id (no slashes, bounded length). */
export const safeId = s => String(s || "").replace(/[^A-Za-z0-9_.@-]/g, "_").slice(0, 140);

/** Event in the stored shape; a missing end becomes the next day (all-day) or the start. */
export function normalizeEvent(e, source) {
  const allDay = !!e.allDay || String(e.start || "").length === 10;
  let end = e.end || null;
  if (!end) end = allDay ? shiftDay(e.start.slice(0, 10), 1) : e.start;
  return {
    sourceId: source.id, sourceName: source.name || "", sourceKind: source.kind || "ics",
    title: String(e.title || "(sem título)").slice(0, 200), start: e.start, end, allDay,
    location: String(e.location || "").slice(0, 200), busy: e.busy !== false, ext: String(e.id || ""), calendar: String(e.calendar || "").slice(0, 80)
  };
}

/**
 * What to write and delete so the stored events of `source` equal `incoming`.
 * existing: events currently loaded (any source). Unchanged events are not written again.
 * Returns { put: [[id, data]], del: [id], unchanged, total }.
 */
const SAME = ["title", "start", "end", "allDay", "location", "busy", "calendar", "sourceName"];
export function planSync(existing, source, incoming) {
  const put = [], keep = new Set();
  const have = new Map((existing || []).filter(e => e.sourceId === source.id).map(e => [e.id, e]));
  let unchanged = 0;
  for (const e of incoming) {
    if (!e || !e.start) continue;
    const id = safeId(source.id + "_" + (e.id || e.start + e.title));
    if (keep.has(id)) continue;
    keep.add(id);
    const data = normalizeEvent(e, source);
    const old = have.get(id);
    if (old && SAME.every(k => (old[k] ?? "") === (data[k] ?? ""))) { unchanged++; continue }
    put.push([id, data]);
  }
  const del = [...have.keys()].filter(id => !keep.has(id));
  return { put, del, unchanged, total: keep.size };
}

/** Calendar sources present in the loaded events, with how many upcoming events each has. */
export function sourcesOf(events, today) {
  const map = new Map();
  for (const e of events || []) {
    if (!e.sourceId || e.sourceId === "goodlife") continue;
    const s = map.get(e.sourceId) || { id: e.sourceId, name: e.sourceName || e.sourceId, kind: e.sourceKind || "ics", count: 0 };
    if (String(e.end || e.start).slice(0, 10) >= today) s.count++;
    map.set(e.sourceId, s);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** A commitment created in GoodLife itself ("amanhã às 15h dentista"). */
export function localEvent({ title, day, time, minutes = 60, location = "" }) {
  const s = toMin(time);
  const e = s + (Number(minutes) || 60);
  const end = e >= 1440 ? shiftDay(day, 1) + "T" + toHM(e - 1440) : day + "T" + toHM(e);
  return { sourceId: "goodlife", sourceName: "GoodLife", sourceKind: "goodlife", title, start: day + "T" + time, end, allDay: false, location, busy: true, ext: "" };
}

/** Local "YYYY-MM-DDTHH:MM" for a Date, a timestamp or an ISO string with offset. */
export function localStamp(v) {
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d)) return null;
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + "T" + p(d.getHours()) + ":" + p(d.getMinutes());
}
/** "YYYY-MM-DD" of a UTC midnight timestamp (how Android stores all-day events). */
export const utcDay = ms => new Date(ms).toISOString().slice(0, 10);

/** An event from the phone's calendar (Android CalendarContract instance) in the shared shape. */
export function fromDevice(e, calName = "") {
  const allDay = !!e.isAllDay;
  return {
    id: e.id + "_" + e.startDate, title: e.title, location: e.location || "", calendar: calName,
    start: allDay ? utcDay(e.startDate) : localStamp(e.startDate),
    end: allDay ? utcDay(e.endDate) : localStamp(e.endDate),
    allDay, busy: e.availability !== 1
  };
}

/** A Google Calendar API event in the shared shape (null for cancelled ones). */
export function fromGoogle(e, calName = "") {
  if (!e || e.status === "cancelled" || !e.start) return null;
  const allDay = !!e.start.date;
  return {
    id: e.id, title: e.summary || "(sem título)", location: e.location || "", calendar: calName,
    start: allDay ? e.start.date : localStamp(e.start.dateTime),
    end: allDay ? (e.end && e.end.date) || e.start.date : localStamp((e.end && e.end.dateTime) || e.start.dateTime),
    allDay, busy: e.transparency !== "transparent"
  };
}

/** A Microsoft Graph (Outlook) event in the shared shape; Graph is asked for local time. */
export function fromGraph(e, calName = "") {
  if (!e || e.isCancelled || !e.start) return null;
  const t = x => String(x || "").slice(0, 16);
  return {
    id: e.id, title: e.subject || "(sem título)", location: (e.location && e.location.displayName) || "", calendar: calName,
    start: e.isAllDay ? t(e.start.dateTime).slice(0, 10) : t(e.start.dateTime),
    end: e.isAllDay ? t(e.end.dateTime).slice(0, 10) : t(e.end.dateTime),
    allDay: !!e.isAllDay, busy: !["free", "workingElsewhere"].includes(e.showAs)
  };
}
