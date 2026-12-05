// Regras dos cortes e timelapses (Passo 2). Funções puras: as telas e o mock usam as mesmas contas.
// O servidor real deve aplicar as mesmas regras (limites do plano, validade, protocolo, cadeia de custódia).
import type { Clip, Plan, ShareLink, Timelapse } from '../api/types';

export const CLIP_SPEEDS: Array<{ value: Clip['speed']; label: string; factor: number }> = [
  { value: 'normal', label: 'Normal', factor: 1 },
  { value: '2x', label: '2×', factor: 2 },
  { value: '8x', label: '8×', factor: 8 }
];

/** Validades oferecidas (dias). null = manter. */
export const VALIDITY_OPTIONS: Array<number | null> = [7, 30, 90, null];
export const validityLabel = (days: number | null) => (days === null ? 'Manter' : `${days} dias`);

/** Zoom da linha do tempo da tela Gravações (segundos visíveis). */
export const TIMELINE_ZOOMS = [
  { value: 86400, label: '24 h' },
  { value: 3600, label: '1 h' },
  { value: 1800, label: '30 min' },
  { value: 300, label: '5 min' }
];

/** Cortes e timelapses gerando ao mesmo tempo por usuário. Os demais ficam "Na fila". */
export const MAX_PARALLEL_JOBS = 3;

/** Limites de cortes do plano. Sem plano: os do plano de entrada. */
export function clipLimits(plan: Pick<Plan, 'clips'> | null | undefined) {
  const maxHours = plan?.clips?.maxHours ?? 2;
  const maxDays = plan?.clips === undefined || plan === null ? 7 : plan.clips.maxDays;
  const validities = VALIDITY_OPTIONS.filter(d => (maxDays === null ? true : d !== null && d <= maxDays));
  return { maxSeconds: maxHours * 3600, maxHours, maxDays, validities };
}

/** Protocolo: PREFIXO-ANO-000001, sequência por empresa e por ano. */
export function nextProtocol(prefix: 'CRT' | 'TLP', year: number, existing: Array<{ protocol: string; companyId: string | null }>, companyId: string | null) {
  const head = `${prefix}-${year}-`;
  const last = existing
    .filter(x => x.companyId === companyId && x.protocol.startsWith(head))
    .map(x => Number(x.protocol.slice(head.length)) || 0)
    .reduce((a, b) => Math.max(a, b), 0);
  return head + String(last + 1).padStart(6, '0');
}

const toMs = (iso: string) => Date.parse(iso);
export const durationSeconds = (start: string, end: string) => Math.max(0, Math.round((toMs(end) - toMs(start)) / 1000));

/** Tamanho estimado (bytes): ~2 Mbit/s por câmera no fluxo principal; velocidades maiores encurtam o vídeo. */
export function estimateBytes(seconds: number, speed: Clip['speed'] = 'normal', cameras = 1) {
  const factor = CLIP_SPEEDS.find(s => s.value === speed)?.factor ?? 1;
  return Math.round((seconds / factor) * 2_000_000 / 8 * Math.max(1, cameras));
}

export function formatBytes(bytes: number) {
  if (bytes >= 1e9) return `${(bytes / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} GB`;
  if (bytes >= 1e6) return `${Math.round(bytes / 1e6).toLocaleString('pt-BR')} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3)).toLocaleString('pt-BR')} kB`;
}

/** "7 min 45 s", "1 h 05 min", "30 s". */
export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  if (h) return `${h} h ${String(m).padStart(2, '0')} min`;
  if (m) return r ? `${m} min ${r} s` : `${m} min`;
  return `${r} s`;
}

/** Quantas partes do trecho caem fora dos segmentos gravados (segundos do dia). */
export function gapsIn(from: number, to: number, segments: Array<[number, number]>) {
  if (to <= from) return 0;
  const inside = segments.map(([a, b]) => [Math.max(a, from), Math.min(b, to)] as [number, number]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  if (!inside.length) return 1;
  let gaps = 0, cursor = from;
  for (const [a, b] of inside) { if (a > cursor) gaps++; cursor = Math.max(cursor, b); }
  if (cursor < to) gaps++;
  return gaps;
}

export interface ClipDraft { name: string; startSec: number; endSec: number; validityDays: number | null; cameraIds: string[] }

/** Problemas do formulário "Novo corte" (vazio = pode gerar). */
export function clipProblems(draft: ClipDraft, limits: ReturnType<typeof clipLimits>, running: number) {
  const out: string[] = [];
  const length = draft.endSec - draft.startSec;
  if (!draft.name.trim()) out.push('Dê um nome ao corte.');
  if (!draft.cameraIds.length) out.push('Escolha a câmera.');
  if (length <= 0) out.push('O fim precisa ser depois do início.');
  else if (length < 5) out.push('O corte precisa ter pelo menos 5 segundos.');
  else if (length > limits.maxSeconds) out.push(`O plano permite cortes de até ${limits.maxHours} h. Para períodos longos, use um timelapse.`);
  if (!limits.validities.includes(draft.validityDays)) out.push('Esta validade não está disponível no plano.');
  if (running >= MAX_PARALLEL_JOBS) out.push(`Você já tem ${MAX_PARALLEL_JOBS} cortes ou timelapses gerando. O novo entra na fila.`);
  return out;
}

/** Nome sugerido: câmera, data e hora. */
export const suggestedClipName = (cameraName: string, dateBr: string, hhmm: string) => `${cameraName} · ${dateBr} ${hhmm}`;

/** Último dia válido a partir de hoje (AAAA-MM-DD), ou null para manter. */
export function validUntilFrom(todayIso: string, days: number | null) {
  if (days === null) return null;
  const d = new Date(todayIso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Venceu? (validade é o último dia em que ainda pode baixar). */
export const isExpired = (validUntil: string | null, todayIso: string) => validUntil !== null && validUntil < todayIso;

/** Pode baixar ou compartilhar. */
export const canDownload = (item: { status: string; validUntil: string | null }, todayIso: string) => item.status === 'ready' && !isExpired(item.validUntil, todayIso);

export const linkActive = (link: ShareLink, nowIso: string) => !link.revoked && link.expiresAt > nowIso;

/** Validades do link de compartilhamento (horas). */
export const LINK_VALIDITY = [{ hours: 24, label: '24 horas' }, { hours: 72, label: '3 dias' }, { hours: 168, label: '7 dias' }];

/** Código de integridade de exemplo (64 caracteres hexadecimais, estável por texto). O servidor real calcula o SHA-256 do arquivo. */
export function demoSha256(seed: string) {
  let out = '', h = 2166136261;
  for (let i = 0; out.length < 64; i++) {
    h ^= seed.charCodeAt(i % Math.max(1, seed.length)) + i;
    h = Math.imul(h, 16777619) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out.slice(0, 64);
}

export const CLIP_STATUS: Record<Clip['status'], { label: string; tone: 'neutral' | 'info' | 'success' | 'danger' | 'warning' }> = {
  queued: { label: 'Na fila', tone: 'neutral' },
  processing: { label: 'Processando', tone: 'info' },
  ready: { label: 'Pronto', tone: 'success' },
  failed: { label: 'Falhou', tone: 'danger' },
  expired: { label: 'Expirado', tone: 'neutral' }
};

export const TIMELAPSE_STATUS: Record<Timelapse['status'], { label: string; tone: 'neutral' | 'info' | 'success' | 'danger' | 'warning' }> = {
  scheduled: { label: 'Agendado', tone: 'neutral' },
  capturing: { label: 'Capturando', tone: 'info' },
  generating: { label: 'Gerando', tone: 'info' },
  ready: { label: 'Pronto', tone: 'success' },
  failed: { label: 'Falhou', tone: 'danger' },
  expired: { label: 'Expirado', tone: 'neutral' }
};

// ---------- Timelapse ----------

export const TIMELAPSE_FPS = 30;
export const TIMELAPSE_DURATIONS = [{ seconds: 30, label: '30 s' }, { seconds: 60, label: '1 min' }, { seconds: 120, label: '2 min' }];

const minutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** Segundos de imagem no período, contando só a janela de cada dia (se houver). Janela com início > fim atravessa a meia-noite. */
export function capturedSeconds(start: string, end: string, window: Timelapse['dailyWindow']) {
  const total = durationSeconds(start, end);
  if (!window) return total;
  const from = minutes(window.from), to = minutes(window.to);
  const perDay = (to > from ? to - from : 1440 - from + to) * 60;
  if (perDay <= 0) return 0;
  // Conta por dia (início do período em horário de Brasília).
  const startMs = toMs(start), endMs = toMs(end);
  let sum = 0;
  const day0 = new Date(startMs - 3 * 3600_000); day0.setUTCHours(0, 0, 0, 0);
  for (let d = day0.getTime() - 86400_000; d < endMs; d += 86400_000) {
    const weekday = new Date(d).getUTCDay();
    if (window.days.length && !window.days.includes(weekday)) continue;
    const a = d + 3 * 3600_000 + from * 60_000;
    const b = a + perDay * 1000;
    sum += Math.max(0, Math.min(b, endMs) - Math.max(a, startMs)) / 1000;
  }
  return Math.round(sum);
}

/** Contas do resumo: intervalo = segundos de imagem ÷ (duração × fps). */
export function timelapseMath(start: string, end: string, window: Timelapse['dailyWindow'], durationSecondsWanted: number, fps = TIMELAPSE_FPS) {
  const source = capturedSeconds(start, end, window);
  const photos = Math.max(0, Math.round(durationSecondsWanted * fps));
  const intervalSeconds = photos ? Math.round((source / photos) * 10) / 10 : 0;
  const acceleration = durationSecondsWanted ? Math.round(source / durationSecondsWanted) : 0;
  // Estimativa para ficar pronto: ~1 s de processamento a cada 5 fotos, mínimo de 1 min.
  const readyMinutes = Math.max(1, Math.round(photos / 5 / 60));
  return { sourceSeconds: source, photos, intervalSeconds, acceleration, readyMinutes, msPerPhoto: Math.round(1000 / fps * 10) / 10 };
}

export interface TimelapseDraft {
  name: string; cameraId: string; origin: Timelapse['origin']; start: string; end: string; durationSeconds: number;
  dailyWindow: Timelapse['dailyWindow'];
}

/** Problemas do formulário "Novo timelapse". `nowIso`: agora; `oldestIso`: gravação mais antiga guardada. */
export function timelapseProblems(d: TimelapseDraft, nowIso: string, oldestIso: string | null) {
  const out: string[] = [];
  if (!d.name.trim()) out.push('Dê um nome ao timelapse.');
  if (!d.cameraId) out.push('Escolha a câmera.');
  if (!(toMs(d.end) > toMs(d.start))) out.push('A data final precisa ser depois da inicial.');
  if (d.durationSeconds < 10 || d.durationSeconds > 600) out.push('A duração final precisa ficar entre 10 s e 10 min.');
  if (d.origin === 'recorded') {
    if (toMs(d.end) > toMs(nowIso)) out.push('Gravações já feitas: o período precisa terminar antes de agora.');
    if (oldestIso && toMs(d.start) < toMs(oldestIso)) out.push('O início está antes da gravação mais antiga guardada desta câmera.');
  } else if (toMs(d.end) <= toMs(nowIso)) out.push('Agendar para o futuro: a data final precisa ser depois de agora.');
  if (d.dailyWindow && d.dailyWindow.from === d.dailyWindow.to) out.push('O horário de cada dia precisa ter início e fim diferentes.');
  if (!out.length && capturedSeconds(d.start, d.end, d.dailyWindow) < d.durationSeconds) out.push('O período tem menos imagem do que a duração pedida.');
  return out;
}
