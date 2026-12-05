// Tráfego de placas da demonstração (Passo 7). Gera, sempre igual, as passagens de cada dia por empresa,
// o cadastro da portaria e as situações de exemplo dos relatórios. Tudo fictício: placas inventadas.
// O servidor real usa as leituras de verdade; esta função só existe para a demonstração e os testes.
import type { PlateRead, RegisteredVehicle } from '../api/types';

const DAY = 86_400_000;
type Vehicle = { model: string; color: string; type: string };

/* ---------- Números pseudoaleatórios estáveis ---------- */

function hashText(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
/** mulberry32: mesmo texto, mesma sequência. */
export function rng(seed: string) {
  let a = hashText(seed);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: () => number, list: readonly T[]) => list[Math.floor(r() * list.length)];
const LETTERS = 'ABCDEFGHJKLMNPRSTUVWXYZ';
function randomPlate(r: () => number) {
  const L = () => pick(r, LETTERS.split('')), D = () => String(Math.floor(r() * 10));
  return `${L()}${L()}${L()}${D()}${L()}${D()}${D()}`;
}

/* ---------- Datas (Brasília) ---------- */

/** "2026-12-01" do instante em Brasília. */
export const brDayKey = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10);
/** Instante das HH:MM:SS de um dia em Brasília. */
export const brAt = (day: string, h: number, m = 0, s = 0) => new Date(Date.parse(`${day}T00:00:00-03:00`) + ((h * 60 + m) * 60 + s) * 1000).toISOString();
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/** Dia da demonstração (as situações de exemplo são relativas a ele). */
export const DEMO_DAY = '2026-12-01';
/** Quantos dias para trás existem leituras geradas (guarda de 30 dias + 4 semanas para o "dia normal"). */
export const HISTORY_DAYS = 62;

/* ---------- Câmeras de placa e volume ---------- */

const PROFILE_HOME = [3, 2, 1, 1, 2, 12, 55, 150, 120, 70, 62, 66, 80, 76, 72, 80, 95, 125, 140, 110, 75, 50, 30, 14];
const PROFILE_WORK = [1, 1, 0, 0, 1, 6, 30, 110, 150, 90, 60, 70, 110, 105, 70, 60, 70, 120, 95, 40, 20, 10, 5, 2];
const COMPANY_VOLUME: Record<string, { perDay: number; weekend: number; profile: number[] }> = {
  'emp-01': { perDay: 1080, weekend: 0.78, profile: PROFILE_HOME },
  'emp-02': { perDay: 760, weekend: 0.32, profile: PROFILE_WORK },
  'emp-03': { perDay: 260, weekend: 0.9, profile: PROFILE_HOME }
};
/** Peso de cada câmera no movimento (portaria e acessos recebem quase tudo). */
export function cameraWeight(name: string) {
  const n = name.toLowerCase();
  if (/portaria|acesso|portão|portao/.test(n)) return 1;
  if (/garagem|estacionamento/.test(n)) return 0.22;
  return 0.03;
}

/* ---------- Cadastro da portaria (gerado) ---------- */

const MODELS: Array<[string, string]> = [['Onix', 'Carro'], ['HB20', 'Carro'], ['Corolla', 'Carro'], ['Compass', 'Carro'], ['Kicks', 'Carro'], ['Gol', 'Carro'], ['Argo', 'Carro'],
  ['T-Cross', 'Carro'], ['Civic', 'Carro'], ['Strada', 'Caminhonete'], ['Hilux', 'Caminhonete'], ['S10', 'Caminhonete'], ['CG 160', 'Moto'], ['Biz', 'Moto'], ['Fiorino', 'Van'], ['Master', 'Van']];
const COLORS = ['Branca', 'Prata', 'Preta', 'Cinza', 'Vermelha', 'Azul'];
function randomVehicle(r: () => number): Vehicle { const [model, type] = pick(r, MODELS); return { model, color: pick(r, COLORS), type }; }

/** Placas fixas das situações de exemplo (não podem sair do gerador aleatório). */
export const SCRIPTED = {
  target: 'ABC1D23', follower: 'RTA4B21', neighbor: 'KLM7C55', listed: 'RTY2B34', courier: 'HJK3F80', daily: 'PRS3T45', night: 'JTR8K19',
  misread: 'ABC1O23', partial: 'QWE9R8?'
} as const;
const SCRIPTED_VEHICLES: Record<string, Vehicle> = {
  ABC1D23: { model: 'Compass', color: 'Cinza', type: 'Carro' },
  RTA4B21: { model: 'CG 160', color: 'Preta', type: 'Moto' },
  KLM7C55: { model: 'Corolla', color: 'Branca', type: 'Carro' },
  RTY2B34: { model: 'Argo', color: 'Vermelha', type: 'Carro' },
  HJK3F80: { model: 'Master', color: 'Prata', type: 'Van' },
  PRS3T45: { model: 'Strada', color: 'Branca', type: 'Caminhonete' },
  JTR8K19: { model: 'Biz', color: 'Preta', type: 'Moto' }
};
const RESERVED = new Set<string>([...Object.values(SCRIPTED), 'QWE4R56', 'NUV7M41', 'NUV2M48', 'QWE9R87', 'JKL3M45', 'MNB7C81', 'HGF2041', 'ZXC9V12', 'LKJ4H32', 'PQR5S67', 'GHT4E21']);

const residentLabel = (companyType: string) => (companyType === 'empresa' || companyType === 'grupo' ? 'Funcionário' : 'Morador');

/** Cadastro da portaria gerado para a empresa (moradores ou funcionários, prestadores e visitantes frequentes). */
export function generatedRegistry(companyId: string, companyType: string, units: Array<{ id: string; name: string }>): RegisteredVehicle[] {
  const vol = COMPANY_VOLUME[companyId];
  if (!vol) return [];
  const r = rng(`registry:${companyId}`);
  const out: RegisteredVehicle[] = [];
  const used = new Set<string>();
  const plate = () => { let p = randomPlate(r); while (used.has(p) || RESERVED.has(p)) p = randomPlate(r); used.add(p); return p; };
  const residents = Math.round(vol.perDay * 0.2);
  const blocks = companyType === 'empresa' || companyType === 'grupo' ? units.map(u => u.name) : ['bloco A', 'bloco B'];
  const created = `${addDays(DEMO_DAY, -200)}T12:00:00.000Z`;
  const add = (kind: RegisteredVehicle['kind'], label: string, v: Vehicle, p = plate()) =>
    out.push({ id: `veh-${companyId}-${out.length + 1}`, companyId, plate: p, kind, label, vehicle: v, unitId: null, createdAt: created, createdByName: 'Portaria' });
  for (let i = 0; i < residents; i++) add('resident', `${residentLabel(companyType)} · ${pick(r, blocks)}`, randomVehicle(r));
  for (let i = 0; i < Math.round(residents * 0.12); i++) add('provider', `Prestador · ${pick(r, ['entregas', 'manutenção', 'limpeza', 'jardinagem'])}`, randomVehicle(r));
  for (let i = 0; i < Math.round(residents * 0.08); i++) add('visitor', 'Visitante frequente', randomVehicle(r));
  if (companyId === 'emp-01') {
    add('resident', 'Morador · bloco A', SCRIPTED_VEHICLES.ABC1D23, SCRIPTED.target);
    add('resident', 'Morador · bloco B', SCRIPTED_VEHICLES.KLM7C55, SCRIPTED.neighbor);
    add('provider', 'Prestador · entregas', SCRIPTED_VEHICLES.HJK3F80, SCRIPTED.courier);
  }
  return out;
}

/* ---------- Passagens de um dia ---------- */

export interface TrafficCamera { id: string; companyId: string; name: string }
export interface TrafficContext {
  companyId: string;
  cameras: TrafficCamera[];
  registry: RegisteredVehicle[];
}

/** Câmera mais "de entrada" e mais "de saída" da empresa (para as situações de exemplo). */
function gateCameras(cams: TrafficCamera[]) {
  const by = (re: RegExp) => cams.find(c => re.test(c.name.toLowerCase()));
  const entry = by(/entrada/) ?? by(/portaria|acesso|portão/) ?? cams[0];
  const exit = by(/saída|saida/) ?? cams.find(c => c.id !== entry?.id) ?? entry;
  const side = by(/garagem/) ?? exit;
  return { entry, exit, side };
}

/** Leituras pela metade ou trocadas: ~3% (a garagem B piora nos últimos 2 dias, para a verificação da Saúde). */
function degrade(r: () => number, plate: string, cameraId: string, day: string): { plate: string; confidence: number } {
  const bad = cameraId === 'cam-06' && day >= addDays(DEMO_DAY, -1) ? 0.32 : 0.03;
  if (r() >= bad) return { plate, confidence: 90 + Math.floor(r() * 10) };
  if (r() < 0.55) { const i = 3 + Math.floor(r() * 4); return { plate: plate.slice(0, i) + '?' + plate.slice(i + 1), confidence: 55 + Math.floor(r() * 20) }; }
  const swaps: Record<string, string> = { '0': 'O', O: '0', D: 'O', '1': 'I', I: '1', '8': 'B', B: '8', '5': 'S', S: '5', '2': 'Z', Z: '2' };
  const idx = [...plate].findIndex(ch => swaps[ch]);
  if (idx < 0) return { plate: plate.slice(0, 6) + '?', confidence: 60 };
  return { plate: plate.slice(0, idx) + swaps[plate[idx]] + plate.slice(idx + 1), confidence: 58 + Math.floor(r() * 21) };
}

const cache = new Map<string, PlateRead[]>();

/** Todas as passagens de um dia de uma empresa (o dia inteiro; quem consulta corta no "agora"). Ordenadas por horário. */
export function trafficForDay(ctx: TrafficContext, day: string): PlateRead[] {
  const key = `${ctx.companyId}|${day}|${ctx.cameras.map(c => c.id).join(',')}|${ctx.registry.length}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const vol = COMPANY_VOLUME[ctx.companyId];
  const cams = ctx.cameras.filter(c => c.companyId === ctx.companyId);
  if (!vol || !cams.length || day > addDays(DEMO_DAY, 30) || day < addDays(DEMO_DAY, -HISTORY_DAYS)) { cache.set(key, []); return []; }
  const r = rng(`traffic:${ctx.companyId}:${day}`);
  const wd = weekdayOf(day), weekend = wd === 0 || wd === 6;
  const total = vol.perDay * (weekend ? vol.weekend : 1) * (0.94 + r() * 0.12);
  const profileSum = vol.profile.reduce((a, b) => a + b, 0);
  const weights = cams.map(c => cameraWeight(c.name));
  const wSum = weights.reduce((a, b) => a + b, 0);
  const pickCam = () => { let x = r() * wSum; for (let i = 0; i < cams.length; i++) { x -= weights[i]; if (x <= 0) return cams[i]; } return cams[cams.length - 1]; };
  // As placas das situações de exemplo só passam quando o roteiro manda (senão o resultado muda).
  const free = ctx.registry.filter(v => !RESERVED.has(v.plate));
  const residents = free.filter(v => v.kind === 'resident');
  const others = free.filter(v => v.kind !== 'resident');
  const regular = rng(`regular:${ctx.companyId}`);
  const unregisteredPool = Array.from({ length: 140 }, () => ({ plate: randomPlate(regular), vehicle: randomVehicle(regular) })).filter(v => !RESERVED.has(v.plate));
  // Cada veículo tem um "jeito" fixo de usar o portão: um morador passa de 2 a 6 vezes por dia, não centenas.
  const weighted = <T,>(list: T[], min: number, spread: number) => {
    const acc: number[] = [];
    let sum = 0;
    for (let i = 0; i < list.length; i++) { sum += min + regular() * spread; acc.push(sum); }
    return () => { const x = r() * sum; let lo = 0, hi = acc.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (acc[mid] < x) lo = mid + 1; else hi = mid; } return list[lo]; };
  };
  const pickResident = weighted(residents, 0.55, 1.35);
  const pickRegularUnregistered = weighted(unregisteredPool, 0.2, 1.4);
  const out: PlateRead[] = [];
  let n = 0;
  const push = (cameraId: string, at: string, plate: string, vehicle: Vehicle, clean = false) => {
    const q = clean ? { plate, confidence: 96 } : degrade(r, plate, cameraId, day);
    out.push({ id: `syn-${ctx.companyId}-${day.replace(/-/g, '')}-${++n}`, cameraId, companyId: ctx.companyId, at, plate: q.plate, confidence: q.confidence, vehicle });
  };
  for (let h = 0; h < 24; h++) {
    const expected = total * vol.profile[h] / profileSum;
    const count = Math.max(0, Math.round(expected * (0.85 + r() * 0.3)));
    for (let i = 0; i < count; i++) {
      const cam = pickCam();
      const at = brAt(day, h, Math.floor(r() * 60), Math.floor(r() * 60));
      const roll = r();
      if (roll < 0.7 && residents.length) {
        const v = pickResident();
        push(cam.id, at, v.plate, v.vehicle);
      } else if (roll < 0.77 && others.length) {
        const v = others[Math.floor(r() * others.length)];
        push(cam.id, at, v.plate, v.vehicle);
      } else if (r() < 0.6 && unregisteredPool.length) {
        const v = pickRegularUnregistered();
        push(cam.id, at, v.plate, v.vehicle);
      } else {
        let p = randomPlate(r); while (RESERVED.has(p)) p = randomPlate(r);
        push(cam.id, at, p, randomVehicle(r));
      }
    }
  }
  if (ctx.companyId === 'emp-01') scripted(day, cams, push);
  out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  cache.set(key, out);
  return out;
}

/** Situações de exemplo da emp-01 (critérios de aceite do PDF). */
function scripted(day: string, cams: TrafficCamera[], push: (cameraId: string, at: string, plate: string, vehicle: Vehicle, clean?: boolean) => void) {
  const { entry, exit, side } = gateCameras(cams);
  if (!entry || !exit || !side) return;
  const back = Math.round((Date.parse(`${DEMO_DAY}T12:00:00Z`) - Date.parse(`${day}T12:00:00Z`)) / DAY);
  const V = SCRIPTED_VEHICLES, S = SCRIPTED;
  const pair = (cameraId: string, h: number, m: number, s: number, other: string, delta: number) => {
    const at = brAt(day, h, m, s);
    push(cameraId, at, S.target, V.ABC1D23, true);
    push(cameraId, new Date(Date.parse(at) + delta * 1000).toISOString(), other, V[other], true);
  };
  // Andaram juntos: a moto RTA4B21 passa ~40 s depois do ABC1D23 em 7 ocasiões, em 5 dias.
  const moto: Record<number, Array<[string, number, number, number, number]>> = {
    1: [[side.id, 19, 31, 5, 35], [entry.id, 19, 40, 12, 40]],
    2: [[entry.id, 21, 12, 0, 42]],
    3: [[entry.id, 20, 58, 30, 38], [side.id, 22, 5, 0, 51]],
    5: [[entry.id, 19, 52, 10, 41]],
    6: [[entry.id, 20, 15, 40, 44]]
  };
  for (const [cam, h, m, s, d] of moto[back] ?? []) pair(cam, h, m, s, S.follower, d);
  // Vizinho saindo para o trabalho 1 min antes, 4 dias.
  if ([2, 4, 7, 8].includes(back)) pair(exit.id, 7, 11, 0, S.neighbor, -60);
  // Carro da lista de alerta 20 s depois, 3 dias.
  if ([9, 11, 13].includes(back)) pair(entry.id, 22, 3, 0, S.listed, 20);
  // Van de entregas 1 min 30 s antes, 3 vezes em 2 dias.
  if (back === 12) { pair(entry.id, 14, 20, 0, S.courier, -90); pair(entry.id, 16, 45, 0, S.courier, -95); }
  if (back === 14) pair(entry.id, 10, 5, 0, S.courier, -88);
  // Carro não cadastrado que entra todo dia útil das 07h às 08h e sai às 17h.
  const wd = weekdayOf(day);
  if (back >= 0 && back <= 27 && wd >= 1 && wd <= 5) {
    const r = rng(`daily:${day}`);
    push(entry.id, brAt(day, 7, 5 + Math.floor(r() * 45), Math.floor(r() * 60)), S.daily, V.PRS3T45, true);
    push(exit.id, brAt(day, 17, 10 + Math.floor(r() * 40), Math.floor(r() * 60)), S.daily, V.PRS3T45, true);
  }
  // Moto que só aparece de madrugada.
  if (back >= 1 && back <= 20 && back % 2 === 0) push(entry.id, brAt(day, 1, 10 + back, 0), S.night, V.JTR8K19, true);
  if (back === 0) {
    // Passaram nos mesmos pontos (hoje): RTA4B21 nos 3 trechos; KLM7C55 em 2 de 3.
    push(entry.id, brAt(day, 14, 51, 8), S.follower, V.RTA4B21, true);
    push(side.id, brAt(day, 15, 4, 20), S.follower, V.RTA4B21, true);
    push(exit.id, brAt(day, 15, 33, 2), S.follower, V.RTA4B21, true);
    push(entry.id, brAt(day, 14, 49, 30), S.neighbor, V.KLM7C55, true);
    push(exit.id, brAt(day, 15, 37, 45), S.neighbor, V.KLM7C55, true);
    // Passo 8 (busca de placas): NUV?M4? acha NUV7M41 e NUV2M48; QWE* acha a moto QWE9R87; ABC1D23 ainda passa às 15:38.
    push(entry.id, brAt(day, 14, 12, 40), 'NUV7M41', { model: 'Hilux', color: 'Branca', type: 'Caminhonete' }, true);
    push(side.id, brAt(day, 12, 40, 15), 'NUV2M48', { model: 'Hilux', color: 'Branca', type: 'Caminhonete' }, true);
    push(exit.id, brAt(day, 11, 5, 30), 'QWE9R87', { model: 'CG 160', color: 'Preta', type: 'Moto' }, true);
    push(entry.id, brAt(day, 15, 38, 10), S.target, V.ABC1D23, true);
  }
}

/** Leituras de exemplo para corrigir (hoje): ABC1O23 (O↔D) e QWE9R8? (último caractere). Ficam fora do sorteio para terem id fixo. */
export function scriptedFixReads(cams: TrafficCamera[]): PlateRead[] {
  const { entry, exit } = gateCameras(cams.filter(c => c.companyId === 'emp-01'));
  if (!entry || !exit) return [];
  return [
    { id: 'fix-emp-01-1', cameraId: entry.id, companyId: 'emp-01', at: brAt(DEMO_DAY, 14, 40, 12), plate: SCRIPTED.misread, confidence: 61, vehicle: SCRIPTED_VEHICLES.ABC1D23 },
    { id: 'fix-emp-01-2', cameraId: exit.id, companyId: 'emp-01', at: brAt(DEMO_DAY, 7, 12, 30), plate: SCRIPTED.partial, confidence: 70, vehicle: { model: 'Onix', color: 'Prata', type: 'Carro' } }
  ];
}
