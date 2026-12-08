import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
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
  if (code === "quota_exceeded") return "A base de dados está cheia. Apaga registos antigos.";
  if (code === "invalid_argument") return "Não foi possível guardar: sem permissão ou dados inválidos.";
  if (code === "resource_exhausted") return "Demasiadas alterações seguidas. Espera uns segundos.";
  return "Não foi possível guardar. Verifica a ligação e tenta de novo.";
}

const docsOf = s => s.docs.map(d => ({ id: d.id, ...d.data() }));

/**
 * Subscribes once to everything the app shows and exposes it with small write helpers.
 * A person's data is small (hundreds to a few thousand documents), so live listeners
 * on the recent window are cheaper and simpler than per-screen queries.
 */
export function DataProvider({ db, user, children }) {
  const toast = useToast();
  const [state, setState] = useState({
    config: undefined, routine: undefined,
    tx: [], weights: [], sleep: [], workouts: [], media: [], wishlist: [], reviews: [],
    tasks: [], debts: [], foodLog: [], foods: [], goals: [], water: [], events: [],
    loaded: false, offline: false, ready: false
  });
  const queues = useRef({});

  useEffect(() => {
    const unsubs = [];
    // `ready` turns true once every listener has answered once (or failed), so screens that
    // read several collections at mount (the guided setup) never start from half the data.
    const KEYS = ["config", "routine", "tx", "weights", "sleep", "workouts", "media", "wishlist", "reviews", "tasks", "debts", "foodLog", "foods", "goals", "water", "events"];
    const heard = new Set();
    const hear = key => { heard.add(key); return heard.size >= KEYS.length };
    const put = (key, value) => { const all = hear(key); setState(s => ({ ...s, [key]: value, ready: s.ready || all })) };
    const failed = key => e => {
      if (e && e.code === "revoked") toast("A sessão terminou. Entra de novo.");
      const all = hear(key);
      if (all) setState(s => (s.ready ? s : { ...s, ready: true }));
    };
    unsubs.push(db.doc("config/main").onSnapshot(s => { const all = hear("config"); setState(st => ({
      ...st, config: s.exists ? s.data() : null,
      loaded: st.loaded || !s.metadata.fromCache, offline: s.metadata.fromCache, ready: st.ready || all
    })) }, failed("config")));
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
    col("debts", db.collection("debts"));
    col("foodLog", db.collection("foodLog").where("date", ">=", daysAgoKey(120)));
    col("foods", db.collection("foods"));
    col("goals", db.collection("goals"));
    col("water", db.collection("water").where("date", ">=", daysAgoKey(120)));
    // Calendar events copied from the person's calendars (device, Google, Outlook, .ics files).
    col("events", db.collection("events").where("end", ">=", daysAgoKey(7)));
    return () => unsubs.forEach(u => { try { u() } catch (_) { /* already closed */ } });
  }, [db]);

  const api = useMemo(() => {
    function queued(path, fn) {
      const prev = queues.current[path] || Promise.resolve();
      const p = prev.then(fn).then(() => true).catch(e => { toast(errorText(e)); return false });
      queues.current[path] = p;
      return p;
    }
    return {
      db, user,
      save: (path, data) => queued(path, () => db.doc(path).set(data)),
      patch: (path, data) => queued(path, () => db.doc(path).update(data)),
      remove: path => queued(path, () => db.doc(path).delete()),
      add: async (col, data) => {
        try { const r = await db.collection(col).add({ ...data, createdAt: data.createdAt || new Date().toISOString() }); return r.id }
        catch (e) { toast(errorText(e)); return null }
      },
      newId: col => db.collection(col).doc().id
    };
  }, [db, user, toast]);

  const value = useMemo(() => ({ ...state, ...api }), [state, api]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
