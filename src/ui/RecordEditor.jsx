// One edit sheet for any record: tap an item, change any field, save or delete.
import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "./Toast.jsx";
import { DeleteBlock, Field, NumInput, Sheet } from "./kit.jsx";
import { WEEKDAYS_SHORT } from "../lib/dates.js";
import { toNum } from "../lib/format.js";

/**
 * fields: [{ k, label, type: "text"|"number"|"date"|"time"|"select"|"textarea"|"days"|"check",
 *            options?: [[value, label]], step?, min?, hint?, placeholder?, wide? }]
 * transform(patch, doc) can derive extra fields before saving (e.g. month from date).
 */
export function RecordEditor({ path, doc, fields, onDone, transform, deleteText = "Apagar", canDelete = true, onDeleted }) {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState(() => Object.fromEntries(fields.map(x => [x.k, doc[x.k] ?? (x.type === "days" ? [] : x.type === "check" ? false : "")])));
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  async function save(e) {
    e && e.preventDefault();
    const patch = {};
    for (const x of fields) {
      let v = f[x.k];
      if (x.type === "number") v = v === "" || v == null ? null : toNum(v);
      else if (typeof v === "string") v = v.trim();
      if (x.required && (v === "" || v == null)) return toast("Falta: " + x.label.toLowerCase() + ".");
      patch[x.k] = v;
    }
    const out = transform ? transform(patch, doc) : patch;
    if (await d.patch(path, out)) { toast("Salvo."); onDone && onDone() }
  }
  return (
    <form className="sheet-body" onSubmit={save}>
      {fields.map(x => {
        const v = f[x.k];
        if (x.type === "days") return (
          <div key={x.k} className="fld wide"><span>{x.label}</span>
            <div className="wd" role="group" aria-label={x.label}>{[1, 2, 3, 4, 5, 6, 0].map(i => <button key={i} type="button" aria-pressed={(v || []).includes(i)} onClick={() => set(x.k, (v || []).includes(i) ? v.filter(y => y !== i) : [...(v || []), i])}>{WEEKDAYS_SHORT[i]}</button>)}</div>
            {x.hint && <span className="hint">{x.hint}</span>}
          </div>
        );
        if (x.type === "check") return <label key={x.k} className="check"><input type="checkbox" checked={!!v} onChange={e => set(x.k, e.target.checked)} /> {x.label}</label>;
        let input;
        if (x.type === "number") input = <NumInput className={x.big ? "big-input" : undefined} min={x.min ?? "0"} step={x.step || "any"} value={v ?? ""} onChange={val => set(x.k, val)} />;
        // a few options read better as chips than as a dropdown
        else if (x.type === "select" && x.options.length <= 5) return (
          <div key={x.k} className="fld wide"><span>{x.label}</span>
            <div className="slot-chips" role="radiogroup" aria-label={x.label}>{x.options.map(([o, l]) => <button key={o} type="button" role="radio" aria-checked={v === o} aria-pressed={v === o} onClick={() => set(x.k, o)}>{l}</button>)}</div>
            {x.hint && <span className="hint">{x.hint}</span>}
          </div>
        );
        else if (x.type === "select") input = <select value={v} onChange={e => set(x.k, e.target.value)}>{x.options.map(([o, l]) => <option key={o} value={o}>{l}</option>)}</select>;
        else if (x.type === "textarea") input = <textarea rows={4} maxLength={x.max || 2000} value={v} onChange={e => set(x.k, e.target.value)} placeholder={x.placeholder} />;
        else input = <input type={x.type || "text"} maxLength={x.type ? undefined : (x.max || 140)} value={v} onChange={e => set(x.k, e.target.value)} placeholder={x.placeholder} />;
        return <Field key={x.k} label={x.label} hint={x.hint} wide={x.wide || x.type === "textarea" || !x.type || x.type === "text"}>{input}</Field>;
      })}
      <div className="edit-actions">
        {canDelete && <DeleteBlock text={deleteText} onConfirm={async () => { if (await d.remove(path)) { onDeleted ? onDeleted() : onDone && onDone() } }} />}
        <button type="submit" className="btn primary lg">Salvar</button>
      </div>
    </form>
  );
}

/** A sheet around RecordEditor, open while `item` is set. */
export function EditSheet({ item, title, onClose, ...rest }) {
  return (
    <Sheet open={!!item} onClose={onClose} title={item ? (typeof title === "function" ? title(item) : title) : ""}>
      {item && <RecordEditor key={item.id} doc={item} onDone={onClose} {...rest} path={typeof rest.path === "function" ? rest.path(item) : rest.path} fields={typeof rest.fields === "function" ? rest.fields(item) : rest.fields} />}
    </Sheet>
  );
}
