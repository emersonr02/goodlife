import { Suspense, lazy, useEffect, useRef, useState } from "react";
import BrandMark from "./ui/BrandMark.jsx";
import { guardAvailable, guardStatus, pushRules, usageDays } from "./native/screenGuard.js";
import { saveScreenDays } from "./lib/screenSync.js";
import { DataProvider, useData } from "./data/DataContext.jsx";
import { QuickAdd } from "./views/QuickAdd.jsx";
import { Welcome } from "./views/Setup.jsx";
import { Today } from "./views/Today.jsx";
import { Loading } from "./ui/Loading.jsx";
import { TestModeBar } from "./ui/TestModeBar.jsx";
import { PageHead } from "./ui/kit.jsx";
import { SetupFlow, SECTIONS } from "./views/setup/SetupFlow.jsx";
import { syncNotifications } from "./native/notifications.js";
import { Ico } from "./ui/icons.jsx";
import { autoSync } from "./data/calendarSources.js";
import { dueDirectDebits } from "./lib/bills.js";
import { dueSalary } from "./lib/accounts.js";
import { todayKey } from "./lib/dates.js";
import { billAtRate, foreignOf, rateFor, refreshEstimates } from "./lib/fx.js";
import { autoHealth } from "./native/health.js";
import { updateWidget } from "./native/widget.js";
import { collectPayments, setExtraBankApps } from "./native/bankWatch.js";
import { publishFeed } from "./data/calendarFeed.js";
import { onNotificationAction } from "./native/bridge.js";
import { handleNotificationAction } from "./native/notifActions.js";
import { useToast } from "./ui/Toast.jsx";
import { autoCoach } from "./lib/coachRun.js";
import { autoBackup } from "./native/autoBackup.js";
import { applyPendingUpdate, applyUpdateNow, checkForUpdate, markAppReady } from "./native/liveUpdate.js";

// Screens load when they are first opened (Hoje and "+ Registrar" come with the app).
const lazyView = (load, name) => lazy(() => load().then(m => ({ default: m[name] })));
const Finance = lazyView(() => import("./views/Finance.jsx"), "Finance");
const Nutrition = lazyView(() => import("./views/Nutrition.jsx"), "Nutrition");
const RoutineView = lazyView(() => import("./views/Routine.jsx"), "RoutineView");
const Health = lazyView(() => import("./views/Health.jsx"), "Health");
const Agenda = lazyView(() => import("./views/Agenda.jsx"), "Agenda");
const Tasks = lazyView(() => import("./views/Tasks.jsx"), "Tasks");
const Goals = lazyView(() => import("./views/Goals.jsx"), "Goals");
const Deadlines = lazyView(() => import("./views/Deadlines.jsx"), "Deadlines");
const Life = lazyView(() => import("./views/Life.jsx"), "Life");
const ScreenTime = lazyView(() => import("./views/ScreenTime.jsx"), "ScreenTime");
const Games = lazyView(() => import("./views/Games.jsx"), "Games");
const Study = lazyView(() => import("./views/Study.jsx"), "Study");
const Languages = lazyView(() => import("./views/Languages.jsx"), "Languages");
const Library = lazyView(() => import("./views/Library.jsx"), "Library");
const Review = lazyView(() => import("./views/Review.jsx"), "Review");
const Settings = lazyView(() => import("./views/Settings.jsx"), "Settings");
const GuidedSetup = lazyView(() => import("./views/Settings.jsx"), "GuidedSetup");
const More = lazyView(() => import("./views/More.jsx"), "More");
const WorkoutMode = lazyView(() => import("./views/workout/WorkoutMode.jsx"), "WorkoutMode");
const CloseDay = lazyView(() => import("./views/CloseDay.jsx"), "CloseDay");

/* Every screen, its hash and where it shows in the navigation. */
export const SCREENS = [
  { id: "hoje", label: "Hoje", icon: "today", main: true, C: Today },
  { id: "financas", label: "Dinheiro", icon: "money", main: true, C: Finance },
  { id: "nutricao", label: "Comida", icon: "food", main: true, C: Nutrition },
  { id: "rotina", label: "Rotina", icon: "routine", main: true, C: RoutineView },
  { id: "saude", label: "Treino", icon: "training", group: "Planejar", C: Health },
  { id: "agenda", label: "Agenda", icon: "calendar", group: "Planejar", C: Agenda },
  { id: "tarefas", label: "Tarefas", icon: "tasks", group: "Planejar", C: Tasks },
  { id: "metas", label: "Metas", icon: "goals", group: "Planejar", C: Goals },
  { id: "prazos", label: "Prazos", icon: "deadline", group: "Planejar", C: Deadlines },
  { id: "vida", label: "Vida", icon: "habits", group: "Planejar", C: Life },
  { id: "tela", label: "Tempo de tela", icon: "phone", group: "Planejar", C: ScreenTime },
  { id: "jogos", label: "Jogos", icon: "games", group: "Planejar", C: Games },
  { id: "estudos", label: "Estudos", icon: "study", group: "Aprender", C: Study },
  { id: "idiomas", label: "Idiomas", icon: "language", group: "Aprender", C: Languages },
  { id: "biblioteca", label: "Biblioteca", icon: "library", group: "Aprender", C: Library },
  { id: "rever", label: "Revisar", icon: "timeline", group: "Revisar", C: () => <Review /> },
  { id: "ajustes", label: "Ajustes", icon: "settings", group: "Revisar", C: Settings },
  // the four ways of looking back now live in Rever; their old links open the right tab
  { id: "semana", label: "Revisar", icon: "timeline", hidden: true, C: () => <Review initial="semana" /> },
  { id: "relatorio", label: "Revisar", icon: "timeline", hidden: true, C: () => <Review initial="relatorio" /> },
  { id: "consistencia", label: "Revisar", icon: "timeline", hidden: true, C: () => <Review initial="consistencia" /> },
  { id: "ano", label: "Revisar", icon: "timeline", hidden: true, C: () => <Review initial="ano" /> },
  { id: "refazer", label: "Refazer com perguntas", icon: "sparkles", hidden: true, C: () => <><PageHead title="Refazer com perguntas" /><GuidedSetup /></> },
  { id: "mais", label: "Mais", icon: "more", C: More, hidden: true }
];
const OVERLAYS = ["configurar", "treinar", "fechar"];
const REVIEW_IDS = ["rever", "semana", "relatorio", "consistencia", "ano"];

function readHash() {
  const raw = (location.hash || "").replace("#", "");
  const [h, arg] = raw.split("/");
  if (OVERLAYS.includes(h)) return { id: h, arg: arg || "" };
  return { id: SCREENS.some(s => s.id === h) ? h : "hoje", arg: arg || "" };
}

export function navigate(id) {
  if (location.hash !== "#" + id) location.hash = id;
}

/** Kept for older screens that still ask for an icon by name. */
export function Icon({ name }) {
  const map = { health: "training", tasks: "tasks", week: "week", grid: "grid", goal: "goals", year: "year", book: "library", clock: "routine", gear: "settings", scale: "weight", moon: "sleep" };
  return <Ico name={map[name] || name} />;
}

function Shell({ onSignOut, account }) {
  const data = useData();
  useEffect(() => {
    if (!data.config) return;
    const t = setTimeout(() => { syncNotifications(data.config, data.tasks, data.routine, data.events, data.workouts, data.deadlines, data).catch(() => {}) }, 1500);
    return () => clearTimeout(t);
  }, [data.config, data.tasks, data.routine, data.events, data.workouts, data.deadlines, data.foodLog, data.tx, data.closures]);
  // The phone's calendar is refreshed when the app opens and whenever it comes back to the front.
  const dataRef = useRef(data);
  dataRef.current = data;
  useEffect(() => { if (data.synced) { autoSync(data); autoHealth(data); collectPayments(data.tx, (data.config && data.config.bankExtraPkgs) || []); setExtraBankApps((data.config && data.config.bankExtraPkgs) || []) } }, [data.synced]);
  // Buttons pressed on notifications ("Paguei", "Gastei…") are handled once the data is in.
  const shellToast = useToast();
  useEffect(() => {
    if (!data.ready || !data.config) return; // offline too: the answer is saved and sent later
    return onNotificationAction(async a => {
      try { const msg = await handleNotificationAction(dataRef.current, a); if (msg) shellToast(msg) } catch (_) { shellToast("Não foi possível salvar a resposta da notificação.") }
    });
  }, [data.ready, !!data.config]);
  // Screen time: the guard follows the saved rules, and the last days of use are kept in the account.
  useEffect(() => {
    if (!data.synced || !guardAvailable()) return;
    pushRules((data.config && data.config.screen) || {});
    guardStatus().then(s => { if (s.usage) usageDays(7).then(ds => saveScreenDays(dataRef.current, ds)).catch(() => {}) });
  }, [data.synced, data.config && data.config.screen]);
  // This version started fine; then look for a newer one (also when the app comes back).
  useEffect(() => {
    markAppReady();
    applyPendingUpdate();
    let off = () => {};
    const check = async () => { autoHealth(dataRef.current); const v = await checkForUpdate(); if (v) shellToast("Versão nova da Avida baixada. Entra ao reabrir o app.", { label: "Atualizar já", run: applyUpdateNow }) };
    check();
    import("@capacitor/app").then(m => m.App.addListener("resume", check)).then(h => { off = () => h.remove() }).catch(() => {});
    return () => off();
  }, []);
  // Direct debits whose day has come are recorded once (fixed ids, so never twice).
  useEffect(() => {
    if (!data.synced || !data.config) return;
    // the salary, when set to be written on its own on the pay day (a fixed id: written once)
    const salary = dueSalary(data.config, data.tx);
    if (salary) data.save("transactions/" + salary[0], { ...salary[1], createdAt: new Date().toISOString() }, { quiet: true });
    const due = dueDirectDebits(data.config, data.tx, data.debts);
    due.forEach(async ([id, tx]) => {
      // a debit in another currency is recorded at the rate of its day
      const line = (data.config.budget || []).find(b => b.cat === tx.category);
      const { bill, note } = await billAtRate({ cat: tx.category, amount: tx.amount, line }, tx.date);
      data.save("transactions/" + id, { ...tx, amount: bill.amount, note: note ? tx.note + ", " + note : tx.note, createdAt: new Date().toISOString() }, { quiet: true });
    });
  }, [data.synced, data.config, data.tx.length]);
  // Nutri and Personal: the weekly (from Monday) and monthly (first week) reviews run by themselves
  useEffect(() => { if (data.synced) { const t = setTimeout(() => autoCoach(dataRef.current), 4000); return () => clearTimeout(t) } }, [data.synced]);
  // a full copy to Documents/Avida once a week (only with the data loaded from the server)
  useEffect(() => { if (data.synced) { const t = setTimeout(() => autoBackup(dataRef.current.db), 8000); return () => clearTimeout(t) } }, [data.synced]);
  // the watch keeps counting: read it again every 15 minutes while the app is open
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") autoHealth(dataRef.current) }, 15 * 60000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const on = () => { if (document.visibilityState === "visible") { autoSync(dataRef.current); autoHealth(dataRef.current); dataRef.current.synced && collectPayments(dataRef.current.tx, (dataRef.current.config && dataRef.current.config.bankExtraPkgs) || []) } };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  const [route, setRoute] = useState(readHash);
  const [quick, setQuick] = useState(null);
  // "+ Gasto" on the home-screen widget opens the expense pad
  useEffect(() => {
    const on = e => setQuick(e.detail || "menu");
    window.addEventListener("goodlife-quick", on);
    return () => window.removeEventListener("goodlife-quick", on);
  }, []);
  // the calendar link follows the routine, payments, tasks and commitments (a few seconds after a change)
  useEffect(() => {
    if (!data.synced || !data.config || !data.config.feedToken) return;
    const t = setTimeout(() => publishFeed(dataRef.current), 4000);
    return () => clearTimeout(t);
  }, [data.synced, data.config, data.routine, data.tasks, data.events]);
  // bills in another currency: the euro estimate follows the exchange rate (checked once a day)
  useEffect(() => {
    if (!data.synced || !data.config) return;
    const cur = [...new Set((data.config.budget || []).map(foreignOf).filter(Boolean).map(f => f.currency))];
    if (!cur.length) return;
    (async () => {
      const rates = {};
      for (const c of cur) { const r = await rateFor(c, todayKey()); if (r && r.live) rates[c] = r }
      const nb = refreshEstimates(dataRef.current.config.budget, rates);
      if (nb) dataRef.current.patch("config/main", { budget: nb });
    })();
  }, [data.synced, !!data.config]);
  // the widget shows today's allowance and the next thing on the plan
  useEffect(() => { updateWidget(data) }, [data.ready, data.tx, data.config, data.routine, data.events, data.workouts]);
  const [lastScreen, setLastScreen] = useState("hoje");
  const firstRun = useRef(null);
  useEffect(() => {
    const on = () => { const r = readHash(); setRoute(r); if (!OVERLAYS.includes(r.id)) { setLastScreen(r.id); window.scrollTo(0, 0) } };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const needsSetup = data.loaded && data.config === null;
  const overlay = OVERLAYS.includes(route.id) ? route.id : null;
  const screenId = overlay ? lastScreen : route.id;
  const current = SCREENS.find(s => s.id === screenId) || SCREENS[0];
  const Screen = current.C;
  const mainIds = SCREENS.filter(s => s.main).map(s => s.id);
  const activeTab = mainIds.includes(screenId) ? screenId : "mais";
  const closeOverlay = () => navigate(lastScreen || "hoje");

  const sections = route.id === "configurar" && route.arg ? route.arg.split(",").filter(x => SECTIONS.some(s => s[0] === x)) : null;
  const left = SCREENS.filter(s => s.main);
  // The setup stays mounted at the same place while its own save turns a new account into a
  // configured one, so it can show its closing screen instead of starting again.
  if (route.id === "configurar" && firstRun.current === null) firstRun.current = needsSetup;
  if (route.id !== "configurar") firstRun.current = null;
  const setup = route.id === "configurar" && <SetupFlow key="setup" first={!!firstRun.current} sections={firstRun.current ? null : sections} fresh={!!(route.arg && route.arg.split(",").includes("zero"))} onClose={firstRun.current ? () => navigate("hoje") : closeOverlay} />;

  if (needsSetup || (firstRun.current && route.id === "configurar")) {
    return <>{route.id === "configurar" ? null : <Welcome onStart={() => navigate("configurar")} account={account} onSignOut={onSignOut} />}{setup}</>;
  }

  return (
    <>
    <div className="shell">
      <header className="top">
        <div className="top-inner">
          <a className="brand" href="#hoje"><BrandMark />avida</a>
          {data.offline && data.loaded && <span className="pill warn" title="Os registros ficam salvos e sincronizam quando voltar a rede">Sem rede</span>}
          <a className="top-btn mobile-only top-more" href="#mais"><Ico name="menu" /><span>Mais</span></a>
        </div>
      </header>
      <div className="layout">
        <nav className="sidenav" aria-label="Seções">
          <button type="button" className="btn primary log-btn" onClick={() => setQuick("menu")}><Ico name="plus" size={20} />Registrar</button>
          {SCREENS.filter(s => !s.hidden).map((s, k, all) => (
            <span key={s.id} style={{ display: "contents" }}>
              {s.group && s.group !== (all[k - 1] && all[k - 1].group) && <span className="nav-group">{s.group === "Revisar" ? "" : s.group}</span>}
              <a href={"#" + s.id} aria-current={screenId === s.id || (s.id === "rever" && REVIEW_IDS.includes(screenId)) ? "page" : undefined}><Ico name={s.icon} size={20} />{s.label}</a>
            </span>
          ))}
        </nav>
        <main>
          <TestModeBar account={account} />
          {!data.loaded && data.config === undefined ? <Loading />
            : <Suspense fallback={<p className="empty" role="status">Abrindo…</p>}><Screen onQuick={setQuick} onSignOut={onSignOut} account={account} /></Suspense>}
        </main>
      </div>
      <nav className="bottomnav" aria-label="Navegação">
        {left.slice(0, 2).map(s => <a key={s.id} href={"#" + s.id} aria-current={activeTab === s.id ? "page" : undefined}><Ico name={s.icon} /><span>{s.short || s.label}</span></a>)}
        <button type="button" className="navplus" onClick={() => setQuick("menu")} aria-label="Registrar"><span className="plusdisc"><Ico name="plus" /></span></button>
        {left.slice(2).map(s => <a key={s.id} href={"#" + s.id} aria-current={activeTab === s.id ? "page" : undefined}><Ico name={s.icon} /><span>{s.short || s.label}</span></a>)}
      </nav>
      <QuickAdd mode={quick} setMode={setQuick} />
      <Suspense fallback={null}>
        {overlay === "treinar" && <WorkoutMode arg={route.arg} onClose={closeOverlay} />}
        {overlay === "fechar" && <CloseDay onClose={closeOverlay} />}
      </Suspense>
    </div>
    {setup}
    </>
  );
}

export function App({ db, user, onSignOut, account }) {
  return <DataProvider db={db} user={user}><Shell onSignOut={onSignOut} account={account} /></DataProvider>;
}
