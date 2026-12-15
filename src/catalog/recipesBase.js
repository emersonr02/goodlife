// Everyday dishes from Brazil and Portugal, built from the two food tables (TACO for "br-",
// the Portuguese catalogue for "pt-"). They can be logged as they are, or copied into
// "as minhas receitas" and adjusted to how you make them.
import { FOODS } from "./foods.js";
import { FOODS_BR } from "./foodsBr.js";

const R = (id, name, servings, items, extra = {}) => ({ id: "base-" + id, name, servings, items, ...extra });

const BASE = [
  R("pure-mandioca", "Purê de mandioca", 4, [["br-129", 600], ["pt-milk-whole", 120], ["br-261", 20]], { alias: "aipim macaxeira" }),
  R("pure-batata", "Purê de batata", 4, [["br-91", 600], ["pt-milk-whole", 120], ["br-261", 20]]),
  R("escondidinho", "Escondidinho de carne moída", 4, [["br-129", 500], ["pt-milk-whole", 80], ["br-261", 15], ["br-326", 400], ["br-107", 60], ["br-463", 80]], { alias: "aipim macaxeira" }),
  R("strogonoff-caseiro", "Strogonoff de frango caseiro", 4, [["br-410", 500], ["br-447", 200], ["br-159", 120], ["br-107", 60], ["br-261", 10]], { alias: "estrogonofe stroganoff" }),
  R("prato-feito", "Prato feito (arroz, feijão, bife e salada)", 1, [["br-3", 150], ["br-561", 100], ["br-342", 120], ["br-77", 40], ["br-157", 60]], { alias: "pf" }),
  R("arroz-feijao-frango", "Arroz, feijão e frango grelhado", 1, [["br-3", 150], ["br-561", 100], ["br-410", 130]]),
  R("frango-batata-doce", "Frango com batata-doce", 1, [["br-410", 150], ["br-88", 200], ["br-100", 80]]),
  R("cuscuz-ovo", "Cuscuz com ovo", 1, [["br-533", 150], ["br-488", 100]], { alias: "cuscuz nordestino" }),
  R("omelete", "Omelete de 3 ovos", 1, [["br-489", 150], ["br-269", 5]]),
  R("omelete-queijo", "Omelete com queijo", 1, [["br-489", 150], ["br-463", 30], ["br-269", 5]]),
  R("crepioca", "Crepioca", 1, [["br-489", 50], ["br-146", 20], ["br-461", 30]], { alias: "tapioca" }),
  R("vitamina-banana", "Vitamina de banana com aveia", 1, [["pt-milk-whole", 250], ["br-182", 100], ["br-7", 20]], { alias: "batido smoothie" }),
  R("panqueca-banana", "Panqueca de banana e aveia", 1, [["br-182", 100], ["br-489", 100], ["br-7", 30]], { alias: "panqueca fit" }),
  R("farofa-ovo", "Farofa de ovo", 4, [["br-122", 150], ["br-489", 100], ["br-261", 20], ["br-107", 40]]),
  R("salada-atum", "Salada de atum com grão", 1, [["pt-tuna-water", 80], ["pt-chickpeas", 100], ["pt-salad-mix", 80], ["pt-tomato", 80], ["pt-olive-oil", 7]]),
  R("caldo-verde", "Caldo verde", 4, [["pt-potato-boiled", 500], ["br-115", 150], ["pt-onion", 60], ["pt-chourico", 60], ["pt-olive-oil", 20]], { water: 1000 }),
  R("bacalhau-natas", "Bacalhau com natas", 4, [["pt-cod", 500], ["pt-potato-boiled", 400], ["br-447", 200], ["pt-onion", 100], ["pt-olive-oil", 20]]),
  R("frango-arroz-legumes", "Frango salteado com arroz e legumes", 1, [["pt-chicken-breast-grilled", 150], ["pt-rice-cooked", 150], ["pt-carrot", 60], ["br-100", 60], ["pt-olive-oil", 5]])
];

let cache = null;
/** The base recipes with each ingredient's values per 100 g (ingredients not found are dropped). */
export function baseRecipes() {
  if (cache) return cache;
  const byId = new Map([...FOODS, ...FOODS_BR].map(f => [f.id, f]));
  cache = BASE.map(r => ({
    ...r,
    base: true,
    cookedGrams: null,
    items: r.items.map(([id, grams]) => { const f = byId.get(id); return f ? { name: f.name, foodId: id, grams, per100: f.per100 } : null }).filter(Boolean)
  }));
  return cache;
}
