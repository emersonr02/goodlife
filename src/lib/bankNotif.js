// Payment notifications (bank apps, MB WAY, Revolut, Google Wallet) into proposed movements.
import { parseAmount, cleanDesc } from "./bankCsv.js";
import { dayKey } from "./dates.js";

const APPS = [
  [/revolut/, "Revolut"], [/mbway|sibs/, "MB WAY"], [/cgd|caixa/, "CGD"], [/millennium|bcp/, "Millennium"],
  [/santander/, "Santander"], [/bpi/, "BPI"], [/novobanco|novo_banco|nb\./, "Novo Banco"], [/activobank/, "ActivoBank"],
  [/moey/, "Moey"], [/wallet|walletnfc/, "Google Wallet"], [/paypal/, "PayPal"], [/n26/, "N26"], [/wise/, "Wise"]
];
const IN = /recebeu|recebeste|recebid|received|creditad|credito em conta|transferencia recebida|reembolso|refund/i;
const OUT = /compra|pagamento|pagou|paguei|pago\b|debitad|levantamento|enviou|enviaste|paid|payment|spent|purchase|sent/i;
const strip = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * { id, type, amount, merchant, date, app } from one notification, or null when it is not a
 * payment (balances, promotions, codes).
 */
export function parseBankNotification(n) {
  const text = strip((n.title || "") + " " + (n.text || ""));
  if (/saldo disponivel|saldo atual|codigo|code|promo|oferta|cashback de|ganha/i.test(text) && !OUT.test(text) && !IN.test(text)) return null;
  const m = text.match(/(?:€|eur)\s?(-?[\d.,]+\d)|(-?[\d.,]*\d)\s?(?:€|eur\b)/i);
  if (!m) return null;
  const amount = Math.abs(parseAmount(m[1] || m[2]));
  if (!(amount > 0) || amount > 20000) return null;
  const isIn = IN.test(text) && !/enviou|enviaste|sent|paid|pagou/i.test(text);
  if (!isIn && !OUT.test(text)) return null;
  const after = text.slice(m.index + m[0].length);
  const mm = after.match(/\b(?:em|no|na|a|at|to|para|de|from)\s+(.{2,40}?)(?:[.,;]| com | em \d| on |$)/i);
  const merchant = mm ? cleanDesc(mm[1]) : cleanDesc(n.title || "");
  const pkg = String(n.pkg || "").toLowerCase();
  const app = (APPS.find(([re]) => re.test(pkg)) || [null, ""])[1];
  const date = dayKey(new Date(Number(n.time) || Date.now()));
  return { id: (pkg || "app") + "-" + (n.time || "") + "-" + amount, type: isIn ? "in" : "out", amount, merchant, date, app };
}

/** Drops proposals already recorded (same type and amount within a day) or seen before. */
export function freshProposals(items, tx, seen = []) {
  const done = new Set(seen);
  const out = [];
  for (const p of items) {
    if (!p || done.has(p.id)) continue;
    done.add(p.id);
    const dup = (tx || []).some(t => t.type === p.type && Math.abs((Number(t.splitBy > 1 ? t.totalAmount : t.amount) || 0) - p.amount) < 0.01 &&
      Math.abs(new Date(t.date + "T12:00") - new Date(p.date + "T12:00")) <= 864e5);
    if (!dup) out.push(p);
  }
  return out;
}
