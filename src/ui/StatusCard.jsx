// "Estado" in Ajustes: whether each thing that works by itself is really working, so a silent stop
// (a backup that never runs, an old AI bridge) is seen here instead of weeks later.
import { useEffect, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { Card } from "./kit.jsx";
import { isNative } from "../native/bridge.js";
import { autoBackupState } from "../native/autoBackup.js";
import { healthPrefs } from "../native/health.js";
import { bankStatus } from "../native/bankWatch.js";
import { APP_VERSION, lastUpdateCheck } from "../native/liveUpdate.js";
import { BRIDGE_VERSION, aiConfigured, bridgeVersion } from "../data/ai.js";
import { loadCoach } from "../lib/coachRun.js";
import { fmtShort } from "../lib/dates.js";

const when = iso => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const olderThan = (iso, hours) => !iso || Date.now() - new Date(iso).getTime() > hours * 3600000;

/** Rows [name, level (ok, warn, off), text] from what is known now (pure, so it can be tested). */
export function statusRows({ data, native, testMode, backup, health, bank, update, bridge, ai, coach, version, apk }) {
  const rows = [];
  rows.push(["Dados", testMode || data.synced ? "ok" : "warn",
    testMode ? "Modo de teste, só neste aparelho" : data.loadError ? "O servidor recusou uma parte (" + data.loadError + ")" : data.synced ? "Sincronizados com o servidor" : "Do aparelho, esperando o servidor"]);
  if (native) {
    rows.push(["Cópia automática", backup.at && !olderThan(backup.at, 24 * 9) && !backup.error ? "ok" : "warn",
      (backup.at ? "Última em " + when(backup.at) : "Ainda nenhuma") + (backup.error ? ". A última tentativa falhou: " + backup.error : "")]);
    rows.push(["Relógio", !health.on ? "off" : olderThan(health.last, 24) ? "warn" : "ok", !health.on ? "Desligado" : health.last ? "Lido em " + when(health.last) : "Ligado, ainda sem leitura"]);
    if (bank) rows.push(["Notificações do banco", bank.enabled ? "ok" : "off", bank.enabled ? "Ligadas" : "Desligadas"]);
    rows.push(["Atualização", update && update.state === "error" ? "warn" : "ok",
      "Versão " + version + (apk ? ", APK " + apk : "") + (update && update.state === "error" ? ". " + update.error : update && update.state === "ready" ? ". A " + update.version + " entra ao reabrir" : "")]);
  }
  if (ai) {
    rows.push(["Ponte da IA", bridge === undefined ? "off" : bridge === BRIDGE_VERSION ? "ok" : "warn",
      bridge === undefined ? "Verificando…" : bridge === null ? "Sem resposta" : bridge === BRIDGE_VERSION ? "Atualizada (" + bridge + ")" : "Versão " + bridge + ", a atual é " + BRIDGE_VERSION + ". Cole de novo o worker/ai.js na Cloudflare"]);
    const last = ["nutri-week", "personal-week"].map(k => coach && coach[k]).filter(Boolean).sort((a, b) => b.at.localeCompare(a.at))[0];
    rows.push(["Análise da semana", last ? "ok" : "off", last ? "Semana de " + fmtShort(last.from) + " a " + fmtShort(last.to) : "Ainda nenhuma"]);
  }
  return rows;
}

export function StatusCard({ apk }) {
  const d = useData();
  const ai = aiConfigured();
  const [bridge, setBridge] = useState(undefined);
  const [bank, setBank] = useState(null);
  const [coach, setCoach] = useState(null);
  useEffect(() => {
    if (ai) bridgeVersion().then(setBridge);
    if (isNative()) bankStatus().then(setBank);
    loadCoach(d).then(setCoach);
  }, []);
  const rows = statusRows({ data: d, native: isNative(), testMode: d.user && d.user.uid === "local", backup: autoBackupState(), health: healthPrefs(), bank, update: lastUpdateCheck(), bridge, ai, coach, version: APP_VERSION, apk });
  return (
    <Card title="Estado">
      <ul className="status-list">
        {rows.map(([name, level, text]) => (
          <li key={name} className={"st-" + level}><b>{name}</b><span>{level === "warn" ? "Atenção: " : ""}{text}</span></li>
        ))}
      </ul>
    </Card>
  );
}
