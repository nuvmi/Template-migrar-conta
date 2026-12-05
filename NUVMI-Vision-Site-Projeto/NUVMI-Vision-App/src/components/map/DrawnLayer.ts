// "Mapa simplificado": ruas genéricas desenhadas no navegador, em azulejos de canvas do próprio Leaflet
// (nenhum pedido a provedor de mapa). As posições das câmeras são as reais; o fundo é ilustrativo.
// O desenho é preso ao mundo (mesmas ruas ao arrastar), por isso os azulejos se encaixam sem emenda.
import L from 'leaflet';

/** Número pseudoaleatório estável (0–1) para um par de inteiros. */
function hash(a: number, b: number, c = 0) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

interface Palette { block: string; park: string; water: string; fine: string; minor: string; majorEdge: string; major: string }

const FALLBACK: Palette = { block: '#e9ece6', park: '#d9eadf', water: '#cfe0ea', fine: '#ffffff', minor: '#ffffff', majorEdge: '#c9d3cd', major: '#fbfaf3' };

/** Cores das classes nm-sk-* (as mesmas do mapa desenhado antigo), já resolvidas para o canvas. */
function readPalette(): Palette {
  if (typeof document === 'undefined') return FALLBACK;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
  const classes = { block: 'nm-sk-block', park: 'nm-sk-park', water: 'nm-sk-water', fine: 'nm-sk-fine', minor: 'nm-sk-minor', majorEdge: 'nm-sk-major-edge', major: 'nm-sk-major' } as const;
  const paths: Record<string, SVGPathElement> = {};
  for (const [k, cls] of Object.entries(classes)) { const p = document.createElementNS(ns, 'path'); p.setAttribute('class', cls); svg.appendChild(p); paths[k] = p; }
  document.body.appendChild(svg);
  const probe = document.createElement('canvas').getContext('2d');
  const ok = (value: string, fallback: string) => {
    if (!probe || !value || value === 'none') return fallback;
    probe.fillStyle = '#010203';
    probe.fillStyle = value;
    return probe.fillStyle === '#010203' ? fallback : String(probe.fillStyle);
  };
  const pick = (k: keyof Palette, prop: 'fill' | 'stroke') => ok(getComputedStyle(paths[k])[prop], FALLBACK[k]);
  const out: Palette = {
    block: pick('block', 'fill'), park: pick('park', 'fill'), water: pick('water', 'stroke'), fine: pick('fine', 'stroke'),
    minor: pick('minor', 'stroke'), majorEdge: pick('majorEdge', 'stroke'), major: pick('major', 'stroke')
  };
  svg.remove();
  return out;
}

function drawTile(ctx: CanvasRenderingContext2D, ox: number, oy: number, z: number, size: number, c: Palette) {
  const w = size, h = size;
  // Quadra de ~100 m no zoom 17; escolhe o nível em que as ruas ficam entre ~56 e ~220 px.
  const base = 88 * 2 ** (z - 17);
  const level = Math.max(-1, Math.ceil(Math.log(56 / base) / Math.log(4)));
  const s = base * 4 ** level;
  const jit = (i: number, axis: number) => (hash(i, level, axis) - 0.5) * 0.28 * s;
  const line = (x1: number, y1: number, x2: number, y2: number) => { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); };
  const stroke = (color: string, width: number, alpha = 1, round = false) => {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.globalAlpha = alpha;
    ctx.lineCap = round ? 'round' : 'butt'; ctx.lineJoin = round ? 'round' : 'miter';
    ctx.stroke(); ctx.globalAlpha = 1;
  };

  ctx.fillStyle = c.block;
  ctx.fillRect(0, 0, w, h);

  const f = s / 4;
  // Praças.
  ctx.fillStyle = c.park;
  const pf = f >= 9 ? f : s;
  for (let i = Math.floor(ox / pf) - 2; i <= Math.ceil((ox + w) / pf); i++) for (let j = Math.floor(oy / pf) - 1; j <= Math.ceil((oy + h) / pf); j++) {
    if (hash(i, j, 40 + level) < 0.05) {
      const g = pf * 0.12, pw = pf * (hash(i, j, 3) < 0.4 ? 2 : 1) - 2 * g;
      ctx.fillRect(i * pf - ox + g, j * pf - oy + g, pw, pf - 2 * g);
    }
  }
  // Ruas finas (quadras).
  if (f >= 9) {
    ctx.beginPath();
    for (let i = Math.floor(ox / f) - 1; i <= Math.ceil((ox + w) / f) + 1; i++) if (i % 4) line(i * f - ox, -4, i * f - ox, h + 4);
    for (let j = Math.floor(oy / f) - 1; j <= Math.ceil((oy + h) / f) + 1; j++) if (j % 4) line(-4, j * f - oy, w + 4, j * f - oy);
    stroke(c.fine, 1.6, 0.75);
  }
  // Córregos.
  const B = 11 * s;
  ctx.beginPath();
  for (let k = Math.floor(ox / B) - 1; k <= Math.ceil((ox + w) / B) + 1; k++) {
    if (hash(k, level, 91) > 0.4) continue;
    let first = true;
    for (let y = -28; y <= h + 28; y += 14) {
      const wy = y + oy;
      const x = k * B + B / 2 + 0.9 * s * Math.sin(wy / (2.3 * s)) + 0.35 * s * Math.sin(wy / (0.9 * s)) - ox;
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
  }
  stroke(c.water, 14, 1, true);
  // Ruas e avenidas.
  const minor = new Path2D(), major = new Path2D();
  for (let i = Math.floor(ox / s) - 1; i <= Math.ceil((ox + w) / s) + 1; i++) {
    const x = i * s + jit(i, 1) - ox;
    (i % 4 === 0 ? major : minor).moveTo(x, -8); (i % 4 === 0 ? major : minor).lineTo(x, h + 8);
  }
  for (let j = Math.floor(oy / s) - 1; j <= Math.ceil((oy + h) / s) + 1; j++) {
    const y = j * s + jit(j, 2) - oy;
    (j % 4 === 0 ? major : minor).moveTo(-8, y); (j % 4 === 0 ? major : minor).lineTo(w + 8, y);
  }
  const D = 9 * s, slope = 0.55;
  const m0 = Math.floor((oy - (ox + w) * slope) / D) - 1, m1 = Math.ceil((oy + h - ox * slope) / D) + 1;
  for (let m = m0; m <= m1; m++) {
    if (hash(m, level, 77) > 0.35) continue;
    const y = (x: number) => (x + ox) * slope + m * D - oy;
    major.moveTo(-20, y(-20)); major.lineTo(w + 20, y(w + 20));
  }
  const strokePath = (p: Path2D, color: string, width: number) => { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'butt'; ctx.stroke(p); };
  strokePath(minor, c.minor, 5);
  strokePath(major, c.majorEdge, 11);
  strokePath(major, c.major, 8);
}

/** Camada do mapa simplificado. `redraw()` depois de trocar o tema relê as cores. */
export const DrawnLayer = L.GridLayer.extend({
  initialize(this: L.GridLayer & { _palette: Palette | null }, options?: L.GridLayerOptions) {
    (L.GridLayer.prototype as unknown as { initialize: (o?: L.GridLayerOptions) => void }).initialize.call(this, options);
    this._palette = null;
  },
  redraw(this: L.GridLayer & { _palette: Palette | null }) {
    this._palette = null;
    return L.GridLayer.prototype.redraw.call(this);
  },
  createTile(this: L.GridLayer & { _palette: Palette | null }, coords: L.Coords) {
    const size = this.getTileSize();
    const tile = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    tile.width = size.x * dpr; tile.height = size.y * dpr;
    const ctx = tile.getContext('2d');
    if (ctx) {
      if (!this._palette) this._palette = readPalette();
      ctx.scale(dpr, dpr);
      drawTile(ctx, coords.x * size.x, coords.y * size.y, coords.z, size.x, this._palette);
    }
    return tile;
  }
}) as unknown as new (options?: L.GridLayerOptions) => L.GridLayer;
