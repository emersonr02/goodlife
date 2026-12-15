import { useEffect, useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Bar, Card, Empty, PageHead, Tile } from "../ui/kit.jsx";
import { aiConfigured } from "../data/ai.js";
import { hasSteamBaseline, playedBetween, syncGames, weekWindows } from "../lib/games.js";
import { todayKey } from "../lib/dates.js";

const hm = m => (m >= 60 ? Math.floor(m / 60) + " h " + String(Math.round(m % 60)).padStart(2, "0") : Math.round(m) + " min");
const ERR = {
  "steam-key": "A Steam recusou a chave: confirme STEAM_API_KEY na Cloudflare.",
  "steam-private": "A Steam não devolveu jogos: coloque os detalhes dos jogos públicos no seu perfil.",
  "riot-key": "A Riot recusou a chave: a de desenvolvimento expira a cada 24 h. Atualize RIOT_API_KEY.",
  "riot-id": "A Riot não encontrou o seu Riot ID: confirme RIOT_ID (Nome#TAG) e RIOT_REGION.",
  "riot-limit": "Limite de pedidos da Riot: o resto chega na próxima vez."
};

export function Games() {
  const d = useData();
  const toast = useToast();
  const [state, setState] = useState({ busy: false, steam: null, lol: null, err: "" });
  const tk = todayKey();
  const w = weekWindows(tk);
  const week = useMemo(() => playedBetween(d.games, w.now[0], w.now[1]), [d.games, tk]);
  const prev = useMemo(() => playedBetween(d.games, w.prev[0], w.prev[1]), [d.games, tk]);
  const total = week.reduce((a, g) => a + g.minutes, 0), prevTotal = prev.reduce((a, g) => a + g.minutes, 0);
  const lol = d.games.filter(g => g.kind === "lol").sort((a, b) => b.start - a.start);
  const lolWeek = week.find(g => g.source === "lol");

  async function sync(silent) {
    setState(s => ({ ...s, busy: true, err: "" }));
    try {
      const r = await syncGames(d);
      try { localStorage.setItem("avida-games-sync", String(Date.now())) } catch (_) { }
      setState({ busy: false, steam: r.steam, lol: r.lol, err: "" });
      if (!silent) toast("Jogos atualizados.");
    } catch (e) { setState(s => ({ ...s, busy: false, err: "Não deu para ler os jogos agora." })) }
  }
  useEffect(() => {
    if (!aiConfigured()) return;
    const last = Number(localStorage.getItem("avida-games-sync") || 0);
    if (Date.now() - last > 3600000) sync(true);
  }, []);

  if (!aiConfigured()) return <><PageHead title="Jogos" /><Empty>Os jogos passam pela mesma ponte da IA. Ligue primeiro em Ajustes.</Empty></>;
  const notSet = state.steam && state.lol && !state.steam.configured && !state.lol.configured;
  return (
    <>
      <PageHead title="Jogos"><button type="button" className="btn small" disabled={state.busy} onClick={() => sync(false)}>{state.busy ? "Lendo…" : "Atualizar"}</button></PageHead>
      {notSet && <Empty>Ainda não há chaves da Steam nem da Riot na ponte. Siga o guia das chaves e coloque-as na Cloudflare.</Empty>}
      {[state.steam, state.lol].filter(x => x && x.error).map((x, i) => <p key={i} className="muted small" style={{ margin: 0 }}>{ERR[x.error] || "Erro: " + x.error}</p>)}
      {state.err && <p className="muted small" style={{ margin: 0 }}>{state.err}</p>}
      <div className="tiles">
        <Tile label="Esta semana" value={hm(total)} sub={prevTotal ? (total >= prevTotal ? "+" : "−") + hm(Math.abs(total - prevTotal)) + " que a anterior" : null} />
        {lolWeek && <Tile label="Partidas de LoL" value={lolWeek.matches} sub={lolWeek.wins + " vitórias"} />}
      </div>
      <Card title="Por jogo, esta semana">
        {week.length ? week.map(g => <Bar key={g.name} label={g.name} right={hm(g.minutes)} value={g.minutes} max={week[0].minutes} tone="accent" />)
          : <p className="muted small" style={{ margin: 0 }}>{!hasSteamBaseline(d.games) && d.games.some(g => g.kind === "steam") ? "A Steam só dá o total de sempre: a partir de amanhã, a Avida mostra o que jogou em cada dia." : "Sem jogo registrado esta semana."}</p>}
      </Card>
      {lol.length > 0 && (
        <Card title="Últimas partidas de LoL">
          <ul className="hb-list">
            {lol.slice(0, 10).map(m => (
              <li key={m.id}>
                <span className={"jr-dot"} data-e={m.win ? 5 : 1}>{m.win ? "V" : "D"}</span>
                <span className="main"><b>{m.champion}</b><span className="muted small">{new Date(m.start).toLocaleDateString("pt-PT", { day: "numeric", month: "short" })}, {m.minutes} min, {m.kills}/{m.deaths}/{m.assists}</span></span>
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="muted small">A Steam dá o total jogado em cada jogo; a Avida salva uma vez por dia e a diferença entre dias é o tempo jogado. O LoL vem partida a partida.</p>
    </>
  );
}
