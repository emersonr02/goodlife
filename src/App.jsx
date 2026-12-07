import { useEffect, useState } from "react";
import { DataProvider, useData } from "./data/DataContext.jsx";
import { QuickAdd } from "./views/QuickAdd.jsx";
import { Setup } from "./views/Setup.jsx";
import { Today } from "./views/Today.jsx";
import { Week } from "./views/Week.jsx";
import { Consistency } from "./views/Consistency.jsx";
import { Finance } from "./views/Finance.jsx";
import { Health } from "./views/Health.jsx";
import { Nutrition } from "./views/Nutrition.jsx";
import { Tasks } from "./views/Tasks.jsx";
import { Library } from "./views/Library.jsx";
import { Goals } from "./views/Goals.jsx";
import { Year } from "./views/Year.jsx";
import { RoutineView } from "./views/Routine.jsx";
import { Settings } from "./views/Settings.jsx";
import { More } from "./views/More.jsx";
import { syncNotifications } from "./native/notifications.js";

/* Every screen, its hash and where it shows in the navigation. */
export const SCREENS = [
  { id: "hoje", label: "Hoje", icon: "today", main: true, C: Today },
  { id: "financas", label: "Finanças", icon: "money", main: true, C: Finance },
  { id: "nutricao", label: "Nutrição", icon: "food", main: true, C: Nutrition },
  { id: "saude", label: "Treino e saúde", short: "Saúde", icon: "health", main: true, C: Health },
  { id: "tarefas", label: "Tarefas", icon: "tasks", C: Tasks },
  { id: "semana", label: "Revisão da semana", short: "Semana", icon: "week", C: Week },
  { id: "consistencia", label: "Consistência", icon: "grid", C: Consistency },
  { id: "metas", label: "Metas", icon: "goal", C: Goals },
  { id: "ano", label: "Ano em resumo", icon: "year", C: Year },
  { id: "biblioteca", label: "Biblioteca", icon: "book", C: Library },
  { id: "rotina", label: "Rotina", icon: "clock", C: RoutineView },
  { id: "ajustes", label: "Ajustes", icon: "gear", C: Settings },
  { id: "mais", label: "Mais", icon: "more", C: More, hidden: true }
];

function readHash() {
  const h = (location.hash || "").replace("#", "");
  return SCREENS.some(s => s.id === h) ? h : "hoje";
}

export function navigate(id) {
  if (location.hash !== "#" + id) location.hash = id;
}

export function Icon({ name }) {
  const p = {
    today: "M4 7h16M4 7v12h16V7M4 7l2-3h12l2 3M9 12h6",
    money: "M3 7h18v10H3zM7 12h.01M17 12h.01M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5",
    food: "M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-3 4-3 7h3v11",
    health: "M3 12h4l2-5 4 10 2-5h6",
    tasks: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
    week: "M4 5h16v15H4zM4 9h16M8 3v4M16 3v4",
    grid: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    goal: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01",
    year: "M4 20V10M9 20V4M14 20v-7M19 20V8",
    book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 5v16",
    clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
    gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-1-1-2h-4l-1 2-2 1-2-1-2 4 2 1v2l-2 1 2 4 2-1 2 1 1 2h4l1-2 2-1 2 1 2-4-2-1z",
    more: "M5 12h.01M12 12h.01M19 12h.01",
    plus: "M12 5v14M5 12h14",
    water: "M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z",
    scale: "M4 20h16l-2-12H6zM9 8a3 3 0 0 1 6 0M12 12l2-2",
    moon: "M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"
  }[name] || "";
  return <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={p} /></svg>;
}

function Shell({ onSignOut, account }) {
  const data = useData();
  useEffect(() => {
    if (!data.config) return;
    const t = setTimeout(() => { syncNotifications(data.config, data.tasks).catch(() => {}) }, 1500);
    return () => clearTimeout(t);
  }, [data.config, data.tasks]);
  const [screen, setScreen] = useState(readHash);
  const [quick, setQuick] = useState(null);
  useEffect(() => {
    const on = () => { setScreen(readHash()); window.scrollTo(0, 0) };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const needsSetup = data.loaded && data.config === null;
  const current = SCREENS.find(s => s.id === screen) || SCREENS[0];
  const Screen = current.C;
  const mainIds = SCREENS.filter(s => s.main).map(s => s.id);
  const activeTab = mainIds.includes(screen) ? screen : "mais";

  return (
    <div className="shell">
      <header className="top">
        <div className="top-inner">
          <a className="brand" href="#hoje"><img src={import.meta.env.BASE_URL + "icon-192.png"} alt="" width="26" height="26" />GoodLife</a>
          <nav className="tabs" aria-label="Secções">
            {SCREENS.filter(s => !s.hidden).map(s => (
              <a key={s.id} href={"#" + s.id} aria-current={screen === s.id ? "page" : undefined}>{s.short || s.label}</a>
            ))}
          </nav>
          {account && account.testMode && <span className="pill warn small">Modo de teste</span>}
          {data.offline && data.loaded && <span className="pill warn small" title="Os registos ficam guardados e sincronizam quando voltar a rede">Sem rede</span>}
        </div>
      </header>
      <main>
        {!data.loaded && data.config === undefined ? <p className="empty">A carregar os teus dados…</p>
          : needsSetup ? <Setup /> : <Screen onQuick={setQuick} onSignOut={onSignOut} account={account} />}
      </main>
      {!needsSetup && (
        <>
          <button className="fab" aria-label="Registar" onClick={() => setQuick("menu")}><Icon name="plus" /></button>
          <nav className="bottomnav" aria-label="Navegação">
            {SCREENS.filter(s => s.main).map(s => (
              <a key={s.id} href={"#" + s.id} aria-current={activeTab === s.id ? "page" : undefined}><Icon name={s.icon} /><span>{s.short || s.label}</span></a>
            ))}
            <a href="#mais" aria-current={activeTab === "mais" ? "page" : undefined}><Icon name="more" /><span>Mais</span></a>
          </nav>
          <QuickAdd mode={quick} setMode={setQuick} />
        </>
      )}
    </div>
  );
}

export function App({ db, user, onSignOut, account }) {
  return <DataProvider db={db} user={user}><Shell onSignOut={onSignOut} account={account} /></DataProvider>;
}
