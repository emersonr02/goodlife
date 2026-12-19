// Body front and back, each muscle coloured by how tired it is now, with the % per muscle.
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { Card } from "./kit.jsx";
import { MUSCLES, fatigueMap, fatigueTone } from "../lib/fatigue.js";

const E = (cx, cy, rx, ry) => ({ cx, cy, rx, ry });
const pair = (m, l, r) => [[m, l], [m, r]];
// [muscle, ellipse] for each side of the body; x is mirrored around 60
const mirror = (m, cx, cy, rx, ry) => pair(m, E(cx, cy, rx, ry), E(120 - cx, cy, rx, ry));
const FRONT = [
  ...mirror("frontDelt", 37, 56, 8, 9), ...mirror("sideDelt", 29, 60, 4.5, 9), ...mirror("chest", 49, 66, 11, 9),
  ...mirror("biceps", 30, 85, 5.5, 12), ...mirror("forearms", 26, 113, 4.5, 14), ["abs", { x: 51, y: 77, w: 18, h: 44 }],
  ...mirror("quads", 49, 158, 8.5, 25), ...mirror("calves", 48, 212, 5.5, 15)
];
const BACK = [
  ["traps", { points: "60,40 45,52 60,72 75,52" }], ...mirror("rearDelt", 37, 57, 8, 8), ...mirror("triceps", 30, 85, 5.5, 12),
  ...mirror("forearms", 26, 113, 4.5, 14), ...mirror("lats", 47, 84, 9, 17), ["lowerBack", { x: 53, y: 100, w: 14, h: 20 }],
  ...mirror("glutes", 50, 132, 10.5, 10), ...mirror("hamstrings", 49, 165, 8.5, 21), ...mirror("calves", 48, 211, 6.5, 16)
];

function Silhouette() {
  return (
    <g className="fm-body">
      <circle cx="60" cy="20" r="12" />
      <rect x="54" y="30" width="12" height="10" rx="3" />
      <path d="M38 44 Q60 38 82 44 L88 70 Q82 100 76 124 L72 140 L48 140 L44 124 Q38 100 32 70 Z" />
      <rect x="21" y="48" width="14" height="44" rx="7" transform="rotate(8 28 70)" />
      <rect x="85" y="48" width="14" height="44" rx="7" transform="rotate(-8 92 70)" />
      <rect x="19" y="92" width="12" height="40" rx="6" transform="rotate(6 25 112)" />
      <rect x="89" y="92" width="12" height="40" rx="6" transform="rotate(-6 95 112)" />
      <rect x="39" y="130" width="20" height="60" rx="9" />
      <rect x="61" y="130" width="20" height="60" rx="9" />
      <rect x="40" y="190" width="16" height="48" rx="7" />
      <rect x="64" y="190" width="16" height="48" rx="7" />
    </g>
  );
}

function Figure({ parts, map, sel, onPick, label }) {
  return (
    <figure className="fm-fig">
      <svg viewBox="0 0 120 245" role="img" aria-label={label}>
        <Silhouette />
        {parts.map(([m, s], i) => {
          const p = { className: "fm-m " + fatigueTone(map[m].pct) + (sel === m ? " sel" : ""), onClick: () => onPick(m) };
          const t = <title>{MUSCLES[m].label + ": " + map[m].pct + "%"}</title>;
          return s.points ? <polygon key={i} points={s.points} {...p}>{t}</polygon>
            : s.w ? <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx="5" {...p}>{t}</rect>
            : <ellipse key={i} {...s} {...p}>{t}</ellipse>;
        })}
      </svg>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export function FatigueMap() {
  const d = useData();
  const [sel, setSel] = useState(null);
  const map = useMemo(() => fatigueMap(d.workouts), [d.workouts]);
  const tired = Object.entries(map).filter(([, v]) => v.pct > 0).sort((a, b) => b[1].pct - a[1].pct);
  const pick = m => setSel(sel === m ? null : m);
  return (
    <Card title="Fadiga muscular" aside={tired.length ? tired.length + " músculos em recuperação" : "tudo recuperado"}>
      <div className="fm-figs">
        <Figure parts={FRONT} map={map} sel={sel} onPick={pick} label="Frente" />
        <Figure parts={BACK} map={map} sel={sel} onPick={pick} label="Costas" />
      </div>
      {sel && <p className="fm-sel"><b>{MUSCLES[sel].label}</b>: {map[sel].pct}% {map[sel].pct ? ", pronto em ~" + map[sel].readyInH + " h" : ", recuperado"}</p>}
      <div className="fm-legend" aria-hidden="true"><span className="fresh">Recuperado</span><span className="low">Leve</span><span className="mid">Moderada</span><span className="high">Alta</span></div>
      {tired.length > 0 && (
        <ul className="fm-list">
          {tired.slice(0, 8).map(([m, v]) => (
            <li key={m}><span className={"fm-dot " + fatigueTone(v.pct)} /><span>{MUSCLES[m].label}</span><b className="num">{v.pct}%</b><span className="muted small num">~{v.readyInH} h</span></li>
          ))}
        </ul>
      )}
    </Card>
  );
}
