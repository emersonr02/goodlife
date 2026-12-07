import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, Field } from "../ui/kit.jsx";
import { DEFAULT_CONFIG, DEFAULT_ROUTINE, importAll } from "../lib/backup.js";

export function Setup() {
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
    <Card title="Bem-vindo à GoodLife" className="accent-border">
      {progress ? <p className="muted">{progress} Não feches a app.</p> : (
        <>
          <p className="muted" style={{ margin: 0 }}>Se tens uma cópia de segurança (por exemplo a do Painel de Vida), importa-a. Senão, começa com uma configuração base e ajusta em Ajustes.</p>
          <Field label="Importar cópia (.json)"><input type="file" accept="application/json,.json" onChange={e => onFile(e.target.files[0])} /></Field>
          <div><button className="btn" onClick={async () => {
            if (await d.save("config/main", DEFAULT_CONFIG) && await d.save("config/routine", DEFAULT_ROUTINE)) { toast("Pronto. Começa por Ajustes."); location.hash = "ajustes" }
          }}>Começar do zero</button></div>
        </>
      )}
    </Card>
  );
}
