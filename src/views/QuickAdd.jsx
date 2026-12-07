import { Sheet } from "../ui/kit.jsx";
import { Icon } from "../App.jsx";
import { useToast } from "../ui/Toast.jsx";
import { SleepForm, TxForm, WeightForm, useWater } from "./forms.jsx";
import { FoodPicker } from "./Nutrition.jsx";
import { TaskForm } from "./Tasks.jsx";
import { todayKey } from "../lib/dates.js";
import { num1 } from "../lib/format.js";

const OPTIONS = [
  ["expense", "Gasto", "money"],
  ["meal", "Refeição", "food"],
  ["task", "Tarefa", "tasks"],
  ["workout", "Treino", "health"],
  ["weight", "Peso", "scale"],
  ["sleep", "Sono", "moon"],
  ["income", "Entrada / investimento", "year"],
  ["water", "Água +250 ml", "water"]
];
const TITLES = { menu: "Registar", expense: "Novo gasto", income: "Entrada ou investimento", meal: "Adicionar refeição", task: "Nova tarefa", weight: "Peso", sleep: "Sono" };

export function QuickAdd({ mode, setMode }) {
  const toast = useToast();
  const water = useWater(todayKey());
  const close = () => setMode(null);
  function pick(k) {
    if (k === "workout") { close(); location.hash = "saude"; return }
    if (k === "water") { water.addMl(250); toast("Água: " + num1((water.ml + 250) / 1000) + " L hoje."); close(); return }
    setMode(k);
  }
  return (
    <Sheet open={!!mode} onClose={close} title={TITLES[mode] || "Registar"}>
      {mode === "menu" && (
        <div className="quick-grid">
          {OPTIONS.map(([k, l, g]) => <button key={k} className="quick-item" onClick={() => pick(k)}><span className="quick-glyph"><Icon name={g} /></span><span>{l}</span></button>)}
        </div>
      )}
      {mode === "expense" && <TxForm fixedType="out" onDone={close} />}
      {mode === "income" && <TxForm onDone={close} />}
      {mode === "meal" && <FoodPicker onDone={close} />}
      {mode === "task" && <TaskForm onDone={close} />}
      {mode === "weight" && <WeightForm onDone={close} />}
      {mode === "sleep" && <SleepForm onDone={close} />}
    </Sheet>
  );
}
