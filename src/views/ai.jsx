// What the Gemini assistant proposes, always confirmed before anything is saved.
import { useMemo, useRef, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, Empty } from "../ui/kit.jsx";
import { ChipSelect } from "../ui/controls.jsx";
import { Ico } from "../ui/icons.jsx";
import { aiAsk, aiConfigured, aiErrorText, aiParse, aiPhoto, imageForAi } from "../data/ai.js";
import { aiContext } from "../lib/aiContext.js";
import { MEALS, mealForHour } from "../lib/nutrition.js";
import { num0, round2, toNum } from "../lib/format.js";
import { fmtShort, parseDay, todayKey } from "../lib/dates.js";
import { localEvent } from "../lib/calendarSync.js";
import { toHM, toMin } from "../lib/agenda.js";
import { blocksFor } from "../lib/routine.js";
import { routineMovePatch } from "../lib/routineMoves.js";
import { planRoutineChanges, routineChangesPatch } from "../lib/routineChanges.js";
import { ClashResolver, gymClashes } from "../ui/ClashResolver.jsx";

export const categoriesOf = config => ((config && config.budget) || []).map(b => b.cat).filter(Boolean);

/** Food, expenses, commitments and things done, proposed by the AI; "Guardar" saves the ticked ones. */
export function AiProposal({ result, date = todayKey(), onDone }) {
  const d = useData();
  const toast = useToast();
  const cats = categoriesOf(d.config);
  const food = (result.food || []).filter(f => f && f.name);
  const exp = (result.expenses || []).filter(x => x && x.amount > 0);
  const [meal, setMeal] = useState(result.meal && result.meal !== "none" ? result.meal : mealForHour());
  const [skip, setSkip] = useState([]);
  const toggle = k => setSkip(s => (s.includes(k) ? s.filter(x => x !== k) : [...s, k]));
  const [busy, setBusy] = useState(false);
  const [resolve, setResolve] = useState(null);
  // everything the AI read can be corrected before saving: grams (kcal and macros follow), kcal,
  // value and category of an expense, start and end of a commitment
  const [fx, setFx] = useState(() => food.map(f => ({ ...f, grams: Math.round(f.grams || 0), kcal: Math.round(f.kcal || 0) })));
  const [ex, setEx] = useState(() => exp.map(x => ({ ...x, category: cats.includes(x.category) ? x.category : cats[0] || x.category })));
  const setGrams = (i, g) => setFx(list => list.map((f, k) => {
    if (k !== i) return f;
    const base = food[i], r = base.grams ? toNum(g) / base.grams : 1;
    return { ...f, grams: g, kcal: Math.round((base.kcal || 0) * r), protein: (base.protein || 0) * r, carbs: (base.carbs || 0) * r, fat: (base.fat || 0) * r };
  }));
  const setF = (i, k, v) => setFx(list => list.map((f, j) => (j === i ? { ...f, [k]: v } : f)));
  const setE = (i, k, v) => setEx(list => list.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const [evT, setEvT] = useState({});
  const hm = /^\d{1,2}:\d{2}$/;
  const fixTime = t => (hm.test(String(t || "")) ? String(t).padStart(5, "0") : "");
  const evs = (result.events || []).filter(x => x && x.title && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && fixTime(x.start));
  const acts = (result.activities || []).filter(x => x && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && fixTime(x.start));
  const rot = d.routine ? planRoutineChanges(d.routine, result.routine) : [];
  const mins = (a, b) => { const s = toMin(fixTime(a)), e = fixTime(b) ? toMin(fixTime(b)) : null; return e && e > s ? e - s : 60 };
  if (!food.length && !exp.length && !evs.length && !acts.length && !rot.length) return <p className="muted small">A IA não encontrou comida, gastos nem compromissos nisto. Escreva de outra forma ou registre à mão.</p>;
  if (resolve) return <ClashResolver open clash={resolve.clash} day={resolve.day} onClose={() => { setResolve(null); onDone && onDone() }} />;
  async function save() {
    setBusy(true);
    let n = 0;
    for (const [i, f] of fx.entries()) {
      if (skip.includes("f" + i)) continue;
      if (await d.add("foodLog", { date, meal, name: f.name, brand: "", grams: Math.round(toNum(f.grams)), kcal: Math.round(toNum(f.kcal)), protein: round2(f.protein || 0), carbs: round2(f.carbs || 0), fat: round2(f.fat || 0), source: "ia" })) n++;
    }
    for (const [i, x] of ex.entries()) {
      if (skip.includes("e" + i) || !(toNum(x.amount) > 0)) continue;
      const category = cats.includes(x.category) ? x.category : cats[0];
      if (!category) continue;
      if (await d.add("transactions", { type: "out", date, month: date.slice(0, 7), category, amount: round2(toNum(x.amount)), note: x.note || result.store || "" })) n++;
    }
    const created = [];
    const rotOn = rot.filter((_, i) => !skip.includes("r" + i));
    // each routine change starts from the one before (d.routine only updates after the save)
    let routine = d.routine;
    const patchRoutine = async p => { if (!(await d.patch("config/routine", p))) return false; routine = { ...routine, ...p }; return true };
    if (rotOn.length && (await patchRoutine(routineChangesPatch(routine, rotOn)))) n += rotOn.length;
    for (const [i, x0] of evs.entries()) {
      const x = { ...x0, ...(evT[i] || {}) };
      if (skip.includes("v" + i)) continue;
      const id = d.newId("events"), ev = localEvent({ title: x.title, day: x.date, time: fixTime(x.start), minutes: mins(x.start, x.end) });
      if (await d.save("events/" + id, ev)) { n++; created.push({ id, ...ev, day: x.date }) }
    }
    for (const [i, x] of acts.entries()) {
      if (skip.includes("a" + i)) continue;
      const start = fixTime(x.start);
      const gym = x.what === "treino" ? blocksFor(routine, parseDay(x.date)).find(b => b.kind === "gym") : null;
      if (gym) {
        const len = Math.max(15, toMin(gym.end) - toMin(gym.start)) || 60, end = toHM(toMin(start) + (fixTime(x.end) ? mins(x.start, x.end) : len));
        if (await patchRoutine(routineMovePatch(routine, x.date, gym, { start, end }))) n++;
      } else {
        const id = d.newId("events");
        if (await d.save("events/" + id, localEvent({ title: x.title || "Atividade", day: x.date, time: start, minutes: mins(x.start, x.end) }))) n++;
      }
    }
    setBusy(false);
    toast(n === 1 ? "1 registro salvo." : n + " registros salvos.");
    for (const ev of created) {
      const { clashes } = gymClashes(d, ev.day, ev.id, [ev]);
      if (clashes[0]) { setResolve({ clash: clashes[0], day: ev.day }); return }
    }
    onDone && onDone();
  }
  return (
    <div className="ai-prop">
      {food.length > 0 && (
        <>
          <ChipSelect label="Refeição" small value={meal} onChange={setMeal} options={MEALS.map(([k, l]) => [k, l])} />
          <ul className="ai-list">
            {food.map((f, i) => (
              <li key={"f" + i} className="ai-edit"><label className="check"><input type="checkbox" checked={!skip.includes("f" + i)} onChange={() => toggle("f" + i)} /> <span>{f.name}</span></label>
                <span className="ai-fields"><label><input inputMode="decimal" value={fx[i].grams} onChange={e => setGrams(i, e.target.value)} aria-label={"Gramas de " + f.name} />g</label><label><input inputMode="decimal" value={fx[i].kcal} onChange={e => setF(i, "kcal", e.target.value)} aria-label={"Kcal de " + f.name} />kcal</label><span className="muted small num">P {num0(fx[i].protein)}</span></span></li>
            ))}
          </ul>
        </>
      )}
      {exp.length > 0 && (
        <ul className="ai-list">
          {exp.map((x, i) => (
            <li key={"e" + i} className="ai-edit"><label className="check"><input type="checkbox" checked={!skip.includes("e" + i)} onChange={() => toggle("e" + i)} /> <span>{x.note || "Gasto"}</span></label>
              <span className="ai-fields"><select value={ex[i].category} onChange={e => setE(i, "category", e.target.value)} aria-label="Categoria">{cats.map(c => <option key={c} value={c}>{c}</option>)}</select><label><input inputMode="decimal" value={ex[i].amount} onChange={e => setE(i, "amount", e.target.value)} aria-label="Valor" />€</label></span></li>
          ))}
        </ul>
      )}
      {(evs.length > 0 || acts.length > 0) && (
        <ul className="ai-list">
          {evs.map((x, i) => (
            <li key={"v" + i} className="ai-edit"><label className="check"><input type="checkbox" checked={!skip.includes("v" + i)} onChange={() => toggle("v" + i)} /> <span>{x.title}, {x.date === todayKey() ? "hoje" : fmtShort(x.date)}</span></label>
              <span className="ai-fields"><input type="time" value={(evT[i] && evT[i].start) || fixTime(x.start)} onChange={e => setEvT(t => ({ ...t, [i]: { ...(t[i] || {}), start: e.target.value } }))} aria-label={"Início de " + x.title} /><span>–</span><input type="time" value={(evT[i] && evT[i].end) || fixTime(x.end)} onChange={e => setEvT(t => ({ ...t, [i]: { ...(t[i] || {}), end: e.target.value } }))} aria-label={"Fim de " + x.title} /></span></li>
          ))}
          {acts.map((x, i) => (
            <li key={"a" + i}><label className="check"><input type="checkbox" checked={!skip.includes("a" + i)} onChange={() => toggle("a" + i)} /> <span>{x.what === "treino" ? "Treino feito" : x.title}</span></label><span className="muted small num">{x.date === todayKey() ? "hoje" : fmtShort(x.date)}, {fixTime(x.start)}</span></li>
          ))}
        </ul>
      )}
      {rot.length > 0 && (
        <>
          <p className="food-sec">Rotina (só nesses dias)</p>
          <ul className="ai-list">
            {rot.map((x, i) => (
              <li key={"r" + i}><label className="check"><input type="checkbox" checked={!skip.includes("r" + i)} onChange={() => toggle("r" + i)} /> <span>{parseDay(x.day).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(".", "")}</span></label><span className="num">{x.text}</span></li>
            ))}
          </ul>
        </>
      )}
      <p className="muted small">São estimativas da IA. Confirme antes de salvar.</p>
      <button type="button" className="btn primary block" disabled={busy} onClick={save}>{busy ? "Salvando…" : "Salvar"}</button>
    </div>
  );
}

/** Sends a sentence to the AI and shows the proposal (used by the command line). */
export function AiFromText({ text, onDone }) {
  const d = useData();
  const [state, setState] = useState({ busy: false, result: null, err: "" });
  if (!aiConfigured()) return null;
  async function go() {
    setState({ busy: true, result: null, err: "" });
    try { setState({ busy: false, result: await aiParse(text, categoriesOf(d.config)), err: "" }) }
    catch (e) { setState({ busy: false, result: null, err: aiErrorText(e) }) }
  }
  if (state.result) return <AiProposal result={state.result} onDone={onDone} />;
  return (
    <div className="ai-ask-row">
      <button type="button" className="btn soft small" disabled={state.busy || text.trim().length < 4} onClick={go}><Ico name="sparkles" size={16} /> {state.busy ? "Perguntando…" : "Ler com a IA"}</button>
      {state.err && <span className="muted small">{state.err}</span>}
    </div>
  );
}

/** A photo of a plate or a receipt -> proposal. */
export function AiPhotoButton({ date, onDone, label = "Foto do prato ou do recibo" }) {
  const d = useData();
  const input = useRef(null), gallery = useRef(null);
  const [state, setState] = useState({ busy: false, result: null, err: "" });
  if (!aiConfigured()) return null;
  async function pick(e) {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    setState({ busy: true, result: null, err: "" });
    try { setState({ busy: false, result: await aiPhoto(await imageForAi(f), categoriesOf(d.config)), err: "" }) }
    catch (er) { setState({ busy: false, result: null, err: aiErrorText(er) }) }
  }
  return (
    <div className="ai-photo">
      <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <input ref={gallery} type="file" accept="image/*" hidden onChange={pick} />
      {!state.result && <button type="button" className="btn soft block" disabled={state.busy} onClick={() => input.current.click()}><Ico name="sparkles" size={18} /> {state.busy ? "Analisando a foto…" : label}</button>}
      {!state.result && !state.busy && <button type="button" className="linklike small" onClick={() => gallery.current.click()}>Escolher da galeria</button>}
      {state.err && <p className="muted small">{state.err}</p>}
      {state.result && (state.result.kind === "other" ? <p className="muted small">A IA não reconheceu um prato nem um recibo nesta foto.</p> : <AiProposal result={state.result} date={date} onDone={onDone} />)}
    </div>
  );
}

/** "quanto gastei esta semana?" — a question, not something to log. */
export const looksLikeQuestion = t => /\?\s*$/.test(t) || /^(quanto|quantos|quantas|quando|qual|quais|como|porque|porquê|por que|em que|o que|onde|será|tenho|estou|dormi|gastei mais|comi mais)\b/i.test(t.trim());

/** A question asked from the command line, answered right there. */
export function AskInline({ text }) {
  const d = useData();
  const [state, setState] = useState({ busy: false, answer: "", err: "" });
  if (!aiConfigured()) return null;
  async function go() {
    setState({ busy: true, answer: "", err: "" });
    try { const r = await aiAsk(text.trim(), aiContext(d)); setState({ busy: false, answer: r.answer, err: "" }) }
    catch (e) { setState({ busy: false, answer: "", err: aiErrorText(e) }) }
  }
  if (state.answer) return <div className="ai-answer"><b>{text.trim()}</b><p>{state.answer}</p></div>;
  return (
    <div className="ai-ask-row">
      <button type="button" className="btn primary small" disabled={state.busy} onClick={go}><Ico name="sparkles" size={16} /> {state.busy ? "Pensando…" : "Perguntar à IA"}</button>
      {state.err && <span className="muted small">{state.err}</span>}
    </div>
  );
}

const ASK_EXAMPLES = ["Quanto gastei em restaurantes desde setembro?", "Em que semanas dormi pior?", "Porque é que este mês sobra menos?", "Que dias falhei a proteína?"];

/** Questions about your own numbers. */
export function AskCard() {
  const d = useData();
  const [q, setQ] = useState("");
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);
  const ctx = useMemo(() => aiContext(d), [d.tx, d.sleep, d.weights, d.workouts, d.foodLog, d.config]);
  if (!aiConfigured()) return <Card title="Perguntar"><Empty>Ligue a IA em Ajustes para perguntar sobre os seus números (gastos, sono, treino, comida).</Empty></Card>;
  async function ask(text) {
    const t = (text || q).trim();
    if (!t || busy) return;
    setBusy(true); setQ("");
    try { const r = await aiAsk(t, ctx); setLog(l => [{ q: t, a: r.answer }, ...l]) }
    catch (e) { setLog(l => [{ q: t, a: aiErrorText(e), err: true }, ...l]) }
    setBusy(false);
  }
  return (
    <Card title="Perguntar sobre os seus números">
      <form className="inline-form" onSubmit={e => { e.preventDefault(); ask() }}>
        <input type="text" className="input" value={q} onChange={e => setQ(e.target.value)} placeholder="Quanto gastei em cafés este mês?" aria-label="Pergunta" />
        <button className="btn primary" type="submit" disabled={busy}><Ico name="send" size={18} /> {busy ? "…" : "Perguntar"}</button>
      </form>
      {!log.length && <div className="cmd-examples">{ASK_EXAMPLES.map(x => <button key={x} type="button" onClick={() => ask(x)}>{x}</button>)}</div>}
      {log.map((x, i) => (
        <div key={i} className={"ai-answer" + (x.err ? " err" : "")}><b>{x.q}</b><p>{x.a}</p></div>
      ))}
      <p className="muted small">A resposta vem da IA a partir dos seus dados dos últimos meses. Os números do app continuam sendo os que contam.</p>
    </Card>
  );
}
