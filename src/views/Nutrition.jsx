import { EditSheet } from "../ui/RecordEditor.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useDayNutrition } from "../data/hooks.js";
import { useToast } from "../ui/Toast.jsx";
import { HealthSyncButton } from "../ui/HealthSyncButton.jsx";
import { foodStatus, markFoodDay } from "../lib/dayComplete.js";
import { CoachCard } from "../ui/CoachCard.jsx";
import { AreaAction, Bar, Card, Chips, DeleteButton, Empty, Field, NumInput, PageHead, Sheet, Tile } from "../ui/kit.jsx";
import { ChipSelect, Stepper } from "../ui/controls.jsx";
import { Ico } from "../ui/icons.jsx";
import { FOODS, searchLocalFoods, proteinOptions } from "../catalog/foods.js";
import { FOODS_BR } from "../catalog/foodsBr.js";
import { baseRecipes } from "../catalog/recipesBase.js";
import { mealTemplates, lastMeal, shoppingList } from "../lib/meals.js";
import { WaterButtons } from "./forms.jsx";
import { MEALS, mealForHour, mealLabel, portion, searchFoods, foodByBarcode, dailyTargets, totals } from "../lib/nutrition.js";
import { WEEKDAYS_LONG, WEEKDAYS_SHORT, MONTHS, parseDay, shiftDay, todayKey } from "../lib/dates.js";
import { num0, num1, round2, toNum } from "../lib/format.js";
import { workoutKcal } from "../lib/training.js";
import { MealShadow } from "../ui/MealShadow.jsx";
import { RecipesCard, SaveMeal } from "./Recipes.jsx";
import { AiFromText, AiPhotoButton } from "./ai.jsx";
import { aiConfigured, aiErrorText, aiLabel, imageForAi } from "../data/ai.js";
import { freshLeftovers, leftoverEntry, recipeEntry, savedMealItems } from "../lib/recipes.js";

const slug = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const foodKey = f => (f.barcode ? "b" + f.barcode : "n" + slug(f.name) + (f.brand ? "_" + slug(f.brand) : "")).slice(0, 120);

/* ---------- barcode scanner (BarcodeDetector, available in Chrome / Android WebView) ---------- */
function Scanner({ onCode }) {
  const video = useRef(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let stream, stop = false, timer;
    async function run() {
      if (!("BarcodeDetector" in window)) { setErr("Este browser não lê códigos de barras. Escreva o código à mão."); return }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        video.current.srcObject = stream;
        await video.current.play();
        const det = new window.BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
        const tick = async () => {
          if (stop) return;
          try { const r = await det.detect(video.current); if (r && r[0]) { onCode(r[0].rawValue); return } } catch (_) { /* frame not ready */ }
          timer = setTimeout(tick, 250);
        };
        tick();
      } catch (e) { setErr("Não foi possível abrir a câmera. Dá permissão ou escreva o código à mão.") }
    }
    run();
    return () => { stop = true; clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()) };
  }, [onCode]);
  return err ? <p className="muted small">{err}</p> : <video ref={video} className="scanner" muted playsInline />;
}

/* ---------- choose a food, then the portion ---------- */
function PortionStep({ food, meal, date, onBack, onDone }) {
  const d = useData();
  const toast = useToast();
  const lib = d.foods.find(x => x.id === foodKey(food));
  const portions = (food.portions || []).filter(p => p.grams > 0);
  const firstGrams = food.lastGrams || (lib && lib.lastGrams) || (portions[0] && portions[0].grams) || food.servingGrams || 100;
  const [grams, setGrams] = useState(Number(firstGrams));
  const [m, setM] = useState(meal);
  const n = portion(food.per100, grams);
  async function add() {
    if (!(grams > 0)) return toast("Indique a quantidade.");
    const id = await d.add("foodLog", { date, meal: m, name: food.name, brand: food.brand || "", grams, ...n, foodId: foodKey(food) });
    if (!id) return;
    d.save("foods/" + foodKey(food), { name: food.name, brand: food.brand || "", barcode: food.barcode || "", per100: food.per100, servingGrams: food.servingGrams || (portions[0] && portions[0].grams) || null,
      portions, favorite: !!(lib && lib.favorite), uses: ((lib && lib.uses) || 0) + 1, lastGrams: grams, lastUsed: date, source: food.source || "manual" });
    toast(food.name + " no " + mealLabel(m).toLowerCase() + ": " + n.kcal + " kcal, " + num0(n.protein) + " g de proteína.");
    onDone();
  }
  return (
    <div className="sheet-body">
      <div>
        <h3 style={{ fontSize: 20, fontStretch: "110%", fontWeight: 780 }}>{food.name}</h3>
        <p className="muted small">{food.brand ? food.brand + ". " : ""}Por 100 g: {food.per100.kcal} kcal, {num1(food.per100.protein)} g de proteína.</p>
      </div>
      {portions.length > 0 && (
        <div className="portion-chips" role="group" aria-label="Porções">
          {portions.map(p => <button key={p.label} type="button" aria-pressed={grams === p.grams} onClick={() => setGrams(p.grams)}>{p.label} <span className="muted">({p.grams} g)</span></button>)}
        </div>
      )}
      <Stepper label="Quantidade" unit="g" value={grams} onChange={setGrams} min={1} max={2000} step={grams >= 100 ? 10 : 5} />
      <div className="macro-line"><span><b className="num">{n.kcal}</b> kcal</span><span><b className="num">{num1(n.protein)}</b> g proteína</span><span><b className="num">{num1(n.carbs)}</b> g carboidratos</span><span><b className="num">{num1(n.fat)}</b> g gordura</span></div>
      <ChipSelect label="Refeição" small value={m} onChange={setM} options={MEALS.map(([k, l]) => [k, l])} />
      <button type="button" className="btn food lg block" onClick={add}>Adicionar</button>
      <button type="button" className="btn ghost" onClick={onBack}>Escolher outro</button>
    </div>
  );
}

function ManualFood({ onPick }) {
  const toast = useToast();
  const [f, setF] = useState({ name: "", kcal: "", protein: "", carbs: "", fat: "", servingGrams: "100" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const photo = useRef(null), gallery = useRef(null);
  const [reading, setReading] = useState(false);
  async function readLabel(e) {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setReading(true);
    try {
      const r = await aiLabel(await imageForAi(file));
      if (!r.found) toast("Não deu para ler a tabela. Tire a foto mais de perto, com a tabela inteira.");
      else setF(s => ({ ...s, name: s.name || r.name || "", kcal: String(Math.round(r.kcal)), protein: String(round2(r.protein)), carbs: String(round2(r.carbs)), fat: String(round2(r.fat)), servingGrams: r.servingGrams > 0 ? String(Math.round(r.servingGrams)) : s.servingGrams }));
    } catch (er) { toast(aiErrorText(er)) }
    setReading(false);
  }
  return (
    <form className="f" onSubmit={e => {
      e.preventDefault();
      if (!f.name.trim() || !(toNum(f.kcal) >= 0)) return toast("Indique o nome e as calorias.");
      onPick({ name: f.name.trim(), brand: "", per100: { kcal: Math.round(toNum(f.kcal)), protein: round2(toNum(f.protein)), carbs: round2(toNum(f.carbs)), fat: round2(toNum(f.fat)) }, servingGrams: toNum(f.servingGrams) || null, source: "manual" });
    }}>
      <Field label="Nome" wide><input type="text" required maxLength={80} value={f.name} onChange={e => set("name", e.target.value)} placeholder="ex.: Sopa de legumes da mãe" /></Field>
      {aiConfigured() && <>
        <input ref={photo} type="file" accept="image/*" capture="environment" hidden onChange={readLabel} />
        <input ref={gallery} type="file" accept="image/*" hidden onChange={readLabel} />
        <button type="button" className="btn soft block" disabled={reading} onClick={() => photo.current.click()}><Ico name="camera" size={18} /> {reading ? "Lendo a tabela…" : "Foto da tabela nutricional"}</button>
        {!reading && <button type="button" className="linklike small" onClick={() => gallery.current.click()}>Escolher da galeria</button>}
      </>}
      <p className="muted small" style={{ margin: 0 }}>Valores por 100 g, como vêm no rótulo. Confira antes de salvar.</p>
      <div className="row">
        <Field label="kcal"><NumInput step="1" min="0" required value={f.kcal} onChange={v => set("kcal", v)} /></Field>
        <Field label="Proteína (g)"><NumInput step="0.1" min="0" value={f.protein} onChange={v => set("protein", v)} /></Field>
        <Field label="Carboidratos (g)"><NumInput step="0.1" min="0" value={f.carbs} onChange={v => set("carbs", v)} /></Field>
        <Field label="Gordura (g)"><NumInput step="0.1" min="0" value={f.fat} onChange={v => set("fat", v)} /></Field>
      </div>
      <Field label="Porção habitual (g)"><NumInput step="1" min="1" value={f.servingGrams} onChange={v => set("servingGrams", v)} /></Field>
      <div><button className="btn primary" type="submit">Continuar</button></div>
    </form>
  );
}

/** Food search: the user's foods and the Portuguese catalogue first (instant, offline), then Open Food Facts. */
/** Whether the day's food is complete; incomplete days stay out of averages and the Nutri. */
function FoodDayStatus({ date }) {
  const d = useData();
  const toast = useToast();
  const st = foodStatus(d, date);
  if (date > todayKey() || (!st.complete && st.why === "empty")) return null;
  const missing = st.missing ? st.missing.map(m => mealLabel(m).toLowerCase()).join(", ") : "";
  const set = async v => { if (await markFoodDay(d, date, v)) toast(v ? "Dia marcado como completo." : "Dia marcado como incompleto: fica fora das médias.") };
  return (
    <div className={"day-status " + (st.complete ? "ok" : "open")}>
      <span>{st.complete ? "Dia completo" : "Dia incompleto" + (missing ? ": sem " + missing : "")}<span className="muted small">{st.complete ? (st.why === "marked" ? ", marcado por você" : "") : ", fica fora das médias"}</span></span>
      {st.complete ? (st.why === "marked" ? <button type="button" className="linklike small" onClick={() => set(false)}>Desmarcar</button> : null)
        : <button type="button" className="btn small" onClick={() => set(true)}>Está completo</button>}
    </div>
  );
}

/** "Adicionar ao almoço", "Adicionar aos extras". */
const addTo = l => "Adicionar " + (/s$/.test(l) ? "aos " : "ao ") + l.toLowerCase();

export function FoodPicker({ date = todayKey(), meal: initialMeal = mealForHour(), onDone, prefill = null }) {
  const d = useData();
  const toast = useToast();
  const [meal, setMeal] = useState(initialMeal);
  const [tab, setTab] = useState("search");
  const [q, setQ] = useState((prefill && prefill.query) || "");
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("");
  const [picked, setPicked] = useState(null);
  const [code, setCode] = useState("");
  const nut = useDayNutrition(date);
  const mine = useMemo(() => d.foods.map(f => ({ ...f, id: f.id })), [d.foods]);
  const local = useMemo(() => {
    if (q.trim().length < 2) return [];
    const seen = new Set();
    return searchLocalFoods(q, [...mine, ...FOODS, ...FOODS_BR], 16).filter(f => { const k = f.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true });
  }, [q, mine]);
  const templates = useMemo(() => mealTemplates(d.foodLog, { today: date, meal, limit: 3 }), [d.foodLog, date, meal]);
  const yesterday = useMemo(() => lastMeal(d.foodLog, meal, date), [d.foodLog, meal, date]);
  const t = nut.targets;
  const missing = t ? Math.round(t.protein - nut.eaten.protein) : 0;
  const gap = useMemo(() => (t && missing > 15 ? proteinOptions(Math.min(missing, 40), mine, 4) : []), [t, missing, mine]);
  const myRecipes = useMemo(() => {
    const words = q.trim().toLowerCase();
    const rs = d.recipes.filter(r => !words || r.name.toLowerCase().includes(words));
    if (!words) return rs.slice(0, 4);
    if (words.length < 2) return [];
    const base = searchLocalFoods(words, baseRecipes(), 4);
    return [...rs.slice(0, 6), ...base];
  }, [d.recipes, q]);
  const left = useMemo(() => freshLeftovers(d.leftovers, date), [d.leftovers, date]);
  const saved = useMemo(() => d.savedMeals.filter(x => !x.meal || x.meal === meal), [d.savedMeals, meal]);
  async function addRecipe(r) { await addAll([recipeEntry(r, 1)], r.name) }
  async function addLeft(l) {
    if (!(await d.add("foodLog", { ...leftoverEntry(l), date, meal }))) return;
    await d.patch("leftovers/" + l.id, { servingsLeft: Math.max(0, l.servingsLeft - 1) });
    toast("1 dose de " + l.name.toLowerCase() + " registrada.");
    onDone && onDone();
  }
  const recent = useMemo(() => mine.slice().sort((a, b) => (b.favorite - a.favorite) || String(b.lastUsed || "").localeCompare(String(a.lastUsed || "")) || ((b.uses || 0) - (a.uses || 0))).slice(0, 12), [mine]);

  useEffect(() => {
    if (tab !== "search" || q.trim().length < 3) { setResults([]); setStatus(""); return }
    const ctrl = new AbortController();
    const tm = setTimeout(async () => {
      setStatus("Buscando mais alimentos…");
      try { const r = await searchFoods(q.trim(), ctrl.signal); setResults(r); setStatus(r.length ? "" : local.length ? "" : "Nada encontrado. Experimente outro nome ou crie à mão.") }
      catch (e) { if (e.name !== "AbortError") setStatus(local.length ? "" : "Sem conexão. Use os alimentos da lista ou crie à mão.") }
    }, 600);
    return () => { clearTimeout(tm); ctrl.abort() };
  }, [q, tab]);

  async function addAll(items, label) {
    for (const it of items) { if (!(await d.add("foodLog", { ...it, date, meal }))) return }
    const tot = totals(items);
    toast(label + ": " + num0(tot.kcal) + " kcal, " + num0(tot.protein) + " g de proteína.");
    onDone && onDone();
  }
  async function lookup(c) {
    const codeStr = String(c).trim();
    if (!codeStr) return;
    const found = d.foods.find(f => f.barcode === codeStr);
    if (found) { setPicked(found); return }
    setStatus("Buscando o código " + codeStr + "…");
    try { const f = await foodByBarcode(codeStr); if (f) { setStatus(""); setPicked(f) } else setStatus("Produto não encontrado. Cria-o à mão e fica salvo para a próxima.") }
    catch (_) { setStatus("Sem conexão. Tente de novo ou crie à mão.") }
  }

  if (picked) {
    // "comi 2 ovos" -> two portions; "comi 150 g de frango" -> 150 g
    const portion1 = (picked.portions || []).find(p => p.grams > 0);
    const grams = prefill && (prefill.grams || (prefill.count && portion1 ? prefill.count * portion1.grams : null));
    return <PortionStep food={grams ? { ...picked, lastGrams: grams } : picked} meal={meal} date={date} onBack={() => setPicked(null)} onDone={onDone} />;
  }
  const Row = ({ f }) => (
    <button type="button" className="food-row" onClick={() => setPicked(f)}>
      <span className="main"><span>{f.favorite ? "★ " : ""}{f.name}</span>{f.brand && <span className="muted small"> {f.brand}</span>}{f.source === "br" && <span className="src-tag">BR</span>}</span>
      <span className="muted small num">{f.per100.kcal} kcal</span>
    </button>
  );
  return (
    <div className="sheet-body">
      <ChipSelect label="Refeição" small value={meal} onChange={setMeal} options={MEALS.map(([k, l]) => [k, l])} />
      <div className="seg" role="group" aria-label="Como procurar">
        {[["search", "Procurar"], ["barcode", "Código"], ["manual", "Criar"]].map(([k, l]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {tab === "search" && (
        <>
          <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Frango, ovos, iogurte grego…" aria-label="Procurar alimento" />
          {q.trim().split(/\s+/).length >= 3 && <AiFromText key={q} text={q} onDone={onDone} />}
          {q.trim().length < 2 && <AiPhotoButton date={date} onDone={onDone} label="Foto do prato" />}
          {q.trim().length < 2 ? (
            <>
              {left.map(l => (
                <button key={"l" + l.id} type="button" className="tmpl" onClick={() => addLeft(l)}>
                  <span><b>Sobras: {l.name}</b><span>1 dose, {l.dose.kcal} kcal. Ficam {l.servingsLeft}.</span></span>
                  <span className="add"><Ico name="plus" size={20} /></span>
                </button>
              ))}
              {saved.map(sm => (
                <button key={"s" + sm.id} type="button" className="tmpl" onClick={() => addAll(savedMealItems(sm), sm.name)}>
                  <span><b>{sm.name}</b><span>{(sm.items || []).map(i => i.name).join(" + ")}</span></span>
                  <span className="add"><Ico name="plus" size={20} /></span>
                </button>
              ))}
              {templates.map(tp => (
                <button key={tp.label} type="button" className="tmpl" onClick={() => addAll(tp.items, mealLabel(meal) + " habitual")}>
                  <span><b>{mealLabel(meal)} habitual</b><span>{tp.label}. {tp.kcal} kcal, {tp.protein} g de proteína.</span></span>
                  <span className="add"><Ico name="plus" size={20} /></span>
                </button>
              ))}
              {yesterday && !templates.some(tp => tp.lastDate === yesterday.date) && (
                <button type="button" className="tmpl" onClick={() => addAll(yesterday.items, mealLabel(meal) + " repetido")}>
                  <span><b>Repetir o de {yesterday.date === shiftDay(date, -1) ? "ontem" : "dia " + Number(yesterday.date.slice(8))}</b><span>{yesterday.items.map(i => i.name).join(" + ")}. {yesterday.kcal} kcal.</span></span>
                  <span className="add"><Ico name="plus" size={20} /></span>
                </button>
              )}
              {gap.length > 0 && (
                <>
                  <p className="food-sec">Faltam {missing} g de proteína hoje</p>
                  <div className="food-list">{gap.map(o => <Row key={"g" + o.food.id} f={{ ...o.food, lastGrams: o.portion ? o.portion.grams : o.grams }} />)}</div>
                </>
              )}
              {myRecipes.length > 0 && <><p className="food-sec">Receitas (1 dose)</p><div className="food-list">{myRecipes.map(r => <button key={r.id} type="button" className="food-row" onClick={() => addRecipe(r)}><span className="main">{r.name}</span><span className="muted small num">{recipeEntry(r).kcal} kcal</span></button>)}</div></>}
              {recent.length > 0 && <><p className="food-sec">Os seus alimentos</p><div className="food-list">{recent.map(f => <Row key={f.id} f={f} />)}</div></>}
              {!recent.length && !templates.length && <p className="muted small">Escreva o nome do alimento. A lista portuguesa responde logo, mesmo sem rede.</p>}
            </>
          ) : (
            <>
              {myRecipes.length > 0 && <div className="food-list">{myRecipes.map(r => <button key={r.id} type="button" className="food-row" onClick={() => addRecipe(r)}><span className="main">{r.name} <span className="muted small">receita</span></span><span className="muted small num">{recipeEntry(r).kcal} kcal/dose</span></button>)}</div>}
              {local.length > 0 && <div className="food-list">{local.map(f => <Row key={f.id} f={f} />)}</div>}
              {status && <p className="muted small">{status}</p>}
              {local.some(f => f.source === "br") && <p className="muted small" style={{ margin: 0 }}>BR: Tabela Brasileira de Composição de Alimentos (TACO), NEPA-UNICAMP, 4.ª edição.</p>}
              {results.length > 0 && <><p className="food-sec">Marca e produtos (Open Food Facts)</p><div className="food-list">{results.map((f, i) => <Row key={(f.barcode || f.name) + i} f={f} />)}</div></>}
            </>
          )}
        </>
      )}
      {tab === "barcode" && (
        <>
          <Scanner onCode={c => { setCode(c); lookup(c) }} />
          <form className="inline-form" onSubmit={e => { e.preventDefault(); lookup(code) }}>
            <input type="text" inputMode="numeric" value={code} onChange={e => setCode(e.target.value)} placeholder="ou escreva o código" aria-label="Código de barras" />
            <button className="btn" type="submit">Procurar</button>
          </form>
          {status && <p className="muted small">{status}</p>}
        </>
      )}
      {tab === "manual" && <ManualFood onPick={setPicked} />}
    </div>
  );
}

/* ---------- screen ---------- */
function WeekChart({ date }) {
  const d = useData();
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(date, i - 6));
  const vals = days.map(k => totals(d.foodLog.filter(e => e.date === k)).kcal);
  const max = Math.max(2500, ...vals) * 1.1;
  return (
    <div className="weekbars" aria-label="Calorias dos últimos 7 dias">
      {days.map((k, i) => (
        <div key={k} className="wb">
          <div className="wb-bar"><div style={{ height: (vals[i] / max) * 100 + "%" }} className={k === date ? "on" : ""} /></div>
          <span className="muted small">{WEEKDAYS_SHORT[parseDay(k).getDay()]}</span>
          <span className="num small">{vals[i] ? num0(vals[i]) : "–"}</span>
        </div>
      ))}
    </div>
  );
}

const qty = x => (x.count ? x.count + " un" + (x.grams ? ", " : "") : "") + (x.grams ? (x.grams >= 1000 ? num1(x.grams / 1000) + " kg" : num0(x.grams) + " g") : "");

/** The week's shopping list, from the foods you actually eat. Ticks stay on this device. */
function Shopping() {
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const list = useMemo(() => shoppingList(d.foodLog, tk), [d.foodLog, tk]);
  const KEY = "goodlife-shopping";
  const [got, setGot] = useState(() => { try { const x = JSON.parse(localStorage.getItem(KEY) || "{}"); return x.week === tk.slice(0, 8) ? x.items || [] : [] } catch (_) { return [] } });
  const toggle = name => setGot(g => { const n = g.includes(name) ? g.filter(x => x !== name) : [...g, name]; try { localStorage.setItem(KEY, JSON.stringify({ week: tk.slice(0, 8), items: n })) } catch (_) { /* ignore */ } return n });
  if (list.length < 3) return null;
  const text = "Lista de compras\n" + list.filter(x => !got.includes(x.name)).map(x => "- " + x.name + " (" + qty(x) + ")").join("\n");
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: "Lista de compras", text });
      else { await navigator.clipboard.writeText(text); toast("Lista copiada.") }
    } catch (_) { /* closed */ }
  }
  return (
    <Card title="Lista de compras da semana" aside={<button className="linklike small" onClick={share}>compartilhar</button>}>
      <p className="muted small" style={{ margin: 0 }}>Do que comeu em pelo menos dois dias nas últimas duas semanas, para 7 dias.</p>
      <ul className="shop">
        {list.map(x => (
          <li key={x.name} className={got.includes(x.name) ? "got" : ""}>
            <label><input type="checkbox" checked={got.includes(x.name)} onChange={() => toggle(x.name)} /> <span>{x.name}</span></label>
            <span className="muted num">{qty(x)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function Nutrition() {
  const [editFood, setEditFood] = useState(null);
  const [editMine, setEditMine] = useState(null);
  const d = useData();
  const toast = useToast();
  // "#nutricao/2026-12-20" opens that day (from the review of yesterday)
  const [date, setDate] = useState(() => { const a = (location.hash.split("/")[1] || ""); return /^\d{4}-\d{2}-\d{2}$/.test(a) && a <= todayKey() ? a : todayKey() });
  const [adding, setAdding] = useState(null);
  const nut = useDayNutrition(date);
  const dt = parseDay(date);
  const yesterday = shiftDay(date, -1);
  const t = nut.targets;
  const balance = t ? nut.eaten.kcal - t.burn : null;

  async function copyMeal(meal) {
    const src = d.foodLog.filter(e => e.date === yesterday && e.meal === meal);
    for (const e of src) {
      const { id, createdAt, ...rest } = e;
      await d.add("foodLog", { ...rest, date });
    }
    toast(mealLabel(meal) + " de ontem copiado.");
  }

  return (
    <>
      <PageHead title="Comida" sub={(date === todayKey() ? "Hoje" : WEEKDAYS_LONG[dt.getDay()] + ", " + dt.getDate() + " de " + MONTHS[dt.getMonth()]) + (t ? ", meta de " + num0(t.kcal) + " kcal" : "")}>
        <div className="monthnav">
          <button className="btn icon" onClick={() => setDate(shiftDay(date, -1))} aria-label="Dia anterior">‹</button>
          {date !== todayKey() && <button className="btn" onClick={() => setDate(todayKey())}>Hoje</button>}
          <button className="btn icon" onClick={() => setDate(shiftDay(date, 1))} aria-label="Dia seguinte">›</button>
        </div>
      </PageHead>

      {!t && (
        <div className="setup-invite">
          <h2>Falta a sua meta diária</h2>
          <p>Com a idade, a altura, o peso e o objetivo, o app calcula as calorias, a proteína e a água de cada dia.</p>
          <a className="btn" href="#configurar/tu,corpo,comida">Calcular as minhas metas</a>
        </div>
      )}

      <Card>
        <div className="kcal-head">
          <div>
            <p className="big kcal-big num">{num0(nut.eaten.kcal)} kcal</p>
            <p className="muted">{!t ? "comidas" + (date === todayKey() ? " hoje" : "") : nut.eaten.kcal > t.kcal ? num0(nut.eaten.kcal - t.kcal) + " kcal acima da meta" : "Restam " + num0(t.kcal - nut.eaten.kcal) + " kcal" + (date === todayKey() ? " hoje" : "")}</p>
          </div>
          {t && <span className={"pill " + (nut.eaten.kcal > t.kcal ? "bad" : "food")}>{Math.round((nut.eaten.kcal / t.kcal) * 100)}%</span>}
        </div>
        {t && <div className={"kcal-bar" + (nut.eaten.kcal > t.kcal ? " over" : "")} role="img" aria-label={num0(nut.eaten.kcal) + " de " + num0(t.kcal) + " kcal"}><span style={{ width: Math.min(100, (nut.eaten.kcal / t.kcal) * 100) + "%" }} /></div>}
        <div className="macro-tiles">
          {[["Proteína", nut.eaten.protein, t && t.protein, false], ["Carboidratos", nut.eaten.carbs, t && t.carbs, true], ["Gordura", nut.eaten.fat, t && t.fat, true]].map(([l, v, goal, cap]) => (
            <div key={l} className={"macro" + (cap && goal && v > goal ? " over" : "")}><span>{l}</span><b>{num0(v)} g</b>{goal ? <small>de {goal} g</small> : null}</div>
          ))}
        </div>
        <FoodDayStatus date={date} />
        {t && (
          <div className="tiles">
            <Tile label="Gasto estimado" value={num0(t.burn) + " kcal"} sub={t.fromSteps ? "base " + num0(t.still) + " + passos " + num0(t.stepsKcal) + (nut.steps ? " (" + num0(nut.steps) + ")" : "") + (nut.trainKcal ? " + treino " + num0(nut.trainKcal) : "") : (nut.trainKcal ? "dia normal " + num0(t.base) + " + treino " + num0(nut.trainKcal) : "dia normal (sem passos" + (date === todayKey() && nut.steps != null ? " suficientes ainda" : "") + ")")} />
            {nut.entries.length
              ? <Tile label="Balanço" tone={balance <= -200 ? "good" : balance > 0 ? "bad" : "warn"} value={(balance > 0 ? "+" : "") + num0(balance) + " kcal"} sub={"meta: −" + num0(t.deficit)} />
              : <Tile label="Balanço" value="–" sub="aparece com a primeira refeição" />}
          </div>
        )}
        {date === todayKey() && <HealthSyncButton />}
        <WaterButtons date={date} target={t && t.waterMl} />
      </Card>

      <AreaAction tone="food" onClick={() => setAdding(mealForHour())}>Registrar refeição</AreaAction>
      {date === todayKey() && <CoachCard role="nutri" />}

      {/* meals with food get their own card; the empty ones share one compact list */}
      {MEALS.map(([k, l]) => {
        const items = nut.entries.filter(e => e.meal === k);
        if (!items.length) return null;
        const tot = totals(items);
        return (
          <Card key={k} title={l} aside={num0(tot.kcal) + " kcal, P " + num0(tot.protein) + " g"}>
            <div className="list">
              {items.map(e => (
                <div className="li" key={e.id}>
                  <button type="button" className="main linkrow" onClick={() => setEditFood(e)}><div>{e.name}{e.brand && <span className="muted small">, {e.brand}</span>}</div><div className="muted small num">{num0(e.grams)} g, P {num1(e.protein)}, C {num1(e.carbs)}, G {num1(e.fat)}</div></button>
                  <span className="inline-form"><span className="num">{num0(e.kcal)} kcal</span><DeleteButton label={"Apagar " + e.name} onConfirm={() => d.remove("foodLog/" + e.id)} /></span>
                </div>
              ))}
            </div>
            <div className="inline-form"><button className="btn small" onClick={() => setAdding(k)}>{addTo(l)}</button><SaveMeal meal={k} entries={items} /></div>
          </Card>
        );
      })}
      {date === todayKey() && <MealShadow date={date} />}
      {MEALS.some(([k]) => !nut.entries.some(e => e.meal === k)) && (
        <Card title={nut.entries.length ? "Outras refeições" : "Refeições"}>
          <ul className="meal-empty">
            {MEALS.filter(([k]) => !nut.entries.some(e => e.meal === k)).map(([k, l]) => {
              const ySame = d.foodLog.some(e => e.date === yesterday && e.meal === k);
              return (
                <li key={k}>
                  <span>{l}</span>
                  <span className="inline-form">
                    {ySame && <button className="btn small" onClick={() => copyMeal(k)}>Como ontem</button>}
                    <button className="btn small primary" onClick={() => setAdding(k)} aria-label={addTo(l)}><Ico name="plus" size={16} /> Adicionar</button>
                  </span>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      <EditSheet item={editFood} title="Editar registro" onClose={() => setEditFood(null)} path={e => "foodLog/" + e.id} deleteText="Apagar registro" fields={[
        { k: "name", label: "Alimento", required: true },
        { k: "grams", label: "Quantidade (g)", type: "number", step: "1", hint: "Se mudar só a quantidade, os valores acompanham." },
        { k: "meal", label: "Refeição", type: "select", options: MEALS.map(([k, l]) => [k, l]) },
        { k: "date", label: "Dia", type: "date", required: true },
        { k: "kcal", label: "kcal", type: "number", step: "1" },
        { k: "protein", label: "Proteína (g)", type: "number", step: "0.1" },
        { k: "carbs", label: "Carboidratos (g)", type: "number", step: "0.1" },
        { k: "fat", label: "Gordura (g)", type: "number", step: "0.1" }
      ]} transform={(p, e) => {
        const same = ["kcal", "protein", "carbs", "fat"].every(k => Number(p[k]) === Number(e[k]));
        const g0 = Number(e.grams) || 0, g1 = Number(p.grams) || 0;
        if (same && g0 > 0 && g1 > 0 && g1 !== g0) { const k = g1 / g0; return { ...p, kcal: Math.round(e.kcal * k), protein: round2(e.protein * k), carbs: round2(e.carbs * k), fat: round2(e.fat * k) } }
        return p;
      }} />
      <RecipesCard date={date} />
      {d.foods.length > 0 && (
        <Card title="Os meus alimentos" aside={d.foods.length}>
          <details className="wish-more">
            <summary>Ver e editar</summary>
            <div className="list">
              {d.foods.slice().sort((a, b) => a.name.localeCompare(b.name)).map(f => (
                <div className="li" key={f.id}>
                  <button type="button" className="main linkrow" onClick={() => setEditMine({ ...f, kcal100: f.per100 && f.per100.kcal, p100: f.per100 && f.per100.protein, c100: f.per100 && f.per100.carbs, f100: f.per100 && f.per100.fat })}><div>{f.name}{f.brand && <span className="muted small">, {f.brand}</span>}</div><div className="muted small num">por 100 g: {f.per100 ? num0(f.per100.kcal) + " kcal, P " + num1(f.per100.protein) : "sem valores"}</div></button>
                  <DeleteButton label={"Apagar " + f.name} onConfirm={() => d.remove("foods/" + f.id)} />
                </div>
              ))}
            </div>
          </details>
        </Card>
      )}
      <EditSheet item={editMine} title="Editar alimento" onClose={() => setEditMine(null)} path={f => "foods/" + f.id} deleteText="Apagar alimento" fields={[
        { k: "name", label: "Nome", required: true },
        { k: "brand", label: "Marca" },
        { k: "servingGrams", label: "Porção habitual (g)", type: "number", step: "1" },
        { k: "kcal100", label: "kcal por 100 g", type: "number", step: "1" },
        { k: "p100", label: "Proteína por 100 g", type: "number", step: "0.1" },
        { k: "c100", label: "Carboidratos por 100 g", type: "number", step: "0.1" },
        { k: "f100", label: "Gordura por 100 g", type: "number", step: "0.1" }
      ]} transform={p => ({ name: p.name, brand: p.brand || "", servingGrams: p.servingGrams || null, per100: { kcal: Math.round(p.kcal100 || 0), protein: round2(p.p100 || 0), carbs: round2(p.c100 || 0), fat: round2(p.f100 || 0) } })} />
      <Card title="Últimos 7 dias" aside={t ? "meta de hoje " + num0(t.kcal) + " kcal" : null}><WeekChart date={date} /></Card>
      <Shopping />

      <Sheet open={!!adding} onClose={() => setAdding(null)} title={adding ? addTo(mealLabel(adding)) : ""}>
        {adding && <FoodPicker date={date} meal={adding} onDone={() => setAdding(null)} />}
      </Sheet>
    </>
  );
}
