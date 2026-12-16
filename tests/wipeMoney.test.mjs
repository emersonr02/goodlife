import { test } from "node:test";
import assert from "node:assert/strict";
import { moneyFreeConfig, wipeMoney } from "../src/lib/wipeMoney.js";

function fakeDb(docs) {
  const store = { ...docs };
  const snap = col => ({ docs: Object.keys(store).filter(k => k.startsWith(col + "/")).map(k => ({ id: k.split("/")[1], data: () => store[k] })) });
  return {
    store,
    collection: col => ({ get: async () => snap(col) }),
    doc: path => ({ delete: async () => { delete store[path] }, set: async v => { store[path] = v } })
  };
}

test("moneyFreeConfig clears the money answers and keeps the rest", () => {
  const c = moneyFreeConfig({ monthlyIncome: 1500, salaryDay: 25, accounts: { a: 1 }, budget: [{ cat: "X", amount: 9 }], profile: { name: "Alex" }, gymDays: [1] });
  assert.equal(c.monthlyIncome, 0);
  assert.equal(c.salaryDay, undefined);
  assert.equal(c.accounts, undefined);
  assert.ok(c.budget.every(b => b.amount === 0));
  assert.deepEqual(c.profile, { name: "Alex" });
  assert.deepEqual(c.gymDays, [1]);
});

test("wipeMoney deletes money records and money goals, keeps the wishlist and other goals", async () => {
  const db = fakeDb({
    "transactions/t1": { amount: 5 }, "transactions/t2": { amount: 6 }, "debts/d1": {}, "funds/f1": {},
    "goals/g1": { kind: "save" }, "goals/g2": { kind: "workouts" }, "wishlist/w1": { name: "Kindle" }, "config/main": { monthlyIncome: 10 }
  });
  const n = await wipeMoney(db, db.store["config/main"]);
  assert.equal(n, 5);
  assert.deepEqual(Object.keys(db.store).sort(), ["config/main", "goals/g2", "wishlist/w1"]);
  assert.equal(db.store["config/main"].monthlyIncome, 0);
});
