// Monthly report: one money cycle (salary to salary, or the calendar month) against the one
// before it. Pure: everything comes in, numbers and plain sentences come out.
import { moneyCycle, shiftDay } from "./dates.js";
import { sums, budgetAmount, fixedCats } from "./finance.js";
import { totals } from "./nutrition.js";
import { volume } from "./training.js";
import { isOpen } from "./study.js";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** The cycle `back` cycles before the one containing `today` (1 = the last finished one). */
export function cycleBack(config, today, back = 1) {
  let c = moneyCycle(config, today);
  for (let i = 0; i < back; i++) c = moneyCycle(config, shiftDay(c.start, -1));
  return c;
}

/** "novembro" for a calendar month; "10 nov a 9 dez" style is left to the screen. */
export function cycleName(c) {
  const m = Number(c.start.slice(5, 7)) - 1;
  if (!c.salary) return MONTHS[m] + " " + c.start.slice(0, 4);
  // a salary cycle is named after the month it mostly covers
  const mid = shiftDay(c.start, Math.floor(c.days / 2));
  return MONTHS[Number(mid.slice(5, 7)) - 1] + " " + mid.slice(0, 4);
}

const inRange = (x, s, e) => x && x >= s && x <= e;
const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const r1 = n => (n == null ? null : Math.round(n * 10) / 10);
const r2 = n => Math.round(n * 100) / 100;

function period(data, s, e) {
  const { config = {}, tx = [], workouts = [], sleep = [], weights = [], steps = [], foodLog = [], media = [], tasks = [], studyItems = [], langSessions = [], cards = [] } = data;
  const t = tx.filter(x => inRange(x.date, s, e));
  const money = sums(t);
  const wo = workouts.filter(w => inRange(w.date, s, e) && w.source !== "fechar-o-dia");
  const sl = sleep.filter(x => inRange(x.date, s, e) && Number(x.hours) > 0);
  const kg = weights.filter(x => inRange(x.date, s, e)).sort((a, b) => a.date.localeCompare(b.date));
  const st = steps.filter(x => inRange(x.date, s, e) && Number(x.steps) > 0);
  const food = foodLog.filter(x => inRange(x.date, s, e));
  const foodDays = new Set(food.map(x => x.date)).size;
  const graded = studyItems.filter(it => inRange(it.due, s, e) && it.grade !== undefined && it.grade !== "" && !isNaN(Number(it.grade)));
  return {
    money: { in: r2(money.in), out: r2(money.out), invest: r2(money.invest), left: r2(money.in - money.out - money.invest), byCat: money.byCat, rate: money.in ? Math.round(((money.in - money.out) / money.in) * 100) : null },
    workouts: wo.length,
    volume: Math.round(wo.reduce((a, w) => a + volume(w), 0)),
    minutes: Math.round(wo.reduce((a, w) => a + (Number(w.durationMin) || 0), 0)),
    sleep: r1(avg(sl.map(x => Number(x.hours)))),
    shortNights: sl.filter(x => Number(x.hours) < 6.5).length,
    sleepNights: sl.length,
    weightFirst: kg.length ? kg[0].kg : null,
    weightLast: kg.length ? kg[kg.length - 1].kg : null,
    weightChange: kg.length > 1 ? r1(kg[kg.length - 1].kg - kg[0].kg) : null,
    steps: st.length ? Math.round(avg(st.map(x => Number(x.steps)))) : null,
    foodDays,
    kcal: foodDays ? Math.round(totals(food).kcal / foodDays) : null,
    finished: media.filter(x => x.status === "done" && inRange(String(x.finishedAt || "").slice(0, 10), s, e)).map(x => x.title),
    tasksDone: tasks.filter(x => inRange(String(x.doneAt || "").slice(0, 10), s, e)).length,
    delivered: studyItems.filter(it => inRange(it.due, s, e) && !isOpen(it)).length,
    missed: studyItems.filter(it => inRange(it.due, s, e) && isOpen(it)).length,
    langMinutes: langSessions.filter(x => inRange(x.date, s, e)).reduce((a, x) => a + (Number(x.minutes) || 0), 0),
    langDays: new Set(langSessions.filter(x => inRange(x.date, s, e) && Number(x.minutes) > 0).map(x => x.date)).size,
    newWords: cards.filter(c => inRange(c.created, s, e)).length,
    grade: graded.length ? r1(avg(graded.map(it => Number(it.grade)))) : null,
    budget: ((config && config.budget) || []).filter(b => !fixedCats(config).has(b.cat)).map(b => {
      const plan = budgetAmount(b), spent = r2(money.byCat[b.cat] || 0);
      return { cat: b.cat, plan, spent, diff: r2(spent - plan) };
    }).filter(x => x.plan || x.spent)
  };
}

/**
 * The report for one cycle against the previous one. `data` is the app data (config, tx, …).
 * highlights: things that went well; watch: things to look at next month.
 */
export function monthlyReport(data, today, back = 1) {
  const c = cycleBack(data.config, today, back);
  const p = cycleBack(data.config, today, back + 1);
  const now = period(data, c.start, c.end), prev = period(data, p.start, p.end);
  const highlights = [], watch = [];
  const eur = n => Math.abs(n).toFixed(2).replace(".", ",") + " €";

  if (now.money.in) {
    if (now.money.left >= 0) highlights.push("Sobraram " + eur(now.money.left) + " depois de gastos e poupança" + (prev.money.in && now.money.left > prev.money.left ? ", mais " + eur(now.money.left - prev.money.left) + " do que no mês anterior." : "."));
    else watch.push("Gastaste mais " + eur(now.money.left) + " do que entrou.");
  }
  if (now.money.invest > 0) highlights.push("Puseste de lado " + eur(now.money.invest) + ".");
  const over = now.budget.filter(b => b.plan && b.diff > 0).sort((a, b) => b.diff - a.diff);
  const under = now.budget.filter(b => b.plan && b.diff < 0 && b.spent > 0).sort((a, b) => a.diff - b.diff);
  if (over[0]) watch.push(over[0].cat + " passou " + eur(over[0].diff) + " do previsto" + (over.length > 1 ? ", e mais " + (over.length - 1) + (over.length > 2 ? " categorias também." : " categoria também.") : "."));
  if (under[0]) highlights.push(under[0].cat + " ficou " + eur(under[0].diff) + " abaixo do previsto.");
  const grew = Object.keys(now.money.byCat).map(k => ({ k, d: r2(now.money.byCat[k] - (prev.money.byCat[k] || 0)) })).filter(x => prev.money.out && x.d >= 40).sort((a, b) => b.d - a.d)[0];
  if (grew && !(over[0] && over[0].cat === grew.k)) watch.push(grew.k + " subiu " + eur(grew.d) + " face ao mês anterior.");

  if (now.workouts) {
    const dw = now.workouts - prev.workouts;
    (dw >= 0 ? highlights : watch).push(now.workouts + (now.workouts === 1 ? " treino" : " treinos") + (prev.workouts ? (dw > 0 ? ", mais " + dw + " do que no mês anterior." : dw < 0 ? ", menos " + -dw + " do que no mês anterior." : ", tantos como no mês anterior.") : "."));
  } else if (prev.workouts) watch.push("Nenhum treino registado, contra " + prev.workouts + " no mês anterior.");
  if (now.volume && prev.volume && now.volume > prev.volume * 1.05) highlights.push("Levantaste mais " + Math.round((now.volume / prev.volume - 1) * 100) + "% de carga total.");

  if (now.sleep != null) {
    if (now.sleep >= 7) highlights.push("Dormiste em média " + String(now.sleep).replace(".", ",") + " h.");
    else watch.push("Média de sono de " + String(now.sleep).replace(".", ",") + " h" + (now.shortNights ? ", com " + now.shortNights + (now.shortNights === 1 ? " noite" : " noites") + " abaixo das 6 h 30." : "."));
  }
  const goal = data.config && data.config.profile && data.config.profile.goal;
  if (now.weightChange != null && now.weightChange !== 0) {
    const good = goal === "gain" ? now.weightChange > 0 : goal === "lose" || goal === "recomp" ? now.weightChange < 0 : Math.abs(now.weightChange) <= 1;
    (good ? highlights : watch).push("Peso: " + (now.weightChange > 0 ? "+" : "") + String(now.weightChange).replace(".", ",") + " kg no mês.");
  }
  if (now.finished.length) highlights.push("Terminaste " + now.finished.slice(0, 3).join(", ") + (now.finished.length > 3 ? " e mais " + (now.finished.length - 3) : "") + ".");
  if (now.delivered) highlights.push(now.delivered + (now.delivered === 1 ? " entrega ou prova feita" : " entregas e provas feitas") + (now.grade != null ? ", média " + String(now.grade).replace(".", ",") + "." : "."));
  if (now.langMinutes) {
    const h = m => (m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min");
    const up = now.langMinutes >= prev.langMinutes;
    (up ? highlights : watch).push(h(now.langMinutes) + " de idiomas em " + now.langDays + (now.langDays === 1 ? " dia" : " dias") + (now.newWords ? ", " + now.newWords + " palavras novas" : "") + (prev.langMinutes ? (up ? ", mais do que no mês anterior." : ", menos do que as " + h(prev.langMinutes) + " do mês anterior.") : "."));
  } else if (prev.langMinutes) watch.push("Sem estudo de idiomas registado, contra " + prev.langMinutes + " min no mês anterior.");
  if (now.missed) watch.push(now.missed + (now.missed === 1 ? " trabalho ficou" : " trabalhos ficaram") + " por marcar como entregue.");

  return { cycle: c, prev: p, name: cycleName(c), prevName: cycleName(p), now, before: prev, highlights, watch, empty: !now.money.in && !now.money.out && !now.workouts && now.sleep == null && now.weightLast == null };
}

/** The report as plain text, to share or paste. */
export function reportText(r) {
  const eur = n => (n || 0).toFixed(2).replace(".", ",") + " €";
  const lines = ["GoodLife, relatório de " + r.name, "",
    "Entrou " + eur(r.now.money.in) + ", saiu " + eur(r.now.money.out) + ", poupado " + eur(r.now.money.invest) + ", sobra " + eur(r.now.money.left) + "."];
  if (r.highlights.length) lines.push("", "Correu bem:", ...r.highlights.map(x => "- " + x));
  if (r.watch.length) lines.push("", "A ver no próximo mês:", ...r.watch.map(x => "- " + x));
  return lines.join("\n");
}
