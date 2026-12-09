// Bills in another currency (the land in Brazil, paid in reais): the amount in euros follows
// the exchange rate, and on the day it is paid it is recorded at that day's rate.
// Rates: European Central Bank, through api.frankfurter.dev (free, no key).
import { round2 } from "./format.js";

const SYMBOLS = { "R$": "BRL", "US$": "USD", "$": "USD", "£": "GBP", "CHF": "CHF" };

/** { currency, amount } of a budget line in another currency, or null. */
export function foreignOf(b) {
  if (!b) return null;
  if (b.currency && b.currency !== "EUR" && Number(b.foreignAmount) > 0) return { currency: b.currency, amount: Number(b.foreignAmount) };
  // older lines carry it in the name: "Prestação do terreno (R$ 700)"
  const m = String(b.cat || "").match(/(R\$|US\$|£|CHF)\s?([\d.]+(?:,\d+)?|[\d,]+(?:\.\d+)?)/);
  if (!m) return null;
  const n = Number(m[2].replace(/\.(?=\d{3}\b)/g, "").replace(",", "."));
  return n > 0 ? { currency: SYMBOLS[m[1]], amount: n } : null;
}

/** Euros for an amount in `currency`, with `rate` = units of that currency per euro. */
export const toEuros = (amount, rate) => (rate > 0 ? round2(amount / rate) : null);

const KEY = "goodlife-fx";
const readCache = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}") } catch (_) { return {} } };
const writeCache = c => { try { localStorage.setItem(KEY, JSON.stringify(c)) } catch (_) { /* ignore */ } };

/** The last rate known on this device: { rate, date } or null. */
export const cachedRate = currency => readCache()[currency] || null;

/**
 * Rate (units per euro) for a day, from the ECB through Frankfurter; falls back to the last
 * known rate when offline. { rate, date, live } or null.
 */
export async function rateFor(currency, date, fetchFn = (typeof fetch !== "undefined" ? fetch : null)) {
  const cache = readCache();
  const hit = cache[currency];
  if (hit && hit.date === date) return { ...hit, live: true };
  try {
    if (!fetchFn) throw new Error("no fetch");
    const base = "https://api.frankfurter.dev/v2/rate/eur/" + currency.toLowerCase();
    let r = await fetchFn(base + (date ? "?date=" + date : ""));
    // today's rate is published in the afternoon (and not at weekends): use the latest one
    if (!r.ok && date) r = await fetchFn(base);
    if (!r.ok) throw new Error("http " + r.status);
    const j = await r.json();
    if (!(j.rate > 0)) throw new Error("no rate");
    cache[currency] = { rate: j.rate, date: date || j.date, published: j.date };
    writeCache(cache);
    return { rate: j.rate, date: date || j.date, live: true };
  } catch (_) {
    return hit ? { ...hit, live: false } : null;
  }
}

/**
 * A bill ready to record on `date`: the amount in euros at that day's rate and a note
 * with the original amount ("R$ 700,00 a 6,2051"). Bills in euros come back unchanged.
 */
export async function billAtRate(bill, date, fetchFn) {
  const f = foreignOf(bill.line || bill);
  if (!f) return { bill, note: "" };
  const r = await rateFor(f.currency, date, fetchFn);
  if (!r) return { bill, note: "" };
  const eur = toEuros(f.amount, r.rate);
  const note = f.currency + " " + f.amount.toFixed(2).replace(".", ",") + " a " + String(r.rate).replace(".", ",") + (r.live ? "" : " (último câmbio conhecido)");
  return { bill: { ...bill, amount: eur }, note, rate: r.rate };
}

/**
 * Budget lines whose euro estimate drifted more than 0.5 € from today's rate: the new budget,
 * or null when nothing changed. Keeps forecasts honest as the real moves.
 */
export function refreshEstimates(budget, rates) {
  let changed = false;
  const out = (budget || []).map(b => {
    const f = foreignOf(b);
    const r = f && rates[f.currency];
    if (!r) return b;
    const eur = toEuros(f.amount, r.rate);
    if (b.splitBy > 1) return b;
    if (Math.abs((Number(b.amount) || 0) - eur) < 0.5) return b;
    changed = true;
    return { ...b, amount: eur, currency: f.currency, foreignAmount: f.amount, rateDate: r.date };
  });
  return changed ? out : null;
}
