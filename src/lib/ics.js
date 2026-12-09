// iCalendar (.ics): reads calendars exported from Google, Outlook or iCloud, and writes
// GoodLife's own plan (routine, workouts, payments, tasks) so any calendar app can show it.
import { dayKey, pad, parseDay, shiftDay, todayKey } from "./dates.js";
import { routinePeriods, isSleep } from "./routine.js";

/* ------------------------------ reading ------------------------------ */

/** Unfolds lines (RFC 5545: a line starting with a space continues the previous one). */
function unfold(text) {
  return String(text || "").replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}
function prop(line) {
  const i = line.indexOf(":");
  if (i < 0) return null;
  const left = line.slice(0, i), value = line.slice(i + 1);
  const [name, ...params] = left.split(";");
  const p = {};
  for (const x of params) { const [k, v] = x.split("="); p[k.toUpperCase()] = v }
  return { name: name.toUpperCase(), params: p, value };
}
const unescape = s => String(s || "").replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");

/** ICS date/time -> local "YYYY-MM-DD" or "YYYY-MM-DDTHH:MM" (UTC converted to local time). */
export function icsTime(value, params = {}) {
  const v = String(value || "").trim();
  if (params.VALUE === "DATE" || /^\d{8}$/.test(v)) return v.slice(0, 4) + "-" + v.slice(4, 6) + "-" + v.slice(6, 8);
  const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/);
  if (!m) return null;
  if (m[7] === "Z") {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    return dayKey(d) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  // TZID or floating time: taken as wall-clock time (right for Europe/Lisbon calendars).
  return m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5];
}

const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

/** Expands the common RRULE forms (DAILY/WEEKLY/MONTHLY/YEARLY, INTERVAL, COUNT, UNTIL, BYDAY) within a range. */
function expand(ev, rule, from, to, exdates) {
  const r = Object.fromEntries(rule.split(";").map(x => x.split("=")));
  const startDay = ev.start.slice(0, 10);
  const time = ev.start.length > 10 ? ev.start.slice(10) : "";
  const endTime = ev.end && ev.end.length > 10 ? ev.end.slice(10) : "";
  const spanDays = ev.end ? Math.round((parseDay(ev.end.slice(0, 10)) - parseDay(startDay)) / 86400000) : 0;
  const interval = Number(r.INTERVAL) || 1;
  const until = r.UNTIL ? icsTime(r.UNTIL).slice(0, 10) : null;
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const byday = r.BYDAY ? r.BYDAY.split(",").map(x => WD[x.slice(-2)]) : null;
  const out = [];
  let n = 0;
  const startD = parseDay(startDay);
  for (let i = 0; i < 3660 && n < count; i++) {
    const day = shiftDay(startDay, i);
    if (until && day > until) break;
    if (day > to) break;
    const d = parseDay(day);
    const daysFrom = i;
    let hit = false;
    if (r.FREQ === "DAILY") hit = daysFrom % interval === 0;
    else if (r.FREQ === "WEEKLY") {
      const weeks = Math.floor((daysFrom + ((startD.getDay() + 6) % 7)) / 7);
      hit = weeks % interval === 0 && (byday ? byday.includes(d.getDay()) : d.getDay() === startD.getDay());
    } else if (r.FREQ === "MONTHLY") {
      const months = (d.getFullYear() - startD.getFullYear()) * 12 + d.getMonth() - startD.getMonth();
      hit = months % interval === 0 && d.getDate() === startD.getDate();
    } else if (r.FREQ === "YEARLY") hit = d.getMonth() === startD.getMonth() && d.getDate() === startD.getDate() && (d.getFullYear() - startD.getFullYear()) % interval === 0;
    if (!hit) continue;
    n++;
    if (day < from || exdates.has(day)) continue;
    out.push({ ...ev, id: ev.id + "@" + day, start: day + time, end: endTime ? shiftDay(day, spanDays) + endTime : ev.end ? shiftDay(day, spanDays) : null, recurring: true });
  }
  return out;
}

/** Events between two days (inclusive), recurrences expanded. */
export function parseICS(text, { from = todayKey(), to = shiftDay(todayKey(), 60), sourceId = "ics" } = {}) {
  const lines = unfold(text);
  const events = [];
  let cur = null, calName = "";
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { cur = { exdates: new Set() }; continue }
    if (line === "END:VEVENT") {
      if (cur && cur.start && cur.status !== "CANCELLED") {
        const ev = { id: cur.uid || "ev" + events.length, sourceId, title: cur.summary || "(sem título)", start: cur.start, end: cur.end || null, allDay: cur.start.length === 10, location: cur.location || "", busy: cur.transp !== "TRANSPARENT" };
        if (cur.rrule) events.push(...expand(ev, cur.rrule, from, to, cur.exdates));
        else if (ev.start.slice(0, 10) <= to && (ev.end || ev.start).slice(0, 10) >= from) events.push(ev);
      }
      cur = null; continue;
    }
    const p = prop(line);
    if (!p) continue;
    if (!cur) { if (p.name === "X-WR-CALNAME") calName = unescape(p.value); continue }
    if (p.name === "UID") cur.uid = p.value;
    else if (p.name === "SUMMARY") cur.summary = unescape(p.value);
    else if (p.name === "LOCATION") cur.location = unescape(p.value);
    else if (p.name === "DTSTART") cur.start = icsTime(p.value, p.params);
    else if (p.name === "DTEND") cur.end = icsTime(p.value, p.params);
    else if (p.name === "RRULE") cur.rrule = p.value;
    else if (p.name === "EXDATE") p.value.split(",").forEach(v => { const t = icsTime(v, p.params); if (t) cur.exdates.add(t.slice(0, 10)) });
    else if (p.name === "STATUS") cur.status = p.value;
    else if (p.name === "TRANSP") cur.transp = p.value;
  }
  // A modified single occurrence (RECURRENCE-ID) shares the UID; keep the last one per id.
  const byId = new Map();
  for (const e of events) byId.set(e.id, e);
  return { name: calName, events: [...byId.values()].sort((a, b) => a.start.localeCompare(b.start)) };
}

/* ------------------------------ writing ------------------------------ */

const esc = s => String(s || "").replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");
const icsDate = day => day.replace(/-/g, "");
const icsLocal = (day, hm) => icsDate(day) + "T" + hm.replace(":", "") + "00";
const fold = line => { const out = []; let s = line; while (s.length > 74) { out.push(s.slice(0, 74)); s = " " + s.slice(74) } out.push(s); return out.join("\r\n") };
const BYDAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const DAYSETS = { weekday: [1, 2, 3, 4, 5], saturday: [6], sunday: [0] };

/**
 * GoodLife as a calendar: routine blocks repeat weekly inside each routine period, payments
 * repeat monthly on their day, tasks with a date appear on that day (with a time when they have one).
 */
export function buildICS({ routine, config = {}, tasks = [], events = [] }, { from = todayKey(), stamp = new Date(), include = { routine: true, payments: true, tasks: true, events: true } } = {}) {
  const out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//GoodLife//PT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:GoodLife", "X-WR-TIMEZONE:Europe/Lisbon",
    "BEGIN:VTIMEZONE", "TZID:Europe/Lisbon",
    "BEGIN:DAYLIGHT", "TZOFFSETFROM:+0000", "TZOFFSETTO:+0100", "TZNAME:WEST", "DTSTART:19700329T010000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
    "BEGIN:STANDARD", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0000", "TZNAME:WET", "DTSTART:19701025T020000", "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD",
    "END:VTIMEZONE"];
  const dtstamp = stamp.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const add = (uid, lines) => { out.push("BEGIN:VEVENT", "UID:" + uid + "@goodlife", "DTSTAMP:" + dtstamp, ...lines, "END:VEVENT") };
  if (include.routine) {
    routinePeriods(routine).forEach((p, pi) => {
      const start = p.validFrom && p.validFrom > from ? p.validFrom : from;
      for (const [set, days] of Object.entries(DAYSETS)) {
        (p.blocks[set] || []).forEach((b, bi) => {
          if (isSleep(b)) return;
          // first day of this set on or after the start
          let first = start;
          for (let i = 0; i < 7 && !days.includes(parseDay(first).getDay()); i++) first = shiftDay(first, 1);
          const crosses = b.end <= b.start;
          const rule = "RRULE:FREQ=WEEKLY;BYDAY=" + days.map(d => BYDAY[d]).join(",") + (p.validUntil ? ";UNTIL=" + icsDate(p.validUntil) + "T235959" : "");
          add("r" + pi + "-" + set + "-" + bi, [
            "SUMMARY:" + esc(b.label), "DTSTART;TZID=Europe/Lisbon:" + icsLocal(first, b.start), "DTEND;TZID=Europe/Lisbon:" + icsLocal(crosses ? shiftDay(first, 1) : first, b.end),
            rule, "TRANSP:" + (["work", "intern", "gym"].includes(b.kind) ? "OPAQUE" : "TRANSPARENT"), "CATEGORIES:" + esc(b.kind || "home")
          ]);
        });
      }
    });
  }
  if (include.payments) {
    (config.budget || []).filter(b => b.fixed && b.payDay).forEach((b, i) => {
      // day 29 to 31 becomes "last day of the month" so no month is skipped
      const pd = Number(b.payDay), last = pd > 28;
      const d = parseDay(from); let day = dayKey(new Date(d.getFullYear(), d.getMonth(), last ? 28 : pd, 12));
      if (day < from) { const x = parseDay(day); x.setMonth(x.getMonth() + 1); day = dayKey(x) }
      const slug = String(b.cat).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").slice(0, 30);
      add("pay-" + slug, ["SUMMARY:" + esc("Pagar " + b.cat), "DTSTART;VALUE=DATE:" + icsDate(day), "DTEND;VALUE=DATE:" + icsDate(shiftDay(day, 1)), "RRULE:FREQ=MONTHLY;BYMONTHDAY=" + (last ? -1 : pd), "TRANSP:TRANSPARENT"]);
    });
  }
  if (include.tasks) {
    tasks.filter(t => !t.done && t.due && t.due >= from).forEach(t => {
      const lines = ["SUMMARY:" + esc(t.title)];
      if (t.time) {
        const e = Math.min(23 * 60 + 59, Number(t.time.slice(0, 2)) * 60 + Number(t.time.slice(3)) + (Number(t.minutes) || 30));
        lines.push("DTSTART;TZID=Europe/Lisbon:" + icsLocal(t.due, t.time), "DTEND;TZID=Europe/Lisbon:" + icsLocal(t.due, pad(Math.floor(e / 60)) + ":" + pad(e % 60)));
      } else lines.push("DTSTART;VALUE=DATE:" + icsDate(t.due), "DTEND;VALUE=DATE:" + icsDate(shiftDay(t.due, 1)), "TRANSP:TRANSPARENT");
      add("task-" + t.id, lines);
    });
  }
  if (include.events) {
    // commitments created in GoodLife (calendar imports stay in their own calendars)
    events.filter(e => (e.sourceId === "goodlife" || e.sourceId === "study") && String(e.end || e.start).slice(0, 10) >= from).forEach(e => {
      const t = v => v.length === 10 ? "VALUE=DATE:" + icsDate(v) : "TZID=Europe/Lisbon:" + icsLocal(v.slice(0, 10), v.slice(11, 16));
      const lines = ["SUMMARY:" + esc(e.title), "DTSTART;" + t(e.start), "DTEND;" + t(e.end || e.start)];
      if (e.location) lines.push("LOCATION:" + esc(e.location));
      add("ev-" + e.id, lines);
    });
  }
  out.push("END:VCALENDAR");
  return out.map(fold).join("\r\n") + "\r\n";
}
