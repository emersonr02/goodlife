// Life areas for the guided finance setup. Each area is one card in the flow; each item is a
// tappable suggestion. Fixed items (rent, loans, subscriptions) become their own budget lines
// with a pay day; variable items are summed into the area's budget line.
// `typical` values are only starting suggestions in euros per month and are always editable.
// Subscription prices: Portugal, late 2026 (Netflix, Spotify, Disney+, HBO Max, Prime Video,
// YouTube Premium, PS Plus, Game Pass from public price lists and Portuguese press).

const it = (id, label, o = {}) => ({ id, label, fixed: !!o.fixed, typical: o.typical ?? null, annual: !!o.annual, debt: !!o.debt, essential: o.essential ?? false });

export const FINANCE_AREAS = [
  {
    id: "home", label: "Casa", icon: "home", color: "purple", category: "Casa e contas", essential: true,
    question: "Quanto pagas por mês pela casa?",
    hint: "Se divides as despesas, escreve o total da casa e diz com quantas pessoas divides.",
    shareable: true,
    items: [
      it("rent", "Renda ou prestação da casa", { fixed: true, essential: true }),
      it("electricity", "Luz", { typical: 50, essential: true }),
      it("water", "Água", { typical: 20, essential: true }),
      it("gas", "Gás", { typical: 25, essential: true }),
      it("internet", "Internet, TV e telemóvel", { fixed: true, typical: 45, essential: true }),
      it("condo", "Condomínio", { fixed: true, essential: true }),
      it("home-insurance", "Seguro da casa", { fixed: true, annual: true, essential: true })
    ]
  },
  {
    id: "transport", label: "Transporte", icon: "car", color: "teal", category: "Transporte", essential: true,
    question: "Quanto gastas por mês a deslocar-te?",
    items: [
      it("car-loan", "Prestação do carro", { fixed: true, debt: true, essential: true }),
      it("car-insurance", "Seguro do carro", { fixed: true, essential: true }),
      it("fuel", "Combustível", { typical: 100, essential: true }),
      it("pass", "Passe", { fixed: true, typical: 40, essential: true }),
      it("tolls", "Portagens e estacionamento", { typical: 20 }),
      it("car-maintenance", "Manutenção e revisões", { typical: 25 }),
      it("iuc", "IUC e inspeção", { annual: true, typical: 10 })
    ]
  },
  {
    id: "food", label: "Alimentação", icon: "shopping-cart", color: "coral", category: "Alimentação", essential: true,
    question: "Quanto gastas por mês em comida?",
    items: [
      it("groceries", "Supermercado", { typical: 150, essential: true }),
      it("eating-out", "Almoços e refeições fora", { typical: 60 }),
      it("delivery", "Takeaway e entregas", { typical: 30 }),
      it("coffee", "Cafés e lanches", { typical: 20 })
    ]
  },
  {
    id: "health", label: "Saúde", icon: "heart-pulse", color: "green", category: "Saúde e ginásio",
    question: "Quanto gastas por mês com saúde e desporto?",
    items: [
      it("gym", "Ginásio", { fixed: true, typical: 30 }),
      it("pharmacy", "Farmácia", { typical: 15, essential: true }),
      it("health-insurance", "Seguro de saúde", { fixed: true, typical: 30, essential: true }),
      it("appointments", "Consultas e dentista", { typical: 20 }),
      it("supplements", "Suplementos", { typical: 25 })
    ]
  },
  {
    id: "subscriptions", label: "Subscrições", icon: "repeat", color: "blue", category: "Subscrições",
    question: "Que subscrições pagas?",
    hint: "Toca nas que tens. Os preços são os de Portugal e podes acertar cada um.",
    items: [
      it("netflix", "Netflix", { fixed: true, typical: 12.99 }),
      it("spotify", "Spotify", { fixed: true, typical: 8.99 }),
      it("disney", "Disney+", { fixed: true, typical: 10.99 }),
      it("hbo", "HBO Max", { fixed: true, typical: 9.99 }),
      it("prime", "Prime Video", { fixed: true, typical: 4.99 }),
      it("youtube", "YouTube Premium", { fixed: true, typical: 10.99 }),
      it("apple-tv", "Apple TV", { fixed: true, typical: 9.99 }),
      it("psplus", "PlayStation Plus", { fixed: true, typical: 9.99 }),
      it("gamepass", "Xbox Game Pass", { fixed: true, typical: 20.99 }),
      it("cloud", "iCloud ou Google One", { fixed: true, typical: 2.99 }),
      it("ai", "Assistente de IA", { fixed: true, typical: 20 }),
      it("other-sub", "Outra subscrição", { fixed: true })
    ]
  },
  {
    id: "leisure", label: "Lazer", icon: "gamepad-2", color: "pink", category: "Lazer",
    question: "Quanto gastas por mês a divertir-te?",
    items: [
      it("going-out", "Saídas e jantares", { typical: 60 }),
      it("games", "Jogos", { typical: 20 }),
      it("hobbies", "Hobbies (3D, laser, desporto…)", { typical: 40 }),
      it("trips", "Viagens (média por mês)", { typical: 50 }),
      it("books-cinema", "Livros, cinema e concertos", { typical: 20 })
    ]
  },
  {
    id: "personal", label: "Pessoal", icon: "shirt", color: "amber", category: "Pessoal e roupa",
    question: "E com coisas pessoais?",
    items: [
      it("clothes", "Roupa e calçado", { typical: 40 }),
      it("haircut", "Cabeleireiro e cuidados", { typical: 15 }),
      it("gifts", "Presentes", { typical: 20 }),
      it("education", "Cursos e formação", { fixed: true }),
      it("family", "Ajuda à família", { fixed: true })
    ]
  },
  {
    id: "debts", label: "Dívidas e prestações", icon: "landmark", color: "red", category: "Prestações",
    question: "Tens prestações ou empréstimos a pagar?",
    hint: "Crédito pessoal, cartão, terreno… Cada um fica com as prestações que faltam e a data de fim.",
    debts: true,
    items: []
  },
  {
    id: "unexpected", label: "Imprevistos", icon: "shield", color: "gray", category: "Imprevistos",
    question: "Quanto queres guardar para imprevistos todos os meses?",
    hint: "Uma reserva para avarias, multas ou consultas que não estavam previstas. Uma boa regra são 3 a 5% do salário.",
    single: true,
    items: [it("unexpected", "Imprevistos", {})]
  }
];

export const AREA_BY_ID = Object.fromEntries(FINANCE_AREAS.map(a => [a.id, a]));

/**
 * Turns the answers of the finance flow into budget lines, debts and a savings proposal.
 * answers: {
 *   income,
 *   areas: { [areaId]: { items: { [itemId]: amount }, splitBy?, category?, names?: { [itemId]: label },
 *                        custom?: [{ label, amount, fixed, own }] } },
 *   debts: [{ name, amount, currency, amountEur?, left, paid, payDay }]
 * }
 * `category` and `names` keep the names of an older budget, so past expenses stay linked.
 * A custom item with `own` gets its own line even when it is not fixed.
 */
export function buildBudget(answers) {
  const lines = [];
  const debts = [];
  let essential = 0;
  // Every line needs its own name: expenses, pay days and debts are matched by it. A name already
  // taken (two "Outra despesa", or an area line named like a fixed line) gets the area's name.
  const taken = new Set();
  const uniqueCat = (names, area) => {
    const key = s => String(s || "").trim().toLowerCase();
    const tries = [...names, ...names.map(n => n + " (" + area.label + ")")];
    let cat = tries.find(n => n && !taken.has(key(n)));
    for (let k = 2; !cat; k++) if (!taken.has(key(names[0] + " " + k))) cat = names[0] + " " + k;
    taken.add(key(cat));
    return cat;
  };
  for (const area of FINANCE_AREAS) {
    const a = (answers.areas || {})[area.id] || {};
    const split = area.shareable ? Math.max(1, Number(a.splitBy) || 1) : 1;
    const names = a.names || {};
    let variable = 0;
    const entries = [
      ...area.items.map(i => ({ ...i, label: names[i.id] || i.label, amount: Number((a.items || {})[i.id]) || 0 })),
      ...(a.custom || []).map((c, k) => ({ id: "custom-" + k, label: c.label, fixed: !!c.fixed, own: !!c.own, amount: Number(c.amount) || 0, essential: area.essential }))
    ];
    for (const e of entries) {
      if (!(e.amount > 0)) continue;
      const own = e.amount / split;
      if (e.essential || area.essential) essential += own;
      if (e.fixed || e.own) {
        const line = { cat: uniqueCat([e.label], area), amount: round2(own), area: area.id };
        if (e.fixed) line.fixed = true;
        if (split > 1) { line.splitBy = split; line.sharedTotal = round2(e.amount) }
        lines.push(line);
      } else variable += e.amount;
    }
    if (variable > 0) {
      const line = { cat: uniqueCat([a.category || area.category, area.category, area.label], area), amount: round2(variable / split), area: area.id };
      if (split > 1) { line.splitBy = split; line.sharedTotal = round2(variable) }
      lines.push(line);
    }
  }
  for (const d of answers.debts || []) {
    if (!d.name || !(Number(d.amount) > 0)) continue;
    const eur = d.currency === "BRL" ? Number(d.amountEur) || 0 : Number(d.amount);
    essential += eur;
    const line = { cat: uniqueCat([d.name], AREA_BY_ID.debts), amount: round2(eur), fixed: true, area: "debts" };
    if (d.payDay) line.payDay = Number(d.payDay);
    lines.push(line);
    debts.push({ name: d.name, installments: Number(d.left || 0) + Number(d.paid || 0), paidBefore: Number(d.paid) || 0, amount: Number(d.amount), currency: d.currency || "EUR", category: line.cat, closed: false });
  }
  const income = Number(answers.income) || 0;
  const spend = lines.reduce((s, l) => s + l.amount, 0);
  const free = round2(income - spend);
  return {
    lines, debts, income, spend: round2(spend), free,
    essential: round2(essential),
    emergencyTarget: Math.round((essential * 3) / 50) * 50,
    suggestedSavings: free > 0 ? Math.max(0, Math.floor((free * 0.8) / 10) * 10) : 0
  };
}

function round2(n) { return Math.round((Number(n) || 0) * 100) / 100 }

const lower = s => String(s || "").toLowerCase();
// Fixed lines of an older budget: which item they are (debts are kept apart).
const FIXED_ITEMS = [
  [/terreno|empr[eé]stimo|cr[eé]dito|d[ií]vida/, "debt"],
  [/seguro (do |de )?carro/, "transport", "car-insurance"],
  [/carro|autom[oó]vel/, "transport", "car-loan"],
  [/passe/, "transport", "pass"],
  [/renda|casa|habita/, "home", "rent"],
  [/internet|telem[oó]vel|\btv\b|meo|vodafone|\bnos\b/, "home", "internet"],
  [/condom[ií]nio/, "home", "condo"],
  [/seguro de sa[uú]de/, "health", "health-insurance"],
  [/gin[aá]sio/, "health", "gym"],
  [/netflix/, "subscriptions", "netflix"], [/spotify/, "subscriptions", "spotify"], [/disney/, "subscriptions", "disney"],
  [/hbo/, "subscriptions", "hbo"], [/prime/, "subscriptions", "prime"], [/youtube/, "subscriptions", "youtube"],
  [/subscri/, "subscriptions", "other-sub"]
];
// Any line: which area it belongs to.
const AREAS_BY_NAME = [
  [/casa|renda|contas|luz|[aá]gua|g[aá]s\b/, "home"],
  [/combust|transporte|carro|gasol|portage/, "transport"],
  [/alimenta|supermerc|comida|refei/, "food"],
  [/sa[uú]de|gin[aá]sio|farm[aá]c/, "health"],
  [/subscri/, "subscriptions"],
  [/lazer|jogos|sa[ií]das|hobb/, "leisure"],
  [/pessoal|roupa/, "personal"],
  [/imprevist/, "unexpected"]
];

/**
 * Maps an existing budget (from the old settings) into flow answers, keeping every line's
 * name and amount so the rebuilt budget matches the old one line for line.
 */
export function answersFromBudget(config) {
  const budget = (config && config.budget) || [];
  const areas = {};
  const debts = [];
  const area = id => (areas[id] = areas[id] || { items: {}, names: {} });
  const custom = (id, line) => (area(id).custom = area(id).custom || []).push(line);
  const split = (budget.find(b => b.splitBy) || {}).splitBy || 0;
  if (split > 1) area("home").splitBy = split;
  for (const b of budget) {
    const n = lower(b.cat);
    const amount = Number(b.amount) || 0;
    const total = b.splitBy ? Number(b.sharedTotal) || amount * b.splitBy : amount;
    const byName = (AREAS_BY_NAME.find(r => r[0].test(n)) || [null, "personal"])[1];
    // A home line that was not shared moves to "personal", where nothing is divided.
    const target = id => (id === "home" && split > 1 && !b.splitBy ? "personal" : id);
    if (b.fixed) {
      const rule = FIXED_ITEMS.find(r => r[0].test(n));
      if (rule && rule[1] === "debt") { debts.push({ name: b.cat, amount, currency: "EUR", left: 0, paid: 0, payDay: b.payDay || "" }); continue }
      const id = rule ? target(rule[1]) : target(byName);
      const a = area(id);
      if (rule && id === rule[1] && !a.items[rule[2]]) { a.items[rule[2]] = total; a.names[rule[2]] = b.cat }
      else custom(id, { label: b.cat, amount: id === "home" ? total : amount, fixed: true });
      continue;
    }
    const id = target(byName);
    const a = area(id);
    const first = AREA_BY_ID[id].items.find(i => !i.fixed) || AREA_BY_ID[id].items[0];
    if (!a.category && first && !first.fixed) { a.items[first.id] = (a.items[first.id] || 0) + (id === "home" ? total : amount); a.category = b.cat }
    else custom(id, { label: b.cat, amount: id === "home" ? total : amount, own: true });
  }
  return { income: config && config.monthlyIncome, areas, debts };
}
