import { test } from "node:test";
import assert from "node:assert/strict";
import { applySetup, answersFromExisting, mergeDebts, spreadDays, trainingGoalFor } from "../src/lib/setupPlan.js";
import { answersFromBudget, buildBudget } from "../src/catalog/finance.js";

// An older-style budget (made-up numbers) with every kind of line the import must keep.
const OLD = {
  monthlyIncome: 1500, savingsTarget: 120, householdSplit: 2,
  incomeCategories: ["Salário", "Subsídio de férias", "Subsídio de Natal", "Outro"],
  notifications: { meals: true },
  workoutPlan: [{ name: "Peito", exercises: [{ name: "Supino reto com barra", sets: 4, reps: "8–10" }, { name: "Exercício inventado", sets: 3, reps: "10" }] }],
  budget: [
    { cat: "Empréstimo (R$ 500)", amount: 85, fixed: true, payDay: 10 },
    { cat: "Crédito pessoal (€ 90)", amount: 90, fixed: true, payDay: 10 },
    { cat: "Carro (prestação)", amount: 150, fixed: true },
    { cat: "Seguro do carro", amount: 35, fixed: true },
    { cat: "Casa e contas", amount: 450, fixed: true, splitBy: 2, sharedTotal: 900 },
    { cat: "Internet", amount: 40, fixed: true },
    { cat: "Alimentação", amount: 200 },
    { cat: "Combustível e transporte", amount: 80 },
    { cat: "Saúde e ginásio", amount: 30 },
    { cat: "Subscrições", amount: 30, fixed: true },
    { cat: "Lazer (jogos, filmes, livros, saídas)", amount: 50 },
    { cat: "Pessoal e roupa", amount: 25 },
    { cat: "Explicações", amount: 40 },
    { cat: "Imprevistos", amount: 15 }
  ]
};
const DEBTS = [
  { id: "x", category: "Empréstimo (R$ 500)", amount: 500, currency: "BRL", installments: 60, paidBefore: 3 },
  { id: "y", category: "Crédito pessoal (€ 90)", amount: 90, currency: "EUR", installments: 24, paidBefore: 2 }
];
const key = lines => lines.map(l => l.cat + "|" + l.amount + "|" + !!l.fixed).sort();

test("an older budget survives the new flow line for line", () => {
  const a = answersFromBudget(OLD);
  assert.equal(a.areas.home.splitBy, 2);
  assert.deepEqual(a.debts.map(x => x.name), ["Empréstimo (R$ 500)", "Crédito pessoal (€ 90)"]);
  const b = buildBudget({ ...a, debts: a.debts.map(x => ({ ...x, left: 1 })) });
  assert.deepEqual(key(b.lines), key(OLD.budget));
  const house = b.lines.find(l => l.cat === "Casa e contas");
  assert.deepEqual([house.splitBy, house.sharedTotal], [2, 900]);
  assert.equal(b.lines.find(l => l.cat === "Internet").splitBy, undefined, "an unshared home line is not divided");
});

test("redoing the setup from saved data changes nothing that was not asked", () => {
  const answers = answersFromExisting({ config: OLD, weights: [{ date: "2027-01-01", kg: 80 }], debts: DEBTS });
  const brl = answers.money.debts.find(x => x.name === "Empréstimo (R$ 500)");
  assert.deepEqual([brl.currency, brl.amount, brl.amountEur, brl.left, brl.paid], ["BRL", 500, 85, 57, 3]);
  assert.equal(answers.training.keepCurrent, true);
  assert.equal(answers.body.weightKg, 80);
  const r = applySetup({ money: answers.money, training: { ...answers.training, days: [1, 3, 5] } }, { config: OLD, debts: DEBTS }, "2027-01-02");
  assert.deepEqual(key(r.config.budget), key(OLD.budget));
  assert.equal(r.config.budget.find(l => l.cat === "Empréstimo (R$ 500)").payDay, 10);
  assert.deepEqual(r.debts.map(x => [x.id, x.installments, x.paidBefore, x.currency]), [["x", 60, 3, "BRL"], ["y", 24, 2, "EUR"]]);
  assert.equal(r.config.workoutPlan[0].exercises[0].id, "bench-bb", "known exercises get catalogue ids");
  assert.equal(r.config.workoutPlan[0].exercises[1].id, undefined);
  assert.deepEqual(r.config.gymDays, [1, 3, 5]);
  assert.deepEqual(r.config.notifications, { meals: true });
  assert.equal(r.weight, null);
});

test("a first setup configures everything from a few answers", () => {
  const answers = {
    you: { name: "Teste", sex: "m", birthDate: "1995-03-15", heightCm: 180 },
    body: { weightKg: 82, goal: "lose", pace: "normal", activity: 1.35 },
    food: { dietStyle: "moderate", mealsPerDay: 4 },
    training: { days: [5, 1, 3, 2, 4], minutes: 60, place: "gym", level: "intermediate" },
    money: {
      income: 1500, salaryDay: 25, extraMonths: [8, 12],
      areas: { home: { splitBy: 2, items: { rent: 800, electricity: 60 } }, food: { items: { groceries: 180 } } },
      debts: [{ name: "Crédito pessoal", amount: 90, currency: "EUR", left: 20, paid: 4 }],
      payDays: { "Crédito pessoal": 10 }
    },
    routine: { wake: "07:00", sleepHours: 7.5, weekendWake: "09:00", work: { label: "Trabalho", start: "09:00", end: "18:00" }, commute: 30, gym: { when: "after" } }
  };
  const existing = { config: { incomeCategories: ["Salário", "Outro"] }, debts: [{ id: "d1", category: "Crédito pessoal", installments: 24, paidBefore: 2 }], weights: [] };
  const r = applySetup(answers, existing, "2027-01-02");
  const p = r.config.profile;
  assert.deepEqual([p.deficit, p.proteinPerKg, p.carbShare, p.wakeTime, p.sleepHours], [550, 2, 0.3, "07:00", 7.5]);
  assert.ok(p.targetKg < 82 && p.targetKg > 65);
  assert.ok(Object.values(p).every(v => v !== undefined));
  assert.deepEqual(r.weight, { date: "2027-01-02", kg: 82 });
  assert.deepEqual(r.config.gymDays, [1, 2, 3, 4, 5]);
  assert.equal(r.config.workoutPlan.length, 5);
  assert.equal(r.config.training.goal, "fatloss");
  assert.equal(r.config.training.split, "ppl-ul");
  assert.deepEqual(r.config.budget.find(l => l.cat === "Crédito pessoal"), { cat: "Crédito pessoal", amount: 90, fixed: true, area: "debts", payDay: 10 });
  assert.deepEqual(r.config.extraIncome.map(e => [e.month, e.amount]), [[8, 1500], [12, 1500]]);
  assert.equal(r.config.savingsTarget, r.budgetSummary.suggestedSavings);
  assert.deepEqual(r.config.incomeCategories, ["Salário", "Outro"]);
  assert.equal(r.config.investAssets[0], "Fundo de emergência");
  assert.deepEqual(r.debts.map(x => [x.id, x.installments, x.paidBefore]), [["d1", 24, 4]]);
  assert.equal(r.routine.periods.length, 1);
  assert.deepEqual(r.goals.map(g => g.kind), ["weight", "workouts", "save", "sleep"]);
  assert.equal(r.goals[1].target, 230);
});

test("partial answers keep the rest of the profile", () => {
  const r = applySetup({ body: { goal: "maintain", weightKg: 80 } }, { config: { profile: { sex: "m", birthDate: "1995-03-15", heightCm: 180, activity: 1.5 } } }, "2027-01-02");
  assert.deepEqual([r.config.profile.sex, r.config.profile.heightCm, r.config.profile.activity, r.config.profile.deficit], ["m", 180, 1.5, 0]);
  assert.equal(r.goals.length, 0);
  assert.deepEqual(mergeDebts([{ name: "A", category: "A", installments: 5 }], [{ id: "k", name: "a", category: "a" }]), [{ id: "k", name: "A", category: "A", installments: 5 }]);
  assert.deepEqual(spreadDays(3), [1, 3, 5]);
  assert.equal(trainingGoalFor("maintain", "home"), "health");
});
