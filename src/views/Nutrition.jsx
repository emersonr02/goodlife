import { useEffect, useMemo, useRef, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useDayNutrition } from "../data/hooks.js";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, Chips, DeleteButton, Empty, Field, NumInput, PageHead, Sheet, Tile } from "../ui/kit.jsx";
import { Ring } from "../ui/charts.jsx";
import { WaterButtons } from "./forms.jsx";
import { MEALS, mealForHour, mealLabel, portion, searchFoods, foodByBarcode, dailyTargets, totals } from "../lib/nutrition.js";
import { WEEKDAYS_LONG, WEEKDAYS_SHORT, MONTHS, parseDay, shiftDay, todayKey } from "../lib/dates.js";
import { num0, num1, round2, toNum } from "../lib/format.js";
import { workoutKcal } from "../lib/training.js";

const slug = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const foodKey = f => (f.barcode ? "b" + f.barcode : "n" + slug(f.name) + (f.brand ? "_" + slug(f.brand) : "")).slice(0, 120);

/* ---------- barcode scanner (BarcodeDetector, available in Chrome / Android WebView) ---------- */
function Scanner({ onCode }) {
  const video = useRef(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let stream, stop = false, timer;
    async function run() {
      if (!("BarcodeDetector" in window)) { setErr("Este browser não lê códigos de barras. Escreve o código à mão."); return }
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
      } catch (e) { setErr("Não foi possível abrir a câmara. Dá permissão ou escreve o código à mão.") }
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
  const [grams, setGrams] = useState(String(food.lastGrams || food.servingGrams || 100));
  const [m, setM] = useState(meal);
  const n = portion(food.per100, toNum(grams));
  async function add() {
    const g = toNum(grams);
    if (!(g > 0)) return toast("Indica a quantidade.");
    const id = await d.add("foodLog", { date, meal: m, name: food.name, brand: food.brand || "", grams: g, ...n, foodId: foodKey(food) });
    if (!id) return;
    const lib = d.foods.find(x => x.id === foodKey(food));
    d.save("foods/" + foodKey(food), { name: food.name, brand: food.brand || "", barcode: food.barcode || "", per100: food.per100, servingGrams: food.servingGrams || null,
      favorite: !!(lib && lib.favorite), uses: ((lib && lib.uses) || 0) + 1, lastGrams: g, lastUsed: date, source: food.source || "manual" });
    toast(food.name + " adicionado ao " + mealLabel(m).toLowerCase() + ".");
    onDone();
  }
  return (
    <div className="f">
      <div><strong>{food.name}</strong>{food.brand && <span className="muted"> · {food.brand}</span>}</div>
      <div className="muted small">Por 100 g: {food.per100.kcal} kcal · P {num1(food.per100.protein)} · H {num1(food.per100.carbs)} · G {num1(food.per100.fat)}</div>
      <div className="row">
        <Field label="Quantidade (g ou ml)"><NumInput step="1" min="1" value={grams} onChange={setGrams} /></Field>
        <Field label="Refeição"><select value={m} onChange={e => setM(e.target.value)}>{MEALS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
      </div>
      {food.servingGrams && <div className="subtabs">{[0.5, 1, 2].map(f => <button key={f} type="button" onClick={() => setGrams(String(Math.round(food.servingGrams * f)))}>{f === 1 ? "1 porção" : f + " porções"} ({Math.round(food.servingGrams * f)} g)</button>)}</div>}
      <div className="tiles">
        <Tile label="Energia" value={n.kcal + " kcal"} tone="accent" />
        <Tile label="Proteína" value={num1(n.protein) + " g"} tone="good" />
        <Tile label="Hidratos" value={num1(n.carbs) + " g"} tone="warn" />
        <Tile label="Gordura" value={num1(n.fat) + " g"} tone="calm" />
      </div>
      <div className="inline-form"><button className="btn primary" onClick={add}>Adicionar</button><button className="btn" onClick={onBack}>Voltar</button></div>
    </div>
  );
}

function ManualFood({ onPick }) {
  const toast = useToast();
  const [f, setF] = useState({ name: "", kcal: "", protein: "", carbs: "", fat: "", servingGrams: "100" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  return (
    <form className="f" onSubmit={e => {
      e.preventDefault();
      if (!f.name.trim() || !(toNum(f.kcal) >= 0)) return toast("Indica o nome e as calorias.");
      onPick({ name: f.name.trim(), brand: "", per100: { kcal: Math.round(toNum(f.kcal)), protein: round2(toNum(f.protein)), carbs: round2(toNum(f.carbs)), fat: round2(toNum(f.fat)) }, servingGrams: toNum(f.servingGrams) || null, source: "manual" });
    }}>
      <Field label="Nome" wide><input type="text" required maxLength={80} value={f.name} onChange={e => set("name", e.target.value)} placeholder="ex.: Sopa de legumes da mãe" /></Field>
      <p className="muted small" style={{ margin: 0 }}>Valores por 100 g (vêm no rótulo, na coluna "por 100 g").</p>
      <div className="row">
        <Field label="kcal"><NumInput step="1" min="0" required value={f.kcal} onChange={v => set("kcal", v)} /></Field>
        <Field label="Proteína (g)"><NumInput step="0.1" min="0" value={f.protein} onChange={v => set("protein", v)} /></Field>
        <Field label="Hidratos (g)"><NumInput step="0.1" min="0" value={f.carbs} onChange={v => set("carbs", v)} /></Field>
        <Field label="Gordura (g)"><NumInput step="0.1" min="0" value={f.fat} onChange={v => set("fat", v)} /></Field>
      </div>
      <Field label="Porção habitual (g)"><NumInput step="1" min="1" value={f.servingGrams} onChange={v => set("servingGrams", v)} /></Field>
      <div><button className="btn primary" type="submit">Continuar</button></div>
    </form>
  );
}

export function FoodPicker({ date = todayKey(), meal = mealForHour(), onDone }) {
  const d = useData();
  const [tab, setTab] = useState("search");
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("");
  const [picked, setPicked] = useState(null);
  const [code, setCode] = useState("");
  const recent = useMemo(() => d.foods.slice().sort((a, b) => (b.favorite - a.favorite) || ((b.uses || 0) - (a.uses || 0))).slice(0, 30), [d.foods]);
  const localHits = q.trim().length >= 2 ? d.foods.filter(f => (f.name + " " + (f.brand || "")).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : [];

  useEffect(() => {
    if (tab !== "search" || q.trim().length < 3) { setResults([]); setStatus(""); return }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setStatus("A procurar…");
      try { const r = await searchFoods(q.trim(), ctrl.signal); setResults(r); setStatus(r.length ? "" : "Nada encontrado. Experimenta outro nome ou cria à mão.") }
      catch (e) { if (e.name !== "AbortError") setStatus("Sem ligação à base de alimentos. Usa os teus alimentos ou cria à mão.") }
    }, 450);
    return () => { clearTimeout(t); ctrl.abort() };
  }, [q, tab]);

  async function lookup(c) {
    const codeStr = String(c).trim();
    if (!codeStr) return;
    const local = d.foods.find(f => f.barcode === codeStr);
    if (local) { setPicked(local); return }
    setStatus("A procurar o código " + codeStr + "…");
    try { const f = await foodByBarcode(codeStr); if (f) { setStatus(""); setPicked(f) } else setStatus("Produto não encontrado. Cria-o à mão — fica guardado para a próxima.") }
    catch (_) { setStatus("Sem ligação. Tenta de novo ou cria à mão.") }
  }

  if (picked) return <PortionStep food={picked} meal={meal} date={date} onBack={() => setPicked(null)} onDone={onDone} />;
  const Row = ({ f }) => (
    <button type="button" className="food-row" onClick={() => setPicked(f)}>
      <span className="main"><span>{f.favorite ? "★ " : ""}{f.name}</span>{f.brand && <span className="muted small"> · {f.brand}</span>}</span>
      <span className="muted small num">{f.per100.kcal} kcal/100 g</span>
    </button>
  );
  return (
    <div className="f">
      <Chips label="Como procurar" value={tab} onChange={setTab} options={[["search", "Pesquisar"], ["mine", "Os meus"], ["barcode", "Código de barras"], ["manual", "Criar"]]} />
      {tab === "search" && (
        <>
          <Field label="Alimento" wide><input type="search" autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="ex.: iogurte grego, frango, Mimosa" /></Field>
          {localHits.length > 0 && <div className="food-list"><div className="muted small">Os teus alimentos</div>{localHits.map(f => <Row key={f.id} f={f} />)}</div>}
          {status && <p className="muted small">{status}</p>}
          {results.length > 0 && <div className="food-list"><div className="muted small">Open Food Facts</div>{results.map((f, i) => <Row key={(f.barcode || f.name) + i} f={f} />)}</div>}
        </>
      )}
      {tab === "mine" && (recent.length ? <div className="food-list">{recent.map(f => <Row key={f.id} f={f} />)}</div> : <Empty>Os alimentos que registas ficam guardados aqui.</Empty>)}
      {tab === "barcode" && (
        <>
          <Scanner onCode={c => { setCode(c); lookup(c) }} />
          <form className="inline-form" onSubmit={e => { e.preventDefault(); lookup(code) }}>
            <input type="text" inputMode="numeric" value={code} onChange={e => setCode(e.target.value)} placeholder="ou escreve o código" aria-label="Código de barras" />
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

export function Nutrition() {
  const d = useData();
  const toast = useToast();
  const [date, setDate] = useState(todayKey());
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
      <PageHead kicker={WEEKDAYS_LONG[dt.getDay()]} title={date === todayKey() ? "Hoje" : dt.getDate() + " de " + MONTHS[dt.getMonth()]}>
        <div className="monthnav">
          <button className="btn icon" onClick={() => setDate(shiftDay(date, -1))} aria-label="Dia anterior">‹</button>
          {date !== todayKey() && <button className="btn" onClick={() => setDate(todayKey())}>Hoje</button>}
          <button className="btn icon" onClick={() => setDate(shiftDay(date, 1))} aria-label="Dia seguinte">›</button>
        </div>
      </PageHead>

      {!t && <div className="note">Para calcular a tua meta diária preciso do teu perfil (altura, data de nascimento, sexo, atividade) em <a href="#ajustes">Ajustes</a> e de um peso registado em <a href="#saude">Saúde</a>.</div>}

      <Card>
        <div className="ring-row">
          <Ring value={nut.eaten.kcal} max={t ? t.kcal : 0} label={t ? num0(Math.abs(t.kcal - nut.eaten.kcal)) : num0(nut.eaten.kcal)} sub={!t ? "kcal comidas" : nut.eaten.kcal > t.kcal ? "kcal acima da meta" : "kcal restantes"} size={140} />
          <div className="bars" style={{ flex: 1, minWidth: 200 }}>
            <Bar label="Proteína" right={num0(nut.eaten.protein) + (t ? " / " + t.protein : "") + " g"} value={nut.eaten.protein} max={t ? t.protein : 1} tone="good" />
            <Bar label="Hidratos" right={num0(nut.eaten.carbs) + (t ? " / " + t.carbs : "") + " g"} value={nut.eaten.carbs} max={t ? t.carbs : 1} tone={t && nut.eaten.carbs > t.carbs ? "bad" : "warn"} />
            <Bar label="Gordura" right={num0(nut.eaten.fat) + (t ? " / " + t.fat : "") + " g"} value={nut.eaten.fat} max={t ? t.fat : 1} tone="accent" />
          </div>
        </div>
        {t && (
          <div className="tiles">
            <Tile label="Comido" value={num0(nut.eaten.kcal) + " kcal"} />
            <Tile label="Gasto estimado" value={num0(t.burn) + " kcal"} sub={"base " + num0(t.base) + (nut.trainKcal ? " + treino " + num0(nut.trainKcal) : "")} />
            <Tile label="Balanço" tone={balance <= -200 ? "good" : balance > 0 ? "bad" : "warn"} value={(balance > 0 ? "+" : "") + num0(balance) + " kcal"} sub={"meta: −" + num0(t.deficit)} />
          </div>
        )}
        <WaterButtons date={date} target={t && t.waterMl} />
      </Card>

      {MEALS.map(([k, l]) => {
        const items = nut.entries.filter(e => e.meal === k);
        const tot = totals(items);
        const ySame = d.foodLog.some(e => e.date === yesterday && e.meal === k);
        return (
          <Card key={k} title={l} aside={items.length ? num0(tot.kcal) + " kcal · P " + num0(tot.protein) + " g" : null}>
            {items.length > 0 && (
              <div className="list">
                {items.map(e => (
                  <div className="li" key={e.id}>
                    <div className="main"><div>{e.name}{e.brand && <span className="muted small"> · {e.brand}</span>}</div><div className="muted small num">{num0(e.grams)} g · P {num1(e.protein)} · H {num1(e.carbs)} · G {num1(e.fat)}</div></div>
                    <span className="inline-form"><span className="num">{num0(e.kcal)} kcal</span><DeleteButton label={"Apagar " + e.name} onConfirm={() => d.remove("foodLog/" + e.id)} /></span>
                  </div>
                ))}
              </div>
            )}
            <div className="inline-form">
              <button className="btn" onClick={() => setAdding(k)}>Adicionar alimento</button>
              {!items.length && ySame && <button className="btn" onClick={() => copyMeal(k)}>Repetir o de ontem</button>}
            </div>
          </Card>
        );
      })}

      <Card title="Últimos 7 dias" aside={t ? "meta de hoje " + num0(t.kcal) + " kcal" : null}><WeekChart date={date} /></Card>

      <Sheet open={!!adding} onClose={() => setAdding(null)} title={"Adicionar ao " + (adding ? mealLabel(adding).toLowerCase() : "")}>
        {adding && <FoodPicker date={date} meal={adding} onDone={() => setAdding(null)} />}
      </Sheet>
    </>
  );
}
