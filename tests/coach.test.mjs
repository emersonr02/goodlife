import { test } from "node:test";
import assert from "node:assert/strict";
import { strengthKcal } from "../src/lib/workoutSession.js";
import { coachContext, weekRange } from "../src/lib/coachWeek.js";
import { swapOptions } from "../src/lib/program.js";
import { FULL_GYM } from "../src/catalog/exercises.js";

test("workout kcal come from load, reps, sets and range, not from the clock", () => {
  const legs = [{ name: "Leg press", log: Array(5).fill({ kg: 150, reps: 10 }) }];
  const arms = [{ name: "Rosca direta com barra", log: Array(5).fill({ kg: 20, reps: 10 }) }];
  assert.ok(strengthKcal(legs, 50, 80) > strengthKcal(arms, 50, 80));
  assert.equal(strengthKcal(arms, 30, 80), strengthKcal(arms, 90, 80));
  assert.equal(strengthKcal([], 60, 80), 0);
  // body weight matters only when the body moves
  const pull = [{ name: "Elevações", log: Array(3).fill({ kg: 0, reps: 8 }) }];
  assert.ok(strengthKcal(pull, 0, 90) > strengthKcal(pull, 0, 70));
  assert.equal(strengthKcal(arms, 0, 90), strengthKcal(arms, 0, 70));
});

test("coach context: last full week, Monday to Sunday, sums done by the app", () => {
  const r = weekRange("2026-12-17");
  assert.deepEqual([r.from, r.to], ["2026-12-07", "2026-12-13"]);
  assert.deepEqual(["2026-12-14", "2026-12-20"].map(d => weekRange(d).to), ["2026-12-13", "2026-12-13"]);
  const d = { config: { profile: { sex: "m", birthDate: "1995-01-01", heightCm: 178, activity: 1.35, deficit: 500 }, gymDays: [1, 3, 5] }, weights: [{ date: "2026-12-01", kg: 80 }],
    closures: [{ date: "2026-12-15", foodComplete: true }], foodLog: [{ date: "2026-12-15", kcal: 2000, protein: 150, carbs: 150, fat: 70 }, { date: "2026-12-14", meal: "lunch", kcal: 600 }], workouts: [{ date: "2026-12-14", name: "A", durationMin: 60, volume: 5000, exercises: [{ name: "Supino reto com barra", kg: 70, reps: 8 }] }, { date: "2026-12-07", name: "A", exercises: [{ name: "Supino reto com barra", kg: 67.5, reps: 8 }] }], steps: [], sleep: [], water: [] };
  const n = coachContext(d, "nutri", "2026-12-21");
  assert.equal(n.thisPeriod.daysLogged, 1);
  assert.equal(n.thisPeriod.avgKcal, 2000);
  assert.equal(n.thisPeriod.daysIncomplete, 1);
  const p = coachContext(d, "personal", "2026-12-21");
  assert.equal(p.thisPeriod.workouts, 1);
  assert.deepEqual(p.loads, [{ exercise: "Supino reto com barra", now: 70, before: 67.5 }]);
});

test("swap: same movement first, then the same muscles", () => {
  const o = swapOptions("bench-bb", { equipment: FULL_GYM });
  assert.ok(o.same.some(e => e.id === "bench-db"));
  assert.ok(o.same.length + o.muscle.length > 8);
  assert.ok(!o.same.some(e => e.id === "bench-bb"));
});
