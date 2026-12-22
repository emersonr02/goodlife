// Workout mode: full screen, one exercise at a time, sets pre-filled with the suggested load,
// a rest timer that vibrates, and a summary with records. The session survives closing the app.
import { actualPatch } from "../../lib/dayFlow.js";
import { blocksFor } from "../../lib/routine.js";
import { useEffect, useMemo, useRef, useState } from "react";
import "./workout.css";
import { useData } from "../../data/DataContext.jsx";
import { useToast } from "../../ui/Toast.jsx";
import { Ico } from "../../ui/icons.jsx";
import { Ring } from "../../ui/controls.jsx";
import { Sheet } from "../../ui/kit.jsx";
import { pushBack } from "../../native/bridge.js";
import { nextPlanDay, suggestFor, readiness, cycleWeek, adjustForWeek } from "../../lib/training.js";
import { todayKey } from "../../lib/dates.js";
import { startSession, completeSet, nextOpenSet, sessionToWorkout, newRecords } from "../../lib/workoutSession.js";
import { adaptDay, swapOptions } from "../../lib/program.js";
import { bestE1rm, repsInReserve } from "../../lib/effort.js";
import { loadMode } from "../../lib/loadMode.js";
import { oddLoad } from "../../lib/sanity.js";
import { fatigueAdvice } from "../../lib/fatigue.js";
import { EQUIPMENT, EXERCISES, FULL_GYM, findExerciseByName, EXERCISE_BY_ID, SLOTS } from "../../catalog/exercises.js";
import { num0, num1 } from "../../lib/format.js";
import { scheduleRestEnd } from "../../native/notifications.js";

const keyFor = uid => "goodlife-session-" + (uid || "local");
const load = k => { try { return JSON.parse(localStorage.getItem(k) || "null") } catch (_) { return null } };
const store = (k, s) => { try { s ? localStorage.setItem(k, JSON.stringify(s)) : localStorage.removeItem(k) } catch (_) { /* full */ } };
export const hasActiveSession = uid => !!load(keyFor(uid));

const mmss = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0") };
const hms = ms => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); return (h ? h + ":" : "") + String(Math.floor((s % 3600) / 60)).padStart(h ? 2 : 1, "0") + ":" + String(s % 60).padStart(2, "0") };
const catalogOf = ex => (ex.id && EXERCISE_BY_ID[ex.id]) || findExerciseByName(ex.name);

function beep() {
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    const ctx = new C();
    [0, 0.22].forEach(t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 800);
  } catch (_) { /* no audio */ }
}

function useNow(ms = 500) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t) }, [ms]);
  return now;
}

function useWakeLock(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return;
    let lock = null, alive = true;
    const get = () => navigator.wakeLock.request("screen").then(l => { if (alive) lock = l; else l.release() }).catch(() => {});
    get();
    const onVis = () => { if (document.visibilityState === "visible") get() };
    document.addEventListener("visibilitychange", onVis);
    return () => { alive = false; document.removeEventListener("visibilitychange", onVis); if (lock) lock.release().catch(() => {}) };
  }, [on]);
}

/** A number typed straight into the set row (pre-filled, so it is rarely touched). */
function SetField({ value, onChange, unit, label, decimals }) {
  const show = v => (v === "" || v == null ? "" : String(Number(v)).replace(".", ","));
  const [text, setText] = useState(show(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(show(value)) }, [value]);
  return (
    <label className="setfield">
      <input inputMode="decimal" autoComplete="off" aria-label={label} value={text} placeholder="–"
        onFocus={e => { focused.current = true; e.target.select() }}
        onBlur={() => { focused.current = false; setText(show(value)) }}
        onChange={e => { const v = e.target.value.replace(/[^\d.,]/g, ""); setText(v); const n = Number(v.replace(",", ".")); onChange(v === "" ? "" : Number.isFinite(n) ? Number(n.toFixed(decimals)) : value) }} />
      <span>{unit}</span>
    </label>
  );
}

/** Quick load change for the next open set: −2,5 / +2,5 kg. */
function LoadNudge({ ex, nextIdx, onSet }) {
  if (nextIdx < 0) return null;
  const kg = Number(ex.sets[nextIdx].kg) || 0;
  const bump = d => { const v = Math.max(0, Math.round((kg + d) * 10) / 10); ex.sets.forEach((x, k) => { if (!x.done && k >= nextIdx) onSet(k, "kg", v) }) };
  return (
    <div className="nudge">
      <span>Carga das próximas séries</span>
      <button type="button" onClick={() => bump(-2.5)} aria-label="Menos 2,5 kg">−2,5</button>
      <button type="button" onClick={() => bump(2.5)} aria-label="Mais 2,5 kg">+2,5</button>
    </div>
  );
}

function StartView({ plan, dayIdx, setDayIdx, atHome, setAtHome, canHome, day, workouts, onStart, onClose, ready, light, setLight, cw, week, setWeek }) {
  return (
    <div className="wo-start">
      <h1>{day.name}</h1>
      {cw.on && cw.type !== "volume" && (
        <div className={"wo-week " + cw.type} role="note">
          <p><b>{cw.name}</b>, semana {cw.index + 1} de {cw.length} do ciclo. {cw.text}</p>
          <div className="chipset small" role="group" aria-label="Tipo de treino hoje">
            <button type="button" aria-pressed={week === cw.type} onClick={() => setWeek(cw.type)}>{cw.short}</button>
            <button type="button" aria-pressed={week === "volume"} onClick={() => setWeek("volume")}>Treino normal hoje</button>
          </div>
        </div>
      )}
      {ready && ready.light && (
        <div className="wo-ready" role="note">
          <p>{ready.text}</p>
          <div className="chipset small" role="group" aria-label="Versão do treino">
            <button type="button" aria-pressed={light} onClick={() => setLight(true)}>Versão leve</button>
            <button type="button" aria-pressed={!light} onClick={() => setLight(false)}>Treino normal</button>
            {ready.alt && <button type="button" onClick={() => { setDayIdx(ready.alt.idx); setLight(!!ready.short) }}>Fazer {ready.alt.name.replace(/ \(.*\)/, "")}</button>}
          </div>
        </div>
      )}
      {plan.length > 1 && (
        <div className="chipset small" role="group" aria-label="Dia do plano">
          {plan.map((p, i) => <button key={i} type="button" aria-pressed={i === dayIdx} onClick={() => setDayIdx(i)}>{p.name.replace(/ \(.*\)/, "")}</button>)}
        </div>
      )}
      {canHome && (
        <div className="chipset small" role="group" aria-label="Onde">
          <button type="button" aria-pressed={!atHome} onClick={() => setAtHome(false)}>No ginásio</button>
          <button type="button" aria-pressed={atHome} onClick={() => setAtHome(true)}>Em casa hoje</button>
        </div>
      )}
      <div className="ex-list">
        {(day.exercises || []).map((e, i) => {
          const base = suggestFor(workouts, e, { light });
          const wk = week !== "volume" ? adjustForWeek(week, e, base) : null;
          const s = wk ? { ...base, kg: wk.kg, up: false, down: false } : base;
          const n0 = wk ? wk.sets : Number(e.sets) || 3;
          const sets = light ? Math.max(Math.min(2, n0), n0 - 1) : n0;
          return (
            <div key={i}>
              <span>{e.name}{e.adaptedFrom && <span className="muted small"> em vez de {e.adaptedFrom}</span>}</span>
              <span className={"num" + (s.up ? " up" : s.down ? " down" : "")}>{sets} × {wk ? wk.target : e.reps}{s.kg !== "" ? "  " + num1(s.kg) + " kg" : ""}</span>
            </div>
          );
        })}
      </div>
      <p className="muted small">As cargas vêm do seu último treino. Quando chega ao topo das repetições em todas as séries, a carga sobe (5 kg nas pernas, 2,5 kg nos básicos, 1 a 2 kg nos isolados). Se ficar duas vezes abaixo do mínimo, baixe 10 %.</p>
      <div style={{ display: "grid", gap: 8 }}>
        <button type="button" className="btn train lg block" onClick={onStart}><Ico name="play" size={22} />Começar treino</button>
        <button type="button" className="btn ghost block" onClick={onClose}>Agora não</button>
      </div>
    </div>
  );
}

export function WorkoutMode({ arg, onClose }) {
  const d = useData();
  const toast = useToast();
  const key = keyFor(d.user && d.user.uid);
  const cfg = d.config || {};
  const plan = cfg.workoutPlan || [];
  const tr = cfg.training || {};
  const [session, setSession] = useState(() => load(key));
  const [phase, setPhase] = useState(() => (load(key) ? "run" : "start"));
  // Until the person picks a day, follow the link (#treinar/2) or the plan's rotation. Derived on
  // every render: opened cold from a notification, the plan and the history arrive after mount.
  const [picked, setDayIdx] = useState(null);
  const dayIdx = picked !== null && picked < plan.length ? picked : arg && /^\d+$/.test(arg) && Number(arg) < plan.length ? Number(arg) : Math.max(0, nextPlanDay(plan, d.workouts));
  const [atHome, setAtHome] = useState(false);
  // After a short night the start screen offers the light version (chosen by default).
  const sleepReady = readiness(d.sleep, todayKey(), Number(d.config && d.config.sleepTarget) || 7.5);
  // muscles still tired from the last workouts also suggest the light version (or another day)
  const tired = plan.length ? fatigueAdvice(plan, dayIdx, d.workouts) : null;
  const ready = sleepReady && sleepReady.light ? (tired ? { ...sleepReady, text: sleepReady.text + " " + tired.text, alt: tired.alt } : sleepReady) : tired ? { light: true, text: tired.text, alt: tired.alt } : sleepReady;
  if (ready && sleepReady && sleepReady.light) ready.short = true; // a short night: light on any day
  const [light, setLight] = useState(() => !!(ready && ready.light));
  // the week of the training cycle (volume, strength or deload); can be overridden for today
  const cw = cycleWeek(d.config, todayKey());
  const [week, setWeek] = useState(cw.type);
  const [swapOpen, setSwapOpen] = useState(false);
  const [swapQ, setSwapQ] = useState("");
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const buzzed = useRef(false);
  const now = useNow(phase === "run" ? 250 : 5000);
  useWakeLock(phase === "run");
  useEffect(() => { store(key, session) }, [session, key]);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => pushBack(() => closeRef.current()), []);

  const homeEq = tr.homeEquipment || [];
  const canHome = homeEq.length > 0 || tr.place === "both" || tr.place === "home";
  const baseDay = plan[dayIdx] || { name: "Treino", exercises: [] };
  const day = useMemo(() => (atHome ? adaptDay(baseDay, { equipment: homeEq, limitations: tr.limitations || [], level: tr.level }) : baseDay), [baseDay, atHome]);
  const equipment = atHome || (session && session.atHome) ? homeEq : tr.gymEquipment || FULL_GYM;

  // The end of each rest also arrives as a notification, for when the screen is locked.
  const restUntil = session && session.rest ? session.rest.until : null;
  const curName = session && session.exercises && session.exercises[session.cur || 0] ? session.exercises[session.cur || 0].name : "";
  useEffect(() => { scheduleRestEnd(restUntil, curName) }, [restUntil]);

  if (d.config === undefined && !session) return null;
  if (!plan.length && !session) {
    return (
      <div className="wo"><div className="wo-head"><button className="top-btn" onClick={onClose} aria-label="Fechar"><Ico name="close" /></button><span /><span /></div>
        <div className="wo-scroll"><div className="wo-body"><div className="wo-start">
          <h1>Ainda não tem plano de treino</h1>
          <p className="ink2">Responda a 5 perguntas e o app monta um plano para o seu equipamento e tempo.</p>
          <a className="btn train lg block" href="#configurar/treino">Criar o meu plano</a>
        </div></div></div><div />
      </div>
    );
  }

  const cur = session ? Math.min(session.cur || 0, session.exercises.length - 1) : 0;
  const ex = session && session.exercises[cur];
  const rest = session && session.rest;
  const restLeft = rest ? (rest.until - now) / 1000 : null;
  if (rest && restLeft <= 0 && !buzzed.current) {
    buzzed.current = true;
    try { navigator.vibrate && navigator.vibrate([250, 120, 250]) } catch (_) { /* no vibration */ }
    beep();
  }

  /** The gym block of today follows the real workout (start now, end when saved). */
  function markGym(field, when) {
    const now = when || new Date();
    if (!d.routine || !blocksFor(d.routine, now).some(b => b.kind === "gym")) return;
    const hm = String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
    d.patch("config/routine", actualPatch(d.routine, todayKey(), "gym", field, hm));
  }
  function begin() {
    const s = startSession(day, dayIdx, d.workouts, new Date(), { light, week });
    setSession({ ...s, cur: 0, atHome, rest: null });
    setPhase("run");
    markGym("start");
  }
  const patch = p => setSession(s => ({ ...s, ...p }));
  function setSetValue(j, field, v) {
    setSession(s => ({ ...s, exercises: s.exercises.map((e, i) => i !== cur ? e : { ...e, sets: e.sets.map((x, k) => k !== j ? x : { ...x, [field]: v }) }) }));
  }
  function toggleSet(j) {
    const set = ex.sets[j];
    if (set.done) { setSession(s => ({ ...s, exercises: s.exercises.map((e, i) => i !== cur ? e : { ...e, sets: e.sets.map((x, k) => k !== j ? x : { ...x, done: false }) }) })); return }
    if (!(Number(set.reps) > 0)) { toast("Indique as repetições feitas."); return }
    const hist = (d.workouts || []).flatMap(w => (w.exercises || []).filter(e => e.name === ex.name).flatMap(e => (e.log && e.log.length ? e.log : [{ kg: e.kg }])));
    const bestKg = Math.max(0, ...hist.map(x => Number(x.kg) || 0));
    const q = oddLoad(set.kg, bestKg, bestE1rm(d.workouts, ex.name, session.date));
    if (q && !window.confirm(q)) return;
    const next = completeSet(session, cur, j, {});
    const open = next.exercises[cur].sets.some(x => !x.done);
    buzzed.current = false;
    const secs = Number(ex.rest) || 90;
    setSession({ ...next, rest: open || nextOpenSet(next) ? { until: Date.now() + secs * 1000, total: secs } : null });
  }
  function addSet() {
    setSession(s => ({ ...s, exercises: s.exercises.map((e, i) => { if (i !== cur) return e; const last = e.sets[e.sets.length - 1] || { kg: "", reps: "" }; return { ...e, sets: [...e.sets, { kg: last.kg, reps: last.reps, done: false }] } }) }));
  }
  function removeSet() {
    setSession(s => ({ ...s, exercises: s.exercises.map((e, i) => { if (i !== cur || e.sets.length <= 1) return e; const k = e.sets.map(x => x.done).lastIndexOf(false); if (k < 0) return e; return { ...e, sets: e.sets.filter((_, j) => j !== k) } }) }));
  }
  function swapTo(alt) {
    setSession(s => ({ ...s, exercises: s.exercises.map((e, i) => i !== cur ? e : { ...e, name: alt.name, id: alt.id || null, hint: "Trocado: era " + e.name, up: false, last: null, sets: e.sets.map(x => (x.done ? x : { ...x, kg: "" })) }) }));
    setSwapOpen(false); setSwapQ("");
  }
  /** Machine taken: this exercise goes to the end, the next one comes now. */
  function later() {
    setSession(s => {
      const list = s.exercises.slice();
      const [moved] = list.splice(cur, 1);
      list.push({ ...moved, hint: "Deixado para o fim" });
      return { ...s, exercises: list };
    });
    setSwapOpen(false);
    toast(ex.name + " vai para o fim.");
  }
  function finish() {
    const lastKg = (d.weights || []).slice().sort((a, b) => b.date.localeCompare(a.date))[0];
    const w = sessionToWorkout(session, new Date(), lastKg ? Number(lastKg.kg) : 75, d.workouts);
    if (!w.exercises.length) { toast("Ainda não marcou nenhuma série."); return }
    setResult({ w, rec: newRecords(w, d.workouts) });
    setPhase("summary");
  }
  async function save() {
    setSaving(true);
    const w = result.w;
    const id = await d.add("workouts", { ...w, month: w.date.slice(0, 7), note: session.atHome ? "Em casa" : "" });
    setSaving(false);
    if (!id) return;
    store(key, null);
    if (w.date === todayKey()) markGym("end", new Date(new Date(session.startedAt).getTime() + w.durationMin * 60000));
    setSession(null);
    toast("Treino salvo.");
    onClose();
  }
  function discard() {
    if (!window.confirm("Descartar este treino? As séries marcadas perdem-se.")) return;
    store(key, null); setSession(null); onClose();
  }

  const doneSets = session ? session.exercises.reduce((a, e) => a + e.sets.filter(x => x.done).length, 0) : 0;
  const totalSets = session ? session.exercises.reduce((a, e) => a + e.sets.length, 0) : 0;
  const cat = ex ? catalogOf(ex) : null;
  const inSession = session ? session.exercises.map(e => (catalogOf(e) || {}).id).filter(Boolean) : [];
  const opts = ex && cat ? swapOptions(cat.id, { equipment, limitations: tr.limitations || [], exclude: inSession }) : { same: [], muscle: [] };
  const alts = [...opts.same, ...opts.muscle];
  const qn = swapQ.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const found = qn.length >= 2 ? EXERCISES.filter(e => !inSession.includes(e.id) && e.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(qn)).slice(0, 12) : [];
  const nextIdx = ex ? ex.sets.findIndex(x => !x.done) : -1;

  return (
    <div className="wo" role="dialog" aria-modal="true" aria-label="Modo treino">
      <div className="wo-head">
        <button className="top-btn" onClick={onClose} aria-label={phase === "run" ? "Minimizar treino" : "Fechar"}><Ico name={phase === "run" ? "down" : "close"} /></button>
        <div className="wo-title"><b>{session ? session.name : day.name}</b>{phase === "run" && <span>{doneSets} de {totalSets} séries</span>}</div>
        <span className="wo-clock num">{session && phase !== "start" ? hms(now - new Date(session.startedAt).getTime()) : ""}</span>
      </div>
      {phase === "run" && session && (
        <div className="wo-dots" aria-label="Exercícios">
          {session.exercises.map((e, i) => <button key={i} type="button" aria-label={e.name} className={i === cur ? "cur" : e.sets.every(x => x.done) ? "done" : ""} onClick={() => patch({ cur: i })} />)}
        </div>
      )}
      <div className="wo-scroll">
        <div className="wo-body">
          {phase === "start" && <StartView plan={plan} dayIdx={dayIdx} setDayIdx={setDayIdx} atHome={atHome} setAtHome={setAtHome} canHome={canHome} day={day} workouts={d.workouts} onStart={begin} onClose={onClose} ready={ready} light={light} setLight={setLight} cw={cw} week={week} setWeek={setWeek} />}
          {phase === "run" && ex && (
            <>
              <div>
                <h1 className="wo-ex-name">{ex.name}</h1>
              </div>
              <div className="wo-meta">
                <span className="pill">{ex.sets.length} × {ex.target || "à vontade"}</span>
                <span className="pill">descanso {mmss(ex.rest)}</span>
                {cat && SLOTS[cat.slots[0]] && <span className="pill good">{SLOTS[cat.slots[0]].muscle}</span>}
              </div>
              {(ex.last || ex.hint) && (
                <div className="wo-last">
                  {ex.last && <span>Última vez: <b className="num">{ex.last.log && ex.last.log.length ? ex.last.log.map(x => (x.kg ? num1(x.kg) + " kg × " : "") + x.reps).join(", ") : (ex.last.kg ? num1(ex.last.kg) + " kg, " : "") + ex.last.sets + " × " + ex.last.reps}</b></span>}
                  {ex.up ? <span className="up"><Ico name="up" size={18} stroke={2.4} />Suba a carga hoje</span> : !ex.last && ex.hint ? <span className="muted">{ex.hint}</span> : null}
                </div>
              )}
              {loadMode(ex.name).note && <p className="muted small load-note">Carga: {loadMode(ex.name).note}.</p>}
              <div className="sets">
                {ex.sets.map((s, j) => (
                  <div key={j} className={"set" + (s.done ? " done" : j === nextIdx ? " next" : "")}>
                    <span className="sn">{j + 1}</span>
                    <SetField label={"Carga da série " + (j + 1)} unit="kg" value={s.kg} decimals={1} onChange={v => setSetValue(j, "kg", v)} />
                    <SetField label={"Repetições da série " + (j + 1)} unit="reps" value={s.reps} decimals={0} onChange={v => setSetValue(j, "reps", v)} />
                    <button type="button" className="set-check" aria-pressed={s.done} aria-label={(s.done ? "Desmarcar" : "Marcar") + " série " + (j + 1)} onClick={() => toggleSet(j)}><Ico name="check" size={26} stroke={2.6} /></button>
                  </div>
                ))}
              </div>
              <EffortLine ex={ex} workouts={d.workouts} date={session.date} />
              <LoadNudge ex={ex} nextIdx={nextIdx} onSet={setSetValue} />
              <div className="wo-tools">
                <button type="button" className="btn soft small" onClick={addSet}><Ico name="plus" size={18} />Série</button>
                {ex.sets.length > 1 && ex.sets.some(x => !x.done) && <button type="button" className="btn soft small" onClick={removeSet}><Ico name="minus" size={18} />Série</button>}
                <button type="button" className="btn soft small" onClick={() => setSwapOpen(true)}><Ico name="swap" size={18} />Trocar</button>
              </div>
              {cat && cat.tip && <p className="wo-tip">{cat.tip}</p>}
            </>
          )}
          {phase === "summary" && result && (
            <div className="wo-sum">
              <h1>Treino feito</h1>
              <div className="wo-stats">
                <div className="wo-stat"><b className="num">{result.w.durationMin}</b><span>{result.w.durationMin === 1 ? "minuto" : "minutos"}</span></div>
                <div className="wo-stat"><b className="num">{result.w.exercises.reduce((a, e) => a + e.log.length, 0)}</b><span>{result.w.exercises.reduce((a, e) => a + e.log.length, 0) === 1 ? "série" : "séries"}</span></div>
                <div className="wo-stat"><b className="num">{num0(result.w.volume)}</b><span>kg movidos</span></div>
              </div>
              {result.rec.records.length > 0 && (
                <div className="records">
                  {result.rec.records.map(r => (
                    <div className="record" key={r.name}><span className="ri"><Ico name="trophy" size={20} /></span><div><b>{r.name}</b><span>{r.kind === "kg" ? "Nova carga máxima: " + num1(r.value) + " kg (antes " + num1(r.previous) + " kg)" : "Melhor série de sempre: equivale a " + num1(r.value) + " kg numa repetição"}</span></div></div>
                  ))}
                </div>
              )}
              {result.rec.firsts.length > 0 && <p className="muted small">Primeira vez: {result.rec.firsts.join(", ")}. Fica como referência para a próxima.</p>}
            </div>
          )}
        </div>
      </div>
      <div className="wo-foot">
        {phase === "run" && rest && (
          <div className={"rest" + (restLeft <= 0 ? " over" : "")} role="timer" aria-live="polite">
            <Ring value={restLeft > 0 ? restLeft / rest.total : 1} tone="train" size={48} stroke={12} />
            <div className="rest-t"><b className="num">{restLeft > 0 ? mmss(restLeft) : "Já"}</b><span>{restLeft > 0 ? "Descanso" : "Próxima série"}</span></div>
            {restLeft > 0 && <button type="button" onClick={() => patch({ rest: { ...rest, until: rest.until + 30000, total: rest.total + 30 } })}>+30 s</button>}
            <button type="button" onClick={() => patch({ rest: null })} aria-label="Fechar descanso">{restLeft > 0 ? "Pular" : "OK"}</button>
          </div>
        )}
        {phase === "run" && session && (
          <div className="wo-nav">
            <button type="button" className="btn soft lg" disabled={cur === 0} onClick={() => patch({ cur: cur - 1 })} aria-label="Exercício anterior"><Ico name="back" /></button>
            {cur < session.exercises.length - 1
              ? <button type="button" className={"btn lg " + (ex.sets.every(x => x.done) ? "primary" : "soft")} onClick={() => patch({ cur: cur + 1 })}>Próximo: {session.exercises[cur + 1].name}</button>
              : <button type="button" className="btn train lg" onClick={finish}>Terminar treino</button>}
          </div>
        )}
        {phase === "run" && session && cur < session.exercises.length - 1 && doneSets > 0 && <button type="button" className="btn ghost small" onClick={finish}>Encerrar agora</button>}
        {phase === "summary" && (
          <>
            <button type="button" className="btn train lg block" disabled={saving} onClick={save}>{saving ? "Salvando…" : "Salvar treino"}</button>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button type="button" className="btn ghost small" onClick={() => setPhase("run")}>Voltar ao treino</button>
              <button type="button" className="btn ghost small" onClick={discard}>Descartar</button>
            </div>
          </>
        )}
      </div>
      <Sheet open={swapOpen} onClose={() => { setSwapOpen(false); setSwapQ("") }} title={ex ? "Trocar " + ex.name : ""}>
        <div className="sheet-body">
          {session && cur < session.exercises.length - 1 && <button type="button" className="btn soft block" onClick={later}><Ico name="routine" size={18} />Fazer depois (máquina ocupada)</button>}
          <input className="input" type="search" value={swapQ} onChange={e => setSwapQ(e.target.value)} placeholder="Buscar ou escrever outro exercício" aria-label="Buscar exercício" />
          {qn.length >= 2 ? (
            <div className="swap-list">
              {found.map(alt => <SwapRow key={alt.id} alt={alt} onPick={swapTo} />)}
              <button type="button" onClick={() => swapTo({ id: null, name: swapQ.trim() })}>Usar "{swapQ.trim()}"<span>Exercício fora da lista</span></button>
            </div>
          ) : (
            <>
              {opts.same.length > 0 && <><p className="food-sec">Mesmo movimento</p><div className="swap-list">{opts.same.map(alt => <SwapRow key={alt.id} alt={alt} onPick={swapTo} />)}</div></>}
              {opts.muscle.length > 0 && <><p className="food-sec">Mesmos músculos</p><div className="swap-list">{opts.muscle.map(alt => <SwapRow key={alt.id} alt={alt} onPick={swapTo} />)}</div></>}
              {!alts.length && <p className="muted small" style={{ margin: 0 }}>Sem opções com o equipamento marcado. Busque ou escreva o exercício acima.</p>}
            </>
          )}
        </div>
      </Sheet>
    </div>
  );
}

function SwapRow({ alt, onPick }) {
  return <button type="button" onClick={() => onPick(alt)}>{alt.name}<span>{alt.needs.length ? alt.needs.map(n => (EQUIPMENT.find(q => q.id === n) || {}).label || n).join(", ").replace(/ \(.*?\)/g, "") : "Peso do corpo"}</span></button>;
}

/** Estimated max of the exercise (from history and today's sets) and the reserve of the last set done. */
function EffortLine({ ex, workouts, date }) {
  const done = ex.sets.filter(x => x.done && Number(x.kg) > 0 && Number(x.reps) > 0);
  const max = bestE1rm(workouts, ex.name, date, done);
  if (!max) return null;
  const last = done[done.length - 1];
  const rir = last ? repsInReserve(last.kg, last.reps, max) : null;
  return <p className="muted small effort-line">Máximo estimado: {Math.round(max)} kg{rir != null ? ", última série com ≈ " + rir + (rir === 1 ? " repetição" : " repetições") + " na reserva" : ""}.</p>;
}
