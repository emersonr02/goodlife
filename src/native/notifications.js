// Schedules the app's local reminders on Android. Called whenever settings or tasks change;
// it always replaces the full set, so the phone never keeps stale reminders.
import { isNative } from "./bridge.js";
import { parseDay, todayKey, shiftDay } from "../lib/dates.js";
import { budgetAmount } from "../lib/finance.js";
import { money } from "../lib/format.js";
import { blocksFor, routinePeriods, isSleep } from "../lib/routine.js";
import { gymOff } from "../lib/routineMoves.js";
import { bedtimeFor } from "../lib/body.js";
import { dayBrief } from "../lib/brief.js";
import { billForTask } from "../lib/bills.js";
import { closingTime } from "../lib/closeDay.js";
import { iucEstimate, iucSchedule } from "../lib/iuc.js";
import { deadlineWarnings } from "../lib/deadlines.js";

export const NOTIFICATION_KINDS = [
  ["expenses", "Às 21h, só se nenhum gasto foi registrado no dia"],
  ["review", "Domingo às 20h: revisão da semana"],
  ["monthStart", "Dia 1 de cada mês: salário e gastos fixos"],
  ["payments", "No dia de cada pagamento fixo, às 9h"],
  ["tasks", "Tarefas com data, às 9h do dia (ou 15 min antes da hora marcada)"],
  ["brief", "Resumo do dia ao acordar (treino, compromissos, pagamentos)"],
  ["closeDay", "Fechar o dia, à noite (confirmar treino, gastos e comida)"],
  ["events", "Compromissos marcados na Avida, 15 min antes"],
  ["meals", "Às 15h e às 21h30, só se o almoço ou o jantar não foi registrado"],
  ["bedtime", "Meia hora antes da hora de deitar"],
  ["workout", "Nos dias de treino, 15 minutos antes do ginásio"],
  ["weighIn", "À segunda de manhã: pesagem da semana"],
  ["deadlines", "Prazos: 60 e 15 dias antes, e no próprio dia"]
];
export const notificationPrefs = config => ({ expenses: true, review: true, monthStart: true, payments: true, tasks: true, meals: false, bedtime: true, workout: true, weighIn: true, events: true, brief: true, closeDay: true, deadlines: true, ...((config && config.notifications) || {}) });

const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0) };
const at = mins => { const v = ((mins % 1440) + 1440) % 1440; return { hour: Math.floor(v / 60), minute: v % 60 } };

/** Bedtime, wake-up and gym time of a normal weekday, from the routine or the profile. */
export function dayAnchors(config, routine) {
  const periods = routinePeriods(routine);
  const today = todayKey();
  const p = periods.find(x => (!x.validFrom || x.validFrom <= today) && (!x.validUntil || today <= x.validUntil)) || periods[0];
  const wd = (p && p.blocks && p.blocks.weekday) || [];
  const sleep = wd.find(b => isSleep(b));
  const gym = wd.find(b => b.kind === "gym");
  const prof = (config && config.profile) || {};
  const wake = sleep ? sleep.end : prof.wakeTime || null;
  const bed = sleep ? sleep.start : prof.wakeTime ? bedtimeFor(prof.wakeTime, Number(prof.sleepHours) || 7.5) : null;
  return { wake, bed, gym: gym ? gym.start : null };
}

// Capacitor weekday numbering: 1 = Sunday … 7 = Saturday
const SUNDAY = 1;

/**
 * What is already logged on a day, so a reminder only goes out when something is missing:
 * { meals: Set of meals with food, spent: bool (expense or "no spending"), trained: bool }.
 */
export function loggedOn(data, day) {
  const meals = new Set((data.foodLog || []).filter(e => e.date === day).map(e => e.meal));
  const closure = (data.closures || []).find(c => c.date === day) || {};
  const spent = !!closure.noSpend || (data.tx || []).some(t => t.date === day && t.type === "out");
  const trained = (data.workouts || []).some(w => w.date === day);
  return { meals, spent, trained, foodDone: !!closure.foodComplete };
}

export function buildNotifications(config, tasks, now = new Date(), routine = null, events = [], workouts = [], deadlines = [], logs = null) {
  const prefs = notificationPrefs(config);
  const anchors = dayAnchors(config, routine);
  const list = [];
  const add = (id, title, body, schedule, hash, action) => list.push({
    id, title, body, schedule: { ...schedule, allowWhileIdle: true }, extra: { hash, ...(action ? action.data : {}) }, smallIcon: "ic_stat_goodlife",
    ...(action ? { actionTypeId: action.type } : {})
  });
  if (prefs.deadlines) {
    const tk = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
    deadlineWarnings(deadlines, tk).filter(w => { const d = new Date(w.date); d.setHours(9, 30, 0, 0); return d > now }).slice(0, 30).forEach((w, i) => {
      const at = new Date(w.date); at.setHours(9, 30, 0, 0);
      add(3000 + i, w.title, w.body, { at }, "prazos");
    });
  }
  // Daily reminders as one-off dates for the next week: today's is left out when that thing is
  // already logged (the list is rebuilt whenever data changes, so it disappears as soon as it is).
  const nowKey = now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  const days = [0, 1, 2, 3, 4, 5, 6].map(k => shiftDay(nowKey, k));
  const today = logs ? logs(days[0]) : null;
  const daily = (id, h, m, skipToday, ...rest) => days.forEach((day, k) => {
    if (k === 0 && skipToday) return;
    const when = parseDay(day); when.setHours(h, m, 0, 0);
    if (when > now) add(id * 100 + 5000 + k, ...rest.slice(0, 2), { at: when }, ...rest.slice(2));
  });
  if (prefs.expenses) daily(1, 21, 0, today && today.spent, "Gastos de hoje", "Nenhum gasto registrado hoje. Responda aqui mesmo.", "financas", { type: "SPEND" });
  if (prefs.review) add(2, "Revisão da semana", "Veja como correu a semana e escolha o foco da próxima.", { on: { weekday: SUNDAY, hour: 20, minute: 0 } }, "semana");
  if (prefs.monthStart) add(3, "Novo mês", "Registre o salário e os gastos fixos.", { on: { day: 1, hour: 9, minute: 30 } }, "hoje");
  if (prefs.meals) {
    daily(4, 15, 0, today && (today.meals.has("lunch") || today.foodDone), "Almoço", "Nada registrado no almoço.", "nutricao");
    daily(5, 21, 30, today && (today.meals.has("dinner") || today.foodDone), "Jantar", "Nada registrado no jantar.", "nutricao");
  }
  if (prefs.bedtime && anchors.bed) {
    add(6, "Hora de desacelerar", "Hora de deitar: " + anchors.bed + ".", { on: at(toMin(anchors.bed) - 30) }, "hoje");
  }
  if (prefs.weighIn && anchors.wake) {
    add(7, "Pesagem da semana", "Em jejum, antes do café da manhã. Escreva o peso aqui mesmo.", { on: { weekday: 2, ...at(toMin(anchors.wake) + 10) } }, "hoje", { type: "WEIGH" });
  }
  if (prefs.workout && (config && config.workoutPlan || []).length) {
    // One date per day for the next two weeks, so a workout moved or taken off that day is respected.
    const gymDays = (config && config.gymDays) || [1, 2, 3, 4, 5];
    for (let k = 0; k < 14; k++) {
      const day = shiftDay(nowKey, k), dt = parseDay(day);
      if (!gymDays.includes(dt.getDay()) || gymOff(routine, dt) || (workouts || []).some(w => w.date === day)) continue;
      const gym = blocksFor(routine, dt).find(b => b.kind === "gym");
      dt.setHours(0, gym ? toMin(gym.start) - 15 : 17 * 60 + 45, 0, 0);
      if (dt > now) add(6000 + k, "Treino de hoje", "Abra o modo treino: as cargas já estão preparadas.", { at: dt }, "treinar");
    }
  }
  if (prefs.payments) {
    ((config && config.budget) || []).filter(b => b.fixed && b.payDay && !b.auto).forEach((b, i) => {
      const pd = Number(b.payDay);
      const body = money(budgetAmount(b)) + ". Depois de pagar, toque em Paguei no Hoje.";
      const pay = { type: "PAY", data: { bill: b.cat } };
      if (pd <= 28) { add(100 + i, "Pagamento hoje: " + b.cat, body, { on: { day: pd, hour: 9, minute: 0 } }, "hoje", pay); return }
      // Days 29 to 31 do not exist every month: the next three dates, on the last day when shorter.
      for (let k = 0; k < 3; k++) {
        const when = new Date(now.getFullYear(), now.getMonth() + k, 1, 9, 0, 0);
        when.setDate(Math.min(pd, new Date(when.getFullYear(), when.getMonth() + 1, 0).getDate()));
        if (when > now) add(2000 + i * 3 + k, "Pagamento hoje: " + b.cat, body, { at: when }, "hoje", pay);
      }
    });
  }
  if (prefs.tasks) {
    const limit = shiftDay(todayKey(), 60);
    tasks.filter(t => !t.done && t.due && t.due <= limit && !billForTask(t, config)).forEach((t, i) => {
      const at = parseDay(t.due);
      if (t.time) at.setHours(0, toMin(t.time) - 15, 0, 0); else at.setHours(9, 0, 0, 0);
      if (at > now) add(1000 + i, "Tarefa: " + t.title, t.time ? "Às " + t.time : t.project ? "Projeto: " + t.project : "Para hoje", { at }, "tarefas", { type: "TASK", data: { task: t.id } });
    });
  }
  if (prefs.payments && config && config.car) {
    // IUC: on the 1st of each payment month (estimate from the car's data)
    const est = iucEstimate(config.car);
    if (est && !est.error && est.total > 0) {
      const reg = Number(String(config.car.firstReg).slice(5, 7));
      [now.getFullYear(), now.getFullYear() + 1].forEach((y, k) => iucSchedule(est.total, y, reg).forEach((p, j) => {
        const when = new Date(y, p.month - 1, 1, 9, 0, 0);
        if (when > now) add(60 + k * 4 + j, "IUC este mês", "Cerca de " + money(p.amount) + ", até " + p.deadline.slice(8) + "/" + p.deadline.slice(5, 7) + ". Paga no Portal das Finanças ou Multibanco.", { at: when }, "financas");
      }));
    }
  }
  if (prefs.tasks) {
    // Studies: two days before at 19:00 (time to finish) and on the day at 8:00.
    (events || []).filter(e => e.sourceId === "study").slice(0, 40).forEach((e, i) => {
      const day = e.start.slice(0, 10);
      const ahead = parseDay(shiftDay(day, -2)); ahead.setHours(19, 0, 0, 0);
      const onDay = parseDay(day); onDay.setHours(8, 0, 0, 0);
      if (ahead > now) add(4000 + i * 2, e.title, "Daqui a dois dias. Veja o que falta em Estudos.", { at: ahead }, "estudos");
      if (onDay > now) add(4001 + i * 2, e.title, e.allDay ? "É hoje." : "Hoje às " + e.start.slice(11, 16) + (e.location ? ", " + e.location : "") + ".", { at: onDay }, "estudos");
    });
  }
  if (prefs.closeDay) {
    // every evening at the closing time of the routine
    const m = closingTime(routine, now);
    add(40, "Fechar o dia", "Um toque para confirmar o treino, os gastos e a comida de hoje.", { on: { hour: Math.floor(m / 60), minute: m % 60 } }, "fechar", { type: "SPEND" });
  }
  if (prefs.brief) {
    // today's brief if the wake-up is still ahead, and tomorrow's; refreshed on every change
    [0, 1].forEach(k => {
      const day = shiftDay(todayKey(), k);
      const b = dayBrief({ routine, events, tasks, config, workouts }, day);
      if (!b) return;
      const when = parseDay(day); when.setHours(0, toMin(b.wake) + 15, 0, 0);
      if (when > now) add(8 + k, b.title, b.body, { at: when }, b.clash ? "agenda" : "hoje");
    });
  }
  if (prefs.events) {
    const until = new Date(now.getTime() + 14 * 864e5);
    // Only commitments made in GoodLife: imported ones already get a reminder from their own calendar app.
    (events || []).filter(e => (e.sourceId === "goodlife" || e.sourceId === "study") && !e.allDay && /T\d{2}:\d{2}/.test(e.start || ""))
      .map(e => ({ e, at: new Date(e.start.slice(0, 16)) }))
      .filter(x => !isNaN(x.at) && x.at > now && x.at < until)
      .sort((a, b) => a.at - b.at).slice(0, 60)
      .forEach(({ e, at }, i) => {
        const when = new Date(at.getTime() - 15 * 60000);
        if (when > now) add(7000 + i, e.title, "Às " + e.start.slice(11, 16) + (e.location ? ", " + e.location : ""), { at: when }, "agenda");
      });
  }
  return list;
}

let last = "";
/** Buttons shown on notifications; the answers are handled in src/native/notifActions.js. */
export const ACTION_TYPES = [
  { id: "PAY", actions: [{ id: "paid", title: "Paguei" }] },
  { id: "SPEND", actions: [{ id: "nospend", title: "Não gastei nada" }, { id: "spend", title: "Gastei…", input: true, inputButtonTitle: "Salvar", inputPlaceholder: "12,50 almoço" }] },
  { id: "WEIGH", actions: [{ id: "weigh", title: "Registrar peso", input: true, inputButtonTitle: "Salvar", inputPlaceholder: "78,4" }] },
  { id: "TASK", actions: [{ id: "taskdone", title: "Feita" }] }
];

export async function syncNotifications(config, tasks, routine, events, workouts, deadlines = [], data = null) {
  if (!isNative() || !config) return;
  try { const { LocalNotifications: LN } = await import("@capacitor/local-notifications"); await LN.registerActionTypes({ types: ACTION_TYPES }) } catch (_) { /* older Android: plain notifications */ }
  const list = buildNotifications(config, tasks, new Date(), routine, events, workouts, deadlines, data ? day => loggedOn(data, day) : null);
  const sig = JSON.stringify(list.map(n => [n.id, n.title, n.body, n.schedule]));
  if (sig === last) return;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== "granted") {
    const req = await LocalNotifications.requestPermissions();
    if (req.display !== "granted") return;
  }
  const pending = await LocalNotifications.getPending();
  // the rest timer of a running workout (id 50) is not part of the daily set
  const stale = pending.notifications.filter(n => n.id !== 50);
  if (stale.length) await LocalNotifications.cancel({ notifications: stale.map(n => ({ id: n.id })) });
  if (list.length) await LocalNotifications.schedule({ notifications: list });
  last = sig; // only now: a failure above is tried again on the next change
}

const REST_ID = 50;
/**
 * End of a rest between sets as a notification, so it is noticed with the screen locked.
 * `until` is a timestamp; null cancels it.
 */
export async function scheduleRestEnd(until, next = "") {
  if (!isNative()) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.cancel({ notifications: [{ id: REST_ID }] });
    if (!until || until - Date.now() < 3000) return;
    await LocalNotifications.schedule({ notifications: [{ id: REST_ID, title: "Descanso terminado", body: next ? "Depois: " + next : "Próxima série.", schedule: { at: new Date(until), allowWhileIdle: true }, extra: { hash: "treinar" }, smallIcon: "ic_stat_goodlife" }] });
  } catch (_) { /* no permission: the on-screen timer still works */ }
}
