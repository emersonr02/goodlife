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
    setProgress("A ler o ficheiro…");
    try {
      const n = await importAll(d.db, file, (k, total) => setProgress("A importar " + k + " de " + total + "…"));
      toast(n + " registos importados.");
    } catch (e) {
      toast(e && e.message === "invalid" ? "Esse ficheiro não é uma cópia da GoodLife." : "A importação parou a meio. Tenta de novo.");
    }
    setProgress(null);
  }
  return (
    <section className="welcome">
      <div className="layers" aria-hidden="true"><span /><span /><span /><span /></div>
      <h1>A tua vida, um dia de cada vez.</h1>
      <p>Responde a umas perguntas sobre ti, o teu corpo, o treino, o dinheiro e a rotina. A GoodLife calcula o resto: metas de comida, plano de treino, orçamento e o teu dia hora a hora.</p>
      {progress ? <p className="muted">{progress} Não feches a app.</p> : (
        <>
          {!(account && account.testMode) && <MoveTestData big />}
          <button type="button" className={"btn lg block " + (hasLocal() && !(account && account.testMode) ? "soft" : "primary")} onClick={onStart}>Começar, demora 3 minutos</button>
          <label className="btn soft block" style={{ cursor: "pointer" }}>
            Restaurar uma cópia de segurança
            <input type="file" accept="application/json,.json" style={{ display: "none" }} onChange={e => onFile(e.target.files[0])} />
          </label>
          {!(account && account.testMode) && d.user && <p className="muted small">Entraste como {d.user.email || "esta conta"}, que ainda não tem dados. Se usaste outra conta antes, <button className="linklike" onClick={onSignOut}>sai e entra com essa</button>.</p>}
          {account && account.testMode && <p className="muted small">Estás em modo de teste: os dados ficam só neste aparelho. <button className="linklike" onClick={account.leave}>Sair do modo de teste</button></p>}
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
    setProgress("A passar 0 de " + n + "…");
    try {
      const done = await importDocs(d.db, docs, (k, total) => setProgress("A passar " + k + " de " + total + "…"));
      if (done === n) clearLocalDb();
      toast(done + " registos passados para a tua conta.");
      setGone(true);
    } catch { toast("A passagem parou a meio. Tenta de novo: o que já passou não se duplica.") }
    setProgress(null);
  }
  return (
    <div className={big ? "move-test big" : "move-test"}>
      <p><strong>Tens {n} registos do modo de teste neste aparelho.</strong> Passa-os para esta conta para não os perderes.</p>
      {progress ? <p className="muted">{progress} Não feches a app.</p>
        : <button type="button" className={"btn " + (big ? "primary lg block" : "primary")} onClick={move}>Passar para a conta</button>}
    </div>
  );
}
