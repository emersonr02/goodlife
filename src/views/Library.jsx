import { useState } from "react";
import { useData } from "../data/DataContext.jsx";
import { useToast } from "../ui/Toast.jsx";
import { Card, Chips, DeleteButton, Empty, Field, PageHead, Pill, Stars, Tile } from "../ui/kit.jsx";
import { fmtDate, todayKey } from "../lib/dates.js";
import { EditSheet } from "../ui/RecordEditor.jsx";
import { Ico } from "../ui/icons.jsx";

export const MEDIA_TYPES = [["livro", "Livro"], ["jogo", "Jogo"], ["filme", "Filme"], ["serie", "Série"]];
export const MEDIA_STATUS = [["doing", "A decorrer"], ["want", "Quero"], ["done", "Terminado"], ["dropped", "Abandonado"]];
export const mediaTypeLabel = t => (MEDIA_TYPES.find(x => x[0] === t) || [t, t])[1];

function AddMedia() {
  const d = useData();
  const toast = useToast();
  const [f, setF] = useState({ type: "livro", title: "", detail: "", status: "doing" });
  const set = (k, v) => setF(s => ({ ...s, [k]: v }));
  return (
    <form className="f" onSubmit={async e => {
      e.preventDefault();
      const title = f.title.trim();
      if (!title) return toast("Escreve o título.");
      const tk = todayKey();
      const data = { type: f.type, title, detail: f.detail.trim(), status: f.status, rating: 0 };
      if (f.status === "doing") data.startedAt = tk;
      if (f.status === "done") data.finishedAt = tk;
      if (await d.add("media", data)) { toast("«" + title + "» adicionado."); setF(s => ({ ...s, title: "", detail: "" })) }
    }}>
      <div className="chipset small" role="group" aria-label="Tipo">
        {MEDIA_TYPES.map(([k, l]) => <button key={k} type="button" aria-pressed={f.type === k} onClick={() => set("type", k)}>{l}</button>)}
      </div>
      <div className="task-line">
        <input type="text" maxLength={100} required value={f.title} onChange={e => set("title", e.target.value)} placeholder={{ livro: "Título do livro", jogo: "Nome do jogo", filme: "Título do filme", serie: "Nome da série" }[f.type]} aria-label="Título" />
        <button className="btn primary" type="submit">Adicionar</button>
      </div>
      <div className="chipset small" role="group" aria-label="Estado">
        {MEDIA_STATUS.filter(([k]) => k !== "dropped").map(([k, l]) => <button key={k} type="button" aria-pressed={f.status === k} onClick={() => set("status", k)}>{l}</button>)}
      </div>
      <details className="guide">
        <summary>{f.type === "livro" ? "Autor" : "Plataforma ou onde ver"}</summary>
        <input type="text" maxLength={80} value={f.detail} onChange={e => set("detail", e.target.value)} aria-label="Autor, plataforma ou onde ver" style={{ marginBottom: 14, width: "100%" }} />
      </details>
    </form>
  );
}

function MediaCard({ m }) {
  const d = useData();
  const [edit, setEdit] = useState(null);
  const setStatus = status => {
    const upd = { status };
    if (status === "doing" && !m.startedAt) upd.startedAt = todayKey();
    if (status === "done" && !m.finishedAt) upd.finishedAt = todayKey();
    d.patch("media/" + m.id, upd);
  };
  return (
    <div className={"mcard " + m.type}>
      <div className="mrow"><Pill tone="invest">{mediaTypeLabel(m.type)}</Pill><DeleteButton label={"Apagar " + m.title} onConfirm={() => d.remove("media/" + m.id)} /></div>
      <button type="button" className="title linkrow" onClick={() => setEdit(m)}>{m.title} <Ico name="edit" size={15} /></button>
      {m.detail && <div className="muted small">{m.detail}</div>}
      <div className="mrow">
        <select aria-label={"Estado de " + m.title} value={m.status} onChange={e => setStatus(e.target.value)}>{MEDIA_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <Stars value={m.rating || 0} onChange={r => d.patch("media/" + m.id, { rating: r })} />
      </div>
      {(m.startedAt || m.finishedAt) && <div className="muted small num">{m.startedAt && "começado " + fmtDate(m.startedAt)}{m.startedAt && m.finishedAt && ", "}{m.finishedAt && "terminado " + fmtDate(m.finishedAt)}</div>}
      {m.notes && <div className="small">{m.notes}</div>}
      <EditSheet item={edit} title="Editar" onClose={() => setEdit(null)} path={x => "media/" + x.id} deleteText="Apagar" fields={[
        { k: "title", label: "Título", required: true },
        { k: "detail", label: "Autor, plataforma ou detalhe" },
        { k: "type", label: "Tipo", type: "select", options: MEDIA_TYPES },
        { k: "status", label: "Estado", type: "select", options: MEDIA_STATUS },
        { k: "rating", label: "Nota (0 a 5)", type: "number", step: "1", min: "0" },
        { k: "startedAt", label: "Começado a", type: "date" },
        { k: "finishedAt", label: "Terminado a", type: "date" },
        { k: "notes", label: "Notas", type: "textarea" }
      ]} transform={p => ({ ...p, rating: Math.max(0, Math.min(5, Math.round(p.rating || 0))) })} />
    </div>
  );
}

export function Library() {
  const d = useData();
  const [type, setType] = useState("all");
  const year = String(new Date().getFullYear());
  const doneYear = d.media.filter(m => m.status === "done" && String(m.finishedAt || "").slice(0, 4) === year);
  const items = d.media.filter(m => type === "all" || m.type === type);
  return (
    <>
      <PageHead title="Biblioteca" />
      <div className="tiles">
        {MEDIA_TYPES.map(([k, l]) => <Tile key={k} label={{ livro: "Livros lidos", jogo: "Jogos terminados", filme: "Filmes vistos", serie: "Séries vistas" }[k] + " em " + year} value={doneYear.filter(m => m.type === k).length} />)}
      </div>
      <Chips label="Filtrar por tipo" value={type} onChange={setType} options={[["all", "Tudo"], ...MEDIA_TYPES.map(([k, l]) => [k, l + "s"])]} />
      {!items.length && <Empty>Ainda não há nada aqui. Começa pelo que estás a ler ou a jogar agora.</Empty>}
      <details className="wish-add lib-add" open={!d.media.length}>
        <summary className="btn primary">Adicionar livro, jogo, filme ou série</summary>
        <Card title="Adicionar"><AddMedia /></Card>
      </details>
      {MEDIA_STATUS.map(([sk, sl]) => {
        const group = items.filter(m => m.status === sk).sort((a, b) => String(b.finishedAt || b.createdAt || "").localeCompare(String(a.finishedAt || a.createdAt || "")));
        if (!group.length) return null;
        return <Card key={sk} title={sl} aside={group.length}><div className="media">{group.map(m => <MediaCard key={m.id} m={m} />)}</div></Card>;
      })}
    </>
  );
}
