// Firestore adapter exposing the same small API the app was written against
// (doc / collection / where / orderBy / limit / get / set / update / delete / add / onSnapshot).
// Every path is scoped to users/<uid>/ so each account only sees its own data.
import {
  doc, collection, query, where, orderBy, limit,
  getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, onSnapshot, writeBatch
} from "firebase/firestore";

function wrapDoc(s) {
  return {
    id: s.id,
    exists: s.exists(),
    data: () => s.data(),
    metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites }
  };
}

function wrapQuery(s) {
  const docs = s.docs.map(wrapDoc);
  return {
    docs, size: docs.length, empty: docs.length === 0,
    docChanges: () => s.docChanges().map(c => ({ type: c.type, doc: wrapDoc(c.doc), oldIndex: c.oldIndex, newIndex: c.newIndex })),
    metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites }
  };
}

function mapError(e) {
  const map = {
    "permission-denied": "invalid_argument",
    "invalid-argument": "invalid_argument",
    "resource-exhausted": "resource_exhausted",
    "unavailable": "unavailable",
    "unauthenticated": "revoked"
  };
  return { code: map[e && e.code] || "unavailable", message: (e && e.message) || "" };
}

export function createDb(firestore, uid) {
  const base = "users/" + uid + "/";

  function docRef(path) {
    const ref = doc(firestore, base + path);
    return {
      id: ref.id,
      path,
      get: async () => wrapDoc(await getDoc(ref)),
      set: async data => { try { await setDoc(ref, data) } catch (e) { throw mapError(e) } },
      update: async data => { try { await updateDoc(ref, data) } catch (e) { throw mapError(e) } },
      delete: async () => { try { await deleteDoc(ref) } catch (e) { throw mapError(e) } },
      // { metadata: true } also reports "the server confirmed it" when nothing changed: without it,
      // a document already in the phone's cache only ever answers "from cache".
      onSnapshot: (next, error, { metadata = false } = {}) => onSnapshot(ref, { includeMetadataChanges: metadata }, s => next(wrapDoc(s)), e => error && error(mapError(e))),
      collection: sub => colRef(path + "/" + sub)
    };
  }

  function makeQuery(path, constraints) {
    const build = () => query(collection(firestore, base + path), ...constraints);
    return {
      where: (f, op, v) => makeQuery(path, constraints.concat(where(f, op, v))),
      orderBy: (f, dir) => makeQuery(path, constraints.concat(orderBy(f, dir || "asc"))),
      limit: n => makeQuery(path, constraints.concat(limit(n))),
      get: async () => wrapQuery(await getDocs(build())),
      onSnapshot: (next, error) => onSnapshot(build(), s => next(wrapQuery(s)), e => error && error(mapError(e)))
    };
  }

  function colRef(path) {
    const q = makeQuery(path, []);
    return Object.assign(q, {
      path,
      doc: id => docRef(path + "/" + (id || doc(collection(firestore, base + path)).id)),
      add: async data => {
        try { const r = await addDoc(collection(firestore, base + path), data); return docRef(path + "/" + r.id) }
        catch (e) { throw mapError(e) }
      }
    });
  }

  // Outside the user's subtree: only the calendar feed (see firestore.rules).
  const feed = token => ({
    set: data => setDoc(doc(firestore, "calendarFeeds/" + token), { ...data, uid }),
    delete: () => deleteDoc(doc(firestore, "calendarFeeds/" + token))
  });
  /** Writes many documents ([[path, data]]) in batches of 400 (Firestore allows 500). */
  async function setMany(entries, onProgress) {
    let n = 0;
    for (let i = 0; i < entries.length; i += 400) {
      const b = writeBatch(firestore);
      for (const [path, data] of entries.slice(i, i + 400)) b.set(doc(firestore, base + path), data);
      try { await b.commit() } catch (e) { throw mapError(e) }
      n += Math.min(400, entries.length - i);
      if (onProgress) onProgress(n, entries.length);
    }
    return n;
  }
  return { doc: docRef, collection: colRef, feed, setMany };
}
