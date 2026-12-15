// When a commitment lands on the gym (or another protected block): choose where each one goes,
// skip the block today, or cancel the commitment.
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "./Toast.jsx";
import { Sheet } from "./kit.jsx";
import { dayAgenda, placeOptions } from "../lib/agenda.js";
import { localEvent } from "../lib/calendarSync.js";
import { routineMovePatch } from "../lib/routineMoves.js";
import { fmtShort, todayKey } from "../lib/dates.js";

/** Gym clashes of one day, optionally only those of one commitment. */
export function gymClashes(d, day, eventId = null, extraEvents = []) {
  const events = [...d.events.filter(e => !extraEvents.some(x => x.id === e.id)), ...extraEvents];
  const ag = dayAgenda({ routine: d.routine, events, tasks: d.tasks, config: d.config || {} }, day);
  return { agenda: ag, clashes: ag.clashes.filter(c => c.kind === "gym" && (!eventId || c.item.id === eventId)) };
}

export function ClashResolver({ open, clash, day, onClose }) {
  const d = useData();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const tk = todayKey();
  const nowMin = day === tk ? new Date().getHours() * 60 + new Date().getMinutes() : null;
  const data = useMemo(() => {
    if (!clash) return null;
    const { agenda } = gymClashes(d, day);
    // the same block and commitment in the fresh agenda (ids and times identify them)
    const block = agenda.items.find(x => x.kind === "block" && x.label === clash.block.label && x.start === clash.block.start) || clash.block;
    const item = agenda.items.find(x => x.id === clash.item.id && x.start === clash.item.start) || clash.item;
    return {
      block, item,
      blockOpts: placeOptions(agenda, block, block.endMin - block.startMin, nowMin),
      itemOpts: placeOptions(agenda, item, item.endMin - item.startMin, nowMin)
    };
  }, [clash, d.routine, d.events, d.tasks, day]);
  if (!clash || !data) return <Sheet open={false} onClose={onClose} title="" />;
  const local = clash.item.kind === "event" && d.events.some(e => e.id === clash.item.id && e.sourceId === "goodlife");
  const task = clash.item.kind === "task";
  const name = data.block.label || "o treino";

  async function run(fn, msg) {
    setBusy(true);
    const ok = await fn();
    setBusy(false);
    if (ok !== false) { toast(msg); onClose() }
  }
  const moveBlock = to => run(() => d.patch("config/routine", routineMovePatch(d.routine, day, data.block, to)), to ? name + " passa para as " + to.start + (day === tk ? " só hoje." : " só nesse dia.") : name + " fica de fora " + (day === tk ? "hoje." : "nesse dia."));
  const moveItem = to => run(async () => {
    if (task) return d.patch("tasks/" + clash.item.id, { time: to.start });
    const ev = d.events.find(e => e.id === clash.item.id);
    const minutes = data.item.endMin - data.item.startMin;
    const n = localEvent({ title: ev.title, day, time: to.start, minutes, location: ev.location || "" });
    return d.patch("events/" + ev.id, { start: n.start, end: n.end });
  }, clash.item.title + " passa para as " + to.start + ".");
  const cancel = () => run(() => (task ? d.remove("tasks/" + clash.item.id) : d.remove("events/" + clash.item.id)), clash.item.title + " cancelado.");

  return (
    <Sheet open={open} onClose={onClose} title="Resolver o choque">
      <div className="sheet-body">
        <p style={{ margin: 0 }}><b>{clash.item.title}</b> ({clash.item.start}–{clash.item.end}) coincide com <b>{name}</b> ({data.block.start}–{data.block.end}){day !== tk ? ", " + fmtShort(day) : ""}.</p>

        <p className="food-sec">Mudar {name.toLowerCase()} de lugar</p>
        {data.blockOpts.length ? <div className="slot-chips">{data.blockOpts.map(o => <button key={o.start} type="button" disabled={busy} onClick={() => moveBlock(o)}>{o.start}–{o.end}</button>)}</div>
          : <p className="muted small" style={{ margin: 0 }}>Não há outro espaço livre com tempo suficiente nesse dia.</p>}

        {(local || task) && (
          <>
            <p className="food-sec">Mudar {clash.item.title}</p>
            {data.itemOpts.length ? <div className="slot-chips">{data.itemOpts.map(o => <button key={o.start} type="button" disabled={busy} onClick={() => moveItem(o)}>{o.start}–{o.end}</button>)}</div>
              : <p className="muted small" style={{ margin: 0 }}>Não há outro espaço livre para ele nesse dia.</p>}
          </>
        )}
        {!local && !task && <p className="muted small" style={{ margin: 0 }}>Este compromisso vem do seu calendário (Google ou celular): para o mudar ou cancelar, faça isso lá.</p>}

        <div className="btn-row">
          <button type="button" className="btn ghost" disabled={busy} onClick={() => moveBlock(null)}>Saltar {name.toLowerCase()} {day === tk ? "hoje" : "nesse dia"}</button>
          {(local || task) && (confirmCancel
            ? <button type="button" className="btn del-block armed" disabled={busy} onClick={cancel}>Toque outra vez para cancelar</button>
            : <button type="button" className="btn del-block" disabled={busy} onClick={() => setConfirmCancel(true)}>Cancelar {clash.item.title}</button>)}
        </div>
        <button type="button" className="linklike small" onClick={onClose}>Deixar como está</button>
      </div>
    </Sheet>
  );
}
