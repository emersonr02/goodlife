// Two-tap logging: expenses on a numpad with the category already guessed, weight and sleep
// pre-filled with the most likely value.
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Numpad, Stepper, ChipSelect } from "../ui/controls.jsx";
import { todayKey, shiftDay, monthLabel, currentMonthKey } from "../lib/dates.js";
import { money, num1, numH, round2 } from "../lib/format.js";
import { rankCategories, commonAmounts, parseQuick } from "../lib/quickLog.js";
import { plannedSleep } from "../lib/today.js";

const toNum = v => Number(String(v || "").replace(",", ".")) || 0;

export function ExpensePad({ onDone }) {
  const d = useData();
  const toast = useToast();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [cat, setCat] = useState(null);
  const [date, setDate] = useState(todayKey());
  const [shared, setShared] = useState(false);
  const split = (d.config && d.config.householdSplit) || 1;
  const parsedNote = parseQuick(note);
  const value = toNum(amount) || (parsedNote.amount || 0);
  const ranked = useMemo(() => rankCategories(d.tx, d.config, { note: parsedNote.note, amount: value, date }), [d.tx, d.config, parsedNote.note, value, date]);
  const category = cat && ranked.includes(cat) ? cat : ranked[0];
  const chips = useMemo(() => category ? commonAmounts(d.tx, category) : [], [d.tx, category]);
  const fixed = new Set(((d.config && d.config.budget) || []).filter(b => b.fixed).map(b => b.cat));

  async function save() {
    if (!(value > 0)) return toast("Escreve o valor.");
    if (!category) return toast("Cria primeiro as categorias do orçamento em Finanças.");
    const data = { type: "out", date, month: date.slice(0, 7), category, amount: round2(value), note: parsedNote.note.trim() };
    if (shared && split > 1) { data.totalAmount = data.amount; data.splitBy = split; data.amount = round2(data.amount / split) }
    const debt = (d.debts || []).find(x => !x.closed && x.category === category);
    if (debt) data.debtId = debt.id;
    if (await d.add("transactions", data)) {
      toast(money(data.amount) + " em " + category + (data.month !== currentMonthKey() ? " (" + monthLabel(data.month) + ")" : "") + ".");
      onDone && onDone();
    }
  }

  return (
    <div className="sheet-body">
      <div className="amount-display">
        <span><span className={"big num" + (value ? "" : " empty")}>{value ? (amount || String(value).replace(".", ",")) : "0"}</span><span className="cur">€</span></span>
        <input className="note-input" type="text" maxLength={60} value={note} onChange={e => setNote(e.target.value)} placeholder="Em quê? (opcional)" aria-label="Descrição" />
      </div>
      {chips.length > 0 && !amount && <div className="preset-row">{chips.map(c => <button key={c} type="button" className="btn soft small" onClick={() => setAmount(String(c).replace(".", ","))}>{money(c)}</button>)}</div>}
      <div className="cat-chips" role="group" aria-label="Categoria">
        {ranked.map(c => <button key={c} type="button" aria-pressed={c === category} onClick={() => setCat(c)}>{c}{fixed.has(c) ? " (fixo)" : ""}</button>)}
      </div>
      <Numpad value={amount} onChange={setAmount} onEnter={save} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <ChipSelect label="Dia" small value={date} onChange={setDate} options={[[todayKey(), "Hoje"], [shiftDay(todayKey(), -1), "Ontem"]]} />
        {split > 1 && <label className="check small"><input type="checkbox" checked={shared} onChange={e => setShared(e.target.checked)} />Da casa (÷{split})</label>}
      </div>
      <button type="button" className="btn money lg block" onClick={save}>Registar {value ? money(shared && split > 1 ? value / split : value) : "gasto"}</button>
    </div>
  );
}

export function WeightQuick({ onDone }) {
  const d = useData();
  const toast = useToast();
  const last = d.weights.slice().sort((a, b) => b.date.localeCompare(a.date))[0];
  const [kg, setKg] = useState(last ? Number(last.kg) : 75);
  const tk = todayKey();
  return (
    <div className="sheet-body">
      <Stepper label="Peso" unit="kg" value={kg} onChange={setKg} min={30} max={250} step={0.1} decimals={1} />
      <p className="muted small" style={{ textAlign: "center" }}>{last ? "Última pesagem: " + num1(last.kg) + " kg." : ""} De manhã, em jejum, depois da casa de banho.</p>
      <button type="button" className="btn primary lg block" onClick={async () => {
        if (!(kg > 20)) return toast("Indica o peso.");
        if (await d.save("weights/" + tk, { date: tk, kg: round2(kg) })) { toast("Peso guardado: " + num1(kg) + " kg."); onDone && onDone() }
      }}>Guardar {num1(kg)} kg</button>
    </div>
  );
}

export function SleepQuick({ onDone }) {
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const est = plannedSleep(d.routine, new Date()) || 7.5;
  const existing = d.sleep.find(s => s.date === tk);
  const [h, setH] = useState(existing ? existing.hours : est);
  return (
    <div className="sheet-body">
      <Stepper label="Horas de sono" unit="h" value={h} onChange={setH} min={0} max={16} step={0.25} decimals={2} />
      <ChipSelect label="Atalhos" small value={h} onChange={setH} options={[[6, "6 h"], [6.5, "6,5 h"], [7, "7 h"], [7.5, "7,5 h"], [8, "8 h"], [8.5, "8,5 h"]]} />
      <p className="muted small">A noite que acabou hoje de manhã. Pela tua rotina seriam {numH(est)} h.</p>
      <button type="button" className="btn sleep lg block" onClick={async () => {
        if (!(h > 0)) return toast("Indica as horas.");
        if (await d.save("sleep/" + tk, { date: tk, month: tk.slice(0, 7), hours: round2(h) })) { toast("Sono guardado: " + numH(h) + " h."); onDone && onDone() }
      }}>Guardar {numH(h)} h</button>
    </div>
  );
}
