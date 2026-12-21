import { test } from "node:test";
import assert from "node:assert/strict";
import { planRoutineChanges, routineChangesPatch } from "../src/lib/routineChanges.js";

const routine = { periods: [{ id: "p", from: "2026-01-01", to: null, blocks: { weekday: [
  { kind: "work", label: "Trabalho", start: "09:00", end: "17:45" },
  { kind: "gym", label: "Ginásio", start: "18:15", end: "19:15" },
  { kind: "sleep", label: "Dormir", start: "23:00", end: "07:00" }
], saturday: [], sunday: [] } }] };

test("move the gym after work, one day", () => {
  const it = planRoutineChanges(routine, [{ action: "move_gym", from: "2026-12-22", to: "2026-12-22", start: "", end: "", relative: "after_work", days: [] }], "2026-12-21");
  assert.deepEqual(it.map(x => [x.day, x.to]), [["2026-12-22", { start: "18:05", end: "19:05" }]]);
});

test("next week at 7, before work; weekends left out", () => {
  const it = planRoutineChanges(routine, [{ action: "move_gym", from: "2026-12-28", to: "2027-01-03", start: "07:00", end: "", relative: "before_work", days: [] }], "2026-12-21");
  assert.equal(it.length, 5);
  assert.ok(it.every(x => x.to.start === "07:00" && x.to.end === "08:00"));
  const p = routineChangesPatch(routine, it);
  assert.equal(Object.keys(p.overrides).length, 5);
});

test("skip the gym tomorrow", () => {
  const it = planRoutineChanges(routine, [{ action: "skip_gym", from: "2026-12-22", to: "", start: "", end: "", relative: "none", days: [] }], "2026-12-21");
  assert.equal(it[0].to, null);
});
