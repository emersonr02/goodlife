import { useEffect, useRef, useState } from "react";
import { monthLabel, shiftMonth } from "../lib/dates.js";
import { pushBack } from "../native/bridge.js";
import { pct } from "../lib/format.js";
import { Ico } from "./icons.jsx";

export function Card({ title, aside, children, className = "", style }) {
  return (
    <section className={"card " + className} style={style}>
      {(title || aside) && <div className="card-head">{title && <h2>{title}</h2>}{aside && <span className="muted small">{aside}</span>}</div>}
      {children}
    </section>
  );
}

/** Screen title, an optional status line under it, and actions on the right. */
export function PageHead({ kicker, title, sub, children }) {
  return (
    <div className="pagehead">
      <div>{kicker && <p className="muted small kicker">{kicker}</p>}<h1>{title}</h1>{sub && <p className="pagehead-sub">{sub}</p>}</div>
      {children}
    </div>
  );
}

/** The main action of an area screen: wide, in the area's colour (food, money, train, sleep). */
export function AreaAction({ tone, icon = "plus", onClick, href, children }) {
  const inner = <><Ico name={icon} size={20} />{children}</>;
  return href
    ? <a className={"btn lg block area-cta " + tone} href={href}>{inner}</a>
    : <button type="button" className={"btn lg block area-cta " + tone} onClick={onClick}>{inner}</button>;
}

export function Tile({ label, value, sub, tone = "", children }) {
  return (
    <div className={"tile " + tone}>
      <span className="muted small">{label}</span>
      <span className="v">{value}</span>
      {sub && <span className="muted small">{sub}</span>}
      {children}
    </div>
  );
}

export function Bar({ label, right, value, max, tone, sub }) {
  const p = pct(value, max);
  return (
    <div className="bar-row">
      <div className="bar-top"><span>{label}{sub && <span className="muted small"> {sub}</span>}</span><span className="num">{right}</span></div>
      <div className="track"><div className={"fill " + (tone || "")} style={{ width: p + "%" }} /></div>
    </div>
  );
}

export const Pill = ({ tone = "", children }) => <span className={"pill " + tone}>{children}</span>;

export function MonthNav({ value, onChange }) {
  return (
    <div className="monthnav">
      <button className="btn icon" onClick={() => onChange(shiftMonth(value, -1))} aria-label="Mês anterior">‹</button>
      <strong>{monthLabel(value)}</strong>
      <button className="btn icon" onClick={() => onChange(shiftMonth(value, 1))} aria-label="Mês seguinte">›</button>
    </div>
  );
}

/** Two-tap delete: first tap arms, second confirms; disarms after 4 s. */
export function DeleteButton({ onConfirm, label = "Apagar" }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t) }, [armed]);
  return (
    <button type="button" className={"del" + (armed ? " armed" : "")} aria-label={label}
      onClick={() => { if (armed) { setArmed(false); onConfirm() } else setArmed(true) }}>
      {armed ? "Apagar?" : "×"}
    </button>
  );
}

export function Field({ label, children, wide, hint }) {
  return <label className={"fld" + (wide ? " wide" : "")}>{label}{children}{hint && <span className="hint">{hint}</span>}</label>;
}

export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

export function Chips({ options, value, onChange, label }) {
  return (
    <div className="subtabs" role="group" aria-label={label}>
      {options.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>)}
    </div>
  );
}

export function Stars({ value = 0, onChange, label }) {
  return (
    <span className="stars" role="group" aria-label={label || "Nota"}>
      {[1, 2, 3, 4, 5].map(r => (
        <button key={r} type="button" className={value >= r ? "on" : ""} aria-label={r + " de 5"} onClick={() => onChange(value === r ? 0 : r)}>★</button>
      ))}
    </span>
  );
}

export const Empty = ({ children }) => <p className="empty">{children}</p>;

/** Bottom sheet on phones, centered dialog on wide screens. */
export function Sheet({ open, onClose, title, children, focusFirst = false }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const onKey = e => { if (e.key === "Escape") closeRef.current() };
    document.addEventListener("keydown", onKey);
    const popBack = pushBack(() => closeRef.current());
    // On phones, focusing a field opens the keyboard over the sheet, so only forms ask for it.
    const first = focusFirst && ref.current && ref.current.querySelector("input,select,textarea");
    setTimeout(() => (first || ref.current) && (first || ref.current).focus({ preventScroll: true }), 30);
    return () => { document.removeEventListener("keydown", onKey); popBack() };
  }, [open]);
  if (!open) return null;
  return (
    <div className="sheet-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div className="sheet-head"><h2>{title}</h2><button className="btn ghost icon sheet-close" onClick={onClose} aria-label="Fechar"><Ico name="close" /></button></div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

/** Number input that keeps the typed text (so "7," or "" are allowed while typing). */
export function NumInput({ value, onChange, ...rest }) {
  return <input type="number" inputMode="decimal" value={value ?? ""} onChange={e => onChange(e.target.value)} {...rest} />;
}

/** A full-width delete at the bottom of an edit sheet: the first tap arms it, the second deletes. */
export function DeleteBlock({ onConfirm, text = "Apagar" }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t) }, [armed]);
  return (
    <button type="button" className={"btn block del-block" + (armed ? " armed" : "")} onClick={() => { if (armed) { setArmed(false); onConfirm() } else setArmed(true) }}>
      {armed ? "Toque outra vez para apagar" : text}
    </button>
  );
}
