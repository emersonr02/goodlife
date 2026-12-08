process.env.TZ = "Europe/Lisbon";
import test from "node:test";
import assert from "node:assert/strict";
import { planSync, normalizeEvent, sourcesOf, localEvent, localStamp, fromDevice, fromGoogle, fromGraph, safeId } from "../src/lib/calendarSync.js";
import { dayAgenda } from "../src/lib/agenda.js";
import { buildICS, parseICS } from "../src/lib/ics.js";

const SRC = { id: "ics-trabalho", name: "Trabalho", kind: "ics" };

test("planSync writes new events, skips unchanged ones and deletes what the source dropped", () => {
  const incoming = [
    { id: "a", title: "Reunião", start: "2027-01-12T10:00", end: "2027-01-12T11:00" },
    { id: "b", title: "Almoço", start: "2027-01-12T13:00", end: "2027-01-12T14:00" }
  ];
  const first = planSync([], SRC, incoming);
  assert.equal(first.put.length, 2);
  assert.equal(first.del.length, 0);
  const stored = first.put.map(([id, data]) => ({ id, ...data }));
  stored.push({ id: "ics-trabalho_old", ...normalizeEvent({ title: "Antigo", start: "2027-01-10T09:00" }, SRC) });
  stored.push({ id: "other_x", sourceId: "google", title: "Outro", start: "2027-01-12T09:00", end: "2027-01-12T10:00" });
  const changed = [{ ...incoming[0] }, { ...incoming[1], title: "Almoço com a equipa" }];
  const second = planSync(stored, SRC, changed);
  assert.equal(second.unchanged, 1);
  assert.deepEqual(second.put.map(p => p[1].title), ["Almoço com a equipa"]);
  assert.deepEqual(second.del, ["ics-trabalho_old"]);
});

test("events without an end get one, ids are safe for Firestore", () => {
  assert.equal(normalizeEvent({ title: "Feriado", start: "2027-04-25" }, SRC).end, "2027-04-26");
  assert.equal(normalizeEvent({ title: "Lembrete", start: "2027-04-25T09:00" }, SRC).end, "2027-04-25T09:00");
  assert.ok(!safeId("abc/def@google.com").includes("/"));
});

test("commitments created in GoodLife cross midnight correctly", () => {
  const e = localEvent({ title: "Festa", day: "2027-01-15", time: "23:00", minutes: 120 });
  assert.equal(e.start, "2027-01-15T23:00");
  assert.equal(e.end, "2027-01-16T01:00");
  assert.equal(e.sourceId, "goodlife");
});

test("phone, Google and Outlook events come in the same shape", () => {
  const start = new Date(2027, 0, 12, 15, 30).getTime();
  const dev = fromDevice({ id: "77", title: "Dentista", startDate: start, endDate: start + 3600000, isAllDay: false, availability: 0, location: "Porto" }, "Pessoal");
  assert.equal(dev.start, "2027-01-12T15:30");
  assert.equal(dev.end, "2027-01-12T16:30");
  assert.equal(dev.id, "77_" + start);
  assert.equal(dev.busy, true);
  const allDay = fromDevice({ id: "9", title: "Férias", startDate: Date.UTC(2027, 7, 2), endDate: Date.UTC(2027, 7, 3), isAllDay: true });
  assert.equal(allDay.start, "2027-08-02");
  assert.equal(allDay.end, "2027-08-03");
  const g = fromGoogle({ id: "x1", summary: "Call", start: { dateTime: "2027-01-12T10:00:00Z" }, end: { dateTime: "2027-01-12T10:30:00Z" }, transparency: "transparent" });
  assert.equal(g.start, "2027-01-12T10:00"); // Lisbon is UTC+0 in January
  assert.equal(g.busy, false);
  assert.equal(fromGoogle({ id: "c", status: "cancelled", start: { date: "2027-01-12" } }), null);
  const o = fromGraph({ id: "o1", subject: "Revisão", start: { dateTime: "2027-07-01T09:00:00.0000000" }, end: { dateTime: "2027-07-01T10:00:00.0000000" }, isAllDay: false, showAs: "busy", location: { displayName: "Sala 2" } });
  assert.equal(o.start, "2027-07-01T09:00");
  assert.equal(o.location, "Sala 2");
  assert.equal(localStamp("2027-07-01T08:00:00Z"), "2027-07-01T09:00"); // summer time
});

test("sourcesOf lists imported calendars, not GoodLife's own commitments", () => {
  const list = sourcesOf([
    { sourceId: "ics-trabalho", sourceName: "Trabalho", start: "2027-01-12T10:00", end: "2027-01-12T11:00" },
    { sourceId: "ics-trabalho", sourceName: "Trabalho", start: "2027-01-01T10:00", end: "2027-01-01T11:00" },
    { sourceId: "goodlife", start: "2027-01-12T10:00", end: "2027-01-12T11:00" }
  ], "2027-01-11");
  assert.equal(list.length, 1);
  assert.equal(list[0].count, 1);
});

test("a phone meeting over the gym shows up as a clash with a new time", () => {
  const routine = { periods: [{ id: "p", validFrom: "2026-01-01", blocks: {
    weekday: [{ start: "07:30", end: "16:30", label: "Trabalho", kind: "work" }, { start: "18:00", end: "19:30", label: "Ginásio", kind: "gym" }, { start: "23:00", end: "07:00", label: "Dormir", kind: "rest" }],
    saturday: [], sunday: [] } }] };
  const ev = fromDevice({ id: "5", title: "Consulta", startDate: new Date(2027, 0, 12, 18, 0).getTime(), endDate: new Date(2027, 0, 12, 19, 0).getTime() }, "Pessoal");
  const stored = planSync([], { id: "device", name: "Telemóvel", kind: "device" }, [ev]).put.map(([id, data]) => ({ id, ...data }));
  const ag = dayAgenda({ routine, events: stored, tasks: [] }, "2027-01-12");
  assert.equal(ag.clashes.length, 1);
  assert.equal(ag.clashes[0].kind, "gym");
  assert.ok(ag.clashes[0].move, "expected a proposed time");
});

test("GoodLife's own commitments are exported to the .ics file and read back", () => {
  const ev = { id: "e1", ...localEvent({ title: "Dentista", day: "2099-03-02", time: "15:00", minutes: 45, location: "Porto" }) };
  const text = buildICS({ routine: null, config: {}, tasks: [], events: [ev] }, { from: "2099-03-01", stamp: new Date(Date.UTC(2099, 0, 1)) });
  assert.match(text, /SUMMARY:Dentista/);
  const back = parseICS(text, { from: "2099-03-01", to: "2099-03-31" });
  const got = back.events.find(e => e.title === "Dentista");
  assert.equal(got.start, "2099-03-02T15:00");
  assert.equal(got.end, "2099-03-02T15:45");
  assert.equal(got.location, "Porto");
});
