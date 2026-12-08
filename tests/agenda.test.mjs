import { test } from "node:test";
import assert from "node:assert/strict";
import { dayAgenda, eventsOnDay, freeSlots, localParts, weekLoad } from "../src/lib/agenda.js";
import { parseICS, buildICS, icsTime } from "../src/lib/ics.js";
import { generateRoutine } from "../src/lib/routineGen.js";

const routine = generateRoutine({ wake: "06:30", sleepHours: 7.5, work: { label: "Trabalho", start: "07:30", end: "16:00" }, commute: 20, gym: { when: "after", minutes: 60 } });
const DAY = "2027-01-12"; // Tuesday

test("events are clipped to the day and all-day events kept apart", () => {
  const ev = [
    { id: "a", title: "Reunião", start: DAY + "T10:00", end: DAY + "T11:00" },
    { id: "b", title: "Viagem", start: "2027-01-11T22:00", end: DAY + "T02:00" },
    { id: "c", title: "Feriado", start: DAY, end: "2027-01-13", allDay: true },
    { id: "d", title: "Outro dia", start: "2027-01-14T10:00", end: "2027-01-14T11:00" }
  ];
  const r = eventsOnDay(ev, DAY);
  assert.deepEqual(r.timed.map(e => [e.id, e.start, e.end]), [["b", "00:00", "02:00"], ["a", "10:00", "11:00"]]);
  assert.deepEqual(r.allDay.map(e => e.id), ["c"]);
  assert.equal(eventsOnDay(ev, "2027-01-13").allDay.length, 0, "all-day end is exclusive");
  assert.equal(localParts("2027-01-12T09:30").min, 570);
});

test("a meeting over the gym block gets a proposal to move the workout", () => {
  const gym = dayAgenda({ routine }, DAY).items.find(i => i.block === "gym");
  const meeting = { id: "m", title: "Dentista", start: DAY + "T" + gym.start, end: DAY + "T" + gym.end };
  const a = dayAgenda({ routine, events: [meeting] }, DAY);
  const c = a.clashes.find(x => x.kind === "gym");
  assert.ok(c && c.move, "proposes another time");
  assert.ok(c.move.start >= gym.end || c.move.end <= gym.start);
  const work = dayAgenda({ routine, events: [{ id: "w", title: "Médico", start: DAY + "T10:00", end: DAY + "T11:00" }] }, DAY);
  assert.equal(work.clashes[0].kind, "work");
});

test("untimed tasks are placed in free gaps after now", () => {
  const tasks = [
    { id: "t1", title: "Ligar ao banco", due: "2027-01-10" },
    { id: "t2", title: "Encomendar filamento", due: DAY, minutes: 45 },
    { id: "t3", title: "Mais tarde", due: "2027-01-20" },
    { id: "t4", title: "Com hora", due: DAY, time: "21:00" }
  ];
  const a = dayAgenda({ routine, tasks }, DAY, new Date(2027, 0, 12, 12, 0));
  assert.deepEqual(a.proposals.map(p => p.task.id), ["t1", "t2"]);
  assert.ok(a.proposals[0].start >= "16:00", "not during work: " + a.proposals[0].start);
  assert.ok(a.items.some(i => i.kind === "task" && i.id === "t4"));
  assert.ok(a.proposals[1].start >= a.proposals[0].end);
  const gaps = freeSlots([{ startMin: 600, endMin: 660, hard: true }], 540, 720, 15);
  assert.deepEqual(gaps.map(g => [g.startMin, g.endMin]), [[540, 600], [660, 720]]);
  assert.equal(weekLoad({ routine, events: [] }, DAY, 3).length, 3);
});

test("ICS import: times, all-day, recurrences and exceptions", () => {
  const ics = [
    "BEGIN:VCALENDAR", "X-WR-CALNAME:Trabalho",
    "BEGIN:VEVENT", "UID:1", "SUMMARY:Daily", "DTSTART:20270111T090000Z", "DTEND:20270111T091500Z", "RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=6", "EXDATE:20270113T090000Z", "END:VEVENT",
    "BEGIN:VEVENT", "UID:2", "SUMMARY:Feriado\\, praia", "DTSTART;VALUE=DATE:20270120", "DTEND;VALUE=DATE:20270121", "END:VEVENT",
    "BEGIN:VEVENT", "UID:3", "SUMMARY:Cancelado", "STATUS:CANCELLED", "DTSTART:20270112T100000", "END:VEVENT",
    "BEGIN:VEVENT", "UID:4", "SUMMARY:Jantar", "DTSTART;TZID=Europe/Lisbon:20270115T", " 203000", "DTEND;TZID=Europe/Lisbon:20270115T223000", "END:VEVENT",
    "END:VCALENDAR"
  ].join("\r\n");
  const r = parseICS(ics, { from: "2027-01-11", to: "2027-01-31" });
  assert.equal(r.name, "Trabalho");
  const daily = r.events.filter(e => e.title === "Daily").map(e => e.start.slice(0, 10));
  assert.deepEqual(daily, ["2027-01-11", "2027-01-15", "2027-01-18", "2027-01-20", "2027-01-22"]);
  assert.ok(r.events.some(e => e.title === "Feriado, praia" && e.allDay));
  assert.ok(!r.events.some(e => e.title === "Cancelado"));
  assert.ok(r.events.some(e => e.title === "Jantar" && e.start === "2027-01-15T20:30"), "folded line joined");
  assert.equal(icsTime("20270120", { VALUE: "DATE" }), "2027-01-20");
});

test("ICS export round-trips the plan", () => {
  const text = buildICS({ routine, config: { budget: [{ cat: "Renda", fixed: true, payDay: 8, amount: 300 }] }, tasks: [{ id: "x", title: "Dentista", due: "2027-01-14", time: "15:00", minutes: 60 }, { id: "y", title: "IRS", due: "2027-01-20" }] }, { from: "2027-01-11", stamp: new Date(Date.UTC(2027, 0, 11)) });
  assert.match(text, /BEGIN:VCALENDAR/);
  assert.match(text, /BEGIN:VTIMEZONE/);
  assert.ok(text.split("\r\n").every(l => l.length <= 75));
  const back = parseICS(text, { from: "2027-01-11", to: "2027-02-15" });
  assert.ok(back.events.some(e => e.title === "Dentista" && e.start === "2027-01-14T15:00" && e.end === "2027-01-14T16:00"));
  assert.ok(back.events.some(e => e.title === "Pagar Renda" && e.start === "2027-02-08"));
  assert.ok(back.events.some(e => e.title === "Trabalho" && e.start === "2027-01-12T07:30"));
  assert.ok(!back.events.some(e => e.title === "Trabalho" && e.start.startsWith("2027-01-16")), "no work on Saturday");
});
