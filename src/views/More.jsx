import { SCREENS, Icon } from "../App.jsx";
import { PageHead } from "../ui/kit.jsx";
import { useData } from "../data/DataContext.jsx";
import { bucket } from "../lib/tasks.js";

export function More() {
  const d = useData();
  const pending = d.tasks.filter(t => ["overdue", "today"].includes(bucket(t))).length;
  return (
    <>
      <PageHead title="Mais" />
      <div className="more-grid">
        {SCREENS.filter(s => !s.main && !s.hidden).map(s => (
          <a key={s.id} href={"#" + s.id} className="more-item">
            <Icon name={s.icon} /><span>{s.label}</span>
            {s.id === "tarefas" && pending > 0 && <span className="badge">{pending}</span>}
          </a>
        ))}
      </div>
    </>
  );
}
