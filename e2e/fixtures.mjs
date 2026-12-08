// Seed databases for the end-to-end tests. Every value here is invented: a made-up person
// ("Alex Teste") with round numbers. Never put real data in these files.
import { applySetup } from "../src/lib/setupPlan.js";
import { FULL_GYM } from "../src/catalog/exercises.js";
import { TODAY } from "./harness.mjs";

export const ANSWERS = {
  you: { name: "Alex Teste", sex: "m", birthDate: "1994-05-20", heightCm: 178 },
  body: { weightKg: 82, goal: "lose", targetKg: 76, pace: "normal", activity: 1.35 },
  food: { dietStyle: "balanced", mealsPerDay: 4 },
  training: { place: "both", gymEquipment: FULL_GYM, homeEquipment: ["dumbbells", "bench"], days: [1, 3, 5], minutes: 60, level: "intermediate", limitations: [] },
  money: {
    income: 1800, salaryDay: 25, extraMonths: [7, 12],
    areas: {
      home: { items: { rent: 650, electricity: 40, water: 20 } },
      transport: { items: { fuel: 80 } },
      food: { items: { groceries: 200, coffee: 20 } },
      leisure: { items: { "going-out": 60 } },
      subscriptions: { items: { netflix: 12.99 } },
      unexpected: { items: { unexpected: 40 } }
    },
    debts: [{ name: "Crédito do sofá", amount: 55, currency: "EUR", left: 10, paid: 2, payDay: 16 }],
    payDays: { "Renda ou prestação da casa": 8, Netflix: 20 },
    savingsTarget: 300
  },
  routine: { wake: "07:00", sleepHours: 7.5, weekendWake: "09:00", work: { label: "Trabalho", start: "09:00", end: "18:00", place: "" }, commute: 20, extra: null, evening: null, gym: { when: "after", minutes: 60 }, project: "horta" }
};

const tx = (id, date, category, amount, extra = {}) => ["transactions/" + id, { type: "out", date, month: date.slice(0, 7), category, amount, note: "", createdAt: date + "T12:00:00.000Z", ...extra }];

/** A person who did the setup two weeks ago: config, plan, budget with a debt, routine, a weigh-in a week old. */
export function configuredSeed() {
  const r = applySetup(ANSWERS, {}, "2026-11-01");
  // As the setup saves it: the target weight is also kept under its older name.
  const profile = { ...r.config.profile, goalWeight: r.config.profile.targetKg };
  const seed = {
    "config/main": { ...r.config, profile, setupVersion: 2, setupAt: "2026-11-01T10:00:00.000Z" },
    "config/routine": r.routine,
    "weights/2026-11-02": { date: "2026-11-02", kg: 82.6 },
    "weights/2026-11-09": { date: "2026-11-09", kg: 82.1 }
  };
  r.debts.forEach((d, k) => { seed["debts/" + (k ? "d" + k : "d-sofa")] = d });
  return seed;
}

/** The configured person with a few weeks of records in every area, for the screens tour. */
export function fullSeed() {
  const seed = configuredSeed();
  const add = ([k, v]) => { seed[k] = v };
  add(tx("t1", "2026-10-25", "Salário", 1800, { type: "in" }));
  add(tx("t2", "2026-11-03", "Alimentação", 64.3, { note: "supermercado" }));
  add(tx("t3", "2026-11-08", "Renda ou prestação da casa", 650));
  add(tx("t4", "2026-11-10", "Transporte", 40, { note: "gasóleo" }));
  add(tx("t5", "2026-11-14", "Alimentação", 35.2, { note: "supermercado" }));
  add(tx("t6", "2026-11-15", "Lazer", 18, { note: "cinema" }));
  add(tx("t7", "2026-11-12", "Fundo de emergência", 100, { type: "invest" }));
  add(tx("t8", "2026-10-16", "Crédito do sofá", 55, { debtId: "d-sofa" }));
  for (const [date, hours] of [["2026-11-10", 7.5], ["2026-11-11", 6.25], ["2026-11-12", 7], ["2026-11-13", 8], ["2026-11-14", 6.5], ["2026-11-15", 7.75]]) {
    seed["sleep/" + date] = { date, month: date.slice(0, 7), hours };
  }
  const plan = seed["config/main"].workoutPlan;
  const logged = (date, planDay) => ({
    date, month: date.slice(0, 7), planDay, name: plan[planDay - 1].name, durationMin: 55, kcal: 275, note: "",
    createdAt: date + "T19:30:00.000Z",
    exercises: plan[planDay - 1].exercises.slice(0, 3).map((e, k) => ({ name: e.name, sets: 3, reps: 10, kg: 20 + k * 10, log: [1, 2, 3].map(() => ({ kg: 20 + k * 10, reps: 10 })) }))
  });
  seed["workouts/w1"] = logged("2026-11-11", 1);
  seed["workouts/w2"] = logged("2026-11-13", 2);
  const food = (id, date, meal, name, grams, kcal, protein, carbs, fat) => { seed["foodLog/" + id] = { date, meal, name, brand: "", grams, kcal, protein, carbs, fat, foodId: "n" + id, createdAt: date + "T12:00:00.000Z" } };
  food("f1", "2026-11-14", "breakfast", "Iogurte natural", 125, 80, 5, 6, 4);
  food("f2", "2026-11-14", "lunch", "Arroz cozido", 200, 260, 5, 56, 1);
  food("f3", "2026-11-15", "breakfast", "Iogurte natural", 125, 80, 5, 6, 4);
  food("f4", "2026-11-15", "dinner", "Peito de frango grelhado", 170, 281, 53, 0, 6);
  seed["water/2026-11-15"] = { date: "2026-11-15", ml: 1500 };
  seed["foods/nchicken"] = { name: "Peito de frango grelhado", brand: "", barcode: "", per100: { kcal: 165, protein: 31, carbs: 0, fat: 3.6 }, servingGrams: 120, portions: [], favorite: true, uses: 3, lastGrams: 170, lastUsed: "2026-11-15", source: "catalog" };
  seed["tasks/k1"] = { title: "Pagar a revisão do carro", due: TODAY, repeat: "none", project: "Casa", notes: "", done: false, createdAt: "2026-11-01T10:00:00.000Z" };
  seed["tasks/k2"] = { title: "Regar a horta", due: "2026-11-14", repeat: "weekly", project: "Casa", notes: "", done: false, createdAt: "2026-11-01T10:00:00.000Z" };
  seed["tasks/k3"] = { title: "Ler o manual da impressora", due: "", repeat: "none", project: "Pessoal", notes: "", done: false, createdAt: "2026-11-01T10:00:00.000Z" };
  seed["tasks/k4"] = { title: "Marcar dentista", due: "2026-11-05", repeat: "none", project: "Saúde", notes: "", done: true, doneAt: "2026-11-05", createdAt: "2026-11-01T10:00:00.000Z" };
  seed["media/m1"] = { type: "livro", title: "Livro de teste", detail: "Autor Inventado", status: "doing", rating: 0, startedAt: "2026-11-01", createdAt: "2026-11-01T10:00:00.000Z" };
  seed["media/m2"] = { type: "filme", title: "Filme de teste", detail: "", status: "done", rating: 4, finishedAt: "2026-10-20", createdAt: "2026-10-20T10:00:00.000Z" };
  seed["wishlist/x1"] = { name: "Bicicleta", price: 400, monthly: 50, deposits: [{ date: "2026-11-01", amount: 50 }], bought: false, order: 1 };
  seed["reviews/2026-11-09"] = { weekStart: "2026-11-09", focus: "Deitar a horas", savedAt: "2026-11-15T19:00:00.000Z" };
  seed["goals/g1"] = { title: "Treinar 140 vezes", kind: "workouts", target: 140, year: "2026", createdAt: "2026-11-01T10:00:00.000Z" };
  seed["goals/g2"] = { title: "Chegar aos 76 kg", kind: "weight", target: 76, startKg: 82, year: "2026", createdAt: "2026-11-01T10:00:00.000Z" };
  seed["goals/g3"] = { title: "Ler 6 livros", kind: "media", mediaType: "livro", target: 6, year: 2026, createdAt: "2026-11-01T10:00:00.000Z" };
  return seed;
}

/**
 * A budget written by hand in the old settings screen: names that are not the catalogue's,
 * a shared home line, a loan and pay days. Redoing the finance section must keep it as it is.
 */
export function legacyBudgetSeed() {
  const seed = configuredSeed();
  for (const k of Object.keys(seed)) if (k.startsWith("debts/")) delete seed[k];
  seed["config/main"] = {
    ...seed["config/main"],
    monthlyIncome: 1650, salaryDay: 22, savingsTarget: 200, householdSplit: 2,
    extraIncome: [{ month: 6, label: "Extra", amount: 1650 }, { month: 11, label: "Extra", amount: 1650 }],
    budget: [
      { cat: "Casa e contas", amount: 400, fixed: true, splitBy: 2, sharedTotal: 800 },
      { cat: "Alimentação", amount: 180 },
      { cat: "Combustível e transporte", amount: 120 },
      { cat: "Seguro do carro", amount: 35, fixed: true, payDay: 3 },
      { cat: "Lazer e saídas", amount: 70 },
      { cat: "Spotify", amount: 8.99, fixed: true, payDay: 12 },
      { cat: "Empréstimo pessoal", amount: 95, fixed: true, payDay: 5 },
      { cat: "Imprevistos", amount: 40 }
    ]
  };
  seed["debts/d-loan"] = { name: "Empréstimo pessoal", installments: 24, paidBefore: 6, amount: 95, currency: "EUR", category: "Empréstimo pessoal", closed: false };
  return seed;
}
