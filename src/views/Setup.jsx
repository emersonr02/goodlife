import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { importAll, importDocs } from "../lib/backup.js";
import { clearLocalDb, localDocs } from "../data/localDb.js";
import "./setup/setup.css";

/** First screen of a new account: the guided setup, or a backup to restore. */
export function Welcome({ onStart, account, onSignOut }) {
  const d = useData();
  const toast = useToast();
  const [progress, setProgress] = useState(null);
  async function onFile(file) {
    if (!file) return;
    setProgress("Lendo o arquivo…");
    try {
      const n = await importAll(d.db, file, (k, total) => setProgress("Importando " + k + " de " + total + "…"));
      toast(n + " registros importados.");
    } catch (e) {
      toast(e && e.message === "invalid" ? "Esse arquivo não é uma cópia da Avida." : "A importação parou a meio. Tente de novo.");
    }
    setProgress(null);
  }
  return (
    <section className="welcome">
      <div className="layers" aria-hidden="true"><span /><span /><span /><span /></div>
      <h1>A sua vida, um dia de cada vez.</h1>
      <p>Responda a umas perguntas sobre você, o seu corpo, o treino, o dinheiro e a rotina. A Avida calcula o resto: metas de comida, plano de treino, orçamento e o seu dia hora a hora.</p>
      {progress ? <p className="muted">{progress} Não feche o app.</p> : (
        <>
          {!(account && account.testMode) && <MoveTestData big />}
          <button type="button" className={"btn lg block " + (hasLocal() && !(account && account.testMode) ? "soft" : "primary")} onClick={onStart}>Começar, demora 3 minutos</button>
          <label className="btn soft block" style={{ cursor: "pointer" }}>
            Restaurar um backup
            <input type="file" accept="application/json,.json" style={{ display: "none" }} onChange={e => onFile(e.target.files[0])} />
          </label>
          {!(account && account.testMode) && d.user && <p className="muted small">Entrou como {d.user.email || "esta conta"}, que ainda não tem dados. Se usou outra conta antes, <button className="linklike" onClick={onSignOut}>saia e entre com essa</button>.</p>}
          {account && account.testMode && <p className="muted small">Está em modo de teste: os dados ficam só neste aparelho. <button className="linklike" onClick={account.leave}>Sair do modo de teste</button></p>}
        </>
      )}
    </section>
  );
}

const hasLocal = () => { try { return !!localDocs()["config/main"] } catch { return false } };

/**
 * Data saved in test mode on this device, offered to the account just signed in to: one tap
 * copies it over, then the test copy is removed from the device.
 */
export function MoveTestData({ big }) {
  const d = useData();
  const toast = useToast();
  const [progress, setProgress] = useState(null);
  const [gone, setGone] = useState(false);
  if (gone || !d.user || d.user.uid === "local") return null;
  let docs = {}; try { docs = localDocs() } catch {}
  const n = Object.keys(docs).length;
  if (!n || !docs["config/main"]) return null;
  async function move() {
    setProgress("Transferindo 0 de " + n + "…");
    try {
      const done = await importDocs(d.db, docs, (k, total) => setProgress("Transferindo " + k + " de " + total + "…"));
      if (done === n) clearLocalDb();
      toast(done + " registros passados para a sua conta.");
      setGone(true);
    } catch { toast("A passagem parou a meio. Tente de novo: o que já passou não se duplica.") }
    setProgress(null);
  }
  return (
    <div className={big ? "move-test big" : "move-test"}>
      <p><strong>Tem {n} registros do modo de teste neste aparelho.</strong> Passe para esta conta para não os perder.</p>
      {progress ? <p className="muted">{progress} Não feche o app.</p>
        : <button type="button" className={"btn " + (big ? "primary lg block" : "primary")} onClick={move}>Passar para a conta</button>}
    </div>
  );
}
