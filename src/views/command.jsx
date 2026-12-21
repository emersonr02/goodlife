// One line for anything: "amanhã 15h dentista", "gastei 12 no almoço", "pesei 76,2".
// Shows what it understood while the person types; Enter saves it.
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Ico } from "../ui/icons.jsx";
import { parseCommand, labelDay, describe } from "../lib/nlp.js";
import { newCard } from "../lib/language.js";
import { rankCategories } from "../lib/quickLog.js";
import { money, numH, round2 } from "../lib/format.js";
import { todayKey } from "../lib/dates.js";
import { localEvent } from "../lib/calendarSync.js";
import { voiceSupported, listenOnce, spokenToDigits } from "../native/voice.js";
import { AiFromText, AskInline, looksLikeQuestion } from "./ai.jsx";

/** A request to change the routine ("passe o treino para depois do trabalho"): goes to the AI, not to a task. */
const looksLikeRoutine = t => /\b(treino|treinar|treinarei|treino|ginásio|ginasio|academia|trabalho|trabalhar|trabalharei)\b/i.test(t)
  && /\b(passe|passa|passar|mude|muda|mudar|mova|move|semana que vem|próxima semana|esta semana|amanhã|não vou|não treino|vou treinar|treinarei|antes|depois|saio|entro|começo)\b/i.test(t);
import { aiConfigured } from "../data/ai.js";

const KIND = {
  expense: ["money", "money"], income: ["money", "cash"], weight: ["ink", "weight"], sleep: ["sleep", "sleep"],
  water: ["sleep", "water"], food: ["food", "food"], task: ["ink", "tasks"], event: ["ink", "calendar"], word: ["sleep", "language"]
};
const EXAMPLES = ["amanhã 15h dentista", "gastei 12 no almoço", "ligar ao banco sexta", "pesei 76,2", "dormi 7h30", "comi 2 ovos", "kitchen = cozinha"];


export function CommandBar({ onDone, onFood, autoFocus = false }) {
  const d = useData();
  const toast = useToast();
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  // voice: what was said fills the line; nothing is saved until "Registar"
  async function speak() {
    if (listening) return;
    setListening(true);
    try { const said = await listenOnce(); if (said) setText(spokenToDigits(said)); else toast("Não ouvi nada. Tente de novo.") }
    catch (e) { toast((e && e.message) || "O microfone não está disponível.") }
    setListening(false);
  }
  const [busy, setBusy] = useState(false);
  const r = useMemo(() => describe(parseCommand(text), d), [text, d.tx, d.config]);

  async function run(e) {
    e && e.preventDefault();
    if (!r || busy) return;
    if (aiConfigured() && looksLikeQuestion(text) && text.trim().split(/\s+/).length >= 2) return;
    if (aiConfigured() && looksLikeRoutine(text)) return;
    if (r.kind === "food") { onFood && onFood({ query: r.query, grams: r.grams, count: r.count }); return }
    setBusy(true);
    let ok = false;
    if (r.kind === "expense" || r.kind === "income") {
      if (!r.category) { setBusy(false); return toast("Crie primeiro as categorias do orçamento no Dinheiro.") }
      const data = { type: r.kind === "income" ? "in" : "out", date: r.date, month: r.date.slice(0, 7), category: r.category, amount: round2(r.amount), note: r.note || "" };
      const debt = (d.debts || []).find(x => !x.closed && x.category === r.category);
      if (debt && data.type === "out") data.debtId = debt.id;
      ok = !!(await d.add("transactions", data));
    } else if (r.kind === "word") {
      ok = !!(await d.add("cards", { ...newCard(r, todayKey()), lang: r.lang.id }));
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
        <span className="sr-only">Escreva o que quer registrar</span>
        <input type="text" value={text} onChange={e => setText(e.target.value)} autoFocus={autoFocus} enterKeyHint="done" autoComplete="off" placeholder={listening ? "Ouvindo…" : "Escreva ou diga: gastei 12 no almoço…"} />
        {voiceSupported() && <button type="button" className={"cmd-mic" + (listening ? " on" : "")} onClick={speak} aria-label="Dizer em voz alta" aria-pressed={listening}><Ico name="mic" size={20} /></button>}
      </label>
      {aiConfigured() && looksLikeQuestion(text) && text.trim().split(/\s+/).length >= 2 ? (
        <AskInline key={text} text={text} />
      ) : aiConfigured() && looksLikeRoutine(text) ? (
        <AiFromText key={text} text={text} onDone={() => { setText(""); onDone && onDone() }} />
      ) : r ? (<>
        <div className={"cmd-preview tone-" + tone}>
          <span className="act-ico"><Ico name={icon} size={20} /></span>
          <span className="cmd-text">{r.text}</span>
          <button type="submit" className="act-cta" disabled={busy}>{r.kind === "food" ? "Escolher" : "Registrar"}</button>
        </div>
        {(r.kind === "task" || r.kind === "food") && text.trim().split(/\s+/).length >= 3 && <AiFromText key={text} text={text} onDone={() => { setText(""); onDone && onDone() }} />}
      </>) : text.trim().split(/\s+/).length >= 3 ? (
        <AiFromText key={text} text={text} onDone={() => { setText(""); onDone && onDone() }} />
      ) : (
        <div className="cmd-examples" aria-label="Exemplos">
          {EXAMPLES.map(x => <button key={x} type="button" onClick={() => setText(x)}>{x}</button>)}
        </div>
      )}
    </form>
  );
}
