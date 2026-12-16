// "Iniciar trabalho" / "Terminei o trabalho": the real times of the work block of today. Without
// them the app uses the calculated time (after the gym and the gap, or the routine's).
import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "./Toast.jsx";
import { Sheet } from "./kit.jsx";
import { actualPatch, actualsFor, isWorkBlock } from "../lib/dayFlow.js";
import { blocksFor } from "../lib/routine.js";
import { nowHM, todayKey } from "../lib/dates.js";

/** What the button offers now: start, end or nothing. */
export function workAction(routine, now = new Date(), hm = nowHM()) {
  const w = blocksFor(routine, now).find(isWorkBlock);
  if (!w) return null;
  const act = actualsFor(routine, todayKey()) || {};
  const started = act.work && act.work.start;
  const ended = act.work && act.work.end;
  const toMin = x => { const [h, m] = x.split(":").map(Number); return h * 60 + m };
  const soon = toMin(hm) >= toMin(w.start) - 120;
  if (!started && soon && hm < w.end) return { kind: "start", block: w, calc: w.start };
  if (started && !ended && hm >= w.start) return { kind: "end", block: w, calc: w.end };
  return null;
}

export function WorkButton({ routine }) {
  const [open, setOpen] = useState(false);
  const a = workAction(routine);
  if (!a) return null;
  return (
    <>
      <button type="button" className="btn small work-btn" onClick={() => setOpen(true)}>
        {a.kind === "start" ? "Iniciar trabalho" : "Terminei o trabalho"}
        <span className="muted">{a.kind === "start" ? "previsto às " + a.calc : "saída prevista às " + a.calc}</span>
      </button>
      {open && <WorkSheet action={a} onClose={() => setOpen(false)} />}
    </>
  );
}

function WorkSheet({ action, onClose }) {
  const d = useData();
  const toast = useToast();
  const hm = nowHM();
  const start = action.kind === "start";
  // starting: the calculated time, or now when it is already later
  const [time, setTime] = useState(start ? (hm > action.calc ? hm : action.calc) : hm);
  async function save() {
    if (!/^\d{2}:\d{2}$/.test(time)) return;
    if (await d.patch("config/routine", actualPatch(d.routine, todayKey(), "work", start ? "start" : "end", time))) {
      toast(start ? "Trabalho iniciado às " + time + "." : "Saída registrada às " + time + ".");
      onClose();
    }
  }
  return (
    <Sheet open onClose={onClose} title={start ? "Iniciar trabalho" : "Terminei o trabalho"}>
      <div className="sheet-body">
        <p className="muted small" style={{ margin: 0 }}>{start ? "Horário calculado: " + action.calc + ". O resto do dia se ajusta à hora escolhida." : "Saída prevista: " + action.calc + ". O resto do dia se ajusta à hora escolhida."}</p>
        <label className="fld">{start ? "Comecei às" : "Saí às"}<input type="time" value={time} onChange={e => setTime(e.target.value)} /></label>
        <div className="slot-chips">
          <button type="button" aria-pressed={time === hm} onClick={() => setTime(hm)}>Agora ({hm})</button>
          <button type="button" aria-pressed={time === action.calc} onClick={() => setTime(action.calc)}>{start ? "Calculado" : "Previsto"} ({action.calc})</button>
        </div>
        <button type="button" className="btn primary lg block" onClick={save}>Confirmar</button>
      </div>
    </Sheet>
  );
}
