import test from "node:test";
import assert from "node:assert/strict";
import { fundStatus, fundPaid, whereToCut, netWorth } from "../src/lib/moneyPlan.js";

test("a yearly cost is split by the months left", () => {
  const st = fundStatus({ amount: 360, saved: 120, due: "2027-05-16" }, "2026-11-16");
  assert.equal(st.left, 240);
  assert.equal(st.months, 6);
  assert.equal(st.perMonth, 40);
  assert.deepEqual(fundPaid({ due: "2027-05-16", months: 12 }), { saved: 0, due: "2028-05-16" });
});

test("where to cut: a category that went up and small expenses that add up", () => {
  const tx = [];
  const add = (date, category, amount, note = "") => tx.push({ type: "out", date, category, amount, note });
  for (const m of ["07", "08", "09"]) add("2026-" + m + "-10", "Restaurantes", 60);
  add("2026-10-10", "Restaurantes", 150);
  for (let i = 1; i <= 8; i++) add("2026-10-" + String(i).padStart(2, "0"), "Lazer", 2.5, "cafe central");
  const r = whereToCut(tx, {}, "2026-11-16");
  assert.equal(r.rises[0].cat, "Restaurantes");
  assert.equal(r.rises[0].diff, 90);
  assert.equal(r.habits[0].count, 8);
  assert.equal(r.habits[0].total, 20);
});

test("net worth counts other accounts and what is left of debts", () => {
  const config = { accounts: { checking: { start: 1000, startDate: "2026-11-01" }, reserve: { start: 2000, startDate: "2026-11-01" } }, otherAccounts: [{ id: "a", name: "Cartão refeição", balance: 120 }] };
  const w = netWorth(config, [], [{ id: "d", amount: 50, installments: 10, paidBefore: 4 }], "2026-11-16");
  assert.equal(w.others, 120);
  assert.equal(w.owed, 300);
  assert.equal(w.total, w.checking + w.reserve + 120 - 300);
});
