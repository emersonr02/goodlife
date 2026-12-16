import { SCREENS } from "../App.jsx";
import { PageHead } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { useData } from "../data/DataContext.jsx";
import { bucket } from "../lib/tasks.js";

// Everything that is not in the bottom bar, in three groups.
const GROUPS = ["Planejar", "Aprender", "Revisar"];

export function More() {
  const d = useData();
  const pending = d.tasks.filter(t => ["overdue", "today"].includes(bucket(t))).length;
  return (
    <>
      <PageHead title="Mais" />
      {GROUPS.map(g => (
        <section key={g} className="more-group">
          <h2 className="more-head">{g === "Revisar" ? "Rever e ajustar" : g}</h2>
          <div className="more-grid">
            {SCREENS.filter(s => !s.hidden && s.group === g).map(s => (
              <a key={s.id} href={"#" + s.id} className="more-item">
                <Ico name={s.icon} /><span>{s.label}</span>
                {s.id === "tarefas" && pending > 0 && <span className="badge">{pending}</span>}
              </a>
            ))}
            {g === "Revisar" && <a href="#refazer" className="more-item"><Ico name="sparkles" /><span>Refazer com perguntas</span></a>}
          </div>
        </section>
      ))}
    </>
  );
}
