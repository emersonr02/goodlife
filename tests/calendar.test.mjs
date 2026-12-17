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
  const changed = [{ ...incoming[0] }, { ...incoming[1], title: "Almoço com a equipe" }];
  const second = planSync(stored, SRC, changed);
  assert.equal(second.unchanged, 1);
  assert.deepEqual(second.put.map(p => p[1].title), ["Almoço com a equipe"]);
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
  const stored = planSync([], { id: "device", name: "Celular", kind: "device" }, [ev]).put.map(([id, data]) => ({ id, ...data }));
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

test("the morning brief names the workout, the commitments and the payments of the day", async () => {
  const { dayBrief } = await import("../src/lib/brief.js");
  const routine = { periods: [{ id: "p", validFrom: "2026-01-01", blocks: {
    weekday: [{ start: "09:00", end: "17:00", label: "Trabalho", kind: "work" }, { start: "18:00", end: "19:00", label: "Ginásio", kind: "gym" }, { start: "23:00", end: "07:00", label: "Dormir", kind: "rest" }],
    saturday: [], sunday: [] } }] };
  const config = { workoutPlan: [{ name: "Peito", exercises: [] }], gymDays: [1, 2, 3, 4, 5], budget: [{ cat: "Renda", fixed: true, payDay: 12 }] };
  const quiet = dayBrief({ routine, config, events: [], tasks: [], workouts: [] }, "2027-01-12");
  assert.equal(quiet.wake, "07:00");
  assert.match(quiet.body, /Treino de Peito às 18:00/);
  assert.match(quiet.body, /pagar Renda/);
  const ev = { id: "e", sourceId: "device", title: "Consulta", start: "2027-01-12T18:00", end: "2027-01-12T18:45", allDay: false, busy: true };
  const busy = dayBrief({ routine, config, events: [ev], tasks: [], workouts: [] }, "2027-01-12");
  assert.equal(busy.clash, true);
  assert.match(busy.body, /^Consulta coincide com o treino/);
  assert.equal(dayBrief({ routine, config: {}, events: [], tasks: [], workouts: [] }, "2027-01-16"), null);
});

test("real-world .ics: moved occurrence, old yearly series, 2nd Tuesday, Paris time, cancelled", async () => {
  const { readICS } = await import("../src/lib/icsRead.js");
  const ics = [
"BEGIN:VCALENDAR","VERSION:2.0","X-WR-CALNAME:Teste",
"BEGIN:VEVENT","UID:r1","DTSTART;TZID=Europe/Lisbon:20270104T100000","DTEND;TZID=Europe/Lisbon:20270104T110000","RRULE:FREQ=WEEKLY;BYDAY=MO","SUMMARY:Semanal","END:VEVENT",
"BEGIN:VEVENT","UID:r1","RECURRENCE-ID;TZID=Europe/Lisbon:20270111T100000","DTSTART;TZID=Europe/Lisbon:20270111T150000","DTEND;TZID=Europe/Lisbon:20270111T160000","SUMMARY:Semanal (mudada)","END:VEVENT",
"BEGIN:VEVENT","UID:b1","DTSTART;VALUE=DATE:19900315","DTEND;VALUE=DATE:19900316","RRULE:FREQ=YEARLY","SUMMARY:Aniversário","TRANSP:TRANSPARENT","END:VEVENT",
"BEGIN:VEVENT","UID:m1","DTSTART:20270112T090000Z","DTEND:20270112T093000Z","RRULE:FREQ=MONTHLY;BYDAY=2TU;COUNT=3","SUMMARY:Segunda terça","END:VEVENT",
"BEGIN:VEVENT","UID:p1","DTSTART;TZID=Europe/Paris:20270120T150000","DTEND;TZID=Europe/Paris:20270120T160000","SUMMARY:Paris","END:VEVENT",
"BEGIN:VEVENT","UID:c1","DTSTART:20270121T090000Z","DTEND:20270121T100000Z","STATUS:CANCELLED","SUMMARY:Cancelada","END:VEVENT",
"END:VCALENDAR"].join("\r\n");
  const r = await readICS(ics, { from: "2027-01-01", to: "2027-03-31" });
  const at = t => r.events.filter(e => e.title === t).map(e => e.start);
  assert.deepEqual(at("Semanal (mudada)"), ["2027-01-11T15:00"]);
  assert.ok(!at("Semanal").includes("2027-01-11T10:00"));
  assert.deepEqual(at("Aniversário"), ["2027-03-15"]);
  assert.deepEqual(at("Segunda terça"), ["2027-01-12T09:00", "2027-02-09T09:00", "2027-03-09T09:00"]);
  assert.deepEqual(at("Paris"), ["2027-01-20T14:00"]);
  assert.deepEqual(at("Cancelada"), []);
});

test("closing the day proposes the planned workout and the usual food", async () => {
  const { closeDayPlan, closingTime } = await import("../src/lib/closeDay.js");
  const routine = { periods: [{ id: "p", validFrom: "2026-01-01", blocks: {
    weekday: [{ start: "18:00", end: "19:00", label: "Ginásio", kind: "gym" }, { start: "23:00", end: "07:00", label: "Dormir", kind: "rest" }], saturday: [], sunday: [] } }] };
  const config = { workoutPlan: [{ name: "Pernas", exercises: [{ name: "Agachamento", sets: 3, reps: "8-10" }] }], gymDays: [1, 2, 3, 4, 5] };
  const egg = (date, meal) => ({ id: date + meal, date, meal, name: "Ovo", grams: 100, kcal: 150, protein: 12, carbs: 1, fat: 10 });
  const foodLog = [egg("2027-01-10", "breakfast"), egg("2027-01-11", "breakfast")];
  const d = { config, routine, workouts: [], tx: [], foodLog, water: [], closures: [], tasks: [{ id: "t", title: "Ligar ao banco", due: "2027-01-13", done: false }] };
  const p = closeDayPlan(d, "2027-01-12", new Date(2027, 0, 12, 22, 30));
  assert.equal(p.workout.planned.name, "Pernas");
  assert.equal(p.workout.planned.durationMin, 60);
  assert.equal(p.workout.planned.exercises[0].sets, 3);
  assert.deepEqual(p.food.options.map(o => o.id), ["usual", "yesterday"]);
  assert.equal(p.food.options[0].kcal, 150);
  assert.equal(p.tomorrow.tasks.length, 1);
  assert.equal(closingTime(routine, new Date(2027, 0, 12, 12)), 22 * 60 + 15);
});

test("a routine period that ends with nothing after it is flagged", async () => {
  const { routineEnding } = await import("../src/lib/routine.js");
  const doc = { periods: [{ id: "a", name: "Estágio", validFrom: "2026-09-01", validUntil: "2027-02-28", blocks: {} }] };
  assert.equal(routineEnding(doc, "2027-01-20"), null);
  assert.deepEqual(routineEnding(doc, "2027-02-20"), { name: "Estágio", until: "2027-02-28", daysLeft: 8, ended: false });
  assert.equal(routineEnding(doc, "2027-03-03").ended, true);
  const next = { periods: [...doc.periods, { id: "b", name: "Depois", validFrom: "2027-03-01", blocks: {} }] };
  assert.equal(routineEnding(next, "2027-02-20"), null);
});

test("Health Connect records become nights, steps and weights; manual entries win", async () => {
  const { nightsFrom, stepsFrom, weightsFrom, healthWrites } = await import("../src/lib/healthSync.js");
  const L = (d, h, m = 0) => new Date(2027, 0, d, h, m);
  const night = { startTime: L(11, 23, 30), endTime: L(12, 7, 0), stages: [
    { startTime: L(11, 23, 30), endTime: L(11, 23, 50), stage: 1 }, { startTime: L(11, 23, 50), endTime: L(12, 6, 50), stage: 4 }, { startTime: L(12, 6, 50), endTime: L(12, 7, 0), stage: 1 }] };
  const nap = { startTime: L(12, 15), endTime: L(12, 16), stages: [] };
  const n = nightsFrom([night, nap]);
  assert.equal(n.length, 1);
  assert.equal(n[0].date, "2027-01-12");
  assert.equal(n[0].hours, 7);
  assert.equal(n[0].bed, "23:30");
  const s = stepsFrom([{ startTime: L(12, 8), endTime: L(12, 9), count: 1200 }, { startTime: L(12, 18), endTime: L(12, 19), count: 3000 }]);
  assert.deepEqual(s.map(x => [x.date, x.steps]), [["2027-01-12", 4200]]);
  const w = weightsFrom([{ time: L(12, 7), weight: { unit: "kilogram", value: 80.04 } }, { time: L(12, 8), weight: { unit: "gram", value: 79900 } }]);
  assert.equal(w[0].kg, 79.9);
  const writes = healthWrites({ nights: n, steps: s, weights: w }, { sleep: [{ date: "2027-01-12", hours: 6.5 }], steps: [], weights: [] });
  assert.deepEqual(writes.map(x => x[0]), ["steps/2027-01-12", "weights/2027-01-12"]);
});

test("publishing the plan: workouts in rotation, payments, own commitments; reconcile without duplicates", async () => {
  const { plannedEvents, reconcile } = await import("../src/lib/calendarSync.js");
  const routine = { periods: [{ id: "p", validFrom: "2026-01-01", blocks: {
    weekday: [{ start: "18:00", end: "19:00", label: "Ginásio", kind: "gym" }], saturday: [], sunday: [] } }] };
  const config = { workoutPlan: [{ name: "Peito", exercises: [{ name: "Supino" }] }, { name: "Costas", exercises: [{ name: "Remada" }] }], gymDays: [1, 2, 3, 4, 5],
    budget: [{ cat: "Renda", amount: 500, fixed: true, payDay: 13 }] };
  const evs = [{ id: "e1", sourceId: "goodlife", title: "Dentista", start: "2027-01-14T15:00", end: "2027-01-14T16:00" }];
  const w = plannedEvents({ routine, config, events: evs, workouts: [] }, "2027-01-11", 5);
  assert.deepEqual(w.filter(x => x.key.startsWith("wo")).map(x => x.title), ["Treino: Peito", "Treino: Costas", "Treino: Peito", "Treino: Costas", "Treino: Peito"]);
  assert.ok(w.some(x => x.key === "pay-renda-2027-01-13" && x.allDay));
  assert.ok(w.some(x => x.key === "ev-e1"));
  const existing = [
    { id: "1", key: "wo-2027-01-11", title: "Treino: Peito", start: w[0].start, end: w[0].end },
    { id: "2", key: "wo-2027-01-12", title: "Treino: Pernas", start: 0, end: Date.now() + 1e9 },
    { id: "3", key: "wo-2027-01-12", title: "Treino: Pernas", start: 0, end: Date.now() + 1e9 },
    { id: "4", key: "old-thing", title: "x", start: 0, end: Date.now() + 1e9 }
  ];
  const r = reconcile(w, existing, Date.now());
  assert.ok(!r.create.some(x => x.key === "wo-2027-01-11"));
  assert.deepEqual(r.remove.sort(), ["2", "3", "4"]);
  assert.equal(r.create.length, w.length - 1);
});

// ---------------- studies ----------------
import { upcoming as studyUpcoming, subjectStats, studyEvents, subjectLabel } from "../src/lib/study.js";
test("study: upcoming, stats and agenda events", () => {
  const subjects = [{ id: "s1", code: "UFCD 0001", name: "Exemplo" }];
  const items = [
    { id: "a", subjectId: "s1", kind: "trabalho", title: "Relatório", due: "2027-03-12", status: "todo" },
    { id: "b", subjectId: "s1", kind: "prova", title: "Teste", due: "2027-03-10", time: "14:00", minutes: 60, status: "doing" },
    { id: "c", subjectId: "s1", kind: "ficha", title: "Ficha 1", due: "2027-03-01", status: "graded", grade: 16 },
    { id: "d", subjectId: "s1", kind: "ficha", title: "Ficha 2", due: "2027-03-03", status: "graded", grade: 12, weight: 3 }
  ];
  const up = studyUpcoming(items, "2027-03-09");
  assert.deepEqual(up.map(x => [x.id, x.daysLeft]), [["b", 1], ["a", 3]]);
  const st = subjectStats(subjects[0], items, "2027-03-09");
  assert.equal(st.open, 2); assert.equal(st.avg, 13); assert.equal(st.next.id, "b");
  assert.equal(subjectLabel(subjects[0]), "UFCD 0001: Exemplo");
  const ev = studyEvents(items, subjects);
  assert.equal(ev.length, 2);
  const t = ev.find(e => e.id === "st-b");
  assert.equal(t.start, "2027-03-10T14:00"); assert.equal(t.end, "2027-03-10T15:00"); assert.equal(t.sourceId, "study");
  assert.match(t.title, /^Prova: Teste \(UFCD 0001\)/);
  const w = ev.find(e => e.id === "st-a");
  assert.equal(w.allDay, true); assert.equal(w.end, "2027-03-13");
});

test("steps: one app per day (no double counting) and records split at midnight", async () => {
  const { stepsFrom } = await import("../src/lib/healthSync.js");
  const L = (d, h, m = 0) => new Date(2027, 0, d, h, m);
  const watch = { metadata: { dataOrigin: "com.mi.health" } }, phone = { metadata: { dataOrigin: "com.google.android.apps.fitness" } };
  const s = stepsFrom([
    { ...watch, startTime: L(12, 8), endTime: L(12, 9), count: 5000 },
    { ...phone, startTime: L(12, 8), endTime: L(12, 9), count: 3000 },
    { ...watch, startTime: L(12, 23, 50), endTime: L(13, 0, 10), count: 200 }
  ]);
  assert.deepEqual(s.map(x => [x.date, x.steps, x.origin]), [["2027-01-12", 5100, "com.mi.health"], ["2027-01-13", 100, "com.mi.health"]]);
});
