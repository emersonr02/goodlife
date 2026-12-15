import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { downloadJson, exportAll } from "../lib/backup.js";

const LAST = "goodlife-last-export";
const daysSince = iso => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : null);
export const markExported = () => { try { localStorage.setItem(LAST, new Date().toISOString()) } catch {} };

/**
 * Test mode keeps everything in this browser or phone only: uninstalling the app or clearing its
 * data deletes it. This bar says so on every screen, with the two ways out: an account (the data
 * moves there on the first sign-in) or a backup file.
 */
export function TestModeBar({ account }) {
  const d = useData();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (!account || !account.testMode) return null;
  let last = null; try { last = localStorage.getItem(LAST) } catch {}
  const age = daysSince(last);
  const stale = age === null || age >= 7;
  async function backup() {
    setBusy(true);
    try {
      const data = await exportAll(d.db);
      await downloadJson("goodlife-backup-" + new Date().toISOString().slice(0, 10) + ".json", data);
      markExported(); toast("Cópia salva (" + Object.keys(data.docs).length + " registros).");
    } catch { toast("Não foi possível criar a cópia.") }
    setBusy(false);
  }
  return (
    <div className={"testbar" + (stale ? " stale" : "")} role="note">
      <p><strong>Os dados estão só neste aparelho.</strong> {stale
        ? (age === null ? "Ainda não fez nenhuma cópia: desinstalar o app ou limpar os dados apaga tudo." : "A última cópia tem " + age + " dias.")
        : "Desinstalar o app ou limpar os dados apague-os."}</p>
      <div className="testbar-actions">
        <button className="btn small primary" onClick={account.leave}>Salvar numa conta</button>
        <button className="btn small" onClick={backup} disabled={busy}>{busy ? "Preparando…" : "Fazer cópia"}</button>
      </div>
    </div>
  );
}
