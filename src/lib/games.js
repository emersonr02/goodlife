// Game time: Steam keeps a daily snapshot of the total minutes per game (the difference between
// two days is what was played), League of Legends keeps one record per match.
import { call } from "../data/ai.js";
import { dayKey, shiftDay, todayKey } from "./dates.js";

/** The local day a match started on (not the UTC day: a match at 00:30 in summer is that day). */
export const lolDay = start => dayKey(new Date(start));

/** Fetches from the bridge and saves: a Steam snapshot for today and the new LoL matches. */
export async function syncGames(d) {
  const lolKnown = d.games.filter(g => g.kind === "lol").map(g => g.matchId);
  const lastLol = d.games.filter(g => g.kind === "lol").reduce((a, g) => Math.max(a, g.start || 0), 0);
  const since = lastLol ? Math.floor(lastLol / 1000) - 3600 : Math.floor(Date.now() / 1000) - 60 * 86400;
  const r = await call({ since, known: lolKnown.slice(-200) }, "/games");
  const tk = todayKey();
  if (r.steam && r.steam.games && r.steam.games.length) {
    const games = Object.fromEntries(r.steam.games.map(g => [g.appid, { name: g.name, forever: g.forever }]));
    await d.save("games/steam-" + tk, { kind: "steam", date: tk, games });
  }
  for (const m of (r.lol && r.lol.matches) || []) {
    const date = lolDay(m.start);
    await d.save("games/lol-" + m.id, { kind: "lol", date, matchId: m.id, start: m.start, minutes: Math.round(m.seconds / 60), champion: m.champion, win: m.win, kills: m.kills, deaths: m.deaths, assists: m.assists, queue: m.queue, mode: m.mode });
  }
  return { steam: r.steam || {}, lol: r.lol || {} };
}

/**
 * Minutes per game between two days (from..to, inclusive), from the snapshots: the total at the
 * last snapshot up to `to` minus the total at the last snapshot before `from`.
 * Returns [{ name, minutes, source }] with LoL matches added as one game.
 */
export function playedBetween(list, from, to) {
  const snaps = list.filter(g => g.kind === "steam").sort((a, b) => a.date.localeCompare(b.date));
  const before = [...snaps].reverse().find(s => s.date < from);
  const end = [...snaps].reverse().find(s => s.date <= to && s.date >= from);
  const out = new Map();
  if (end && before) {
    for (const [id, g] of Object.entries(end.games || {})) {
      const prev = (before.games || {})[id];
      const diff = (Number(g.forever) || 0) - (prev ? Number(prev.forever) || 0 : 0);
      if (diff > 0) out.set("steam:" + id, { name: g.name, minutes: diff, source: "steam" });
    }
  }
  const lol = list.filter(g => g.kind === "lol" && g.date >= from && g.date <= to);
  if (lol.length) out.set("lol", { name: "League of Legends", minutes: lol.reduce((a, m) => a + (m.minutes || 0), 0), source: "lol", matches: lol.length, wins: lol.filter(m => m.win).length });
  return [...out.values()].sort((a, b) => b.minutes - a.minutes);
}

/** This week (Monday to today) and the previous one. */
export function weekWindows(today = todayKey()) {
  const wd = (new Date(today + "T12:00").getDay() + 6) % 7;
  const mon = shiftDay(today, -wd);
  return { now: [mon, today], prev: [shiftDay(mon, -7), shiftDay(mon, -1)] };
}

/** Steam needs two snapshots to show time played: a baseline is taken on the first sync. */
export const hasSteamBaseline = list => list.filter(g => g.kind === "steam").length >= 2;
