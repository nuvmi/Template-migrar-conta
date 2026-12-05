// Lugares numerados, a linha entre eles e a distância em linha reta (Possível clone, "Por onde passou").
import { useMemo } from 'react';
import { cx } from '../../lib/core';
import { distanceKm, kmText } from './geo';
import { MapSurface } from './Surface';
import type { RouteMapProps } from './types';

export function RouteMap({ points, showDistance = true, height = 320, compact }: RouteMapProps) {
  const valid = useMemo(() => points.filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lng)), [points]);
  const fitKey = valid.map(p => `${p.lat},${p.lng}`).join('|');
  const total = valid.slice(1).reduce((s, p, i) => s + distanceKm(valid[i], p), 0);
  const label = `Mapa com ${valid.length} ${valid.length === 1 ? 'lugar' : 'lugares'}${valid.length > 1 && showDistance ? `, ${kmText(total)} em linha reta` : ''}`;
  return (
    <MapSurface label={label} height={height} compact={compact} fit={valid} fitKey={fitKey} fitMaxZoom={16} className="nm-route"
      render={({ engine }) => {
        const pts = valid.map(p => ({ ...p, s: engine.project(p) }));
        const narrow = engine.width < 520;
        return <>
          <svg className="nm-svg" width={engine.width} height={engine.height} aria-hidden="true">
            {pts.length > 1 && <polyline className="nm-route-line-edge" points={pts.map(p => `${p.s.x},${p.s.y}`).join(' ')} />}
            {pts.length > 1 && <polyline className="nm-route-line" points={pts.map(p => `${p.s.x},${p.s.y}`).join(' ')} />}
          </svg>
          {showDistance && pts.slice(1).map((b, i) => {
            const a = pts[i];
            const len = Math.hypot(b.s.x - a.s.x, b.s.y - a.s.y);
            if (len < 90) return null;
            return <span key={`d${i}`} className="nm-route-km" style={{ left: (a.s.x + b.s.x) / 2, top: (a.s.y + b.s.y) / 2 }}>{kmText(distanceKm(a, b))}</span>;
          })}
          {pts.map((p, i) => {
            const right = p.s.x < engine.width * 0.62;
            return (
              <div key={i} className={cx('nm-route-stop', !right && 'to-left')} style={{ left: p.s.x, top: p.s.y }}>
                <span className="nm-route-num" aria-hidden="true">{i + 1}</span>
                <span className="nm-route-chip"><strong>{p.label}</strong>{p.time && !(narrow && compact) && <small>{p.time}</small>}</span>
                <span className="sr-only">{`${i + 1}. ${p.label}${p.time ? `, ${p.time}` : ''}`}</span>
              </div>
            );
          })}
        </>;
      }}>
      {showDistance && valid.length > 1 && <div className="nm-route-total"><strong>{kmText(total)}</strong> em linha reta</div>}
    </MapSurface>
  );
}
