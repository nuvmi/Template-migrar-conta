// Operações comuns dos mapas, sobre o Leaflet. Pinos e grupos de câmeras são do próprio Leaflet (markercluster);
// cones, linhas, calor e o pino arrastável são desenhados por cima, em React, usando project/unproject.
import type { LatLng } from './types';

export interface Point { x: number; y: number }

export interface MapEngine {
  /** 'real': azulejos do provedor; 'sketch': mapa simplificado desenhado no navegador. */
  mode: 'real' | 'sketch';
  width: number;
  height: number;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  project(p: LatLng): Point;
  unproject(x: number, y: number): LatLng;
  /** Enquadra a lista (com folga). Um ponto só: zoom de câmera única. */
  fit(list: LatLng[], opts?: { maxZoom?: number; animate?: boolean }): void;
  easeTo(p: LatLng, zoom?: number): void;
  zoomBy(delta: number, around?: Point): void;
  panBy(dx: number, dy: number): void;
}

/** Pinos no mesmo lugar da tela saem um pouco de lado (em espiral), para dar para clicar em cada um. */
export function spread<T extends { id: string }>(list: Array<{ item: T; p: Point }>, min = 6): Array<{ item: T; p: Point }> {
  const out: Array<{ item: T; p: Point }> = [];
  for (const it of list) {
    const dup = out.filter(o => Math.abs(o.p.x - it.p.x) < min && Math.abs(o.p.y - it.p.y) < min).length;
    if (!dup) { out.push(it); continue; }
    const r = 14 * Math.sqrt(dup), a = dup * 2.4;
    out.push({ item: it.item, p: { x: it.p.x + Math.cos(a) * r, y: it.p.y + Math.sin(a) * r } });
  }
  return out;
}

/** Ponta de um cone (ou alça) a `r` px do centro, na direção `deg` (0 = norte, sentido horário). */
export const polar = (c: Point, deg: number, r: number): Point => ({ x: c.x + r * Math.sin(deg * Math.PI / 180), y: c.y - r * Math.cos(deg * Math.PI / 180) });

/** Caminho SVG do cone de visão. */
export function conePath(c: Point, heading: number, fov = 60, r = 48) {
  const a = polar(c, heading - fov / 2, r), b = polar(c, heading + fov / 2, r);
  return `M${c.x.toFixed(1)} ${c.y.toFixed(1)}L${a.x.toFixed(1)} ${a.y.toFixed(1)}A${r} ${r} 0 0 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}Z`;
}

/** Ângulo (0–359, norte = 0) do centro até o ponto. */
export const angleTo = (c: Point, p: Point) => Math.round(((Math.atan2(p.x - c.x, c.y - p.y) * 180 / Math.PI) + 360) % 360);

export const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
