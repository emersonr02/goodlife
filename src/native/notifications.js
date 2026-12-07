// Schedules the app's local reminders on Android. Called whenever settings or tasks change;
// it always replaces the full set, so the phone never keeps stale reminders.
import { isNative } from "./bridge.js";
import { parseDay, todayKey, shiftDay } from "../lib/dates.js";
import { budgetAmount } from "../lib/finance.js";
import { money } from "../lib/format.js";

export const NOTIFICATION_KINDS = [
  ["expenses", "Às 21h: lembrar de registar os gastos do dia"],
  ["review", "Domingo às 20h: revisão da semana"],
  ["monthStart", "Dia 1 de cada mês: salário e gastos fixos"],
  ["payments", "No dia de cada pagamento fixo, às 9h"],
  ["tasks", "Tarefas com data, às 9h do dia"],
  ["meals", "Às 14h e às 20h30 se ainda não registaste a refeição"]
];
export const notificationPrefs = config => ({ expenses: true, review: true, monthStart: true, payments: true, tasks: true, meals: false, ...((config && config.notifications) || {}) });

// Capacitor weekday numbering: 1 = Sunday … 7 = Saturday
const SUNDAY = 1;

export function buildNotifications(config, tasks, now = new Date()) {
  const prefs = notificationPrefs(config);
  const list = [];
  const add = (id, title, body, schedule, hash) => list.push({ id, title, body, schedule: { ...schedule, allowWhileIdle: true }, extra: { hash }, smallIcon: "ic_stat_goodlife" });
  if (prefs.expenses) add(1, "Gastos de hoje", "Registaste o que gastaste hoje? Leva 10 segundos.", { on: { hour: 21, minute: 0 } }, "financas");
  if (prefs.review) add(2, "Revisão da semana", "Vê como correu a semana e escolhe o foco da próxima.", { on: { weekday: SUNDAY, hour: 20, minute: 0 } }, "semana");
  if (prefs.monthStart) add(3, "Novo mês", "Regista o salário e lança os gastos fixos.", { on: { day: 1, hour: 9, minute: 30 } }, "hoje");
  if (prefs.meals) {
    add(4, "Almoço", "Regista o que almoçaste.", { on: { hour: 14, minute: 0 } }, "nutricao");
    add(5, "Jantar", "Regista o que jantaste.", { on: { hour: 20, minute: 30 } }, "nutricao");
  }
  if (prefs.payments) {
    ((config && config.budget) || []).filter(b => b.fixed && b.payDay).forEach((b, i) => {
      add(100 + i, "Pagamento hoje: " + b.cat, money(budgetAmount(b)) + ". Depois de pagar, lança-o em Finanças.", { on: { day: Number(b.payDay), hour: 9, minute: 0 } }, "financas");
    });
  }
  if (prefs.tasks) {
    const limit = shiftDay(todayKey(), 60);
    tasks.filter(t => !t.done && t.due && t.due <= limit).forEach((t, i) => {
      const at = parseDay(t.due); at.setHours(9, 0, 0, 0);
      if (at > now) add(1000 + i, "Tarefa: " + t.title, t.project ? "Projeto: " + t.project : "Para hoje", { at }, "tarefas");
    });
  }
  return list;
}

let last = "";
export async function syncNotifications(config, tasks) {
  if (!isNative() || !config) return;
  const list = buildNotifications(config, tasks);
  const sig = JSON.stringify(list.map(n => [n.id, n.title, n.body, n.schedule]));
  if (sig === last) return;
  last = sig;
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const perm = await LocalNotifications.checkPermissions();
  if (perm.display !== "granted") {
    const req = await LocalNotifications.requestPermissions();
    if (req.display !== "granted") return;
  }
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map(n => ({ id: n.id })) });
  if (list.length) await LocalNotifications.schedule({ notifications: list });
}
