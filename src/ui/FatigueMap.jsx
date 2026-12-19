// Body front and back, each muscle coloured by how tired it is now, with the % per muscle.
import { useMemo, useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { Card } from "./kit.jsx";
import { MUSCLES, fatigueMap, fatigueTone } from "../lib/fatigue.js";

// Original anatomical drawing (viewBox 200 × 420). Each muscle is drawn for the left half of the
// figure and mirrored around x = 100; lines inside are decoration only.
const SIL = "M100 70 L86 70 Q66 72 52 80 Q38 88 36 108 L34 140 Q30 172 26 202 L22 234 Q19 252 15 262 Q9 274 15 283 Q24 288 30 278 L37 258 Q46 232 50 208 L57 172 Q60 160 62 152 L62 198 Q55 218 57 236 L55 284 Q53 324 60 354 L64 394 Q58 406 66 412 L90 412 Q94 402 88 394 L87 354 Q92 320 92 290 L95 250 L100 250 Z";
const FRONT = [
  ["frontDelt", "M72 78 Q52 80 46 96 Q46 110 52 120 Q62 102 78 90 Z"],
  ["sideDelt", "M44 96 Q37 108 41 124 Q49 120 51 108 Z"],
  ["chest", "M99 82 L76 84 Q60 94 62 114 Q74 130 99 126 Z"],
  ["biceps", "M50 122 Q39 140 41 162 Q49 170 58 160 Q62 140 57 123 Z"],
  ["forearms", "M41 168 Q31 198 26 230 Q32 238 40 230 Q51 200 56 170 Z"],
  ["abs", "M99 130 L81 132 Q77 166 81 202 L99 207 Z"],
  ["abs", "M78 132 Q64 142 64 174 Q68 196 79 202 Q74 164 78 132 Z"],
  ["quads", "M63 226 Q55 262 61 306 Q72 324 86 310 Q92 272 92 238 Q82 226 63 226 Z"],
  ["calves", "M63 330 Q57 356 65 388 L78 390 Q84 358 82 332 Z"]
];
const FRONT_LINES = "M82 150 L99 150 M82 170 L99 170 M82 189 L99 189";
const BACK = [
  ["traps", "M100 58 L88 64 Q72 72 64 82 L100 142 Z"],
  ["rearDelt", "M66 80 Q48 84 42 100 Q42 116 50 122 Q60 104 74 90 Z"],
  ["lats", "M76 90 Q58 110 62 152 Q76 182 99 188 L99 144 Q84 120 76 90 Z"],
  ["lowerBack", "M99 152 L84 162 Q82 182 88 200 L99 202 Z"],
  ["triceps", "M50 124 Q39 142 41 162 Q49 170 58 160 Q62 140 57 125 Z"],
  ["forearms", "M41 168 Q31 198 26 230 Q32 238 40 230 Q51 200 56 170 Z"],
  ["glutes", "M99 206 Q70 202 62 226 Q62 254 82 260 Q99 260 99 240 Z"],
  ["hamstrings", "M61 264 Q57 292 63 316 Q76 326 86 314 Q91 286 90 264 Z"],
  ["calves", "M63 322 Q53 348 65 380 Q75 388 84 376 Q89 348 85 324 Z"]
];
const BACK_LINES = "M100 64 L100 236";
const MIRROR = "translate(200 0) scale(-1 1)";

function Figure({ parts, lines, map, sel, onPick, label }) {
  const draw = flip => parts.map(([m, d], i) => (
    <path key={(flip ? "r" : "l") + i} d={d} className={"fm-m " + fatigueTone(map[m].pct) + (sel === m ? " sel" : "")} onClick={() => onPick(m)}>
      <title>{MUSCLES[m].label + ": " + map[m].pct + "%"}</title>
    </path>
  ));
  return (
    <figure className="fm-fig">
      <svg viewBox="6 6 188 412" role="img" aria-label={label}>
        <g className="fm-body">
          <path d={SIL} /><path d={SIL} transform={MIRROR} />
          <ellipse cx="100" cy="38" rx="19" ry="24" />
          <path d="M90 58 L110 58 L113 74 L87 74 Z" />
        </g>
        <g>{draw(false)}</g>
        <g transform={MIRROR}>{draw(true)}</g>
        <path className="fm-lines" d={lines} />
        <path className="fm-lines" d={lines} transform={MIRROR} />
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
        <Figure parts={FRONT} lines={FRONT_LINES} map={map} sel={sel} onPick={pick} label="Frente" />
        <Figure parts={BACK} lines={BACK_LINES} map={map} sel={sel} onPick={pick} label="Costas" />
      </div>
      {sel && <p className="fm-sel"><b>{MUSCLES[sel].label}</b>: {map[sel].pct}% {map[sel].pct ? ", pronto em ~" + map[sel].readyInH + " h" : ", recuperado"}</p>}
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
