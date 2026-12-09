import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useMonthTx } from "../data/hooks.js";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, DeleteButton, Empty, Field, MonthNav, NumInput, PageHead, Pill, Sheet, Tile } from "../ui/kit.jsx";
import { TxForm } from "./forms.jsx";
import { TYPE_LABEL, budgetAmount, budgetClass, debtStatus, missingFixed, sums, wishSaved, wishPlan } from "../lib/finance.js";
import { currentMonthKey, daysIn, fmtDate, fmtShort, monthLabel, monthName, shiftMonth, todayKey, pad } from "../lib/dates.js";
import { money, round2, toNum, pct } from "../lib/format.js";
import { monthForecast, duePayments, paymentTx } from "../lib/forecast.js";
import { billsOf, billTx } from "../lib/bills.js";
import { ImportStatement } from "./importStatement.jsx";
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

function ForecastCard({ month }) {
  const d = useData();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const tk = todayKey();
  if (month !== currentMonthKey()) return null;
  const f = monthForecast(d.config, d.tx, tk, d.debts);
  const due = duePayments(d.config, d.tx, d.debts, tk, 7);
  const rows = [
    ["Entradas previstas", f.income, f.extras.length ? "com " + f.extras.map(e => e.label.toLowerCase()).join(" e ") : f.incomeReceived ? "" : "ainda não registadas"],
    ["Gastos fixos", -(f.fixedPaid + f.fixedLeft), f.fixedLeft > 0 ? money(f.fixedLeft) + " ainda por pagar" : "todos pagos"],
    ["Gastos variáveis", -f.varProjected, "previsão, já vão " + money(f.varSpent)]
  ];
  return (
    <section className="card tone-money">
      <div className="card-head"><h2>{f.cycle && f.cycle.salary ? "Previsão até " + fmtShort(f.cycle.end) : "Previsão para o fim de " + monthName(month)}</h2><a className="small" href="#configurar/dinheiro">Refazer o orçamento</a></div>
      {f.cycle && f.cycle.salary && <p className="muted small" style={{ margin: "-4px 0 0" }}>Conta do salário de {fmtShort(f.cycle.start)} até à véspera do próximo, dia {f.cycle.day} de {f.cycle.days}.</p>}
      <div className="spend-top">
        <div><div className="lbl muted small">{f.free >= 0 ? "Devem sobrar" : "Vão faltar"}</div><div className={"big num" + (f.free < 0 ? " bad-text" : "")} style={{ fontSize: 34 }}>{money(Math.abs(f.free))}</div></div>
        {f.savingsTarget > 0 && <div style={{ textAlign: "right" }}><div className="muted small">Poupança do mês</div><b className="num">{money(f.invested)} / {money(f.savingsTarget)}</b></div>}
      </div>
      <div className="list">
        {rows.map(([l, v, sub]) => <div className="li" key={l}><div className="main">{l}{sub && <div className="muted small">{sub}</div>}</div><span className="num">{v < 0 ? "−" : ""}{money(Math.abs(v))}</span></div>)}
      </div>
      {due.length > 0 && (
        <div className="actions">
          {due.map(p => (
            <div key={p.cat} className="action tone-money">
              <span className="act-ico"><Ico name="receipt" size={20} /></span>
              <div className="act-text"><span className="act-title">{p.cat}</span><span className="act-detail">{money(p.amount)}{p.overdue ? ", era para dia " + p.payDay : p.today ? ", hoje" : ", dia " + p.payDay}</span></div>
              <button type="button" className="act-cta" disabled={busy === p.cat} onClick={async () => { setBusy(p.cat); const id = await d.add("transactions", paymentTx(p, tk)); setBusy(""); if (id) toast(p.cat + " registado.") }}>Paguei</button>
              <span />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Wishlist() {
  const d = useData();
  const toast = useToast();
  const cur = currentMonthKey();
  const [f, setF] = useState({ name: "", price: "", monthly: "", by: "" });
  const [custom, setCustom] = useState({});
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
    <Card title="Wishlist" aside={"reservado " + money(totalSaved) + ", " + money(monthly) + "/mês"}>
      {!open.length && <Empty>Ainda não tens nada na wishlist.</Empty>}
      <div className="media">
        {open.map(w => {
          const saved = wishSaved(w), price = Number(w.price) || 0, remain = Math.max(0, price - saved), m = Number(w.monthly) || 0;
          const months = m > 0 && remain > 0 ? Math.ceil(remain / m) : null;
          const doneThisMonth = (w.deposits || []).some(x => x.month === cur);
          const plan = wishPlan(w, todayKey());
          return (
            <div className="mcard wish" key={w.id}>
              <div className="mrow"><span className="title">{w.name}</span><DeleteButton label={"Apagar " + w.name} onConfirm={() => d.remove("wishlist/" + w.id)} /></div>
              <Bar label={money(saved) + " / " + money(price)} right={pct(saved, price) + "%"} value={saved} max={price} tone="accent" />
              {plan && remain > 0 && <div className={"small wish-plan" + (plan.onTrack ? "" : " behind")}>Para o teres até {monthLabel(String(w.by).slice(0, 7))}: {money(plan.perWeek)} por semana ({money(plan.perMonth)} por mês).{m > 0 && !plan.onTrack ? " Com " + money(m) + "/mês não chegas a tempo." : ""}</div>}
              <div className="muted small">{remain <= 0 ? <strong className="good-text">Já tens o dinheiro todo.</strong> : months ? <>Faltam {money(remain)}, com {money(m)}/mês chegas lá em <strong>{monthLabel(shiftMonth(cur, months))}</strong></> : <>Faltam {money(remain)}, define quanto reservas por mês</>}</div>
              <div className="mrow">
                {remain > 0 && m > 0 && (doneThisMonth ? <Pill tone="in">Reservado este mês</Pill> : <button className="btn primary" onClick={() => deposit(w, Math.min(m, remain))}>Reservar {money(Math.min(m, remain))}</button>)}
                <span className="inline-form">
                  <NumInput step="0.01" min="0" placeholder="Outro valor" value={custom[w.id] || ""} onChange={v => setCustom(s => ({ ...s, [w.id]: v }))} aria-label={"Outro valor para " + w.name} />
                  <button className="btn" onClick={() => { deposit(w, toNum(custom[w.id])); setCustom(s => ({ ...s, [w.id]: "" })) }}>+</button>
                </span>
              </div>
              <div className="mrow">
                <label className="small muted inline-form">Por mês <input type="number" min="0" step="1" defaultValue={m || ""} onBlur={e => { const v = round2(toNum(e.target.value)); if (v !== m) d.patch("wishlist/" + w.id, { monthly: v }) }} aria-label="Valor por mês" /> €</label>
                <label className="small muted inline-form">Até <input type="month" defaultValue={w.by || ""} min={cur} onBlur={e => { if ((e.target.value || "") !== (w.by || "")) d.patch("wishlist/" + w.id, { by: e.target.value || "" }) }} aria-label={"Quero ter " + w.name + " até"} /></label>
                <span className="inline-form">
                  {(w.deposits || []).length > 0 && <button className="btn icon small" onClick={() => d.patch("wishlist/" + w.id, { deposits: w.deposits.slice(0, -1) })}>Desfazer última</button>}
                  <button className="btn icon small" onClick={() => d.patch("wishlist/" + w.id, { bought: true, boughtAt: todayKey() }).then(ok => ok && toast("Boa! Marcado como comprado."))}>Comprei</button>
                </span>
              </div>
            </div>
          );
        })}
      </div>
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
        <div><button className="btn" type="submit">Adicionar à wishlist</button></div>
      </form>
      {bought.length > 0 && <div className="muted small">Já comprado: {bought.map(w => w.name + " (" + money(w.price) + ")").join(", ")}</div>}
    </Card>
  );
}

function Debts() {
  const d = useData();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ name: "", installments: "", paidBefore: "0", amount: "", currency: "EUR", category: "" });
  const cats = ((d.config && d.config.budget) || []).map(b => b.cat);
  const cur = currentMonthKey();
  const fmtCur = (v, c) => c === "BRL" ? "R$ " + new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) : money(v);
  return (
    <Card title="Dívidas e prestações" aside={<button className="linklike small" onClick={() => setAdding(a => !a)}>{adding ? "Fechar" : "Adicionar"}</button>}>
      {!d.debts.length && !adding && <Empty>Sem dívidas registadas.</Empty>}
      {d.debts.map(x => {
        const st = debtStatus(x, d.tx);
        const paidThisMonth = d.tx.some(t => t.debtId === x.id && t.month === cur);
        const end = st.left ? shiftMonth(cur, st.left - (paidThisMonth ? 0 : 1)) : null;
        return (
          <div className="debt" key={x.id}>
            <div className="mrow"><strong>{x.name}</strong><span className="inline-form">{st.done ? <Pill tone="in">Paga</Pill> : <span className="muted small">fim previsto: <strong>{end && monthLabel(end)}</strong></span>}<DeleteButton label={"Apagar " + x.name} onConfirm={() => d.remove("debts/" + x.id)} /></span></div>
            <Bar label={st.paidCount + " de " + st.total + " prestações"} right={"faltam " + st.left + ", " + fmtCur(st.left * (Number(x.amount) || 0), x.currency)} value={st.paidCount} max={st.total} tone="accent" />
            <div className="muted small inline-form">
              <span>{fmtCur(Number(x.amount) || 0, x.currency)}/mês{x.category ? ", categoria «" + x.category + "»" : ""}</span>
              <label className="inline-form">pagas antes da app <input type="number" min="0" defaultValue={x.paidBefore || 0} onBlur={e => { const v = Math.max(0, Math.round(toNum(e.target.value))); if (v !== (x.paidBefore || 0)) d.patch("debts/" + x.id, { paidBefore: v }) }} aria-label="Prestações pagas antes da app" /></label>
            </div>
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
    </Card>
  );
}

export function Finance() {
  const [editing, setEditing] = useState(null);
  const [importing, setImporting] = useState(false);
  const d = useData();
  const [month, setMonth] = useState(currentMonthKey());
  const monthTx = useMonthTx(month);
  const tx = useMemo(() => monthTx.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "") || String(b.createdAt || "").localeCompare(String(a.createdAt || ""))), [monthTx]);
  const s = sums(tx);
  const free = s.in - s.out - s.invest;
  const target = (d.config && d.config.savingsTarget) || 0;
  const budget = (d.config && d.config.budget) || [];
  const reserved = d.wishlist.reduce((a, w) => a + (w.deposits || []).filter(x => x.month === month).reduce((b, x) => b + (Number(x.amount) || 0), 0), 0);
  const all = sums(d.tx.filter(t => t.type === "invest"));
  const assets = Object.keys(all.byAsset).sort((a, b) => all.byAsset[b] - all.byAsset[a]);
  const defDate = month === currentMonthKey() ? todayKey() : month + "-01";

  function exportCsv() {
    const rows = [["data", "tipo", "categoria", "valor", "nota"]].concat(tx.map(t => [t.date, TYPE_LABEL[t.type], t.category, String(t.amount).replace(".", ","), t.note || ""]));
    downloadText("goodlife-" + month + ".csv", rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(";")).join("\n"), "text/csv");
  }

  return (
    <>
      <PageHead title="Finanças"><MonthNav value={month} onChange={setMonth} /></PageHead>
      <div className="tiles">
        <Tile label="Entradas" value={money(s.in)} tone="good" />
        <Tile label="Saídas" value={money(s.out)} tone="bad" />
        <Tile label="Investido / poupado" value={money(s.invest)} tone="calm" sub={target ? "meta " + money(target) : null} />
        <Tile label="Sobra na conta" value={money(free)} tone="accent" sub={reserved ? money(reserved) + " reservados para a wishlist" : null} />
      </div>
      <ForecastCard month={month} />
      {month === currentMonthKey() ? <BillsCard /> : <FixedCard month={month} monthTx={monthTx} />}
      {month === currentMonthKey() && <SubsCard />}
      <div className="grid">
        <Card title="Orçamento por categoria" aside={<a href="#ajustes">Editar</a>}>
          <div className="bars">
            {!budget.length && <Empty>Sem orçamento. Define-o em Ajustes.</Empty>}
            {budget.map(b => { const lim = budgetAmount(b), sp = s.byCat[b.cat] || 0; return <Bar key={b.cat} label={b.cat} sub={b.splitBy ? "(÷" + b.splitBy + ")" : null} right={money(sp) + " / " + money(lim)} value={sp} max={lim || sp} tone={budgetClass(sp, lim)} /> })}
            {target > 0 && <Bar label={<strong>Meta de poupança e investimento</strong>} right={money(s.invest) + " / " + money(target)} value={s.invest} max={target} tone="accent" />}
          </div>
        </Card>
        <Card title="Novo registo"><TxForm defaultDate={defDate} key={month} /></Card>
      </div>
      <Debts />
      <Wishlist />
      <Card title={"Movimentos de " + monthName(month)} aside={<>{tx.length} registos {tx.length > 0 && <button className="linklike small" onClick={exportCsv}>exportar CSV</button>} <button className="linklike small" onClick={() => setImporting(true)}>importar extrato</button></>}>
        {!tx.length ? <Empty>Ainda não há movimentos neste mês. Começa por registar o salário em Entrada.</Empty> : (
          <div className="txlist">
            {tx.map(x => (
              <div className="tx" key={x.id}>
                <Pill tone={x.type}>{TYPE_LABEL[x.type] || x.type}</Pill>
                <button type="button" className="desc linkrow" onClick={() => setEditing(x)} aria-label={"Editar " + x.category + ", " + money(x.amount)}><div>{x.category}{x.note && <span className="muted">, {x.note}</span>}</div><div className="muted small num">{fmtDate(x.date)}{x.splitBy ? ", total " + money(x.totalAmount) + " ÷ " + x.splitBy : ""}</div></button>
                <span className="num">{x.type === "in" ? "+" : "−"}{money(x.amount)}</span>
                <DeleteButton label="Apagar movimento" onConfirm={() => d.remove("transactions/" + x.id)} />
              </div>
            ))}
          </div>
        )}
      </Card>
      {editing && <TxEdit key={editing.id} tx={editing} onClose={() => setEditing(null)} />}
      {importing && <ImportStatement open onClose={() => setImporting(false)} />}
      <Card title="Investimentos acumulados" aside={money(all.invest)}>
        {!assets.length ? <Empty>Quando registares um investimento, aparece aqui o total por destino.</Empty> : (
          <div className="bars">{assets.map(a => <Bar key={a} label={a} right={money(all.byAsset[a]) + ", " + pct(all.byAsset[a], all.invest) + "%"} value={all.byAsset[a]} max={all.invest} tone="accent" />)}</div>
        )}
      </Card>
    </>
  );
}
