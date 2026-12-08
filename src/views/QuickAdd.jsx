import { Sheet } from "../ui/kit.jsx";
import { Ico } from "../ui/icons.jsx";
import { useToast } from "../ui/Toast.jsx";
import { TxForm, useWater } from "./forms.jsx";
import { FoodPicker } from "./Nutrition.jsx";
import { TaskForm } from "./Tasks.jsx";
import { ExpensePad, SleepQuick, WeightQuick } from "./quick.jsx";
import { todayKey } from "../lib/dates.js";
import { num1 } from "../lib/format.js";
import { navigate } from "../App.jsx";
import { CommandBar } from "./command.jsx";
import { useState } from "react";

const OPTIONS = [
  ["expense", "Gasto", "money", "money"],
  ["meal", "Refeição", "food", "food"],
  ["workout", "Treino", "training", "train"],
  ["water", "Água", "water", "sleep"],
  ["sleep", "Sono", "sleep", "sleep"],
  ["weight", "Peso", "weight", "ink"],
  ["task", "Tarefa", "tasks", "ink"],
  ["income", "Entrada", "cash", "money"]
];
const TITLES = { menu: "Registar", expense: "Novo gasto", income: "Entrada ou investimento", meal: "Adicionar comida", task: "Nova tarefa", weight: "Peso de hoje", sleep: "Como dormiste?" };

export function QuickAdd({ mode, setMode }) {
  const toast = useToast();
  const [foodPrefill, setFoodPrefill] = useState(null);
  const water = useWater(todayKey());
  const close = () => { setMode(null); setFoodPrefill(null) };
  function pick(k) {
    if (k === "workout") { close(); navigate("treinar"); return }
    if (k === "water") { water.addMl(250); toast("Água: " + num1((water.ml + 250) / 1000) + " L hoje."); close(); return }
    setMode(k);
  }
  return (
    <Sheet open={!!mode} onClose={close} title={TITLES[mode] || "Registar"} focusFirst={mode === "task" || mode === "income"}>
      {mode === "menu" && <CommandBar onDone={close} onFood={pf => { setFoodPrefill(pf); setMode("meal") }} />}
      {mode === "menu" && (
        <div className="quick-menu">
          {OPTIONS.map(([k, l, g, tone]) => <button key={k} type="button" className={"qm-item tone-" + tone} onClick={() => pick(k)}><span className="qm-glyph"><Ico name={g} size={26} /></span><span>{l}</span></button>)}
        </div>
      )}
      {mode === "expense" && <ExpensePad onDone={close} />}
      {mode === "income" && <TxForm fixedType="in" onDone={close} />}
      {mode === "meal" && <FoodPicker onDone={close} prefill={foodPrefill} />}
      {mode === "task" && <TaskForm onDone={close} />}
      {mode === "weight" && <WeightQuick onDone={close} />}
      {mode === "sleep" && <SleepQuick onDone={close} />}
    </Sheet>
  );
}
