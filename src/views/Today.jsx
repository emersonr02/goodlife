import { useEffect, useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useDayNutrition } from "../data/hooks.js";
import { useToast } from "../ui/Toast.jsx";
import { Ico } from "../ui/icons.jsx";
import { ActionCard, DayRings, DayStrip, Ring, CountUp } from "../ui/controls.jsx";
import { WEEKDAYS_LONG, MONTHS, todayKey, mondayOf, shiftDay, nowHM, parseDay } from "../lib/dates.js";
import { money, num0, num1, numH } from "../lib/format.js";
import { blocksFor, currentAndNext } from "../lib/routine.js";
import { completion } from "../lib/tasks.js";
import { dailyRings, insights, moneyPace } from "../lib/insights.js";
import { monthForecast, paymentTx } from "../lib/forecast.js";
import { todayActions } from "../lib/today.js";
import { nextPlanDay, suggestFor } from "../lib/training.js";
import { hasActiveSession } from "./workout/WorkoutMode.jsx";
import { navigate } from "../App.jsx";

const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0) };
const dur = (a, b) => (toMin(b) - toMin(a) + 1440) % 1440;
const leftText = m => (m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min");

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t) }, []);
  return now;
}

const DKEY = "goodlife-dismissed";
function useDismissed(day) {
  const read = () => { try { const o = JSON.parse(localStorage.getItem(DKEY) || "{}"); return o.day === day ? o.ids : [] } catch (_) { return [] } };
  const [ids, setIds] = useState(read);
  useEffect(() => setIds(read()), [day]);
  const add = id => { const next = [...ids, id]; setIds(next); try { localStorage.setItem(DKEY, JSON.stringify({ day, ids: next })) } catch (_) { /* ignore */ } };
  return [ids, add];
}

function NowCard({ routine, now }) {
  const hm = nowHM();
  const blocks = blocksFor(routine, now);
  if (!blocks.length) return (
    <div className="nowcard">
      <div className="now-what"><span className="lbl">O teu dia</span><span className="what">Ainda sem rotina</span></div>
      <a className="btn soft" href="#configurar/rotina">Criar a rotina em 1 minuto</a>
    </div>
  );
  const { cur, next } = currentAndNext(routine, now, hm);
  const total = cur ? dur(cur.start, cur.end) : 0;
  const gone = cur ? dur(cur.start, hm) : 0;
  const left = cur ? Math.max(0, total - gone) : 0;
  return (
    <a className="nowcard" href="#rotina" style={{ textDecoration: "none", color: "inherit" }}>
      <DayStrip blocks={blocks} hm={hm} />
      <div className="now-line">
        <div className="now-what"><span className="lbl">Agora</span><span className="what">{cur ? cur.label : "Tempo livre"}</span></div>
        {cur && <div className="now-when"><span className="left num">{leftText(left)}</span><span className="until">até às {cur.end}</span></div>}
      </div>
      {cur && <div className="blockbar"><span style={{ width: Math.min(100, (gone / Math.max(1, total)) * 100) + "%" }} /></div>}
      {next && <div className="now-next">A seguir, às <b className="num">{next.start}</b>: {next.label}</div>}
    </a>
  );
}

function WorkoutCard({ d, today }) {
  const plan = (d.config && d.config.workoutPlan) || [];
  const gymDays = (d.config && d.config.gymDays) || [1, 2, 3, 4, 5];
  const trained = d.workouts.some(w => w.date === today);
  const dt = parseDay(today);
  if (!plan.length || trained || !gymDays.includes(dt.getDay())) return null;
  const idx = Math.max(0, nextPlanDay(plan, d.workouts));
  const day = plan[idx];
  const ups = (day.exercises || []).filter(e => suggestFor(d.workouts, e).up);
  const gym = blocksFor(d.routine, dt).find(b => b.kind === "gym");
  return (
    <div className="workout-card">
      <div className="wc-top">
        <div><div className="wc-sub">Treino de hoje{gym ? ", às " + gym.start : ""}</div><div className="wc-name">{day.name}</div></div>
        <Ico name="training" size={30} />
      </div>
      <div className="wc-ex">{(day.exercises || []).map(e => e.name).join(", ")}.</div>
      {ups.length > 0 && <div className="wc-ex"><b>Sobe a carga:</b> {ups.map(e => e.name).join(", ")}.</div>}
      <button type="button" className="btn lg" onClick={() => navigate("treinar/" + idx)}><Ico name="play" size={20} />Começar treino</button>
    </div>
  );
}

function SpendCard({ d, today, onQuick }) {
  const pace = moneyPace(d.config, d.tx, today);
  const f = monthForecast(d.config, d.tx, today);
  const can = Math.max(0, pace.dailyAllowance - pace.spentToday);
  return (
    <div className="spend tone-money">
      <div className="spend-top">
        <div><div className="lbl">Podes gastar hoje</div><div className="big num"><CountUp value={can} format={v => money(v)} /></div></div>
        <button type="button" className="btn money" onClick={() => onQuick("expense")}><Ico name="plus" size={18} />Gasto</button>
      </div>
      {pace.varBudget > 0 && (
        <div className="track"><div className={"fill " + (pace.spent > pace.varBudget ? "bad" : "money")} style={{ width: Math.min(100, (pace.spent / pace.varBudget) * 100) + "%" }} /></div>
      )}
      <p className="spend-meta">
        {pace.varBudget > 0 ? <>Gastaste {money(pace.spent)} de {money(pace.varBudget)} em gastos variáveis. </> : null}
        {f.incomeExpected > 0 && (f.status === "over"
          ? <>A este ritmo o mês fecha <b className="bad-text">{money(f.free)}</b>.</>
          : <>Previsão para o fim do mês: sobram <b>{money(f.free)}</b>{f.savingsTarget ? " antes da poupança de " + money(f.savingsTarget) : ""}.</>)}
      </p>
    </div>
  );
}

function FoodMini({ nut, onQuick }) {
  const t = nut.targets;
  if (!t) return (
    <div className="food-mini tone-food"><p className="ink2">Com o teu perfil a app calcula as calorias e a proteína de cada dia.</p><a className="btn soft" href="#configurar/tu,corpo,comida">Calcular as minhas metas</a></div>
  );
  const left = t.kcal - nut.eaten.kcal;
  return (
    <button type="button" className="food-mini tone-food" onClick={() => onQuick("meal")} style={{ border: 0, textAlign: "left", color: "inherit", font: "inherit", cursor: "pointer" }}>
      <div className="fm-top">
        <Ring value={nut.eaten.kcal / t.kcal} tone="food" over={left < -100} size={86} stroke={10}>
          <span style={{ textAlign: "center", lineHeight: 1.1 }}><b className="num" style={{ fontSize: 17, fontWeight: 800 }}>{num0(Math.abs(left))}</b><br /><span className="tiny muted">{left < 0 ? "a mais" : "kcal"}</span></span>
        </Ring>
        <div className="fm-nums">
          <div className="fm-row"><div className="bar-top"><span>Proteína</span><span className="num">{num0(nut.eaten.protein)} / {t.protein} g</span></div><div className="track"><div className="fill food" style={{ width: Math.min(100, (nut.eaten.protein / t.protein) * 100) + "%" }} /></div></div>
          <div className="fm-row"><div className="bar-top"><span>Água</span><span className="num">{num1(nut.waterMl / 1000)} / {num1(t.waterMl / 1000)} L</span></div><div className="track"><div className="fill sleep" style={{ width: Math.min(100, (nut.waterMl / t.waterMl) * 100) + "%" }} /></div></div>
        </div>
      </div>
      <span className="small ink2">{nut.entries.length ? "Toca para registar a próxima refeição." : "Ainda nada registado hoje. Toca para começar."}</span>
    </button>
  );
}

export function Today({ onQuick, account }) {
  const d = useData();
  const toast = useToast();
  const now = useClock();
  const tk = todayKey();
  const dt = parseDay(tk);
  const nut = useDayNutrition(tk);
  const [dismissed, dismiss] = useDismissed(tk);
  const [busy, setBusy] = useState(null);
  const cfg = d.config || {};
  const name = cfg.profile && cfg.profile.name;

  const rings = useMemo(() => dailyRings({ ...d, tx: d.tx }, tk), [d.config, d.tx, d.workouts, d.weights, d.sleep, d.foodLog, tk]);
  const actions = useMemo(() => todayActions(d, now, { max: 6, dismissed }).filter(a => a.id !== "workout"), [d.config, d.tx, d.debts, d.sleep, d.weights, d.workouts, d.tasks, d.foodLog, d.reviews, d.routine, now, dismissed]);
  const notes = useMemo(() => insights({ config: d.config, tx: d.tx, sleep: d.sleep, workouts: d.workouts, weights: d.weights, foodLog: d.foodLog }, tk).slice(0, 4), [d.config, d.tx, d.sleep, d.workouts, d.weights, d.foodLog, tk]);
  const lastReview = d.reviews.find(r => r.id === shiftDay(mondayOf(dt), -7)) || d.reviews.find(r => r.id === mondayOf(dt));
  const resume = hasActiveSession(d.user && d.user.uid);

  async function act(a) {
    const x = a.do || {};
    if (x.type === "pay") {
      setBusy(a.id);
      const id = await d.add("transactions", paymentTx(x.due, tk));
      setBusy(null);
      if (id) toast(x.due.cat + ": " + money(x.due.amount) + " registado.");
    } else if (x.type === "income") {
      setBusy(a.id);
      const id = await d.add("transactions", { type: "in", date: tk, month: tk.slice(0, 7), category: x.category, amount: x.amount, note: "" });
      setBusy(null);
      if (id) toast("Salário de " + money(x.amount) + " registado.");
    } else if (x.type === "sleep") {
      if (x.hours) { if (await d.save("sleep/" + tk, { date: tk, month: tk.slice(0, 7), hours: x.hours })) toast("Sono registado: " + numH(x.hours) + " h. Toca em Sono para corrigir.") }
      else onQuick("sleep");
    } else if (x.type === "weight") onQuick("weight");
    else if (x.type === "workout") navigate("treinar/" + x.planDay);
    else if (x.type === "task-done") {
      const t = d.tasks.find(y => y.id === x.id);
      if (t && await d.patch("tasks/" + t.id, completion(t, tk))) toast("Tarefa feita.");
    } else if (x.type === "tasks") navigate("tarefas");
    else if (x.type === "food" || x.type === "protein") onQuick("meal");
    else if (x.type === "review") navigate("semana");
  }

  function pickRing(r) {
    if (r.id === "train") navigate(rings[0].value >= 1 ? "saude" : "treinar");
    else if (r.id === "food") onQuick("meal");
    else if (r.id === "money") onQuick("expense");
    else onQuick("sleep");
  }

  return (
    <div className="today">
      <div className="today-head">
        <div className="th-date">
          <div>
            <span className="wd">{WEEKDAYS_LONG[dt.getDay()]}{name ? ", " + name : ""}</span>
            <h1>{dt.getDate()} {MONTHS[dt.getMonth()]}</h1>
          </div>
        </div>
        {lastReview && lastReview.focus && <p className="th-focus">Foco da semana: <b>{lastReview.focus}</b></p>}
      </div>

      {!cfg.setupVersion && (
        <div className="setup-invite">
          <h2>Configura a GoodLife à tua medida</h2>
          <p>Umas perguntas rápidas sobre o corpo, o treino, o dinheiro e a rotina. A app recalcula metas, plano e orçamento. O que já tens fica pré-preenchido.</p>
          <a className="btn" href="#configurar">Começar</a>
        </div>
      )}

      {resume && <a className="resume" href="#treinar"><span><Ico name="training" size={20} /> Treino a decorrer</span><span>Continuar</span></a>}

      <NowCard routine={d.routine} now={now} />
      <DayRings rings={rings} onPick={pickRing} />

      <div className="today-cols">
        <div className="today" style={{ gap: 14 }}>
          {actions.length > 0 && (
            <>
              <div className="sec-title"><h2>Para fazer</h2></div>
              <div className="actions">
                {actions.map(a => <ActionCard key={a.id} a={a} busy={busy === a.id} onDo={act} onDismiss={x => dismiss(x.id)} />)}
              </div>
            </>
          )}
          <WorkoutCard d={d} today={tk} />
          {notes.length > 0 && (
            <>
              <div className="sec-title"><h2>Observações</h2></div>
              <div className="insights">
                {notes.map(n => (
                  <a key={n.id} className={"insight " + n.tone} href={"#" + (n.hash || "hoje")}>
                    <span className="dot" aria-hidden="true" />
                    <span><b>{n.title}</b><span>{n.text}</span></span>
                  </a>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="today" style={{ gap: 14 }}>
          <SpendCard d={d} today={tk} onQuick={onQuick} />
          <FoodMini nut={nut} onQuick={onQuick} />
        </div>
      </div>
    </div>
  );
}
