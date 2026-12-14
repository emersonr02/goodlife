// Controls of the new interface: big steppers, choice cards, rings, the day strip,
// action cards, the numpad and the animated numbers.
import { useEffect, useRef, useState } from "react";
import { Ico } from "./icons.jsx";
import { KINDS, inBlock, isSleep } from "../lib/routine.js";
import { num0, num1 } from "../lib/format.js";

const reduced = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const toNumber = v => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : NaN };
const fmt = (n, decimals, trim) => {
  if (!Number.isFinite(n)) return "";
  let s = n.toFixed(decimals);
  if (trim && s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s.replace(".", ",");
};

/** Calls `fn` once, then repeatedly while the pointer is held down (for − / + buttons). */
function useHold(fn) {
  const t = useRef(null), i = useRef(null), f = useRef(fn);
  f.current = fn;
  const stop = () => { clearTimeout(t.current); clearInterval(i.current) };
  useEffect(() => stop, []);
  return {
    onPointerDown: e => { if (e.button !== 0) return; f.current(); t.current = setTimeout(() => { i.current = setInterval(() => f.current(), 70) }, 380) },
    onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
    onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); f.current() } }
  };
}

/** Big number with − and + (hold to repeat). Typing is allowed too, with comma or point. */
export function Stepper({ value, onChange, step = 1, min = 0, max = 9999, decimals = 0, trim = true, unit, label, size = "big", id }) {
  const [text, setText] = useState(fmt(toNumber(value), decimals, trim));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(Number.isFinite(toNumber(value)) && value !== "" && value != null ? fmt(toNumber(value), decimals, trim) : "") }, [value, decimals]);
  const clamp = n => Math.min(max, Math.max(min, Math.round(n / step) * step));
  const bump = dir => { const cur = toNumber(value); const base = Number.isFinite(cur) ? cur : min; onChange(Number(clamp(base + dir * step).toFixed(decimals))) };
  const minus = useHold(() => bump(-1)), plus = useHold(() => bump(1));
  return (
    <div className={"stepper " + size}>
      <button type="button" className="step-btn" aria-label={"Menos " + (unit || "")} {...minus}><Ico name="minus" size={size === "big" ? 26 : 20} /></button>
      <label className="step-val">
        <span className="sr-only">{label}</span>
        <input id={id} className="big num" inputMode="decimal" autoComplete="off" value={text} style={{ width: "calc(" + Math.max(1, text.length) + "ch + 6px)" }}
          onFocus={e => { focused.current = true; e.target.select() }}
          onBlur={() => { focused.current = false; const n = toNumber(text); if (Number.isFinite(n) && text !== "") { const c = Number(clamp(n).toFixed(decimals)); onChange(c); setText(fmt(c, decimals, trim)) } else setText(fmt(toNumber(value), decimals, trim)) }}
          onChange={e => { const v = e.target.value.replace(/[^\d.,]/g, ""); setText(v); const n = toNumber(v); if (Number.isFinite(n) && v !== "" && n >= min && n <= max) onChange(Number(n.toFixed(decimals))) }} />
        {unit && <span className="unit">{unit}</span>}
      </label>
      <button type="button" className="step-btn" aria-label={"Mais " + (unit || "")} {...plus}><Ico name="plus" size={size === "big" ? 26 : 20} /></button>
    </div>
  );
}

/** Large tappable options with an icon, a title and one line of explanation. */
export function ChoiceCards({ options, value, onChange, multi = false, columns = 2, label, tone }) {
  const isOn = id => (multi ? (value || []).includes(id) : value === id);
  const toggle = id => {
    if (!multi) return onChange(id);
    const cur = value || [];
    onChange(cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
  };
  return (
    <div className={"choices cols-" + columns + (tone ? " tone-" + tone : "")} role={multi ? "group" : "radiogroup"} aria-label={label}>
      {options.map(o => (
        <button key={o.id} type="button" className="choice" role={multi ? undefined : "radio"} aria-checked={multi ? undefined : isOn(o.id)} aria-pressed={multi ? isOn(o.id) : undefined} onClick={() => toggle(o.id)}>
          {o.icon && <span className="choice-ico"><Ico name={o.icon} size={24} /></span>}
          <span className="choice-text"><span className="choice-title">{o.title}</span>{o.desc && <span className="choice-desc">{o.desc}</span>}</span>
          <span className="choice-mark" aria-hidden="true"><Ico name="check" size={16} stroke={2.6} /></span>
        </button>
      ))}
    </div>
  );
}

/** Pill chips: single choice by default, several with `multi`. */
export function ChipSelect({ options, value, onChange, multi = false, label, small }) {
  const isOn = id => (multi ? (value || []).includes(id) : value === id);
  return (
    <div className={"chipset" + (small ? " small" : "")} role="group" aria-label={label}>
      {options.map(([id, l]) => (
        <button key={String(id)} type="button" aria-pressed={isOn(id)} onClick={() => {
          if (!multi) return onChange(id);
          const cur = value || [];
          onChange(cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);
        }}>{l}</button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange, label, desc }) {
  return (
    <label className="switch-row">
      <span className="switch-text"><span>{label}</span>{desc && <span className="muted small">{desc}</span>}</span>
      <input type="checkbox" role="switch" checked={!!checked} onChange={e => onChange(e.target.checked)} />
      <span className="switch" aria-hidden="true" />
    </label>
  );
}

/** A number that counts up to its value when it first appears or changes. */
export function CountUp({ value, format = num0, duration = 700 }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (reduced() || !Number.isFinite(value)) { setShown(value); from.current = value; return }
    const start = performance.now(), a = Number.isFinite(from.current) ? from.current : 0, b = value;
    let raf;
    const tick = now => {
      const k = Math.min(1, (now - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setShown(a + (b - a) * e);
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{format(shown)}</>;
}

/* ------------------------------ rings ------------------------------ */
const TONE = { train: "train", food: "food", money: "money", sleep: "sleep" };

export function Ring({ value = 0, tone = "train", size = 76, stroke = 9, over, rest, children, label }) {
  const r = (100 - stroke) / 2, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, value || 0));
  return (
    <div className={"ring2 tone-" + (TONE[tone] || tone) + (over ? " over" : "") + (rest ? " rest" : "")} style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
        <circle cx="50" cy="50" r={r} className="r-track" strokeWidth={stroke} />
        <circle cx="50" cy="50" r={r} className="r-fill" strokeWidth={stroke} strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform="rotate(-90 50 50)" />
      </svg>
      {children && <div className="r-in">{children}</div>}
    </div>
  );
}

const RING_TONE = { train: "train", food: "food", money: "money", sleep: "sleep" };
const RING_ICON = { train: "training", food: "food", money: "money", sleep: "sleep" };

/** The four rings of Hoje. Tapping one opens what it measures. */
export function DayRings({ rings, onPick }) {
  return (
    <div className="dayrings">
      {rings.map(r => (
        <button key={r.id} type="button" className="dayring" onClick={() => onPick && onPick(r)}>
          <Ring value={r.rest ? 0 : r.value} tone={RING_TONE[r.id]} over={r.over} rest={r.rest} size={72} label={r.label + ": " + r.text}>
            <Ico name={r.value >= 1 && !r.over ? "check" : RING_ICON[r.id]} size={22} stroke={r.value >= 1 && !r.over ? 2.6 : 1.9} />
          </Ring>
          <span className="dr-label">{r.label}</span>
          <span className="dr-text num">{r.text}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------------------------- day strip ---------------------------- */
const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return (h || 0) * 60 + (m || 0) };

/**
 * The day as one horizontal band, from waking up to going to bed, each routine block a layer
 * in its colour, with a needle at the current time.
 */
export function DayStrip({ blocks, hm, compact = false, marks = [] }) {
  if (!blocks || !blocks.length) return null;
  const sleep = blocks.find(b => isSleep(b)) || null;
  const dayStart = sleep ? toMin(sleep.end) : toMin(blocks[0].start);
  const dayEnd = sleep ? toMin(sleep.start) + (toMin(sleep.start) < dayStart ? 1440 : 0) : toMin(blocks[blocks.length - 1].end);
  const span = Math.max(60, dayEnd - dayStart);
  const pos = m => { let x = m; if (x < dayStart) x += 1440; return ((x - dayStart) / span) * 100 };
  const items = blocks.filter(b => b !== sleep && b.start && b.end).map(b => {
    const s = pos(toMin(b.start)); let e = pos(toMin(b.end)); if (e <= s) e = 100;
    return { b, s: Math.max(0, s), w: Math.max(0.6, Math.min(100, e) - Math.max(0, s)) };
  });
  const now = hm ? toMin(hm) : null;
  const needle = now != null && (sleep ? !inBlock(sleep, hm) : true) ? pos(now) : null;
  const hours = [];
  for (let h = Math.ceil(dayStart / 60); h * 60 <= dayStart + span; h += compact ? 4 : 3) hours.push(h);
  const pins = marks.map(m => { const s = pos(m.startMin); const e = pos(m.endMin); return { m, s: Math.max(0, s), w: Math.max(1.2, Math.min(100, e) - Math.max(0, s)) } }).filter(x => x.s <= 100);
  return (
    <div className={"daystrip" + (compact ? " compact" : "")} aria-hidden="true">
      {pins.length > 0 && (
        <div className="ds-marks">
          {pins.map(({ m, s, w }, i) => <span key={i} className={"ds-mark k-" + m.kind} style={{ left: s + "%", width: w + "%" }} title={m.start + "–" + m.end + " " + m.title} />)}
        </div>
      )}
      <div className="ds-band">
        {items.map(({ b, s, w }, i) => (
          <span key={i} className={"ds-blk k-" + (b.kind || "home") + (hm && inBlock(b, hm) ? " now" : "") + (b.moved ? " moved" : "")} style={{ left: s + "%", width: w + "%" }} title={b.start + "–" + b.end + " " + b.label} />
        ))}
        {needle != null && needle >= 0 && needle <= 100 && <span className="ds-needle" style={{ left: needle + "%" }} />}
      </div>
      {!compact && (
        <div className="ds-hours">
          {hours.map(h => <span key={h} style={{ left: pos((h * 60) % 1440) + "%" }}>{String(h % 24).padStart(2, "0")}h</span>)}
        </div>
      )}
      {!compact && (
        <div className="ds-legend">
          {KINDS.filter(([k]) => items.some(({ b }) => (b.kind || "home") === k)).map(([k, l]) => <span key={k} className={"k-" + k}>{l}</span>)}
          {needle != null && <span className="now">hora atual</span>}
        </div>
      )}
    </div>
  );
}

/* --------------------------- action card --------------------------- */
const KIND_TONE = { pay: "money", income: "money", sleep: "sleep", weight: "ink", workout: "train", tasks: "ink", food: "food", review: "ink", clash: "alert", slot: "ink", study: "sleep", studyLate: "alert", word: "sleep" };
const KIND_ICON = { pay: "receipt", income: "cash", sleep: "sleep", weight: "weight", workout: "training", tasks: "tasks", food: "food", review: "week", clash: "alert", slot: "routine", study: "study", studyLate: "study", word: "language" };

export function ActionCard({ a, onDo, onDismiss, busy }) {
  return (
    <div className={"action tone-" + (KIND_TONE[a.kind] || "ink")}>
      <span className="act-ico"><Ico name={KIND_ICON[a.kind] || "dots"} size={20} /></span>
      <div className="act-text">
        <span className="act-title">{a.title}</span>
        {a.detail && <span className="act-detail">{a.detail}</span>}
      </div>
      <button type="button" className="act-cta" disabled={busy} onClick={() => onDo(a)}>{a.cta}</button>
      {onDismiss && <button type="button" className="act-x" aria-label={"Hoje não: " + a.title} onClick={() => onDismiss(a)}><Ico name="close" size={16} /></button>}
    </div>
  );
}

/* ------------------------------ numpad ------------------------------ */
/** Amount keypad. `value` is the typed text ("12,5"); at most two decimals. */
export function Numpad({ value, onChange, onEnter }) {
  const press = k => {
    let v = value || "";
    if (k === "back") v = v.slice(0, -1);
    else if (k === ",") { if (!v.includes(",")) v = (v || "0") + "," }
    else {
      if (v.includes(",") && v.split(",")[1].length >= 2) return;
      if (v === "0") v = "";
      if (v.replace(",", "").length >= 7) return;
      v += k;
    }
    onChange(v);
  };
  useEffect(() => {
    const onKey = e => {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (/^\d$/.test(e.key)) { press(e.key); e.preventDefault() }
      else if (e.key === "," || e.key === ".") { press(","); e.preventDefault() }
      else if (e.key === "Backspace") { press("back"); e.preventDefault() }
      else if (e.key === "Enter" && onEnter) { onEnter(); e.preventDefault() }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "back"];
  return (
    <div className="numpad">
      {keys.map(k => (
        <button key={k} type="button" className="np-key" onClick={() => press(k)} aria-label={k === "back" ? "Apagar" : k === "," ? "Vírgula" : k}>
          {k === "back" ? <Ico name="backspace" size={24} /> : k}
        </button>
      ))}
    </div>
  );
}

/* --------------------------- allocation bar --------------------------- */
/** Where a total goes: coloured segments that grow as values are filled in, then what is left. */
export function AllocationBar({ segments, total, leftLabel = "Livre" }) {
  const used = segments.reduce((a, s) => a + Math.max(0, s.value), 0);
  const base = Math.max(total, used, 1);
  const left = total - used;
  return (
    <div className="alloc">
      <div className="alloc-bar">
        {segments.filter(s => s.value > 0).map(s => (
          <span key={s.id} className={"alloc-seg c-" + s.color + (s.active ? " active" : "")} style={{ width: (s.value / base) * 100 + "%" }} title={s.label} />
        ))}
        {left > 0 && <span className="alloc-seg free" style={{ width: (left / base) * 100 + "%" }} />}
      </div>
      <div className="alloc-legend">
        {segments.filter(s => s.value > 0).map(s => <span key={s.id} className={"c-" + s.color}>{s.label} <b className="num">{num0(s.value)} €</b></span>)}
        <span className={"free" + (left < 0 ? " over" : "")}>{left < 0 ? "A mais" : leftLabel} <b className="num">{num0(Math.abs(left))} €</b></span>
      </div>
    </div>
  );
}

