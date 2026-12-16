// Clears every money record to start again from zero: movements, debts, savings funds, money
// goals, other accounts and the money part of the settings. The wishlist stays.
import { DEFAULT_CONFIG } from "./backup.js";

export const MONEY_COLLECTIONS = ["transactions", "debts", "funds"];
export const MONEY_GOALS = ["save", "debt"];

/** The settings without the money answers (budget back to the empty default categories). */
export function moneyFreeConfig(config) {
  const c = { ...(config || {}) };
  for (const k of ["accounts", "otherAccounts", "subsIgnored", "autoSalary", "salaryDay", "payDays", "extraMonths", "moneyPlan", "lastSalary"]) delete c[k];
  c.monthlyIncome = 0;
  c.savingsTarget = 0;
  c.householdSplit = 1;
  c.budget = DEFAULT_CONFIG.budget.map(b => ({ ...b }));
  return c;
}

/** Paths to delete, read in full (not the windows the app keeps in memory). */
export async function moneyPaths(db) {
  const paths = [];
  for (const col of MONEY_COLLECTIONS) {
    const snap = await db.collection(col).get();
    snap.docs.forEach(doc => paths.push(col + "/" + doc.id));
  }
  const goals = await db.collection("goals").get();
  goals.docs.forEach(doc => { if (MONEY_GOALS.includes((doc.data() || {}).kind)) paths.push("goals/" + doc.id) });
  return paths;
}

export async function wipeMoney(db, config, onProgress) {
  const paths = await moneyPaths(db);
  let n = 0;
  for (const p of paths) {
    await db.doc(p).delete();
    n++;
    if (onProgress && n % 20 === 0) onProgress(n, paths.length);
  }
  await db.doc("config/main").set(moneyFreeConfig(config));
  return paths.length;
}
