// IUC (Imposto Único de Circulação) estimate for a private car, with the 2025/2026 tables
// (the 2026 State Budget kept the 2025 values) and the payment calendar of Decreto-Lei
// 161/2026: in 2026 the month of the registration; in 2027 October (two instalments, July and
// October, above 500 €); from 2028 April, April + October above 100 €, April + July + October
// above 500 €. It is an estimate: the Finanças notice is what counts.

const B_CC = [[1250, 31.77], [1750, 63.74], [2500, 127.35], [Infinity, 435.84]];
// CO2 bands: [NEDC up to, WLTP up to, rate, additional from 2017]
const B_CO2 = [[120, 140, 65.15, 0], [180, 205, 97.63, 0], [250, 260, 212.04, 31.77], [Infinity, Infinity, 363.25, 63.74]];
const B_DIESEL = [[1250, 5.02], [1750, 10.07], [2500, 20.12], [Infinity, 68.85]];
const COEF = y => (y <= 2007 ? 1 : y === 2008 ? 1.05 : y === 2009 ? 1.1 : 1.15);
// Category A (first registration 1981 to June 2007): [cc up to, after 1995, 1990-1995, 1981-1989]
const A_PETROL = [[1000, 19.9, 12.55, 8.8], [1300, 39.95, 22.45, 12.55], [1750, 62.4, 34.87, 17.49], [2600, 158.31, 83.49, 36.09], [3500, 287.49, 156.54, 79.72], [Infinity, 512.33, 263.11, 120.9]];
const A_OTHER = [[1500, 19.9, 12.55, 8.8], [2000, 39.95, 22.45, 12.55], [3000, 62.4, 34.87, 17.49], [Infinity, 158.31, 83.49, 36.09]];
const A_DIESEL_ADD = [[1500, 3.14, 1.98, 1.39], [2000, 6.31, 3.55, 1.98], [3000, 9.86, 5.51, 2.76], [Infinity, 25.01, 13.19, 5.7]];

const band = (table, v) => table.find(r => v <= r[0]);
const r2 = x => Math.round(x * 100) / 100;

/**
 * car = { firstReg: "YYYY-MM", fuel: "gasolina" | "gasoleo" | "hibrido" | "gpl" | "eletrico",
 *         cc, co2, co2Std: "WLTP" | "NEDC" }
 * { category, total, parts: [{ label, amount }], exempt, note } or { error }.
 */
export function iucEstimate(car) {
  if (!car || !/^\d{4}-\d{2}$/.test(car.firstReg || "")) return { error: "Falta a data da primeira matrícula." };
  const year = Number(car.firstReg.slice(0, 4));
  const fuel = car.fuel || "gasolina";
  const cc = Number(car.cc) || 0;
  if (fuel === "eletrico") return { category: car.firstReg >= "2007-07" ? "B" : "A", total: 0, parts: [], exempt: true, note: "Os carros 100 % elétricos estão isentos de IUC." };
  if (!cc) return { error: "Falta a cilindrada (cm³)." };
  if (car.firstReg >= "2007-07") {
    const co2 = Number(car.co2) || 0;
    if (!co2) return { error: "Faltam as emissões de CO2 (g/km), no certificado de matrícula." };
    const wltp = (car.co2Std || "WLTP") === "WLTP";
    const c = B_CO2.find(r => co2 <= (wltp ? r[1] : r[0]));
    const coef = COEF(year);
    const ccRate = band(B_CC, cc)[1];
    const add = year >= 2017 ? c[3] : 0;
    const parts = [
      { label: "Cilindrada (" + cc + " cm³)", amount: r2(ccRate * coef) },
      { label: "CO2 (" + co2 + " g/km " + (wltp ? "WLTP" : "NEDC") + ")", amount: r2(c[2] * coef) }
    ];
    if (add) parts.push({ label: "Adicional de CO2 (matrícula desde 2017)", amount: r2(add * coef) });
    if (fuel === "gasoleo") parts.push({ label: "Adicional de gasóleo", amount: band(B_DIESEL, cc)[1] });
    // the coefficient applies to the sum, rounded once (the diesel additional is not multiplied)
    const total = r2((ccRate + c[2] + add) * coef + (fuel === "gasoleo" ? band(B_DIESEL, cc)[1] : 0));
    return { category: "B", total, parts, coef, exempt: false, note: "Coeficiente do ano da matrícula: " + String(coef).replace(".", ",") + "." };
  }
  if (year < 1981) return { category: "A", total: 0, parts: [], exempt: true, note: "Carros matriculados antes de 1981 estão isentos de IUC." };
  const col = year > 1995 ? 1 : year >= 1990 ? 2 : 3;
  const base = band(fuel === "gasolina" || fuel === "hibrido" ? A_PETROL : A_OTHER, cc)[col];
  const parts = [{ label: "Taxa da categoria A (" + cc + " cm³)", amount: base }];
  if (fuel === "gasoleo") parts.push({ label: "Adicional de gasóleo", amount: band(A_DIESEL_ADD, cc)[col] });
  return { category: "A", total: r2(parts.reduce((a, p) => a + p.amount, 0)), parts, exempt: false, note: "" };
}

/** When the IUC of `year` is paid: [{ month (1-12), amount, deadline "YYYY-MM-DD" }]. */
export function iucSchedule(total, year, regMonth) {
  const last = m => { const d = new Date(year, m, 0); return year + "-" + String(m).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
  const split = ms => ms.map((m, i) => ({ month: m, amount: i < ms.length - 1 ? r2(total / ms.length) : r2(total - r2(total / ms.length) * (ms.length - 1)), deadline: last(m) }));
  if (!(total > 0)) return [];
  if (year <= 2026) return split([Number(regMonth) || 1]);
  if (year === 2027) return split(total <= 500 ? [10] : [7, 10]);
  return split(total <= 100 ? [4] : total <= 500 ? [4, 10] : [4, 7, 10]);
}
