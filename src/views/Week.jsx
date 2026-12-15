import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, Empty, Field, PageHead, Tile } from "../ui/kit.jsx";
import { MONTHS, WEEKDAYS_SHORT, daysIn, fmtShort, mondayOf, parseDay, shiftDay, todayKey } from "../lib/dates.js";
import { money, num0, num1 } from "../lib/format.js";
import { budgetAmount, budgetClass, fixedCats } from "../lib/finance.js";
import { upNext } from "../lib/training.js";
import { totals } from "../lib/nutrition.js";
import { weekSummary } from "../lib/weekReview.js";
import { weekLoad } from "../lib/agenda.js";

export function Week() {
  const d = useData();
  // Monday to Wednesday the week to look back on is the one that just ended.
  const [ws, setWs] = useState(() => { const m = mondayOf(new Date()); return [1, 2, 3].includes(new Date().getDay()) ? shiftDay(m, -7) : m });
  const we = shiftDay(ws, 6);
  const tk = todayKey();
  const inWeek = k => k >= ws && k <= we;
  const lastDay = tk < we ? tk : we;
  const fixed = fixedCats(d.config);
  const tx = d.tx.filter(t => inWeek(t.date));
  const varOut = tx.filter(t => t.type === "out" && !fixed.has(t.category));
  const varSum = varOut.reduce((a, t) => a + (Number(t.amount) || 0), 0);
  const fixSum = tx.filter(t => t.type === "out" && fixed.has(t.category)).reduce((a, t) => a + (Number(t.amount) || 0), 0);
  const invSum = tx.filter(t => t.type === "invest").reduce((a, t) => a + (t.withdraw ? -1 : 1) * (Number(t.amount) || 0), 0);
  const budget = (d.config && d.config.budget) || [];
  const weekBudget = budget.filter(b => !b.fixed).reduce((a, b) => a + budgetAmount(b), 0) * 7 / daysIn(ws.slice(0, 7));
  const byCat = {}; varOut.forEach(t => { byCat[t.category] = (byCat[t.category] || 0) + (Number(t.amount) || 0) });
  const cats = Object.keys(byCat).sort((a, b) => byCat[b] - byCat[a]);
  const wos = d.workouts.filter(w => inWeek(w.date)).sort((a, b) => a.date.localeCompare(b.date));
  const gymDays = (d.config && d.config.gymDays) || [1, 2, 3, 4, 5];
  let due = 0; for (let i = 0; i < 7; i++) { const k = shiftDay(ws, i); if (k > lastDay) break; if (gymDays.includes(parseDay(k).getDay())) due++ }
  const sl = d.sleep.filter(x => inWeek(x.date));
  const avg = sl.length ? sl.reduce((a, b) => a + b.hours, 0) / sl.length : null;
  const shortN = sl.filter(x => x.hours < 7).length;
  const wsorted = d.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
  const before = wsorted.filter(w => w.date < ws).pop();
  const endW = wsorted.filter(w => w.date <= we).pop();
  const wDelta = before && endW && endW !== before ? endW.kg - before.kg : null;
  const food = d.foodLog.filter(e => inWeek(e.date));
  const foodDays = [...new Set(food.map(e => e.date))];
  const avgKcal = foodDays.length ? totals(food).kcal / foodDays.length : null;
  const tasksDone = d.tasks.filter(t => (t.doneAt && inWeek(t.doneAt)) || (t.lastDoneAt && inWeek(t.lastDoneAt))).length;
  const ups = upNext((d.config && d.config.workoutPlan) || [], d.workouts);
  const prev = d.reviews.find(r => r.id === shiftDay(ws, -7));
  const cur = d.reviews.find(r => r.id === ws);
  const p1 = parseDay(ws), p2 = parseDay(we);
  const auto = weekSummary(d, ws, tk);

  return (
    <>
      <PageHead kicker="Revisão semanal" title={p1.getDate() + " " + MONTHS[p1.getMonth()].slice(0, 3) + " – " + p2.getDate() + " " + MONTHS[p2.getMonth()].slice(0, 3)}>
        <div className="monthnav">
          <button className="btn icon" onClick={() => setWs(shiftDay(ws, -7))} aria-label="Semana anterior">‹</button>
          <button className="btn icon" onClick={() => setWs(shiftDay(ws, 7))} aria-label="Semana seguinte">›</button>
        </div>
      </PageHead>
      {prev && prev.focus && <div className="note"><strong>O seu foco para esta semana era:</strong> {prev.focus}</div>}
      {(auto.good.length > 0 || auto.fix.length > 0) && (
        <div className="insights">
          {auto.good.map(t => <div className="insight good" key={t}><span className="dot" /><span><b>{t}</b></span></div>)}
          {auto.fix.map(t => <div className="insight warn" key={t}><span className="dot" /><span><b>{t}</b></span></div>)}
        </div>
      )}
      <AgendaAhead d={d} from={ws > tk ? ws : shiftDay(ws, 7)} />
      <div className="tiles">
        <Tile label="Gastos variáveis" tone={varSum > weekBudget ? "bad" : "good"} value={money(varSum)} sub={"ritmo da semana: " + money(weekBudget)} />
        <Tile label="Treinos" tone={due ? (wos.length >= due ? "good" : "bad") : ""} value={wos.length + " / " + due} />
        <Tile label="Sono médio" tone={avg == null ? "" : avg >= 7 ? "good" : "bad"} value={avg == null ? "–" : num1(avg) + " h"} sub={sl.length ? shortN + " noites abaixo de 7 h" : "sem registros"} />
        <Tile label="Peso" tone={wDelta == null ? "" : wDelta <= 0 ? "good" : "bad"} value={endW ? num1(endW.kg) + " kg" : "–"} sub={wDelta != null ? (wDelta > 0 ? "+" : "") + num1(wDelta) + " kg na semana" : null} />
        <Tile label="Calorias por dia" value={avgKcal == null ? "–" : num0(avgKcal)} sub={foodDays.length ? foodDays.length + (foodDays.length === 1 ? " dia registrado" : " dias registrados") : "sem registros"} />
        <Tile label="Tarefas feitas" value={tasksDone} />
      </div>
      <div className="grid">
        <Card title="Dinheiro">
          <Bar label="Variáveis face ao ritmo" right={money(varSum) + " / " + money(weekBudget)} value={varSum} max={weekBudget} tone={budgetClass(varSum, weekBudget)} />
          {cats.length ? <div className="list">{cats.slice(0, 5).map(c => <div className="li" key={c}><div className="main">{c}</div><span className="num">{money(byCat[c])}</span></div>)}</div> : <Empty>Sem gastos variáveis nesta semana.</Empty>}
          <p className="muted small" style={{ margin: 0 }}>Fixos: {money(fixSum)}, investido: {money(invSum)}</p>
        </Card>
        <Card title="Treino">
          {wos.length ? <div className="list">{wos.map(w => <div className="li" key={w.id}><div className="main">{w.name}</div><span className="muted small num">{WEEKDAYS_SHORT[parseDay(w.date).getDay()]} {fmtShort(w.date)}</span></div>)}</div> : <Empty>Nenhum treino nesta semana.</Empty>}
          {ups.length > 0 && <div><h3>Suba a carga no próximo treino</h3><div className="list">{ups.map(u => <div className="li" key={u.name}><div className="main">{u.name} <span className="muted small">({u.dayName})</span></div><span className="num good-text">{num1(u.kg)} kg</span></div>)}</div></div>}
        </Card>
      </div>
      <FocusForm key={ws + "|" + (cur ? cur.savedAt : "")} ws={ws} current={cur ? cur.focus : ""} suggested={auto.focus} />
    </>
  );
}

/** The coming week as the agenda sees it: how busy it is and which days push the workout out. */
function AgendaAhead({ d, from }) {
  const load = weekLoad({ routine: d.routine, events: d.events, tasks: d.tasks, config: d.config || {} }, from, 7);
  const events = load.reduce((n, x) => n + x.events, 0);
  const clash = load.filter(x => x.clashes > 0).map(x => { const dt = parseDay(x.day); return WEEKDAYS_SHORT[dt.getDay()] + " " + dt.getDate() });
  if (!events && !clash.length) return null;
  return (
    <div className={"insight " + (clash.length ? "warn" : "good")}>
      <span className="dot" />
      <span><b>Semana de {fmtShort(from)}: {events === 1 ? "1 compromisso" : events + " compromissos"}.</b> {clash.length ? "Coincidem com o treino em " + clash.join(", ") + ". " : "Nenhum coincide com o treino. "}<a href="#agenda">Ver na Agenda</a></span>
    </div>
  );
}

function FocusForm({ ws, current, suggested }) {
  const d = useData();
  const toast = useToast();
  const [focus, setFocus] = useState(current);
  return (
    <Card title="Foco para a próxima semana">
      <p className="muted small" style={{ margin: 0 }}>Uma só coisa, concreta. Aparece na aba Hoje durante a semana seguinte.</p>
      <form className="f" onSubmit={async e => {
        e.preventDefault();
        if (await d.save("reviews/" + ws, { weekStart: ws, focus: focus.trim(), savedAt: new Date().toISOString() })) toast("Foco salvo.");
      }}>
        <Field label="Foco" wide><input type="text" maxLength={140} value={focus} onChange={e => setFocus(e.target.value)} placeholder="ex.: não falhar o treino de pernas" /></Field>
        {suggested && suggested !== focus && <button type="button" className="btn soft small" style={{ justifySelf: "start" }} onClick={() => setFocus(suggested)}>Sugestão: {suggested}</button>}
        <div><button className="btn primary" type="submit">Salvar foco</button></div>
      </form>
    </Card>
  );
}
