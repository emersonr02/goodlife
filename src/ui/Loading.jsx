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
      <p>A carregar os teus dados…</p>
      {(slow || err) && (
        <div className="loading-help">
          <p className="muted small">
            {err === "permission-denied" ? "O servidor recusou o acesso aos dados desta conta. Confirma que entraste com a conta certa."
              : !navigator.onLine ? "Estás sem internet. Os dados aparecem quando a ligação voltar."
              : "O servidor está a demorar a responder."}
            {err && err !== "permission-denied" ? " (" + err + ")" : ""}
          </p>
          <div className="btn-row" style={{ justifyContent: "center" }}>
            <button className="btn primary" onClick={() => location.reload()}>Tentar de novo</button>
            <button className="btn" onClick={d.useSaved}>Abrir com o que está guardado</button>
          </div>
        </div>
      )}
    </div>
  );
}
