// Change a routine block from the day's timeline: only today, or in the routine (every day of
// the same type).
import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "./Toast.jsx";
import { Sheet } from "./kit.jsx";
import { baseBlockOf, routineBlockPatch, routineMovePatch } from "../lib/routineMoves.js";
import { parseDay } from "../lib/dates.js";

export function BlockEdit({ block, day, onClose }) {
  const d = useData();
  const toast = useToast();
  const [start, setStart] = useState(block.start);
  const [end, setEnd] = useState(block.end);
  const [scope, setScope] = useState("day");
  const date = parseDay(day);
  const base = baseBlockOf(d.routine, date, block);
  const wd = date.getDay();
  const typeName = wd === 6 ? "aos sábados" : wd === 0 ? "aos domingos" : "nos dias úteis";
  const valid = /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && end !== start;
  async function save(skip = false) {
    if (!base) return;
    const to = skip ? null : { start, end };
    const patch = scope === "routine" && !skip ? routineBlockPatch(d.routine, date, base, to) : routineMovePatch(d.routine, day, base, to);
    if (patch && (await d.patch("config/routine", patch))) {
      toast(skip ? block.label + " fora " + (scope === "day" ? "só neste dia." : ".") : scope === "routine" ? block.label + ": " + start + "–" + end + " " + typeName + "." : block.label + ": " + start + "–" + end + " só neste dia.");
      onClose();
    }
  }
  return (
    <Sheet open onClose={onClose} title={block.label}>
      <div className="sheet-body">
        {!base ? <p className="muted small" style={{ margin: 0 }}>Este bloco foi criado pelo ajuste do dia e não existe na rotina.</p> : (
          <>
            <div className="inline-form">
              <label className="fld">Início<input type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
              <label className="fld">Fim<input type="time" value={end} onChange={e => setEnd(e.target.value)} /></label>
            </div>
            <div className="lock-modes" role="radiogroup" aria-label="Onde mudar">
              <button type="button" role="radio" aria-checked={scope === "day"} onClick={() => setScope("day")}><b>Só neste dia</b><span>A rotina continua igual nos outros dias.</span></button>
              <button type="button" role="radio" aria-checked={scope === "routine"} onClick={() => setScope("routine")}><b>Na rotina</b><span>Muda {typeName}, a partir de agora.</span></button>
            </div>
            <button type="button" className="btn primary lg block" disabled={!valid} onClick={() => save()}>Salvar</button>
            {scope === "day" && <button type="button" className="btn ghost block" onClick={() => save(true)}>Tirar este bloco só neste dia</button>}
          </>
        )}
      </div>
    </Sheet>
  );
}
