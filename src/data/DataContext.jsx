import { createContext, useContext, useEffect, useMemo, useState, useRef } from "react";
import { COLLECTION_KEYS } from "./collections.js";
import { oddValue } from "../lib/sanity.js";
import { studyEvents } from "../lib/study.js";
import { useToast } from "../ui/Toast.jsx";

const DataContext = createContext(null);
export const useData = () => useContext(DataContext);

const yearsAgoKey = n => (new Date().getFullYear() - n) + "-01-01";
function daysAgoKey(n) {
  const d = new Date(); d.setDate(d.getDate() - n);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

export function errorText(e) {
  const code = e && e.code;
  if (code === "quota_exceeded") return "A base de dados está cheia. Apague registros antigos.";
  if (code === "invalid_argument") return "Não foi possível salvar: sem permissão ou dados inválidos.";
  if (code === "resource_exhausted") return "Muitas alterações seguidas. Aguarde alguns segundos.";
  return "Não foi possível salvar. Verifique a conexão e tente de novo.";
}

const docsOf = s => s.docs.map(d => ({ id: d.id, ...d.data() }));

/**
 * Subscribes once to everything the app shows and exposes it with small write helpers.
 * A person's data is small (hundreds to a few thousand documents), so live listeners
 * on the recent window are cheaper and simpler than per-screen queries.
 *
 * loaded: the server confirmed the settings. ready: every collection answered (maybe from cache).
 * synced: both, and nothing refused. Anything that writes on its own waits for `synced`, or it
 * would decide from half the data (e.g. put a watch night over one typed by hand).
 */
export function DataProvider({ db, user, children }) {
  const toast = useToast();
  const [state, setState] = useState({
    config: undefined, routine: undefined,
    tx: [], weights: [], sleep: [], workouts: [], media: [], wishlist: [], reviews: [],
    tasks: [], debts: [], foodLog: [], foods: [], goals: [], water: [], events: [], closures: [], steps: [], subjects: [], studyItems: [], cards: [], langSessions: [],
    recipes: [], savedMeals: [], leftovers: [], deadlines: [], funds: [], habits: [], habitLogs: [], people: [], projects: [], journal: [], screen: [], games: [],
    loaded: false, offline: false, ready: false, loadError: ""
  });

  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const unsubs = [];
    // `ready` turns true once every listener has answered once (or failed), so screens that
    // read several collections at mount (the guided setup) never start from half the data.
    const KEYS = ["config", "routine", ...COLLECTION_KEYS.map(([k]) => k)];
    const heard = new Set();
    const hear = key => { heard.add(key); return heard.size >= KEYS.length };
    const put = (key, value) => { const all = hear(key); setState(s => ({ ...s, [key]: value, ready: s.ready || all })) };
    const failed = key => e => {
      setState(s => ({ ...s, loadError: (e && (e.code || e.message)) || "erro" }));
      if (e && e.code === "revoked") toast("A sessão terminou. Entre de novo.");
      const all = hear(key);
      if (all) setState(s => (s.ready ? s : { ...s, ready: true }));
    };
    unsubs.push(db.doc("config/main").onSnapshot(s => { const all = hear("config"); setState(st => {
      const next = s.exists ? s.data() : null;
      // metadata-only answers keep the same object, so nothing that depends on the config runs again
      const config = st.config && next && JSON.stringify(st.config) === JSON.stringify(next) ? st.config : next;
      return { ...st, config, loaded: st.loaded || !s.metadata.fromCache, offline: s.metadata.fromCache && !navigator.onLine, ready: st.ready || all };
    }) }, failed("config"), { metadata: true }));
    unsubs.push(db.doc("config/routine").onSnapshot(s => put("routine", s.exists ? s.data() : null), failed("routine")));
    const col = (key, q) => unsubs.push(q.onSnapshot(s => put(key, docsOf(s)), failed(key)));
    col("tx", db.collection("transactions").where("date", ">=", yearsAgoKey(1)));
    col("weights", db.collection("weights"));
    col("sleep", db.collection("sleep").where("date", ">=", daysAgoKey(400)));
    col("workouts", db.collection("workouts").orderBy("date", "desc").limit(1000));
    col("media", db.collection("media"));
    col("wishlist", db.collection("wishlist"));
    col("reviews", db.collection("reviews"));
    col("tasks", db.collection("tasks"));
    // Studies: subjects with their materials, and dated work (assignments, tests…)
    col("subjects", db.collection("subjects"));
    col("studyItems", db.collection("studyItems"));
    // Languages: vocabulary cards (spaced repetition) and study time
    col("cards", db.collection("cards"));
    col("langSessions", db.collection("langSessions").where("date", ">=", daysAgoKey(400)));
    col("debts", db.collection("debts"));
    col("foodLog", db.collection("foodLog").where("date", ">=", daysAgoKey(120)));
    col("foods", db.collection("foods"));
    // Recipes, saved meals and leftovers; deadlines (documents, car, health, home); money funds;
    // habits, people, personal projects and the one-line journal.
    col("recipes", db.collection("recipes"));
    col("savedMeals", db.collection("savedMeals"));
    col("leftovers", db.collection("leftovers"));
    col("deadlines", db.collection("deadlines"));
    col("funds", db.collection("funds"));
    col("habits", db.collection("habits"));
    col("habitLogs", db.collection("habitLogs").where("date", ">=", daysAgoKey(400)));
    col("people", db.collection("people"));
    col("projects", db.collection("projects"));
    col("journal", db.collection("journal").where("date", ">=", daysAgoKey(400)));
    col("screen", db.collection("screen").where("date", ">=", daysAgoKey(400)));
    col("games", db.collection("games").where("date", ">=", daysAgoKey(400)));
    col("goals", db.collection("goals"));
    col("water", db.collection("water").where("date", ">=", daysAgoKey(120)));
    // Calendar events copied from the person's calendars (device, Google, Outlook, .ics files).
    col("events", db.collection("events").where("end", ">=", daysAgoKey(7)));
    // Days closed with "Fechar o dia" (what was confirmed, and that nothing was spent).
    col("closures", db.collection("closures").where("date", ">=", daysAgoKey(120)));
    // Steps per day from the watch (Health Connect).
    col("steps", db.collection("steps").where("date", ">=", daysAgoKey(120)));
    return () => unsubs.forEach(u => { try { u() } catch (_) { /* already closed */ } });
  }, [db]);

  // "Sem rede" follows the connection itself (the config listener only reports it once).
  useEffect(() => {
    const on = () => setState(s => ({ ...s, offline: !navigator.onLine }));
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", on) };
  }, []);

  const api = useMemo(() => {
    // Writes count as done as soon as the local cache has them: Firestore keeps their order and
    // sends them when the network comes back. Waiting for the server (it may never answer offline)
    // left sheets open and invited a second tap, which saved the same expense twice.
    // A refusal from the server (rules, quota) still shows a message when it arrives.
    function fire(fn) {
      let p;
      try { p = Promise.resolve(fn()) } catch (e) { p = Promise.reject(e) }
      const done = p.then(() => true, e => { toast(errorText(e)); return false });
      return Promise.race([done, new Promise(r => setTimeout(() => r(true), 900))]);
    }
    return {
      // Opens the app with what is already saved on this device when the server is slow to answer.
      // `loaded` stays false: with nothing saved it would look like a new account and offer the setup,
      // which writes over the settings kept on the server.
      useSaved: () => setState(st => ({ ...st, ready: true, config: st.config === undefined ? null : st.config })),
      db, user,
      // a value that looks like a typo is confirmed first (sanity.js)
      save: (path, data, { quiet = false } = {}) => {
        const [col] = path.split("/");
        const q = quiet ? null : oddValue(col, { ...data, createdAt: data && data.createdAt }, stateRef.current);
        if (q && !window.confirm(q)) return Promise.resolve(false);
        return fire(() => db.doc(path).set(data));
      },
      patch: (path, data) => fire(() => db.doc(path).update(data)),
      // Deleting by hand can be undone for a few seconds (the calendar sync deletes quietly).
      remove: async path => {
        const [col, id] = path.split("/");
        const key = col === "transactions" ? "tx" : col;
        const list = stateRef.current[key];
        const found = Array.isArray(list) ? list.find(x => x.id === id) : null;
        const ok = await fire(() => db.doc(path).delete());
        if (ok && found && col !== "events") {
          const { id: _id, ...data } = found;
          toast("Apagado.", { label: "Desfazer", run: () => fire(() => db.doc(path).set(data)) });
        }
        return ok;
      },
      add: async (col, data) => {
        const q = oddValue(col, data, stateRef.current);
        if (q && !window.confirm(q)) return null;
        const id = db.collection(col).doc().id;
        const ok = await fire(() => db.doc(col + "/" + id).set({ ...data, createdAt: data.createdAt || new Date().toISOString() }));
        return ok ? id : null;
      },
      newId: col => db.collection(col).doc().id
    };
  }, [db, user, toast]);

  // Study deliveries and tests join the agenda as read-only events (sourceId "study").
  const value = useMemo(() => ({ ...state, synced: state.loaded && state.ready && !state.loadError, events: [...state.events, ...studyEvents(state.studyItems, state.subjects)], ...api }), [state, api]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
