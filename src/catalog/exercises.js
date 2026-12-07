// Exercise catalogue used by the program generator, the swap sheet and the workout mode.
//
// Every exercise fills one or more "slots" (a movement pattern or a muscle job). Inside a slot,
// list order is the preference order for a well-equipped gym; the generator re-ranks for level,
// equipment, limitations and variety. `needs` lists equipment that must ALL be available
// (an empty list means body weight only). `avoid` lists limitations the exercise can aggravate.

export const EQUIPMENT = [
  { id: "barbell", label: "Barra e discos", icon: "barbell" },
  { id: "rack", label: "Rack de agachamento", icon: "box-model" },
  { id: "bench", label: "Banco", icon: "armchair-2" },
  { id: "dumbbells", label: "Halteres", icon: "barbell" },
  { id: "kettlebell", label: "Kettlebell", icon: "kettlebell" },
  { id: "cable", label: "Polia / cabos", icon: "line" },
  { id: "machines", label: "Máquinas (leg press, extensora, peck deck…)", icon: "settings-cog" },
  { id: "pullupbar", label: "Barra de elevações", icon: "minus" },
  { id: "dipbars", label: "Paralelas", icon: "equal" },
  { id: "bands", label: "Elásticos", icon: "infinity" },
  { id: "trx", label: "Fitas de suspensão / argolas", icon: "link" },
  { id: "cardio", label: "Passadeira, bicicleta ou remo", icon: "bike" }
];

export const FULL_GYM = EQUIPMENT.map(e => e.id);

export const HOME_PRESETS = [
  { id: "none", label: "Nada, só o corpo", equipment: [] },
  { id: "bands", label: "Elásticos", equipment: ["bands"] },
  { id: "dumbbells", label: "Halteres", equipment: ["dumbbells"] },
  { id: "db-bench", label: "Halteres e banco", equipment: ["dumbbells", "bench"] },
  { id: "home-gym", label: "Ginásio em casa (barra, rack, banco, halteres)", equipment: ["barbell", "rack", "bench", "dumbbells", "pullupbar"] }
];

export const LIMITATIONS = [
  { id: "knee", label: "Joelhos" },
  { id: "shoulder", label: "Ombros" },
  { id: "lowback", label: "Lombar" }
];

/** Slot → what it trains, whether it is a compound lift, and which slot to fall back to. */
export const SLOTS = {
  "press-h": { muscle: "Peito", compound: true },
  "press-incline": { muscle: "Peito superior", compound: true, fallback: "press-h" },
  "press-chest2": { muscle: "Peito", compound: true, fallback: "press-h" },
  "fly": { muscle: "Peito", fallback: "press-h" },
  "pull-v": { muscle: "Costas (largura)", compound: true, fallback: "pull-h" },
  "pull-h": { muscle: "Costas (espessura)", compound: true, fallback: "pull-v" },
  "pullover": { muscle: "Dorsais", fallback: "pull-v" },
  "rear-delt": { muscle: "Ombro posterior", fallback: "pull-h" },
  "traps": { muscle: "Trapézio" },
  "press-v": { muscle: "Ombros", compound: true },
  "lateral": { muscle: "Ombro lateral" },
  "front-raise": { muscle: "Ombro anterior", fallback: "lateral" },
  "biceps": { muscle: "Bíceps" },
  "biceps-hammer": { muscle: "Bíceps e antebraço", fallback: "biceps" },
  "biceps-incline": { muscle: "Bíceps", fallback: "biceps" },
  "triceps": { muscle: "Tríceps" },
  "triceps-compound": { muscle: "Tríceps", compound: true, fallback: "triceps" },
  "squat": { muscle: "Quadríceps e glúteos", compound: true, fallback: "lunge" },
  "leg-press": { muscle: "Quadríceps", compound: true, fallback: "squat" },
  "hinge": { muscle: "Posteriores e glúteos", compound: true, fallback: "glute" },
  "lunge": { muscle: "Pernas (unilateral)", compound: true, fallback: "squat" },
  "quad-iso": { muscle: "Quadríceps", fallback: "lunge" },
  "ham-iso": { muscle: "Posteriores da coxa", fallback: "hinge" },
  "glute": { muscle: "Glúteos", fallback: "hinge" },
  "calves": { muscle: "Gémeos" },
  "core": { muscle: "Abdominais" },
  "cardio": { muscle: "Cardio" }
};

const x = (id, name, slots, needs, o = {}) => ({ id, name, slots, needs, level: o.level || 1, avoid: o.avoid || [], timed: !!o.timed, uni: !!o.uni, tip: o.tip || "" });

export const EXERCISES = [
  // ---------- chest ----------
  x("bench-bb", "Supino reto com barra", ["press-h"], ["barbell", "bench"], { level: 2, avoid: ["shoulder"], tip: "Omoplatas juntas, pés firmes; a barra toca no peito e sobe na linha dos ombros." }),
  x("bench-db", "Supino reto com halteres", ["press-h"], ["dumbbells", "bench"], { tip: "Desce os halteres até ao nível do peito, cotovelos a ~45° do tronco." }),
  x("chest-press-machine", "Supino na máquina", ["press-h", "press-chest2"], ["machines"], { tip: "Ajusta o banco para as pegas ficarem à altura do meio do peito." }),
  x("bench-smith", "Supino reto na Smith", ["press-h"], ["machines"]),
  x("pushup", "Flexões", ["press-h"], [], { tip: "Corpo em prancha; desce até o peito quase tocar no chão." }),
  x("incline-db", "Supino inclinado com halteres", ["press-incline"], ["dumbbells", "bench"], { tip: "Banco a 30°; controla a descida 2 segundos." }),
  x("incline-bb", "Supino inclinado com barra", ["press-incline"], ["barbell", "bench"], { level: 2, avoid: ["shoulder"] }),
  x("incline-smith", "Supino inclinado na Smith", ["press-incline"], ["machines"]),
  x("pushup-feet-up", "Flexões com pés elevados", ["press-incline"], [], { level: 2 }),
  x("decline-machine", "Supino declinado ou máquina", ["press-chest2"], ["machines"]),
  x("dips-chest", "Fundos nas paralelas (tronco inclinado)", ["press-chest2", "triceps-compound"], ["dipbars"], { level: 2, avoid: ["shoulder"] }),
  x("pec-deck", "Peck deck (voador)", ["fly"], ["machines"], { tip: "Cotovelos ligeiramente fletidos; aperta o peito 1 segundo no fim." }),
  x("crossover", "Crossover no cabo", ["fly"], ["cable"], { tip: "Ligeiramente inclinado à frente; junta as mãos à frente do peito." }),
  x("fly-db", "Aberturas com halteres", ["fly"], ["dumbbells", "bench"], { avoid: ["shoulder"] }),
  x("fly-band", "Aberturas com elástico", ["fly"], ["bands"]),
  x("pushup-wide", "Flexões com mãos afastadas", ["fly"], []),

  // ---------- back ----------
  x("lat-pulldown", "Puxada à frente", ["pull-v"], ["cable"], { tip: "Puxa a barra até ao queixo levando os cotovelos para baixo e para trás." }),
  x("pullup", "Elevações", ["pull-v"], ["pullupbar"], { level: 2, tip: "Começa com os braços esticados e sobe até o queixo passar a barra." }),
  x("pullup-assisted", "Elevações assistidas", ["pull-v"], ["machines"]),
  x("pullup-band", "Elevações com elástico de assistência", ["pull-v"], ["pullupbar", "bands"]),
  x("chinup", "Elevações com pegada supinada", ["pull-v", "biceps"], ["pullupbar"], { level: 2 }),
  x("band-pulldown", "Puxada com elástico", ["pull-v"], ["bands"]),
  x("row-cable", "Remada sentada no cabo", ["pull-h"], ["cable"], { tip: "Peito alto; puxa até ao umbigo e junta as omoplatas." }),
  x("row-bb", "Remada curvada com barra", ["pull-h"], ["barbell"], { level: 2, avoid: ["lowback"], tip: "Tronco a ~45°, costas neutras; barra até ao umbigo." }),
  x("row-db", "Remada unilateral com halter", ["pull-h"], ["dumbbells", "bench"], { tip: "Apoia joelho e mão no banco; puxa o halter até à anca." }),
  x("row-machine", "Remada na máquina", ["pull-h"], ["machines"]),
  x("row-chest-supported", "Remada com apoio no peito", ["pull-h"], ["dumbbells", "bench"]),
  x("row-inverted-trx", "Remada invertida nas fitas", ["pull-h"], ["trx"]),
  x("row-inverted-bar", "Remada invertida na barra", ["pull-h"], ["barbell", "rack"]),
  x("row-kb", "Remada com kettlebell", ["pull-h"], ["kettlebell"]),
  x("row-band", "Remada com elástico", ["pull-h"], ["bands"]),
  x("pullover-cable", "Pullover no cabo", ["pullover"], ["cable"]),
  x("pullover-db", "Pullover com halter", ["pullover"], ["dumbbells", "bench"], { avoid: ["shoulder"] }),
  x("reverse-pec-deck", "Peck deck invertido", ["rear-delt"], ["machines"]),
  x("face-pull", "Face pull", ["rear-delt"], ["cable"], { tip: "Puxa a corda para a cara com os cotovelos altos." }),
  x("reverse-fly-db", "Aberturas invertidas com halteres", ["rear-delt"], ["dumbbells"]),
  x("face-pull-band", "Face pull com elástico", ["rear-delt"], ["bands"]),
  x("ytw", "Y-T-W deitado no chão", ["rear-delt"], []),
  x("shrug-db", "Encolhimentos com halteres", ["traps"], ["dumbbells"]),
  x("shrug-bb", "Encolhimentos com barra", ["traps"], ["barbell"]),

  // ---------- shoulders ----------
  x("ohp-db", "Desenvolvimento com halteres", ["press-v"], ["dumbbells"], { tip: "Sentado com encosto; sobe até quase esticar os braços." }),
  x("ohp-bb", "Desenvolvimento militar com barra", ["press-v"], ["barbell"], { level: 2, avoid: ["shoulder", "lowback"] }),
  x("ohp-machine", "Desenvolvimento na máquina", ["press-v"], ["machines"]),
  x("ohp-kb", "Desenvolvimento com kettlebell", ["press-v"], ["kettlebell"]),
  x("ohp-band", "Desenvolvimento com elástico", ["press-v"], ["bands"]),
  x("pike-pushup", "Flexões em pique", ["press-v"], [], { level: 2, avoid: ["shoulder"] }),
  x("lateral-db", "Elevação lateral", ["lateral"], ["dumbbells"], { tip: "Sobe até à altura dos ombros com os cotovelos ligeiramente à frente." }),
  x("lateral-cable", "Elevação lateral no cabo", ["lateral"], ["cable"]),
  x("lateral-machine", "Elevação lateral na máquina", ["lateral"], ["machines"]),
  x("lateral-band", "Elevação lateral com elástico", ["lateral"], ["bands"]),
  x("front-raise-db", "Elevação frontal", ["front-raise"], ["dumbbells"]),
  x("front-raise-band", "Elevação frontal com elástico", ["front-raise"], ["bands"]),

  // ---------- arms ----------
  x("curl-bb", "Rosca direta com barra", ["biceps"], ["barbell"], { tip: "Cotovelos colados ao tronco; sem balançar." }),
  x("curl-db", "Rosca alternada com halteres", ["biceps"], ["dumbbells"]),
  x("curl-cable", "Rosca no cabo", ["biceps"], ["cable"]),
  x("curl-machine", "Rosca Scott na máquina", ["biceps"], ["machines"]),
  x("curl-band", "Rosca com elástico", ["biceps"], ["bands"]),
  x("curl-kb", "Rosca com kettlebell", ["biceps"], ["kettlebell"]),
  x("hammer-db", "Rosca martelo", ["biceps-hammer"], ["dumbbells"]),
  x("hammer-rope", "Rosca martelo com corda", ["biceps-hammer"], ["cable"]),
  x("hammer-band", "Rosca martelo com elástico", ["biceps-hammer"], ["bands"]),
  x("curl-incline", "Rosca inclinada com halteres", ["biceps-incline"], ["dumbbells", "bench"]),
  x("pushdown-rope", "Tríceps na polia com corda", ["triceps"], ["cable"], { tip: "Cotovelos fixos ao lado do tronco; abre a corda no fim." }),
  x("skullcrusher", "Tríceps testa", ["triceps"], ["barbell", "bench"], { level: 2 }),
  x("overhead-ext-db", "Extensão de tríceps acima da cabeça", ["triceps"], ["dumbbells"], { avoid: ["shoulder"] }),
  x("overhead-ext-cable", "Tríceps francês no cabo", ["triceps"], ["cable"]),
  x("kickback-db", "Coice de tríceps com halter", ["triceps"], ["dumbbells"]),
  x("triceps-machine", "Tríceps na máquina", ["triceps"], ["machines"]),
  x("triceps-band", "Extensão de tríceps com elástico", ["triceps"], ["bands"]),
  x("dips", "Fundos nas paralelas", ["triceps-compound"], ["dipbars"], { level: 2, avoid: ["shoulder"] }),
  x("bench-dips", "Mergulho no banco", ["triceps-compound"], ["bench"], { avoid: ["shoulder"] }),
  x("close-grip-bench", "Supino com pegada fechada", ["triceps-compound"], ["barbell", "bench"], { level: 2 }),
  x("diamond-pushup", "Flexões diamante", ["triceps-compound"], [], { level: 2 }),

  // ---------- legs ----------
  x("squat-bb", "Agachamento livre", ["squat"], ["barbell", "rack"], { level: 2, avoid: ["lowback"], tip: "Peito alto, joelhos na direção dos pés; desce até as coxas ficarem paralelas." }),
  x("hack-squat", "Hack squat", ["squat"], ["machines"]),
  x("squat-smith", "Agachamento na Smith", ["squat"], ["machines"]),
  x("front-squat", "Agachamento frontal", ["squat"], ["barbell", "rack"], { level: 3, avoid: ["lowback"] }),
  x("goblet-db", "Agachamento goblet", ["squat"], ["dumbbells"], { tip: "Halter junto ao peito; desce entre os joelhos." }),
  x("goblet-kb", "Agachamento goblet com kettlebell", ["squat"], ["kettlebell"]),
  x("squat-bw", "Agachamento com peso corporal", ["squat"], []),
  x("leg-press", "Leg press", ["leg-press"], ["machines"], { tip: "Pés à largura dos ombros; não tires a lombar do encosto." }),
  x("rdl-bb", "Peso morto romeno com barra", ["hinge"], ["barbell"], { level: 2, avoid: ["lowback"], tip: "Anca para trás, joelhos ligeiramente fletidos, barra junto às pernas." }),
  x("rdl-db", "Stiff com halteres", ["hinge"], ["dumbbells"], { avoid: ["lowback"] }),
  x("deadlift", "Peso morto", ["hinge"], ["barbell"], { level: 3, avoid: ["lowback"] }),
  x("kb-swing", "Kettlebell swing", ["hinge"], ["kettlebell"], { level: 2, avoid: ["lowback"] }),
  x("back-extension", "Hiperextensões lombares", ["hinge"], ["machines"], { avoid: ["lowback"] }),
  x("single-leg-rdl", "Peso morto a uma perna", ["hinge"], [], { level: 2, uni: true }),
  x("bulgarian", "Agachamento búlgaro", ["lunge"], ["bench"], { avoid: ["knee"], uni: true, tip: "Pé de trás no banco; desce a direito sem o joelho passar muito à frente." }),
  x("lunge-db", "Afundos com halteres", ["lunge"], ["dumbbells"], { avoid: ["knee"], uni: true }),
  x("step-up", "Subida ao banco com halteres", ["lunge"], ["dumbbells", "bench"], { uni: true }),
  x("lunge-smith", "Afundos na Smith", ["lunge"], ["machines"], { avoid: ["knee"], uni: true }),
  x("lunge-bw", "Afundos", ["lunge"], [], { avoid: ["knee"], uni: true }),
  x("leg-extension", "Cadeira extensora", ["quad-iso"], ["machines"]),
  x("leg-extension-band", "Extensão de pernas com elástico", ["quad-iso"], ["bands"]),
  x("wall-sit", "Cadeira na parede", ["quad-iso"], [], { timed: true }),
  x("leg-curl", "Mesa flexora", ["ham-iso"], ["machines"]),
  x("leg-curl-seated", "Flexora sentada", ["ham-iso"], ["machines"]),
  x("leg-curl-band", "Flexão de pernas com elástico", ["ham-iso"], ["bands"]),
  x("leg-curl-slider", "Flexão de pernas deslizante no chão", ["ham-iso"], [], { level: 2 }),
  x("hip-thrust-bb", "Hip thrust com barra", ["glute"], ["barbell", "bench"]),
  x("hip-thrust-machine", "Hip thrust na máquina", ["glute"], ["machines"]),
  x("hip-thrust-db", "Hip thrust com halter", ["glute"], ["dumbbells", "bench"]),
  x("abduction-machine", "Abdução na máquina", ["glute"], ["machines"]),
  x("glute-bridge", "Ponte de glúteos", ["glute"], []),
  x("abduction-band", "Abdução com elástico", ["glute"], ["bands"]),
  x("calf-standing", "Gémeos em pé", ["calves"], ["machines"], { tip: "Pausa 1 segundo em baixo e em cima." }),
  x("calf-seated", "Gémeos sentado", ["calves"], ["machines"]),
  x("calf-db", "Gémeos com halteres", ["calves"], ["dumbbells"]),
  x("calf-bw", "Gémeos num degrau", ["calves"], []),

  // ---------- core ----------
  x("cable-crunch", "Abdominais na polia", ["core"], ["cable"]),
  x("hanging-leg-raise", "Elevação de pernas suspenso", ["core"], ["pullupbar"], { level: 2 }),
  x("plank", "Prancha", ["core"], [], { timed: true, tip: "Corpo em linha reta, abdominais e glúteos contraídos." }),
  x("dead-bug", "Dead bug", ["core"], []),
  x("pallof-cable", "Pallof press no cabo", ["core"], ["cable"]),
  x("pallof-band", "Pallof press com elástico", ["core"], ["bands"]),
  x("side-plank", "Prancha lateral", ["core"], [], { timed: true }),
  x("crunch", "Abdominais crunch", ["core"], []),
  x("leg-raise", "Elevação de pernas deitado", ["core"], [], { avoid: ["lowback"] }),

  // ---------- cardio ----------
  x("incline-walk", "Caminhada inclinada na passadeira", ["cardio"], ["cardio"], { timed: true }),
  x("bike", "Bicicleta", ["cardio"], ["cardio"], { timed: true }),
  x("rower", "Remo", ["cardio"], ["cardio"], { timed: true }),
  x("brisk-walk", "Caminhada rápida", ["cardio"], [], { timed: true })
];

export const EXERCISE_BY_ID = Object.fromEntries(EXERCISES.map(e => [e.id, e]));
const norm = s => String(s || "").trim().toLowerCase();
export const findExerciseByName = name => EXERCISES.find(e => norm(e.name) === norm(name)) || null;
