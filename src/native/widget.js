// The home-screen widget (Android): the app hands it short texts whenever the numbers change.
import { registerPlugin } from "@capacitor/core";
import { isNative } from "./bridge.js";
import { moneyPace } from "../lib/insights.js";
import { dayAgenda } from "../lib/agenda.js";
import { money } from "../lib/format.js";
import { todayKey, shiftDay } from "../lib/dates.js";

const Widget = registerPlugin("GoodLifeWidget");

/** The widget's four lines, from the data (pure, so it can be tested). */
export function widgetTexts(d, now = new Date()) {
  const tk = todayKey();
  const cfg = d.config || {};
  const pace = moneyPace(cfg, d.tx || [], tk);
  const hasBudget = pace.varBudget > 0;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const ag = dayAgenda({ routine: d.routine, events: d.events || [], tasks: d.tasks || [], config: cfg }, tk, now);
  const trained = (d.workouts || []).some(w => w.date === tk);
  const next = ag.items.filter(i => (i.hard || i.block === "gym") && i.startMin > nowMin && !(i.block === "gym" && trained))[0];
  return {
    title: hasBudget ? "Disponível hoje" : "Avida",
    value: hasBudget ? money(pace.dailyAllowance) : "Abra para configurar",
    sub: hasBudget ? (pace.spentToday > 0 ? "Já gastou " + money(pace.spentToday) + " hoje" : "Ainda sem gastos hoje") : "",
    next: next ? (next.block === "gym" ? "Treino" : next.title) + " às " + next.start : ""
  };
}

let lastSent = "";
export async function updateWidget(d) {
  if (!isNative() || !d.ready || !d.config) return;
  try {
    const t = widgetTexts(d);
    const key = JSON.stringify(t);
    if (key === lastSent) return;
    await Widget.update(t);
    lastSent = key;
  } catch (_) { /* no widget support in this build */ }
}
