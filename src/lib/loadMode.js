// How the load of each exercise is written down, shown as a note under the sets and used by the
// calorie calculation: { note, pair (loads lifted at once from the number written), sides (reps per side) }.
import { findExerciseByName } from "../catalog/exercises.js";

const SINGLE_DB = ["row-db", "pullover-db", "overhead-ext-db", "kickback-db", "goblet-db", "hip-thrust-db"];
const PER_SIDE = ["row-db", "kickback-db"];
const DOUBLE_CABLE = ["crossover"];
const BODY_GEAR = ["pullupbar", "dipbars", "trx", "bands"];

export function loadMode(name) {
  const cat = findExerciseByName(name);
  if (!cat) return { note: null, pair: 1, sides: 1 };
  const n = cat.needs;
  const side = cat.uni || PER_SIDE.includes(cat.id);
  const reps = side ? "; repetições de um lado" : "";
  if (n.includes("dumbbells")) {
    if (SINGLE_DB.includes(cat.id)) return { note: "Peso do halter" + reps, pair: 1, sides: side ? 2 : 1 };
    return { note: "Peso de um halter (são dois)" + reps, pair: 2, sides: side ? 2 : 1 };
  }
  if (n.includes("kettlebell")) return { note: "Peso do kettlebell" + reps, pair: 1, sides: side ? 2 : 1 };
  if (n.includes("barbell")) return { note: "Total com a barra (barra + anilhas dos dois lados)" + reps, pair: 1, sides: side ? 2 : 1 };
  if (n.includes("cable")) {
    if (DOUBLE_CABLE.includes(cat.id)) return { note: "Peso de um lado da polia (são dois)", pair: 2, sides: 1 };
    return { note: "O que marca a polia" + reps, pair: 1, sides: side ? 2 : 1 };
  }
  if (n.includes("machines")) {
    if (/smith/i.test(cat.name)) return { note: "Anilhas dos dois lados, sem a barra" + reps, pair: 1, sides: side ? 2 : 1 };
    if (/leg press/i.test(cat.name)) return { note: "O que marca a máquina, ou anilhas dos dois lados sem o carrinho", pair: 1, sides: 1 };
    return { note: "O que marca a máquina" + reps, pair: 1, sides: side ? 2 : 1 };
  }
  if (n.every(x => BODY_GEAR.includes(x) || x === "bench")) return { note: "0, ou só o peso extra (cinto, colete)" + reps, pair: 1, sides: side ? 2 : 1 };
  return { note: null, pair: 1, sides: side ? 2 : 1 };
}
