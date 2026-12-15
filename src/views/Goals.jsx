import { EditSheet } from "../ui/RecordEditor.jsx";
import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, DeleteButton, Empty, Field, NumInput, PageHead } from "../ui/kit.jsx";
import { daysBetween, parseDay, todayKey } from "../lib/dates.js";
import { money, num0, num1, pct, round2, toNum } from "../lib/format.js";
import { debtStatus, wishSaved } from "../lib/finance.js";
import { MEDIA_TYPES } from "./Library.jsx";

export const GOAL_KINDS = [
  ["workouts", "Número de treinos"],
  ["media", "Livros, jogos, filmes ou séries terminados"],
  ["weight", "Chegar a um peso"],
  ["save", "Poupar / investir um valor"],
  ["wish", "Comprar um item da wishlist"],
  ["debt", "Acabar de pagar uma dívida"],
  ["sleep", "Média de sono"],
  ["manual", "Outra (atualizo eu)"]
];

/** Current value, target and a label for any goal kind, computed from records. */
export function goalProgress(g, d) {
  const y = String(g.year || new Date().getFullYear());
  const inYear = k => String(k || "").slice(0, 4) === y;
  const target = Number(g.target) || 0;
  switch (g.kind) {
    case "workouts": { const v = d.workouts.filter(w => inYear(w.date)).length; return { value: v, target, label: v + " / " + target + " treinos" } }
    case "media": { const v = d.media.filter(m => m.status === "done" && inYear(m.finishedAt) && (!g.mediaType || m.type === g.mediaType)).length; return { value: v, target, label: v + " / " + target } }
    case "weight": {
      const ws = d.weights.slice().sort((a, b) => a.date.localeCompare(b.date));
      const start = Number(g.startKg) || (ws.find(w => inYear(w.date)) || ws[0] || {}).kg;
      const cur = (ws[ws.length - 1] || {}).kg;
      if (!start || !cur) return { value: 0, target: 1, label: "Registre o peso para ver o progresso" };
      const total = Math.abs(start - target), done = Math.max(0, start > target ? start - cur : cur - start);
      return { value: Math.min(done, total), target: total || 1, label: num1(cur) + " kg, meta " + num1(target) + " kg (partida " + num1(start) + ")" };
    }
    case "save": { const from = String(g.createdAt || "").slice(0, 10) || y + "-01-01"; const inWin = k => (g.until ? k >= from && k <= g.until : inYear(k)); const v = d.tx.filter(t => t.type === "invest" && inWin(t.date) && (!g.asset || t.category === g.asset)).reduce((a, t) => a + (t.withdraw ? -1 : 1) * (Number(t.amount) || 0), 0); return { value: v, target, label: money(v) + " / " + money(target), money: true } }
    case "wish": { const w = d.wishlist.find(x => x.id === g.wishId); if (!w) return { value: 0, target: 1, label: "Item não encontrado" }; const s = w.bought ? Number(w.price) : wishSaved(w); return { value: s, target: Number(w.price) || 1, label: w.bought ? "Comprado" : money(s) + " / " + money(w.price), money: true } }
    case "debt": { const x = d.debts.find(z => z.id === g.debtId); if (!x) return { value: 0, target: 1, label: "Dívida não encontrada" }; const st = debtStatus(x, d.tx); return { value: st.paidCount, target: st.total || 1, label: st.paidCount + " / " + st.total + " prestações" } }
    case "sleep": { const sl = d.sleep.filter(s => inYear(s.date)); const avg = sl.length ? sl.reduce((a, b) => a + b.hours, 0) / sl.length : 0; return { value: Math.min(avg, target), target, label: "média " + num1(avg) + " h, meta " + num1(target) + " h", avg: true } }
    default: { const v = Number(g.current) || 0; return { value: v, target, label: num1(v) + " / " + num1(target) + (g.unit ? " " + g.unit : "") } }
  }
}

/**
 * Pace from the day the goal was set (not from 1 January, which made a goal set in November
 * look hopelessly late), and what it takes per week from here to the end of the year.
 */
function pace(g, p) {
  if (["weight", "wish", "debt", "sleep"].includes(g.kind) || !p.target) return null;
  const y = Number(g.year || new Date().getFullYear());
  const t = todayKey();
  const end = g.until || y + "-12-31";
  if (!g.until && t.slice(0, 4) !== String(y)) return null;
  if (t > end) return null;
  const set = String(g.createdAt || "").slice(0, 10);
  const start = g.until ? (set || t) : set && set.slice(0, 4) === String(y) ? set : y + "-01-01";
  const total = daysBetween(start, end) + 1;
  const gone = Math.min(total, daysBetween(start, t) + 1);
  const expected = p.target * (gone / total);
  const weeksLeft = Math.max(1, (total - gone) / 7);
  const perWeek = Math.max(0, (p.target - p.value) / weeksLeft);
  return { expected, ahead: p.value >= expected, perWeek, perMonth: Math.max(0, (p.target - p.value) / Math.max(1, (total - gone) / 30.4)), end };
}

function GoalForm({ onDone }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState({ title: "", kind: "workouts", target: "", year: String(new Date().getFullYear()), mediaType: "livro", asset: "", until: "", wishId: "", debtId: "", unit: "", startKg: "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const assets = (d.config && d.config.investAssets) || [];
  const needsTarget = !["wish", "debt"].includes(f.kind);
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      if (!f.title.trim()) return toast("Dê um nome à meta.");
      if (needsTarget && !(toNum(f.target) > 0)) return toast("Indique o valor a atingir.");
      const g = { title: f.title.trim(), kind: f.kind, year: Number(f.year), target: round2(toNum(f.target)) };
      if (f.kind === "media") g.mediaType = f.mediaType;
      if (f.kind === "save" && f.asset) g.asset = f.asset;
      if (f.kind === "save" && f.until) { g.until = f.until; g.year = Number(f.until.slice(0, 4)) }
      if (f.kind === "wish") { if (!f.wishId) return toast("Escolha o item."); g.wishId = f.wishId }
      if (f.kind === "debt") { if (!f.debtId) return toast("Escolha a dívida."); g.debtId = f.debtId }
      if (f.kind === "manual") { g.unit = f.unit.trim(); g.current = 0 }
      if (f.kind === "weight" && toNum(f.startKg)) g.startKg = toNum(f.startKg);
      if (await d.add("goals", g)) { toast("Meta criada."); onDone && onDone() }
    }}>
      <div className="row">
        <Field label="Meta" wide><input type="text" required maxLength={80} value={f.title} onChange={e => set("title", e.target.value)} placeholder="ex.: 200 treinos em 2027" /></Field>
        <Field label="Ano"><NumInput step="1" value={f.year} onChange={v => set("year", v)} /></Field>
      </div>
      <div className="row">
        <Field label="Tipo"><select value={f.kind} onChange={e => set("kind", e.target.value)}>{GOAL_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        {f.kind === "media" && <Field label="De"><select value={f.mediaType} onChange={e => set("mediaType", e.target.value)}>{MEDIA_TYPES.map(([k, l]) => <option key={k} value={k}>{l}s</option>)}</select></Field>}
        {f.kind === "save" && <Field label="Até (opcional)" hint="Férias, carro, entrada da casa: diga quanto pôr de parte por mês."><input type="date" value={f.until} onChange={e => set("until", e.target.value)} /></Field>}
        {f.kind === "save" && <Field label="Destino (opcional)"><select value={f.asset} onChange={e => set("asset", e.target.value)}><option value="">Todos</option>{assets.map(a => <option key={a}>{a}</option>)}</select></Field>}
        {f.kind === "wish" && <Field label="Item"><select value={f.wishId} onChange={e => set("wishId", e.target.value)}><option value="">—</option>{d.wishlist.filter(w => !w.bought).map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>}
        {f.kind === "debt" && <Field label="Dívida"><select value={f.debtId} onChange={e => set("debtId", e.target.value)}><option value="">—</option>{d.debts.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>}
        {needsTarget && <Field label={f.kind === "weight" ? "Peso alvo (kg)" : f.kind === "save" ? "Valor (€)" : f.kind === "sleep" ? "Horas" : "Quantidade"}><NumInput step="any" min="0" value={f.target} onChange={v => set("target", v)} /></Field>}
        {f.kind === "weight" && <Field label="Peso de partida (opcional)"><NumInput step="0.1" value={f.startKg} onChange={v => set("startKg", v)} /></Field>}
        {f.kind === "manual" && <Field label="Unidade"><input type="text" maxLength={20} value={f.unit} onChange={e => set("unit", e.target.value)} placeholder="ex.: cursos" /></Field>}
      </div>
      <div><button className="btn primary" type="submit">Criar meta</button></div>
    </form>
  );
}

export function Goals() {
  const [edit, setEdit] = useState(null);
  const d = useData();
  const [year, setYear] = useState(new Date().getFullYear());
  const [adding, setAdding] = useState(false);
  const goals = d.goals.filter(g => Number(g.year) === year || (g.until && Number(g.until.slice(0, 4)) >= year && Number(String(g.createdAt || g.until).slice(0, 4)) <= year));
  return (
    <>
      <PageHead title={"Metas de " + year}>
        <div className="monthnav"><button className="btn icon" onClick={() => setYear(year - 1)} aria-label="Ano anterior">‹</button><button className="btn icon" onClick={() => setYear(year + 1)} aria-label="Ano seguinte">›</button></div>
      </PageHead>
      {!goals.length && <Empty>Sem metas para {year}. O progresso calcula-se sozinho a partir dos seus registros.</Empty>}
      <div className="grid">
        {goals.map(g => {
          const p = goalProgress(g, d);
          const pc = pace(g, p);
          const done = p.value >= p.target;
          return (
            <Card key={g.id} title={g.title} aside={<button type="button" className="linklike small" onClick={() => setEdit(g)}>Editar</button>} className={done ? "good-border" : ""}>
              <Bar label={p.label} right={pct(p.value, p.target) + "%"} value={p.value} max={p.target} tone={done ? "" : "accent"} />
              {done ? <p className="good-text small" style={{ margin: 0 }}><strong>Meta atingida.</strong></p>
                : pc && <p className="muted small" style={{ margin: 0 }}>{pc.ahead ? "No ritmo. " : ""}{g.until ? "Para lá chegar até " + parseDay(g.until).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" }) + ": " : "Para lá chegar até o fim do ano: "}{p.money && g.until ? money(pc.perMonth) + " por mês" : (p.money ? money(pc.perWeek) : num1(pc.perWeek).replace(/,0$/, "")) + " por semana"}.</p>}
              {g.kind === "manual" && (
                <div className="inline-form small">
                  <button className="btn icon" onClick={() => d.patch("goals/" + g.id, { current: Math.max(0, (Number(g.current) || 0) - 1) })}>−1</button>
                  <button className="btn icon" onClick={() => d.patch("goals/" + g.id, { current: (Number(g.current) || 0) + 1 })}>+1</button>
                </div>
              )}
            </Card>
          );
        })}
      </div>
      <EditSheet item={edit} title="Editar meta" onClose={() => setEdit(null)} path={g => "goals/" + g.id} deleteText="Apagar meta" fields={g => [
        { k: "title", label: "Nome", required: true },
        ...(["wish", "debt"].includes(g.kind) ? [] : [{ k: "target", label: "Valor a atingir", type: "number", step: "any" }]),
        ...(g.kind === "manual" ? [{ k: "current", label: "Já feito", type: "number", step: "any" }] : []),
        ...(g.kind === "save" ? [{ k: "until", label: "Até (opcional)", type: "date" }] : []),
        { k: "year", label: "Ano", type: "number", step: "1", min: "2000" }
      ]} transform={p => ({ ...p, year: p.until ? Number(String(p.until).slice(0, 4)) : Number(p.year) || new Date().getFullYear() })} />
      {adding ? <Card title="Nova meta"><GoalForm onDone={() => setAdding(false)} /></Card> : <button className="btn primary" onClick={() => setAdding(true)}>Nova meta</button>}
    </>
  );
}
