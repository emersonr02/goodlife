import { test } from "node:test";
import assert from "node:assert/strict";
import { duePayments, paymentTx, monthForecast, expectedIncome } from "../src/lib/forecast.js";
import { e1rm, defaultRest, startSession, completeSet, nextOpenSet, summarizeExercise, sessionToWorkout, newRecords, bestsFor } from "../src/lib/workoutSession.js";
import { suggestFor, volume } from "../src/lib/training.js";
import { parseQuick, guessArea, categoryForArea, rankCategories, commonAmounts } from "../src/lib/quickLog.js";
import { mealTemplates, lastMeal } from "../src/lib/meals.js";
import { weekSummary } from "../src/lib/weekReview.js";
import { todayActions, plannedSleep } from "../src/lib/today.js";
import { generateRoutine } from "../src/lib/routineGen.js";

const OLD_BUDGET = [
  { cat: "Prestação em reais", amount: 85, fixed: true, payDay: 10 },
  { cat: "Crédito pessoal", amount: 90, fixed: true, payDay: 10 },
  { cat: "Carro (prestação)", amount: 150, fixed: true },
  { cat: "Casa e contas", amount: 450, fixed: true, splitBy: 2, sharedTotal: 900 },
  { cat: "Alimentação", amount: 150 },
  { cat: "Combustível e transporte", amount: 100 },
  { cat: "Lazer (jogos, filmes, livros, saídas)", amount: 60 },
  { cat: "Netflix", amount: 12.99, fixed: true }
];
const CONFIG = {
  monthlyIncome: 1500, savingsTarget: 150, salaryDay: 25,
  extraIncome: [{ month: 8, label: "Subsídio de férias", amount: 1500 }, { month: 12, label: "Subsídio de Natal", amount: 1500 }],
  incomeCategories: ["Salário", "Outro"], budget: OLD_BUDGET, gymDays: [1, 2, 3, 4, 5]
};
const out = (date, category, amount, extra = {}) => ({ type: "out", date, month: date.slice(0, 7), category, amount, ...extra });

test("payments due and the 'Paguei' transaction", () => {
  const debts = [{ id: "t", category: "Prestação em reais", installments: 60, paidBefore: 3 }];
  assert.equal(duePayments(CONFIG, [], debts, "2026-12-06").length, 0);
  const due = duePayments(CONFIG, [], debts, "2026-12-07");
  assert.deepEqual(due.map(p => p.cat), ["Prestação em reais", "Crédito pessoal"]);
  assert.equal(due[0].inDays, 3);
  assert.equal(due[0].debtId, "t");
  const tx = paymentTx(due[0], "2026-12-07");
  assert.deepEqual(tx, { type: "out", date: "2026-12-07", month: "2026-12", category: "Prestação em reais", amount: 85, note: "", debtId: "t" });
  assert.deepEqual(duePayments(CONFIG, [tx], debts, "2026-12-08").map(p => p.cat), ["Crédito pessoal"]);
  assert.equal(duePayments(CONFIG, [tx], debts, "2026-12-12")[0].overdue, true);
  // A debt that is paid off stops asking.
  const done = [{ id: "t", category: "Prestação em reais", installments: 4, paidBefore: 3 }];
  assert.deepEqual(duePayments(CONFIG, [out("2026-11-10", "Prestação em reais", 85, { debtId: "t" })], done, "2026-12-10").map(p => p.cat), ["Crédito pessoal"]);
});

test("month forecast with the extra payments of December", () => {
  assert.equal(expectedIncome(CONFIG, "2026-12").total, 3000);
  assert.equal(expectedIncome(CONFIG, "2027-01").total, 1500);
  const tx = [out("2026-12-02", "Alimentação", 60), out("2026-12-09", "Lazer (jogos, filmes, livros, saídas)", 40), out("2026-12-10", "Prestação em reais", 85)];
  const CAL = { ...CONFIG, cycleStart: "month" };
  const f = monthForecast(CAL, tx, "2026-12-15");
  assert.equal(f.income, 3000);
  assert.equal(f.varSpent, 100);
  // 100 € in 15 days on a 310 € budget: the blend of real and budgeted pace lands near 234 €.
  assert.ok(f.varProjected > 225 && f.varProjected < 240, "projected " + f.varProjected);
  assert.equal(f.fixedPaid, 85);
  assert.equal(f.fixedLeft, 90 + 150 + 450 + 12.99);
  assert.equal(f.status, "ok");
  const tight = monthForecast({ ...CAL, extraIncome: [], monthlyIncome: 900 }, tx, "2027-01-15");
  assert.equal(tight.status, "tight");
});

test("money cycle from salary to salary", async () => {
  const { moneyCycle } = await import("../src/lib/dates.js");
  assert.deepEqual(moneyCycle({ salaryDay: 25 }, "2026-12-08"), { start: "2026-11-25", end: "2026-12-24", day: 14, days: 30, startMonth: "2026-11", salary: true });
  assert.equal(moneyCycle({ salaryDay: 25 }, "2026-12-25").end, "2027-01-24");
  assert.equal(moneyCycle({ salaryDay: 31 }, "2027-02-28").start, "2027-02-28");
  assert.equal(moneyCycle({ salaryDay: 25, cycleStart: "month" }, "2026-12-08").start, "2026-12-01");
  // Before the salary day, the November salary is already counted and spending since the 25th too.
  const tx = [{ type: "in", date: "2026-11-25", month: "2026-11", category: "Salário", amount: 1500 }, out("2026-11-28", "Alimentação", 50)];
  const f = monthForecast(CONFIG, tx, "2026-12-08");
  assert.equal(f.incomeReceived, 1500);
  assert.equal(f.varSpent, 50);
  assert.equal(f.cycle.end, "2026-12-24");
});

test("workout mode: session, sets, summary and records", () => {
  assert.equal(e1rm(100, 5), 116.7);
  assert.equal(e1rm(100, 1), 100);
  assert.equal(defaultRest({ name: "Supino reto com barra", reps: "8–10" }), 120);
  assert.equal(defaultRest({ name: "Elevação lateral", reps: "12–15" }), 75);
  assert.equal(defaultRest({ name: "x", reps: "3–5" }), 180);
  const day = { name: "Peito", exercises: [{ name: "Supino reto com barra", sets: 4, reps: "8–10" }, { name: "Elevação lateral", sets: 3, reps: "12–15" }] };
  const hist = [{ date: "2027-01-04", planDay: 1, exercises: [{ name: "Supino reto com barra", sets: 4, reps: 10, kg: 60 }, { name: "Elevação lateral", sets: 3, reps: 12, kg: 8 }] }];
  let s = startSession(day, 0, hist, new Date(2027, 0, 11, 18, 0));
  assert.equal(s.exercises[0].sets[0].kg, 62.5);
  assert.equal(s.exercises[0].sets[0].reps, 8);
  assert.equal(s.exercises[1].sets[0].reps, 13);
  s = completeSet(s, 0, 0, { kg: 62.5, reps: 9 });
  s = completeSet(s, 0, 1, { kg: 60, reps: 10 });
  assert.equal(s.exercises[0].sets[2].kg, 60, "the load carries forward to open sets");
  s = completeSet(s, 0, 2, { reps: 9 });
  s = completeSet(s, 0, 3, { reps: 8 });
  assert.deepEqual(nextOpenSet(s), { exIndex: 1, setIndex: 0 });
  const sum = summarizeExercise(s.exercises[0]);
  assert.deepEqual({ sets: sum.sets, reps: sum.reps, kg: sum.kg }, { sets: 1, reps: 9, kg: 62.5 });
  assert.equal(sum.log.length, 4);
  const w = sessionToWorkout(s, new Date(2027, 0, 11, 19, 5));
  assert.equal(w.durationMin, 65);
  assert.equal(w.exercises.length, 1, "exercises with no sets done are left out");
  assert.equal(w.volume, Math.round(62.5 * 9 + 60 * 10 + 60 * 9 + 60 * 8));
  assert.equal(Math.round(volume(w)), w.volume);
  const rec = newRecords(w, [...hist, w]);
  assert.deepEqual(rec.records.map(r => [r.name, r.kind, r.value]), [["Supino reto com barra", "kg", 62.5]]);
  assert.equal(bestsFor([w], "supino reto com barra").kg, 62.5);
  // Only one set at the new load: progression does not jump again next time.
  assert.equal(suggestFor([...hist, w], day.exercises[0]).up, false);
  const first = newRecords({ date: "2027-01-12", exercises: [{ name: "Remo", sets: 3, reps: 10, kg: 50 }] }, hist);
  assert.deepEqual(first.firsts, ["Remo"]);
});

test("two-tap expenses: parsing and category guesses", () => {
  assert.deepEqual(parseQuick("2,30 café"), { amount: 2.3, note: "café" });
  assert.deepEqual(parseQuick("café 2.30"), { amount: 2.3, note: "café" });
  assert.deepEqual(parseQuick("12€ gasóleo"), { amount: 12, note: "gasóleo" });
  assert.deepEqual(parseQuick("almoço"), { amount: null, note: "almoço" });
  assert.equal(guessArea("Gasóleo Galp"), "transport");
  assert.equal(guessArea("Continente"), "food");
  assert.equal(guessArea("netflix"), "subscriptions");
  assert.equal(guessArea("coisa qualquer"), null);
  const cfg = { budget: OLD_BUDGET };
  assert.equal(categoryForArea(cfg, "transport"), "Combustível e transporte");
  assert.equal(categoryForArea(cfg, "leisure"), "Lazer (jogos, filmes, livros, saídas)");
  assert.equal(categoryForArea(cfg, "subscriptions", "netflix"), "Netflix");
  const tx = [
    out("2027-01-02", "Lazer (jogos, filmes, livros, saídas)", 2.3, { note: "café" }),
    out("2027-01-05", "Lazer (jogos, filmes, livros, saídas)", 2.3, { note: "café" }),
    out("2027-01-06", "Alimentação", 45)
  ];
  // His own habit beats the keyword: he files coffee under leisure.
  assert.equal(rankCategories(tx, cfg, { note: "café", amount: 2.3, date: "2027-01-08" })[0], "Lazer (jogos, filmes, livros, saídas)");
  assert.equal(rankCategories(tx, cfg, { note: "lidl", amount: 30, date: "2027-01-08" })[0], "Alimentação");
  const ranked = rankCategories([], cfg, { date: "2027-01-08" });
  assert.ok(ranked.indexOf("Alimentação") < ranked.indexOf("Netflix"), "fixed lines go last");
  assert.deepEqual(commonAmounts(tx, "Lazer (jogos, filmes, livros, saídas)", { today: "2027-01-08" }), [2.3]);
});

test("meal templates and repeating a meal", () => {
  const e = (date, meal, name, grams, protein) => ({ id: date + meal + name, date, meal, name, grams, kcal: grams, protein, carbs: 0, fat: 0, foodId: "n" + name });
  const log = [
    e("2027-01-04", "breakfast", "Aveia", 50, 6), e("2027-01-04", "breakfast", "Whey", 30, 24),
    e("2027-01-05", "breakfast", "Aveia", 60, 7), e("2027-01-05", "breakfast", "Whey", 30, 24),
    e("2027-01-06", "breakfast", "Whey", 30, 24), e("2027-01-06", "breakfast", "Aveia", 40, 5),
    e("2027-01-06", "lunch", "Frango", 200, 62), e("2027-01-07", "lunch", "Pescada", 200, 36)
  ];
  const t = mealTemplates(log, { today: "2027-01-08" });
  assert.equal(t.length, 1);
  assert.equal(t[0].count, 3);
  assert.equal(t[0].lastDate, "2027-01-06");
  assert.equal(t[0].items.find(i => i.name === "Aveia").grams, 40);
  assert.ok(!("id" in t[0].items[0]) && !("date" in t[0].items[0]));
  const lm = lastMeal(log, "lunch", "2027-01-08");
  assert.equal(lm.date, "2027-01-07");
  assert.equal(lm.protein, 36);
  assert.equal(lastMeal(log, "dinner", "2027-01-08"), null);
});

test("weekly review comes pre-filled", () => {
  const d = {
    config: { ...CONFIG, profile: { sex: "m", birthDate: "1995-03-15", heightCm: 180, activity: 1.35, deficit: 550, proteinPerKg: 2, carbShare: 0.3, goal: "lose" } },
    workouts: ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-08"].map(date => ({ date, exercises: [] })),
    sleep: [["2027-01-04", 6.5], ["2027-01-05", 6.5], ["2027-01-06", 7], ["2027-01-07", 6.5], ["2027-01-08", 7.5]].map(([date, hours]) => ({ date, hours })),
    tx: [out("2027-01-05", "Alimentação", 40), out("2027-01-09", "Lazer (jogos, filmes, livros, saídas)", 30)],
    weights: [{ date: "2027-01-03", kg: 77 }, { date: "2027-01-10", kg: 76.4 }],
    foodLog: [], tasks: [{ title: "a", done: true, doneAt: "2027-01-06" }, { title: "b", done: false, due: "2027-01-07" }]
  };
  const r = weekSummary(d, "2027-01-04", "2027-01-11");
  assert.equal(r.weekEnd, "2027-01-10");
  assert.deepEqual(r.train, { done: 4, planned: 5 });
  assert.equal(r.sleep.short, 3);
  assert.equal(r.weight.change, -0.6);
  assert.equal(r.money.spent, 70);
  assert.ok(r.good.some(s => s.startsWith("Perdeste 0,6 kg")));
  assert.ok(r.fix.some(s => s.startsWith("Dormiste")));
  assert.match(r.focus, /sono/);
  // Mid-week only the days so far count.
  const mid = weekSummary(d, "2027-01-04", "2027-01-06");
  assert.deepEqual(mid.train, { done: 3, planned: 3 });
  assert.equal(mid.daysCounted, 3);
});

test("today's action stack", () => {
  const routine = generateRoutine({ wake: "06:30", sleepHours: 7.5, work: { label: "Trabalho", start: "07:30", end: "16:00" }, commute: 20, gym: { when: "after", minutes: 60 } });
  const plan = [{ name: "Peito", exercises: [{}, {}, {}] }, { name: "Costas", exercises: [{}, {}] }];
  const d = {
    config: { ...CONFIG, workoutPlan: plan, profile: { sex: "m", birthDate: "1995-03-15", heightCm: 180, activity: 1.35, deficit: 550, proteinPerKg: 2 } },
    routine, tx: [], debts: [], weights: [{ date: "2027-01-10", kg: 76.4 }],
    sleep: [], workouts: [{ date: "2027-01-08", planDay: 1, exercises: [] }], foodLog: [], reviews: [],
    tasks: [{ id: "x", title: "Ligar ao banco", due: "2027-01-11", done: false }]
  };
  // 7,5 h asked for: the 15 minutes to fall asleep are in the "Dormir" block but are not sleep.
  assert.equal(plannedSleep(routine, new Date(2027, 0, 11, 8)), 7.5);
  const morning = todayActions(d, new Date(2027, 0, 11, 8, 0));
  assert.deepEqual(morning.map(a => a.id), ["pay-Prestação em reais", "pay-Crédito pessoal", "sleep", "workout", "tasks"]);
  assert.equal(morning[0].prio, 96);
  assert.equal(morning.find(a => a.id === "workout").title, "Treino de hoje: Costas");
  assert.equal(morning.find(a => a.id === "sleep").do.hours, 7.5);
  assert.equal(morning.find(a => a.id === "tasks").do.type, "task-done");
  // Near gym time the workout climbs above the rest of the day.
  const paid = [out("2027-01-10", "Prestação em reais", 85), out("2027-01-10", "Crédito pessoal", 90)];
  const yesterday = [{ date: "2027-01-10", meal: "lunch", name: "Frango", kcal: 300, protein: 60 }];
  const afternoon = todayActions({ ...d, tx: paid, foodLog: yesterday }, new Date(2027, 0, 11, 16, 0));
  assert.equal(afternoon[0].id, "workout");
  assert.ok(afternoon.some(a => a.id === "food-log"));
  assert.ok(!todayActions({ ...d, tx: paid }, new Date(2027, 0, 11, 16, 0)).some(a => a.id === "food-log"), "no food nudge without the habit");
  assert.equal(todayActions(d, new Date(2027, 0, 11, 8, 0), { dismissed: ["sleep"] }).some(a => a.id === "sleep"), false);
  const sunday = todayActions({ ...d, tx: paid, tasks: [] }, new Date(2027, 0, 17, 19, 0));
  assert.deepEqual(sunday.map(a => a.id), ["review"]);
});

test("contas do mês: states, direct debit once, tasks that repeat a bill", async () => {
  const { billsOf, dueDirectDebits, billForTask } = await import("../src/lib/bills.js");
  const config = { salaryDay: 25, budget: [
    { cat: "Renda", amount: 500, fixed: true, payDay: 1, auto: true },
    { cat: "Prestação do terreno (R$ 700)", amount: 115, fixed: true, payDay: 10 },
    { cat: "Ginásio", amount: 30, fixed: true },
    { cat: "Alimentação", amount: 200 }
  ] };
  const tx = [{ type: "out", date: "2026-11-30", month: "2026-11", category: "Ginásio", amount: 30 }];
  const bills = billsOf(config, tx, [], "2026-12-08");
  const by = Object.fromEntries(bills.map(b => [b.cat, b]));
  assert.equal(by["Renda"].due, "2026-12-01");
  assert.equal(by["Renda"].state, "late"); // direct debit day passed, no movement yet
  assert.equal(by["Prestação do terreno (R$ 700)"].state, "soon");
  assert.equal(by["Ginásio"].state, "paid");
  const auto = dueDirectDebits(config, tx, [], "2026-12-08");
  assert.deepEqual(auto.map(a => a[0]), ["auto-renda-2026-12-01"]);
  assert.equal(auto[0][1].source, "assumido");
  const after = [...tx, { id: auto[0][0], ...auto[0][1] }];
  assert.equal(dueDirectDebits(config, after, [], "2026-12-09").length, 0);
  assert.equal(billForTask({ title: "Pagar a prestação do terreno" }, config).cat, "Prestação do terreno (R$ 700)");
  assert.equal(billForTask({ title: "Ligar ao banco" }, config), null);
});

test("progression: steps by exercise, deload after a stall, light day, assumed workouts ignored", async () => {
  const { suggestFor, loadStep, readiness } = await import("../src/lib/training.js");
  const wo = (date, name, kg, reps, sets = 3, source) => ({ date, source, exercises: [{ name, kg, reps, sets }] });
  assert.equal(loadStep("Agachamento livre", 80), 5);
  assert.equal(loadStep("Elevação lateral com halteres", 10), 2);
  assert.equal(loadStep("Supino reto", 60), 2.5);
  assert.equal(loadStep("Rosca direta", 8), 1);
  const up = suggestFor([wo("2027-01-10", "Agachamento livre", 80, 10)], { name: "Agachamento livre", sets: 3, reps: "8-10" });
  assert.equal(up.kg, 85);
  const stall = [wo("2027-01-10", "Supino reto", 60, 6), wo("2027-01-07", "Supino reto", 60, 7)];
  const down = suggestFor(stall, { name: "Supino reto", sets: 3, reps: "8-10" });
  assert.equal(down.down, true);
  assert.equal(down.kg, 55);
  const assumed = [wo("2027-01-11", "Supino reto", 62.5, 10, 3, "fechar-o-dia"), wo("2027-01-10", "Supino reto", 60, 9)];
  assert.equal(suggestFor(assumed, { name: "Supino reto", sets: 3, reps: "8-10" }).kg, 60);
  assert.equal(suggestFor([wo("2027-01-10", "Supino reto", 60, 10)], { name: "Supino reto", sets: 3, reps: "8-10" }, { light: true }).kg, 60);
  assert.equal(readiness([{ date: "2027-01-12", hours: 5.5 }], "2027-01-12").light, true);
  assert.equal(readiness([{ date: "2027-01-12", hours: 7.5 }], "2027-01-12").light, false);
  assert.equal(readiness([], "2027-01-12"), null);
});

test("notification buttons: Paguei, Não gastei nada, Gastei…, peso, tarefa feita", async () => {
  const { handleNotificationAction } = await import("../src/native/notifActions.js");
  const { todayKey } = await import("../src/lib/dates.js");
  const tk = todayKey();
  const writes = [];
  const d = {
    config: { budget: [{ cat: "Renda", amount: 500, fixed: true, payDay: Number(tk.slice(8)) }, { cat: "Alimentação", amount: 200 }] },
    tx: [{ type: "out", date: "2026-01-02", category: "Alimentação", amount: 10, note: "almoço" }], debts: [], closures: [],
    tasks: [{ id: "t1", title: "Ligar ao banco", due: tk, repeat: "none", done: false }],
    add: async (c, x) => { writes.push([c, x]); return "id" }, save: async (p, x) => { writes.push([p, x]); return true }, patch: async (p, x) => { writes.push([p, x]); return true }
  };
  assert.match(await handleNotificationAction(d, { actionId: "paid", extra: { bill: "Renda" } }), /Renda: 500,00/);
  assert.match(await handleNotificationAction(d, { actionId: "nospend", extra: {} }), /sem gastos/);
  assert.match(await handleNotificationAction(d, { actionId: "spend", input: "12,5 almoço", extra: {} }), /Alimentação/);
  assert.match(await handleNotificationAction(d, { actionId: "weigh", input: "78,4", extra: {} }), /78,4 kg/);
  assert.match(await handleNotificationAction(d, { actionId: "taskdone", extra: { task: "t1" } }), /Ligar ao banco/);
  assert.deepEqual(writes.map(w => w[0].split("/")[0]), ["transactions", "closures", "transactions", "weights", "tasks"]);
  assert.equal(writes[2][1].amount, 12.5);
});

test("bank statements: Portuguese CSV with metadata, debit/credit columns, Revolut, duplicates", async () => {
  const { parseStatement, parseAmount, planImport, cleanDesc } = await import("../src/lib/bankCsv.js");
  assert.equal(parseAmount("1.234,56"), 1234.56);
  assert.equal(parseAmount("-12,50 €"), -12.5);
  assert.equal(parseAmount("1,234.56"), 1234.56);
  assert.equal(parseAmount("12.50-"), -12.5);
  const pt = ["Consultar saldos e movimentos", "Conta;0000000000", "", "Data mov.;Data valor;Descrição;Débito;Crédito;Saldo contabilístico",
    "05-12-2026;05-12-2026;COMPRA 4567 CONTINENTE PORTO;23,40;;1.000,00", "04-12-2026;04-12-2026;TRF SALARIO EMPRESA;;1.500,00;1.023,40"].join("\r\n");
  const a = parseStatement(pt);
  assert.deepEqual(a.rows.map(r => [r.date, r.amount]), [["2026-12-05", -23.4], ["2026-12-04", 1500]]);
  assert.equal(cleanDesc(a.rows[0].desc), "Continente Porto");
  const rev = ["Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance",
    "CARD_PAYMENT,Current,2026-12-03 12:01:00,2026-12-03 15:00:00,Lidl,-8.75,0.00,EUR,COMPLETED,90.00",
    "CARD_PAYMENT,Current,2026-12-03 13:00:00,,Bolt,-5.00,0.00,EUR,REVERTED,90.00"].join("\n");
  const b = parseStatement(rev);
  assert.deepEqual(b.rows.map(r => [r.date, r.amount, r.desc]), [["2026-12-03", -8.75, "Lidl"]]);
  const plan = planImport(a.rows, [{ type: "out", date: "2026-12-06", amount: 23.4, category: "Alimentação", note: "continente" }], { budget: [{ cat: "Alimentação", amount: 200 }] });
  assert.equal(plan[0].duplicate, true);
  assert.equal(plan[0].include, false);
  assert.equal(plan[1].type, "in");
  assert.equal(plan[1].include, true);
});

test("statement categories from merchant names", async () => {
  const { guessCategory } = await import("../src/lib/bankCsv.js");
  const cats = ["Prestação do terreno", "Casa e contas", "Alimentação", "Combustível e transporte", "Subscrições"];
  assert.equal(guessCategory("Continente Porto", cats), "Alimentação");
  assert.equal(guessCategory("Serv Galp", cats), "Combustível e transporte");
  assert.equal(guessCategory("Galp Energia", cats), "Casa e contas");
  assert.equal(guessCategory("Netflix.com", cats), "Subscrições");
  assert.equal(guessCategory("Loja X", cats), "");
});

test("wishlist with a date: weekly and monthly amounts, on track or not", async () => {
  const { wishPlan } = await import("../src/lib/finance.js");
  const w = { price: 600, monthly: 50, by: "2027-06", deposits: [{ amount: 100 }] };
  const p = wishPlan(w, "2027-01-01");
  assert.equal(p.remain, 500);
  assert.equal(p.weeks, 26);
  assert.equal(p.perWeek, 19.23);
  assert.equal(p.onTrack, false);
  assert.equal(wishPlan({ ...w, monthly: 110 }, "2027-01-01").onTrack, true);
  assert.equal(wishPlan({ price: 10 }, "2027-01-01"), null);
});

test("shopping list from foods eaten on two or more days", async () => {
  const { shoppingList } = await import("../src/lib/meals.js");
  const log = [];
  for (let k = 1; k <= 7; k++) { const dt = "2027-01-0" + k; log.push({ date: dt, name: "Ovos", grams: 120, count: 2 }); if (k % 2) log.push({ date: dt, name: "Frango", grams: 200 }) }
  log.push({ date: "2027-01-03", name: "Bolo", grams: 80 });
  const l = shoppingList(log, "2027-01-08");
  assert.deepEqual(l.map(x => x.name), ["Ovos", "Frango"]);
  assert.equal(l[0].count, 14);
  assert.equal(l[1].grams, 800);
});

test("widget texts: today's allowance and the next thing", async () => {
  const { widgetTexts } = await import("../src/native/widget.js");
  const now = new Date();
  const t = widgetTexts({ config: { budget: [{ cat: "Alimentação", amount: 300 }] }, tx: [], routine: null, events: [], tasks: [], workouts: [] }, now);
  assert.equal(t.title, "Podes gastar hoje");
  assert.match(t.value, /€/);
  assert.equal(widgetTexts({ config: {}, tx: [] }, now).value, "Abre para configurar");
});

test("payment notifications become proposed movements", async () => {
  const { parseBankNotification, freshProposals } = await import("../src/lib/bankNotif.js");
  const t = new Date(2027, 0, 12, 13, 5).getTime();
  const a = parseBankNotification({ pkg: "com.revolut.revolut", title: "Lidl", text: "Paid €8.75 at Lidl", time: t });
  assert.deepEqual([a.type, a.amount, a.merchant, a.app, a.date], ["out", 8.75, "Lidl", "Revolut", "2027-01-12"]);
  const b = parseBankNotification({ pkg: "pt.cgd.caixadirecta", title: "Caixadirecta", text: "Compra de 23,40 EUR em CONTINENTE PORTO com o cartão ****1234.", time: t });
  assert.deepEqual([b.type, b.amount, b.merchant], ["out", 23.4, "Continente Porto"]);
  const c = parseBankNotification({ pkg: "pt.sibs.android.mbway", title: "MB WAY", text: "Recebeu 15,00 € de João Silva", time: t });
  assert.equal(c.type, "in");
  assert.equal(parseBankNotification({ pkg: "x", title: "Banco", text: "O seu saldo disponível é 1.234,56 €", time: t }), null);
  const fresh = freshProposals([a, b, a], [{ type: "out", date: "2027-01-12", amount: 23.4 }]);
  assert.deepEqual(fresh.map(x => x.amount), [8.75]);
});

test("weight forecast: pace, date for the target, stall", async () => {
  const { weightForecast } = await import("../src/lib/body.js");
  const add = (s, k) => { const d = new Date("2027-03-01T12:00"); d.setDate(d.getDate() + k); return d.toISOString().slice(0, 10) };
  const losing = [0, 7, 14, 21, 28, 35].map((k, i) => ({ date: add("", k - 35), kg: 85 - i * 0.5 }));
  const f = weightForecast(losing, 80, "2027-03-01");
  assert.equal(f.perWeek, -0.5);
  assert.equal(f.current, 82.5);
  assert.equal(f.eta, "2027-04-05");
  assert.equal(f.stalled, false);
  const flat = [0, 5, 10, 15, 20].map(k => ({ date: add("", k - 20), kg: 82 + (k % 2 ? 0.1 : 0) }));
  assert.equal(weightForecast(flat, 78, "2027-03-01").stalled, true);
  assert.equal(weightForecast(losing.slice(0, 2), 80, "2027-03-01"), null);
});

test("training cycles: week of the cycle, strength and deload adjustments, history kept clean", async () => {
  const { cycleWeek, adjustForWeek, suggestFor, needsDeload } = await import("../src/lib/training.js");
  const { startSession, sessionToWorkout } = await import("../src/lib/workoutSession.js");
  const cfg = { cycle: { on: true, preset: "2+1+1", start: "2027-01-04" } };
  assert.deepEqual(["2027-01-04", "2027-01-12", "2027-01-20", "2027-01-27", "2027-02-01"].map(d => cycleWeek(cfg, d).type), ["volume", "volume", "forca", "deload", "volume"]);
  assert.equal(cycleWeek({}, "2027-01-20").type, "volume");
  const pe = { name: "Supino reto", sets: 4, reps: "8-12" };
  const f = adjustForWeek("forca", pe, { kg: 60 });
  assert.deepEqual([f.target, f.kg, f.restPlus], ["4-8", 65, 60]);
  const dl = adjustForWeek("deload", pe, { kg: 60 });
  assert.deepEqual([dl.sets, dl.kg], [2, 35]);
  const hist = [{ date: "2027-01-10", exercises: [{ name: "Supino reto", kg: 60, reps: 9, sets: 4 }] }];
  const s = startSession({ name: "Peito", exercises: [pe] }, 0, hist, new Date("2027-01-27T18:00"), { week: "deload" });
  assert.equal(s.exercises[0].sets.length, 2);
  assert.equal(s.exercises[0].sets[0].kg, 35);
  s.exercises[0].sets = s.exercises[0].sets.map(x => ({ ...x, reps: 10, done: true, at: "2027-01-27T18:10:00.000Z" }));
  const w = sessionToWorkout(s, new Date("2027-01-27T18:40:00Z"));
  assert.equal(w.weekType, "deload");
  // the deload workout does not become the base for the next normal week
  assert.equal(suggestFor([{ ...w, id: "x" }, ...hist], pe).kg, 60);
  assert.equal(needsDeload([{ exercises: [pe] }], hist), false);
});

test("subscriptions: monthly, yearly, known names, price changes, stopped ones, fixed bills left out", async () => {
  const { detectSubscriptions, renewingSoon } = await import("../src/lib/subscriptions.js");
  const o = (date, note, amount, category = "Lazer") => ({ type: "out", date, note, amount, category });
  const tx = [
    o("2026-09-05", "Netflix.com", 13.99), o("2026-10-05", "Netflix.com", 13.99), o("2026-11-05", "Netflix.com", 15.99),
    o("2026-10-20", "Spotify P0A1", 10.99), o("2026-11-20", "Spotify P0B2", 10.99),
    o("2025-12-15", "Amazon Prime", 49.9), o("2026-12-14", "Amazon Prime", 49.9),
    o("2026-09-01", "Continente Porto", 54.2, "Alimentação"), o("2026-10-03", "Continente Porto", 12.3, "Alimentação"), o("2026-11-02", "Continente Porto", 88, "Alimentação"),
    o("2026-01-10", "Revista X", 4.99), o("2026-02-10", "Revista X", 4.99), o("2026-03-10", "Revista X", 4.99),
    o("2026-10-01", "Renda casa", 500, "Renda"), o("2026-11-01", "Renda casa", 500, "Renda"), o("2026-12-01", "Renda casa", 500, "Renda")
  ];
  const subs = detectSubscriptions(tx, { budget: [{ cat: "Renda", fixed: true }] }, "2026-12-09");
  const by = Object.fromEntries(subs.map(s => [s.key, s]));
  assert.ok(by["netflix com"] && by["netflix com"].period === "mensal");
  assert.equal(by["netflix com"].amount, 15.99);
  assert.equal(by["netflix com"].next, "2026-12-05");
  assert.ok(by["spotify p0a1"] || by["spotify"] || subs.some(s => /spotify/i.test(s.name)));
  assert.equal(by["amazon prime"].period, "anual");
  assert.ok(!subs.some(s => /continente/i.test(s.name)), "groceries vary too much");
  assert.ok(!subs.some(s => /revista/i.test(s.name)), "stopped in March");
  assert.ok(!subs.some(s => /renda/i.test(s.name)), "fixed bills stay in Contas do mês");
  assert.deepEqual(renewingSoon(subs, "2027-12-13").map(s => s.key), ["amazon prime"]);
  assert.ok(!detectSubscriptions(tx, { subsIgnored: ["netflix com"] }, "2026-12-09").some(s => s.key === "netflix com"));
});

test("bills in reais: parsed from the name, converted at the day's rate, estimates refreshed", async () => {
  const { foreignOf, toEuros, billAtRate, refreshEstimates } = await import("../src/lib/fx.js");
  const line = { cat: "Prestação do terreno (R$ 700)", amount: 115, fixed: true, payDay: 10 };
  assert.deepEqual(foreignOf(line), { currency: "BRL", amount: 700 });
  assert.deepEqual(foreignOf({ cat: "Curso (R$ 1.200,50)" }), { currency: "BRL", amount: 1200.5 });
  assert.equal(foreignOf({ cat: "Renda" }), null);
  assert.equal(toEuros(700, 6.2051), 112.81);
  const fakeFetch = async url => ({ ok: true, json: async () => ({ date: "2027-01-08", base: "EUR", quote: "BRL", rate: url.includes("2027-01-10") ? 6.0 : 6.2 }) });
  const r = await billAtRate({ cat: line.cat, amount: 115, line }, "2027-01-10", fakeFetch);
  assert.equal(r.bill.amount, 116.67);
  assert.match(r.note, /BRL 700,00 a 6/);
  const nb = refreshEstimates([line, { cat: "Renda", amount: 500 }], { BRL: { rate: 6.2051, date: "2026-12-09" } });
  assert.equal(nb[0].amount, 112.81);
  assert.equal(nb[0].currency, "BRL");
  assert.equal(refreshEstimates(nb, { BRL: { rate: 6.21, date: "2026-12-10" } }), null);
});

test("IUC: category B and A estimates, exemptions, the 2026/2027/2028 calendars", async () => {
  const { iucEstimate, iucSchedule } = await import("../src/lib/iuc.js");
  // 2019 diesel, 1928 cm3, 185 g/km WLTP: (127,35 + 97,63) x 1,15 + 20,12 (published examples: 278,83 to 278,85)
  const c2 = iucEstimate({ firstReg: "2019-05", fuel: "gasoleo", cc: 1928, co2: 185, co2Std: "WLTP" });
  assert.equal(c2.category, "B");
  assert.ok(Math.abs(c2.total - 278.84) <= 0.02);
  const petrol = iucEstimate({ firstReg: "2015-03", fuel: "gasolina", cc: 1600, co2: 103, co2Std: "NEDC" });
  assert.equal(petrol.total, 148.22); // same as the ativos.pt simulator example
  const old = iucEstimate({ firstReg: "2003-02", fuel: "gasoleo", cc: 1900 });
  assert.equal(old.category, "A");
  assert.equal(old.total, 46.26);
  assert.equal(iucEstimate({ firstReg: "2022-01", fuel: "eletrico" }).exempt, true);
  assert.ok(iucEstimate({ firstReg: "2019-05", fuel: "gasolina", cc: 1200 }).error);
  assert.deepEqual(iucSchedule(150, 2026, 5).map(x => [x.month, x.amount, x.deadline]), [[5, 150, "2026-05-31"]]);
  assert.deepEqual(iucSchedule(150, 2027, 5).map(x => x.month), [10]);
  assert.deepEqual(iucSchedule(620, 2027, 5).map(x => [x.month, x.amount]), [[7, 310], [10, 310]]);
  assert.deepEqual(iucSchedule(90, 2028, 5).map(x => x.month), [4]);
  assert.deepEqual(iucSchedule(280, 2028, 5).map(x => [x.month, x.amount]), [[4, 140], [10, 140]]);
  assert.deepEqual(iucSchedule(700, 2029, 5).map(x => x.month), [4, 7, 10]);
});

test("spoken numbers become digits for the quick add", async () => {
  const { spokenToDigits } = await import("../src/native/voice.js");
  assert.equal(spokenToDigits("gastei doze e cinquenta no almoço"), "gastei 12,50 no almoço");
  assert.equal(spokenToDigits("gastei 12 euros e 50 no café"), "gastei 12,50 no café");
  assert.equal(spokenToDigits("paguei vinte e cinco euros de gasolina"), "paguei 25 de gasolina");
  assert.equal(spokenToDigits("amanhã às 15 horas dentista"), "amanhã às 15 horas dentista");
  assert.equal(spokenToDigits("comi dois ovos"), "comi 2 ovos");
});

// ---------------- monthly report ----------------
import { monthlyReport, cycleBack, reportText } from "../src/lib/report.js";
test("report: last cycle against the one before", () => {
  const config = { salaryDay: 10, budget: [{ cat: "Lazer", amount: 100 }, { cat: "Supermercado", amount: 200 }, { cat: "Renda", amount: 400, fixed: true }], profile: { goal: "lose" } };
  const tx = [
    { type: "in", date: "2027-02-10", category: "Salário", amount: 1000 },
    { type: "out", date: "2027-02-12", category: "Lazer", amount: 150 },
    { type: "out", date: "2027-02-20", category: "Supermercado", amount: 120 },
    { type: "out", date: "2027-02-11", category: "Renda", amount: 400 },
    { type: "invest", date: "2027-02-11", category: "Poupança", amount: 100 },
    { type: "in", date: "2027-01-10", category: "Salário", amount: 1000 },
    { type: "out", date: "2027-01-15", category: "Lazer", amount: 60 }
  ];
  const workouts = [{ date: "2027-02-13" }, { date: "2027-02-15" }, { date: "2027-01-20" }];
  const weights = [{ date: "2027-02-11", kg: 80 }, { date: "2027-03-05", kg: 79.2 }];
  const c = cycleBack(config, "2027-03-12", 1);
  assert.deepEqual([c.start, c.end], ["2027-02-10", "2027-03-09"]);
  const r = monthlyReport({ config, tx, workouts, weights }, "2027-03-12");
  assert.equal(r.name, "fevereiro 2027");
  assert.equal(r.now.money.left, 230);
  assert.equal(r.now.workouts, 2);
  assert.equal(r.now.weightChange, -0.8);
  assert.ok(r.watch.some(x => x.startsWith("Lazer passou 50,00 €")));
  assert.ok(r.highlights.some(x => x.startsWith("Supermercado ficou 80,00 €")));
  assert.ok(r.highlights.some(x => x.startsWith("2 treinos, mais 1")));
  assert.ok(r.highlights.some(x => x.includes("-0,8 kg")));
  assert.equal(r.now.budget.find(b => b.cat === "Renda"), undefined);
  assert.match(reportText(r), /^GoodLife, relatório de fevereiro 2027/);
});

// ---------------- languages ----------------
import { newCard, review, dueCards, parseWord, fromShared, streak, pace, languagesOf, ofLang } from "../src/lib/language.js";
import { parseCommand } from "../src/lib/nlp.js";
test("languages: spaced repetition grows on right answers and resets on misses", () => {
  let c = newCard({ front: "kitchen", back: "cozinha" }, "2027-01-01");
  assert.equal(dueCards([c], "2027-01-01").length, 1);
  c = review(c, "good", "2027-01-01"); assert.equal(c.interval, 2); assert.equal(c.due, "2027-01-03");
  c = review(c, "good", "2027-01-03"); assert.equal(c.interval, 6);
  c = review(c, "good", "2027-01-09"); assert.equal(c.interval, 15);
  c = review(c, "again", "2027-01-24"); assert.equal(c.interval, 1); assert.equal(c.lapses, 1); assert.equal(c.reps, 0);
  assert.ok(c.ease < 2.5);
  assert.equal(dueCards([c], "2027-01-24").length, 0);
});
test("languages: quick capture and shares", () => {
  assert.deepEqual(parseWord("kitchen = cozinha"), { front: "kitchen", back: "cozinha", example: "" });
  assert.deepEqual(parseWord("to look forward to = estar ansioso por; I look forward to it"), { front: "to look forward to", back: "estar ansioso por", example: "I look forward to it" });
  assert.equal(parseWord("kitchen quer dizer cozinha").back, "cozinha");
  assert.equal(parseWord("gastei 12 no almoço"), null);
  assert.equal(parseCommand("kitchen = cozinha").kind, "word");
  assert.equal(parseCommand("gastei 12 no almoço").kind, "expense");
  assert.equal(fromShared("serendipity").front, "serendipity");
  assert.equal(fromShared("This is a much longer sentence somebody shared from a page").front, "");
});
test("languages: several languages, streak and pace", () => {
  const config = { languages: [{ id: "en", name: "Inglês", code: "en", minutesPerDay: 20 }, { id: "es", name: "Espanhol", code: "es", minutesPerDay: 10 }] };
  assert.equal(languagesOf({}).length, 1);
  const sessions = [{ date: "2027-01-04", minutes: 30 }, { date: "2027-01-05", minutes: 15, lang: "en" }, { date: "2027-01-06", minutes: 10, lang: "es" }, { date: "2027-01-06", minutes: 0, cards: 12, lang: "en" }];
  assert.equal(ofLang(sessions, "en", config).length, 3);
  assert.deepEqual(streak(ofLang(sessions, "en", config), "2027-01-06"), { days: 3, today: true });
  assert.deepEqual(streak(ofLang(sessions, "en", config), "2027-01-07"), { days: 3, today: false });
  const p = pace(ofLang(sessions, "en", config), config.languages[0], "2027-01-06", "2027-01-04");
  assert.equal(p.week, 45); assert.equal(p.expected, 60); assert.equal(p.ahead, -15);
});

// ---------------- accounts, carry-over and reserve ----------------
import { balances, carriedInto, cycleResult, closeLastCycle, dueSalary, signedInvest } from "../src/lib/accounts.js";
test("accounts: balances follow records after the typed balance", () => {
  const config = { salaryDay: 25, monthlyIncome: 1500, budget: [{ cat: "Renda", amount: 500, fixed: true }, { cat: "Comida", amount: 250 }],
    accounts: { checking: { start: 800, startDate: "2027-01-10", startAt: "2027-01-10T12:00:00.000Z" }, reserve: { start: 1000, startDate: "2027-01-10", startAt: "2027-01-10T12:00:00.000Z", asset: "Fundo de emergência", goalMonths: 3 } } };
  const tx = [
    { type: "out", date: "2027-01-10", category: "Comida", amount: 20, createdAt: "2027-01-10T09:00:00.000Z" }, // already in the typed balance
    { type: "out", date: "2027-01-10", category: "Comida", amount: 15, createdAt: "2027-01-10T19:00:00.000Z" },
    { type: "in", date: "2027-01-25", category: "Salário", amount: 1500, createdAt: "x" },
    { type: "out", date: "2027-01-26", category: "Renda", amount: 500, createdAt: "x" },
    { type: "invest", date: "2027-01-27", category: "Fundo de emergência", amount: 200, createdAt: "x" },
    { type: "invest", date: "2027-02-03", category: "Fundo de emergência", amount: 50, withdraw: true, createdAt: "x" }
  ];
  const b = balances(config, tx, "2027-02-05");
  assert.equal(b.checking, 800 - 15 + 1500 - 500 - 200 + 50);
  assert.equal(b.reserve, 1000 + 200 - 50);
  assert.equal(b.goal, 2250);
  assert.equal(signedInvest(tx[5]), -50);
  const cycle = { start: "2027-01-25", end: "2027-02-24" };
  assert.equal(carriedInto(config, tx, cycle), 785);
  assert.equal(cycleResult(tx, cycle), 1500 - 500 - 200 + 50);
});
test("accounts: end of cycle and automatic salary", () => {
  const config = { salaryDay: 25, monthlyIncome: 1500, autoSalary: true };
  const tx = [{ type: "in", date: "2026-12-25", amount: 1500 }, { type: "out", date: "2027-01-03", amount: 1300 }, { type: "invest", date: "2027-01-01", category: "Fundo de emergência", amount: 300 }];
  const c = closeLastCycle(config, tx, "2027-01-27");
  assert.equal(c.result, -100);
  assert.equal(c.cover, 100);
  assert.equal(closeLastCycle(config, tx, "2027-02-10"), null);
  assert.equal(dueSalary(config, tx, "2027-01-20"), null);
  const s = dueSalary(config, tx, "2027-01-26");
  assert.equal(s[0], "salary-2027-01-25"); assert.equal(s[1].amount, 1500);
  assert.equal(dueSalary({ ...config, autoSalary: false }, tx, "2027-01-26"), null);
});
