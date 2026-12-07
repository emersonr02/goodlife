const eur = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR" });
const n1 = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 1 });
const n0 = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 0 });

export const money = n => eur.format(Number(n) || 0);
export const num1 = n => n1.format(Number(n) || 0);
export const num0 = n => n0.format(Number(n) || 0);
/** Hours as people say them: 7 → "7", 7,5 → "7,5", 7,25 → "7,25". */
export const numH = n => String(Math.round((Number(n) || 0) * 100) / 100).replace(".", ",");
export const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
export function toNum(v) {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}
export const uid = () => Math.random().toString(36).slice(2, 10);
export const clone = o => JSON.parse(JSON.stringify(o ?? null));
export const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
export const pct = (a, b) => (b ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);
