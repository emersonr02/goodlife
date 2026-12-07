import { useEffect, useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useDayNutrition, useMonthTx } from "../data/hooks.js";
import { Card, Tile, Bar, Pill, Empty } from "../ui/kit.jsx";
import { Ring } from "../ui/charts.jsx";
import { WaterButtons } from "./forms.jsx";
import { TaskRow } from "./Tasks.jsx";
import { WEEKDAYS_LONG, MONTHS, todayKey, currentMonthKey, mondayOf, shiftDay, daysIn, nowHM, parseDay } from "../lib/dates.js";
import { money, num0, num1 } from "../lib/format.js";
import { budgetAmount, budgetClass, sums, fixedCats, missingFixed } from "../lib/finance.js";
import { currentAndNext } from "../lib/routine.js";
import { bucket } from "../lib/tasks.js";
import { mediaTypeLabel } from "./Library.jsx";

function useClock() {
  const [hm, setHm] = useState(nowHM());
  useEffect(() => { const t = setInterval(() => setHm(nowHM()), 30000); return () => clearInterval(t) }, []);
  return hm;
}

/** Payments falling due in the next days: fixed lines and debts with a pay day. */
export function upcomingPayments(config, debts, monthTx, today, horizon = 5) {
  const out = [];
  const day = Number(today.slice(8, 10));
  const month = today.slice(0, 7);
  const dim = daysIn(month);
  for (const b of (config && config.budget) || []) {
    if (!b.fixed || !b.payDay) continue;
    const pd = Math.min(Number(b.payDay), dim);
    const paid = monthTx.some(t => t.type === "out" && t.category === b.cat);
    if (!paid && pd >= day && pd - day <= horizon) out.push({ name: b.cat, amount: budgetAmount(b), inDays: pd - day });
    if (!paid && pd < day) out.push({ name: b.cat, amount: budgetAmount(b), inDays: pd - day });
  }
  return out.sort((a, b) => a.inDays - b.inDays);
}

export function Today({ onQuick }) {
  const d = useData();
  const hm = useClock();
  const tk = todayKey();
  const today = parseDay(tk);
  const month = currentMonthKey();
  const monthTx = useMonthTx(month);
  const nut = useDayNutrition(tk);

  const s = sums(monthTx);
  const budget = (d.config && d.config.budget) || [];
  const totalBudget = budget.reduce((a, b) => a + budgetAmount(b), 0);
  const income = s.in || ((d.config && d.config.monthlyIncome) || 0);
  const free = income - s.out - s.invest;
  const left = daysIn(month) - today.getDate() + 1;
  const fixed = fixedCats(d.config);
  const spentToday = monthTx.filter(t => t.type === "out" && t.date === tk && !fixed.has(t.category)).reduce((a, t) => a + (Number(t.amount) || 0), 0);
  const slept = d.sleep.find(x => x.date === tk);
  const woToday = d.workouts.filter(w => w.date === tk);
  const gymDays = (d.config && d.config.gymDays) || [1, 2, 3, 4, 5];
  const isGymDay = gymDays.includes(today.getDay());
  const cn = currentAndNext(d.routine, today, hm);
  const thisMon = mondayOf(today);
  const lastReview = d.reviews.find(r => r.id === shiftDay(thisMon, -7));
  const doing = d.media.filter(m => m.status === "doing");

  const tasks = useMemo(() => d.tasks.filter(t => ["overdue", "today"].includes(bucket(t, tk))).sort((a, b) => (a.due || "").localeCompare(b.due || "")), [d.tasks, tk]);
  const payments = upcomingPayments(d.config, d.debts, monthTx, tk);

  // First-days-of-the-month checklist: disappears when everything is done.
  const kickoff = [
    { done: s.in > 0, label: "Registar o salário deste mês", act: () => onQuick("income") },
    { done: missingFixed(d.config, monthTx).length === 0, label: "Lançar os gastos fixos", href: "#financas" },
    { done: d.weights.some(w => w.date.slice(0, 7) === month), label: "Registar o peso de partida do mês", act: () => onQuick("weight") },
    { done: !!(d.config && d.config.profile && d.config.profile.heightCm), label: "Preencher o perfil para as metas de calorias", href: "#ajustes" }
  ];
  const showKickoff = kickoff.some(k => !k.done) && today.getDate() <= 10;

  return (
    <>
      <div className="pagehead">
        <div><p className="muted small kicker">{WEEKDAYS_LONG[today.getDay()]}</p><h1>{today.getDate()} de {MONTHS[today.getMonth()]}</h1></div>
      </div>

      {today.getDay() === 0
        ? <div className="note"><strong>Hoje é dia de revisão semanal.</strong> <a href="#semana">Abrir a revisão</a> e escolher o foco da próxima semana.</div>
        : lastReview && lastReview.focus && <div className="note"><strong>Foco desta semana:</strong> {lastReview.focus}</div>}

      {showKickoff && (
        <Card title={"Arranque de " + MONTHS[today.getMonth()]} aside={kickoff.filter(k => k.done).length + " / " + kickoff.length} className="accent-border">
          <div className="checklist">
            {kickoff.map(k => (
              <div key={k.label} className={"check-item" + (k.done ? " done" : "")}>
                <span className="box" aria-hidden="true" />
                {k.done ? <span>{k.label}</span> : k.href ? <a href={k.href}>{k.label}</a> : <button className="linklike" onClick={k.act}>{k.label}</button>}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid">
        <Card title="Agora" aside={hm}>
          {!d.routine ? <Empty>Sem rotina definida. Cria uma em Rotina.</Empty> : (
            <>
              {cn.cur ? <div className="now"><span className="muted small num">{cn.cur.start}–{cn.cur.end}</span><span className="label">{cn.cur.label}</span></div>
                : <div className="now"><span className="label">Tempo livre</span></div>}
              {cn.next && <div className="next">A seguir, às <span className="num">{cn.next.start}</span>: {cn.next.label}</div>}
            </>
          )}
          <a href="#rotina" className="small">Ver a rotina completa</a>
        </Card>

        <Card title="Alimentação" aside={<a href="#nutricao">Diário</a>}>
          {nut.targets ? (
            <div className="ring-row">
              <Ring value={nut.eaten.kcal} max={nut.targets.kcal} label={num0(Math.max(0, nut.targets.kcal - nut.eaten.kcal))} sub={nut.eaten.kcal > nut.targets.kcal ? "kcal acima" : "kcal restantes"} size={118} />
              <div className="bars" style={{ flex: 1 }}>
                <Bar label="Proteína" right={num0(nut.eaten.protein) + " / " + nut.targets.protein + " g"} value={nut.eaten.protein} max={nut.targets.protein} tone="good" />
                <Bar label="Hidratos" right={num0(nut.eaten.carbs) + " / " + nut.targets.carbs + " g"} value={nut.eaten.carbs} max={nut.targets.carbs} tone={nut.eaten.carbs > nut.targets.carbs ? "bad" : "warn"} />
                <Bar label="Gordura" right={num0(nut.eaten.fat) + " / " + nut.targets.fat + " g"} value={nut.eaten.fat} max={nut.targets.fat} tone="accent" />
              </div>
            </div>
          ) : <Empty>Preenche o perfil em <a href="#ajustes">Ajustes</a> e regista um peso para veres a tua meta diária.</Empty>}
          <button className="btn primary" onClick={() => onQuick("meal")}>Registar refeição</button>
        </Card>
      </div>

      {(tasks.length > 0 || payments.length > 0) && (
        <Card title="Para hoje" aside={<a href="#tarefas">Tarefas</a>}>
          {payments.length > 0 && (
            <div className="list">
              {payments.map(p => (
                <div className="li" key={p.name}>
                  <div className="main">{p.name} <span className="muted small">· {p.inDays < 0 ? "em atraso" : p.inDays === 0 ? "vence hoje" : "daqui a " + p.inDays + " dia" + (p.inDays > 1 ? "s" : "")}</span></div>
                  <span className="num">{money(p.amount)}</span>
                </div>
              ))}
            </div>
          )}
          {tasks.length > 0 && <div className="list">{tasks.map(t => <TaskRow key={t.id} task={t} />)}</div>}
        </Card>
      )}

      <Card title="Hoje até agora">
        <div className="tiles">
          <Tile label="Treino" tone={woToday.length ? "good" : ""} value={<span className="v-sm">{woToday.length ? woToday.map(w => w.name).join(" + ") : isGymDay ? "Por registar" : "Descanso"}</span>}>
            {!woToday.length && isGymDay && <a href="#saude" className="small">Registar treino</a>}
          </Tile>
          <Tile label="Sono" tone={slept ? (slept.hours >= 7 ? "good" : "bad") : ""} value={<span className="v-sm">{slept ? num1(slept.hours) + " h" : "Por registar"}</span>}>
            {!slept && <button className="linklike small" onClick={() => onQuick("sleep")}>Registar sono</button>}
          </Tile>
          <Tile label="Gastos do dia (sem fixos)" tone={spentToday ? "" : "good"} value={<span className="v-sm">{spentToday ? money(spentToday) : "Nenhum até agora"}</span>} />
        </div>
        <WaterButtons date={tk} target={nut.targets && nut.targets.waterMl} />
      </Card>

      <div className="grid">
        <Card title="Dinheiro este mês" aside={"faltam " + left + " dias"}>
          <div className="tiles two">
            <Tile label="Gasto" tone="bad" value={money(s.out)} />
            <Tile label={"Sobra" + (s.in ? "" : " prevista")} tone={free >= 0 ? "good" : "bad"} value={money(free)} />
          </div>
          {totalBudget > 0 && <Bar label="Orçamento de gastos" right={money(s.out) + " / " + money(totalBudget)} value={s.out} max={totalBudget} tone={budgetClass(s.out, totalBudget)} />}
          <button className="btn" onClick={() => onQuick("expense")}>Registar gasto</button>
        </Card>
        <Card title="A decorrer" aside={<a href="#biblioteca">Biblioteca</a>}>
          {!doing.length ? <Empty>Nada a decorrer. Junta o livro, jogo ou série atual na Biblioteca.</Empty> : (
            <div className="list">{doing.slice(0, 5).map(m => <div className="li" key={m.id}><div className="main">{m.title}{m.detail && <span className="muted small"> · {m.detail}</span>}</div><Pill tone="invest">{mediaTypeLabel(m.type)}</Pill></div>)}</div>
          )}
        </Card>
      </div>
    </>
  );
}
