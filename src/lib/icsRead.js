// Reading .ics files with ical.js (loaded only when someone imports a file). It handles what
// real calendars export: moved occurrences (RECURRENCE-ID), BYDAY=2TU, long-running series and
// time zones. A TZID without its VTIMEZONE block (common in Outlook exports) is converted with
// the browser's own time-zone data.
import { localStamp } from "./calendarSync.js";
import { parseICS } from "./ics.js";

const pad = n => String(n).padStart(2, "0");
const dateStr = t => t.year + "-" + pad(t.month) + "-" + pad(t.day);

function zoneOffset(date, tz) {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(date).map(x => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second) - date.getTime();
}

/** The instant of a wall-clock time in an IANA zone ("Europe/Paris" 15:00 -> 14:00 in Lisbon). */
export function wallTime({ year, month, day, hour = 0, minute = 0, second = 0 }, tz) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, second);
  const off = zoneOffset(new Date(guess), tz);
  let d = new Date(guess - off);
  const off2 = zoneOffset(d, tz);
  if (off2 !== off) d = new Date(guess - off2);
  return d;
}

/**
 * Events between `from` and `to` (days, inclusive) in the shared shape:
 * { id, title, start, end, allDay, location, busy }. Falls back to the simple reader if
 * ical.js cannot parse the file.
 */
export async function readICS(text, { from, to } = {}) {
  let ICAL;
  try { ICAL = (await import("ical.js")).default } catch (_) { return parseICS(text, { from, to }) }
  let comp;
  try { comp = new ICAL.Component(ICAL.parse(String(text || ""))) } catch (_) { return parseICS(text, { from, to }) }
  for (const vt of comp.getAllSubcomponents("vtimezone")) { try { ICAL.TimezoneService.register(vt) } catch (_) { /* odd zone block */ } }

  const stamp = (time, tzid) => {
    if (!time) return null;
    if (time.isDate) return dateStr(time);
    const z = time.zone && time.zone.tzid;
    if (z === "UTC" || (z && z !== "floating" && ICAL.TimezoneService.has(z))) return localStamp(time.toJSDate());
    if (tzid) { try { return localStamp(wallTime(time, tzid.replace(/^"|"$/g, ""))) } catch (_) { /* not an IANA name */ } }
    return dateStr(time) + "T" + pad(time.hour) + ":" + pad(time.minute);
  };
  const lo = from || "0000-01-01", hi = to || "9999-12-31";
  const inWindow = (s, e) => s.slice(0, 10) <= hi && (e || s).slice(0, 10) >= lo;

  const masters = new Map(), exceptions = [], out = [];
  for (const v of comp.getAllSubcomponents("vevent")) {
    let ev;
    try { ev = new ICAL.Event(v) } catch (_) { continue }
    if (!ev.startDate) continue;
    if (ev.isRecurrenceException()) exceptions.push(ev);
    else if (!masters.has(ev.uid)) masters.set(ev.uid, ev);
  }
  for (const ex of exceptions) { const m = masters.get(ex.uid); if (m) { try { m.relateException(ex) } catch (_) { /* unrelated */ } } else masters.set(ex.uid + "@" + ex.recurrenceId, ex) }

  const shape = (item, start, end, id, tzid) => {
    const comp = item.component;
    if (String(comp.getFirstPropertyValue("status") || "").toUpperCase() === "CANCELLED") return;
    const s = stamp(start, tzid), e = stamp(end || start, tzid);
    if (!s || !inWindow(s, e)) return;
    out.push({
      id, title: item.summary || "(sem título)", start: s, end: e, allDay: !!start.isDate,
      location: item.location || "", busy: String(comp.getFirstPropertyValue("transp") || "").toUpperCase() !== "TRANSPARENT"
    });
  };

  for (const [key, ev] of masters) {
    const dt = ev.component.getFirstProperty("dtstart");
    const tzid = dt && dt.getParameter("tzid");
    if (!ev.isRecurring()) { shape(ev, ev.startDate, ev.endDate, String(key), tzid); continue }
    const it = ev.iterator();
    for (let n = 0, next; (next = it.next()) && n < 100000; n++) {
      const det = ev.getOccurrenceDetails(next);
      const s = stamp(det.startDate, tzid);
      if (s && s.slice(0, 10) > hi) break;
      shape(det.item, det.startDate, det.endDate, ev.uid + "_" + next.toString(), tzid);
    }
  }
  return { name: comp.getFirstPropertyValue("x-wr-calname") || "", events: out.sort((a, b) => a.start.localeCompare(b.start)) };
}
