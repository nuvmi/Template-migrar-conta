// Mapa de calor: círculos (ou mancha) do tamanho das passagens, sobre o mapa.
import { useMemo, type CSSProperties } from 'react';
import { cx } from '../../lib/core';
import { spread, type Point } from './engine';
import { MapSurface } from './Surface';
import type { HeatMapProps } from './types';

/** Círculos que se cobrem são afastados um pouco (poucas voltas): todos ficam visíveis e clicáveis. */
function relax<T>(list: Array<{ item: T; p: Point }>, radius: (item: T) => number) {
  const out = list.map(x => ({ item: x.item, p: { ...x.p } }));
  for (let round = 0; round < 24; round++) {
    let moved = false;
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j];
      const need = radius(a.item) + radius(b.item);
      let dx = b.p.x - a.p.x, dy = b.p.y - a.p.y;
      let d = Math.hypot(dx, dy);
      if (d >= need) continue;
      if (d < 0.01) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1; }
      const push = (need - d) / 2;
      a.p.x -= dx / d * push; a.p.y -= dy / d * push;
      b.p.x += dx / d * push; b.p.y += dy / d * push;
      moved = true;
    }
    if (!moved) break;
  }
  return out;
}

/** Verde bem claro (pouco) até a cor principal (muito). Nunca vermelho. */
const heatColor = (t: number) => `color-mix(in srgb, var(--primary) ${Math.round(18 + 82 * t)}%, var(--primary-soft))`;

export function HeatMap({ points, mode = 'circles', height = 380, onSelect }: HeatMapProps) {
  const valid = useMemo(() => points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng)), [points]);
  const max = Math.max(1, ...valid.map(p => p.weight));
  const fitKey = valid.map(p => `${p.id ?? ''}@${p.lat},${p.lng}`).join('|');
  const heat = useMemo(() => (mode === 'blur' ? valid.map(p => ({ lat: p.lat, lng: p.lng, w: Math.max(0, p.weight) / max })) : null), [mode, valid, max]);
  const total = valid.reduce((s, p) => s + p.weight, 0);
  return (
    <MapSurface label={`Mapa de calor: ${valid.length} câmeras, ${total.toLocaleString('pt-BR')} passagens`} height={height} fit={valid} fitKey={fitKey} fitMaxZoom={18}
      heat={heat} className="nm-heat"
      render={({ engine }) => {
        const narrow = engine.width < 560;
        const sizeOf = (w: number) => (mode === 'blur' ? 14 : Math.round((narrow ? 22 : 26) + (narrow ? 26 : 38) * Math.sqrt(Math.max(0, w) / max)));
        const placed = relax(spread(valid.map((p, i) => ({ item: { ...p, id: p.id ?? String(i) }, p: engine.project(p) })), 10), x => sizeOf(x.weight) / 2 + 4);
        const blurSketch = mode === 'blur' && engine.mode === 'sketch';
        return <>
          {blurSketch && (
            <svg className="nm-svg nm-heat-blur" width={engine.width} height={engine.height} aria-hidden="true">
              <defs>
                <radialGradient id="nm-heat-grad">
                  <stop offset="0%" style={{ stopColor: 'var(--primary)', stopOpacity: 0.75 }} />
                  <stop offset="45%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.35 }} />
                  <stop offset="100%" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
                </radialGradient>
              </defs>
              {placed.map(({ item, p }) => {
                const t = Math.max(0, item.weight) / max;
                return <circle key={item.id} cx={p.x} cy={p.y} r={26 + 64 * Math.sqrt(t)} fill="url(#nm-heat-grad)" opacity={0.25 + 0.75 * t} />;
              })}
            </svg>
          )}
          {placed.map(({ item, p }) => {
            const t = Math.max(0, item.weight) / max;
            const size = sizeOf(item.weight);
            const left = p.x > engine.width * 0.62;
            const text = `${item.label ? `${item.label}: ` : ''}${item.weight.toLocaleString('pt-BR')} passagens`;
            return (
              <button key={item.id} type="button" className={cx('nm-heat-spot nm-hit', left && 'to-left', mode === 'blur' && 'is-dot')} disabled={!onSelect}
                style={{ left: p.x, top: p.y, '--nm-size': `${size}px`, '--nm-color': heatColor(t) } as CSSProperties}
                aria-label={onSelect ? `${text}. Abrir detalhes` : text} title={text} onClick={() => item.id && onSelect?.(item.id)}>
                <span className="nm-heat-dot" aria-hidden="true" />
              </button>
            );
          })}
          {placed.map(({ item, p }) => {
            const size = sizeOf(item.weight);
            const left = p.x > engine.width * 0.62;
            return (
              <span key={`l${item.id}`} className={cx('nm-heat-label', left && 'to-left')} aria-hidden="true"
                style={{ left: left ? undefined : p.x + size / 2 + 8, right: left ? engine.width - p.x + size / 2 + 8 : undefined, top: p.y }}>
                <strong>{item.weight.toLocaleString('pt-BR')}</strong>{!narrow && item.label && <small>{item.label}</small>}
              </span>
            );
          })}
        </>;
      }} />
  );
}
