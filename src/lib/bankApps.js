// The apps whose notifications can be payments: banks, MB WAY and wallets used in Portugal.
// Matched by package name prefix. The same list is in BankNotificationService.java (a test checks
// that they agree); packages added in Ajustes count too.
export const BANK_APPS = [
  ["Revolut", ["com.revolut."]],
  ["MB WAY", ["pt.sibs."]],
  ["CGD", ["pt.cgd."]],
  ["Millennium", ["wit.android.bcpBankingApp", "pt.millenniumbcp.", "pt.bcp."]],
  ["Santander", ["pt.santandertotta.", "pt.santander."]],
  ["BPI", ["pt.bancobpi.", "pt.bpi."]],
  ["Novo Banco", ["pt.novobanco."]],
  ["ActivoBank", ["pt.activobank.", "com.activobank."]],
  ["Moey", ["pt.moey.", "pt.creditoagricola."]],
  ["Montepio", ["pt.montepio."]],
  ["Google Wallet", ["com.google.android.apps.walletnfcrel"]],
  ["PayPal", ["com.paypal."]],
  ["N26", ["de.number26."]],
  ["Wise", ["com.transferwise."]]
];

const norm = p => String(p || "").trim().toLowerCase();
/** The bank app's name for a package, "" for an extra package, or null when it is not a payment app. */
export function bankAppOf(pkg, extra = []) {
  const p = norm(pkg);
  if (!p) return null;
  for (const [name, prefixes] of BANK_APPS) if (prefixes.some(x => p === norm(x).replace(/\.$/, "") || p.startsWith(norm(x)))) return name;
  return (extra || []).map(norm).filter(Boolean).includes(p) ? "" : null;
}
