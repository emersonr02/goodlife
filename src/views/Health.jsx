import { EditSheet } from "../ui/RecordEditor.jsx";
import { HealthSyncButton } from "../ui/HealthSyncButton.jsx";
import { CoachCard } from "../ui/CoachCard.jsx";
import { FatigueMap } from "../ui/FatigueMap.jsx";
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useTrendWeight } from "../data/hooks.js";
import { useToast } from "../ui/Toast.jsx";
import { Card, Chips, DeleteBlock, DeleteButton, Empty, Field, MonthNav, NumInput, PageHead, Sheet, Tile } from "../ui/kit.jsx";
import { LineChart, MonthBars } from "../ui/charts.jsx";
import { SleepForm, WeightForm } from "./forms.jsx";
import { currentMonthKey, dayKey, fmtDate, fmtShort, monthName, shiftDay, todayKey, WEEKDAYS_SHORT, parseDay, mondayOf } from "../lib/dates.js";
import { num0, num1, toNum } from "../lib/format.js";
import { nextPlanDay, suggestFor, volume, workoutKcal, cycleWeek, needsDeload, CYCLES, WEEK_TYPES } from "../lib/training.js";
import { weightForecast } from "../lib/body.js";
import { Ico } from "../ui/icons.jsx";

const blankEx = () => ({ name: "", sets: "", reps: "", kg: "" });

function WorkoutLogger() {
  const d = useData();
  const toast = useToast();
  const plan = (d.config && d.config.workoutPlan) || [];
  const [draft, setDraft] = useState(() => ({ date: todayKey(), name: "", planDay: 0, durationMin: "", kcal: "", note: "", exercises: [blankEx()] }));
  const nx = nextPlanDay(plan, d.workouts);
  const names = useMemo(() => [...new Set(d.workouts.map(w => w.name).filter(Boolean))], [d.workouts]);
  const set = (k, v) => setDraft(s => ({ ...s, [k]: v }));
  const setEx = (i, k, v) => setDraft(s => ({ ...s, exercises: s.exercises.map((e, j) => j === i ? { ...e, [k]: v } : e) }));

  function loadDay(i) {
    const day = plan[i];
    setDraft(s => ({ ...s, name: day.name, planDay: i + 1,
      exercises: (day.exercises || []).map(e => { const sg = suggestFor(d.workouts, e); return { name: e.name, sets: e.sets || "", reps: "", target: e.reps || "", kg: sg.kg, hint: sg.hint, up: sg.up } }) }));
  }
  function onName(v) {
    set("name", v);
    const prev = d.workouts.filter(w => w.name === v).sort((a, b) => b.date.localeCompare(a.date))[0];
    if (prev && draft.exercises.every(x => !String(x.name).trim())) setDraft(s => ({ ...s, name: v, exercises: (prev.exercises || []).map(x => ({ name: x.name, sets: x.sets || "", reps: x.reps || "", kg: x.kg || "" })) }));
  }
  async function save(e) {
    e.preventDefault();
    if (!draft.name.trim()) return toast("Dê um nome ao treino.");
    const exercises = draft.exercises.filter(x => String(x.name).trim()).map(x => ({
      name: String(x.name).trim(), sets: toNum(x.sets) || 0,
      reps: toNum(x.reps) || toNum((String(x.target || "").match(/\d+/) || [0])[0]) || 0, kg: toNum(x.kg) || 0
    }));
    const data = { date: draft.date, month: draft.date.slice(0, 7), name: draft.name.trim(), durationMin: toNum(draft.durationMin) || 0, kcal: toNum(draft.kcal) || 0, note: draft.note.trim(), exercises };
    if (draft.planDay) data.planDay = draft.planDay;
    if (await d.add("workouts", data)) { toast("Treino salvo."); setDraft({ date: todayKey(), name: "", planDay: 0, durationMin: "", kcal: "", note: "", exercises: [blankEx()] }) }
  }

  return (
    <Card title="Registrar à mão">
      <details className="guide">
        <summary>Um treino que fez sem o modo treino</summary>
      {plan.length ? (
        <div className="ed">
          <span className="muted small">Escolha o dia do plano{nx >= 0 && <>. O próximo é <strong>{plan[nx].name}</strong></>}</span>
          <div className="subtabs">
            {plan.map((p, i) => <button key={i} type="button" aria-pressed={draft.planDay === i + 1} className={i === nx && draft.planDay !== i + 1 ? "suggested" : ""} onClick={() => loadDay(i)}>Dia {i + 1}, {p.name}</button>)}
          </div>
        </div>
      ) : <p className="muted small">Crie o plano de treino em <a href="#ajustes">Ajustes</a> para preencher os treinos com um toque.</p>}
      <form className="f" onSubmit={save}>
        <div className="row">
          <Field label="Data"><input type="date" required value={draft.date} onChange={e => set("date", e.target.value)} /></Field>
          <Field label="Treino"><input type="text" list="wo-names" maxLength={60} required value={draft.name} onChange={e => onName(e.target.value)} placeholder="ex.: Peito" /></Field>
          <Field label="Duração (min)"><NumInput step="1" min="0" value={draft.durationMin} onChange={v => set("durationMin", v)} /></Field>
          <Field label="kcal (relógio)" hint="vazio = estimativa"><NumInput step="1" min="0" value={draft.kcal} onChange={v => set("kcal", v)} /></Field>
        </div>
        <datalist id="wo-names">{names.map(n => <option key={n} value={n} />)}</datalist>
        <div className="ex-head"><span>Exercício</span><span>Séries</span><span>Reps</span><span>Kg</span><span /></div>
        {draft.exercises.map((x, i) => (
          <div key={i}>
            <div className="ex-row">
              <input type="text" maxLength={60} aria-label={"Exercício " + (i + 1)} placeholder="exercício" value={x.name} onChange={e => setEx(i, "name", e.target.value)} />
              <NumInput step="1" min="0" aria-label="Séries" placeholder="séries" value={x.sets} onChange={v => setEx(i, "sets", v)} />
              <NumInput step="1" min="0" aria-label="Repetições" placeholder={x.target || "reps"} value={x.reps} onChange={v => setEx(i, "reps", v)} />
              <NumInput step="0.5" min="0" aria-label="Carga em kg" placeholder="kg" value={x.kg} onChange={v => setEx(i, "kg", v)} />
              <button type="button" className="del" aria-label="Remover exercício" onClick={() => setDraft(s => ({ ...s, exercises: s.exercises.length > 1 ? s.exercises.filter((_, j) => j !== i) : [blankEx()] }))}>×</button>
            </div>
            {x.hint && <div className={"ex-sum" + (x.up ? " up" : "")}>{x.up ? "↑ " : ""}{x.hint}</div>}
          </div>
        ))}
        <div><button type="button" className="btn" onClick={() => setDraft(s => ({ ...s, exercises: [...s.exercises, blankEx()] }))}>Adicionar exercício</button></div>
        <Field label="Nota" wide><input type="text" maxLength={120} value={draft.note} onChange={e => set("note", e.target.value)} placeholder="ex.: subi a carga no supino" /></Field>
        <div><button className="btn primary" type="submit">Salvar treino</button> <span className="muted small">Repetições vazias contam como o mínimo do intervalo.</span></div>
      </form>
      </details>
    </Card>
  );
}

/** The training cycle: which week this is, the weeks ahead, and the settings. */
function CycleCard() {
  const d = useData();
  const toast = useToast();
  const cfg = d.config || {};
  const plan = cfg.workoutPlan || [];
  const c = cfg.cycle || {};
  const tk = todayKey();
  const cw = cycleWeek(cfg, tk);
  const stuck = plan.length && needsDeload(plan, d.workouts);
  if (!plan.length) return null;
  const save = (next, msg) => d.patch("config/main", { cycle: next }).then(ok => ok && msg && toast(msg));
  const thisMonday = mondayOf(parseDay(tk));
  const preset = CYCLES[c.preset] ? c.preset : "2+1+1";
  function deloadNow() {
    const idx = CYCLES[preset].pattern.indexOf("deload");
    save({ on: true, preset, start: shiftDay(thisMonday, -7 * idx) }, "Esta semana é de descanso ativo. O ciclo recomeça na próxima.");
  }
  return (
    <Card title="Ciclo de treino" aside={cw.on ? "semana " + (cw.index + 1) + " de " + cw.length : "desligado"}>
      {cw.on ? (
        <>
          <div className="cycle-strip" role="list" aria-label="Semanas do ciclo">
            {cw.pattern.map((t, i) => (
              <span key={i} role="listitem" className={"cyc " + t + (i === cw.index ? " on" : "")}>
                <b>{WEEK_TYPES[t].short}</b><span>{i === cw.index ? "esta semana" : fmtShort(shiftDay(thisMonday, 7 * (i - cw.index)))}</span>
              </span>
            ))}
          </div>
          <p className="muted small" style={{ margin: 0 }}><b>{cw.name}.</b> {cw.text}</p>
        </>
      ) : <p className="muted small" style={{ margin: 0 }}>Alterna semanas de volume, de força e de descanso ativo, para continuar progredindo sem estagnar nem acumular cansaço.</p>}
      {stuck && cw.type !== "deload" && (
        <div className="insight warn"><span className="dot" aria-hidden="true" /><span><b>Três ou mais exercícios estagnados.</b><span>Uma semana de descanso ativo costuma desbloquear. </span><button type="button" className="linklike" onClick={deloadNow}>Fazer descanso esta semana</button></span></div>
      )}
      <div className="row">
        <Field label="Ciclo"><select value={c.on ? preset : "off"} onChange={e => e.target.value === "off" ? save({ ...c, on: false }, "Ciclo desligado: todas as semanas seguem o plano.") : save({ on: true, preset: e.target.value, start: c.on && c.start ? c.start : thisMonday }, "Ciclo ligado. A semana 1 começou esta segunda.")}>
          <option value="off">Desligado (todas as semanas iguais)</option>
          {Object.entries(CYCLES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select></Field>
        {c.on && <Field label="Semana atual"><select value={cw.index} onChange={e => save({ ...c, start: shiftDay(thisMonday, -7 * Number(e.target.value)) })}>{cw.pattern.map((t, i) => <option key={i} value={i}>{"Semana " + (i + 1) + ": " + WEEK_TYPES[t].short}</option>)}</select></Field>}
      </div>
    </Card>
  );
}

function StartCard() {
  const d = useData();
  const plan = (d.config && d.config.workoutPlan) || [];
  const nx = Math.max(0, nextPlanDay(plan, d.workouts));
  if (!plan.length) return (
    <div className="setup-invite">
      <h2>Ainda sem plano de treino</h2>
      <p>Diga onde treina, com que equipamento e quantos dias. O app monta o plano e sobe as cargas por você.</p>
      <a className="btn" href="#configurar/treino">Criar o meu plano</a>
    </div>
  );
  return (
    <div className="workout-card">
      <div className="wc-top"><div><div className="wc-sub">Próximo treino do plano</div><div className="wc-name">{plan[nx].name}</div></div><Ico name="training" size={30} /></div>
      <div className="wc-ex">{(plan[nx].exercises || []).map(e => e.name).join(", ")}.</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", position: "relative", zIndex: 1 }}>
        <a className="btn lg" href={"#treinar/" + nx}><Ico name="play" size={20} />Começar treino</a>
        <a className="btn ghostw" href="#configurar/treino">Mudar o plano</a>
      </div>
    </div>
  );
}

function ExerciseChart() {
  const d = useData();
  const names = useMemo(() => [...new Set(d.workouts.flatMap(w => (w.exercises || []).filter(e => e.kg).map(e => e.name)))].sort((a, b) => a.localeCompare(b, "pt")), [d.workouts]);
  const [sel, setSel] = useState("");
  if (!names.length) return null;
  const name = names.includes(sel) ? sel : names[0];
  const byDate = {};
  d.workouts.forEach(w => (w.exercises || []).forEach(e => { if (e.name === name && e.kg) byDate[w.date] = Math.max(byDate[w.date] || 0, Number(e.kg)) }));
  const pts = Object.keys(byDate).map(k => ({ date: k, value: byDate[k] }));
  const best = Math.max(0, ...pts.map(p => p.value));
  return (
    <Card title="Evolução por exercício" aside={"recorde " + num1(best) + " kg"}>
      <Field label="Exercício"><select value={name} onChange={e => setSel(e.target.value)}>{names.map(n => <option key={n}>{n}</option>)}</select></Field>
      <LineChart points={pts} unit=" kg" aria={"Evolução da carga em " + name} emptyOne="Só há um treino com este exercício. O gráfico aparece a partir do segundo." />
    </Card>
  );
}

/** Edit a logged workout: name, day, duration, calories, note and every exercise. */
function WorkoutEditor({ w, onDone }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState(() => ({ name: w.name || "", date: w.date, durationMin: w.durationMin || "", kcal: w.kcal || "", note: w.note || "", exercises: (w.exercises || []).map(e => ({ ...e })) }));
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const setEx = (i, k, v) => setF(s => ({ ...s, exercises: s.exercises.map((e, j) => (j === i ? { ...e, [k]: v } : e)) }));
  async function save() {
    const exercises = f.exercises.filter(e => (e.name || "").trim()).map(e => ({ ...e, name: e.name.trim(), sets: toNum(e.sets) || "", reps: toNum(e.reps) || "", kg: toNum(e.kg) || "" }));
    const patch = { name: f.name.trim(), date: f.date, month: f.date.slice(0, 7), durationMin: toNum(f.durationMin) || "", kcal: toNum(f.kcal) || "", note: f.note.trim(), exercises };
    if (await d.patch("workouts/" + w.id, patch)) { toast("Treino salvo."); onDone() }
  }
  return (
    <div className="sheet-body">
      <div className="row">
        <Field label="Treino"><input type="text" maxLength={60} value={f.name} onChange={e => set("name", e.target.value)} /></Field>
        <Field label="Dia"><input type="date" value={f.date} onChange={e => set("date", e.target.value)} /></Field>
      </div>
      <div className="row">
        <Field label="Duração (min)"><NumInput min="0" step="5" value={f.durationMin} onChange={v => set("durationMin", v)} /></Field>
        <Field label="Calorias (opcional)"><NumInput min="0" step="10" value={f.kcal} onChange={v => set("kcal", v)} /></Field>
      </div>
      <p className="food-sec">Exercícios</p>
      {f.exercises.map((e, i) => (
        <div key={i} className="ex-edit">
          <input type="text" className="input" value={e.name} onChange={x => setEx(i, "name", x.target.value)} aria-label="Exercício" />
          <NumInput min="0" step="1" value={e.sets} onChange={v => setEx(i, "sets", v)} aria-label="Séries" placeholder="séries" />
          <NumInput min="0" step="1" value={e.reps} onChange={v => setEx(i, "reps", v)} aria-label="Repetições" placeholder="reps" />
          <NumInput min="0" step="0.5" value={e.kg} onChange={v => setEx(i, "kg", v)} aria-label="Quilos" placeholder="kg" />
          <DeleteButton label={"Tirar " + (e.name || "exercício")} onConfirm={() => setF(s => ({ ...s, exercises: s.exercises.filter((_, j) => j !== i) }))} />
        </div>
      ))}
      <div><button type="button" className="btn small" onClick={() => setF(s => ({ ...s, exercises: [...s.exercises, { name: "", sets: "", reps: "", kg: "" }] }))}>Juntar exercício</button></div>
      <Field label="Nota" wide><input type="text" maxLength={200} value={f.note} onChange={e => set("note", e.target.value)} /></Field>
      <button type="button" className="btn primary lg block" onClick={save}>Salvar</button>
      <DeleteBlock text="Apagar treino" onConfirm={async () => { await d.remove("workouts/" + w.id); onDone() }} />
    </div>
  );
}

export function Health() {
  const [editW, setEditW] = useState(null);
  const [editKg, setEditKg] = useState(null);
  const [editSleep, setEditSleep] = useState(null);
  const d = useData();
  const tkS = todayKey();
  const lastWeek = (d.steps || []).filter(x => x.date < tkS && x.date >= shiftDay(tkS, -7));
  const stepsAvg = lastWeek.length ? lastWeek.reduce((a, x) => a + (Number(x.steps) || 0), 0) / lastWeek.length : null;
  const stepsToday = ((d.steps || []).find(x => x.date === tkS) || {}).steps ?? null;
  const [month, setMonth] = useState(currentMonthKey());
  const [tab, setTab] = useState("treino");
  const cur = useTrendWeight();
  const ago = useTrendWeight(shiftDay(todayKey(), -30));
  const delta = cur && ago && ago.date !== cur.date ? cur.kg - ago.kg : null;
  const monthWo = d.workouts.filter(w => w.month === month).sort((a, b) => b.date.localeCompare(a.date));
  const monthSleep = d.sleep.filter(x => x.month === month);
  const avgSleep = monthSleep.length ? monthSleep.reduce((a, b) => a + b.hours, 0) / monthSleep.length : null;
  const sleepByDay = {}; monthSleep.forEach(x => { sleepByDay[Number(x.date.slice(8))] = x.hours });
  const goalKg = d.config && d.config.profile && Number(d.config.profile.targetKg || d.config.profile.goalWeight);
  const ws = d.weights.slice().sort((a, b) => b.date.localeCompare(a.date));
  const fc = weightForecast(d.weights, goalKg, todayKey());

  return (
    <>
      <PageHead title="Treino" sub={d.workouts.some(w => w.date === todayKey()) ? "Treino de hoje feito" : (() => { const p = (d.config && d.config.workoutPlan) || []; return p.length ? "Próximo: " + p[Math.max(0, nextPlanDay(p, d.workouts))].name : null })()}><MonthNav value={month} onChange={setMonth} /></PageHead>
      <div className="tiles">
        <Tile label="Peso (tendência)" value={cur ? num1(cur.kg) + " kg" : "–"} sub={cur ? "última pesagem " + num1(cur.last) + " kg em " + fmtShort(cur.date) + (goalKg ? ", meta " + num1(goalKg) + " kg" : "") : null} />
        {fc && fc.eta && <Tile label="Meta prevista" value={fmtShort(fc.eta)} sub={num1(Math.abs(fc.perWeek)) + " kg por semana"} />}
        <Tile label="Variação ~30 dias" tone={delta == null ? "" : delta <= 0 ? "good" : "bad"} value={delta == null ? "–" : (delta > 0 ? "+" : "") + num1(delta) + " kg"} />
        <Tile label={"Treinos em " + monthName(month)} value={monthWo.length} sub={monthWo.length ? num0(monthWo.reduce((a, w) => a + volume(w), 0)) + " kg movidos" : null} />
        <Tile label="Sono médio" value={avgSleep == null ? "–" : num1(avgSleep) + " h"} sub={monthSleep.length ? monthSleep.length + " noites" : null} />
        {stepsAvg != null && <Tile label="Passos por dia" tone={stepsAvg >= 8000 ? "good" : ""} value={num0(stepsAvg)} sub={"média de 7 dias" + (stepsToday != null ? ", hoje " + num0(stepsToday) : "")} />}
      </div>
        <HealthSyncButton />
      <FatigueMap />
      <CoachCard role="personal" />
      <Chips label="Seção" value={tab} onChange={setTab} options={[["treino", "Treino"], ["peso", "Peso"], ["sono", "Sono"]]} />
      {tab === "treino" && (
        <>
          <StartCard />
          <CycleCard />
          <WorkoutLogger />
          <ExerciseChart />
          <Card title={"Treinos de " + monthName(month)} aside={monthWo.length + " treinos"}>
            {!monthWo.length ? <Empty>Sem treinos registrados neste mês.</Empty> : (
              <div className="list">
                {monthWo.map(w => (
                  <div className="li" key={w.id}>
                    <button type="button" className="main linkrow" onClick={() => setEditW(w)}>
                      <div><strong>{w.name || "Treino"}</strong> <span className="muted small num">{WEEKDAYS_SHORT[parseDay(w.date).getDay()]} {fmtShort(w.date)}{w.durationMin ? ", " + w.durationMin + " min" : ""}, ~{workoutKcal(w)} kcal</span></div>
                      <div className="ex-sum">{(w.exercises || []).map(e => e.name + (e.sets || e.reps ? " " + (e.sets || "?") + "×" + (e.reps || "?") : "") + (e.kg ? " @ " + num1(e.kg) + " kg" : "")).join(", ")}</div>
                      {w.note && <div className="ex-sum">{w.note}</div>}
                    </button>
                    <DeleteButton label="Apagar treino" onConfirm={() => d.remove("workouts/" + w.id)} />
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Sheet open={!!editW} onClose={() => setEditW(null)} title="Editar treino">{editW && <WorkoutEditor w={editW} onDone={() => setEditW(null)} />}</Sheet>
        </>
      )}
      {tab === "peso" && (
        <Card title="Peso">
          <LineChart points={d.weights.map(w => ({ date: w.date, value: Number(w.kg) }))} unit=" kg" aria="Evolução do peso" target={goalKg || null} emptyOne="Registre mais um peso para ver o gráfico." emptyNone="Ainda sem pesos registrados." />
          {fc && (
            <div className={"insight " + (fc.stalled ? "warn" : "good")} style={{ marginBottom: 12 }}>
              <span className="dot" aria-hidden="true" />
              <span>
                <b>{Math.abs(fc.perWeek) < 0.05 ? "Peso estável" : (fc.perWeek < 0 ? "A perder " : "A ganhar ") + num1(Math.abs(fc.perWeek)) + " kg por semana"}{fc.eta ? ": chega aos " + num1(goalKg) + " kg por volta de " + fmtDate(fc.eta) + "." : "."}</b>
                <span>{fc.stalled ? "Há três semanas que o peso quase não mexe. Revise as calorias dos últimos dias ou acrescente passos antes de cortar mais." : !fc.eta && goalKg && Math.abs(fc.current - goalKg) >= 0.3 ? "No ritmo atual não se aproxima da meta de " + num1(goalKg) + " kg." : "Calculado com " + fc.points + " pesagens das últimas semanas."}</span>
              </span>
            </div>
          )}
          <WeightForm />
          {ws.length > 0 && <div className="list">{ws.slice(0, 30).map(w => <div className="li" key={w.id}><button type="button" className="main num linkrow" onClick={() => setEditKg(w)}>{fmtDate(w.date)}, {num1(w.kg)} kg</button><DeleteButton label="Apagar peso" onConfirm={() => d.remove("weights/" + w.id)} /></div>)}</div>}
          <EditSheet item={editKg} title={w => "Peso de " + fmtDate(w.date)} onClose={() => setEditKg(null)} path={w => "weights/" + w.id} deleteText="Apagar peso" fields={[{ k: "kg", label: "Peso (kg)", type: "number", step: "0.1" }]} />
        </Card>
      )}
      {tab === "sono" && (
        <Card title="Sono" aside="linha a tracejado = 7 h">
          <MonthBars monthKey={month} byDay={sleepByDay} max={10} good={7} unit=" h" aria="Horas de sono por dia" />
          <SleepForm />
          {monthSleep.length > 0 && <div className="list">{monthSleep.slice().sort((a, b) => b.date.localeCompare(a.date)).map(x => <div className="li" key={x.id}><button type="button" className="main num linkrow" onClick={() => setEditSleep(x)}>{fmtDate(x.date)}, {num1(x.hours)} h</button><DeleteButton label="Apagar sono" onConfirm={() => d.remove("sleep/" + x.id)} /></div>)}</div>}
          <EditSheet item={editSleep} title={x => "Sono de " + fmtDate(x.date)} onClose={() => setEditSleep(null)} path={x => "sleep/" + x.id} deleteText="Apagar este registro" fields={[{ k: "hours", label: "Horas", type: "number", step: "0.25" }]} />
        </Card>
      )}
    </>
  );
}
