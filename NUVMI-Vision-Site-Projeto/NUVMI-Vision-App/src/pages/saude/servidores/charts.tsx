// Gráfico de linha simples em SVG (24 h e 30 dias). Ponto sem dado vira buraco na linha, nunca zero.
// O desenho estica com o espaço (preserveAspectRatio="none"); textos e marcador ficam em HTML para não deformar.
import { useState, type CSSProperties, type PointerEvent } from 'react';

export interface ChartPoint { label: string; value: number | null }

export function LineChart({ title, points, unit = '%', min = 0, max = 100, threshold, thresholdLabel, ticks, format = v => String(v) }: {
  title: string;
  points: ChartPoint[];
  unit?: string;
  min?: number;
  max?: number;
  threshold?: number;
  thresholdLabel?: string;
  /** Índices que ganham rótulo no eixo de baixo. */
  ticks: number[];
  format?: (v: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  const span = max - min || 1;
  const x = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 50);
  const y = (v: number) => 100 - ((v - min) / span) * 100;

  // Trechos contínuos (um buraco onde o dado não chegou).
  const runs: Array<Array<[number, number]>> = [];
  let run: Array<[number, number]> = [];
  points.forEach((p, i) => {
    if (p.value === null) { if (run.length) runs.push(run); run = []; return; }
    run.push([x(i), y(p.value)]);
  });
  if (run.length) runs.push(run);

  const known = points.map((p, i) => ({ ...p, i })).filter(p => p.value !== null) as Array<ChartPoint & { value: number; i: number }>;
  const last = known[known.length - 1];
  const gap = points.some(p => p.value === null);
  const values = known.map(p => p.value);
  const summary = known.length
    ? `${title}: de ${format(Math.min(...values))}${unit} a ${format(Math.max(...values))}${unit}; último ${format(last.value)}${unit}${gap ? '; há um trecho sem dados' : ''}.`
    : `${title}: sem dados no período.`;

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };
  const shown = hover !== null ? points[hover] : null;

  return (
    <figure className="sv-chart">
      <figcaption className="sv-chart-head">
        <span>{title}</span>
        <strong>{last ? `${format(last.value)}${unit}` : '—'}</strong>
      </figcaption>
      <div className="sv-chart-body">
        <div className="sv-chart-y" aria-hidden="true"><span>{format(max)}{unit}</span><span>{format(min)}{unit}</span></div>
        <div className="sv-chart-plot" onPointerMove={move} onPointerLeave={() => setHover(null)}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={summary}>
            <line x1="0" x2="100" y1="50" y2="50" className="sv-gridline" vectorEffect="non-scaling-stroke" />
            <line x1="0" x2="100" y1="100" y2="100" className="sv-axis" vectorEffect="non-scaling-stroke" />
            {threshold !== undefined && threshold > min && threshold < max &&
              <line x1="0" x2="100" y1={y(threshold)} y2={y(threshold)} className="sv-threshold" vectorEffect="non-scaling-stroke" />}
            {runs.map((r, k) => r.length > 1 && (
              <path key={`a${k}`} className="sv-area" d={`M${r[0][0]},100 L${r.map(p => p.join(',')).join(' L')} L${r[r.length - 1][0]},100 Z`} />
            ))}
            {runs.map((r, k) => r.length > 1 && (
              <path key={`l${k}`} className="sv-line" d={`M${r.map(p => p.join(',')).join(' L')}`} vectorEffect="non-scaling-stroke" />
            ))}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1="0" y2="100" className="sv-guide" vectorEffect="non-scaling-stroke" />}
          </svg>
          {last && <span className="sv-chart-dot" style={{ '--sv-x': `${x(last.i)}%`, '--sv-y': `${y(last.value)}%` } as CSSProperties} aria-hidden="true" />}
          {threshold !== undefined && thresholdLabel && threshold > min && threshold < max &&
            <span className="sv-chart-limit" style={{ '--sv-y': `${y(threshold)}%` } as CSSProperties} aria-hidden="true">{thresholdLabel}</span>}
          {shown && hover !== null && (
            <span className={`sv-chart-tip${x(hover) > 70 ? ' is-left' : ''}`} style={{ '--sv-x': `${x(hover)}%` } as CSSProperties} aria-hidden="true">
              <small>{shown.label}</small>{shown.value === null ? 'sem dados' : `${format(shown.value)}${unit}`}
            </span>
          )}
        </div>
        <div className="sv-chart-x" aria-hidden="true">
          {ticks.map(i => <span key={i} style={{ '--sv-x': `${x(i)}%` } as CSSProperties}>{points[i]?.label}</span>)}
        </div>
      </div>
    </figure>
  );
}
