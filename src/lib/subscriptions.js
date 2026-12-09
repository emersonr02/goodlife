// Subscriptions found in the spending: the same merchant, a similar amount, at a steady
// interval (weekly, monthly or yearly). Fixed bills already in "Contas do mês" are left out.
const strip = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const KNOWN = /netflix|spotify|disney|hbo|\bmax\b|prime video|amazon prime|apple|icloud|google one|google storage|youtube|playstation|ps plus|xbox|game pass|steam|nintendo|deezer|audible|kindle|dropbox|microsoft|office 365|adobe|canva|chatgpt|openai|claude|anthropic|notion|duolingo|strava|patreon|twitch|crunchyroll|dazn|sport tv|eleven|nos tv|meo|vodafone|ginasio|fitness|solinca|holmes|gym/;

/** A stable key for a merchant: the first two meaningful words of the note. */
export function merchantKey(t) {
  const words = strip(t.note || "").replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(w => w.length >= 3 && !/\d/.test(w));
  return words.slice(0, 2).join(" ");
}

const DAY = 864e5;
const days = (a, b) => Math.round((new Date(b + "T12:00") - new Date(a + "T12:00")) / DAY);
const addDays = (d, n) => { const x = new Date(d + "T12:00"); x.setDate(x.getDate() + n); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0") };
const PERIODS = [["semanal", 7, 2, 52], ["mensal", 30.4, 5, 12], ["anual", 365, 20, 1]];

/**
 * [{ key, name, category, amount, period, perYear, last, next, count, known }] sorted by cost
 * per year. config.subsIgnored: keys the person said are not subscriptions.
 */
export function detectSubscriptions(tx, config = {}, today) {
  const fixed = new Set(((config && config.budget) || []).filter(b => b.fixed).map(b => b.cat));
  const ignored = new Set((config && config.subsIgnored) || []);
  const groups = new Map();
  for (const t of tx || []) {
    if (t.type !== "out" || fixed.has(t.category) || t.fixedAuto) continue;
    const k = merchantKey(t);
    if (!k || ignored.has(k)) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const out = [];
  for (const [key, list] of groups) {
    const ts = list.slice().sort((a, b) => a.date.localeCompare(b.date));
    const known = KNOWN.test(key) || ts.some(t => KNOWN.test(strip(t.note)));
    const amounts = ts.map(t => Number(t.amount) || 0);
    const last = ts[ts.length - 1];
    const ref = Number(last.amount) || 0;
    // similar amounts only (prices change a little: up to 15 %)
    const similar = ts.filter(t => Math.abs((Number(t.amount) || 0) - ref) <= Math.max(1, ref * 0.15));
    if (similar.length < 2) continue;
    const gaps = similar.slice(1).map((t, i) => days(similar[i].date, t.date)).filter(g => g > 0);
    if (!gaps.length) continue;
    const median = gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
    const p = PERIODS.find(([, len, tol]) => Math.abs(median - len) <= tol);
    if (!p) continue;
    const steady = gaps.filter(g => Math.abs(g - p[1]) <= p[2]).length / gaps.length;
    // monthly and weekly need three payments unless the merchant is a known subscription
    const enough = p[0] === "anual" ? similar.length >= 2 : similar.length >= 3 || (known && similar.length >= 2);
    if (steady < 0.6 || !enough) continue;
    const next = addDays(last.date, Math.round(p[1]));
    // stopped: no payment for well over one period
    if (today && days(next, today) > p[2] + 10) continue;
    const name = (last.note || key).replace(/\s+/g, " ").trim();
    out.push({ key, name: name.charAt(0).toUpperCase() + name.slice(1), category: last.category, amount: Math.round(ref * 100) / 100,
      period: p[0], perYear: Math.round(ref * p[3] * 100) / 100, last: last.date, next, count: similar.length, known, spread: Math.max(...amounts) - Math.min(...amounts) });
  }
  return out.sort((a, b) => b.perYear - a.perYear);
}

/** Renewals in the next `within` days (for Hoje). */
export function renewingSoon(subs, today, within = 2) {
  return subs.filter(s => { const d = days(today, s.next); return d >= 0 && d <= within });
}
