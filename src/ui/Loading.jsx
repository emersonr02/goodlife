import { useEffect, useState } from "react";
import { useData } from "../data/DataContext.jsx";

/** "A carregar os teus dados…", and after a while what is wrong and a way out. */
export function Loading({ className = "empty", style }) {
  const d = useData();
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 12000); return () => clearTimeout(t) }, []);
  const err = d.loadError;
  return (
    <div className={className} style={style} role="status">
      <p>Carregando os seus dados…</p>
      {(slow || err) && (
        <div className="loading-help">
          <p className="muted small">
            {err === "permission-denied" ? "O servidor recusou o acesso aos dados desta conta. Confirme que entrou com a conta certa."
              : !navigator.onLine ? "Está sem internet. Os dados aparecem quando a conexão voltar."
              : "O servidor está demorando a responder."}
            {err && err !== "permission-denied" ? " (" + err + ")" : ""}
          </p>
          <div className="btn-row" style={{ justifyContent: "center" }}>
            <button className="btn primary" onClick={() => location.reload()}>Tentar de novo</button>
            <button className="btn" onClick={d.useSaved}>Abrir com o que está salvo</button>
          </div>
        </div>
      )}
    </div>
  );
}
