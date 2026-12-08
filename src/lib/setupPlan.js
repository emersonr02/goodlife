// The guided setup in one pure function: a few answers in, the whole app configured out
// (profile and targets, training plan, budget and debts, routine, first weigh-in, goals).
// It also works backwards, pre-filling the questions from what is already saved.
import { todayKey } from "./dates.js";
import { deriveProfile, suggestTarget } from "./body.js";
import { generateProgram } from "./program.js";
import { buildBudget, answersFromBudget } from "../catalog/finance.js";
import { generateRoutine } from "./routineGen.js";
import { FULL_GYM, findExerciseByName } from "../catalog/exercises.js";
import { num1, money } from "./format.js";

const BODY_TO_TRAINING = { lose: "fatloss", recomp: "muscle", gain: "muscle", maintain: "muscle" };
export const trainingGoalFor = (bodyGoal, place) => (bodyGoal === "maintain" && place === "home" ? "health" : BODY_TO_TRAINING[bodyGoal] || "muscle");

const norm = s => String(s || "").trim().toLowerCase();

/** Weekday numbers (0 = Sunday) spread over the week for a number of training days. */
export function spreadDays(n) {
  return ({ 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6], 7: [0, 1, 2, 3, 4, 5, 6] })[Math.max(1, Math.min(7, n))];
}

/** Equipment for the program: the gym when training there, home otherwise. */
export function equipmentFor(t) {
  if (t.place === "home") return t.homeEquipment || [];
  return t.gymEquipment && t.gymEquipment.length ? t.gymEquipment : FULL_GYM;
}

/** A plan the person already had, with catalogue ids added where the names match. */
function enrichPlan(plan) {
  return plan.map(day => ({
    ...day,
    exercises: (day.exercises || []).map(e => {
      const hit = findExerciseByName(e.name);
      return hit ? { ...e, id: e.id || hit.id, slot: e.slot || hit.slots[0] } : e;
    })
  }));
}

/**
 * Debts from the flow merged with the saved ones (same name or category = same debt).
 * An answer without counts (no installments typed) never wipes the saved ones.
 */
export function mergeDebts(fresh, existing = []) {
  return fresh.map(f => {
    const old = (existing || []).find(x => norm(x.category) === norm(f.category) || norm(x.name) === norm(f.name));
    if (!old) return f;
    const merged = { ...old, ...f, id: old.id };
    if (!(Number(f.installments) > 0) && Number(old.installments) > 0) { merged.installments = old.installments; merged.paidBefore = old.paidBefore }
    return merged;
  });
}

/**
 * answers: {
 *   you: { name, sex, birthDate, heightCm },
 *   body: { weightKg, goal, targetKg?, pace, activity },
 *   food: { dietStyle, mealsPerDay },
 *   training: { days: [weekday numbers], minutes, place, gymEquipment, homeEquipment, level, limitations, split?, goal?, keepCurrent? },
 *   money: { income, salaryDay, extraMonths: [8, 12], areas, debts, payDays: { [cat]: day }, savingsTarget? },
 *   routine: answers for generateRoutine (wake, sleepHours, work, extra, evening, gym, …)
 * }
 * existing: { config, debts, weights }
 */
export function applySetup(answers, existing = {}, today = todayKey()) {
  const old = existing.config || {};
  const config = { ...old };
  // Goals set up in December are for the year that is about to start.
  const year = Number(today.slice(0, 4)) + (today.slice(5, 7) === "12" ? 1 : 0);
  const goals = [];
  const out = { config, debts: [], routine: null, weight: null, goals };

  // ---- you, body and food -> profile and targets ----
  const you = answers.you || {}, body = answers.body || {}, food = answers.food || {}, r = answers.routine || {};
  if (you.sex || body.goal) {
    const prev = old.profile || {};
    const given = (v, fallback) => (v !== undefined && v !== null && v !== "" ? v : fallback);
    const heightCm = Number(given(you.heightCm, prev.heightCm)) || undefined;
    const targetKg = Number(body.targetKg) || suggestTarget(Number(body.weightKg), heightCm, body.goal);
    config.profile = deriveProfile({
      ...prev,
      name: given(you.name, prev.name),
      sex: given(you.sex, prev.sex), birthDate: given(you.birthDate, prev.birthDate), heightCm,
      activity: Number(given(body.activity, prev.activity)) || 1.35,
      goal: given(body.goal, prev.goal || "maintain"), pace: given(body.pace, prev.pace || "normal"), targetKg,
      dietStyle: given(food.dietStyle, prev.dietStyle || "balanced"),
      mealsPerDay: Number(given(food.mealsPerDay, prev.mealsPerDay)) || 4,
      wakeTime: given(r.wake, prev.wakeTime), sleepHours: Number(given(r.sleepHours, prev.sleepHours)) || undefined
    });
    for (const k of Object.keys(config.profile)) if (config.profile[k] === undefined) delete config.profile[k];
    const latest = (existing.weights || []).slice().sort((a, b) => b.date.localeCompare(a.date))[0];
    if (Number(body.weightKg) && !(latest && latest.date === today && Number(latest.kg) === Number(body.weightKg))) out.weight = { date: today, kg: Number(body.weightKg) };
    if (targetKg && body.goal !== "maintain" && Math.abs(targetKg - Number(body.weightKg)) >= 1) {
      goals.push({ kind: "weight", title: "Chegar aos " + num1(targetKg) + " kg", target: targetKg, startKg: Number(body.weightKg), year: String(year) });
    }
  }

  // ---- training ----
  const t = answers.training;
  if (t) {
    const days = (t.days && t.days.length ? t.days : spreadDays(Number(t.count) || 3)).slice().sort((a, b) => a - b);
    config.gymDays = days;
    const goal = t.goal || trainingGoalFor(body.goal, t.place);
    config.training = {
      place: t.place || "gym", minutes: Number(t.minutes) || 60, level: t.level || "intermediate", goal,
      gymEquipment: t.gymEquipment || FULL_GYM, homeEquipment: t.homeEquipment || [], limitations: t.limitations || [], split: t.split || null
    };
    if (t.keepCurrent && old.workoutPlan && old.workoutPlan.length) {
      config.workoutPlan = enrichPlan(old.workoutPlan);
    } else if (t.plan && t.plan.length) {
      // A plan already generated (and maybe edited with swaps) in the setup preview.
      config.workoutPlan = t.plan.map(d => ({ name: d.name, key: d.key, exercises: d.exercises }));
      if (t.split) config.training.split = t.split;
      if (t.notes) config.training.notes = t.notes;
    } else {
      const p = generateProgram({ days: days.length, minutes: config.training.minutes, goal, level: config.training.level, split: t.split, equipment: equipmentFor(t), limitations: config.training.limitations });
      config.workoutPlan = p.days.map(d => ({ name: d.name, key: d.key, exercises: d.exercises }));
      config.training.split = p.split;
      config.training.notes = p.notes;
    }
    goals.push({ kind: "workouts", title: "Treinar " + Math.round((days.length * 46) / 10) * 10 + " vezes", target: Math.round((days.length * 46) / 10) * 10, year: String(year) });
  }

  // ---- money ----
  const m = answers.money;
  if (m) {
    const b = buildBudget(m);
    const payDays = m.payDays || {};
    config.budget = b.lines.map(l => (payDays[l.cat] ? { ...l, payDay: Number(payDays[l.cat]) } : l));
    config.monthlyIncome = b.income;
    if (m.salaryDay) config.salaryDay = Number(m.salaryDay);
    config.extraIncome = (m.extraMonths || []).map(month => ({ month: Number(month), label: Number(month) === 12 ? "Subsídio de Natal" : Number(month) === 8 ? "Subsídio de férias" : "Extra", amount: b.income }));
    config.savingsTarget = m.savingsTarget != null && m.savingsTarget !== "" ? Number(m.savingsTarget) : b.suggestedSavings;
    const home = (m.areas || {}).home;
    if (home && Number(home.splitBy) > 1) config.householdSplit = Number(home.splitBy);
    out.debts = mergeDebts(b.debts.map(dbt => ({ ...dbt, payDay: payDays[dbt.category] || (m.debts || []).find(x => x.name === dbt.name)?.payDay || undefined })), existing.debts);
    out.budgetSummary = { free: b.free, essential: b.essential, emergencyTarget: b.emergencyTarget, suggestedSavings: b.suggestedSavings };
    if (b.emergencyTarget > 0) goals.push({ kind: "save", title: "Fundo de emergência de " + money(b.emergencyTarget).replace(",00", ""), target: b.emergencyTarget, asset: "Fundo de emergência", year: String(year) });
    if (!(config.investAssets || []).includes("Fundo de emergência")) config.investAssets = ["Fundo de emergência", ...(config.investAssets || ["Poupança", "Outro"])];
    if (config.extraIncome.length && !(config.incomeCategories || []).length) config.incomeCategories = ["Salário", "Subsídio de férias", "Subsídio de Natal", "Extra", "Outro"];
  }

  // ---- routine ----
  if (answers.routine && answers.routine.wake) {
    const gymWhen = (answers.routine.gym && answers.routine.gym.when) || (t ? "after" : "none");
    out.routine = generateRoutine({ ...answers.routine, gym: { when: gymWhen, minutes: (config.training && config.training.minutes) || 60, ...(answers.routine.gym || {}) } });
    if (Number(answers.routine.sleepHours) >= 7) goals.push({ kind: "sleep", title: "Dormir " + num1(answers.routine.sleepHours) + " h por noite", target: Number(answers.routine.sleepHours), year: String(year) });
  }
  return out;
}

/** Answers pre-filled from saved data, so redoing the setup only asks for what changed. */
export function answersFromExisting({ config = {}, weights = [], debts = [] } = {}) {
  const p = config.profile || {};
  const latest = weights.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const money = answersFromBudget(config);
  // Debts already tracked keep their real counts instead of the keyword guess.
  money.debts = money.debts.map(dd => {
    const real = debts.find(x => norm(x.category) === norm(dd.name));
    if (!real) return dd;
    return { ...dd, amount: real.amount, currency: real.currency || "EUR", amountEur: dd.amount, left: Math.max(0, (Number(real.installments) || 0) - (Number(real.paidBefore) || 0)), paid: Number(real.paidBefore) || 0 };
  });
  money.salaryDay = config.salaryDay || "";
  money.extraMonths = (config.extraIncome || []).map(e => e.month);
  money.savingsTarget = config.savingsTarget ?? "";
  money.payDays = Object.fromEntries((config.budget || []).filter(b => b.payDay).map(b => [b.cat, b.payDay]));
  const tr = config.training || {};
  return {
    you: { name: p.name || "", sex: p.sex || "", birthDate: p.birthDate || "", heightCm: p.heightCm || "" },
    body: { weightKg: latest ? latest.kg : "", goal: p.goal || "", targetKg: p.targetKg || "", pace: p.pace || "normal", activity: p.activity || 1.35 },
    food: { dietStyle: p.dietStyle || "", mealsPerDay: p.mealsPerDay || 4 },
    training: {
      days: config.gymDays || [], minutes: tr.minutes || 60, place: tr.place || "gym", level: tr.level || "intermediate",
      gymEquipment: tr.gymEquipment || FULL_GYM, homeEquipment: tr.homeEquipment || [], limitations: tr.limitations || [],
      keepCurrent: !!(config.workoutPlan && config.workoutPlan.length && !tr.goal)
    },
    money
  };
}
