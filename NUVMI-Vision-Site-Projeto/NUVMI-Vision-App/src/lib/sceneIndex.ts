// Índice de imagens da demonstração (Passo 8). Gera, sempre igual, o que a IA "viu" em cada câmera:
// veículos (a partir das leituras de placa), pessoas (pela roupa, nunca pelo rosto), animais e cenas
// (portão aberto, luz apagada, objeto no chão, aglomeração). Também a contagem e o mapa de calor da cena.
// O servidor real usa os vetores ("embeddings") das imagens; isto existe só para a demonstração e os testes.
import type { BoxRect, PlateRead, ReportCompare, ReportScale, SceneCountPoint, SearchTarget } from '../api/types';
import { DEMO_DAY, HISTORY_DAYS, addDays, brAt, brDayKey, rng, weekdayOf } from './plateTraffic';
import { boxFor, colorFromVehicle, isNight, typeFromVehicle, type IndexedObject } from './search';
import { buckets } from './reports';

const DAY = 86_400_000;
const hash = (text: string) => { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

export interface IndexCamera { id: string; companyId: string; name: string; scene: number }
/** Uma passagem que a IA indexou: o objeto, a câmera, o momento e as fotos seguidas (grupo). */
export interface Sighting extends IndexedObject {
  cameraId: string;
  companyId: string;
  at: string;
  start: string;
  end: string;
  photos: number;
  scene: number;
  box: BoxRect;
  /** Placa lida junto (veículos). */
  plate: string | null;
  readId: string | null;
}
const sceneOf = (n: number) => ((n % 4) + 4) % 4;
const PHOTOS = [1, 2, 3, 3, 4, 2, 3, 1];
const photosOf = (h: number) => PHOTOS[h % PHOTOS.length];
const spread = (at: string, photos: number) => ({ start: new Date(Date.parse(at) - 2000 * Math.floor((photos - 1) / 2)).toISOString(), end: new Date(Date.parse(at) + 2000 * Math.ceil((photos - 1) / 2)).toISOString() });

function make(cam: IndexCamera, id: string, at: string, o: { target: SearchTarget; type: string | null; color: string | null; bottomColor?: string | null; states?: string[]; details?: string[]; photos?: number; quality?: number; plate?: string | null; readId?: string | null }): Sighting {
  const h = hash(id);
  const photos = o.photos ?? photosOf(h);
  const scene = sceneOf(cam.scene);
  return {
    id, target: o.target, type: o.type, color: o.color, bottomColor: o.bottomColor ?? null, states: o.states ?? [], details: o.details ?? [],
    night: isNight(at), quality: o.quality ?? (h >>> 8) % 100,
    cameraId: cam.id, companyId: cam.companyId, at, ...spread(at, photos), photos, scene,
    box: boxFor(scene, o.target, o.color, o.type), plate: o.plate ?? null, readId: o.readId ?? null
  };
}

/* ---------- Veículos (das leituras de placa) ---------- */

/** O veículo de uma leitura de placa, como a IA o vê (tipo pelo modelo, cor, parado na garagem). */
export function vehicleSighting(read: PlateRead, cam: IndexCamera): Sighting {
  const h = hash(read.id);
  const parked = sceneOf(cam.scene) === 1 && h % 3 === 0;
  return make(cam, `v-${read.id}`, read.at, {
    target: 'vehicle', type: typeFromVehicle(read.vehicle.model, read.vehicle.type), color: colorFromVehicle(read.vehicle.color),
    states: [parked ? 'parado' : 'andando'], plate: read.plate, readId: read.id,
    // A placa do exemplo principal (ABC1D23) sempre sai nítida.
    quality: read.plate === 'ABC1D23' ? 80 : undefined
  });
}

/* ---------- Pessoas, animais e cenas (gerados por câmera e dia) ---------- */

const PEOPLE_PER_DAY = [60, 25, 140, 90];
const PEOPLE_PROFILE = [1, 1, 0, 0, 0, 2, 5, 9, 10, 8, 7, 8, 10, 9, 8, 8, 9, 10, 9, 7, 5, 3, 2, 1];
const weighted = <T,>(r: () => number, list: Array<[T, number]>) => { let x = r() * list.reduce((s, [, w]) => s + w, 0); for (const [v, w] of list) { x -= w; if (x <= 0) return v; } return list[list.length - 1][0]; };
const TOPS: Array<[string, number]> = [['branco', 25], ['preto', 25], ['azul', 14], ['cinza', 10], ['vermelho', 8], ['verde', 7], ['amarelo', 5], ['bege', 6]];
const BOTTOMS: Array<[string, number]> = [['preto', 40], ['azul', 35], ['cinza', 10], ['bege', 10], ['branco', 5]];
const dayCache = new Map<string, Sighting[]>();

/** Pessoas, entregadores, animais e cenas que a IA viu numa câmera num dia (o dia inteiro; quem consulta corta no "agora"). */
export function sightingsForDay(cam: IndexCamera, day: string): Sighting[] {
  const key = `${cam.id}|${cam.scene}|${day}`;
  const hit = dayCache.get(key);
  if (hit) return hit;
  if (day > addDays(DEMO_DAY, 30) || day < addDays(DEMO_DAY, -HISTORY_DAYS)) { dayCache.set(key, []); return []; }
  const scene = sceneOf(cam.scene);
  const r = rng(`people:${cam.id}:${day}`);
  const wd = weekdayOf(day), weekend = wd === 0 || wd === 6;
  const out: Sighting[] = [];
  let n = 0;
  const id = (kind: string) => `${kind}-${cam.id}-${day.replace(/-/g, '')}-${++n}`;
  const at = (h: number) => brAt(day, h, Math.floor(r() * 60), Math.floor(r() * 60));
  // Pessoas: roupa de cima e de baixo, mochila, boné, caixa, bicicleta.
  const total = PEOPLE_PER_DAY[scene] * (weekend ? 0.7 : 1);
  const sum = PEOPLE_PROFILE.reduce((a, b) => a + b, 0);
  for (let h = 0; h < 24; h++) {
    const count = Math.round((total * PEOPLE_PROFILE[h]) / sum * (0.8 + r() * 0.4));
    for (let i = 0; i < count; i++) {
      const details: string[] = [];
      if (r() < 0.2) details.push('mochila');
      if (r() < 0.12) details.push('bone');
      if ((scene === 0 || scene === 2) && r() < 0.05) details.push('caixa');
      if ((scene === 0 || scene === 3) && r() < 0.05) details.push('bicicleta');
      out.push(make(cam, id('p'), at(h), { target: 'person', type: null, color: weighted(r, TOPS), bottomColor: weighted(r, BOTTOMS), states: [scene === 2 && r() < 0.3 ? 'parado' : 'andando'], details }));
    }
  }
  // Entregadores de moto na portaria.
  if (scene === 0) {
    const couriers = 4 + Math.floor(r() * 6);
    for (let i = 0; i < couriers; i++) {
      const h = 10 + Math.floor(r() * 12);
      out.push(make(cam, id('p'), at(h), { target: 'person', type: null, color: weighted(r, [['vermelho', 4], ['amarelo', 3], ['preto', 3]]), bottomColor: 'preto', states: ['parado'], details: ['entregador', 'capacete'] }));
    }
  }
  // Cenas e animais.
  const night = () => { const h = [22, 23, 0, 1, 2, 3, 4][Math.floor(r() * 7)]; return at(h); };
  if (scene === 0) {
    if (r() < 0.45) out.push(make(cam, id('s'), night(), { target: 'scene', type: 'portao', color: null, states: ['aberto'] }));
    if (r() < 0.15) out.push(make(cam, id('a'), at(6 + Math.floor(r() * 14)), { target: 'animal', type: 'cachorro', color: weighted(r, [['marrom', 3], ['preto', 2], ['branco', 1]]), states: ['andando'] }));
  }
  if (scene === 1 && r() < 0.15) out.push(make(cam, id('s'), night(), { target: 'scene', type: 'luz', color: null, states: ['apagada'] }));
  if (scene === 2) {
    if (r() < 0.3) out.push(make(cam, id('s'), night(), { target: 'scene', type: 'porta', color: null, states: ['aberto'] }));
    if (r() < 0.2) out.push(make(cam, id('s'), night(), { target: 'scene', type: 'luz', color: null, states: ['apagada'] }));
    if (r() < 0.18) out.push(make(cam, id('o'), at(8 + Math.floor(r() * 10)), { target: 'object', type: 'objeto_chao', color: weighted(r, [['preto', 3], ['marrom', 2], ['azul', 1]]), states: ['parado'] }));
    if (!weekend && r() < 0.45) out.push(make(cam, id('s'), at(12), { target: 'scene', type: 'aglomeracao', color: null, details: ['grupo'] }));
  }
  if (scene === 3) {
    const dogs = Math.floor(r() * 3);
    for (let i = 0; i < dogs; i++) out.push(make(cam, id('a'), at(6 + Math.floor(r() * 13)), { target: 'animal', type: 'cachorro', color: weighted(r, [['marrom', 3], ['preto', 2], ['branco', 2], ['bege', 1]]), states: ['andando'] }));
    if (r() < 0.3) out.push(make(cam, id('a'), night(), { target: 'animal', type: 'gato', color: weighted(r, [['preto', 1], ['cinza', 1], ['branco', 1]]), states: ['parado'] }));
    if (weekend && r() < 0.4) out.push(make(cam, id('s'), at(16), { target: 'scene', type: 'aglomeracao', color: null, details: ['grupo'] }));
  }
  out.push(...scriptedSightings(cam, day));
  out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  dayCache.set(key, out);
  return out;
}

/** Situações fixas da emp-01 para as sugestões: moto parada na calçada, caminhão de mudança, portão aberto à noite. */
function scriptedSightings(cam: IndexCamera, day: string): Sighting[] {
  if (cam.companyId !== 'emp-01') return [];
  const back = Math.round((Date.parse(`${DEMO_DAY}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) / DAY);
  const name = cam.name.toLowerCase();
  const out: Sighting[] = [];
  const at = (h: number, m: number, s = 0) => brAt(day, h, m, s);
  if (/visitantes/.test(name)) {
    if (back === 0) out.push(make(cam, `x-${cam.id}-moto-${day}`, at(13, 5, 20), { target: 'vehicle', type: 'moto', color: 'preto', states: ['parado'], details: ['calcada'], photos: 4, quality: 72 }));
    if (back === 1) out.push(make(cam, `x-${cam.id}-moto-${day}`, at(18, 40, 5), { target: 'vehicle', type: 'moto', color: 'vermelho', states: ['parado'], details: ['calcada'], photos: 3, quality: 40 }));
  }
  if (/entrada/.test(name)) {
    if (back === 0) out.push(make(cam, `x-${cam.id}-mudanca-${day}`, at(10, 20, 0), { target: 'vehicle', type: 'caminhao', color: 'branco', states: ['parado'], details: ['mudanca'], photos: 3, quality: 77 }));
    if (back === 3) out.push(make(cam, `x-${cam.id}-mudanca-${day}`, at(9, 10, 0), { target: 'vehicle', type: 'caminhao', color: 'branco', states: ['parado'], details: ['mudanca'], photos: 2, quality: 52 }));
    if (back === 1) out.push(make(cam, `x-${cam.id}-portao-${day}`, at(23, 12, 0), { target: 'scene', type: 'portao', color: null, states: ['aberto'], photos: 3, quality: 60 }));
    if (back === 0) out.push(make(cam, `x-${cam.id}-portao-${day}`, at(2, 40, 0), { target: 'scene', type: 'portao', color: null, states: ['aberto'], photos: 2, quality: 55 }));
  }
  return out;
}

/** Dias (Brasília) entre dois instantes, inclusive. */
export function daysBetween(from: string, to: string) {
  const out: string[] = [];
  let d = brDayKey(from);
  const last = brDayKey(to);
  while (d <= last && out.length < 400) { out.push(d); d = addDays(d, 1); }
  return out;
}

/* ---------- Contagem da cena ---------- */

/** Uma linha de regra de alarme pega parte das passagens; cada uma entrou ou saiu (sempre o mesmo resultado). */
export function crossesLine(id: string, lineId: string | null): 'in' | 'out' | null {
  const h = hash(`${id}|${lineId ?? 'all'}`);
  if (lineId && h % 5 >= 3) return null;
  return h % 2 ? 'in' : 'out';
}
export interface CountTally { count: number; entered: number; exited: number }
export interface SceneCountInput {
  from: string; to: string; scale: ReportScale; compare: ReportCompare; nowIso: string;
  /** Quantos objetos passaram (e entraram/saíram pela linha) num intervalo qualquer. */
  countIn: (startIso: string, endIso: string) => CountTally;
  withLine: boolean;
}
const COMPARE_SHIFTS: Record<ReportCompare, number[]> = { weeks4: [7, 14, 21, 28], yesterday: [1], last_week: [7], none: [] };
const plus = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();
/** Série da contagem (hoje × dia normal), como o Movimento de veículos. */
export function sceneCountSeries(i: SceneCountInput) {
  const now = Date.parse(i.nowIso);
  const shifts = COMPARE_SHIFTS[i.compare].map(d => d * DAY);
  const normalIn = (a: string, b: string) => (shifts.length ? Math.round(shifts.reduce((s, d) => s + i.countIn(plus(a, -d), plus(b, -d)).count, 0) / shifts.length) : null);
  let total = 0, entered = 0, exited = 0;
  const series: SceneCountPoint[] = buckets(i.from, i.to, i.scale).map(b => {
    const started = Date.parse(b.start) <= now;
    const inProgress = started && Date.parse(b.end) >= now;
    const end = new Date(Math.min(now, Date.parse(b.end))).toISOString();
    const t = started ? i.countIn(b.start, end) : null;
    if (t) { total += t.count; entered += t.entered; exited += t.exited; }
    return { start: b.start, end: b.end, count: t ? t.count : null, normal: normalIn(b.start, b.end), entered: t && i.withLine ? t.entered : null, exited: t && i.withLine ? t.exited : null, inProgress };
  });
  const untilNow = new Date(Math.min(now, Date.parse(i.to))).toISOString();
  const normalNow = normalIn(i.from, untilNow);
  const done = series.filter(p => p.count !== null) as Array<SceneCountPoint & { count: number }>;
  const top = done.reduce<(SceneCountPoint & { count: number }) | null>((best, p) => (!best || p.count > best.count ? p : best), null);
  return {
    total, entered: i.withLine ? entered : null, exited: i.withLine ? exited : null,
    deltaVsNormal: normalNow ? Math.round(((total - normalNow) / normalNow) * 100) / 100 : null,
    busiest: top && top.count > 0 ? { start: top.start, end: top.end, count: top.count } : null,
    series
  };
}

/* ---------- Mapa de calor da cena ---------- */

export const HEAT_COLS = 16, HEAT_ROWS = 9;
type Spot = [number, number, number];
/** Caminhos (onde mais passam) e pontos de espera (onde ficam parados) de cada cena ilustrativa. */
const HEAT: Record<number, { person: { passage: Spot[]; dwell: Spot[] }; vehicle: { passage: Spot[]; dwell: Spot[] } }> = {
  0: {
    person: { passage: [[0.4, 0.4, 1], [0.42, 0.55, 1], [0.45, 0.7, 0.9], [0.48, 0.85, 0.7]], dwell: [[0.15, 0.5, 1], [0.4, 0.42, 0.6]] },
    vehicle: { passage: [[0.32, 0.42, 1], [0.3, 0.55, 1], [0.28, 0.7, 0.8], [0.26, 0.85, 0.6]], dwell: [[0.31, 0.45, 1], [0.27, 0.6, 0.4]] }
  },
  1: {
    person: { passage: [[0.5, 0.55, 1], [0.5, 0.7, 0.8], [0.62, 0.5, 0.6]], dwell: [[0.45, 0.45, 0.7]] },
    vehicle: { passage: [[0.5, 0.5, 1], [0.5, 0.65, 1], [0.5, 0.85, 0.8]], dwell: [[0.6, 0.43, 1], [0.8, 0.47, 0.9], [0.3, 0.45, 0.7]] }
  },
  2: {
    person: { passage: [[0.6, 0.62, 1], [0.48, 0.62, 0.9], [0.36, 0.62, 0.8], [0.55, 0.8, 0.6]], dwell: [[0.3, 0.6, 1], [0.8, 0.75, 0.8]] },
    vehicle: { passage: [], dwell: [] }
  },
  3: {
    person: { passage: [[0.75, 0.45, 1], [0.66, 0.58, 1], [0.56, 0.72, 0.9], [0.42, 0.88, 0.7]], dwell: [[0.2, 0.62, 1], [0.78, 0.5, 0.5]] },
    vehicle: { passage: [], dwell: [] }
  }
};
/** Células do mapa de calor (0 a 1), linha por linha. Só números agregados, sem identificar ninguém. */
export function heatCells(cameraId: string, scene: number, object: 'person' | 'vehicle', mode: 'passage' | 'dwell', total: number): number[] {
  const spots = HEAT[sceneOf(scene)][object][mode];
  if (!spots.length || total <= 0) return Array(HEAT_COLS * HEAT_ROWS).fill(0);
  const r = rng(`heat:${cameraId}:${object}:${mode}`);
  const jitter = spots.map(([x, y, w]) => [x + (r() - 0.5) * 0.04, y + (r() - 0.5) * 0.04, w * (0.85 + r() * 0.3)] as Spot);
  const sigma = mode === 'dwell' ? 0.06 : 0.08;
  const cells: number[] = [];
  for (let row = 0; row < HEAT_ROWS; row++) for (let col = 0; col < HEAT_COLS; col++) {
    const cx = (col + 0.5) / HEAT_COLS, cy = (row + 0.5) / HEAT_ROWS;
    let v = 0;
    for (const [x, y, w] of jitter) { const d2 = (cx - x) ** 2 + ((cy - y) * 0.75) ** 2; v += w * Math.exp(-d2 / (2 * sigma * sigma)); }
    cells.push(v);
  }
  const max = Math.max(...cells);
  // Pouco movimento deixa o mapa mais fraco (não "acende" com 3 pessoas).
  const strength = Math.min(1, 0.35 + Math.log10(1 + total) / 3);
  return cells.map(v => Math.round((max ? (v / max) * strength : 0) * 100) / 100);
}
/** A cena tem caminho para esse objeto (veículo na recepção, não). */
export const heatAvailable = (scene: number, object: 'person' | 'vehicle') => HEAT[sceneOf(scene)][object].passage.length > 0;

/* ---------- Busca de rosto (possíveis correspondências) ---------- */

/** Onde a pessoa pode ter aparecido: poucas correspondências, sempre "possíveis". Câmeras de portaria, recepção e jardim. */
export function faceMatches(seed: string, cams: IndexCamera[], from: string, to: string) {
  const usable = cams.filter(c => sceneOf(c.scene) !== 1);
  if (!usable.length) return [];
  const r = rng(`face:${seed}`);
  const count = 2 + Math.floor(r() * 4);
  const span = Math.max(0, Date.parse(to) - Date.parse(from));
  const out = Array.from({ length: count }, (_, i) => {
    const cam = usable[Math.floor(r() * usable.length)];
    const at = new Date(Date.parse(from) + Math.floor(r() * span / 60_000) * 60_000).toISOString();
    return { id: `fm-${hash(seed).toString(36)}-${i + 1}`, cameraId: cam.id, at, scene: sceneOf(cam.scene), box: boxFor(cam.scene, 'person', null, null), similarity: 72 + Math.floor(r() * 23) };
  });
  return out.sort((a, b) => b.similarity - a.similarity);
}
