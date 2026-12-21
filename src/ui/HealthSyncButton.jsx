// Steps of today, when they were last read from the watch, and "Sincronizar agora".
import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "./Toast.jsx";
import { healthPrefs, healthSupported, sleepStatusText, syncHealthNow } from "../native/health.js";
import { todayKey } from "../lib/dates.js";
import { num0 } from "../lib/format.js";

export function HealthSyncButton({ compact = false }) {
  const d = useData();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  if (!healthSupported() || !healthPrefs().on) return null;
  const today = (d.steps || []).find(x => x.date === todayKey());
  const last = healthPrefs().last;
  const at = last ? new Date(last).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : null;
  async function run() {
    setBusy(true);
    try {
      const r = await syncHealthNow(d);
      toast((r && r.written ? "Relógio sincronizado." : "Relógio sincronizado, sem mudanças.") + (r && r.sleep ? " " + sleepStatusText(r.sleep) : ""));
    } catch (_) { toast("Não foi possível ler o Health Connect. Verifique a permissão em Ajustes.") }
    setBusy(false); setTick(x => x + 1);
  }
  return (
    <div className={"health-sync" + (compact ? " compact" : "")}>
      <span className="muted small">{today ? num0(today.steps) + " passos hoje" : "Sem passos hoje"}{at ? ", lido às " + at : ""}</span>
      <button type="button" className="btn small" disabled={busy} onClick={run}>{busy ? "Sincronizando…" : "Sincronizar agora"}</button>
    </div>
  );
}
