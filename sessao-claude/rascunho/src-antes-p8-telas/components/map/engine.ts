// Motor comum dos mapas: o mapa real (MapLibre) e o simplificado oferecem as mesmas operações.
// Pinos, cones, linhas e calor são desenhados por cima, em React, usando project/unproject.
// Projeção de Mercator igual à do MapLibre (tiles de 512 px), para o zoom ter o mesmo sentido nos dois.
import { boundsOf } from './geo';
import type { LatLng } from './types';

export interface Point { x: number; y: number }

export interface MapEngine {
  mode: 'real' | 'sketch';
  width: number;
  height: number;
  zoom: number;
  minZoom: number;
  maxZoom: number;
  project(p: LatLng): Point;
  unproject(x: number, y: number): LatLng;
  /** Enquadra a lista (com folga). */
  fit(list: LatLng[], opts?: { maxZoom?: number; animate?: boolean }): void;
  easeTo(p: LatLng, zoom?: number): void;
  zoomBy(delta: number, around?: Point): void;
  panBy(dx: number, dy: number): void;
}

export const TILE = 512;
const MAX_LAT = 85.0511;
const clampLat = (lat: number) => Math.max(-MAX_LAT, Math.min(MAX_LAT, lat));

/** Posição no "mundo" em pixels, no zoom pedido. */
export function toWorld(p: LatLng, zoom: number): Point {
  const size = TILE * 2 ** zoom;
  const s = Math.sin(clampLat(p.lat) * Math.PI / 180);
  return { x: (p.lng + 180) / 360 * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size };
}

export function fromWorld(x: number, y: number, zoom: number): LatLng {
  const size = TILE * 2 ** zoom;
  const lng = x / size * 360 - 180;
  const n = Math.PI - 2 * Math.PI * y / size;
  return { lat: 180 / Math.PI * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng };
}

export interface View { center: LatLng; zoom: number }

/** Centro e zoom que enquadram a lista numa caixa w × h, com margem em pixels. */
export function fitView(list: LatLng[], w: number, h: number, opts: { pad?: number; maxZoom?: number; minZoom?: number } = {}): View | null {
  const b = boundsOf(list, 0.12);
  if (!b || w <= 0 || h <= 0) return null;
  const pad = opts.pad ?? Math.min(48, w / 6, h / 6);
  const [[w0, s0], [e0, n0]] = b;
  const a = toWorld({ lat: n0, lng: w0 }, 0), c = toWorld({ lat: s0, lng: e0 }, 0);
  const dx = Math.max(1e-9, c.x - a.x), dy = Math.max(1e-9, c.y - a.y);
  const zoom = Math.log2(Math.min(Math.max(40, w - 2 * pad) / dx, Math.max(40, h - 2 * pad) / dy));
  const z = Math.max(opts.minZoom ?? 2, Math.min(opts.maxZoom ?? 18, zoom));
  return { center: fromWorld((a.x + c.x) / 2, (a.y + c.y) / 2, 0), zoom: z };
}

/** Distância em metros que um pixel representa no zoom e latitude dados. */
export const metersPerPixel = (lat: number, zoom: number) => 40075016.686 * Math.cos(lat * Math.PI / 180) / (TILE * 2 ** zoom);

export interface Group<T extends LatLng & { id: string } = LatLng & { id: string }> {
  key: string;
  lat: number;
  lng: number;
  items: T[];
}

/** Agrupamento simples na tela: junta os pontos a menos de `radius` px (do primeiro de cada grupo). */
export function groupOnScreen<T extends LatLng & { id: string }>(items: T[], engine: Pick<MapEngine, 'project'>, radius = 40): Group<T>[] {
  const placed: Array<{ p: Point; g: Group<T> }> = [];
  for (const it of items) {
    const p = engine.project(it);
    const near = placed.find(x => Math.hypot(x.p.x - p.x, x.p.y - p.y) < radius);
    if (near) near.g.items.push(it);
    else placed.push({ p, g: { key: it.id, lat: it.lat, lng: it.lng, items: [it] } });
  }
  return placed.map(({ g }) => {
    if (g.items.length < 2) return g;
    const lat = g.items.reduce((s, i) => s + i.lat, 0) / g.items.length, lng = g.items.reduce((s, i) => s + i.lng, 0) / g.items.length;
    return { ...g, key: 'g:' + g.items.map(i => i.id).sort().join(','), lat, lng };
  });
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
