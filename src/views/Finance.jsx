import { EditSheet } from "../ui/RecordEditor.jsx";
import { AiPhotoButton } from "./ai.jsx";
import { CutCard, FundsCard, WorthCard } from "./moneyPlan.jsx";
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useMonthTx } from "../data/hooks.js";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, DeleteButton, Empty, Field, MonthNav, NumInput, PageHead, Pill, Sheet, Tile } from "../ui/kit.jsx";
import { TxForm } from "./forms.jsx";
import { TYPE_LABEL, budgetAmount, budgetClass, debtStatus, missingFixed, sums, wishSaved, wishPlan } from "../lib/finance.js";
import { currentMonthKey, daysIn, fmtDate, fmtShort, monthLabel, monthName, shiftDay, shiftMonth, todayKey, pad } from "../lib/dates.js";
import { money, round2, toNum, pct } from "../lib/format.js";
import { monthForecast, duePayments, paymentTx } from "../lib/forecast.js";
import { billsOf, billTx } from "../lib/bills.js";
import { ImportStatement } from "./importStatement.jsx";
import { accountsOf, balances, carriedInto, monthlyCost } from "../lib/accounts.js";
import { cycleBack } from "../lib/report.js";
import { detectSubscriptions } from "../lib/subscriptions.js";
import { foreignOf, billAtRate, cachedRate, toEuros } from "../lib/fx.js";
import { Ico } from "../ui/icons.jsx";
import { saveTextFile } from "../native/files.js";

const downloadText = (name, text, mime) => saveTextFile(name, text, mime);

/** Correcting a movement: amount, category, date and note. A shared cost keeps its split. */
function TxEdit({ tx, onClose }) {
  const d = useData();
  const toast = useToast();
  const cats = useMemo(() => [...new Set([tx.category, ...((d.config && d.config.budget) || []).map(b => b.cat), ...d.tx.filter(t => t.type === tx.type).map(t => t.category)])].filter(Boolean), [d.config, d.tx, tx]);
  const [f, setF] = useState({ amount: String(tx.splitBy ? tx.totalAmount : tx.amount).replace(".", ","), category: tx.category, date: tx.date, note: tx.note || "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  async function save(e) {
    e.preventDefault();
    const v = toNum(f.amount);
    if (!(v > 0)) return toast("Escreve o valor.");
    const upd = { category: f.category, date: f.date, month: f.date.slice(0, 7), note: f.note.trim() };
    if (tx.splitBy > 1) { upd.totalAmount = round2(v); upd.amount = round2(v / tx.splitBy) } else upd.amount = round2(v);
    const debt = tx.type === "out" ? (d.debts || []).find(x => !x.closed && x.category === f.category) : null;
    upd.debtId = debt ? debt.id : null;
    if (await d.patch("transactions/" + tx.id, upd)) { toast("Movimento corrigido."); onClose() }
  }
  return (
    <Sheet open onClose={onClose} title="Corrigir movimento">
      <form className="f" onSubmit={save}>
        <div className="row">
          <Field label={tx.splitBy > 1 ? "Valor total (a tua parte é ÷ " + tx.splitBy + ")" : "Valor (€)"}><input inputMode="decimal" value={f.amount} onChange={e => set("amount", e.target.value)} required /></Field>
          <Field label="Data"><input type="date" value={f.date} onChange={e => set("date", e.target.value)} required /></Field>
        </div>
        <Field label="Categoria" wide><select value={f.category} onChange={e => set("category", e.target.value)}>{cats.map(c => <option key={c} value={c}>{c}</option>)}</select></Field>
        <Field label="Nota" wide><input type="text" maxLength={60} value={f.note} onChange={e => set("note", e.target.value)} /></Field>
        <div><button className="btn primary" type="submit">Guardar</button></div>
      </form>
    </Sheet>
  );
}

const BILL_STATE = {
  paid: ["Paga", "good"], auto: ["Débito direto", "calm"], late: ["Em atraso", "bad"], today: ["Hoje", "warn"],
  soon: ["Esta semana", "warn"], later: ["Mais tarde", ""], open: ["Por pagar", ""], month: ["Este mês", "warn"]
};

/** Contas do mês: every fixed cost of the cycle with its state, Paguei and direct debit. */
function BillsCard() {
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const [busy, setBusy] = useState("");
  const bills = billsOf(d.config, d.tx, d.debts, tk);
  if (!bills.length) return null;
  const paid = bills.filter(b => b.state === "paid").length;
  const left = bills.filter(b => b.state !== "paid").reduce((a, b) => a + b.amount, 0);
  async function pay(b) {
    setBusy(b.cat);
    // bills in another currency are recorded at today's exchange rate
    const { bill, note } = await billAtRate(b, tk);
    if (await d.add("transactions", billTx(bill, tk, note))) toast(b.cat + ": " + money(bill.amount) + " pago" + (note ? " (" + note + ")" : "") + ".");
    setBusy("");
  }
  async function setAuto(b, on) {
    const budget = (d.config.budget || []).map(x => (x.cat === b.cat ? { ...x, auto: on } : x));
    if (await d.patch("config/main", { budget })) toast(on ? b.cat + " passa a ser dada como paga no dia " + b.payDay + "." : b.cat + " volta a pedir confirmação.");
  }
  return (
    <section className="card bills">
      <div className="card-head"><h2>Contas do mês</h2><span className="muted small">{paid} de {bills.length} pagas{left > 0 ? ", faltam " + money(left) : ""}</span></div>
      <ul className="bill-list">
        {bills.map(b => {
          const [label, tone] = BILL_STATE[b.state];
          return (
            <li key={b.cat} className={"bill " + b.state}>
              <div className="bill-main">
                <b>{b.cat}</b>
                {(() => {
                  const f = foreignOf(b.line);
                  const r = f && cachedRate(f.currency);
                  if (!f || !r) return null;
                  const now = toEuros(f.amount, r.rate);
                  const prev = d.tx.filter(t => t.type === "out" && t.category === b.cat).sort((x, y) => y.date.localeCompare(x.date))[0];
                  const diff = prev ? now - Number(prev.amount) : 0;
                  return <span className="small fx-line">{f.currency} {f.amount.toFixed(2).replace(".", ",")} ≈ {money(now)} ao câmbio de {fmtShort(r.date)}{Math.abs(diff) >= 1 ? ", " + money(Math.abs(diff)) + (diff > 0 ? " mais" : " menos") + " que da última vez" : ""}</span>;
                })()}
                <span className="muted small">{money(b.amount)}{b.due ? (b.iuc ? ", até dia " : ", dia ") + Number(b.due.slice(8)) : ""}{b.iuc ? ", estimativa" : ""}{b.state === "paid" ? ", paga a " + fmtShort(b.paid[0].date) + (b.paid[0].source === "assumido" ? " (débito direto)" : "") : ""}</span>
              </div>
              <span className={"pill " + tone}>{label}</span>
              <div className="bill-actions">
                {b.state !== "paid" && b.state !== "auto" && <button type="button" className={"btn small " + (["late", "today", "soon"].includes(b.state) ? "money" : "soft")} disabled={busy === b.cat} onClick={() => pay(b)}>Paguei</button>}
                {b.payDay && <label className="bill-auto"><input type="checkbox" checked={b.auto} onChange={e => setAuto(b, e.target.checked)} /> Débito direto</label>}
              </div>
            </li>
          );
        })}
      </ul>
      <p className="muted small" style={{ margin: 0 }}>Com débito direto, a conta fica paga sozinha no dia dela. Os lembretes e o Hoje deixam de a pedir.</p>
    </section>
  );
}

const PERIOD = { semanal: "por semana", mensal: "por mês", anual: "por ano" };
/** Subscriptions found in the spending, with the cost per year and the next renewal. */
function SubsCard() {
  const d = useData();
  const toast = useToast();
  const tk = todayKey();
  const subs = useMemo(() => detectSubscriptions(d.tx, d.config, tk), [d.tx, d.config, tk]);
  if (!subs.length) return null;
  const total = subs.reduce((a, s) => a + s.perYear, 0);
  async function notSub(s) {
    if (await d.patch("config/main", { subsIgnored: [...((d.config && d.config.subsIgnored) || []), s.key] })) toast(s.name + " deixa de aparecer nas subscrições.");
  }
  async function remindCancel(s) {
    const due = shiftDay(s.next, -2) < tk ? tk : shiftDay(s.next, -2);
    if (await d.add("tasks", { title: "Cancelar " + s.name + " antes de " + fmtShort(s.next), due, repeat: "none", project: "", notes: money(s.amount) + " " + PERIOD[s.period], done: false })) toast("Tarefa criada para " + fmtShort(due) + ".");
  }
  return (
    <section className="card subs">
      <div className="card-head"><h2>Subscrições</h2><span className="muted small">{money(total)} por ano</span></div>
      <ul className="bill-list">
        {subs.map(s => {
          const late = s.next < tk;
          return (
            <li key={s.key} className="bill">
              <div className="bill-main">
                <b>{s.name}</b>
                <span className="muted small">{money(s.amount)} {PERIOD[s.period]}, {money(s.perYear)} por ano. {late ? "Devia ter renovado a " + fmtShort(s.next) + "." : "Renova a " + fmtShort(s.next) + "."}</span>
              </div>
              <span className={"pill " + (s.known ? "calm" : "")}>{s.count} pagamentos</span>
              <div className="bill-actions">
                <button type="button" className="btn small soft" onClick={() => remindCancel(s)}>Lembrar de cancelar</button>
                <button type="button" className="linklike small" onClick={() => notSub(s)}>Não é subscrição</button>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="muted small" style={{ margin: 0 }}>Encontradas nos teus gastos: o mesmo nome e um valor parecido todas as semanas, meses ou anos. As contas fixas estão nas Contas do mês.</p>
    </section>
  );
}

function FixedCard({ month, monthTx }) {
  const d = useData();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const missing = missingFixed(d.config, monthTx, { debts: d.debts, tx: d.tx }).filter(b => !b.payDay || month !== currentMonthKey());
  if (!missing.length) return null;
  const total = missing.reduce((a, b) => a + budgetAmount(b), 0);
  async function post() {
    setBusy(true);
    const tk = todayKey();
    let n = 0;
    for (const b of missing) {
      const day = b.payDay ? pad(Math.min(Number(b.payDay), daysIn(month))) : null;
      const date = day ? month + "-" + day : month === currentMonthKey() ? tk : month + "-01";
      const data = { type: "out", date, month, category: b.cat, amount: budgetAmount(b), note: "gasto fixo", fixedAuto: true };
      if (b.splitBy) { data.splitBy = b.splitBy; data.totalAmount = round2(toNum(b.sharedTotal)) }
      const debt = d.debts.find(x => !x.closed && x.category === b.cat);
      if (debt) data.debtId = debt.id;
      if (await d.add("transactions", data)) n++; else break;
    }
    setBusy(false);
    if (n) toast(n + " gastos fixos lançados em " + monthLabel(month) + ".");
  }
  return (
    <Card title={"Gastos fixos de " + monthName(month)} aside={money(total)} className="accent-border">
      <p className="muted small" style={{ margin: 0 }}>Por lançar: {missing.map(b => b.cat + " (" + money(budgetAmount(b)) + (b.payDay ? ", dia " + b.payDay : "") + ")").join(", ")}. Se algum valor mudou, toca nesse movimento para o corrigir.</p>
      <div><button className="btn primary" disabled={busy} onClick={post}>Lançar {missing.length} gastos fixos</button></div>
    </Card>
  );
}

function ForecastCard({ month, carried }) {
  const d = useData();
  const tk = todayKey();
  if (month !== currentMonthKey() && month !== moneyCycleMonth(d.config, tk)) return null;
  const f = monthForecast(d.config, d.tx, tk, d.debts);
  const rows = [
    ["Entradas previstas", f.income, f.extras.length ? "com " + f.extras.map(e => e.label.toLowerCase()).join(" e ") : f.incomeReceived ? "" : "ainda não registadas"],
    ["Contas fixas", -(f.fixedPaid + f.fixedLeft), f.fixedLeft > 0 ? money(f.fixedLeft) + " por pagar, ver Contas do mês" : "todas pagas"],
    ["Gastos do dia a dia", -f.varProjected, "previsão, já vão " + money(f.varSpent)]
  ];
  const endBalance = carried !== null && carried !== undefined ? round2(carried + f.free - f.invested) : null;
  return (
    <section className="card tone-money">
      <div className="card-head"><h2>{f.cycle && f.cycle.salary ? "Previsão até " + fmtShort(f.cycle.end) : "Previsão para o fim de " + monthName(month)}</h2></div>
      <div className="spend-top">
        <div><div className="lbl muted small">{f.free >= 0 ? "Devem sobrar este mês" : "Vão faltar este mês"}</div><div className={"big num" + (f.free < 0 ? " bad-text" : "")} style={{ fontSize: 34 }}>{money(Math.abs(f.free))}</div></div>
        {f.savingsTarget > 0 && <div style={{ textAlign: "right" }}><div className="muted small">Posto de parte</div><b className="num">{money(f.invested)} / {money(f.savingsTarget)}</b></div>}
      </div>
      <div className="list">
        {rows.map(([l, v, sub]) => <div className="li" key={l}><div className="main">{l}{sub && <div className="muted small">{sub}</div>}</div><span className="num">{v < 0 ? "−" : ""}{money(Math.abs(v))}</span></div>)}
        {endBalance !== null && <div className="li"><div className="main"><strong>Na conta no fim</strong><div className="muted small">vinha {money(carried)} de antes, menos o que puseres de parte</div></div><strong className={"num" + (endBalance < 0 ? " bad-text" : "")}>{money(endBalance)}</strong></div>}
      </div>
    </section>
  );
}

const moneyCycleMonth = (config, tk) => cycleBack(config, tk, 0).startMonth;

function Wishlist() {
  const d = useData();
  const toast = useToast();
  const cur = currentMonthKey();
  const [f, setF] = useState({ name: "", price: "", monthly: "", by: "" });
  const [custom, setCustom] = useState({});
  const [editW, setEditW] = useState(null);
  const open = d.wishlist.filter(w => !w.bought).sort((a, b) => (a.order || 0) - (b.order || 0));
  const bought = d.wishlist.filter(w => w.bought);
  const totalSaved = open.reduce((a, w) => a + wishSaved(w), 0);
  const monthly = open.reduce((a, w) => a + (Number(w.monthly) || 0), 0);
  async function deposit(w, amount) {
    amount = round2(amount);
    if (!(amount > 0)) return toast("Indica um valor maior que zero.");
    const tk = todayKey();
    if (await d.patch("wishlist/" + w.id, { deposits: [...(w.deposits || []), { date: tk, month: tk.slice(0, 7), amount }] })) toast(money(amount) + " reservados para «" + w.name + "».");
  }
  return (
    <Card title="Desejos" aside={open.length ? money(totalSaved) + " reservados" + (monthly ? ", " + money(monthly) + " por mês" : "") : null}>
      {!open.length && <Empty>O que queres comprar e quanto pões de lado por mês. A app diz quando lá chegas.</Empty>}
      <div className="media">
        {open.map(w => {
          const saved = wishSaved(w), price = Number(w.price) || 0, remain = Math.max(0, price - saved), m = Number(w.monthly) || 0;
          const months = m > 0 && remain > 0 ? Math.ceil(remain / m) : null;
          const doneThisMonth = (w.deposits || []).some(x => x.month === cur);
          const plan = wishPlan(w, todayKey());
          return (
            <div className="mcard wish" key={w.id}>
              <div className="mrow"><button type="button" className="title linkrow" onClick={() => setEditW(w)}>{w.name} <Ico name="edit" size={15} /></button><DeleteButton label={"Apagar " + w.name} onConfirm={() => d.remove("wishlist/" + w.id)} /></div>
              <Bar label={money(saved) + " / " + money(price)} right={pct(saved, price) + "%"} value={saved} max={price} tone="accent" />
              {plan && remain > 0 && <div className={"small wish-plan" + (plan.onTrack ? "" : " behind")}>Para o teres até {monthLabel(String(w.by).slice(0, 7))}: {money(plan.perWeek)} por semana ({money(plan.perMonth)} por mês).{m > 0 && !plan.onTrack ? " Com " + money(m) + "/mês não chegas a tempo." : ""}</div>}
              <div className="muted small">{remain <= 0 ? <strong className="good-text">Já tens o dinheiro todo.</strong> : months ? <>Faltam {money(remain)}, com {money(m)}/mês chegas lá em <strong>{monthLabel(shiftMonth(cur, months))}</strong></> : <>Faltam {money(remain)}, define quanto reservas por mês</>}</div>
              <div className="mrow">
                {remain > 0 && m > 0 && (doneThisMonth ? <Pill tone="in">Reservado este mês</Pill> : <button className="btn primary" onClick={() => deposit(w, Math.min(m, remain))}>Reservar {money(Math.min(m, remain))}</button>)}
                <button className="btn" onClick={() => d.patch("wishlist/" + w.id, { bought: true, boughtAt: todayKey() }).then(ok => ok && toast("Boa! Marcado como comprado."))}>Comprei</button>
              </div>
              <details className="wish-more">
                <summary>Ajustar</summary>
              <div className="mrow">
                <span className="inline-form">
                  <NumInput step="0.01" min="0" placeholder="Outro valor" value={custom[w.id] || ""} onChange={v => setCustom(s => ({ ...s, [w.id]: v }))} aria-label={"Outro valor para " + w.name} />
                  <button className="btn" onClick={() => { deposit(w, toNum(custom[w.id])); setCustom(s => ({ ...s, [w.id]: "" })) }}>+</button>
                </span>
              </div>
              <div className="mrow">
                <label className="small muted inline-form">Por mês <input type="number" min="0" step="1" defaultValue={m || ""} onBlur={e => { const v = round2(toNum(e.target.value)); if (v !== m) d.patch("wishlist/" + w.id, { monthly: v }) }} aria-label="Valor por mês" /> €</label>
                <label className="small muted inline-form">Até <input type="month" defaultValue={w.by || ""} min={cur} onBlur={e => { if ((e.target.value || "") !== (w.by || "")) d.patch("wishlist/" + w.id, { by: e.target.value || "" }) }} aria-label={"Quero ter " + w.name + " até"} /></label>
                <span className="inline-form">
                  {(w.deposits || []).length > 0 && <button className="btn small" onClick={() => d.patch("wishlist/" + w.id, { deposits: w.deposits.slice(0, -1) })}>Desfazer a última reserva</button>}
                </span>
              </div>
              </details>
            </div>
          );
        })}
      </div>
      <details className="wish-add" open={!open.length}>
      <summary className="btn">Adicionar desejo</summary>
      <form className="f" onSubmit={async e => {
        e.preventDefault();
        const price = round2(toNum(f.price));
        if (!f.name.trim() || !(price > 0)) return toast("Indica o nome e o preço.");
        if (await d.add("wishlist", { name: f.name.trim(), price, monthly: round2(toNum(f.monthly)), by: f.by || "", deposits: [], bought: false, order: Date.now() })) { toast("«" + f.name.trim() + "» adicionado à wishlist."); setF({ name: "", price: "", monthly: "", by: "" }) }
      }}>
        <div className="row">
          <Field label="O que queres comprar" wide><input type="text" maxLength={80} required value={f.name} onChange={e => setF(s => ({ ...s, name: e.target.value }))} /></Field>
          <Field label="Preço (€)"><NumInput step="0.01" min="1" required value={f.price} onChange={v => setF(s => ({ ...s, price: v }))} /></Field>
          <Field label="Reservar por mês (€)"><NumInput step="1" min="0" value={f.monthly} onChange={v => setF(s => ({ ...s, monthly: v }))} /></Field>
          <Field label="Quero até (opcional)"><input type="month" min={cur} value={f.by} onChange={e => setF(s => ({ ...s, by: e.target.value }))} /></Field>
        </div>
        <div><button className="btn primary" type="submit">Adicionar</button></div>
      </form>
      </details>
      {bought.length > 0 && <div className="muted small">Já comprado: {bought.map((w, i) => <span key={w.id}>{i ? ", " : ""}<button type="button" className="linklike small" onClick={() => setEditW(w)}>{w.name} ({money(w.price)})</button></span>)}</div>}
      <EditSheet item={editW} title="Editar desejo" onClose={() => setEditW(null)} path={w => "wishlist/" + w.id} deleteText="Apagar desejo" fields={[
        { k: "name", label: "Nome", required: true },
        { k: "price", label: "Preço", type: "number", step: "0.01" },
        { k: "monthly", label: "Por mês", type: "number", step: "1" },
        { k: "by", label: "Até quando (opcional)", type: "date" },
        { k: "bought", label: "Já comprei", type: "check" }
      ]} />
    </Card>
  );
}

function Debts() {
  const d = useData();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", installments: "", paidBefore: "0", amount: "", currency: "EUR", category: "" });
  const [editD, setEditD] = useState(null);
  const cats = ((d.config && d.config.budget) || []).map(b => b.cat);
  const cur = currentMonthKey();
  const fmtCur = (v, c) => c === "BRL" ? "R$ " + new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) : money(v);
  return (
    <Card title="Dívidas e prestações" aside={<button className="btn small" onClick={() => setAdding(a => !a)}>{adding ? "Fechar" : "Adicionar"}</button>}>
      {!d.debts.length && !adding && <Empty>Sem dívidas registadas.</Empty>}
      {d.debts.map(x => {
        const st = debtStatus(x, d.tx);
        const paidThisMonth = d.tx.some(t => t.debtId === x.id && t.month === cur);
        const end = st.left ? shiftMonth(cur, st.left - (paidThisMonth ? 0 : 1)) : null;
        return (
          <div className="debt" key={x.id}>
            <div className="mrow"><button type="button" className="linkrow" onClick={() => setEditD(x)}><strong>{x.name}</strong> <Ico name="edit" size={15} /></button><span className="inline-form">{st.done ? <Pill tone="in">Paga</Pill> : <span className="muted small">fim previsto: <strong>{end && monthLabel(end)}</strong></span>}<DeleteButton label={"Apagar " + x.name} onConfirm={() => d.remove("debts/" + x.id)} /></span></div>
            <Bar label={st.paidCount + " de " + st.total + " prestações"} right={"faltam " + st.left + ", " + fmtCur(st.left * (Number(x.amount) || 0), x.currency)} value={st.paidCount} max={st.total} tone="accent" />
            <div className="muted small">{fmtCur(Number(x.amount) || 0, x.currency)} por mês{x.category ? ", categoria «" + x.category + "»" : ""}</div>
            <details className="wish-more">
              <summary>Ajustar</summary>
              <label className="inline-form small muted">Prestações pagas antes da app <input type="number" min="0" defaultValue={x.paidBefore || 0} onBlur={e => { const v = Math.max(0, Math.round(toNum(e.target.value))); if (v !== (x.paidBefore || 0)) d.patch("debts/" + x.id, { paidBefore: v }) }} aria-label="Prestações pagas antes da app" /></label>
            </details>
          </div>
        );
      })}
      {adding && (
        <form className="f" onSubmit={async e => {
          e.preventDefault();
          const installments = Math.round(toNum(f.installments));
          if (!f.name.trim() || !(installments > 0)) return toast("Indica o nome e o número de prestações.");
          const ok = await d.add("debts", { name: f.name.trim(), installments, paidBefore: Math.round(toNum(f.paidBefore)), amount: round2(toNum(f.amount)), currency: f.currency, category: f.category, closed: false });
          if (ok) { toast("Dívida adicionada."); setAdding(false); setF({ name: "", installments: "", paidBefore: "0", amount: "", currency: "EUR", category: "" }) }
        }}>
          <div className="row">
            <Field label="Nome" wide><input type="text" required maxLength={60} value={f.name} onChange={e => setF(s => ({ ...s, name: e.target.value }))} /></Field>
            <Field label="Total de prestações"><NumInput step="1" min="1" required value={f.installments} onChange={v => setF(s => ({ ...s, installments: v }))} /></Field>
            <Field label="Já pagas"><NumInput step="1" min="0" value={f.paidBefore} onChange={v => setF(s => ({ ...s, paidBefore: v }))} /></Field>
          </div>
          <div className="row">
            <Field label="Valor da prestação"><NumInput step="0.01" min="0" value={f.amount} onChange={v => setF(s => ({ ...s, amount: v }))} /></Field>
            <Field label="Moeda"><select value={f.currency} onChange={e => setF(s => ({ ...s, currency: e.target.value }))}><option value="EUR">Euro</option><option value="BRL">Real</option></select></Field>
            <Field label="Categoria do orçamento"><select value={f.category} onChange={e => setF(s => ({ ...s, category: e.target.value }))}><option value="">—</option>{cats.map(c => <option key={c}>{c}</option>)}</select></Field>
          </div>
          <p className="muted small" style={{ margin: 0 }}>Cada pagamento registado nessa categoria conta como uma prestação.</p>
          <div><button className="btn primary" type="submit">Adicionar dívida</button></div>
        </form>
      )}
      <EditSheet item={editD} title="Editar dívida" onClose={() => setEditD(null)} path={x => "debts/" + x.id} deleteText="Apagar dívida" fields={[
        { k: "name", label: "Nome", required: true },
        { k: "amount", label: "Prestação", type: "number", step: "0.01" },
        { k: "installments", label: "Número de prestações", type: "number", step: "1" },
        { k: "paidBefore", label: "Pagas antes da app", type: "number", step: "1" },
        { k: "currency", label: "Moeda", type: "select", options: [["EUR", "Euro"], ["BRL", "Real"]] },
        { k: "category", label: "Categoria", type: "select", options: [["", "Sem categoria"], ...cats.map(c => [c, c])] },
        { k: "closed", label: "Já está fechada", type: "check" }
      ]} />
    </Card>
  );
}

/** Asks once for what the accounts hold today; then they follow every record. */
function AccountsSetup({ onDone }) {
  const d = useData();
  const toast = useToast();
  const acc = accountsOf(d.config);
  const assets = (d.config && d.config.investAssets) || ["Fundo de emergência"];
  const now = acc.configured ? balances(d.config, d.tx) : null;
  const [f, setF] = useState({ checking: now ? String(now.checking) : "", reserve: now ? String(now.reserve) : "", asset: acc.reserve.asset, goalMonths: String(acc.reserve.goalMonths), autoSalary: !!(d.config && d.config.autoSalary) });
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  async function save(e) {
    e.preventDefault();
    // what the accounts hold right now, with everything already recorded
    const tk = todayKey(), at = new Date().toISOString();
    const accounts = {
      checking: { start: round2(toNum(f.checking)), startDate: tk, startAt: at },
      reserve: { start: round2(toNum(f.reserve)), startDate: tk, startAt: at, asset: f.asset, goalMonths: Math.max(0, Math.round(toNum(f.goalMonths))) }
    };
    if (await d.patch("config/main", { accounts, autoSalary: f.autoSalary })) { toast("Saldos guardados. A partir de hoje, cada registo mexe neles."); onDone && onDone() }
  }
  return (
    <form className="f" onSubmit={save}>
      <p className="muted small" style={{ margin: 0 }}>Diz quanto tens hoje. Daqui em diante a app soma as entradas e tira as saídas, e o que sobra num mês passa para o seguinte.</p>
      <div className="row">
        <Field label="Na conta à ordem (€)"><NumInput step="0.01" value={f.checking} onChange={v => set("checking", v)} placeholder="ex.: 850" required /></Field>
        <Field label="Na reserva (€)"><NumInput step="0.01" min="0" value={f.reserve} onChange={v => set("reserve", v)} placeholder="ex.: 1200" /></Field>
      </div>
      <div className="row">
        <Field label="A reserva é"><select value={f.asset} onChange={e => set("asset", e.target.value)}>{[...new Set([f.asset, ...assets])].map(a => <option key={a}>{a}</option>)}</select></Field>
        <Field label="Meta da reserva" hint={"Meses de despesas, " + money(monthlyCost(d.config)) + " cada"}><select value={f.goalMonths} onChange={e => set("goalMonths", e.target.value)}>{[0, 1, 2, 3, 4, 6, 9, 12].map(m => <option key={m} value={m}>{m ? m + (m === 1 ? " mês" : " meses") : "Sem meta"}</option>)}</select></Field>
      </div>
      {d.config && d.config.salaryDay ? <label className="check-line"><input type="checkbox" checked={f.autoSalary} onChange={e => set("autoSalary", e.target.checked)} /> Registar o salário sozinho no dia {d.config.salaryDay}, com o valor previsto</label> : null}
      <div><button className="btn primary" type="submit">Guardar saldos</button></div>
    </form>
  );
}

/** Money moved between the current account and the reserve. */
function ReserveMove({ withdraw, onDone }) {
  const d = useData();
  const toast = useToast();
  const b = balances(d.config, d.tx);
  const [f, setF] = useState({ amount: "", date: todayKey(), note: "" });
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      const amount = round2(toNum(f.amount));
      if (!(amount > 0)) return toast("Indica o valor.");
      if (withdraw && amount > b.reserve + 0.001) return toast("A reserva só tem " + money(b.reserve) + ".");
      const ok = await d.add("transactions", { type: "invest", date: f.date, month: f.date.slice(0, 7), category: b.asset, amount, note: f.note.trim(), ...(withdraw ? { withdraw: true } : {}), createdAt: new Date().toISOString() });
      if (ok) { toast(withdraw ? money(amount) + " tirados da reserva." : money(amount) + " postos na reserva."); onDone() }
    }}>
      <p className="muted small" style={{ margin: 0 }}>{withdraw ? "O dinheiro sai da reserva (" + money(b.reserve) + ") e entra na conta." : "O dinheiro sai da conta e entra na reserva (" + money(b.reserve) + ")."}</p>
      <div className="row">
        <Field label="Valor (€)"><NumInput step="0.01" min="0.01" required value={f.amount} onChange={v => setF(x => ({ ...x, amount: v }))} /></Field>
        <Field label="Data"><input type="date" value={f.date} max={todayKey()} onChange={e => setF(x => ({ ...x, date: e.target.value }))} /></Field>
      </div>
      <Field label="Nota" hint="Opcional"><input type="text" maxLength={60} value={f.note} onChange={e => setF(x => ({ ...x, note: e.target.value }))} placeholder={withdraw ? "ex.: tapar o mês de dezembro" : "ex.: sobra de novembro"} /></Field>
      <div><button className="btn primary" type="submit">{withdraw ? "Tirar da reserva" : "Pôr na reserva"}</button></div>
    </form>
  );
}

/** What there is today: the current account and the reserve, with its goal. */
function AccountsCard() {
  const d = useData();
  const [sheet, setSheet] = useState(null);
  const b = balances(d.config, d.tx);
  const close = () => setSheet(null);
  return (
    <section className="card accounts">
      <div className="card-head"><h2>O que tens hoje</h2>{b.configured && <button className="linklike small" onClick={() => setSheet("setup")}>Corrigir saldos</button>}</div>
      {!b.configured ? (
        <>
          <p className="muted small" style={{ margin: 0 }}>A app ainda não sabe quanto tens. Sem isso, cada mês começa do zero e a reserva não é acompanhada.</p>
          <div><button className="btn primary" onClick={() => setSheet("setup")}>Indicar saldos</button></div>
        </>
      ) : (
        <>
          <div className="acc-row">
            <div><span className="muted small">Na conta</span><b className={"num acc-big" + (b.checking < 0 ? " bad-text" : "")}>{money(b.checking)}</b></div>
            <div><span className="muted small">Reserva ({b.asset})</span><b className="num acc-big">{money(b.reserve)}</b></div>
          </div>
          {b.goal > 0 && <Bar label={"Meta: " + b.goalMonths + (b.goalMonths === 1 ? " mês" : " meses") + " de despesas"} right={money(b.reserve) + " de " + money(b.goal)} value={b.reserve} max={b.goal} tone={b.reserve >= b.goal ? "good" : "accent"} />}
          <div className="btn-row" style={{ marginTop: 4 }}>
            <button className="btn small" onClick={() => setSheet("in")}>Pôr na reserva</button>
            <button className="btn small" onClick={() => setSheet("out")} disabled={b.reserve <= 0}>Tirar da reserva</button>
          </div>
        </>
      )}
      <Sheet open={!!sheet} onClose={close} title={sheet === "setup" ? "Saldos de hoje" : sheet === "out" ? "Tirar da reserva" : "Pôr na reserva"}>
        {sheet === "setup" && <AccountsSetup onDone={close} />}
        {(sheet === "in" || sheet === "out") && <ReserveMove withdraw={sheet === "out"} onDone={close} />}
      </Sheet>
    </section>
  );
}

const TABS = [["resumo", "Resumo"], ["movimentos", "Movimentos"], ["orcamento", "Orçamento"], ["dividas", "Dívidas e desejos"]];
const cycleLabel = c => (c.salary ? fmtShort(c.start) + " a " + fmtShort(c.end) : monthLabel(c.start.slice(0, 7)));

export function Finance() {
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);
  const d = useData();
  const tk = todayKey();
  const [tab, setTabState] = useState(() => { try { return localStorage.getItem("goodlife-fin-tab") || "resumo" } catch { return "resumo" } });
  const setTab = t => { setTabState(t); try { localStorage.setItem("goodlife-fin-tab", t) } catch {} };
  const [back, setBack] = useState(0);
  // One period everywhere on this screen: salary to salary when there is a pay day, else the month.
  const cycle = useMemo(() => cycleBack(d.config, tk, back), [d.config, tk, back]);
  const current = back === 0;
  const month = cycle.startMonth || cycle.start.slice(0, 7);
  const tx = useMemo(() => d.tx.filter(t => t.date >= cycle.start && t.date <= cycle.end)
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || String(b.createdAt || "").localeCompare(String(a.createdAt || ""))), [d.tx, cycle]);
  const s = sums(tx);
  const result = round2(s.in - s.out - s.invest);
  const carried = carriedInto(d.config, d.tx, cycle);
  const target = (d.config && d.config.savingsTarget) || 0;
  const budget = (d.config && d.config.budget) || [];
  const all = sums(d.tx.filter(t => t.type === "invest"));
  const reserveAsset = accountsOf(d.config).reserve.asset;
  const assets = Object.keys(all.byAsset).filter(a => a !== reserveAsset && all.byAsset[a] > 0).sort((a, b) => all.byAsset[b] - all.byAsset[a]);
  const defDate = current ? tk : cycle.start;

  function exportCsv() {
    const rows = [["data", "tipo", "categoria", "valor", "nota"]].concat(tx.map(t => [t.date, t.withdraw ? "Levantamento" : TYPE_LABEL[t.type], t.category, String(t.amount).replace(".", ","), t.note || ""]));
    downloadText("goodlife-" + cycle.start + ".csv", rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(";")).join("\n"), "text/csv");
  }

  return (
    <>
      <PageHead title="Dinheiro">
        <div className="monthnav">
          <button className="btn icon" onClick={() => setBack(back + 1)} aria-label="Período anterior">‹</button>
          <strong style={{ textTransform: "none" }}>{cycleLabel(cycle)}</strong>
          <button className="btn icon" onClick={() => setBack(Math.max(0, back - 1))} disabled={current} aria-label="Período seguinte">›</button>
        </div>
      </PageHead>
      <div className="tabs-bar four" role="tablist" aria-label="Partes do dinheiro">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === "resumo" && <>
        {current && <AccountsCard />}
        <div className="tiles">
          <Tile label="Entrou" value={money(s.in)} />
          <Tile label="Saiu" value={money(s.out)} />
          <Tile label="Posto de parte" value={money(s.invest)} sub={target ? "meta " + money(target) : null} />
          <Tile label={current ? "Resultado até hoje" : "Resultado do período"} value={(result > 0 ? "+" : "") + money(result)} tone={result < 0 ? "bad" : ""} sub={carried !== null ? "vinha " + money(carried) + " de antes" : null} />
        </div>
        {current && <ForecastCard month={month} carried={carried} />}
        {current ? <BillsCard /> : <FixedCard month={month} monthTx={tx} />}
        {current && <SubsCard />}
        {current && <CutCard />}
        {current && <WorthCard />}
      </>}

      {tab === "movimentos" && <>
        <AiPhotoButton label="Foto do talão" />
        <div className="grid fin-mov">
          <Card title={tx.length + (tx.length === 1 ? " movimento" : " movimentos")} aside={<span className="btn-row" style={{ marginTop: 0 }}>{tx.length > 0 && <button className="btn small" onClick={exportCsv}>Exportar CSV</button>}<button className="btn small" onClick={() => setImporting(true)}>Importar extrato</button></span>}>
            {!tx.length ? <Empty>Sem movimentos neste período. Regista com o botão + ou importa o extrato do banco.</Empty> : (
              <div className="txlist">
                {tx.map(x => {
                  const sign = x.type === "in" ? "+" : x.type === "out" ? "−" : "";
                  return (
                    <div className={"tx t-" + x.type + (x.withdraw ? " wd" : "")} key={x.id}>
                      <button type="button" className="desc linkrow" onClick={() => setEditing(x)} aria-label={"Editar " + x.category + ", " + money(x.amount)}>
                        <div>{x.type === "invest" ? (x.withdraw ? "Tirado de " : "Para ") + x.category : x.category}{x.note && <span className="muted">, {x.note}</span>}</div>
                        <div className="muted small num">{fmtDate(x.date)}{x.splitBy ? ", total " + money(x.totalAmount) + " ÷ " + x.splitBy : ""}{x.auto ? ", automático" : ""}</div>
                      </button>
                      <span className="num tx-amt">{sign}{money(x.amount)}</span>
                      <DeleteButton label="Apagar movimento" onConfirm={() => d.remove("transactions/" + x.id)} />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
          <Card title="Novo registo" className="desktop-only"><TxForm defaultDate={defDate} key={cycle.start} /></Card>
        </div>
      </>}

      {tab === "orcamento" && <FundsCard />}
      {tab === "orcamento" && (
        <Card title="Orçamento por categoria" aside={<a className="btn small" href="#configurar/dinheiro">Refazer com perguntas</a>}>
          <div className="bars">
            {!budget.length && <Empty>Sem orçamento. Faz a configuração do dinheiro para o criar.</Empty>}
            {budget.map(b => { const lim = budgetAmount(b), sp = s.byCat[b.cat] || 0; return <Bar key={b.cat} label={b.cat} sub={b.splitBy ? "(÷" + b.splitBy + ")" : null} right={money(sp) + " / " + money(lim)} value={sp} max={lim || sp} tone={budgetClass(sp, lim)} /> })}
            {target > 0 && <Bar label={<strong>Meta de poupança e investimento</strong>} right={money(s.invest) + " / " + money(target)} value={s.invest} max={target} tone="accent" />}
          </div>
          <p className="muted small" style={{ margin: 0 }}>Para mudar um valor só, vai a Ajustes, Orçamento.</p>
        </Card>
      )}

      {tab === "dividas" && <>
        <Debts />
        <Wishlist />
        {assets.length > 0 && (
          <Card title="Outros investimentos" aside={money(assets.reduce((a, k) => a + all.byAsset[k], 0))}>
            <div className="bars">{assets.map(a => <Bar key={a} label={a} right={money(all.byAsset[a])} value={all.byAsset[a]} max={Math.max(...assets.map(k => all.byAsset[k]))} tone="accent" />)}</div>
          </Card>
        )}
      </>}

      {editing && <TxEdit key={editing.id} tx={editing} onClose={() => setEditing(null)} />}
      {importing && <ImportStatement open onClose={() => setImporting(false)} />}
    </>
  );
}
