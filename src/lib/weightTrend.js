// Weight by trend: daily scale readings swing 1–2 kg with water and salt, so targets and analyses
// use a smoothed value (exponential moving average, 10% per day, the method of The Hacker's Diet
// and apps like Happy Scale and Libra), not the last reading.
const ALPHA = 0.1;
const DAY = 86400000;
const ms = k => Date.parse(k + "T12:00:00Z");

/** The trend weight on a day (readings on or before it), or null. { kg, last, lastDate, n } */
export function trendWeight(weights, day) {
  const list = (weights || []).filter(w => (!day || w.date <= day) && Number(w.kg) > 0).sort((a, b) => a.date.localeCompare(b.date));
  if (!list.length) return null;
  // start 60 days back at most: older readings barely count anyway
  const from = ms(list[list.length - 1].date) - 60 * DAY;
  const use = list.filter(w => ms(w.date) >= from);
  let t = Number(use[0].kg), at = ms(use[0].date);
  for (const w of use.slice(1)) {
    const gap = Math.max(1, Math.round((ms(w.date) - at) / DAY));
    const a = 1 - Math.pow(1 - ALPHA, gap); // a reading after a long gap counts more
    t += a * (Number(w.kg) - t);
    at = ms(w.date);
  }
  const last = list[list.length - 1];
  return { kg: Math.round(t * 10) / 10, last: Number(last.kg), lastDate: last.date, n: use.length };
}
