import { test } from "node:test";
import assert from "node:assert/strict";
import { oddLoad, oddValue } from "../src/lib/sanity.js";

test("odd weight, food and expense ask before saving", () => {
  const st = { weights: [{ date: "2026-12-20", kg: 82 }], foodLog: [], tx: Array.from({ length: 6 }, (_, i) => ({ type: "out", category: "Café", amount: 1.2 + i * 0.1 })) };
  assert.ok(oddValue("weights", { date: "2026-12-21", kg: 92 }, st));
  assert.equal(oddValue("weights", { date: "2026-12-21", kg: 81.6 }, st), null);
  assert.ok(oddValue("foodLog", { name: "Arroz", kcal: 2600, grams: 2000 }, st));
  assert.ok(oddValue("transactions", { type: "out", category: "Café", amount: 140 }, st));
  assert.equal(oddValue("transactions", { type: "out", category: "Café", amount: 1.5 }, st), null);
});

test("same entry twice within minutes", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  const st = { foodLog: [{ date: "2026-12-21", meal: "lunch", name: "Frango", createdAt: "2026-12-21T11:55:00Z" }] };
  assert.ok(oddValue("foodLog", { date: "2026-12-21", meal: "lunch", name: "Frango", kcal: 200 }, st, now));
});

test("load far above usual", () => {
  assert.ok(oddLoad(800, 80, 100));
  assert.equal(oddLoad(85, 80, 100), null);
});
