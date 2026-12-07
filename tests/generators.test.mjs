import { test } from "node:test";
import assert from "node:assert/strict";
import { EXERCISES, EXERCISE_BY_ID, FULL_GYM, HOME_PRESETS, findExerciseByName } from "../src/catalog/exercises.js";
import { generateProgram, alternatives, adaptDay, splitOptions, defaultSplit, dayMinutes } from "../src/lib/program.js";
import { FOODS, searchLocalFoods, proteinOptions } from "../src/catalog/foods.js";
import { buildBudget, answersFromBudget, FINANCE_AREAS } from "../src/catalog/finance.js";
import { energyGap, healthyRange, suggestTarget, targetDate, bedtimeFor, deriveProfile, nutritionSummary } from "../src/lib/body.js";
import { generateRoutine } from "../src/lib/routineGen.js";
import { moneyPace, dailyRings, insights, stalledLifts } from "../src/lib/insights.js";

const toMin = hm => { const [h, m] = hm.split(":").map(Number); return h * 60 + m };
const fits = (id, equipment) => EXERCISE_BY_ID[id].needs.every(n => equipment.includes(n));

test("exercise catalogue is consistent", () => {
  const ids = new Set();
  for (const e of EXERCISES) {
    assert.ok(!ids.has(e.id), "duplicate id " + e.id);
    ids.add(e.id);
    assert.ok(e.slots.length > 0 && e.name.length > 2);
  }
  // His existing exercise names resolve, so the load history carries over.
  assert.equal(findExerciseByName("supino reto com barra ").id, "bench-bb");
});

test("program generator: every split gives the asked number of days", () => {
  for (let days = 2; days <= 6; days++) {
    for (const split of splitOptions(days)) {
      const p = generateProgram({ days, minutes: 60, goal: "muscle", level: "intermediate", split, equipment: FULL_GYM });
      assert.equal(p.days.length, days, split + " with " + days + " days");
      for (const d of p.days) assert.ok(d.exercises.length >= 3, d.name + " too short");
    }
  }
  assert.equal(generateProgram({ days: 5, level: "beginner", equipment: FULL_GYM }).days.length, 5);
  assert.equal(defaultSplit(5, "intermediate"), "ppl-ul");
});

test("program generator: respects equipment, limitations and time", () => {
  for (const preset of HOME_PRESETS) {
    const p = generateProgram({ days: 3, minutes: 45, goal: "fatloss", level: "beginner", equipment: preset.equipment });
    for (const d of p.days) {
      for (const e of d.exercises) assert.ok(fits(e.id, preset.equipment), e.name + " needs more than " + preset.id);
      assert.ok(d.minutes <= 45 || d.exercises.length === 3, d.name + " runs " + d.minutes + " min");
    }
  }
  const knees = generateProgram({ days: 4, minutes: 60, goal: "muscle", level: "intermediate", equipment: FULL_GYM, limitations: ["knee", "lowback"] });
  for (const d of knees.days) for (const e of d.exercises) {
    const avoid = EXERCISE_BY_ID[e.id].avoid;
    assert.ok(!avoid.includes("knee") && !avoid.includes("lowback"), e.name + " ignores a limitation");
  }
  assert.ok(knees.notes.length > 0);
});

test("program generator: swaps and training somewhere else", () => {
  const p = generateProgram({ days: 5, minutes: 75, goal: "muscle", level: "intermediate", split: "bodypart", equipment: FULL_GYM });
  const chest = p.days[0];
  assert.equal(chest.exercises[0].name, "Supino reto com barra");
  const alt = alternatives("bench-bb", { equipment: FULL_GYM });
  assert.ok(alt.length >= 2 && !alt.some(e => e.id === "bench-bb"));
  const home = ["dumbbells", "bands"];
  const adapted = adaptDay(chest, { equipment: home });
  assert.ok(adapted.exercises.length >= 3);
  for (const e of adapted.exercises) assert.ok(fits(e.id, home), e.name + " is not doable at home");
  assert.ok(adapted.exercises.some(e => e.adaptedFrom));
  assert.ok(dayMinutes(chest) > 20);
});

test("food catalogue: search and protein options", () => {
  assert.ok(FOODS.length > 100);
  assert.equal(new Set(FOODS.map(f => f.id)).size, FOODS.length);
  for (const f of FOODS) {
    const { kcal, protein, carbs, fat } = f.per100;
    // Energy from macros (plus alcohol at 7 kcal/g) should roughly match the label.
    const est = protein * 4 + carbs * 4 + fat * 9 + (f.alcohol || 0) * 7;
    assert.ok(Math.abs(est - kcal) <= Math.max(25, kcal * 0.2), f.name + ": " + kcal + " kcal vs " + Math.round(est));
  }
  assert.match(searchLocalFoods("frango")[0].name, /frango/i);
  assert.ok(searchLocalFoods("pao").some(f => /pão/i.test(f.name)), "search ignores accents");
  assert.deepEqual(searchLocalFoods("  "), []);
  const opts = proteinOptions(30);
  assert.ok(opts.length >= 3);
  for (const o of opts) {
    assert.ok(o.grams <= 300);
    assert.ok(Math.abs((o.food.per100.protein * o.grams) / 100 - 30) < 1.5);
  }
  assert.deepEqual(proteinOptions(3), []);
});

test("finance flow: budget lines, shared costs and debts", () => {
  const b = buildBudget({
    income: 1350,
    areas: {
      home: { splitBy: 3, items: { rent: 900, utilities: 150 } },
      transport: { items: { "car-loan": 170, "car-insurance": 40, fuel: 80 } },
      food: { items: { groceries: 200 } },
      subscriptions: { items: { spotify: 8.99 } }
    },
    debts: [
      { name: "Prestação do terreno", amount: 700, currency: "BRL", amountEur: 115, left: 57, paid: 3, payDay: 10 },
      { name: "Empréstimo", amount: 120, currency: "EUR", left: 10, paid: 3, payDay: 10 }
    ]
  });
  const rent = b.lines.find(l => l.splitBy === 3 && l.fixed);
  assert.ok(rent && rent.amount === 300 && rent.sharedTotal === 900);
  assert.equal(b.debts.length, 2);
  assert.equal(b.debts[0].installments, 60);
  assert.equal(b.lines.find(l => l.cat === "Prestação do terreno").amount, 115);
  assert.equal(Math.round((b.income - b.spend) * 100) / 100, b.free);
  assert.equal(b.emergencyTarget % 50, 0);
  assert.ok(b.suggestedSavings <= b.free && b.suggestedSavings >= 0);
  // Round trip from the old budget shape keeps the shared split.
  const back = answersFromBudget({ monthlyIncome: 1350, budget: [{ cat: "Casa", splitBy: 3, sharedTotal: 1050, amount: 350, fixed: true }] });
  assert.equal(back.areas.home.splitBy, 3);
  assert.ok(FINANCE_AREAS.filter(a => a.id !== "debts").every(a => a.items.length > 0));
});

test("body profile: targets, pace and bedtime", () => {
  assert.equal(energyGap("lose", "normal"), 550);
  assert.equal(energyGap("gain", "normal"), -300);
  assert.equal(energyGap("maintain"), 0);
  assert.deepEqual(healthyRange(178), { min: 58.5, max: 79 });
  const target = suggestTarget(76.5, 178, "lose");
  assert.ok(target < 76.5 && target >= 60);
  assert.equal(targetDate(76.5, 70.5, "lose", "normal", new Date(2027, 0, 1)).weeks, 12);
  assert.equal(bedtimeFor("06:30", 7.5), "22:45");
  assert.equal(bedtimeFor("00:30", 8), "16:15");
  const p = deriveProfile({ sex: "m", birthDate: "2003-05-10", heightCm: 178, activity: 1.35, goal: "lose", pace: "normal", dietStyle: "moderate" });
  assert.equal(p.proteinPerKg, 2);
  const s = nutritionSummary({ ...p, mealsPerDay: 4 }, 76.5);
  assert.equal(s.protein, 153);
  assert.equal(s.proteinPerMeal, 38);
});

test("routine generator: blocks are ordered and never overlap", () => {
  const r = generateRoutine({
    wake: "06:30", sleepHours: 7.5, weekendWake: "08:30",
    work: { label: "CEiiA", start: "07:30", end: "16:00", place: "o CEiiA" }, commute: 20,
    extra: { label: "Estágio", start: "16:00", end: "18:30", until: "2027-02-28" },
    evening: { label: "Tarefas do estágio", minutes: 120 },
    gym: { when: "after", minutes: 60 }, project: "impressão 3D"
  });
  assert.deepEqual(r.periods.map(p => p.id), ["with-extra", "after-extra"]);
  assert.equal(r.periods[1].validFrom, "2027-03-01");
  for (const period of r.periods) for (const [day, blocks] of Object.entries(period.blocks)) {
    let prev = -1;
    for (const b of blocks.slice(0, -1)) { // the last block is sleep and crosses midnight
      const s = toMin(b.start), e = toMin(b.end);
      assert.ok(s >= prev, period.id + "/" + day + ": " + b.label + " starts before the previous block ends");
      assert.ok(e > s, period.id + "/" + day + ": " + b.label + " is empty");
      prev = e;
    }
    assert.equal(blocks[blocks.length - 1].label, "Dormir");
  }
  const evening = r.periods[0].blocks.weekday.find(b => b.label.startsWith("Tarefas"));
  assert.ok(evening && toMin(evening.end) <= toMin("22:25"));
  assert.ok(!r.periods[1].blocks.weekday.some(b => b.kind === "intern"));
});

test("insights: money pace, rings and stalled lifts", () => {
  const config = { budget: [{ cat: "Alimentação", amount: 300 }, { cat: "Lazer", amount: 60 }, { cat: "Carro", amount: 170, fixed: true }], gymDays: [1, 2, 3, 4, 5] };
  const tx = [
    { type: "out", date: "2027-01-03", month: "2027-01", category: "Alimentação", amount: 150 },
    { type: "out", date: "2027-01-05", month: "2027-01", category: "Lazer", amount: 90 },
    { type: "out", date: "2027-01-10", month: "2027-01", category: "Alimentação", amount: 20 },
    { type: "out", date: "2027-01-02", month: "2027-01", category: "Carro", amount: 170 }
  ];
  const pace = moneyPace(config, tx, "2027-01-10");
  assert.equal(pace.varBudget, 360);
  assert.equal(pace.spent, 260);
  assert.equal(pace.spentToday, 20);
  assert.equal(Math.round(pace.dailyAllowance * 100) / 100, Math.round((120 / 22) * 100) / 100);
  const w = (date, kg, reps) => ({ date, exercises: [{ name: "Supino reto com barra", sets: 4, reps, kg }] });
  const workouts = [w("2026-12-28", 60, 8), w("2027-01-01", 60, 8), w("2027-01-05", 60, 8), w("2027-01-08", 60, 7)];
  assert.equal(stalledLifts(workouts, "2027-01-10").length, 1);
  assert.equal(stalledLifts([...workouts, w("2027-01-09", 62.5, 6)], "2027-01-10").length, 0);
  const data = { config, tx, workouts, weights: [{ date: "2027-01-09", kg: 76 }], sleep: [], foodLog: [] };
  const rings = dailyRings(data, "2027-01-10");
  assert.deepEqual(rings.map(r => r.id), ["train", "food", "money", "sleep"]);
  assert.ok(rings.every(r => r.value >= 0 && r.value <= 1));
  const list = insights(data, "2027-01-10");
  assert.ok(list.some(i => i.id === "pace-over"));
  assert.ok(list.some(i => i.id === "cat-Lazer"));
  assert.ok(list.some(i => i.id.startsWith("stall-")));
  for (let i = 1; i < list.length; i++) assert.ok(list[i - 1].prio >= list[i].prio);
});
