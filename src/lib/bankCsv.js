// Bank statement import. Portuguese banks export CSV with ";" and "1.234,56", a few metadata
// lines before the header, and either one signed amount column or separate debit and credit
// columns; Revolut uses "," and "-12.50". This reader finds the header and the columns itself.
import { rankCategories } from "./quickLog.js";
import { round2 } from "./format.js";

const strip = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Splits one CSV line, honouring quotes. */
export function splitLine(line, sep) {
  const out = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (c === '"') q = false; else cur += c }
    else if (c === '"') q = true;
    else if (c === sep) { out.push(cur.trim()); cur = "" }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

/** "1.234,56" / "-12,50 €" / "1,234.56" / "(12.50)" -> number, or NaN. */
export function parseAmount(v) {
  let s = String(v ?? "").replace(/\s|€|eur/gi, "");
  if (!s) return NaN;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1) }
  if (s.endsWith("-")) { neg = true; s = s.slice(0, -1) }
  if (s.startsWith("-")) { neg = !neg; s = s.slice(1) } else if (s.startsWith("+")) s = s.slice(1);
  const lc = s.lastIndexOf(","), ld = s.lastIndexOf(".");
  if (lc > ld) s = s.replace(/\./g, "").replace(",", ".");
  else if (ld > lc && lc >= 0) s = s.replace(/,/g, "");
  else if (lc < 0 && ld >= 0 && /\.\d{3}$/.test(s) && !/\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return isNaN(n) ? NaN : neg ? -n : n;
}

/** "05-12-2026", "05/12/2026 10:31", "2026-12-05", "05.12.26" -> "2026-12-05", or "". */
export function parseDate(v) {
  const s = String(v ?? "").trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return m[1] + "-" + m[2].padStart(2, "0") + "-" + m[3].padStart(2, "0");
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) { const y = m[3].length === 2 ? "20" + m[3] : m[3]; return y + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") }
  return "";
}

const COL = {
  date: /^(data( (mov|movimento|operacao|lancamento|de operacao|do movimento))?|date|started date|completed date|data valor|dt\.? ?mov)/,
  desc: /(descri|descritivo|description|movimento|detalhe|referencia|historico|designacao|narrative)/,
  amount: /^(montante|valor|amount|importancia|quantia)( \(eur\)| eur)?$|^montante|^valor( do movimento)?$/,
  debit: /(debito|debit|saida|levantamento)/,
  credit: /(credito|credit|entrada|deposito)/,
  state: /^(state|estado)$/
};

/** Rows { date, desc, amount } (amount < 0 is money out) and how the file was read. */
export function parseStatement(text) {
  const lines = String(text || "").replace(/^﻿/, "").split(/\r?\n/).filter(l => l.trim());
  if (!lines.length) return { rows: [], bank: "" };
  const head = lines.slice(0, 30).join("\n");
  const sep = [";", "\t", ","].map(c => [c, (head.match(new RegExp(c === "\t" ? "\t" : "\\" + c, "g")) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
  let hi = -1, cols = null;
  for (let i = 0; i < Math.min(lines.length, 40); i++) {
    const cells = splitLine(lines[i], sep).map(strip);
    const find = re => cells.findIndex(c => re.test(c));
    const date = find(COL.date), amount = find(COL.amount), debit = find(COL.debit), credit = find(COL.credit);
    if (date >= 0 && (amount >= 0 || debit >= 0 || credit >= 0)) {
      let desc = cells.findIndex((c, k) => k !== date && COL.desc.test(c));
      hi = i; cols = { date, amount, debit: amount >= 0 ? -1 : debit, credit: amount >= 0 ? -1 : credit, desc, state: find(COL.state) };
      break;
    }
  }
  if (!cols) return { rows: [], bank: "", error: "Não encontrei as colunas de data e valor neste ficheiro." };
  const rows = [];
  for (const line of lines.slice(hi + 1)) {
    const c = splitLine(line, sep);
    const date = parseDate(c[cols.date]);
    if (!date) continue;
    if (cols.state >= 0 && /revert|declin|recusad|cancel/i.test(c[cols.state] || "")) continue;
    let amount;
    if (cols.amount >= 0) amount = parseAmount(c[cols.amount]);
    else {
      const db = parseAmount(c[cols.debit]), cr = parseAmount(c[cols.credit]);
      amount = !isNaN(db) && db !== 0 ? -Math.abs(db) : !isNaN(cr) ? Math.abs(cr) : NaN;
    }
    if (isNaN(amount) || amount === 0) continue;
    rows.push({ date, desc: cols.desc >= 0 ? String(c[cols.desc] || "").replace(/\s+/g, " ").trim() : "", amount: round2(amount) });
  }
  return { rows, sep, columns: cols };
}

/** Bank text into a short note: "COMPRA 1234 CONTINENTE PORTO" -> "Continente Porto". */
export function cleanDesc(s) {
  const t = String(s || "")
    .replace(/\b(compra|pagamento|pag\.?|trf\.?|transferencia|transf\.?|mb way|mbway|cartao|cart\.?|debito direto|dd|levantamento|lev\.?|com\.?|ref\.?|nr\.?|n\.º)\b/gi, " ")
    .replace(/\d{3,}|\*+\d*|\d{2}[-/.]\d{2}([-/.]\d{2,4})?/g, " ")
    .replace(/[^\p{L}\d &'.-]/gu, " ").replace(/\s+/g, " ").trim();
  return t.toLowerCase().replace(/(^|\s)\p{L}/gu, x => x.toUpperCase()).slice(0, 60);
}

// Merchant words -> what kind of budget line they belong to.
const MERCHANTS = [
  [/continente|pingo doce|lidl|aldi|mercadona|auchan|intermarche|minipreco|meu super|supermercado|mercearia|talho|padaria/, /aliment|comida|supermerc|mercearia|casa/],
  [/galp(?! energia)|repsol|cepsa|prio|bp|shell|combustivel|via verde|portagem|metro|cp|carris|stcp|uber|bolt|estacionamento|parque/, /combust|transport|carro|mobilidade/],
  [/edp|galp energia|endesa|goldenergy|meo|nos|vodafone|digi|aguas|agua|smas|gas|condominio|renda/, /casa|contas|renda|servi/],
  [/farmacia|wells|clinica|hospital|dentista|ginasio|fitness|solinca|holmes|gym/, /saude|ginas|farm/],
  [/netflix|spotify|disney|hbo|max|prime video|apple|google|youtube|playstation|xbox|steam|icloud/, /subscr|assinatur|lazer/],
  [/mcdonald|burger|kfc|telepizza|pizza|restaurante|cafe|pastelaria|tasca|glovo|uber eats|bolt food|cinema|nos cinemas|fnac|bertrand|wook/, /lazer|saida|restaur|aliment/],
  [/zara|primark|h&m|pull|bershka|decathlon|sport zone|worten|ikea|leroy|amazon|aliexpress|shein|el corte/, /pessoal|roupa|compras|casa/],
  [/salario|vencimento|ordenado/, /salari|vencimento/]
];
const stripN = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** A budget category from the merchant's name, when the words make it clear. */
export function guessCategory(note, cats) {
  const n = stripN(note);
  for (const [re, catRe] of MERCHANTS) {
    if (!re.test(n)) continue;
    // the alternatives are in order of preference: "aliment" before "casa"
    for (const alt of catRe.source.split("|")) {
      const hit = (cats || []).find(c => new RegExp(alt).test(stripN(c)));
      if (hit) return hit;
    }
  }
  return "";
}

/**
 * What to import: each row with its type, a guessed category and whether it seems already
 * recorded (same type and amount within a day of an existing movement).
 */
export function planImport(rows, tx, config) {
  const used = new Set();
  return rows.map((r, i) => {
    const type = r.amount < 0 ? "out" : "in";
    const amount = Math.abs(r.amount);
    const note = cleanDesc(r.desc);
    const near = (tx || []).findIndex((t, k) => !used.has(k) && t.type === type && Math.abs((Number(t.amount) || 0) - amount) < 0.01 &&
      Math.abs(new Date(t.date + "T12:00") - new Date(r.date + "T12:00")) <= 864e5);
    const shared = near < 0 ? (tx || []).findIndex((t, k) => !used.has(k) && t.splitBy > 1 && Math.abs((Number(t.totalAmount) || 0) - amount) < 0.01 && Math.abs(new Date(t.date + "T12:00") - new Date(r.date + "T12:00")) <= 864e5) : -1;
    const hit = near >= 0 ? near : shared;
    if (hit >= 0) used.add(hit);
    // the person's own history first (same words before), then the merchant rules
    const ranked = rankCategories(tx || [], config, { note, amount, date: r.date, type });
    const learned = (tx || []).some(t => t.type === type && t.note && stripN(t.note).split(" ")[0] === stripN(note).split(" ")[0]);
    const cats = type === "out" ? ((config && config.budget) || []).map(b => b.cat) : [...new Set(["Salário", ...(tx || []).filter(t => t.type === "in").map(t => t.category)])];
    const category = (learned && ranked[0]) || guessCategory(note, cats) || (type === "in" ? "" : ranked[0]) || "";
    return { key: i, date: r.date, desc: r.desc, note, type, amount, category, duplicate: hit >= 0, include: hit < 0 };
  });
}
