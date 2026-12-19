import { test } from "node:test";
import assert from "node:assert/strict";
import { bestE1rm, e1rm, repsInReserve, setWeight } from "../src/lib/effort.js";
import { fatigueMap } from "../src/lib/fatigue.js";

const hist = [{ date: "2026-12-01", exercises: [{ name: "Agachamento livre", log: [{ kg: 100, reps: 6 }] }] }];

test("Epley max and reps in reserve", () => {
  assert.equal(Math.round(e1rm(100, 6)), 120);
  const max = bestE1rm(hist, "Agachamento livre", "2026-12-10");
  assert.equal(Math.round(max), 120);
  assert.equal(repsInReserve(100, 4, max), 2);
  assert.equal(repsInReserve(60, 8, max), 22);
  assert.equal(bestE1rm([], "Agachamento livre", "2026-12-10"), null);
});

test("easy sets count less in the fatigue map", () => {
  const hard = [...hist, { date: "2026-12-10", createdAt: "2026-12-10T08:00:00Z", exercises: [{ name: "Agachamento livre", log: Array(4).fill({ kg: 100, reps: 5 }) }] }];
  const easy = [...hist, { date: "2026-12-10", createdAt: "2026-12-10T08:00:00Z", exercises: [{ name: "Agachamento livre", log: Array(4).fill({ kg: 50, reps: 5 }) }] }];
  const t = new Date("2026-12-10T09:00:00Z");
  assert.ok(fatigueMap(hard, t).quads.pct > fatigueMap(easy, t).quads.pct * 2);
  assert.equal(setWeight(2), 1);
  assert.equal(setWeight(10), 0.25);
});
