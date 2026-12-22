import { gymOff } from "../lib/routineMoves.js";
import { MealShadow } from "../ui/MealShadow.jsx";
import { ClashResolver } from "../ui/ClashResolver.jsx";
import { WorkButton } from "../ui/WorkTimes.jsx";
import { YesterdayReview } from "../ui/YesterdayReview.jsx";
import { CoachNotice } from "../ui/CoachCard.jsx";
import { DeadlinesMini } from "./Deadlines.jsx";
import { LifeMini } from "./Life.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useDayNutrition } from "../data/hooks.js";
import { useToast } from "../ui/Toast.jsx";
import { Ico } from "../ui/icons.jsx";
import { ActionCard, DayRings, Ring, CountUp } from "../ui/controls.jsx";
import { WEEKDAYS_LONG, MONTHS, todayKey, mondayOf, shiftDay, nowHM, parseDay, moneyCycle } from "../lib/dates.js";
import { money, num0, num1, numH } from "../lib/format.js";
import { blocksFor, currentAndNext } from "../lib/routine.js";
import { completion } from "../lib/tasks.js";
import { dailyRings, insights, moneyPace } from "../lib/insights.js";
import { monthForecast, paymentTx } from "../lib/forecast.js";
import { todayActions } from "../lib/today.js";
import { dayAgenda } from "../lib/agenda.js";
import { closingTime } from "../lib/closeDay.js";
import { cycleWeek } from "../lib/training.js";
import { detectSubscriptions, renewingSoon } from "../lib/subscriptions.js";
import { upcoming } from "../lib/study.js";
import { monthlyReport } from "../lib/report.js";
import { closeLastCycle } from "../lib/accounts.js";
import { dueCards, languagesOf, ofLang, streak } from "../lib/language.js";
import { routineEnding } from "../lib/routine.js";
import { useDetected, settleDetected } from "../native/bankWatch.js";
import { rankCategories } from "../lib/quickLog.js";
import { guessCategory } from "../lib/bankCsv.js";
import { fmtShort } from "../lib/dates.js";
import { closingDay } from "./CloseDay.jsx";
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

/** The day's blocks and fixed commitments as a row of chips; the current one is filled. */
function RoutineChips({ blocks, marks, cur, hm }) {
  const ref = useRef(null);
  const items = [
    ...blocks.filter(b => b.kind !== "sleep").map(b => ({ key: "b" + b.start + b.label, label: b.label, start: b.start, kind: b.kind, on: cur && cur.start === b.start && cur.label === b.label })),
    ...(marks || []).map(m => ({ key: "m" + m.id, label: m.title, start: m.start, kind: "mark", on: false }))
  ].sort((a, b) => a.start.localeCompare(b.start));
  // the current block (or the next one) scrolled into view
  useEffect(() => {
    const el = ref.current && (ref.current.querySelector(".on") || [...ref.current.children].find(c => c.dataset.start >= hm));
    if (el && ref.current.scrollTo) ref.current.scrollTo({ left: Math.max(0, el.offsetLeft - 16) });
  }, [hm, items.length]);
  if (!items.length) return null;
  return (
    <div className="rt-chips" ref={ref} role="list" aria-label="Blocos de hoje">
      {items.map(i => (
        <a key={i.key} role="listitem" href="#rotina" data-start={i.start} className={"rt-chip k-" + i.kind + (i.on ? " on" : "") + (i.start < hm && !i.on ? " past" : "")} aria-current={i.on ? "true" : undefined}>
          <span className="rc-l">{i.label}</span><span className="rc-t num">{i.start}</span>
        </a>
      ))}
    </div>
  );
}

function NowCard({ routine, now, marks }) {
  const hm = nowHM();
  const blocks = blocksFor(routine, now);
  if (!blocks.length) return (
    <div className="nowcard">
      <div className="now-what"><span className="lbl">O seu dia</span><span className="what">Ainda sem rotina</span></div>
      <a className="btn soft" href="#configurar/rotina">Criar a rotina em 1 minuto</a>
    </div>
  );
  const { cur, next } = currentAndNext(routine, now, hm);
  const total = cur ? dur(cur.start, cur.end) : 0;
  const gone = cur ? dur(cur.start, hm) : 0;
  const left = cur ? Math.max(0, total - gone) : 0;
  return (
    <div className="nowcard">
    <div className="now-head"><h2>Rotina</h2><span className="muted small num">Agora, {hm}</span></div>
    <RoutineChips blocks={blocks} marks={marks} cur={cur} hm={hm} />
    <a className="nowcard-link" href="#rotina" style={{ textDecoration: "none", color: "inherit" }}>
      <div className="now-line">
        <div className="now-what"><span className="lbl">Agora</span><span className="what">{cur ? cur.label : "Tempo livre"}</span></div>
        {cur && <div className="now-when"><span className="left num">{leftText(left)}</span><span className="until">até as {cur.end}</span></div>}
      </div>
      {cur && <div className="blockbar"><span style={{ width: Math.min(100, (gone / Math.max(1, total)) * 100) + "%" }} /></div>}
      {next && <div className="now-next">Depois, às <b className="num">{next.start}</b>: {next.label}</div>}
    </a>
    <WorkButton routine={routine} />
    </div>
  );
}

function WorkoutCard({ d, today }) {
  const plan = (d.config && d.config.workoutPlan) || [];
  const gymDays = (d.config && d.config.gymDays) || [1, 2, 3, 4, 5];
  const trained = d.workouts.some(w => w.date === today);
  const dt = parseDay(today);
  if (!plan.length || trained || !gymDays.includes(dt.getDay()) || gymOff(d.routine, dt) || new Date().getHours() >= 22) return null;
  const idx = Math.max(0, nextPlanDay(plan, d.workouts));
  const day = plan[idx];
  const ups = (day.exercises || []).filter(e => suggestFor(d.workouts, e).up);
  const gym = blocksFor(d.routine, dt).find(b => b.kind === "gym");
  return (
    <div className="workout-card">
      <div className="wc-top">
        <div><div className="wc-sub">Treino de hoje{gym ? ", às " + gym.start : ""}{(() => { const w = cycleWeek(d.config, today); return w.on && w.type !== "volume" ? ". " + w.name : "" })()}</div><div className="wc-name">{day.name}</div></div>
        <Ico name="training" size={30} />
      </div>
      <div className="wc-ex">{(day.exercises || []).map(e => e.name).join(", ")}.</div>
      {ups.length > 0 && <div className="wc-ex"><b>Suba a carga:</b> {ups.map(e => e.name).join(", ")}.</div>}
      <button type="button" className="btn lg" onClick={() => navigate("treinar/" + idx)}><Ico name="play" size={20} />Começar treino</button>
    </div>
  );
}

/** Comida and Dinheiro side by side: how much of today's share is used; a tap registers more. */
function MiniPair({ d, today, nut, onQuick }) {
  const pace = moneyPace(d.config, d.tx, today);
  const f = monthForecast(d.config, d.tx, today, d.debts);
  const t = nut.targets;
  const kcalPct = t ? nut.eaten.kcal / t.kcal : 0;
  const moneyPct = pace.dailyAllowance > 0 ? pace.spentToday / pace.dailyAllowance : 0;
  return (
    <>
      <div className="mini-pair">
        {t ? (
          <button type="button" className="mini-tile tone-food" onClick={() => onQuick("meal")}>
            <span className="mt-head"><Ico name="food" size={18} />Comida</span>
            <span className="mt-val"><b className="num">{num0(nut.eaten.kcal)}</b> <span className="muted">de {num0(t.kcal)} kcal</span></span>
            <span className="track"><span className={"fill " + (kcalPct > 1.05 ? "bad" : "food")} style={{ width: Math.min(100, kcalPct * 100) + "%" }} /></span>
            <span className="mt-sub num">Proteína {num0(nut.eaten.protein)}/{t.protein} g, água {num1(nut.waterMl / 1000)}/{num1(t.waterMl / 1000)} L</span>
          </button>
        ) : (
          <a className="mini-tile tone-food" href="#configurar/tu,corpo,comida"><span className="mt-head"><Ico name="food" size={18} />Comida</span><span className="mt-sub">Responda ao perfil para ter as metas do dia.</span></a>
        )}
        <button type="button" className="mini-tile tone-money" onClick={() => onQuick("expense")}>
          <span className="mt-head"><Ico name="money" size={18} />Dinheiro</span>
          <span className="mt-val"><b className="num">{money(pace.spentToday)}</b> <span className="muted">de {money(pace.dailyAllowance)} hoje</span></span>
          <span className="track"><span className={"fill " + (moneyPct > 1 ? "bad" : "money")} style={{ width: Math.min(100, moneyPct * 100) + "%" }} /></span>
          <span className="mt-sub num">Livre hoje {money(Math.max(0, pace.dailyAllowance - pace.spentToday))}</span>
        </button>
      </div>
      {f.incomeExpected > 0 && (
        <p className="spend-meta mini-note">
          {pace.varBudget > 0 ? <>Gastou {money(pace.spent)} de {money(pace.varBudget)} em gastos variáveis. </> : null}
          {f.status === "over"
            ? <>A este ritmo {f.cycle && f.cycle.salary ? "chega ao salário com" : "o mês fecha"} <b className="bad-text">{money(f.free)}</b>.</>
            : <>{f.cycle && f.cycle.salary ? "Até o próximo salário (" + fmtShort(shiftDay(f.cycle.end, 1)) + ")" : "Previsão para o fim do mês"}: sobram <b>{money(f.free)}</b>{f.savingsTarget ? " antes da poupança de " + money(f.savingsTarget) : ""}.</>}
        </p>
      )}
    </>
  );
}

export function SpendCard({ d, today, onQuick }) {
  const pace = moneyPace(d.config, d.tx, today);
  const f = monthForecast(d.config, d.tx, today, d.debts);
  const can = Math.max(0, pace.dailyAllowance - pace.spentToday);
  return (
    <div className="spend tone-money">
      <div className="spend-top">
        <div><div className="lbl">Disponível hoje</div><div className="big num"><CountUp value={can} format={v => money(v)} /></div></div>
        <button type="button" className="btn money" onClick={() => onQuick("expense")}><Ico name="plus" size={18} />Gasto</button>
      </div>
      {pace.varBudget > 0 && (
        <div className="track"><div className={"fill " + (pace.spent > pace.varBudget ? "bad" : "money")} style={{ width: Math.min(100, (pace.spent / pace.varBudget) * 100) + "%" }} /></div>
      )}
      <p className="spend-meta">
        {pace.varBudget > 0 ? <>Gastou {money(pace.spent)} de {money(pace.varBudget)} em gastos variáveis. </> : null}
        {f.incomeExpected > 0 && (f.status === "over"
          ? <>A este ritmo {f.cycle && f.cycle.salary ? "chega ao salário com" : "o mês fecha"} <b className="bad-text">{money(f.free)}</b>.</>
          : <>{f.cycle && f.cycle.salary ? "Até o próximo salário (" + fmtShort(shiftDay(f.cycle.end, 1)) + ")" : "Previsão para o fim do mês"}: sobram <b>{money(f.free)}</b>{f.savingsTarget ? " antes da poupança de " + money(f.savingsTarget) : ""}.</>)}
      </p>
    </div>
  );
}

export function FoodMini({ nut, onQuick }) {
  const t = nut.targets;
  if (!t) return (
    <div className="food-mini tone-food"><p className="ink2">Com o seu perfil o app calcula as calorias e a proteína de cada dia.</p><a className="btn soft" href="#configurar/tu,corpo,comida">Calcular as minhas metas</a></div>
  );
  const left = t.kcal - nut.eaten.kcal;
  return (
    <button type="button" className="food-mini tone-food" onClick={() => onQuick("meal")} style={{ border: 0, textAlign: "left", color: "inherit", font: "inherit", cursor: "pointer" }}>
      <div className="fm-top">
        <Ring value={nut.eaten.kcal / t.kcal} tone="food" over={left < -100} size={86} stroke={10}>
          <span style={{ textAlign: "center", lineHeight: 1.1 }}>{nut.entries.length
            ? <><b className="num" style={{ fontSize: 17, fontWeight: 800 }}>{num0(Math.abs(left))}</b><br /><span className="tiny muted">{left < 0 ? "kcal a mais" : "kcal livres"}</span></>
            : <><b className="num" style={{ fontSize: 17, fontWeight: 800 }}>0</b><br /><span className="tiny muted">de {num0(t.kcal)}</span></>}</span>
        </Ring>
        <div className="fm-nums">
          <div className="fm-row"><div className="bar-top"><span>Proteína</span><span className="num">{num0(nut.eaten.protein)} / {t.protein} g</span></div><div className="track"><div className="fill food" style={{ width: Math.min(100, (nut.eaten.protein / t.protein) * 100) + "%" }} /></div></div>
          <div className="fm-row"><div className="bar-top"><span>Água</span><span className="num">{num1(nut.waterMl / 1000)} / {num1(t.waterMl / 1000)} L</span></div><div className="track"><div className="fill sleep" style={{ width: Math.min(100, (nut.waterMl / t.waterMl) * 100) + "%" }} /></div></div>
        </div>
      </div>
      <span className="small ink2">{nut.entries.length ? "Toque para registrar a próxima refeição." : "Ainda nada registrado hoje. Toque para começar."}</span>
    </button>
  );
}

/** Today's commitments (calendar events and tasks with a time), in order. */
function AgendaList({ agenda, hm }) {
  const hard = agenda.items.filter(i => i.hard);
  if (!hard.length && !agenda.allDay.length) return null;
  const cur = toMin(hm);
  return (
    <>
      <div className="sec-title"><h2>Agenda de hoje</h2><a href="#agenda">Semana</a></div>
      <div className="agenda">
        {agenda.allDay.length > 0 && <div className="ag-allday">{agenda.allDay.map(e => <span key={e.id} className="pill">{e.title}</span>)}</div>}
        {hard.map(i => {
          const past = i.endMin <= cur;
          const isNow = i.startMin <= cur && cur < i.endMin;
          return (
            <div key={i.kind + i.id} className={"ag-row" + (isNow ? " now" : "") + (past ? " past" : "")}>
              <span className="t num">{i.start}<span>{isNow ? "agora" : "até " + i.end}</span></span>
              <span className="ttl">{i.title}<span>{[i.location, i.kind === "task" ? "Tarefa" : i.sourceId === "goodlife" ? "" : i.calendar || i.sourceName].filter(Boolean).join(", ")}</span></span>
              <span className="src"><Ico name={i.kind === "task" ? "tasks" : "event"} size={18} /></span>
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Action cards from the agenda: clashes with the plan, and where to fit today's tasks. */
function agendaActions(agenda, dismissed) {
  const out = [];
  // Work overlaps are left out: meetings during work hours are normal. The gym and bedtime are
  // the parts of the plan a commitment quietly pushes out.
  for (const c of agenda.clashes.filter(x => x.kind === "gym" || x.kind === "sleep")) {
    const id = "clash-" + c.item.id + "-" + c.block.start;
    if (dismissed.includes(id)) continue;
    out.push(c.kind === "gym" ? {
      id, kind: "clash", title: c.item.title + " coincide com o treino",
      detail: c.move ? "Escolha onde fica cada um, ou salta o treino hoje." : "Hoje não há outro espaço livre para o treino.",
      cta: "Resolver", do: { type: "resolve", clash: c }
    } : {
      id, kind: "clash", title: c.item.title + " acaba depois da hora de deitar",
      detail: "Se deita às " + c.block.start + ". Amanhã acorda à hora de sempre?", cta: "Agenda", do: { type: "agenda" }
    });
  }
  for (const p of agenda.proposals.slice(0, 2)) {
    const id = "slot-" + p.task.id;
    if (dismissed.includes(id)) continue;
    out.push({ id, kind: "slot", title: p.task.title, detail: "Encaixa das " + p.start + " às " + p.end, cta: "Pôr às " + p.start, do: { type: "slot", p } });
  }
  return out;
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
  const [showAll, setShowAll] = useState(false);
  const detected = useDetected();
  const [setupLater, setSetupLater] = useState(() => { try { return (localStorage.getItem("goodlife-setup-later") || "") > todayKey() } catch (_) { return false } });
  const cfg = d.config || {};
  const name = cfg.profile && cfg.profile.name;

  const rings = useMemo(() => dailyRings({ ...d, tx: d.tx }, tk), [d.config, d.tx, d.workouts, d.weights, d.sleep, d.foodLog, tk]);
  const actions = useMemo(() => todayActions(d, now, { max: 6, dismissed }).filter(a => a.id !== "workout"), [d.config, d.tx, d.debts, d.sleep, d.weights, d.workouts, d.tasks, d.foodLog, d.reviews, d.routine, now, dismissed]);
  const notes = useMemo(() => insights({ config: d.config, tx: d.tx, sleep: d.sleep, workouts: d.workouts, weights: d.weights, foodLog: d.foodLog }, tk).slice(0, 4), [d.config, d.tx, d.sleep, d.workouts, d.weights, d.foodLog, tk]);
  const lastReview = d.reviews.find(r => r.id === shiftDay(mondayOf(dt), -7)) || d.reviews.find(r => r.id === mondayOf(dt));
  const resume = hasActiveSession(d.user && d.user.uid);
  const agenda = useMemo(() => dayAgenda({ routine: d.routine, events: d.events, tasks: d.tasks, config: cfg }, tk, now), [d.routine, d.events, d.tasks, tk, now]);
  const marks = agenda.items.filter(i => i.hard);
  const agActions = agendaActions(agenda, dismissed);
  // Payments seen in bank notifications: one tap to record, with the category guessed.
  for (const p of detected) {
    const cats = p.type === "out" ? ((d.config && d.config.budget) || []).map(b => b.cat) : ["Salário"];
    const cat = guessCategory(p.merchant, cats) || rankCategories(d.tx, d.config, { note: p.merchant, amount: p.amount, date: p.date, type: p.type })[0] || cats[0];
    agActions.unshift({ id: "bank-" + p.id, kind: p.type === "in" ? "income" : "pay", title: (p.type === "in" ? "Recebeu " : "Gastou ") + money(p.amount) + (p.merchant ? (p.type === "in" ? " de " : " em ") + p.merchant : ""),
      detail: (p.app ? p.app + ", " : "") + (p.date === tk ? "hoje" : fmtShort(p.date)) + (cat ? ". Fica em " + cat + "." : ""), cta: "Salvar", do: { type: "bank", p, cat } });
  }
  // A subscription renewing in the next two days: time to cancel it if it is not used.
  for (const sb of renewingSoon(detectSubscriptions(d.tx, d.config, tk), tk)) {
    const id = "sub-" + sb.key + "-" + sb.next;
    if (dismissed.includes(id)) continue;
    agActions.push({ id, kind: "pay", title: sb.name + " renova " + (sb.next === tk ? "hoje" : sb.next === shiftDay(tk, 1) ? "amanhã" : "a " + fmtShort(sb.next)), detail: money(sb.amount) + (sb.period === "anual" ? " por ano" : sb.period === "semanal" ? " por semana" : " por mês") + ". Ainda a usa?", cta: "Ver", do: { type: "nav", to: "financas" } });
  }
  // Study work due in the next three days (or late): one tap to mark it delivered.
  for (const it of upcoming(d.studyItems, tk, 3)) {
    const id = "study-" + it.id + "-" + tk;
    if (dismissed.includes(id)) continue;
    const subj = (d.subjects || []).find(s => s.id === it.subjectId);
    const test = it.kind === "prova";
    const day = it.daysLeft < 0 ? "estava para " + fmtShort(it.due) : it.daysLeft === 0 ? "hoje" : it.daysLeft === 1 ? "amanhã" : "a " + fmtShort(it.due);
    agActions.push({ id, kind: it.daysLeft < 0 ? "studyLate" : "study", title: (test ? "Prova " : "Entrega ") + day + ": " + it.title,
      detail: [subj && (subj.code || subj.name), it.time && "às " + it.time, it.myPart && "a sua parte: " + it.myPart].filter(Boolean).join(", ") || "Em Estudos tem os materiais.",
      cta: test ? "Ver" : "Entregue", do: test ? { type: "nav", to: "estudos" } : { type: "studyDone", it } });
  }
  // Words to review, per language being learned.
  for (const lg of languagesOf(d.config)) {
    const cs = ofLang(d.cards, lg.id, d.config);
    const due = dueCards(cs, tk).length;
    const id = "words-" + lg.id + "-" + tk;
    if (!due || dismissed.includes(id)) continue;
    const sk = streak(ofLang(d.langSessions, lg.id, d.config), tk);
    agActions.push({ id, kind: "word", title: due + (due === 1 ? " palavra" : " palavras") + " de " + lg.name.toLowerCase() + " para rever",
      detail: "Cerca de " + Math.max(1, Math.round(due * 8 / 60)) + " min." + (sk.days && !sk.today ? " Mantenha os " + sk.days + " dias seguidos." : ""),
      cta: "Revisar", do: { type: "lang", id: lg.id } });
  }
  // A new money cycle: what the last one left, to the reserve or covered from it.
  const closing = closeLastCycle(d.config, d.tx, tk);
  if (closing && !dismissed.includes("carry-" + closing.cycle.start)) {
    const plus = closing.result > 0;
    agActions.push({ id: "carry-" + closing.cycle.start, kind: plus ? "review" : "alert",
      title: plus ? "O mês passado sobrou " + money(closing.result) : "O mês passado ficou " + money(-closing.result) + " abaixo",
      detail: plus ? "Passa para a reserva (" + closing.asset + ") ou fica na conta para este mês." : closing.cover > 0 ? "Pode tapar com a reserva, que tem " + money(closing.reserve) + "." : "A reserva está vazia: o défice fica na conta.",
      cta: plus ? "Passar para a reserva" : closing.cover > 0 ? "Tirar " + money(closing.cover) + " da reserva" : "Ver",
      do: plus ? { type: "carry", amount: closing.result, asset: closing.asset, date: closing.cycle.end } : closing.cover > 0 ? { type: "carry", amount: closing.cover, asset: closing.asset, withdraw: true, date: closing.cycle.end } : { type: "nav", to: "financas" } });
  }
  // A new money cycle: last month's report is ready (first five days).
  const cyc = moneyCycle(d.config, tk);
  if (cyc.day <= 5 && !dismissed.includes("report-" + cyc.start) && (d.tx.length || d.workouts.length)) {
    const rep = monthlyReport(d, tk, 1);
    if (!rep.empty) agActions.push({ id: "report-" + cyc.start, kind: "review", title: "O relatório de " + rep.name + " está pronto",
      detail: [rep.highlights[0], rep.watch[0]].filter(Boolean).join(" ") || "Veja como correu o mês.", cta: "Ver", do: { type: "nav", to: "relatorio" } });
  }
  // A routine period about to end (or over) with nothing after it.
  const ending = routineEnding(d.routine, tk);
  if (ending && !dismissed.includes("routine-end"))
    agActions.push({ id: "routine-end", kind: "review", title: ending.ended ? "A rotina " + ending.name + " terminou a " + fmtShort(ending.until) : ending.daysLeft === 0 ? "A rotina " + ending.name + " acaba hoje" : "A rotina " + ending.name + " acaba a " + fmtShort(ending.until),
      detail: ending.ended ? "O app continua a usá-la. Diga como são os seus dias agora." : "Prepare já a rotina seguinte, para o plano não ficar desatualizado.", cta: "Atualizar", do: { type: "routine" } });
  // At night, closing the day comes first.
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const cday = closingDay(now);
  if ((nowMin >= closingTime(d.routine, now) || now.getHours() < 4) && !d.closures.some(c => c.date === cday) && !dismissed.includes("close-" + cday))
    agActions.unshift({ id: "close-" + cday, kind: "review", title: "Fechar o dia", detail: "Confirme o treino, os gastos e a comida num toque.", cta: "Fechar", do: { type: "close" } });

  async function moveBlock(c) {
    if (c.kind !== "gym") { dismiss("clash-" + c.item.id + "-" + c.block.start); return }
    const doc = d.routine || {};
    const keep = Object.fromEntries(Object.entries(doc.overrides || {}).filter(([k]) => k >= shiftDay(tk, -1)));
    const prev = (keep[tk] || []).find(m => m.label === c.block.label);
    const moves = (keep[tk] || []).filter(m => m !== prev);
    const move = { label: c.block.label, start: prev ? prev.start : c.block.start, to: c.move ? { start: c.move.start, end: c.move.end } : null };
    if (await d.patch("config/routine", { overrides: { ...keep, [tk]: [...moves, move] } }))
      toast(c.move ? c.block.label + " passa para as " + c.move.start + " só hoje." : c.block.label + " fica para outro dia.");
  }

  const [resolve, setResolve] = useState(null);
  const allActions = [...agActions, ...actions];
  async function act(a) {
    const x = a.do || {};
    if (x.type === "move") { setBusy(a.id); await moveBlock(x.clash); setBusy(null); return }
    if (x.type === "resolve") { setResolve(x.clash); return }
    if (x.type === "agenda") { navigate("agenda"); return }
    if (x.type === "close") { navigate("fechar"); return }
    if (x.type === "nav") { navigate(x.to); return }
    if (x.type === "carry") {
      // dated on the last day of that cycle, so the month closes at zero and the card goes away
      const ok = await d.add("transactions", { type: "invest", date: x.date, month: x.date.slice(0, 7), category: x.asset, amount: x.amount, note: x.withdraw ? "a tapar o mês passado" : "sobra do mês passado", ...(x.withdraw ? { withdraw: true } : {}), createdAt: new Date().toISOString() });
      if (ok) toast(x.withdraw ? money(x.amount) + " tirados da reserva." : money(x.amount) + " passados para a reserva.");
      return;
    }
    if (x.type === "lang") { try { localStorage.setItem("goodlife-lang", x.id) } catch {} navigate("idiomas"); return }
    if (x.type === "studyDone") { if (await d.patch("studyItems/" + x.it.id, { status: "done" })) toast("Entregue: " + x.it.title + "."); return }
    if (x.type === "bank") {
      if (!x.cat) { navigate("financas"); return }
      setBusy(a.id);
      const t = { type: x.p.type, date: x.p.date, month: x.p.date.slice(0, 7), category: x.cat, amount: x.p.amount, note: x.p.merchant || "", source: "notificação" };
      const debt = t.type === "out" ? (d.debts || []).find(z => !z.closed && z.category === x.cat) : null;
      if (debt) t.debtId = debt.id;
      const ok = await d.add("transactions", t);
      setBusy(null);
      if (ok) { settleDetected(x.p.id); toast(money(t.amount) + " em " + x.cat + " salvo.") }
      return;
    }
    if (x.type === "routine") { navigate("configurar/rotina"); return }
    if (x.type === "slot") {
      setBusy(a.id);
      const ok = await d.patch("tasks/" + x.p.task.id, { time: x.p.start, minutes: Number(x.p.task.minutes) || 30, due: tk });
      setBusy(null);
      if (ok) toast(x.p.task.title + " marcada para as " + x.p.start + ".");
      return;
    }
    if (x.type === "pay") {
      setBusy(a.id);
      const id = await d.add("transactions", paymentTx(x.due, tk));
      setBusy(null);
      if (id) toast(x.due.cat + ": " + money(x.due.amount) + " registrado.");
    } else if (x.type === "income") {
      setBusy(a.id);
      const id = await d.add("transactions", { type: "in", date: tk, month: tk.slice(0, 7), category: x.category, amount: x.amount, note: "" });
      setBusy(null);
      if (id) toast("Salário de " + money(x.amount) + " registrado.");
    } else if (x.type === "sleep") {
      if (x.hours) { if (await d.save("sleep/" + tk, { date: tk, month: tk.slice(0, 7), hours: x.hours, source: "rotina" })) toast("Sono registrado: " + numH(x.hours) + " h. Toque em Sono para corrigir.") }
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
      <section className="today-hero">
      <div className="today-head">
        <div className="th-date">
          <div>
            <span className="wd">{WEEKDAYS_LONG[dt.getDay()]}{name ? ", " + name : ""}</span>
            <h1>{dt.getDate()} {MONTHS[dt.getMonth()]}</h1>
          </div>
        </div>
        {allActions.length > 0 && <p className="th-pending"><b className="num">{allActions.length}</b> {allActions.length === 1 ? "pendência para agora" : "pendências para agora"}</p>}
        {lastReview && lastReview.focus && <p className="th-focus">Foco da semana: <b>{lastReview.focus}</b></p>}
      </div>
      <DayRings rings={rings} onPick={pickRing} />
      </section>

      {!cfg.setupVersion && !setupLater && (
        <div className="setup-invite">
          <h2>{cfg.profile ? "Configure a Avida à sua medida" : "Falta o seu perfil"}</h2>
          <p>{cfg.profile ? "Umas perguntas rápidas sobre o corpo, o treino, o dinheiro e a rotina. O que já tem fica pré-preenchido." : "Sem ele o app não calcula as calorias nem a proteína de cada dia. São 4 perguntas; o resto pode ficar para depois."}</p>
          <div className="inline-form">
            <a className="btn" href={cfg.profile ? "#configurar" : "#configurar/tu,corpo,comida"}>{cfg.profile ? "Começar" : "Responder agora"}</a>
            <button type="button" className="btn ghost invite-later" onClick={() => { try { localStorage.setItem("goodlife-setup-later", shiftDay(tk, 7)) } catch (_) { /* ignore */ } setSetupLater(true) }}>Daqui a uma semana</button>
          </div>
        </div>
      )}

      {resume && <a className="resume" href="#treinar"><span><Ico name="training" size={20} /> Treino em andamento</span><span>Continuar</span></a>}

      <NowCard routine={d.routine} now={now} marks={marks} />

      <div className="today-cols">
        <div className="today" style={{ gap: 14 }}>
          <YesterdayReview />
          <CoachNotice />
          {allActions.length > 0 && (
            <div className="o1 stack">
              <div className="sec-title"><h2>Para resolver</h2></div>
              <div className="actions">
                {(showAll ? allActions : allActions.slice(0, 3)).map(a => <ActionCard key={a.id} a={a} busy={busy === a.id} onDo={act} onDismiss={x => (x.id.startsWith("bank-") ? settleDetected(x.id.slice(5)) : dismiss(x.id))} />)}
              </div>
              {allActions.length > 3 && <button type="button" className="btn ghost small more-actions" aria-expanded={showAll} onClick={() => setShowAll(v => !v)}>{showAll ? "Mostrar menos" : "Mais " + (allActions.length - 3)}</button>}
            </div>
          )}
          <DeadlinesMini />
          <LifeMini />
          <div className="o2 stack"><AgendaList agenda={agenda} hm={nowHM()} /></div>
          <div className="o3 stack"><WorkoutCard d={d} today={tk} /></div>
          {notes.length > 0 && (
            <div className="o6 stack">
              <div className="sec-title"><h2>Observações</h2></div>
              <div className="insights">
                {notes.map(n => (
                  <a key={n.id} className={"insight " + n.tone} href={"#" + (n.hash || "hoje")}>
                    <span className="dot" aria-hidden="true" />
                    <span><b>{n.title}</b><span>{n.text}</span></span>
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="today" style={{ gap: 14 }}>
          <div className="o4 stack"><MiniPair d={d} today={tk} nut={nut} onQuick={onQuick} /></div>
          <div className="o5 stack"><MealShadow date={tk} compact /></div>
        </div>
      </div>
      <ClashResolver open={!!resolve} clash={resolve} day={tk} onClose={() => setResolve(null)} />
    </div>
  );
}
