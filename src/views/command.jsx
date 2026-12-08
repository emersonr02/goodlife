// One line for anything: "amanhã 15h dentista", "gastei 12 no almoço", "pesei 76,2".
// Shows what it understood while the person types; Enter saves it.
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Ico } from "../ui/icons.jsx";
import { parseCommand, labelDay } from "../lib/nlp.js";
import { rankCategories } from "../lib/quickLog.js";
import { money, numH, round2 } from "../lib/format.js";
import { todayKey } from "../lib/dates.js";
import { localEvent } from "../lib/calendarSync.js";

const KIND = {
  expense: ["money", "money"], income: ["money", "cash"], weight: ["ink", "weight"], sleep: ["sleep", "sleep"],
  water: ["sleep", "water"], food: ["food", "food"], task: ["ink", "tasks"], event: ["ink", "calendar"]
};
const EXAMPLES = ["amanhã 15h dentista", "gastei 12 no almoço", "ligar ao banco sexta", "pesei 76,2", "dormi 7h30", "comi 2 ovos"];

/** What will be saved, in words, with the category already chosen for money. */
function describe(p, d) {
  if (!p) return null;
  if (p.kind === "expense" || p.kind === "income") {
    const type = p.kind === "income" ? "in" : "out";
    const cat = rankCategories(d.tx, d.config, { note: p.note, amount: p.amount, date: p.date, type })[0];
    return { ...p, category: cat, text: (p.kind === "income" ? "Entrada de " : "Gasto de ") + money(p.amount) + (cat ? " em " + cat : "") + (p.note ? " (" + p.note + ")" : "") + (p.date !== todayKey() ? ", " + labelDay(p.date) : "") };
  }
  if (p.kind === "task" || p.kind === "event") return { ...p, text: p.title + (p.due ? ", " + labelDay(p.due) : "") + (p.time ? " às " + p.time : "") + (p.minutes && p.kind === "event" ? " (" + p.minutes + " min)" : "") + (p.repeat !== "none" ? ", repete" : "") };
  if (p.kind === "weight") return { ...p, text: "Peso de hoje: " + String(p.kg).replace(".", ",") + " kg" };
  if (p.kind === "sleep") return { ...p, text: "Sono desta noite: " + numH(p.hours) + " h" };
  if (p.kind === "water") return { ...p, text: "Água: +" + p.ml + " ml" };
  if (p.kind === "food") return { ...p, text: "Procurar " + p.query + (p.grams ? " (" + p.grams + " g)" : p.count ? " (" + p.count + ")" : "") };
  return null;
}

export function CommandBar({ onDone, onFood, autoFocus = false }) {
  const d = useData();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const r = useMemo(() => describe(parseCommand(text), d), [text, d.tx, d.config]);

  async function run(e) {
    e && e.preventDefault();
    if (!r || busy) return;
    if (r.kind === "food") { onFood && onFood({ query: r.query, grams: r.grams, count: r.count }); return }
    setBusy(true);
    let ok = false;
    if (r.kind === "expense" || r.kind === "income") {
      if (!r.category) { setBusy(false); return toast("Cria primeiro as categorias do orçamento em Finanças.") }
      const data = { type: r.kind === "income" ? "in" : "out", date: r.date, month: r.date.slice(0, 7), category: r.category, amount: round2(r.amount), note: r.note || "" };
      const debt = (d.debts || []).find(x => !x.closed && x.category === r.category);
      if (debt && data.type === "out") data.debtId = debt.id;
      ok = !!(await d.add("transactions", data));
    } else if (r.kind === "weight") ok = await d.save("weights/" + r.date, { date: r.date, kg: r.kg });
    else if (r.kind === "sleep") ok = await d.save("sleep/" + r.date, { date: r.date, month: r.date.slice(0, 7), hours: r.hours });
    else if (r.kind === "water") {
      const cur = (d.water.find(w => w.date === r.date) || {}).ml || 0;
      ok = await d.save("water/" + r.date, { date: r.date, ml: cur + r.ml });
    } else if (r.kind === "event" && r.time && r.due) {
      ok = await d.save("events/" + d.newId("events"), localEvent({ title: r.title, day: r.due, time: r.time, minutes: r.minutes || 60 }));
    } else {
      const task = { title: r.title, due: r.due || "", repeat: r.repeat || "none", project: "", notes: "", done: false };
      if (r.time) { task.time = r.time; task.minutes = r.minutes || (r.kind === "event" ? 60 : 30) }
      ok = !!(await d.add("tasks", task));
    }
    setBusy(false);
    if (ok) { toast(r.text + ". Feito."); setText(""); onDone && onDone() }
  }

  const [tone, icon] = r ? KIND[r.kind] : ["ink", "sparkles"];
  return (
    <form className="cmd" onSubmit={run}>
      <label className="cmd-box">
        <Ico name="sparkles" size={20} />
        <span className="sr-only">Escreve o que queres registar</span>
        <input type="text" value={text} onChange={e => setText(e.target.value)} autoFocus={autoFocus} enterKeyHint="done" autoComplete="off" placeholder="Escreve: amanhã 15h dentista, gastei 12 no almoço…" />
      </label>
      {r ? (
        <div className={"cmd-preview tone-" + tone}>
          <span className="act-ico"><Ico name={icon} size={20} /></span>
          <span className="cmd-text">{r.text}</span>
          <button type="submit" className="act-cta" disabled={busy}>{r.kind === "food" ? "Escolher" : "Registar"}</button>
        </div>
      ) : (
        <div className="cmd-examples" aria-label="Exemplos">
          {EXAMPLES.map(x => <button key={x} type="button" onClick={() => setText(x)}>{x}</button>)}
        </div>
      )}
    </form>
  );
}
