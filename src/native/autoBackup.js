// Weekly backup without asking: on opening the app, when the last one is over 7 days old, a full
// copy goes to the phone's Documents/Avida folder (it stays there if the app is uninstalled).
// The last 8 are kept. Restoring is the same as for a manual copy: Ajustes, Restaurar uma cópia.
import { isNative } from "./bridge.js";
import { exportAll } from "../lib/backup.js";

const KEY = "avida-auto-backup";
const FOLDER = "Avida";
const KEEP = 8;
const WEEK = 7 * 864e5;

export function autoBackupState() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") || {} } catch (_) { return {} }
}
const setState = s => { try { localStorage.setItem(KEY, JSON.stringify({ ...autoBackupState(), ...s })) } catch (_) { /* storage blocked */ } };

const pad = n => String(n).padStart(2, "0");
const localDay = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());

/** The file name for a day; also used by the manual copy so both sort the same way. */
export const backupName = (d = new Date()) => "avida-backup-" + localDay(d) + ".json";

/** Backup files to delete so only the newest `keep` remain. */
export function oldBackups(names, keep = KEEP) {
  return names.filter(n => /^avida-backup-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().reverse().slice(keep);
}

let running = false;
export async function autoBackup(db, { force = false } = {}) {
  if (running || !isNative() || !db) return null;
  const st = autoBackupState();
  if (!force && st.at && Date.now() - new Date(st.at).getTime() < WEEK) return null;
  running = true;
  try {
    const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
    const data = await exportAll(db);
    const name = backupName();
    const text = JSON.stringify(data);
    let where = "Documents/" + FOLDER;
    try {
      await Filesystem.writeFile({ path: FOLDER + "/" + name, data: text, directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true });
      try {
        const list = await Filesystem.readdir({ path: FOLDER, directory: Directory.Documents });
        for (const n of oldBackups((list.files || []).map(f => (typeof f === "string" ? f : f.name)))) await Filesystem.deleteFile({ path: FOLDER + "/" + n, directory: Directory.Documents }).catch(() => {});
      } catch (_) { /* listing not allowed: the old copies stay */ }
    } catch (_) {
      // no access to Documents: inside the app (lost if it is uninstalled, but better than nothing)
      await Filesystem.writeFile({ path: FOLDER + "/" + name, data: text, directory: Directory.Data, encoding: Encoding.UTF8, recursive: true });
      where = "app";
    }
    const out = { at: new Date().toISOString(), file: name, where, count: Object.keys(data.docs).length, error: "" };
    setState(out);
    return out;
  } catch (e) {
    setState({ error: String((e && e.message) || e).slice(0, 120), triedAt: new Date().toISOString() });
    return null;
  } finally { running = false }
}
