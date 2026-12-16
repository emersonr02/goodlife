import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyTargets, dayActivity, stepsKcal } from "../src/lib/nutrition.js";
import { workoutKcal } from "../src/lib/training.js";

const P = { sex: "m", birthDate: "1995-01-01", heightCm: 178, activity: 1.35, deficit: 500 };

test("steps kcal scale with weight", () => {
  assert.equal(stepsKcal(10000, 80), 400);
  assert.equal(stepsKcal(0, 80), 0);
});

test("a finished day uses the steps instead of the fixed factor", () => {
  const none = dailyTargets(P, 80);
  const low = dailyTargets(P, 80, 0, { stepsKcal: stepsKcal(2000, 80) });
  const high = dailyTargets(P, 80, 0, { stepsKcal: stepsKcal(15000, 80) });
  assert.ok(low.burn < none.burn, "a still day burns less than the default");
  assert.ok(high.burn > none.burn, "a walking day burns more");
  assert.equal(high.base, high.still + 600);
  assert.ok(high.fromSteps);
});

test("today (partial) never goes below the default estimate", () => {
  const none = dailyTargets(P, 80);
  const morning = dailyTargets(P, 80, 0, { stepsKcal: stepsKcal(800, 80), partial: true });
  assert.equal(morning.burn, none.burn);
  assert.equal(morning.fromSteps, false);
});

test("a walk logged as a workout is not counted twice", () => {
  const a = dayActivity({ workouts: [{ date: "2026-12-16", name: "Caminhada", kcal: 200 }], steps: [{ date: "2026-12-16", steps: 12000 }] }, "2026-12-16", 80, workoutKcal);
  assert.equal(a.trainKcal, 200);
  assert.equal(a.stepsKcal, 480 - 200);
  const b = dayActivity({ workouts: [], steps: [] }, "2026-12-16", 80, workoutKcal);
  assert.equal(b.stepsKcal, null);
});
