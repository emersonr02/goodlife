import { Loading } from "../../ui/Loading.jsx";
// Guided setup: one question per screen, grouped in sections, ending with a summary that
// saves everything at once. Runs whole (first time) or by section (from Ajustes or Hoje).
import { useEffect, useMemo, useRef, useState } from "react";
import "./setup.css";
import { useData } from "../../data/DataContext.jsx";
import { useToast } from "../../ui/Toast.jsx";
import { Ico } from "../../ui/icons.jsx";
import { pushBack } from "../../native/bridge.js";
import { todayKey } from "../../lib/dates.js";
import { applySetup, answersFromExisting, trainingGoalFor } from "../../lib/setupPlan.js";
import { DEFAULT_CONFIG, DEFAULT_ROUTINE } from "../../lib/backup.js";
import { youSteps, bodySteps, foodSteps } from "./bodySteps.jsx";
import { trainingSteps } from "./trainingSteps.jsx";
import { moneySteps } from "./moneySteps.jsx";
import { routineSteps, routineAnswersFromDoc } from "./routineSteps.jsx";
import { SummaryStep, DoneStep } from "./summary.jsx";
import { FULL_GYM } from "../../catalog/exercises.js";

export const SECTIONS = [
  ["tu", "Você", "user"], ["corpo", "Corpo", "weight"], ["comida", "Comida", "food"],
  ["treino", "Treino", "training"], ["dinheiro", "Dinheiro", "money"], ["rotina", "Rotina", "routine"]
];
const STEPS_BY_SECTION = { tu: youSteps, corpo: bodySteps, comida: foodSteps, treino: trainingSteps, dinheiro: moneySteps, rotina: routineSteps };

export function setIn(obj, path, value) {
  const keys = path.split(".");
  const out = Array.isArray(obj) ? obj.slice() : { ...obj };
  let cur = out;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    cur[k] = cur[k] && typeof cur[k] === "object" ? (Array.isArray(cur[k]) ? cur[k].slice() : { ...cur[k] }) : {};
    cur = cur[k];
  }
  cur[keys[keys.length - 1]] = value;
  return out;
}

function initialAnswers(d, fresh = []) {
  const has = !!d.config;
  const saved = answersFromExisting({ config: d.config || {}, weights: d.weights, debts: d.debts });
  const blank = answersFromExisting({ config: {}, weights: [], debts: [] });
  // "Começar do zero": the chosen sections start from blank answers, the others from what is saved
  const pick = (sec, key) => (fresh.includes(sec) ? blank[key] : saved[key]);
  const base = { you: pick("tu", "you"), body: pick("corpo", "body"), food: pick("comida", "food"), training: pick("treino", "training"), money: pick("dinheiro", "money") };
  const routine = fresh.includes("rotina") ? routineAnswersFromDoc(null) : routineAnswersFromDoc(d.routine);
  return {
    you: { name: "", sex: "", birthDate: "", heightCm: 175, ...clean(base.you) },
    body: { weightKg: 75, goal: "", targetKg: "", pace: "normal", activity: 1.35, ...clean(base.body), weightTouched: false },
    food: { dietStyle: "balanced", mealsPerDay: 4, ...clean(base.food) },
    training: {
      place: "gym", gymEquipment: FULL_GYM, homeEquipment: [], days: [1, 3, 5], minutes: 60, level: "intermediate", limitations: [],
      split: null, keepCurrent: false, ...clean(base.training), days: (base.training.days && base.training.days.length ? base.training.days : [1, 3, 5])
    },
    money: { income: "", salaryDay: "", extraMonths: [], areas: {}, debts: [], payDays: {}, savingsTarget: "", ...clean(base.money) },
    routine,
    meta: { hadConfig: has, hadPlan: !!(d.config && d.config.workoutPlan && d.config.workoutPlan.length) }
  };
}
const clean = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== "" && v !== null && v !== undefined));

/** Waits for all the saved data (debts and weights too) before asking anything, so every answer starts pre-filled. */
export function SetupFlow(props) {
  const d = useData();
  if (!d.loaded || d.config === undefined || d.ready === false) {
    return <div className="flow"><div /><div className="flow-scroll"><div className="flow-body"><Loading className="muted" style={{ paddingTop: 40, textAlign: "center" }} /></div></div><div /></div>;
  }
  return <Flow {...props} />;
}

function Flow({ sections, onClose, first = false, fresh = false }) {
  const d = useData();
  const toast = useToast();
  const run = sections && sections.length ? sections : SECTIONS.map(s => s[0]);
  const [a, setA] = useState(() => initialAnswers(d, fresh && sections ? sections : []));
  const [i, setI] = useState(0);
  const [dir, setDir] = useState("fwd");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const scroller = useRef(null);
  const set = (path, value) => { setErr(""); setA(s => setIn(s, path, value)) };
  const ctx = { d, today: todayKey() };

  const steps = useMemo(() => {
    const list = [];
    for (const sec of run) for (const st of STEPS_BY_SECTION[sec] || []) list.push({ ...st, section: sec });
    list.push({ id: "summary", section: "fim", Body: SummaryStep, noFoot: true, title: "Está tudo certo?", hint: "Revise o que vai ficar configurado. Pode voltar atrás e mudar o que quiser." });
    return list;
  }, [run.join(",")]);
  const visible = steps.filter(st => !st.when || st.when(a, ctx));
  const step = visible[Math.min(i, visible.length - 1)];
  const secIndex = run.indexOf(step.section);

  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0 }, [step.id, a.meta.deck]);
  const backRef = useRef(null);
  backRef.current = back;
  useEffect(() => pushBack(() => backRef.current()), []);

  function next() {
    const v = step.valid ? step.valid(a, ctx) : true;
    if (v !== true) { setErr(typeof v === "string" ? v : "Responda para continuar."); return }
    setErr(""); setDir("fwd");
    if (i < visible.length - 1) setI(i + 1);
  }
  function back() {
    setErr(""); setDir("back");
    if (step.back && step.back(a, set)) return;
    if (i > 0) setI(i - 1); else onClose && onClose();
  }

  /** Only the parts of the answers this run asked about are applied. */
  function scoped() {
    const s = {};
    if (run.some(x => ["tu", "corpo", "comida"].includes(x))) { s.you = a.you; s.body = a.body; s.food = a.food }
    if (run.includes("treino")) s.training = { ...a.training, goal: a.training.goal || trainingGoalFor(a.body.goal, a.training.place) };
    if (run.includes("dinheiro")) s.money = a.money;
    if (run.includes("rotina")) s.routine = a.routine;
    return s;
  }
  const preview = useMemo(() => {
    if (step.id !== "summary") return null;
    const base = d.config || { ...DEFAULT_CONFIG };
    return applySetup(scoped(), { config: base, debts: d.debts, weights: d.weights }, todayKey());
  }, [step.id, a]);

  async function commit(chosenGoals) {
    setSaving(true);
    const r = preview;
    try {
      const config = { ...r.config, setupVersion: 2, setupAt: new Date().toISOString() };
      if (config.profile && config.profile.targetKg) config.profile.goalWeight = config.profile.targetKg;
      let ok = await d.save("config/main", config);
      if (ok && r.routine) ok = await d.save("config/routine", { ...r.routine, ...(d.routine && d.routine.buffer ? { buffer: d.routine.buffer } : {}) });
      else if (ok && !d.routine && !run.includes("rotina")) ok = await d.save("config/routine", DEFAULT_ROUTINE);
      const weighed = run.includes("corpo") && (a.body.weightTouched || !d.weights.length);
      if (ok && r.weight && weighed) ok = await d.save("weights/" + r.weight.date, r.weight);
      if (ok && run.includes("dinheiro")) for (const debt of r.debts) {
        const { id, ...rest } = debt;
        ok = id ? await d.save("debts/" + id, rest) : !!(await d.add("debts", rest));
        if (!ok) break;
      }
      if (ok) for (const g of chosenGoals) { if (!(await d.add("goals", g))) { ok = false; break } }
      if (!ok) { setSaving(false); return }
      setSaved({ goals: chosenGoals.length });
    } catch (e) {
      toast("Não foi possível salvar. Tente de novo.");
    }
    setSaving(false);
  }

  if (saved) return <div className="flow"><div /><div className="flow-scroll"><div className="flow-body"><DoneStep first={first} onClose={onClose} run={run} /></div></div><div /></div>;

  const Body = step.Body;
  return (
    <div className="flow" role="dialog" aria-modal="true" aria-label="Perguntas de configuração">
      <div className="flow-head">
        <div className="flow-top">
          <button type="button" className="top-btn" onClick={back} aria-label={i === 0 ? "Fechar" : "Voltar"}><Ico name={i === 0 ? "close" : "back"} /></button>
          <span className="sec-name">{step.section === "fim" ? "Resumo" : (SECTIONS.find(s => s[0] === step.section) || [])[1]}</span>
          {!first && i > 0 ? <button type="button" className="top-btn" onClick={onClose} aria-label="Fechar"><Ico name="close" /></button> : <span style={{ width: 40 }} />}
        </div>
        <div className="flow-progress" aria-hidden="true">
          {run.map((sec, k) => {
            const inSec = visible.filter(st => st.section === sec);
            const done = k < secIndex || step.section === "fim" ? 1 : k > secIndex ? 0 : (inSec.indexOf(step) + 1) / Math.max(1, inSec.length);
            return <span key={sec}><i style={{ "--p": done }} /></span>;
          })}
        </div>
      </div>
      <div className="flow-scroll" ref={scroller}>
        <div className={"flow-body step-" + dir} key={step.id}>
          {step.title && (
            <div className="flow-q">
              <h1>{typeof step.title === "function" ? step.title(a, ctx) : step.title}</h1>
              {step.hint && <p>{typeof step.hint === "function" ? step.hint(a, ctx) : step.hint}</p>}
            </div>
          )}
          <Body a={a} set={set} ctx={ctx} next={next} preview={preview} commit={commit} saving={saving} run={run} />
        </div>
      </div>
      {!step.noFoot && (
        <div className="flow-foot">
          {err && <p className="err" role="alert">{err}</p>}
          <button type="button" className="btn primary lg block" onClick={next}>{step.cta ? (typeof step.cta === "function" ? step.cta(a, ctx) : step.cta) : "Continuar"}</button>
        </div>
      )}
    </div>
  );
}
