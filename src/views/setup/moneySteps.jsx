// Setup steps for money: income, one card per area of life with a live picture of where
// the salary goes, pay days, and a closing summary with the savings proposal.
import { useEffect, useMemo, useState } from "react";
import { AllocationBar, ChipSelect, Stepper } from "../../ui/controls.jsx";
import { Ico } from "../../ui/icons.jsx";
import { FINANCE_AREAS, buildBudget } from "../../catalog/finance.js";
import { money, num0 } from "../../lib/format.js";

const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const AREA_ICON = { home: "home", transport: "car", food: "cart", health: "heart", subscriptions: "subscriptions", leisure: "leisure", personal: "personal", debts: "bank", unexpected: "shield" };
const toNum = v => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : 0 };

export function MoneyInput({ value, onChange, placeholder, label, autoFocus }) {
  const [text, setText] = useState(value === "" || value == null ? "" : String(value).replace(".", ","));
  useEffect(() => { const cur = toNum(text); if (toNum(value) !== cur) setText(value === "" || value == null || !toNum(value) ? "" : String(value).replace(".", ",")) }, [value]);
  return (
    <span className="money-in">
      <input inputMode="decimal" autoComplete="off" aria-label={label} placeholder={placeholder} value={text} autoFocus={autoFocus}
        onChange={e => { const v = e.target.value.replace(/[^\d.,]/g, ""); setText(v); onChange(v === "" ? "" : toNum(v)) }} />
      <span className="eur">€</span>
    </span>
  );
}

/** What one area costs the person per month (their share). */
export function areaTotal(area, ans = {}) {
  const split = area.shareable ? Math.max(1, Number(ans.splitBy) || 1) : 1;
  const items = Object.values(ans.items || {}).reduce((s, v) => s + toNum(v), 0);
  const custom = (ans.custom || []).reduce((s, c) => s + toNum(c.amount), 0);
  return (items + custom) / split;
}
const debtsTotal = debts => (debts || []).reduce((s, d) => s + (d.currency === "BRL" ? toNum(d.amountEur) : toNum(d.amount)), 0);

function IncomeBody({ a, set }) {
  const m = a.money;
  return (
    <>
      <Stepper label="Salário líquido" unit="€" value={m.income} onChange={v => set("money.income", v)} min={0} max={50000} step={10} decimals={0} />
      <p className="field-lbl">Em que dia cai o salário?</p>
      <ChipSelect label="Dia do salário" small value={Number(m.salaryDay) || ""} onChange={v => set("money.salaryDay", v)} options={[[1, "dia 1"], [5, "dia 5"], [8, "dia 8"], [15, "dia 15"], [20, "dia 20"], [22, "dia 22"], [25, "dia 25"], [28, "dia 28"]]} />
      <p className="field-lbl">Em que meses recebes a dobrar?</p>
      <ChipSelect label="Meses com subsídio" multi small value={m.extraMonths || []} onChange={v => set("money.extraMonths", v.slice().sort((x, y) => x - y))} options={MONTHS_SHORT.map((l, k) => [k + 1, l])} />
      <p className="callout money">Os subsídios de férias e de Natal entram na previsão desses meses. Se os recebes repartidos pelo ano (duodécimos), não marques nenhum mês e põe acima o valor que recebes.</p>
    </>
  );
}

function DebtEditor({ debts, onChange }) {
  const setD = (k, patch) => onChange(debts.map((d, i) => (i === k ? { ...d, ...patch } : d)));
  return (
    <div className="items" style={{ gap: 10 }}>
      {debts.map((d, k) => (
        <div className="debt-ed" key={k}>
          <label>Nome<input type="text" maxLength={50} value={d.name || ""} onChange={e => setD(k, { name: e.target.value })} placeholder="ex.: Crédito do carro" /></label>
          <div className="row2">
            <label>Prestação<input inputMode="decimal" value={d.amount ?? ""} onChange={e => setD(k, { amount: e.target.value.replace(",", ".") })} /></label>
            <label>Moeda<select value={d.currency || "EUR"} onChange={e => setD(k, { currency: e.target.value })}><option value="EUR">Euro</option><option value="BRL">Real</option></select></label>
          </div>
          {d.currency === "BRL" && <label>Quanto dá em euros, por mês<input inputMode="decimal" value={d.amountEur ?? ""} onChange={e => setD(k, { amountEur: e.target.value.replace(",", ".") })} /></label>}
          <div className="row2">
            <label>Prestações em falta<input inputMode="numeric" value={d.left ?? ""} onChange={e => setD(k, { left: e.target.value.replace(/\D/g, "") })} /></label>
            <label>Já pagas<input inputMode="numeric" value={d.paid ?? ""} onChange={e => setD(k, { paid: e.target.value.replace(/\D/g, "") })} /></label>
          </div>
          <div className="row2">
            <label>Dia de pagamento<input inputMode="numeric" value={d.payDay ?? ""} onChange={e => setD(k, { payDay: e.target.value.replace(/\D/g, "").slice(0, 2) })} placeholder="ex.: 10" /></label>
            <span style={{ alignSelf: "end", justifySelf: "end" }}><button type="button" className="btn ghost small" onClick={() => onChange(debts.filter((_, i) => i !== k))}><Ico name="trash" size={18} />Remover</button></span>
          </div>
        </div>
      ))}
      <button type="button" className="btn soft" onClick={() => onChange([...debts, { name: "", amount: "", currency: "EUR", left: "", paid: "0", payDay: "" }])}><Ico name="plus" size={18} />Adicionar prestação</button>
    </div>
  );
}

function AreaCard({ area, ans, setAns, income, debts, setDebts }) {
  const names = ans.names || {};
  const setItem = (id, v) => setAns({ ...ans, items: { ...(ans.items || {}), [id]: v } });
  if (area.debts) return <DebtEditor debts={debts} onChange={setDebts} />;
  if (area.id === "subscriptions") {
    const on = id => toNum((ans.items || {})[id]) > 0;
    return (
      <>
        <div className="sub-toggle">
          {area.items.filter(i => i.typical).map(i => (
            <button key={i.id} type="button" aria-pressed={on(i.id)} onClick={() => setItem(i.id, on(i.id) ? "" : i.typical)}>
              <b>{names[i.id] || i.label}</b><span className="num">{money(i.typical)}</span>
            </button>
          ))}
        </div>
        <div className="items">
          {area.items.filter(i => on(i.id) || !i.typical).map(i => (
            <div className="item" key={i.id}>
              <span className="il"><span>{names[i.id] || i.label}</span>{!i.typical && <em>Outra que pagues</em>}</span>
              <MoneyInput label={i.label} value={(ans.items || {})[i.id] ?? ""} onChange={v => setItem(i.id, v)} placeholder="0" />
            </div>
          ))}
        </div>
      </>
    );
  }
  if (area.single) {
    const it = area.items[0];
    const pct = p => Math.round((toNum(income) * p) / 5) * 5;
    return (
      <>
        <div className="item"><span className="il"><span>{names[it.id] || it.label}</span></span><MoneyInput label={it.label} value={(ans.items || {})[it.id] ?? ""} onChange={v => setItem(it.id, v)} placeholder="0" /></div>
        {toNum(income) > 0 && <ChipSelect label="Sugestões" small value={toNum((ans.items || {})[it.id])} onChange={v => setItem(it.id, v)} options={[[pct(0.03), "3% (" + pct(0.03) + " €)"], [pct(0.05), "5% (" + pct(0.05) + " €)"]]} />}
      </>
    );
  }
  return (
    <>
      {area.shareable && (
        <div className="split-line">
          <span>{Number(ans.splitBy) > 1 ? "Dividido por " + ans.splitBy + " pessoas" : "Pago sozinho"}</span>
          <Stepper size="small" label="Pessoas a dividir" value={Number(ans.splitBy) || 1} onChange={v => setAns({ ...ans, splitBy: v })} min={1} max={8} step={1} />
        </div>
      )}
      <div className="items">
        {area.items.map(i => (
          <div className="item" key={i.id}>
            <span className="il"><span>{names[i.id] || i.label}</span>{i.annual ? <em>média por mês</em> : i.fixed ? <em>valor fixo</em> : null}</span>
            <MoneyInput label={names[i.id] || i.label} value={(ans.items || {})[i.id] ?? ""} onChange={v => setItem(i.id, v)} placeholder={i.typical ? "≈ " + num0(i.typical) : "0"} />
          </div>
        ))}
        {(ans.custom || []).map((c, k) => (
          <div className="item" key={"c" + k}>
            <span className="il"><input className="input" style={{ minHeight: 36, padding: "6px 10px" }} value={c.label} maxLength={40} aria-label="Nome da despesa" onChange={e => setAns({ ...ans, custom: ans.custom.map((x, j) => (j === k ? { ...x, label: e.target.value } : x)) })} /></span>
            <MoneyInput label={c.label} value={c.amount ?? ""} onChange={v => setAns({ ...ans, custom: ans.custom.map((x, j) => (j === k ? { ...x, amount: v } : x)) })} placeholder="0" />
          </div>
        ))}
      </div>
      <button type="button" className="btn ghost small" style={{ justifySelf: "start" }} onClick={() => setAns({ ...ans, custom: [...(ans.custom || []), { label: "Outra despesa", amount: "", fixed: false, own: true }] })}><Ico name="plus" size={18} />Outra despesa</button>
      {area.shareable && Number(ans.splitBy) > 1 && <p className="muted small">Escreve o total da casa. Contam {money(areaTotal(area, ans))} para ti.</p>}
    </>
  );
}

function DeckBody({ a, set, next }) {
  const m = a.money;
  const k = Math.min(a.meta.deck || 0, FINANCE_AREAS.length - 1);
  const [dir, setDir] = useState("in");
  const area = FINANCE_AREAS[k];
  const ans = (m.areas || {})[area.id] || {};
  const setAns = v => set("money.areas." + area.id, v);
  const segments = FINANCE_AREAS.map(ar => ({ id: ar.id, label: ar.label, color: ar.color, value: ar.debts ? debtsTotal(m.debts) : areaTotal(ar, (m.areas || {})[ar.id]), active: ar.id === area.id }));
  const go = d => { setDir(d > 0 ? "in" : "in-back"); if (k + d >= FINANCE_AREAS.length) return next(); if (k + d >= 0) set("meta.deck", k + d) };
  const none = () => { if (area.debts) set("money.debts", []); else setAns({ ...ans, items: {}, custom: [] }); go(1) };
  const filled = area.debts ? (m.debts || []).length > 0 : areaTotal(area, ans) > 0;
  return (
    <>
      <div className="deck-top">
        <div className="income-line"><span>Salário <b className="num">{money(toNum(m.income))}</b></span><span>{k + 1} de {FINANCE_AREAS.length}</span></div>
        <AllocationBar total={toNum(m.income)} segments={segments} />
      </div>
      <div className="deck">
        <div className={"deck-card deck-" + dir} key={area.id}>
          <div className="deck-card-head">
            <span className={"deck-ico c-" + area.color}><Ico name={AREA_ICON[area.id]} size={24} /></span>
            <h2>{area.label}</h2>
            <span className="count num">{filled ? money(area.debts ? debtsTotal(m.debts) : areaTotal(area, ans)) : ""}</span>
          </div>
          <p className="deck-q">{area.question}</p>
          {area.hint && <p className="deck-hint">{area.hint}</p>}
          <AreaCard area={area} ans={ans} setAns={setAns} income={m.income} debts={m.debts || []} setDebts={v => set("money.debts", v)} />
          <div className="deck-actions">
            <button type="button" className="btn soft" onClick={none}>Não tenho</button>
            <button type="button" className="btn primary" onClick={() => go(1)}>{k === FINANCE_AREAS.length - 1 ? "Ver o resumo" : "Seguinte"}</button>
          </div>
        </div>
        <span className="deck-shadow" /><span className="deck-shadow two" />
      </div>
    </>
  );
}

function PayDaysBody({ a, set }) {
  const b = useMemo(() => buildBudget(a.money), [a.money]);
  const fixed = b.lines.filter(l => l.fixed);
  if (!fixed.length) return <p className="callout">Não tens gastos fixos. Podes continuar.</p>;
  return (
    <div className="items">
      {fixed.map(l => (
        <div className="item" key={l.cat}>
          <span className="il"><span>{l.cat}</span><em className="num">{money(l.amount)}</em></span>
          <span className="money-in"><input inputMode="numeric" aria-label={"Dia de pagamento de " + l.cat} placeholder="dia" value={(a.money.payDays || {})[l.cat] ?? l.payDay ?? ""}
            onChange={e => set("money.payDays", { ...(a.money.payDays || {}), [l.cat]: e.target.value.replace(/\D/g, "").slice(0, 2) })} style={{ width: 54 }} /></span>
        </div>
      ))}
    </div>
  );
}

function MoneySummaryBody({ a, set }) {
  const b = useMemo(() => buildBudget(a.money), [a.money]);
  const target = a.money.savingsTarget === "" || a.money.savingsTarget == null ? b.suggestedSavings : Number(a.money.savingsTarget);
  const daily = Math.max(0, b.free - target);
  return (
    <>
      <div className="facts">
        <div className="fact"><span>Entra por mês</span><b className="num">{money(b.income)}</b></div>
        <div className="fact"><span>Gastos previstos</span><b className="num">{money(b.spend)}</b></div>
        <div className="fact"><span>Fica livre</span><b className={"num " + (b.free < 0 ? "bad-text" : "good-text")}>{money(b.free)}</b></div>
      </div>
      {b.free < 0 ? <p className="callout" style={{ background: "var(--alert-soft)" }}>Os gastos passam o salário em <b>{money(-b.free)}</b>. Volta atrás e revê as áreas maiores.</p> : (
        <>
          <p className="field-lbl">Quanto queres pôr de lado por mês?</p>
          <Stepper label="Poupança por mês" unit="€" value={target} onChange={v => set("money.savingsTarget", v)} min={0} max={Math.max(0, Math.floor(b.free))} step={10} />
          <p className="callout money">
            Sugiro <b>{money(b.suggestedSavings)}</b>, 80% do que sobra. O primeiro destino é um fundo de emergência de <b>{money(b.emergencyTarget)}</b>, três meses dos teus gastos essenciais. Depois disso ficam <b>{money(daily)}</b> por mês de margem.
          </p>
        </>
      )}
    </>
  );
}

export const moneySteps = [
  { id: "income", title: "Quanto recebes por mês?", hint: "O valor líquido, o que cai na conta.", Body: IncomeBody, valid: a => toNum(a.money.income) > 0 || "Indica o salário." },
  { id: "areas", title: "Para onde vai o teu dinheiro?", hint: "Uma área de cada vez. Escreve o que gastas num mês normal, mesmo que seja aproximado.", Body: DeckBody, noFoot: true, back: (a, set) => { if ((a.meta.deck || 0) > 0) { set("meta.deck", a.meta.deck - 1); return true } return false } },
  { id: "paydays", title: "Em que dia pagas cada um?", hint: "Com o dia, a app lembra-te e regista o pagamento com um toque. Podes deixar em branco.", Body: PayDaysBody },
  { id: "money-sum", title: "O teu mês", Body: MoneySummaryBody, cta: "Fica assim" }
];
