import { test } from "node:test";
import assert from "node:assert/strict";
import { trendWeight } from "../src/lib/weightTrend.js";

test("one high reading moves the trend a little", () => {
  const w = [];
  for (let i = 1; i <= 20; i++) w.push({ date: "2026-12-" + String(i).padStart(2, "0"), kg: 80 });
  w.push({ date: "2026-12-21", kg: 82 });
  const t = trendWeight(w, "2026-12-21");
  assert.equal(t.kg, 80.2);
  assert.equal(t.last, 82);
});

test("a steady loss is followed with some lag", () => {
  const w = [];
  for (let i = 0; i < 30; i++) w.push({ date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), kg: 90 - i * 0.1 });
  const t = trendWeight(w);
  assert.ok(t.kg > 87.1 && t.kg < 88.5, String(t.kg));
});

test("nothing before the day", () => assert.equal(trendWeight([{ date: "2026-12-10", kg: 80 }], "2026-12-01"), null));
