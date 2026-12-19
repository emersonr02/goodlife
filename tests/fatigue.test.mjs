import { test } from "node:test";
import assert from "node:assert/strict";
import { fatigueMap, musclesOf } from "../src/lib/fatigue.js";

test("bench press loads chest first, then shoulders and triceps", () => {
  const m = musclesOf("Supino reto com barra");
  assert.equal(m.chest, 1);
  assert.ok(m.triceps > 0 && m.triceps < 1);
});

test("fatigue fades: full right after, gone after 72 h for big muscles", () => {
  const w = [{ date: "2026-12-10", createdAt: "2026-12-10T08:00:00Z", exercises: [{ name: "Agachamento livre", log: Array(8).fill({ kg: 80, reps: 8 }) }] }];
  assert.equal(fatigueMap(w, new Date("2026-12-10T08:00:00Z")).quads.pct, 100);
  const half = fatigueMap(w, new Date("2026-12-11T20:00:00Z")).quads.pct;
  assert.ok(half > 40 && half < 60);
  assert.equal(fatigueMap(w, new Date("2026-12-13T09:00:00Z")).quads.pct, 0);
});
