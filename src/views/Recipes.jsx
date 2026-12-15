import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, DeleteBlock, DeleteButton, Field, NumInput, Sheet } from "../ui/kit.jsx";
import { EditSheet } from "../ui/RecordEditor.jsx";
import { ChipSelect } from "../ui/controls.jsx";
import { FOODS, searchLocalFoods } from "../catalog/foods.js";
import { FOODS_BR } from "../catalog/foodsBr.js";
import { baseRecipes } from "../catalog/recipesBase.js";
import { MEALS, mealForHour, mealLabel } from "../lib/nutrition.js";
import { freshLeftovers, itemsFromEntries, leftoverEntry, recipeDose, recipeEntry, recipePer100, savedMealItems, savedMealTotals } from "../lib/recipes.js";
import { num0, toNum } from "../lib/format.js";
import { parseDay, todayKey } from "../lib/dates.js";

/* ---------- recipe editor ---------- */
export function RecipeEditor({ recipe, onDone }) {
  const d = useData();
  const toast = useToast();
  const [r, setR] = useState(() => recipe ? { ...recipe, items: (recipe.items || []).map(i => ({ ...i })) } : { name: "", servings: 4, cookedGrams: "", items: [] });
  const [q, setQ] = useState("");
  const set = (k, v) => setR(s => ({ ...s, [k]: v }));
  const mine = useMemo(() => d.foods.filter(f => f.per100), [d.foods]);
  const found = useMemo(() => (q.trim().length < 2 ? [] : searchLocalFoods(q, [...mine, ...FOODS, ...FOODS_BR], 10)), [q, mine]);
  const addFood = f => { setR(s => ({ ...s, items: [...s.items, { name: f.name, foodId: f.id || "", grams: (f.portions && f.portions[0] && f.portions[0].grams) || 100, per100: f.per100 }] })); setQ("") };
  const setItem = (i, grams) => setR(s => ({ ...s, items: s.items.map((it, k) => (k === i ? { ...it, grams } : it)) }));
  const dropItem = i => setR(s => ({ ...s, items: s.items.filter((_, k) => k !== i) }));
  const clean = { ...r, servings: Math.max(1, Math.round(toNum(r.servings) || 1)), cookedGrams: toNum(r.cookedGrams) || null, items: r.items.map(i => ({ ...i, grams: toNum(i.grams) || 0 })).filter(i => i.grams > 0) };
  const dose = recipeDose(clean);
  async function save() {
    if (!clean.name.trim()) return toast("Dá um nome à receita.");
    if (!clean.items.length) return toast("Junta pelo menos um ingrediente.");
    const { id, ...data } = clean;
    const doc = { ...data, name: clean.name.trim(), updatedAt: new Date().toISOString() };
    if (recipe && recipe.id) await d.save("recipes/" + recipe.id, doc);
    else await d.add("recipes", { ...doc, createdAt: new Date().toISOString() });
    toast("Receita guardada: " + dose.kcal + " kcal e " + num0(dose.protein) + " g de proteína por dose.");
    onDone && onDone();
  }
  return (
    <div className="sheet-body">
      <Field label="Nome" wide><input type="text" maxLength={80} value={r.name} onChange={e => set("name", e.target.value)} placeholder="ex.: Bolonhesa" /></Field>
      <div className="row">
        <Field label="Doses"><NumInput min="1" step="1" value={r.servings} onChange={v => set("servings", v)} /></Field>
        <Field label="Peso cozinhado (g)" hint="Opcional. Para registar em gramas."><NumInput min="0" step="10" value={r.cookedGrams || ""} onChange={v => set("cookedGrams", v)} /></Field>
      </div>
      <p className="food-sec">Ingredientes</p>
      {r.items.length > 0 && (
        <ul className="rc-items">
          {r.items.map((it, i) => (
            <li key={i}>
              <span className="main">{it.name}</span>
              <span className="inline-form"><NumInput className="grams" min="0" step="10" value={it.grams} onChange={v => setItem(i, v)} aria-label={"Gramas de " + it.name} /> g <DeleteButton label={"Tirar " + it.name} onConfirm={() => dropItem(i)} /></span>
            </li>
          ))}
        </ul>
      )}
      <input className="input" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Juntar ingrediente: carne picada, massa…" aria-label="Procurar ingrediente" />
      {found.length > 0 && <div className="food-list">{found.map(f => <button key={f.id} type="button" className="food-row" onClick={() => addFood(f)}><span className="main">{f.name}</span><span className="muted small num">{f.per100.kcal} kcal</span></button>)}</div>}
      {clean.items.length > 0 && <p className="macro-line"><span>Por dose: <b className="num">{dose.kcal}</b> kcal</span><span><b className="num">{num0(dose.protein)}</b> g proteína</span><span><b className="num">{num0(dose.carbs)}</b> g hidratos</span><span><b className="num">{num0(dose.grams)}</b> g</span></p>}
      <button type="button" className="btn primary lg block" onClick={save}>Guardar receita</button>
      {recipe && recipe.id && <DeleteBlock text="Apagar receita" onConfirm={async () => { await d.remove("recipes/" + recipe.id); onDone && onDone() }} />}
    </div>
  );
}

/* ---------- log a recipe (and keep what is left) ---------- */
function LogRecipe({ recipe, date, onDone }) {
  const d = useData();
  const toast = useToast();
  const [meal, setMeal] = useState(mealForHour());
  const [eat, setEat] = useState(1);
  const [cooked, setCooked] = useState(false);
  const n = Math.max(1, Number(recipe.servings) || 1);
  const e = recipeEntry(recipe, eat);
  async function go() {
    if (!(await d.add("foodLog", { ...e, date, meal }))) return;
    if (cooked && n - eat > 0) await d.add("leftovers", { recipeId: recipe.id, name: recipe.name, cookedOn: date, servingsLeft: n - eat, dose: recipeDose(recipe, 1) });
    toast(recipe.name + ": " + e.kcal + " kcal." + (cooked && n - eat > 0 ? " Ficam " + (n - eat) + " doses para os próximos dias." : ""));
    onDone();
  }
  return (
    <div className="sheet-body">
      <p className="muted small">Por dose: {recipeDose(recipe).kcal} kcal, {num0(recipeDose(recipe).protein)} g de proteína.</p>
      <ChipSelect label="Doses" small value={eat} onChange={setEat} options={[[0.5, "½"], [1, "1"], [1.5, "1½"], [2, "2"]]} />
      <ChipSelect label="Refeição" small value={meal} onChange={setMeal} options={MEALS.map(([k, l]) => [k, l])} />
      <label className="check"><input type="checkbox" checked={cooked} onChange={x => setCooked(x.target.checked)} /> Cozinhei agora as {n} doses (guarda as que sobram)</label>
      <button type="button" className="btn food lg block" onClick={go}>Registar {e.kcal} kcal</button>
    </div>
  );
}

/** Edit a saved meal: name, meal and the grams of each food (values follow the grams). */
function SavedMealEditor({ saved, onDone }) {
  const d = useData();
  const toast = useToast();
  const [name, setName] = useState(saved.name || "");
  const [meal, setMeal] = useState(saved.meal || "lunch");
  const [items, setItems] = useState(() => (saved.items || []).map(i => ({ ...i })));
  const setG = (i, g) => setItems(xs => xs.map((x, k) => (k === i ? { ...x, grams: g } : x)));
  async function save() {
    const clean = items.map(x => {
      const g = toNum(x.grams) || 0;
      if (x.per100) return { ...x, grams: g };
      const old = Number(saved.items.find(y => y.name === x.name)?.grams) || g || 1, k = g / old;
      return { ...x, grams: g, kcal: Math.round((x.kcal || 0) * k), protein: (x.protein || 0) * k, carbs: (x.carbs || 0) * k, fat: (x.fat || 0) * k };
    }).filter(x => x.grams > 0);
    if (!name.trim() || !clean.length) return toast("Dá um nome e deixa pelo menos um alimento.");
    if (await d.patch("savedMeals/" + saved.id, { name: name.trim(), meal, items: clean })) { toast("Guardado."); onDone() }
  }
  return (
    <div className="sheet-body">
      <Field label="Nome" wide><input type="text" maxLength={80} value={name} onChange={e => setName(e.target.value)} /></Field>
      <ChipSelect label="Refeição" small value={meal} onChange={setMeal} options={MEALS.map(([k, l]) => [k, l])} />
      <ul className="rc-items">
        {items.map((it, i) => (
          <li key={i}><span className="main">{it.name}</span><span className="inline-form"><NumInput className="grams" min="0" step="10" value={it.grams} onChange={v => setG(i, v)} aria-label={"Gramas de " + it.name} /> g <DeleteButton label={"Tirar " + it.name} onConfirm={() => setItems(xs => xs.filter((_, k) => k !== i))} /></span></li>
        ))}
      </ul>
      <button type="button" className="btn primary lg block" onClick={save}>Guardar</button>
      <DeleteBlock text="Apagar refeição guardada" onConfirm={async () => { await d.remove("savedMeals/" + saved.id); onDone() }} />
    </div>
  );
}

/** Recipes, saved meals and leftovers, on the Comida screen. */
export function RecipesCard({ date = todayKey() }) {
  const d = useData();
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [log, setLog] = useState(null);
  const [editSaved, setEditSaved] = useState(null);
  const [editLeft, setEditLeft] = useState(null);
  const left = freshLeftovers(d.leftovers, date);
  const recipes = d.recipes.slice().sort((a, b) => a.name.localeCompare(b.name));
  async function logSaved(s) {
    const meal = s.meal || mealForHour();
    for (const it of savedMealItems(s)) { if (!(await d.add("foodLog", { ...it, date, meal }))) return }
    toast(s.name + " registado: " + num0(savedMealTotals(s).kcal) + " kcal.");
  }
  async function eatLeft(l) {
    if (!(await d.add("foodLog", { ...leftoverEntry(l), date, meal: mealForHour() }))) return;
    await d.patch("leftovers/" + l.id, { servingsLeft: Math.max(0, l.servingsLeft - 1) });
    toast("1 dose de " + l.name.toLowerCase() + " registada.");
  }
  return (
    <Card title="Receitas e refeições guardadas" aside={<button type="button" className="linklike small" onClick={() => setEdit({})}>Nova receita</button>}>
      {left.length > 0 && (
        <ul className="rc-list">
          {left.map(l => (
            <li key={l.id}>
              <button type="button" className="main linkrow" onClick={() => setEditLeft(l)}><b>Sobras: {l.name}</b><span className="muted small">{l.servingsLeft} {l.servingsLeft === 1 ? "dose" : "doses"}, cozinhado {l.cookedOn === date ? "hoje" : "a " + parseDay(l.cookedOn).getDate()}</span></button>
              <span className="inline-form"><button type="button" className="btn small food" onClick={() => eatLeft(l)}>Comer 1</button><DeleteButton label={"Deitar fora " + l.name} onConfirm={() => d.remove("leftovers/" + l.id)} /></span>
            </li>
          ))}
        </ul>
      )}
      {d.savedMeals.length > 0 && (
        <ul className="rc-list">
          {d.savedMeals.map(s => (
            <li key={s.id}>
              <button type="button" className="main linkrow" onClick={() => setEditSaved(s)}><b>{s.name}</b><span className="muted small">{(s.items || []).map(i => i.name).join(" + ")}. {num0(savedMealTotals(s).kcal)} kcal</span></button>
              <span className="inline-form"><button type="button" className="btn small food" onClick={() => logSaved(s)}>Registar</button><DeleteButton label={"Apagar " + s.name} onConfirm={() => d.remove("savedMeals/" + s.id)} /></span>
            </li>
          ))}
        </ul>
      )}
      {recipes.length > 0 ? (
        <ul className="rc-list">
          {recipes.map(r => {
            const dose = recipeDose(r), p = recipePer100(r);
            return (
              <li key={r.id}>
                <button type="button" className="main linkrow" onClick={() => setEdit(r)}><b>{r.name}</b><span className="muted small">{r.servings} doses. Por dose {dose.kcal} kcal, P {num0(dose.protein)} g. Por 100 g {p.kcal} kcal</span></button>
                <span className="inline-form"><button type="button" className="btn small food" onClick={() => setLog(r)}>Registar</button><DeleteButton label={"Apagar " + r.name} onConfirm={() => d.remove("recipes/" + r.id)} /></span>
              </li>
            );
          })}
        </ul>
      ) : !d.savedMeals.length && !left.length && <p className="muted small">Guarda os pratos que fazes (a bolonhesa, a sopa da semana) e regista uma dose com um toque. Também podes guardar uma refeição já registada: toca em Guardar no cartão dela.</p>}
      <details className="wish-more">
        <summary>Receitas prontas ({baseRecipes().length}): strogonoff, purê de mandioca, caldo verde…</summary>
        <ul className="rc-list">
          {baseRecipes().map(r => {
            const dose = recipeDose(r);
            return (
              <li key={r.id}>
                <span className="main"><b>{r.name}</b><span className="muted small">{r.items.map(i => i.name.split(",")[0]).join(", ")}. Por dose {dose.kcal} kcal, P {num0(dose.protein)} g</span></span>
                <span className="inline-form">
                  <button type="button" className="btn small food" onClick={() => setLog(r)}>Registar</button>
                  <button type="button" className="btn small ghost" onClick={async () => { const { id, base, alias, ...rest } = r; await d.add("recipes", { ...rest, createdAt: new Date().toISOString() }); toast(r.name + " copiado para as tuas receitas. Ajusta à tua maneira.") }}>Copiar</button>
                </span>
              </li>
            );
          })}
        </ul>
      </details>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit && edit.id ? "Editar receita" : "Nova receita"}>
        {edit && <RecipeEditor recipe={edit.id ? edit : null} onDone={() => setEdit(null)} />}
      </Sheet>
      <Sheet open={!!editSaved} onClose={() => setEditSaved(null)} title="Editar refeição guardada">
        {editSaved && <SavedMealEditor saved={editSaved} onDone={() => setEditSaved(null)} />}
      </Sheet>
      <EditSheet item={editLeft} title={l => "Sobras: " + l.name} onClose={() => setEditLeft(null)} path={l => "leftovers/" + l.id} deleteText="Deitar fora" fields={[
        { k: "servingsLeft", label: "Doses que sobram", type: "number", step: "1" },
        { k: "cookedOn", label: "Cozinhado a", type: "date" }
      ]} />
      <Sheet open={!!log} onClose={() => setLog(null)} title={log ? log.name : ""}>
        {log && <LogRecipe recipe={log} date={date} onDone={() => setLog(null)} />}
      </Sheet>
    </Card>
  );
}

/** "Guardar" on a meal card: as a saved meal (logged again in one tap) or as a recipe. */
export function SaveMeal({ meal, entries }) {
  const d = useData();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(mealLabel(meal) + " do costume");
  const [as, setAs] = useState("meal");
  async function go() {
    const items = itemsFromEntries(entries.map(({ id, date, createdAt, ...rest }) => rest));
    if (as === "meal") await d.add("savedMeals", { name: name.trim() || mealLabel(meal), meal, items, createdAt: new Date().toISOString() });
    else await d.add("recipes", { name: name.trim() || mealLabel(meal), servings: 1, cookedGrams: null, items, createdAt: new Date().toISOString() });
    toast((as === "meal" ? "Refeição guardada: " : "Receita guardada: ") + (name.trim() || mealLabel(meal)) + ".");
    setOpen(false);
  }
  return (
    <>
      <button type="button" className="btn small ghost" onClick={() => setOpen(true)}>Guardar</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={"Guardar o " + mealLabel(meal).toLowerCase()}>
        {open && (
          <div className="sheet-body">
            <ChipSelect label="Como" small value={as} onChange={setAs} options={[["meal", "Refeição do costume"], ["recipe", "Receita"]]} />
            <Field label="Nome" wide><input type="text" maxLength={80} value={name} onChange={e => setName(e.target.value)} /></Field>
            <p className="muted small">{as === "meal" ? "Fica nas sugestões e regista-se de uma vez." : "Fica nas receitas, com os ingredientes e as quantidades de hoje."}</p>
            <button type="button" className="btn primary lg block" onClick={go}>Guardar</button>
          </div>
        )}
      </Sheet>
    </>
  );
}
