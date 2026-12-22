import { test } from "node:test";
import assert from "node:assert/strict";
import { nextDue, completion } from "../src/lib/tasks.js";
import { dailyTargets, portion, fromOpenFoodFacts } from "../src/lib/nutrition.js";
import { suggestFor, parseTarget, nextPlanDay } from "../src/lib/training.js";
import { activePeriod, inBlock } from "../src/lib/routine.js";
import { budgetAmount, debtStatus, missingFixed } from "../src/lib/finance.js";

test("recurring tasks", () => {
  assert.equal(nextDue("2027-01-31", "monthly", "2027-01-31"), "2027-02-28");
  assert.equal(nextDue("2026-10-10", "monthly", "2027-01-05"), "2027-01-10");
  assert.equal(nextDue("2027-01-08", "weekdays", "2027-01-08"), "2027-01-11");
  assert.deepEqual(completion({ repeat: "none" }, "2027-01-05"), { done: true, doneAt: "2027-01-05" });
});

test("nutrition targets and portions", () => {
  const t = dailyTargets({ sex: "m", birthDate: "1995-03-15", heightCm: 180, activity: 1.35, deficit: 500, carbShare: 0.3, proteinPerKg: 2 }, 76, 300);
  assert.equal(t.burn - t.kcal, 500);
  assert.equal(t.protein, 152);
  assert.deepEqual(portion({ kcal: 165, protein: 31, carbs: 0, fat: 3.6 }, 200), { kcal: 330, protein: 62, carbs: 0, fat: 7.2 });
  const f = fromOpenFoodFacts({ code: "1", product_name: "Iogurte", nutriments: { "energy-kcal_100g": 97, proteins_100g: 9 } });
  assert.equal(f.per100.kcal, 97);
});

test("training progression", () => {
  assert.equal(parseTarget("até a falha"), null);
  const w = [{ date: "2027-01-01", planDay: 1, exercises: [{ name: "Supino", sets: 4, reps: 10, kg: 60 }] }];
  assert.equal(suggestFor(w, { name: "supino ", sets: 4, reps: "8–10" }).kg, 62.5);
  assert.equal(suggestFor(w, { name: "Supino", sets: 4, reps: "10–12" }).up, false);
  assert.equal(nextPlanDay([{}, {}, {}], w), 1);
});

test("routine periods", () => {
  const r = { periods: [{ id: "a", validUntil: "2027-02-28" }, { id: "b", validFrom: "2027-03-01" }] };
  assert.equal(activePeriod(r, "2027-02-28").id, "a");
  assert.equal(activePeriod(r, "2027-03-01").id, "b");
  assert.equal(inBlock({ start: "23:10", end: "06:30" }, "02:00"), true);
});

test("finance", () => {
  assert.equal(budgetAmount({ splitBy: 3, sharedTotal: 1050 }), 350);
  const cfg = { budget: [{ cat: "Carro", fixed: true }, { cat: "Lazer" }] };
  assert.equal(missingFixed(cfg, []).length, 1);
  assert.deepEqual(debtStatus({ id: "d", installments: 10, paidBefore: 3 }, [{ debtId: "d" }]), { paidCount: 4, total: 10, left: 6, done: false });
});

test("android reminders", async () => {
  const { buildNotifications } = await import("../src/native/notifications.js");
  const cfg = { budget: [{ cat: "Crédito", fixed: true, payDay: 10, amount: 90 }, { cat: "Lazer", amount: 60 }] };
  const now = new Date(2027, 0, 5, 12);
  const tasks = [{ title: "Dentista", due: "2027-01-08", done: false }, { title: "Velha", due: "2027-01-01", done: false }, { title: "Feita", due: "2027-01-09", done: true }];
  const list = buildNotifications(cfg, tasks, now);
  const ids = list.map(n => n.id);
  assert.ok(ids.includes(5101) && ids.includes(2) && ids.includes(3));
  assert.equal(list.filter(n => n.id >= 100 && n.id < 1000).length, 1);
  assert.equal(list.filter(n => n.id >= 1000 && n.id < 5000).length, 1);
  assert.equal(buildNotifications({ ...cfg, notifications: { expenses: false } }, [], now).some(n => n.id >= 5100 && n.id < 5200), false);
});

test("bedtime, weigh-in and workout reminders follow the routine", async () => {
  const { buildNotifications } = await import("../src/native/notifications.js");
  const { generateRoutine } = await import("../src/lib/routineGen.js");
  const routine = generateRoutine({ wake: "06:30", sleepHours: 7.5, work: { label: "Trabalho", start: "07:30", end: "16:00" }, commute: 20, gym: { when: "after", minutes: 60 } });
  const cfg = { gymDays: [1, 3, 5], workoutPlan: [{ name: "A", exercises: [] }] };
  const list = buildNotifications(cfg, [], new Date(2027, 0, 5, 12), routine);
  const byId = Object.fromEntries(list.map(n => [n.id, n]));
  assert.deepEqual(byId[6].schedule.on, { hour: 22, minute: 15 });
  assert.deepEqual(byId[7].schedule.on, { weekday: 2, hour: 6, minute: 40 });
  const gym = list.filter(n => n.id >= 6000 && n.id < 6100).map(n => n.schedule.at);
  assert.deepEqual(gym.map(x => x.getDay()), [3, 5, 1, 3, 5, 1]);
  assert.ok(gym.every(x => x.getHours() === 16 && x.getMinutes() === 0));
  assert.equal(buildNotifications({ ...cfg, notifications: { bedtime: false } }, [], new Date(2027, 0, 5, 12), routine).some(n => n.id === 6), false);
});

test("meal and spending reminders only when nothing is logged", async () => {
  const { buildNotifications, loggedOn } = await import("../src/native/notifications.js");
  const { todayKey } = await import("../src/lib/dates.js");
  const tk = todayKey();
  const now = new Date(); now.setHours(8, 0, 0, 0);
  const cfg = { notifications: { meals: true, expenses: true } };
  const data = { foodLog: [{ date: tk, meal: "lunch" }], tx: [], closures: [] };
  const ids = buildNotifications(cfg, [], now, null, [], [], [], day => loggedOn(data, day)).map(n => n.id);
  assert.ok(!ids.includes(5400) && ids.includes(5401), "lunch logged today: no lunch reminder today");
  assert.ok(ids.includes(5500), "dinner still missing");
  assert.ok(ids.includes(5100), "no spending logged");
});

test("the watch's night replaces the routine guess, not a typed one", async () => {
  const { healthWrites } = await import("../src/lib/healthSync.js");
  const night = { date: "2026-12-21", month: "2026-12", hours: 6.2, source: "health-connect" };
  assert.equal(healthWrites({ nights: [night], steps: [], weights: [] }, { sleep: [{ date: "2026-12-21", hours: 7.5, source: "rotina" }] }).length, 1);
  assert.equal(healthWrites({ nights: [night], steps: [], weights: [] }, { sleep: [{ date: "2026-12-21", hours: 7.5 }] }).length, 0);
});
