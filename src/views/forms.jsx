import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Field, NumInput, Segmented } from "../ui/kit.jsx";
import { TYPE_LABEL, categoriesFor } from "../lib/finance.js";
import { todayKey, monthLabel, currentMonthKey } from "../lib/dates.js";
import { money, num1, round2, toNum } from "../lib/format.js";

/** Expense / income / investment form. */
export function TxForm({ fixedType, defaultDate, onDone }) {
  const d = useData();
  const toast = useToast();
  const [type, setType] = useState(fixedType || "out");
  const fixedSet = new Set(((d.config && d.config.budget) || []).filter(x => x.fixed).map(x => x.cat));
  const cats = type === "out" ? [...categoriesFor(d.config, type)].sort((x, y) => fixedSet.has(x) - fixedSet.has(y)) : categoriesFor(d.config, type);
  const [f, setF] = useState({ date: defaultDate || todayKey(), amount: "", category: cats[0] || "", note: "", shared: false, debtId: "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const split = (d.config && d.config.householdSplit) || 1;
  const debts = d.debts.filter(x => !x.closed);
  const category = cats.includes(f.category) ? f.category : cats[0] || "";

  async function submit(e) {
    e.preventDefault();
    const amount = round2(toNum(f.amount));
    if (!(amount > 0)) return toast("Indica um valor maior que zero.");
    const data = { type, date: f.date, month: f.date.slice(0, 7), category, amount, note: f.note.trim() };
    if (type === "out" && f.shared && split > 1) { data.totalAmount = amount; data.splitBy = split; data.amount = round2(amount / split) }
    const autoDebt = d.debts.find(x => !x.closed && x.category && x.category === category);
    if (type === "out" && (f.debtId || autoDebt)) data.debtId = f.debtId || autoDebt.id;
    const id = await d.add("transactions", data);
    if (!id) return;
    toast(TYPE_LABEL[type] + " de " + money(data.amount) + " registada" + (data.month !== currentMonthKey() ? " em " + monthLabel(data.month) : "") + ".");
    setF(s => ({ ...s, amount: "", note: "", shared: false, debtId: "" }));
    onDone && onDone();
  }

  return (
    <form className="f" onSubmit={submit}>
      {!fixedType && <Segmented label="Tipo" value={type} onChange={setType} options={[["out", "Saída"], ["in", "Entrada"], ["invest", "Investimento"]]} />}
      <div className="row">
        <Field label="Valor (€)"><NumInput step="0.01" min="0.01" required value={f.amount} onChange={v => set("amount", v)} /></Field>
        <Field label={type === "invest" ? "Onde" : "Categoria"}>
          <select value={category} onChange={e => set("category", e.target.value)}>{cats.map(c => <option key={c}>{c}</option>)}</select>
        </Field>
      </div>
      <div className="row">
        <Field label="Data"><input type="date" required value={f.date} onChange={e => set("date", e.target.value)} /></Field>
        <Field label="Nota"><input type="text" maxLength={80} value={f.note} onChange={e => set("note", e.target.value)} placeholder="ex.: almoço" /></Field>
      </div>
      {type === "out" && split > 1 && (
        <label className="check"><input type="checkbox" checked={f.shared} onChange={e => set("shared", e.target.checked)} /> Despesa da casa: registar só a minha parte (÷{split})</label>
      )}
      {type === "out" && debts.length > 0 && (
        <Field label="Conta como prestação de">
          <select value={f.debtId} onChange={e => set("debtId", e.target.value)}>
            <option value="">— nenhuma —</option>
            {debts.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
      )}
      <div><button className="btn primary" type="submit">Registar {TYPE_LABEL[type].toLowerCase()}</button></div>
    </form>
  );
}

export function WeightForm({ onDone }) {
  const d = useData();
  const toast = useToast();
  const [date, setDate] = useState(todayKey());
  const [kg, setKg] = useState("");
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      const v = round2(toNum(kg));
      if (!(v > 20)) return toast("Indica o peso em kg.");
      if (await d.save("weights/" + date, { date, kg: v })) { toast("Peso guardado: " + num1(v) + " kg."); setKg(""); onDone && onDone() }
    }}>
      <div className="row">
        <Field label="Data"><input type="date" required value={date} onChange={e => setDate(e.target.value)} /></Field>
        <Field label="Peso (kg)"><NumInput step="0.1" min="30" max="250" required value={kg} onChange={setKg} /></Field>
      </div>
      <div><button className="btn primary" type="submit">Guardar peso</button> <span className="muted small">de manhã, em jejum</span></div>
    </form>
  );
}

export function SleepForm({ onDone }) {
  const d = useData();
  const toast = useToast();
  const [date, setDate] = useState(todayKey());
  const [hours, setHours] = useState("");
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      const h = round2(toNum(hours));
      if (!(h > 0)) return toast("Indica as horas dormidas.");
      if (await d.save("sleep/" + date, { date, month: date.slice(0, 7), hours: h })) { toast("Sono guardado: " + num1(h) + " h."); setHours(""); onDone && onDone() }
    }}>
      <div className="row">
        <Field label="Manhã em que acordaste"><input type="date" required value={date} onChange={e => setDate(e.target.value)} /></Field>
        <Field label="Horas dormidas"><NumInput step="0.25" min="0" max="16" required value={hours} onChange={setHours} placeholder="ex.: 7,25" /></Field>
      </div>
      <div><button className="btn primary" type="submit">Guardar sono</button></div>
    </form>
  );
}

/** Water is one document per day holding the ml total, so a tap is a single write. */
export function useWater(date = todayKey()) {
  const d = useData();
  const doc = d.water.find(w => w.date === date);
  const ml = (doc && doc.ml) || 0;
  const addMl = delta => d.save("water/" + date, { date, ml: Math.max(0, ml + delta) });
  return { ml, addMl };
}

export function WaterButtons({ date, target }) {
  const { ml, addMl } = useWater(date);
  return (
    <div className="water">
      <div className="bar-top"><span>Água</span><span className="num">{num1(ml / 1000)} / {num1((target || 2000) / 1000)} L</span></div>
      <div className="track"><div className={"fill accent"} style={{ width: Math.min(100, (ml / (target || 2000)) * 100) + "%" }} /></div>
      <div className="water-btns">
        <button className="btn" type="button" onClick={() => addMl(250)}>+ copo 250 ml</button>
        <button className="btn" type="button" onClick={() => addMl(500)}>+ garrafa 500 ml</button>
        {ml > 0 && <button className="btn icon" type="button" onClick={() => addMl(-250)} aria-label="Tirar 250 ml">−</button>}
      </div>
    </div>
  );
}
