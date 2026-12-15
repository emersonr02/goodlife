// Keeps a daily summary of screen time in the account: { date, minutes, apps: top 12 }.
// Only days that changed are written.
export async function saveScreenDays(d, days) {
  for (const day of days || []) {
    const apps = (day.apps || []).slice().sort((a, b) => b.minutes - a.minutes);
    const minutes = apps.reduce((a, x) => a + (Number(x.minutes) || 0), 0);
    if (!minutes) continue;
    const old = (d.screen || []).find(x => x.id === day.date);
    if (old && old.minutes === minutes) continue;
    await d.save("screen/" + day.date, { date: day.date, minutes, apps: apps.slice(0, 12).map(a => ({ package: a.package, label: a.label, minutes: a.minutes })) });
  }
}

/** Average minutes per day and the apps with most time, for a list of saved days. */
export function screenSummary(list) {
  const days = (list || []).filter(x => x.minutes > 0);
  if (!days.length) return null;
  const per = new Map();
  for (const x of days) for (const a of x.apps || []) per.set(a.label, (per.get(a.label) || 0) + (Number(a.minutes) || 0));
  return {
    days: days.length,
    avg: Math.round(days.reduce((a, x) => a + x.minutes, 0) / days.length),
    top: [...per.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([label, minutes]) => ({ label, minutes }))
  };
}
