// Setup steps: you, your body and how you eat. Every number after this is calculated.
import { ChoiceCards, ChipSelect, CountUp, Stepper } from "../../ui/controls.jsx";
import { BODY_GOALS, PACES, DIET_STYLES, healthyRange, suggestTarget, targetDate, bmi, deriveProfile, nutritionSummary } from "../../lib/body.js";
import { ACTIVITY } from "../../lib/nutrition.js";
import { ageFrom, monthLabel } from "../../lib/dates.js";
import { num0, num1 } from "../../lib/format.js";
import { proteinOptions } from "../../catalog/foods.js";

const GOAL_ICONS = { lose: "flame", recomp: "stretch", maintain: "shield", gain: "training" };

function NameBody({ a, set }) {
  return <input className="text-big" type="text" maxLength={40} autoComplete="given-name" placeholder="O teu nome" value={a.you.name || ""} onChange={e => set("you.name", e.target.value)} aria-label="Nome" />;
}

function SexBody({ a, set }) {
  return <ChoiceCards label="Sexo" value={a.you.sex} onChange={v => set("you.sex", v)} options={[{ id: "m", title: "Homem", icon: "user" }, { id: "f", title: "Mulher", icon: "user" }]} />;
}

function BirthBody({ a, set }) {
  const age = ageFrom(a.you.birthDate);
  return (
    <>
      <input className="date-big" type="date" max={new Date().toISOString().slice(0, 10)} value={a.you.birthDate || ""} onChange={e => set("you.birthDate", e.target.value)} aria-label="Data de nascimento" />
      {age > 0 && <p className="callout">Tens <b>{age} anos</b>. A idade entra no cálculo do metabolismo em repouso.</p>}
    </>
  );
}

function HeightBody({ a, set }) {
  return <Stepper label="Altura" unit="cm" value={a.you.heightCm} onChange={v => set("you.heightCm", v)} min={120} max={220} step={1} />;
}

function WeightBody({ a, set }) {
  const kg = Number(a.body.weightKg), cm = Number(a.you.heightCm);
  const b = bmi(kg, cm);
  const r = healthyRange(cm);
  return (
    <>
      <Stepper label="Peso" unit="kg" value={a.body.weightKg} onChange={v => { set("body.weightKg", v); set("body.weightTouched", true) }} min={35} max={250} step={0.1} decimals={1} />
      {b && r && <p className="callout">IMC de <b>{num1(b)}</b>. Para a tua altura, o intervalo saudável vai de <b>{num1(r.min)}</b> a <b>{num1(r.max)} kg</b>.</p>}
    </>
  );
}

function GoalBody({ a, set }) {
  return (
    <ChoiceCards label="Objetivo" columns={1} value={a.body.goal}
      onChange={v => { set("body.goal", v); set("body.targetKg", suggestTarget(Number(a.body.weightKg), Number(a.you.heightCm), v)) }}
      options={BODY_GOALS.map(([id, title, desc]) => ({ id, title, desc, icon: GOAL_ICONS[id] }))} />
  );
}

function TargetBody({ a, set }) {
  const goal = a.body.goal;
  const kg = Number(a.body.weightKg);
  const target = Number(a.body.targetKg) || suggestTarget(kg, Number(a.you.heightCm), goal);
  const paces = PACES[goal === "gain" ? "gain" : "lose"];
  const when = targetDate(kg, target, goal, a.body.pace);
  const suggested = suggestTarget(kg, Number(a.you.heightCm), goal);
  return (
    <>
      <Stepper label="Peso-alvo" unit="kg" value={target} onChange={v => set("body.targetKg", v)} min={35} max={250} step={0.5} decimals={1} />
      {Math.abs(target - suggested) >= 0.5 && <button type="button" className="btn soft small" style={{ justifySelf: "center" }} onClick={() => set("body.targetKg", suggested)}>Usar a sugestão: {num1(suggested)} kg</button>}
      <p className="field-lbl">A que ritmo?</p>
      <ChoiceCards label="Ritmo" columns={3} value={a.body.pace} onChange={v => set("body.pace", v)}
        options={paces.map(([id, title, perWeek]) => ({ id, title, desc: (goal === "gain" ? "+" : "−") + String(perWeek).replace(".", ",") + " kg por semana" }))} />
      {when && <p className="callout food">Ao ritmo escolhido chegas aos <b>{num1(target)} kg</b> em cerca de <b>{when.weeks} semanas</b>, por volta de <b>{monthLabel(when.date.slice(0, 7))}</b>.</p>}
    </>
  );
}

function ActivityBody({ a, set }) {
  return <ChoiceCards label="Atividade" columns={1} value={Number(a.body.activity)} onChange={v => set("body.activity", v)}
    options={ACTIVITY.map(([v, l], k) => ({ id: v, title: l, icon: ["work", "walk", "run", "bolt"][k] }))} />;
}

function DietBody({ a, set }) {
  return (
    <>
      <ChoiceCards label="Estilo de alimentação" value={a.food.dietStyle} onChange={v => set("food.dietStyle", v)} tone="food"
        options={DIET_STYLES.map(([id, title, desc]) => ({ id, title, desc, icon: { balanced: "salad", moderate: "bread", lowcarb: "meat", vegetarian: "fruit" }[id] }))} />
      <p className="field-lbl">Quantas refeições fazes por dia?</p>
      <ChipSelect label="Refeições por dia" value={Number(a.food.mealsPerDay)} onChange={v => set("food.mealsPerDay", v)} options={[[3, "3"], [4, "4"], [5, "5"], [6, "6"]]} />
    </>
  );
}

function TargetsBody({ a }) {
  const profile = deriveProfile({ ...a.you, ...a.body, ...a.food, heightCm: Number(a.you.heightCm) });
  const s = nutritionSummary(profile, Number(a.body.weightKg));
  if (!s) return <p className="callout">Faltam dados para calcular as metas: confirma a data de nascimento, a altura e o peso.</p>;
  const ideas = proteinOptions(s.proteinPerMeal, [], 3);
  return (
    <>
      <div className="targets">
        <div className="target main"><span className="lbl">Para comer por dia</span><span className="big num"><CountUp value={s.kcal} /> kcal</span><span className="sub">Gastas cerca de {num0(s.base)} kcal num dia sem treino. Nos dias de treino a meta sobe sozinha.</span></div>
        <div className="target"><span className="lbl">Proteína</span><span className="big num"><CountUp value={s.protein} /> g</span><span className="sub muted">{s.proteinPerMeal} g por refeição</span></div>
        <div className="target"><span className="lbl">Água</span><span className="big num">{num1(s.waterMl / 1000)} L</span><span className="sub muted">ao longo do dia</span></div>
        <div className="target"><span className="lbl">Hidratos</span><span className="big num"><CountUp value={s.carbs} /> g</span></div>
        <div className="target"><span className="lbl">Gordura</span><span className="big num"><CountUp value={s.fat} /> g</span></div>
      </div>
      {ideas.length > 0 && (
        <div className="callout food">
          <b>{s.proteinPerMeal} g de proteína numa refeição</b> é, por exemplo:{" "}
          {ideas.map((o, k) => <span key={o.food.id}>{k ? (k === ideas.length - 1 ? " ou " : ", ") : ""}{o.portion ? o.portion.label.toLowerCase() + " de " + o.food.name.toLowerCase() : o.grams + " g de " + o.food.name.toLowerCase()}</span>)}.
        </div>
      )}
    </>
  );
}

export const youSteps = [
  { id: "name", title: "Como te chamas?", hint: "Só para a app te tratar pelo nome.", Body: NameBody },
  { id: "sex", title: "Homem ou mulher?", hint: "O metabolismo calcula-se de forma diferente.", Body: SexBody, valid: a => !!a.you.sex || "Escolhe uma opção." },
  { id: "birth", title: "Quando nasceste?", Body: BirthBody, valid: a => ageFrom(a.you.birthDate) >= 12 || "Indica a data de nascimento." },
  { id: "height", title: "Quanto medes?", Body: HeightBody, valid: a => Number(a.you.heightCm) >= 120 || "Indica a altura." }
];

export const bodySteps = [
  { id: "weight", title: "Quanto pesas hoje?", hint: "De manhã, em jejum, é o valor mais fiel. Vais pesar-te uma vez por semana.", Body: WeightBody, valid: a => Number(a.body.weightKg) >= 35 || "Indica o peso." },
  { id: "goal", title: "O que queres para o teu corpo?", Body: GoalBody, valid: a => !!a.body.goal || "Escolhe um objetivo." },
  { id: "target", title: a => (a.body.goal === "gain" ? "Até que peso queres subir?" : "Até que peso queres descer?"), hint: "Deixei uma sugestão pelo intervalo saudável. Ajusta à vontade.", Body: TargetBody, when: a => a.body.goal === "lose" || a.body.goal === "gain" },
  { id: "activity", title: "Como é o teu dia a dia, sem contar com o treino?", Body: ActivityBody, valid: a => Number(a.body.activity) > 1 || "Escolhe uma opção." }
];

export const foodSteps = [
  { id: "diet", title: "Como gostas de comer?", hint: "Muda a divisão entre hidratos e gordura. A proteína fica sempre alta.", Body: DietBody },
  { id: "targets", title: "As tuas metas diárias", hint: "Calculadas com o teu metabolismo, a atividade e o objetivo.", Body: TargetsBody, cta: "Faz sentido" }
];
