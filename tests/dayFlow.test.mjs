import { test } from "node:test";
import assert from "node:assert/strict";
import { reflowDay, actualPatch } from "../src/lib/dayFlow.js";
import { todayKey } from "../src/lib/dates.js";

const DAY = [
  { kind: "home", label: "Casa e preparação", start: "07:00", end: "08:40" },
  { kind: "work", label: "Trabalho", start: "09:00", end: "17:45" },
  { kind: "home", label: "Casa", start: "17:45", end: "18:15" },
  { kind: "gym", label: "Ginásio", start: "18:15", end: "19:15" },
  { kind: "free", label: "Livre", start: "19:15", end: "21:30" },
  { kind: "rest", label: "Descanso e leitura", start: "21:30", end: "23:00" },
  { kind: "sleep", label: "Dormir", start: "23:00", end: "07:00" }
];
const at = (list, label) => list.filter(b => b.label === label).map(b => b.start + "-" + b.end);

test("morning workout: gap after it, work calculated, evening slot becomes free", () => {
  const r = reflowDay(DAY, { gym: { start: "06:40", end: "07:50" } }, { buffer: 20 });
  assert.deepEqual(at(r, "Ginásio"), ["06:40-07:50"]);
  assert.deepEqual(at(r, "Banho e deslocamento"), ["07:50-08:10"]);
  assert.deepEqual(at(r, "Trabalho"), ["08:10-16:55"]);
  assert.deepEqual(at(r, "Casa e preparação"), []);
  // ending earlier leaves free time; the evening keeps its times and the old gym slot is free
  assert.deepEqual(at(r, "Casa"), ["17:45-18:15"]);
  assert.deepEqual(at(r, "Livre"), ["18:15-21:30"]);
  assert.ok(!r.some(b => b.kind === "gym" && b.start === "18:15"));
});

test("a running workout keeps its planned length until it ends", () => {
  const r = reflowDay(DAY, { gym: { start: "06:30" } }, { buffer: 15 });
  assert.deepEqual(at(r, "Ginásio"), ["06:30-07:30"]);
  assert.deepEqual(at(r, "Trabalho"), ["07:45-16:30"]);
});

test("real work start overrides the calculated one and pushes the evening", () => {
  const r = reflowDay(DAY, { work: { start: "09:30" } }, { buffer: 20 });
  assert.deepEqual(at(r, "Trabalho"), ["09:30-18:15"]);
  assert.deepEqual(at(r, "Ginásio"), ["18:45-19:45"]);
  assert.deepEqual(at(r, "Descanso e leitura"), ["22:00-23:00"]);
});

test("real end of work", () => {
  const r = reflowDay(DAY, { work: { start: "09:00", end: "18:30" } }, { buffer: 20 });
  assert.deepEqual(at(r, "Trabalho"), ["09:00-18:30"]);
  assert.deepEqual(at(r, "Ginásio"), ["19:00-20:00"]);
});

test("no real times: same blocks", () => {
  assert.equal(reflowDay(DAY, null), DAY);
});

test("actualPatch sets and clears", () => {
  const t = todayKey();
  const a = actualPatch({}, t, "gym", "start", "06:40");
  assert.deepEqual(a.actuals[t], { gym: { start: "06:40" } });
  const b = actualPatch({ actuals: { ...a.actuals, "2000-01-01": {} } }, t, "gym", "end", "07:50");
  assert.deepEqual(b.actuals[t].gym, { start: "06:40", end: "07:50" });
  assert.equal(b.actuals["2000-01-01"], undefined);
});
