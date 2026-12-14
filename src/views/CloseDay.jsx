// "Fechar o dia": one sheet at night with what probably happened, already filled in from the
// plan. Each part is a choice; untouched parts stay "por registar".
import { JournalLine } from "./Life.jsx";
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Sheet } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { closeDayPlan } from "../lib/closeDay.js";
import { useWater } from "./forms.jsx";
import { money, num0, num1 } from "../lib/format.js";
import { shiftDay, todayKey, fmtShort } from "../lib/dates.js";

/** The day being closed: today, or yesterday until 4 in the morning. */
export function closingDay(now = new Date()) {
  return now.getHours() < 4 ? shiftDay(todayKey(), -1) : todayKey();
}

function Choice({ options, value, onChange, label }) {
  return (
    <div className="chipset cd-choice" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(value === v ? null : v)}>{l}</button>)}
    </div>
  );
}

function Part({ icon, tone, title, children }) {
  return (
    <section className={"cd-part tone-" + tone}>
      <span className="cd-ico"><Ico name={icon} size={20} /></span>
      <div className="cd-body"><h3>{title}</h3>{children}</div>
    </section>
  );
}

export function CloseDay({ onClose }) {
  const d = useData();
  const toast = useToast();
  const day = closingDay();
  const plan = useMemo(() => closeDayPlan(d, day), [d.workouts, d.tx, d.foodLog, d.water, d.closures, d.tasks, d.config, d.routine, day]);
  const water = useWater(day);
  const [workout, setWorkout] = useState(null);
  const [spend, setSpend] = useState(null);
  const [food, setFood] = useState(null);
  const [busy, setBusy] = useState(false);
  const p = plan.workout.planned;
  const fo = plan.food.options || [];

  async function close() {
    setBusy(true);
    const writes = [];
    if (workout === "done" && p) { const { assumed, ...w } = p; writes.push(d.add("workouts", { ...w, month: day.slice(0, 7), source: "fechar-o-dia" })) }
    const pick = fo.find(o => o.id === food);
    if (pick) pick.items.forEach(it => writes.push(d.add("foodLog", { ...it, date: day })));
    writes.push(d.save("closures/" + day, {
      date: day, closedAt: new Date().toISOString(),
      workout: plan.workout.done ? "logged" : workout, noSpend: spend === "none", food: plan.food.logged ? "logged" : food
    }));
    const ok = (await Promise.all(writes)).every(Boolean);
    setBusy(false);
    if (ok) { toast("Dia fechado. Bom descanso."); onClose() }
  }

  return (
    <Sheet open onClose={onClose} title={"Fechar o dia" + (day === todayKey() ? "" : ", " + fmtShort(day))}>
      <div className="cd">
        {plan.closed && <p className="muted small">Já fechaste este dia. Podes confirmar de novo o que mudou.</p>}

        {(plan.workout.done || p) && (
          <Part icon="training" tone="train" title="Treino">
            {plan.workout.done
              ? <p>Registado: {plan.workout.done.name}.</p>
              : <>
                <p className="muted">{p.name}: {p.exercises.map(e => e.name).join(", ")}.</p>
                <Choice label="Treino" value={workout} onChange={setWorkout} options={[["done", "Fiz o treino do plano"], ["skipped", "Não treinei"]]} />
                {workout === "done" && <p className="muted small">Fica com as cargas sugeridas. Se mudaste alguma, corrige-a no Treino.</p>}
              </>}
          </Part>
        )}

        <Part icon="money" tone="money" title="Gastos">
          {plan.spending.list.length
            ? <p>{money(plan.spending.total)} em {plan.spending.list.length === 1 ? "1 registo" : plan.spending.list.length + " registos"}: {plan.spending.list.map(t => t.category).join(", ")}.</p>
            : <>
              <p className="muted">Nada registado hoje.</p>
              <Choice label="Gastos" value={spend} onChange={setSpend} options={[["none", "Não gastei nada"]]} />
              {spend !== "none" && <p className="muted small">Se gastaste, regista com o botão + antes de fechar.</p>}
            </>}
        </Part>

        <Part icon="food" tone="food" title="Comida">
          {plan.food.logged
            ? <p>{num0(plan.food.logged.kcal)} kcal e {num0(plan.food.logged.protein)} g de proteína registados.</p>
            : fo.length
              ? <>
                <p className="muted">Nada registado. Foi um destes?</p>
                <Choice label="Comida" value={food} onChange={setFood} options={fo.map(o => [o.id, o.label + " (" + o.kcal + " kcal)"])} />
              </>
              : <p className="muted">Nada registado. Quando registares refeições alguns dias, a app passa a propor o teu dia de sempre.</p>}
        </Part>

        <Part icon="water" tone="sleep" title="Água">
          <p>{num1(water.ml / 1000)} L</p>
          <div className="cd-water">
            <button type="button" className="btn soft small" onClick={() => water.addMl(250)}>+ 250 ml</button>
            <button type="button" className="btn soft small" onClick={() => water.addMl(500)}>+ 500 ml</button>
          </div>
        </Part>

        {plan.tomorrow.tasks.length > 0 && (
          <Part icon="tasks" tone="ink" title="Amanhã">
            <p>{plan.tomorrow.tasks.map(t => t.title + (t.time ? " às " + t.time : "")).join(", ")}.</p>
          </Part>
        )}

        <Part icon="journal" tone="ink" title="Diário">
          <JournalLine day={day} compact />
        </Part>

        <button type="button" className="btn primary lg" onClick={close} disabled={busy}>Fechar o dia</button>
      </div>
    </Sheet>
  );
}
