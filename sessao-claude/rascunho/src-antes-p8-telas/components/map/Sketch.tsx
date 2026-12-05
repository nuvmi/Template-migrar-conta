// Mapa simplificado: ruas genéricas desenhadas no navegador (nenhum pedido a provedor de mapa).
// As posições das câmeras são as reais (lat/lng projetadas), mas o fundo é ilustrativo.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { fitView, fromWorld, toWorld, type MapEngine, type Point, type View } from './engine';
import type { LatLng } from './types';

const MIN_ZOOM = 3, MAX_ZOOM = 19;
const clampZoom = (z: number) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));

/** Número pseudoaleatório estável (0–1) para um par de inteiros: o desenho não muda ao arrastar. */
function hash(a: number, b: number, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Ruas, praças e córregos genéricos, ancorados no mundo (andam junto com o mapa). */
function Streets({ view, w, h }: { view: View; w: number; h: number }) {
  const shapes = useMemo(() => {
    const z = view.zoom;
    const c = toWorld(view.center, z);
    const ox = c.x - w / 2, oy = c.y - h / 2;
    // Quadra de ~100 m no zoom 16; escolhe o nível em que as ruas ficam entre ~56 e ~220 px.
    const base = 88 * 2 ** (z - 16);
    const level = Math.max(-1, Math.ceil(Math.log(56 / base) / Math.log(4)));
    const s = base * 4 ** level;
    const jit = (i: number, axis: number) => (hash(i, level, axis) - 0.5) * 0.28 * s;
    const i0 = Math.floor(ox / s) - 1, i1 = Math.ceil((ox + w) / s) + 1;
    const j0 = Math.floor(oy / s) - 1, j1 = Math.ceil((oy + h) / s) + 1;
    const xs: Array<{ i: number; x: number }> = [], ys: Array<{ j: number; y: number }> = [];
    for (let i = i0; i <= i1; i++) xs.push({ i, x: i * s + jit(i, 1) - ox });
    for (let j = j0; j <= j1; j++) ys.push({ j, y: j * s + jit(j, 2) - oy });
    // Ruas finas do nível de baixo (quadras), sem tremor: dão textura de cidade.
    const f = s / 4;
    const fine: string[] = [];
    if (f >= 9) {
      for (let i = Math.floor(ox / f) - 1; i <= Math.ceil((ox + w) / f) + 1; i++) if (i % 4) fine.push(`M${(i * f - ox).toFixed(1)} -4V${h + 4}`);
      for (let j = Math.floor(oy / f) - 1; j <= Math.ceil((oy + h) / f) + 1; j++) if (j % 4) fine.push(`M-4 ${(j * f - oy).toFixed(1)}H${w + 4}`);
    }
    const parks: string[] = [];
    const pf = f >= 9 ? f : s;
    for (let i = Math.floor(ox / pf) - 1; i <= Math.ceil((ox + w) / pf); i++) for (let j = Math.floor(oy / pf) - 1; j <= Math.ceil((oy + h) / pf); j++) {
      if (hash(i, j, 40 + level) < 0.05) {
        const g = pf * 0.12, pw = pf * (hash(i, j, 3) < 0.4 ? 2 : 1) - 2 * g;
        parks.push(`M${(i * pf - ox + g).toFixed(1)} ${(j * pf - oy + g).toFixed(1)}h${pw.toFixed(1)}v${(pf - 2 * g).toFixed(1)}h${(-pw).toFixed(1)}Z`);
      }
    }
    const minor: string[] = [], major: string[] = [];
    for (const { i, x } of xs) (i % 4 === 0 ? major : minor).push(`M${x.toFixed(1)} -4V${h + 4}`);
    for (const { j, y } of ys) (j % 4 === 0 ? major : minor).push(`M-4 ${y.toFixed(1)}H${w + 4}`);
    // Avenidas em diagonal.
    const D = 9 * s, slope = 0.55;
    const m0 = Math.floor((oy - (ox + w) * slope) / D) - 1, m1 = Math.ceil((oy + h - ox * slope) / D) + 1;
    for (let m = m0; m <= m1; m++) {
      if (hash(m, level, 77) > 0.35) continue;
      const y = (x: number) => (x + ox) * slope + m * D - oy;
      major.push(`M-10 ${y(-10).toFixed(1)}L${w + 10} ${y(w + 10).toFixed(1)}`);
    }
    // Córregos.
    const water: string[] = [];
    const B = 11 * s;
    for (let k = Math.floor(ox / B) - 1; k <= Math.ceil((ox + w) / B) + 1; k++) {
      if (hash(k, level, 91) > 0.4) continue;
      const pts: string[] = [];
      for (let y = -20; y <= h + 20; y += 14) {
        const wy = y + oy;
        pts.push(`${(k * B + B / 2 + 0.9 * s * Math.sin(wy / (2.3 * s)) + 0.35 * s * Math.sin(wy / (0.9 * s)) - ox).toFixed(1)} ${y}`);
      }
      water.push('M' + pts.join('L'));
    }
    return { parks: parks.join(''), fine: fine.join(''), minor: minor.join(''), major: major.join(''), water: water.join('') };
  }, [view, w, h]);
  return (
    <svg className="nm-sketch-bg" width={w} height={h} aria-hidden="true">
      <rect width={w} height={h} className="nm-sk-block" />
      <path d={shapes.parks} className="nm-sk-park" />
      <path d={shapes.fine} className="nm-sk-fine" />
      <path d={shapes.water} className="nm-sk-water" />
      <path d={shapes.minor} className="nm-sk-minor" />
      <path d={shapes.major} className="nm-sk-major-edge" />
      <path d={shapes.major} className="nm-sk-major" />
    </svg>
  );
}

export function SketchMap({ width: w, height: h, initial, onEngine, onBackgroundClick }: {
  width: number; height: number; initial: View; onEngine: (engine: MapEngine | null) => void; onBackgroundClick?: (p: Point) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>(initial);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, Point>());
  const pinch = useRef<{ d: number; zoom: number } | null>(null);

  const engine = useMemo<MapEngine>(() => {
    const z = view.zoom;
    const c = toWorld(view.center, z);
    const ox = c.x - w / 2, oy = c.y - h / 2;
    const project = (p: LatLng): Point => { const q = toWorld(p, z); return { x: q.x - ox, y: q.y - oy }; };
    const unproject = (x: number, y: number) => fromWorld(x + ox, y + oy, z);
    return {
      mode: 'sketch', width: w, height: h, zoom: z, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM, project, unproject,
      fit: (list, opts) => { const v = fitView(list, w, h, { maxZoom: opts?.maxZoom ?? 17, minZoom: MIN_ZOOM }); if (v) setView(v); },
      easeTo: (p, zoom) => setView(v => ({ center: p, zoom: clampZoom(zoom ?? v.zoom) })),
      zoomBy: (delta, around) => setView(v => {
        const nz = clampZoom(v.zoom + delta);
        if (!around) return { ...v, zoom: nz };
        const anchor = unproject(around.x, around.y);
        const a = toWorld(anchor, nz);
        return { zoom: nz, center: fromWorld(a.x - (around.x - w / 2), a.y - (around.y - h / 2), nz) };
      }),
      panBy: (dx, dy) => setView(v => ({ ...v, center: unproject(w / 2 + dx, h / 2 + dy) }))
    };
  }, [view, w, h]);

  useLayoutEffect(() => { onEngine(engine); }, [engine, onEngine]);
  const engineRef = useRef(engine);
  engineRef.current = engine;
  // Roda do mouse aproxima (ouvinte nativo para poder segurar a rolagem da página só sobre o mapa).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      engineRef.current.zoomBy(e.deltaY < 0 ? 0.5 : -0.5, { x: e.clientX - r.left, y: e.clientY - r.top });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  useLayoutEffect(() => () => onEngine(null), [onEngine]);

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom };
      drag.current = null;
    } else drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const nz = clampZoom(pinch.current.zoom + Math.log2(Math.max(1, d) / Math.max(1, pinch.current.d)));
      setView(v => ({ ...v, zoom: nz }));
      return;
    }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true; d.x = e.clientX; d.y = e.clientY;
    engine.panBy(-dx, -dy);
  };
  const up = (e: RPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (drag.current?.id === e.pointerId) {
      const moved = drag.current.moved;
      drag.current = null;
      // Clique simples no fundo: avisa quem usa o mapa (ex.: PinPicker marca a posição).
      if (!moved && e.type === 'pointerup' && onBackgroundClick) {
        const r = e.currentTarget.getBoundingClientRect();
        onBackgroundClick({ x: e.clientX - r.left, y: e.clientY - r.top });
      }
    }
  };

  return (
    <div className="nm-sketch" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onDoubleClick={e => { const r = e.currentTarget.getBoundingClientRect(); engine.zoomBy(1, { x: e.clientX - r.left, y: e.clientY - r.top }); }}>
      <Streets view={view} w={w} h={h} />
    </div>
  );
}
