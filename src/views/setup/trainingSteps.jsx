// Setup steps for training: where, with what, how often, and a ready-made plan to accept or tweak.
import { useEffect, useMemo, useState } from "react";
import { ChoiceCards, ChipSelect } from "../../ui/controls.jsx";
import { Sheet } from "../../ui/kit.jsx";
import { Ico } from "../../ui/icons.jsx";
import { EQUIPMENT, FULL_GYM, HOME_PRESETS, LIMITATIONS, SLOTS } from "../../catalog/exercises.js";
import { GOALS, LEVELS, SPLITS, generateProgram, splitOptions, alternatives, dayMinutes } from "../../lib/program.js";
import { equipmentFor, trainingGoalFor } from "../../lib/setupPlan.js";
import { WEEKDAYS_SHORT } from "../../lib/dates.js";

const WEEK = [1, 2, 3, 4, 5, 6, 0];

function PlaceBody({ a, set }) {
  return <ChoiceCards label="Onde treinas" columns={1} value={a.training.place} onChange={v => set("training.place", v)} tone="train"
    options={[
      { id: "gym", title: "No ginásio", desc: "Máquinas, barras e halteres à disposição.", icon: "training" },
      { id: "home", title: "Em casa", desc: "Com o que tiveres: elásticos, halteres ou só o corpo.", icon: "home" },
      { id: "both", title: "Nos dois", desc: "Ginásio na maior parte, casa quando não dá. Adapto o treino do dia.", icon: "swap" }
    ]} />;
}

function GymEqBody({ a, set }) {
  const val = a.training.gymEquipment || FULL_GYM;
  return (
    <>
      <ChoiceCards label="Equipamento do ginásio" multi columns={3} tone="train" value={val} onChange={v => set("training.gymEquipment", v)}
        options={EQUIPMENT.map(e => ({ id: e.id, title: e.label.replace(/ \(.*\)/, ""), icon: e.id }))} />
      {val.length < FULL_GYM.length && <button type="button" className="btn soft small" style={{ justifySelf: "start" }} onClick={() => set("training.gymEquipment", FULL_GYM)}>Marcar tudo outra vez</button>}
    </>
  );
}

function HomeEqBody({ a, set }) {
  const eq = a.training.homeEquipment || [];
  const preset = HOME_PRESETS.find(p => p.equipment.length === eq.length && p.equipment.every(x => eq.includes(x)));
  return (
    <>
      <ChoiceCards label="Equipamento em casa" columns={1} tone="train" value={preset ? preset.id : null} onChange={id => set("training.homeEquipment", HOME_PRESETS.find(p => p.id === id).equipment)}
        options={HOME_PRESETS.map(p => ({ id: p.id, title: p.label, icon: p.equipment[0] || "stretch" }))} />
      <p className="field-lbl">Ou escolhe peça a peça</p>
      <ChipSelect label="Equipamento em casa" multi small value={eq} onChange={v => set("training.homeEquipment", v)}
        options={EQUIPMENT.filter(e => !["machines", "cable"].includes(e.id)).map(e => [e.id, e.label.replace(/ \(.*\)/, "")])} />
    </>
  );
}

function DaysBody({ a, set }) {
  const days = a.training.days || [];
  return (
    <>
      <ChipSelect label="Dias de treino" multi value={days} onChange={v => set("training.days", v.slice().sort((x, y) => x - y))}
        options={WEEK.map(n => [n, WEEKDAYS_SHORT[n]])} />
      <p className="callout train">{days.length ? <><b>{days.length} {days.length === 1 ? "dia" : "dias"} por semana.</b> {days.length >= 5 ? "Plano dividido por grupos musculares." : days.length === 4 ? "Plano superior e inferior." : "Plano de corpo inteiro, o melhor para poucos dias."}</> : "Escolhe os dias em que costumas treinar."}</p>
      <p className="field-lbl">Quanto tempo tens por treino?</p>
      <ChipSelect label="Minutos por treino" value={Number(a.training.minutes)} onChange={v => set("training.minutes", v)} options={[[30, "30 min"], [45, "45 min"], [60, "1 hora"], [75, "1h15"], [90, "1h30"]]} />
    </>
  );
}

function LevelBody({ a, set }) {
  const goal = a.training.goal || trainingGoalFor(a.body.goal, a.training.place);
  return (
    <>
      <ChoiceCards label="Experiência" columns={1} tone="train" value={a.training.level} onChange={v => set("training.level", v)}
        options={LEVELS.map(([id, title, desc], k) => ({ id, title, desc, icon: ["walk", "run", "bolt"][k] }))} />
      <p className="field-lbl">Objetivo do treino</p>
      <ChipSelect label="Objetivo do treino" small value={goal} onChange={v => set("training.goal", v)} options={GOALS.map(([id, l]) => [id, l])} />
      <p className="field-lbl">Alguma zona que costuma doer?</p>
      <ChipSelect label="Limitações" multi small value={a.training.limitations || []} onChange={v => set("training.limitations", v)} options={LIMITATIONS.map(l => [l.id, l.label])} />
    </>
  );
}

const sigOf = (t, goal) => JSON.stringify([t.days, t.minutes, t.level, t.limitations, t.place, t.gymEquipment, t.homeEquipment, t.split, goal]);

function PlanBody({ a, set, ctx }) {
  const t = a.training;
  const goal = t.goal || trainingGoalFor(a.body.goal, t.place);
  const sig = sigOf(t, goal);
  const [swapFor, setSwapFor] = useState(null);
  const program = useMemo(() => generateProgram({ days: (t.days || []).length || 3, minutes: t.minutes, goal, level: t.level, split: t.split, equipment: equipmentFor(t), limitations: t.limitations }), [sig]);
  useEffect(() => {
    if (t.keepCurrent) return;
    if (t.planSig !== sig) { set("training.plan", program.days); set("training.planSig", sig); set("training.notes", program.notes); if (!t.split) set("training.split", program.split) }
  }, [sig, t.keepCurrent]);
  const plan = t.planSig === sig && t.plan ? t.plan : program.days;
  const options = splitOptions((t.days || []).length || 3);
  const current = a.meta.hadPlan ? (t.keepCurrent ? "keep" : "new") : "new";

  function swap(dayIdx, exIdx, ex) {
    const next = plan.map((dd, i) => i !== dayIdx ? dd : { ...dd, exercises: dd.exercises.map((e, j) => j !== exIdx ? e : { ...e, id: ex.id, name: ex.name }) });
    set("training.plan", next);
    setSwapFor(null);
  }

  return (
    <>
      {a.meta.hadPlan && (
        <ChoiceCards label="Plano" columns={2} tone="train" value={current} onChange={v => set("training.keepCurrent", v === "keep")}
          options={[{ id: "new", title: "Plano novo", desc: "Feito à medida das tuas respostas.", icon: "sparkles" }, { id: "keep", title: "Manter o meu", desc: "Os teus dias e exercícios, como estão.", icon: "check" }]} />
      )}
      {t.keepCurrent ? (
        <div className="prog">
          <p className="callout train">O teu plano fica igual. As cargas e o histórico continuam, e a app passa a saber trocar exercícios e adaptar o treino a casa.</p>
          {((ctx.d.config && ctx.d.config.workoutPlan) || []).map((day, i) => (
            <div className="prog-day" key={i}>
              <h3>{day.name}<span>{(day.exercises || []).length} exercícios</span></h3>
              {(day.exercises || []).map((e, j) => <div className="prog-ex" key={j}><span className="n">{e.name}</span><span className="p num">{e.sets} × {e.reps}</span><span /></div>)}
            </div>
          ))}
        </div>
      ) : (
        <>
          {options.length > 1 && <ChipSelect label="Divisão" small value={t.split || program.split} onChange={v => set("training.split", v)} options={options.map(id => [id, SPLITS[id]])} />}
          <div className="prog">
            {plan.map((day, i) => (
              <div className="prog-day" key={i}>
                <h3>{day.name}<span>cerca de {dayMinutes(day)} min</span></h3>
                {day.exercises.map((e, j) => (
                  <div className="prog-ex" key={j}>
                    <span className="n">{e.name}</span>
                    <span className="p num">{e.sets} × {e.reps}</span>
                    <button type="button" className="swap" aria-label={"Trocar " + e.name} onClick={() => setSwapFor({ i, j, e })}><Ico name="swap" size={18} /></button>
                  </div>
                ))}
              </div>
            ))}
          </div>
          {(t.notes || program.notes).map((n, k) => <p key={k} className="callout train">{n}</p>)}
        </>
      )}
      <Sheet open={!!swapFor} onClose={() => setSwapFor(null)} title={swapFor ? "Trocar " + swapFor.e.name : ""}>
        {swapFor && (
          <div className="swap-list">
            <p className="muted small">Exercícios para o mesmo músculo ({(SLOTS[swapFor.e.slot] || {}).muscle || "mesmo grupo"}) com o teu equipamento.</p>
            {alternatives(swapFor.e.id || swapFor.e.slot, { equipment: equipmentFor(t), limitations: t.limitations, exclude: plan[swapFor.i].exercises.map(x => x.id) }).slice(0, 8).map(ex => (
              <button key={ex.id} type="button" onClick={() => swap(swapFor.i, swapFor.j, ex)}>{ex.name}<span>{ex.needs.length ? ex.needs.map(n => (EQUIPMENT.find(q => q.id === n) || {}).label || n).join(", ").replace(/ \(.*?\)/g, "") : "Peso do corpo"}</span></button>
            ))}
          </div>
        )}
      </Sheet>
    </>
  );
}

export const trainingSteps = [
  { id: "place", title: "Onde treinas?", Body: PlaceBody },
  { id: "gym-eq", title: "O que tem o teu ginásio?", hint: "Está tudo marcado. Tira o que não houver.", Body: GymEqBody, when: a => a.training.place !== "home", valid: a => (a.training.gymEquipment || []).length > 0 || "Escolhe pelo menos uma opção." },
  { id: "home-eq", title: "O que tens em casa?", Body: HomeEqBody, when: a => a.training.place !== "gym" },
  { id: "days", title: "Em que dias treinas?", Body: DaysBody, valid: a => (a.training.days || []).length > 0 || "Escolhe pelo menos um dia." },
  { id: "level", title: "Há quanto tempo treinas?", Body: LevelBody },
  { id: "plan", title: a => (a.training.keepCurrent ? "O teu plano de treino" : "O teu plano está pronto"), hint: a => (a.training.keepCurrent ? "" : "Séries e repetições escolhidas para o teu objetivo e tempo. Toca no ícone para trocar um exercício."), Body: PlanBody, cta: "Fica este" }
];

