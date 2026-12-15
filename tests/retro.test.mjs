import test from "node:test";
import assert from "node:assert/strict";
import { yearRetro } from "../src/lib/retro.js";

test("a year in review counts only that year's records", () => {
  const data = {
    tx: [{ type: "in", date: "2025-03-01", amount: 1000, category: "Salário" }, { type: "out", date: "2025-03-05", amount: 200, category: "Casa" }, { type: "invest", date: "2025-03-06", amount: 100 }, { type: "out", date: "2026-01-02", amount: 50, category: "Lazer" }],
    workouts: [{ date: "2025-05-01", name: "Peito", durationMin: 60, exercises: [{ name: "Supino", kg: 60 }, { name: "Supino", kg: 65 }] }, { date: "2026-01-01", name: "Costas" }],
    weights: [{ date: "2025-01-10", kg: 90 }, { date: "2025-12-20", kg: 84 }],
    sleep: [{ date: "2025-02-01", hours: 8 }, { date: "2025-02-02", hours: 6 }],
    media: [{ status: "done", finishedAt: "2025-07-01", title: "Livro A", type: "livro", rating: 5 }],
    people: [{ name: "Mãe", gifts: [{ name: "Kindle", status: "given", occasion: "Natal 2025" }, { name: "Flores", status: "idea", occasion: "" }] }]
  };
  const r = yearRetro(data, 2025);
  assert.equal(r.money.in, 1000);
  assert.equal(r.money.saved, 100);
  assert.equal(r.money.left, 700);
  assert.equal(r.training.count, 1);
  assert.deepEqual(r.training.records[0], { name: "Supino", kg: 65 });
  assert.equal(r.body.change, -6);
  assert.equal(r.sleep.avg, 7);
  assert.equal(r.sleep.seven, 1);
  assert.equal(r.library.count, 1);
  assert.deepEqual(r.people.given, [{ person: "Mãe", gift: "Kindle" }]);
  assert.equal(yearRetro(data, 2020).empty, true);
});

import { playedBetween } from "../src/lib/games.js";
test("game time comes from the difference between Steam snapshots, plus LoL matches", () => {
  const list = [
    { kind: "steam", date: "2026-11-08", games: { 1: { name: "Elden Ring", forever: 600 } } },
    { kind: "steam", date: "2026-11-15", games: { 1: { name: "Elden Ring", forever: 780 }, 2: { name: "Hades", forever: 30 } } },
    { kind: "lol", date: "2026-11-12", minutes: 32, win: true },
    { kind: "lol", date: "2026-11-14", minutes: 28, win: false }
  ];
  const r = playedBetween(list, "2026-11-09", "2026-11-15");
  assert.deepEqual(r.map(g => [g.name, g.minutes]), [["Elden Ring", 180], ["League of Legends", 60], ["Hades", 30]]);
  assert.equal(r[1].wins, 1);
});
