import { EditSheet } from "../ui/RecordEditor.jsx";
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, DeleteButton, Field, NumInput } from "../ui/kit.jsx";
import { FUND_PRESETS, fundPaid, fundStatus, fundsMonthly, netWorth, whereToCut } from "../lib/moneyPlan.js";
import { money, round2, toNum } from "../lib/format.js";
import { parseDay, todayKey } from "../lib/dates.js";

const fmt = day => parseDay(day).toLocaleDateString("pt-PT", { day: "numeric", month: "short", year: "numeric" });

/** Yearly costs set aside a little each month, so they never take a month by surprise. */
export function FundsCard() {
  const d = useData();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [edit, setEdit] = useState(null);
  const [f, setF] = useState({ name: "", amount: "", due: "", months: 12, saved: "" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  const funds = d.funds.slice().sort((a, b) => String(a.due).localeCompare(String(b.due)));
  async function add(e) {
    e.preventDefault();
    if (!f.name.trim() || !(toNum(f.amount) > 0) || !f.due) return toast("Indique o nome, o valor e a data.");
    await d.add("funds", { name: f.name.trim(), amount: round2(toNum(f.amount)), due: f.due, months: Number(f.months) || 12, saved: round2(toNum(f.saved) || 0) });
    setF({ name: "", amount: "", due: "", months: 12, saved: "" }); setAdding(false);
  }
  return (
    <Card title="Despesas anuais" aside={funds.length ? "este mês " + money(fundsMonthly(funds)) : null}>
      <p className="muted small" style={{ margin: 0 }}>O seguro, o IUC e as assinaturas anuais pagam-se de uma vez. Pondo de parte um pouco por mês, o dinheiro já lá está no dia.</p>
      {funds.map(x => {
        const st = fundStatus(x);
        return (
          <div key={x.id} className="fund">
            <button type="button" className="linkrow fund-open" onClick={() => setEdit(x)} aria-label={"Editar " + x.name}><Bar label={x.name} sub={"a " + fmt(x.due)} right={money(st.saved) + " de " + money(st.amount)} value={st.saved} max={st.amount || 1} tone={st.ready ? "good" : "accent"} /></button>
            <div className="btn-row">
              {!st.ready && <button type="button" className="btn small" onClick={async () => { await d.patch("funds/" + x.id, { saved: round2(st.saved + st.perMonth) }); toast(money(st.perMonth) + " postos de parte para " + x.name.toLowerCase() + ".") }}>Pus de parte {money(st.perMonth)}</button>}
              <button type="button" className="btn small ghost" onClick={async () => { const n = fundPaid(x); await d.patch("funds/" + x.id, n); toast(x.name + " pago. Próximo a " + fmt(n.due) + ".") }}>Paguei</button>
              <DeleteButton label={"Apagar " + x.name} onConfirm={() => d.remove("funds/" + x.id)} />
            </div>
          </div>
        );
      })}
      {adding ? (
        <form className="f" onSubmit={add}>
          <div className="portion-chips" role="group" aria-label="Sugestões">{FUND_PRESETS.map(p => <button key={p} type="button" aria-pressed={f.name === p} onClick={() => set("name", p)}>{p}</button>)}</div>
          <Field label="Nome" wide><input type="text" maxLength={60} value={f.name} onChange={e => set("name", e.target.value)} /></Field>
          <div className="row">
            <Field label="Valor (€)"><NumInput min="0" step="0.01" value={f.amount} onChange={v => set("amount", v)} /></Field>
            <Field label="Próximo pagamento"><input type="date" value={f.due} onChange={e => set("due", e.target.value)} /></Field>
            <Field label="Já posto de parte (€)"><NumInput min="0" step="0.01" value={f.saved} onChange={v => set("saved", v)} /></Field>
          </div>
          <div className="btn-row"><button className="btn primary" type="submit">Salvar</button><button className="btn ghost" type="button" onClick={() => setAdding(false)}>Cancelar</button></div>
        </form>
      ) : <div><button type="button" className="btn small" onClick={() => setAdding(true)}>Juntar despesa anual</button></div>}
      <EditSheet item={edit} title="Editar despesa anual" onClose={() => setEdit(null)} path={x => "funds/" + x.id} deleteText="Apagar despesa anual" fields={[
        { k: "name", label: "Nome", required: true },
        { k: "amount", label: "Valor (€)", type: "number", step: "0.01" },
        { k: "due", label: "Próximo pagamento", type: "date", required: true },
        { k: "saved", label: "Já posto de parte (€)", type: "number", step: "0.01" },
        { k: "months", label: "Repete", type: "select", options: [[12, "Todos os anos"], [6, "De 6 em 6 meses"], [24, "De 2 em 2 anos"]] }
      ]} transform={p => ({ ...p, months: Number(p.months) || 12, amount: round2(p.amount || 0), saved: round2(p.saved || 0) })} />
    </Card>
  );
}

/** Where to cut, from the last finished cycle. */
export function CutCard() {
  const d = useData();
  const r = useMemo(() => whereToCut(d.tx, d.config, todayKey()), [d.tx, d.config]);
  if (r.empty) return null;
  return (
    <Card title="Onde dá para cortar" aside={"ciclo de " + fmt(r.cycle.start).replace(/ de \d{4}|\s\d{4}/, "")}>
      {r.rises.length > 0 && (
        <ul className="cut-list">
          {r.rises.map(x => <li key={x.cat}><span><b>{x.cat}</b><span className="muted small"> subiu {money(x.diff)} (média {money(x.avg)})</span></span><span className="num">{money(x.now)}</span></li>)}
        </ul>
      )}
      {r.habits.length > 0 && (
        <ul className="cut-list">
          {r.habits.map(x => <li key={x.name}><span><b>{x.name}</b><span className="muted small"> {x.count} vezes, pouco de cada vez</span></span><span className="num">{money(x.total)}</span></li>)}
        </ul>
      )}
      {r.subs.length > 0 && <p className="muted small" style={{ margin: 0 }}>Assinaturas: {r.subs.length}, {money(r.subsPerYear)} por ano. Veja se usa todas ({r.subs.slice(0, 3).map(s => s.name).join(", ")}).</p>}
    </Card>
  );
}

/** Accounts kept by hand (meal card, cash, shared account) and the net worth. */
export function WorthCard() {
  const d = useData();
  const toast = useToast();
  const list = (d.config && d.config.otherAccounts) || [];
  const [name, setName] = useState("");
  const w = netWorth(d.config, d.tx, d.debts);
  const saveList = next => d.patch("config/main", { otherAccounts: next });
  async function setBal(id, v) { await saveList(list.map(x => (x.id === id ? { ...x, balance: round2(toNum(v) || 0), updated: todayKey() } : x))) }
  return (
    <Card title="Património" aside={w.configured ? money(w.total) : null}>
      <p className="muted small" style={{ margin: 0 }}>Conta e reserva, mais as outras contas, menos o que falta pagar das dívidas.{w.owed > 0 ? " Dívidas: " + money(w.owed) + "." : ""}</p>
      {list.map(x => (
        <div key={x.id} className="acc-other">
          <span>{x.name}{x.updated && <span className="muted small"> atualizado a {fmt(x.updated)}</span>}</span>
          <span className="inline-form"><input type="number" inputMode="decimal" className="grams" step="0.01" defaultValue={x.balance} onBlur={e => setBal(x.id, e.target.value)} aria-label={"Saldo de " + x.name} /> €<DeleteButton label={"Apagar " + x.name} onConfirm={() => saveList(list.filter(y => y.id !== x.id))} /></span>
        </div>
      ))}
      <form className="inline-form" onSubmit={async e => { e.preventDefault(); if (!name.trim()) return; await saveList([...list, { id: Date.now().toString(36), name: name.trim(), balance: 0 }]); setName(""); toast("Conta adicionada. Informe o saldo.") }}>
        <input type="text" className="input" maxLength={40} value={name} onChange={e => setName(e.target.value)} placeholder="Cartão refeição, dinheiro vivo, conta da casa…" aria-label="Nova conta" />
        <button className="btn small" type="submit">Juntar</button>
      </form>
    </Card>
  );
}
