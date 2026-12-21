// Test mode database: same API as the Firestore adapter (src/db.js), kept in memory
// and saved to localStorage, so the app can be tried without an account or Firebase.

const KEY = "goodlife-local-db";

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") } catch (_) { return {} }
}

const randomId = () => Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);

export function createLocalDb() {
  const store = load();
  const listeners = new Set();
  let saveTimer = null;
  const persist = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(store)) } catch (_) { /* storage full or blocked */ } }, 200);
  };
  const changed = () => { persist(); setTimeout(() => listeners.forEach(f => f()), 0) };
  const copy = o => JSON.parse(JSON.stringify(o));
  const meta = { fromCache: false, hasPendingWrites: false };
  const snap = p => { const d = store[p]; return { id: p.split("/").pop(), exists: !!d, data: () => (d ? copy(d) : undefined), metadata: meta } };

  function docRef(path) {
    return {
      id: path.split("/").pop(), path,
      get: async () => snap(path),
      set: async data => { store[path] = copy(data); changed() },
      update: async data => {
        if (!store[path]) throw { code: "invalid_argument", message: "missing document" };
        Object.assign(store[path], copy(data)); changed();
      },
      delete: async () => { delete store[path]; changed() },
      onSnapshot: next => { const f = () => next(snap(path)); listeners.add(f); setTimeout(f, 0); return () => listeners.delete(f) },
      collection: sub => colRef(path + "/" + sub)
    };
  }

  function query(col, filters, order, lim) {
    const depth = col.split("/").length + 1;
    const run = () => {
      let keys = Object.keys(store).filter(k => k.startsWith(col + "/") && k.split("/").length === depth);
      keys = keys.filter(k => filters.every(([f, op, v]) => {
        const a = store[k][f];
        switch (op) {
          case "==": return a === v;
          case "!=": return a !== v;
          case ">=": return a >= v;
          case "<=": return a <= v;
          case ">": return a > v;
          case "<": return a < v;
          case "in": return v.includes(a);
          default: return true;
        }
      }));
      let docs = keys.map(snap);
      if (order) docs.sort((x, y) => String(x.data()[order[0]] ?? "").localeCompare(String(y.data()[order[0]] ?? "")) * (order[1] === "desc" ? -1 : 1));
      if (lim) docs = docs.slice(0, lim);
      return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: meta };
    };
    return {
      where: (f, op, v) => query(col, filters.concat([[f, op, v]]), order, lim),
      orderBy: (f, dir) => query(col, filters, [f, dir || "asc"], lim),
      limit: n => query(col, filters, order, n),
      get: async () => run(),
      onSnapshot: next => { const f = () => next(run()); listeners.add(f); setTimeout(f, 0); return () => listeners.delete(f) }
    };
  }

  function colRef(path) {
    return Object.assign(query(path, []), {
      path,
      doc: id => docRef(path + "/" + (id || randomId())),
      add: async data => { const r = docRef(path + "/" + randomId()); await r.set(data); return r }
    });
  }

  async function setMany(entries, onProgress) {
    let n = 0;
    for (const [path, data] of entries) { await docRef(path).set(data); n++; if (onProgress && n % 50 === 0) onProgress(n, entries.length) }
    return n;
  }
  return { doc: docRef, collection: colRef, setMany };
}

export function clearLocalDb() {
  try { localStorage.removeItem(KEY) } catch (_) { /* ignore */ }
}

/** What test mode saved on this device (path -> data), for moving it to an account. */
export function localDocs() {
  const all = load();
  return Object.fromEntries(Object.entries(all).filter(([p]) => p.split("/").length === 2));
}
