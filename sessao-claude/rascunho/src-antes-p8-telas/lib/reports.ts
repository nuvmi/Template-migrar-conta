// Regras dos relatórios de placas (Passo 7). Funções puras: recebem as leituras já filtradas pelo que a pessoa vê
// e devolvem os números. O servidor real aplica as mesmas regras; a demonstração e os testes usam estas.
import type {
  ConvoyPass, ConvoyRow, FrequentRow, HeatmapResult, MovementPoint, PlateRead, ReadToFix, RegisteredVehicle, ReportCompare, ReportKind, ReportScale,
  SamePointsRow, SchedulePeriod, SearchReason, SearchReasonKind, VehicleSituation, WatchEntry
} from '../api/types';
import { CONFUSIONS, normalizePlate, plateFormat } from './watchlists';

const DAY = 86_400_000, HOUR = 3_600_000;
const BR = 3 * HOUR;
const brDay = (iso: string) => new Date(Date.parse(iso) - BR).toISOString().slice(0, 10);
const brHour = (iso: string) => new Date(Date.parse(iso) - BR).getUTCHours();
const brWeekday = (iso: string) => new Date(Date.parse(iso) - BR).getUTCDay();
const startOfBrDay = (iso: string) => new Date(`${brDay(iso)}T00:00:00-03:00`).toISOString();
const plusMs = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();

/* ---------- Catálogo ---------- */

export interface ReportInfo { kind: ReportKind; path: string; title: string; hint: string; permission: string; plates: boolean; investigation: boolean }
/** Lista lateral da central de relatórios (só aparece o que a pessoa pode ver). */
export const reportCatalog: ReportInfo[] = [
  { kind: 'movement', path: '/relatorios/movimento', title: 'Movimento de veículos', hint: 'quantos passaram e quando', permission: 'reports.view', plates: false, investigation: false },
  { kind: 'frequent', path: '/relatorios/frequentes', title: 'Veículos frequentes', hint: 'quem mais aparece', permission: 'reports.frequent', plates: true, investigation: false },
  { kind: 'convoy', path: '/relatorios/andaram-juntos', title: 'Andaram juntos', hint: 'um seguindo o outro', permission: 'reports.investigate', plates: true, investigation: true },
  { kind: 'same_points', path: '/relatorios/mesmos-pontos', title: 'Passaram nos mesmos pontos', hint: 'cruzar câmeras e horários', permission: 'reports.investigate', plates: true, investigation: true },
  { kind: 'heatmap', path: '/relatorios/mapa-de-calor', title: 'Mapa de calor', hint: 'onde passa mais carro', permission: 'reports.view', plates: false, investigation: false },
  { kind: 'reads_fix', path: '/relatorios/leituras-para-corrigir', title: 'Leituras para corrigir', hint: 'placas lidas pela metade', permission: 'reads.fix', plates: true, investigation: false },
  { kind: 'scene_count', path: '/relatorios/contagem', title: 'Contagem de pessoas e veículos', hint: 'quantos passaram numa câmera', permission: 'live.view', plates: false, investigation: false },
  { kind: 'availability', path: '/saude/relatorio', title: 'Disponibilidade das câmeras', hint: 'quanto tempo ficaram no ar', permission: 'health.report', plates: false, investigation: false }
];
export const reportInfo = (kind: ReportKind) => reportCatalog.find(r => r.kind === kind)!;

/** Relatórios que a pessoa vê na lista. Mapa de calor só com 5 ou mais câmeras de placa com localização. */
export function visibleReports(can: (permission: string) => boolean, heatmapEligible: boolean) {
  return reportCatalog.filter(r => can(r.permission) && (r.kind !== 'heatmap' || heatmapEligible));
}

/* ---------- Período e escala ---------- */

export type PeriodPreset = 'today' | 'yesterday' | '7d' | '30d' | 'custom';
export const periodLabels: Record<PeriodPreset, string> = { today: 'Hoje', yesterday: 'Ontem', '7d': '7 dias', '30d': '30 dias', custom: 'Personalizado' };
/** Início e fim de um atalho de período (fim = fim do dia de hoje; quem consulta corta no "agora"). */
export function periodRange(preset: Exclude<PeriodPreset, 'custom'>, nowIso: string) {
  const today = startOfBrDay(nowIso);
  const endToday = plusMs(today, DAY - 1000);
  if (preset === 'today') return { from: today, to: endToday };
  if (preset === 'yesterday') return { from: plusMs(today, -DAY), to: plusMs(today, -1000) };
  if (preset === '7d') return { from: plusMs(today, -6 * DAY), to: endToday };
  return { from: plusMs(today, -29 * DAY), to: endToday };
}
/** Escala automática: até 2 dias → 1 hora; até 31 dias → 1 dia; mais → 1 semana. */
export function autoScale(from: string, to: string): ReportScale {
  const days = (Date.parse(to) - Date.parse(from)) / DAY;
  return days <= 2 ? '1h' : days <= 31 ? '1d' : '1w';
}
export const scaleLabels: Record<ReportScale, string> = { '15m': '15 min', '1h': '1 hora', '1d': '1 dia', '1w': '1 semana' };
export const compareLabels: Record<ReportCompare, string> = {
  weeks4: 'média dos mesmos dias das últimas 4 semanas', yesterday: 'ontem', last_week: 'mesmo dia da semana passada', none: 'nada'
};
const SCALE_MS: Record<ReportScale, number> = { '15m': 15 * 60_000, '1h': HOUR, '1d': DAY, '1w': 7 * DAY };

/** Intervalos do gráfico (os dias começam à meia-noite de Brasília). */
export function buckets(from: string, to: string, scale: ReportScale): Array<{ start: string; end: string }> {
  const out: Array<{ start: string; end: string }> = [];
  let t = scale === '1d' || scale === '1w' ? Date.parse(startOfBrDay(from)) : Date.parse(from);
  const end = Date.parse(to);
  while (t <= end && out.length < 400) {
    const next = t + SCALE_MS[scale];
    out.push({ start: new Date(t).toISOString(), end: new Date(next - 1000).toISOString() });
    t = next;
  }
  return out;
}

/** O período pedido não pode passar da guarda das leituras (ex.: 30 dias). */
export function clampToRetention(from: string, to: string, retentionDays: number, nowIso: string) {
  const min = plusMs(startOfBrDay(nowIso), -(retentionDays - 1) * DAY);
  return { from: from < min ? min : from, to, clamped: from < min };
}

/* ---------- Situação de uma placa ---------- */

export const isFullRead = (r: Pick<PlateRead, 'plate' | 'confidence'>) => !r.plate.includes('?') && r.confidence >= 80;

export interface SituationInfo { situation: VehicleSituation; label: string; watchEntryId: string | null; registered: boolean }
export const situationLabels: Record<VehicleSituation, string> = {
  resident: 'Morador', provider: 'Prestador', visitor: 'Visitante', unregistered: 'Não cadastrado', watch: 'Na lista de alerta'
};
/** Cruza a placa com o cadastro da portaria e com as listas de alerta ativas (Passo 6). Lista vem primeiro. */
export function situationResolver(registry: RegisteredVehicle[], watch: Array<Pick<WatchEntry, 'id' | 'plate' | 'status' | 'kind'>>) {
  const reg = new Map(registry.map(v => [v.plate, v]));
  const listed = new Map<string, string>();
  for (const e of watch) if (e.kind === 'plate' && e.plate && (e.status === 'active' || e.status === 'paused')) listed.set(normalizePlate(e.plate.text), e.id);
  return (plate: string): SituationInfo => {
    const p = normalizePlate(plate);
    const v = reg.get(p);
    const w = listed.get(p) ?? null;
    if (w) return { situation: 'watch', label: v ? `Na lista de alerta · ${v.label}` : 'Na lista de alerta', watchEntryId: w, registered: !!v };
    if (v) return { situation: v.kind, label: v.label, watchEntryId: null, registered: true };
    return { situation: 'unregistered', label: 'Não cadastrado', watchEntryId: null, registered: false };
  };
}
export type SituationOf = ReturnType<typeof situationResolver>;

/* ---------- Movimento ---------- */

export interface MovementInput {
  reads: PlateRead[];
  from: string;
  to: string;
  scale: ReportScale;
  compare: ReportCompare;
  nowIso: string;
  cameras: Array<{ id: string; name: string }>;
  situationOf: SituationOf;
  /** Passagens nas mesmas câmeras num intervalo qualquer (para o "dia normal"). */
  countIn: (startIso: string, endIso: string) => number;
  residentLabel?: string;
}
const COMPARE_SHIFTS: Record<ReportCompare, number[]> = { weeks4: [7, 14, 21, 28], yesterday: [1], last_week: [7], none: [] };

export function movementReport(i: MovementInput) {
  const now = Date.parse(i.nowIso);
  const shifts = COMPARE_SHIFTS[i.compare].map(d => d * DAY);
  const normalIn = (a: string, b: string) => (shifts.length ? Math.round(shifts.reduce((s, d) => s + i.countIn(plusMs(a, -d), plusMs(b, -d)), 0) / shifts.length) : null);
  const reads = i.reads.filter(r => Date.parse(r.at) <= now && r.at >= i.from && r.at <= i.to);
  const series: MovementPoint[] = buckets(i.from, i.to, i.scale).map(b => {
    const started = Date.parse(b.start) <= now;
    const inProgress = started && Date.parse(b.end) >= now;
    const passages = started ? reads.filter(r => r.at >= b.start && r.at <= b.end).length : null;
    return { start: b.start, end: b.end, passages, normal: normalIn(b.start, b.end), inProgress };
  });
  const passages = reads.length;
  const full = reads.filter(isFullRead);
  const plates = new Map<string, SituationInfo>();
  for (const r of full) if (!plates.has(r.plate)) plates.set(r.plate, i.situationOf(r.plate));
  const distinct = plates.size;
  const unregistered = [...plates.values()].filter(s => !s.registered).length;
  const untilNow = new Date(Math.min(now, Date.parse(i.to))).toISOString();
  const normalNow = normalIn(i.from, untilNow);
  const done = series.filter(p => p.passages !== null) as Array<MovementPoint & { passages: number }>;
  const top = done.reduce<(MovementPoint & { passages: number }) | null>((best, p) => (!best || p.passages > best.passages ? p : best), null);
  const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);
  const byCamera = i.cameras.map(c => ({ cameraId: c.id, name: c.name, passages: reads.filter(r => r.cameraId === c.id).length })).sort((a, b) => b.passages - a.passages);
  const types = new Map<string, number>();
  for (const r of reads) types.set(r.vehicle.type, (types.get(r.vehicle.type) ?? 0) + 1);
  const byType = [...types.entries()].map(([type, n]) => ({ type, passages: n, pct: pct(n, passages) })).sort((a, b) => b.passages - a.passages);
  const sit = { resident: 0, visitor_provider: 0, unregistered: 0 };
  for (const r of full) {
    const s = plates.get(r.plate)!;
    if (!s.registered) sit.unregistered++;
    else if (s.situation === 'resident' || (s.situation === 'watch' && /^(Morador|Funcionário)/.test(s.label.replace('Na lista de alerta · ', '')))) sit.resident++;
    else sit.visitor_provider++;
  }
  const fullTotal = full.length;
  const bySituation = ([
    ['resident', i.residentLabel ?? 'Moradores'], ['visitor_provider', 'Visitantes e prestadores'], ['unregistered', 'Não cadastrados']
  ] as const).map(([situation, label]) => ({ situation, label, passages: sit[situation], pct: pct(sit[situation], fullTotal) }));
  return {
    passages, distinct, unregistered, unregisteredPct: pct(unregistered, distinct),
    deltaVsNormal: normalNow ? Math.round(((passages - normalNow) / normalNow) * 100) / 100 : null,
    busiest: top ? { start: top.start, end: top.end, passages: top.passages } : null,
    series, byCamera, byType, bySituation,
    fullReadPct: pct(full.length, passages), partialReads: passages - full.length
  };
}

/* ---------- Veículos frequentes ---------- */

const isNight = (iso: string) => { const h = brHour(iso); return h >= 22 || h < 5; };
/** "dias úteis, 07h–08h", "fins de semana, 10h–11h", "todos os dias, 01h–02h". */
export function typicalText(times: string[]) {
  if (!times.length) return '';
  const weekdays = times.filter(t => { const d = brWeekday(t); return d >= 1 && d <= 5; }).length;
  const when = weekdays / times.length >= 0.85 ? 'dias úteis' : weekdays / times.length <= 0.15 ? 'fins de semana' : 'todos os dias';
  const hours = new Array(24).fill(0);
  for (const t of times) hours[brHour(t)]++;
  const h = hours.indexOf(Math.max(...hours));
  const pad = (n: number) => String(n % 24).padStart(2, '0');
  return `${when}, ${pad(h)}h–${pad(h + 1)}h`;
}

export function frequentReport(reads: PlateRead[], situationOf: SituationOf, opts: { onlyUnregistered?: boolean; minDays?: number; nightOnly?: boolean } = {}): FrequentRow[] {
  const groups = new Map<string, PlateRead[]>();
  for (const r of reads) {
    if (!isFullRead(r) || (opts.nightOnly && !isNight(r.at))) continue;
    const list = groups.get(r.plate);
    if (list) list.push(r); else groups.set(r.plate, [r]);
  }
  const rows: FrequentRow[] = [];
  for (const [plate, list] of groups) {
    if (list.length < 2) continue;
    const days = new Set(list.map(r => brDay(r.at))).size;
    if (opts.minDays && days < opts.minDays) continue;
    const s = situationOf(plate);
    if (opts.onlyUnregistered && s.registered) continue;
    const sorted = [...list].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    rows.push({
      plate, vehicle: sorted[sorted.length - 1].vehicle, passages: list.length, days, firstAt: sorted[0].at, lastAt: sorted[sorted.length - 1].at,
      typical: typicalText(list.map(r => r.at)), situation: s.situation, situationLabel: s.label, watchEntryId: s.watchEntryId,
      cameraIds: [...new Set(list.map(r => r.cameraId))]
    });
  }
  return rows.sort((a, b) => b.days - a.days || b.passages - a.passages).slice(0, 200);
}

/* ---------- Andaram juntos ---------- */

export const convoyWindows = [30, 60, 120, 300, 600];
export const DEFAULT_CONVOY = { windowSec: 120, minTimes: 3 };
/**
 * Veículos que passaram na mesma câmera até `windowSec` antes ou depois da placa pesquisada, pelo menos `minTimes` vezes.
 * Conta uma vez por passagem da placa pesquisada (o mais perto no tempo).
 */
export function convoyReport(reads: PlateRead[], target: string, windowSec: number, minTimes: number, situationOf: SituationOf, hideResidents = false): ConvoyRow[] {
  const plate = normalizePlate(target);
  const sorted = [...reads].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const targetPasses = sorted.filter(r => r.plate === plate);
  const found = new Map<string, { passes: ConvoyPass[]; vehicle: PlateRead['vehicle']; lastAt: string }>();
  for (const t of targetPasses) {
    const tt = Date.parse(t.at);
    const best = new Map<string, PlateRead>();
    for (const r of sorted) {
      const dt = Date.parse(r.at) - tt;
      if (dt < -windowSec * 1000) continue;
      if (dt > windowSec * 1000) break;
      if (r.cameraId !== t.cameraId || r.plate === plate || !isFullRead(r)) continue;
      const prev = best.get(r.plate);
      if (!prev || Math.abs(Date.parse(prev.at) - tt) > Math.abs(dt)) best.set(r.plate, r);
    }
    for (const [p, r] of best) {
      const item = found.get(p) ?? { passes: [], vehicle: r.vehicle, lastAt: r.at };
      item.passes.push({ cameraId: t.cameraId, targetAt: t.at, otherAt: r.at, deltaSec: Math.round((Date.parse(r.at) - tt) / 1000) });
      if (r.at > item.lastAt) item.lastAt = r.at;
      found.set(p, item);
    }
  }
  const rows: ConvoyRow[] = [];
  for (const [p, item] of found) {
    if (item.passes.length < minTimes) continue;
    const s = situationOf(p);
    if (hideResidents && s.situation === 'resident') continue;
    const deltas = item.passes.map(x => x.deltaSec);
    const avg = Math.round(deltas.reduce((a, b) => a + b, 0) / deltas.length);
    rows.push({
      plate: p, vehicle: item.vehicle, times: item.passes.length, days: new Set(item.passes.map(x => brDay(x.targetAt))).size, avgDeltaSec: avg,
      side: deltas.every(d => d >= 0) ? 'after' : deltas.every(d => d <= 0) ? 'before' : 'both',
      cameraIds: [...new Set(item.passes.map(x => x.cameraId))], lastAt: item.lastAt,
      situation: s.situation, situationLabel: s.label, watchEntryId: s.watchEntryId, passes: item.passes.sort((a, b) => Date.parse(b.targetAt) - Date.parse(a.targetAt))
    });
  }
  return rows.sort((a, b) => b.times - a.times || Math.abs(a.avgDeltaSec) - Math.abs(b.avgDeltaSec));
}
/** "40 s depois", "1 min antes", "1 min 30 s antes". */
export function deltaText(sec: number) {
  const a = Math.abs(sec), m = Math.floor(a / 60), s = a % 60;
  const amount = m ? (s ? `${m} min ${s} s` : `${m} min`) : `${s} s`;
  return sec === 0 ? 'no mesmo instante' : `${amount} ${sec > 0 ? 'depois' : 'antes'}`;
}

/* ---------- Passaram nos mesmos pontos ---------- */

export const SEGMENT_MINUTES = 10;
export function samePointsReport(segments: PlateRead[][], minSegments: number, situationOf: SituationOf): SamePointsRow[] {
  const byPlate = new Map<string, { vehicle: PlateRead['vehicle']; hits: Array<{ cameraId: string; at: string } | null> }>();
  segments.forEach((list, i) => {
    for (const r of [...list].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) {
      if (!isFullRead(r)) continue;
      const item = byPlate.get(r.plate) ?? { vehicle: r.vehicle, hits: segments.map(() => null) };
      if (!item.hits[i]) item.hits[i] = { cameraId: r.cameraId, at: r.at };
      byPlate.set(r.plate, item);
    }
  });
  const rows: SamePointsRow[] = [];
  for (const [plate, item] of byPlate) {
    const count = item.hits.filter(Boolean).length;
    if (count < minSegments) continue;
    const s = situationOf(plate);
    rows.push({ plate, vehicle: item.vehicle, hits: item.hits, count, situation: s.situation, situationLabel: s.label, watchEntryId: s.watchEntryId });
  }
  return rows.sort((a, b) => b.count - a.count || a.plate.localeCompare(b.plate));
}
export function samePointsProblem(segments: Array<{ cameraIds: string[]; from: string; to: string }>, minSegments: number): string | null {
  if (segments.length < 2 || segments.length > 5) return 'Use de 2 a 5 trechos.';
  for (const [i, s] of segments.entries()) {
    if (!s.cameraIds.length) return `Escolha a câmera do trecho ${i + 1}.`;
    if (!s.from || !s.to || s.to <= s.from) return `O fim do trecho ${i + 1} precisa ser depois do início.`;
    if (Date.parse(s.to) - Date.parse(s.from) > 6 * HOUR) return `O trecho ${i + 1} pode ter no máximo 6 horas.`;
  }
  if (minSegments < 2 || minSegments > segments.length) return `"Pelo menos" vai de 2 a ${segments.length}.`;
  return null;
}

/* ---------- Mapa de calor ---------- */

export const HEATMAP_MIN_CAMERAS = 5;
export function heatmapReport(reads: PlateRead[], cameras: Array<{ id: string; name: string; lat: number | null; lng: number | null }>): Omit<HeatmapResult, 'companyId'> {
  const located = cameras.filter(c => typeof c.lat === 'number' && typeof c.lng === 'number' && (c.lat !== 0 || c.lng !== 0));
  const rows = located.map(c => {
    const byHour = new Array(24).fill(0);
    let passages = 0;
    for (const r of reads) if (r.cameraId === c.id) { byHour[brHour(r.at)]++; passages++; }
    return { cameraId: c.id, name: c.name, lat: c.lat as number, lng: c.lng as number, passages, byHour };
  });
  return {
    eligible: located.length >= HEATMAP_MIN_CAMERAS,
    cameras: rows.sort((a, b) => b.passages - a.passages),
    missing: cameras.filter(c => !located.includes(c)).map(c => ({ cameraId: c.id, name: c.name })),
    max: Math.max(0, ...rows.map(r => r.passages))
  };
}

/* ---------- Leituras para corrigir ---------- */

export const FIX_CONFIDENCE = 80;
const swapsOf = (ch: string) => CONFUSIONS.find(set => set.includes(ch))?.filter(x => x !== ch) ?? [];
/** Placas candidatas a partir de uma leitura com "?" ou com um caractere de troca comum. */
export function plateCandidates(read: string): string[] {
  const p = read.toUpperCase().replace(/[^A-Z0-9?]/g, '');
  const out = new Set<string>();
  const q = p.indexOf('?');
  if (q >= 0) {
    if (p.indexOf('?', q + 1) >= 0) return [];
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') { const c = p.slice(0, q) + ch + p.slice(q + 1); if (plateFormat(c)) out.add(c); }
    return [...out];
  }
  [...p].forEach((ch, i) => { for (const alt of swapsOf(ch)) { const c = p.slice(0, i) + alt + p.slice(i + 1); if (plateFormat(c)) out.add(c); } });
  return [...out];
}

export interface KnownPlates { watch: Map<string, string>; registry: Map<string, string>; seen: Map<string, number> }
/** Fila: confiança abaixo de 80% ou placa incompleta, sem correção ainda. Sugestão: prefere lista de alerta, depois cadastro, depois placas já vistas. */
export function readsToFix(reads: PlateRead[], known: KnownPlates, correctedIds: Set<string>): ReadToFix[] {
  const out: ReadToFix[] = [];
  for (const r of reads) {
    if (correctedIds.has(r.id) || isFullRead(r)) continue;
    const partial = r.plate.includes('?');
    const cands = plateCandidates(r.plate);
    const score = (c: string) => (known.watch.has(c) ? 1000 : 0) + (known.registry.has(c) ? 500 : 0) + Math.min(known.seen.get(c) ?? 0, 400);
    const ranked = cands.filter(c => known.watch.has(c) || known.registry.has(c) || (known.seen.get(c) ?? 0) >= 2).sort((a, b) => score(b) - score(a));
    // Sugestão só quando há uma escolha clara (a primeira bem acima da segunda).
    const best = ranked[0] && (ranked.length === 1 || score(ranked[0]) >= score(ranked[1]) * 2) ? ranked[0] : null;
    let why = partial ? `${r.plate.indexOf('?') === r.plate.length - 1 ? 'Último caractere' : 'Um caractere'} não lido` : `Confiança de ${r.confidence}%`;
    if (best) {
      const i = [...best].findIndex((ch, k) => ch !== r.plate[k]);
      const pairTxt = !partial && i >= 0 ? `${r.plate[i]}↔${best[i]}, ${r.confidence}%. ` : `${why}. `;
      const knownTxt = known.watch.has(best) ? `A sugestão já é uma placa conhecida (está na lista de alerta "${known.watch.get(best)}").`
        : known.registry.has(best) ? `A sugestão é uma placa cadastrada (${known.registry.get(best)}).` : 'A sugestão já passou outras vezes por aqui.';
      why = pairTxt + knownTxt;
    }
    out.push({ id: r.id, cameraId: r.cameraId, companyId: r.companyId, at: r.at, plate: r.plate, confidence: r.confidence, kind: partial ? 'partial' : 'low', suggestion: best, why });
  }
  return out.sort((a, b) => Number(!!b.suggestion) - Number(!!a.suggestion) || Date.parse(b.at) - Date.parse(a.at));
}
export function fixProblem(value: string): string | null {
  if (value === 'illegible') return null;
  return plateFormat(value) ? null : 'Placa inválida. Use o formato antigo (ABC-1234) ou Mercosul (ABC1D23).';
}

/* ---------- Motivo das pesquisas ---------- */

export const reasonKinds: Record<SearchReasonKind, string> = {
  event: 'Ocorrência na unidade', authority: 'Pedido de autoridade', client: 'Pedido do cliente', other: 'Outro'
};
export function reasonProblem(r: Partial<SearchReason> | null | undefined): string | null {
  if (!r || !r.kind || !(r.kind in reasonKinds)) return 'Escolha o motivo da pesquisa.';
  if (r.kind === 'event' && r.eventId) return null;
  if ((r.text ?? '').trim().length < 5) return 'Descreva o motivo (pelo menos 5 letras). Ele vai para o registro de atividades.';
  return null;
}
export const reasonText = (r: SearchReason, eventTitle?: string) =>
  r.kind === 'event' && r.eventId ? `ocorrência ${eventTitle ?? r.eventId}${r.text.trim() ? ` (${r.text.trim()})` : ''}` : `${reasonKinds[r.kind].toLowerCase()}: ${r.text.trim()}`;
/** Rodapé das exportações com placas. */
export const exportFooter = (name: string, whenText: string, reason?: string) => `Exportado por ${name} em ${whenText}${reason ? ` · motivo: ${reason}` : ''}`;

/* ---------- Envios agendados ---------- */

export const schedulableReports = ['movement', 'frequent', 'heatmap', 'availability'] as const;
export const canSchedule = (kind: ReportKind) => (schedulableReports as readonly string[]).includes(kind);
/** Agregados vão anexados; listas de placas vão como link que pede login. */
export const deliveryFor = (kind: ReportKind): 'attachment' | 'link' => (reportInfo(kind).plates ? 'link' : 'attachment');
export const schedulePeriodLabels: Record<SchedulePeriod, string> = { yesterday: 'dia anterior', last_week: 'semana anterior', last_month: 'mês anterior' };
export const frequencyLabels = { daily: 'Diário', weekly: 'Semanal', monthly: 'Mensal' } as const;
export const weekdayNames = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
/** "toda segunda 07:00", "todo dia 1 · 08:00", "todo dia 07:00". */
export function scheduleText(s: { frequency: 'daily' | 'weekly' | 'monthly'; day: number | null; time: string }) {
  if (s.frequency === 'weekly') return `${s.day === 0 || s.day === 6 ? 'todo' : 'toda'} ${weekdayNames[s.day ?? 1]} ${s.time}`;
  if (s.frequency === 'monthly') return `todo dia ${s.day ?? 1} · ${s.time}`;
  return `todo dia ${s.time}`;
}
/** Próximo envio depois de `nowIso` (horário de Brasília). */
export function nextRun(s: { frequency: 'daily' | 'weekly' | 'monthly'; day: number | null; time: string }, nowIso: string) {
  const [hh, mm] = s.time.split(':').map(Number);
  for (let i = 0; i < 62; i++) {
    const day = new Date(Date.parse(startOfBrDay(nowIso)) + i * DAY + BR).toISOString().slice(0, 10);
    const at = new Date(`${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00-03:00`).toISOString();
    if (at <= nowIso) continue;
    const wd = new Date(`${day}T12:00:00Z`).getUTCDay(), dom = Number(day.slice(8, 10));
    if (s.frequency === 'daily' || (s.frequency === 'weekly' && wd === (s.day ?? 1)) || (s.frequency === 'monthly' && dom === (s.day ?? 1))) return at;
  }
  return null;
}
export interface ScheduleDraft { report: ReportKind; name: string; frequency: 'daily' | 'weekly' | 'monthly'; day: number | null; time: string; recipients: { userIds: string[]; emails: string[] }; format: 'pdf' | 'xlsx' | 'link' }
export function scheduleProblem(d: ScheduleDraft): [string, string] | null {
  if (!canSchedule(d.report)) return ['rs-report', 'Pesquisas por placa não podem ser agendadas.'];
  if (d.name.trim().length < 3) return ['rs-name', 'Dê um nome ao envio.'];
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)) return ['rs-time', 'Hora inválida.'];
  if (d.frequency === 'weekly' && (d.day === null || d.day < 0 || d.day > 6)) return ['rs-day', 'Escolha o dia da semana.'];
  if (d.frequency === 'monthly' && (d.day === null || d.day < 1 || d.day > 28)) return ['rs-day', 'Escolha um dia de 1 a 28.'];
  if (!d.recipients.userIds.length && !d.recipients.emails.length) return ['rs-recipients', 'Escolha pelo menos um destinatário.'];
  if (d.recipients.emails.some(e => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) return ['rs-recipients', 'Há um e-mail inválido.'];
  return null;
}

/* ---------- Planilha ---------- */

const csvCell = (v: unknown) => { const t = String(v ?? ''); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export const toCsv = (rows: unknown[][]) => '﻿' + rows.map(r => r.map(csvCell).join(';')).join('\n') + '\n';
export { brDay as reportDay, brHour as reportHour };
