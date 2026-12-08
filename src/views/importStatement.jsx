// Importing a bank statement (CSV): read, review each line with its guessed category, import.
import { useMemo, useRef, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Sheet } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { parseStatement, planImport } from "../lib/bankCsv.js";
import { money } from "../lib/format.js";
import { fmtShort } from "../lib/dates.js";

export function ImportStatement({ open, onClose }) {
  const d = useData();
  const toast = useToast();
  const fileRef = useRef(null);
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const cats = useMemo(() => {
    const b = ((d.config && d.config.budget) || []).map(x => x.cat);
    return { out: [...new Set([...b, ...d.tx.filter(t => t.type === "out").map(t => t.category)])], in: [...new Set(["Salário", ...d.tx.filter(t => t.type === "in").map(t => t.category)])] };
  }, [d.config, d.tx]);

  async function read(file) {
    if (!file) return;
    setErr("");
    const buf = await file.arrayBuffer();
    // Portuguese banks still export in Windows-1252 now and then: try UTF-8 first.
    let text = new TextDecoder("utf-8").decode(buf);
    if (text.includes("�")) text = new TextDecoder("windows-1252").decode(buf);
    const p = parseStatement(text);
    if (p.error || !p.rows.length) { setErr(p.error || "O ficheiro não tem movimentos. Exporta o extrato em CSV."); setRows(null); return }
    setRows(planImport(p.rows, d.tx, d.config).sort((a, b) => b.date.localeCompare(a.date)));
  }
  const set = (key, k, v) => setRows(rs => rs.map(r => (r.key === key ? { ...r, [k]: v } : r)));
  const chosen = (rows || []).filter(r => r.include && r.category);
  async function save() {
    setBusy(true);
    const ok = (await Promise.all(chosen.map(r => {
      const t = { type: r.type, date: r.date, month: r.date.slice(0, 7), category: r.category, amount: r.amount, note: r.note, source: "extrato" };
      const debt = r.type === "out" ? (d.debts || []).find(x => !x.closed && x.category === r.category) : null;
      if (debt) t.debtId = debt.id;
      return d.add("transactions", t);
    }))).every(Boolean);
    setBusy(false);
    if (ok) { toast(chosen.length + " movimentos importados."); setRows(null); onClose() }
  }
  const dups = (rows || []).filter(r => r.duplicate).length;
  return (
    <Sheet open={open} onClose={onClose} title="Importar extrato do banco">
      {!rows && (
        <div className="imp-start">
          <p className="muted">No homebanking, exporta os movimentos em CSV (Excel separado por ponto e vírgula também serve). Funciona com CGD, Millennium, Santander, BPI, Novo Banco, ActivoBank e Revolut.</p>
          <label className="btn primary">
            <Ico name="upload" size={18} /> Escolher ficheiro
            <input ref={fileRef} type="file" accept=".csv,.txt,text/csv" className="sr-only" onChange={e => read(e.target.files && e.target.files[0])} />
          </label>
          {err && <p className="bad-text" role="alert">{err}</p>}
        </div>
      )}
      {rows && (
        <div className="imp">
          <p className="muted small">{rows.length} movimentos{dups ? ", " + dups + " já estavam registados (ficam de fora)" : ""}. Confirma as categorias e desmarca o que não for teu, como transferências entre as tuas contas.</p>
          <ul className="imp-list">
            {rows.map(r => (
              <li key={r.key} className={r.include ? "" : "off"}>
                <input type="checkbox" checked={r.include} onChange={e => set(r.key, "include", e.target.checked)} aria-label={"Importar " + (r.note || r.desc)} />
                <div className="imp-main">
                  <b>{r.note || r.desc || "Sem descrição"}</b>
                  <span className="muted small">{fmtShort(r.date)}{r.duplicate ? ", já registado" : ""}</span>
                </div>
                <span className={"num imp-amt " + (r.type === "in" ? "good-text" : "")}>{r.type === "in" ? "+" : "−"}{money(r.amount)}</span>
                <select value={r.category} onChange={e => set(r.key, "category", e.target.value)} aria-label="Categoria" disabled={!r.include}>
                  {!r.category && <option value="">Escolher categoria</option>}
                  {cats[r.type].map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </li>
            ))}
          </ul>
          <div className="inline-form">
            <button type="button" className="btn primary" onClick={save} disabled={busy || !chosen.length}>Importar {chosen.length} movimentos</button>
            <button type="button" className="btn ghost" onClick={() => setRows(null)}>Outro ficheiro</button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
