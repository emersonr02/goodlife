import { fmtDate, daysIn } from "../lib/dates.js";
import { num1 } from "../lib/format.js";

/** Line chart of {date, value} points, dated x axis. */
export function LineChart({ points, unit = "", aria, emptyOne = "Precisa de mais um registro para mostrar o gráfico.", emptyNone = "Ainda sem registros.", target }) {
  const pts = points.slice().sort((a, b) => a.date.localeCompare(b.date)).slice(-120);
  if (pts.length < 2) return <p className="empty">{pts.length ? emptyOne : emptyNone}</p>;
  const W = 600, H = 190, L = 46, R = 14, T = 14, B = 26;
  const ys = pts.map(p => p.value).concat(target != null ? [target] : []);
  let lo = Math.floor(Math.min(...ys) - 1), hi = Math.ceil(Math.max(...ys) + 1);
  if (hi - lo < 2) hi = lo + 2;
  const t0 = new Date(pts[0].date).getTime(), t1 = new Date(pts[pts.length - 1].date).getTime();
  const span = Math.max(1, t1 - t0);
  const x = d => L + ((new Date(d).getTime() - t0) / span) * (W - L - R);
  const y = v => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const line = pts.map((p, i) => (i ? "L" : "M") + x(p.date).toFixed(1) + " " + y(p.value).toFixed(1)).join(" ");
  const area = line + " L" + x(pts[pts.length - 1].date).toFixed(1) + " " + (H - B) + " L" + x(pts[0].date).toFixed(1) + " " + (H - B) + " Z";
  const last = pts[pts.length - 1];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria}>
      {[hi, (hi + lo) / 2, lo].map(v => (
        <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="grid" /><text x={L - 6} y={y(v) + 4} textAnchor="end">{num1(v)}</text></g>
      ))}
      {target != null && <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} className="target" />}
      <path d={area} className="area" />
      <path d={line} className="line" />
      <circle cx={x(last.date)} cy={y(last.value)} r="4.5" className="dot" />
      <text x={L} y={H - 6}>{fmtDate(pts[0].date).slice(0, 5)}</text>
      <text x={W - R} y={H - 6} textAnchor="end">{fmtDate(last.date).slice(0, 5)}, {num1(last.value)}{unit}</text>
    </svg>
  );
}

/** One bar per day of a month; values above `good` are green. */
export function MonthBars({ monthKey, byDay, max = 10, good, unit = "", aria }) {
  const n = daysIn(monthKey);
  const W = 600, H = 150, L = 30, R = 6, T = 10, B = 22;
  const bw = (W - L - R) / n;
  const y = v => T + ((max - v) / max) * (H - T - B);
  const ticks = good != null ? [0, Math.round(max / 2), good, max] : [0, Math.round(max / 2), max];
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={aria}>
      {[...new Set(ticks)].map(v => (
        <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className={v === good ? "target" : "grid"} /><text x={L - 5} y={y(v) + 4} textAnchor="end">{v}</text></g>
      ))}
      {Array.from({ length: n }, (_, i) => i + 1).map(d => {
        const v = byDay[d];
        if (v == null) return null;
        const vv = Math.min(v, max);
        return (
          <rect key={d} x={(L + (d - 1) * bw + 1.5).toFixed(1)} y={y(vv).toFixed(1)} width={Math.max(2, bw - 3).toFixed(1)} height={(y(0) - y(vv)).toFixed(1)} rx="2"
            className={good == null || v >= good ? "bar-good" : "bar-warn"}><title>Dia {d}: {num1(v)}{unit}</title></rect>
        );
      })}
      {[1, 10, 20, n].map(d => <text key={d} x={(L + (d - 0.5) * bw).toFixed(1)} y={H - 6} textAnchor="middle">{d}</text>)}
    </svg>
  );
}

/** Ring showing a value against a target (calories, water…). */
export function Ring({ value, max, label, sub, size = 132 }) {
  const r = 52, c = 2 * Math.PI * r;
  const p = max ? Math.min(1, value / max) : 0;
  const over = max && value > max;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" width={size} height={size} aria-hidden="true">
        <circle cx="60" cy="60" r={r} className="ring-track" />
        <circle cx="60" cy="60" r={r} className={"ring-fill" + (over ? " over" : "")} strokeDasharray={c} strokeDashoffset={c * (1 - p)} transform="rotate(-90 60 60)" />
      </svg>
      <div className="ring-label"><strong className="num">{label}</strong>{sub && <span className="muted small">{sub}</span>}</div>
    </div>
  );
}
