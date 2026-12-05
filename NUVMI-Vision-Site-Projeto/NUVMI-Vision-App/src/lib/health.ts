// Saúde das câmeras e dos servidores (Passo 5). Funções puras: verificações automáticas, ordem de urgência,
// agrupamento por local, manutenção, chamados, disponibilidade e capacidade dos servidores.
// O servidor real deve aplicar as mesmas regras; a demonstração (mock.ts) usa estas funções.
import type {
  Camera, CameraAlgorithmKey, CameraProblem, Company, HealthCheck, HealthLimits, HealthSeverity, Maintenance, MaintenanceReason,
  Perimeter, Reseller, Ticket, TicketStatus, User, VideoServerInfo
} from '../api/types';
import { ruleActiveAt } from './alarmRules';
import { scopeCameras, type CompanyLike, type GroupLike, type UserLike } from './visibility';

/* ---------- Catálogo ---------- */

export interface CheckInfo {
  label: string;
  /** Rótulo curto do selo ("Sem gravar"). */
  short: string;
  severity: HealthSeverity;
  /** Como detecta, para a tela de limites e a ajuda. */
  how: string;
  /** Área do filtro do painel. */
  area: 'signal' | 'recording' | 'image' | 'ai' | 'other';
}

export const checkCatalog: Record<HealthCheck, CheckInfo> = {
  no_signal: { label: 'Sem sinal', short: 'Sem sinal', severity: 'critical', area: 'signal', how: 'A câmera não responde. Vira crítica depois de 5 minutos.' },
  unstable: { label: 'Sinal instável', short: 'Instável', severity: 'warning', area: 'signal', how: 'Três quedas ou mais na última hora, mesmo que tenha voltado.' },
  not_recording: { label: 'Com sinal, mas sem gravar', short: 'Sem gravar', severity: 'critical', area: 'recording', how: 'O vídeo chega, mas não há arquivo novo (disco, permissão ou agenda errada).' },
  choppy: { label: 'Gravação picotada', short: 'Gravação picotada', severity: 'warning', area: 'recording', how: 'Vários buracos curtos (menos de 30 s) na gravação da última hora.' },
  covered: { label: 'Imagem tampada', short: 'Imagem tampada', severity: 'warning', area: 'image', how: 'A imagem fica escura ou de uma cor só de repente, fora do horário noturno. Abre uma ocorrência de atenção.' },
  moved: { label: 'Posição alterada', short: 'Posição alterada', severity: 'warning', area: 'image', how: 'A cena fica diferente da foto de referência, tirada no cadastro ou em "Usar como referência".' },
  blurry: { label: 'Fora de foco', short: 'Fora de foco', severity: 'info', area: 'image', how: 'A nitidez fica abaixo do normal da própria câmera por 30 minutos.' },
  dark: { label: 'Imagem escura', short: 'Imagem escura', severity: 'info', area: 'image', how: 'O brilho fica abaixo do normal da própria câmera por 30 minutos.' },
  low_fps: { label: 'FPS ou qualidade baixa', short: 'FPS baixo', severity: 'info', area: 'other', how: 'Menos da metade dos quadros por segundo configurados, por 10 minutos.' },
  clock: { label: 'Relógio errado', short: 'Relógio errado', severity: 'warning', area: 'other', how: 'A hora da câmera difere da do servidor. Isso estraga a prova e a busca.' },
  ai_stalled: { label: 'Inteligência parada', short: 'Inteligência parada', severity: 'warning', area: 'ai', how: 'Um algoritmo ligado passa 1 hora sem resultado em horário de movimento, ou a fila de processamento atrasa.' },
  plate_reads: { label: 'Placas lidas pela metade', short: 'Placas incompletas', severity: 'warning', area: 'ai', how: 'O % de placas lidas inteiras nas últimas 24 horas cai 10 pontos ou mais em relação aos 7 dias anteriores e fica abaixo de 90%.' }
};
export const healthChecks = Object.keys(checkCatalog) as HealthCheck[];

export const severityLabels: Record<HealthSeverity, string> = { critical: 'Crítica', warning: 'Atenção', info: 'Informativa' };

export const algorithmNames: Record<CameraAlgorithmKey, string> = {
  plates: 'Leitura de placas', facial: 'Reconhecimento facial', objects: 'Objetos e veículos', perimeter: 'Regras de alarme', loss: 'Prevenção de perdas'
};

/** Valores sugeridos pela NUVMI (a calibrar com dados reais). */
export const DEFAULT_HEALTH_LIMITS: HealthLimits = { noSignalSec: 60, notRecordingSec: 120, choppyPerHour: 5, movedPct: 35, darkPct: 90, clockSec: 120 };
export const healthLimitsOf = (company?: Pick<Company, 'healthLimits'> | null): HealthLimits => ({ ...DEFAULT_HEALTH_LIMITS, ...(company?.healthLimits ?? {}) });

/** Faixas aceitas na tela de limites. */
export const healthLimitRanges: Record<keyof HealthLimits, { min: number; max: number; label: string; unit: string }> = {
  noSignalSec: { min: 30, max: 600, label: 'Sem sinal depois de', unit: 's' },
  notRecordingSec: { min: 60, max: 900, label: 'Sem gravar depois de', unit: 's' },
  choppyPerHour: { min: 2, max: 30, label: 'Gravação picotada com mais de', unit: 'buracos por hora' },
  movedPct: { min: 15, max: 80, label: 'Posição alterada com cena', unit: '% diferente' },
  darkPct: { min: 70, max: 99, label: 'Imagem tampada com', unit: '% escura' },
  clockSec: { min: 30, max: 900, label: 'Relógio errado com diferença de', unit: 's' }
};

export function healthLimitsProblem(l: HealthLimits): [keyof HealthLimits, string] | null {
  for (const key of Object.keys(healthLimitRanges) as Array<keyof HealthLimits>) {
    const r = healthLimitRanges[key], v = l[key];
    if (!Number.isFinite(v) || !Number.isInteger(v) || v < r.min || v > r.max) return [key, `${r.label}: use um número inteiro de ${r.min} a ${r.max}.`];
  }
  return null;
}

export const maintenanceReasons: Record<MaintenanceReason, string> = {
  swap: 'Troca de câmera', works: 'Obra no local', adjust: 'Ajuste de posição ou foco', no_contract: 'Sem contrato', other: 'Outro motivo'
};

export const ticketStatusLabels: Record<TicketStatus, string> = {
  open: 'Aberto', on_way: 'Técnico a caminho', verifying: 'Aguardando verificação', resolved: 'Resolvido'
};

/* ---------- Tempo ---------- */

const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const BR = 3 * HOUR;
const ms = (iso: string) => Date.parse(iso);
const pad = (n: number) => String(n).padStart(2, '0');
/** "15:20" em Brasília. */
export const clockBr = (iso: string) => { const d = new Date(ms(iso) - BR); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
/** AAAA-MM-DD em Brasília. */
export const dayBr = (iso: string) => new Date(ms(iso) - BR).toISOString().slice(0, 10);
/** Começo do dia (00:00 de Brasília) em ISO. */
export const dayStart = (day: string) => new Date(`${day}T00:00:00-03:00`).toISOString();

/** "40 s", "25 min", "1 h 42", "3 dias". */
export function durationText(milliseconds: number): string {
  const s = Math.max(0, Math.round(milliseconds / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), rest = m % 60;
  if (h < 48) return rest ? `${h} h ${pad(rest)}` : `${h} h`;
  return `${Math.floor(h / 24)} dias`;
}
/** "há 2 h 10" */
export const agoText = (iso: string, nowIso: string) => `há ${durationText(ms(nowIso) - ms(iso))}`;

/* ---------- Verificações ---------- */

/** Leituras de uma câmera num momento (o servidor mede; a demonstração simula). */
export interface CameraReadings {
  /** Última resposta da câmera (null = nunca respondeu). */
  lastSeenAt: string | null;
  /** Quedas na última hora (inclusive a atual). */
  dropsLastHour: number;
  /** Último arquivo de gravação (null = nenhum). */
  lastFileAt: string | null;
  /** Buracos curtos (menos de 30 s) na gravação da última hora. */
  shortGapsLastHour: number;
  /** % da imagem escura ou de cor única, e desde quando está assim. */
  darkPct: number;
  darkSince: string | null;
  /** Horário noturno esperado para esta câmera (escuro é normal). */
  night: boolean;
  /** % de diferença da cena para a foto de referência, e desde quando. */
  sceneDiffPct: number;
  sceneSince: string | null;
  /** Nitidez e brilho em % do normal da própria câmera, e desde quando estão abaixo. */
  sharpnessPct: number;
  brightnessPct: number;
  lowImageSince: string | null;
  /** Quadros por segundo em fração do configurado (1 = normal) e desde quando está baixo. */
  fpsRatio: number;
  lowFpsSince: string | null;
  /** Diferença do relógio da câmera para o do servidor (segundos, + adiantado). */
  clockSkewSec: number;
  /** Algoritmos: último resultado, se é horário de movimento e atraso da fila (min). */
  ai: Array<{ key: CameraAlgorithmKey; lastResultAt: string | null; busy: boolean; queueDelayMin: number }>;
  /** Câmeras de placa: % de placas lidas inteiras nas últimas 24 h e nos 7 dias anteriores (null = sem leituras suficientes). */
  plateFullPct?: number | null;
  plateBaselinePct?: number | null;
}

export interface Detection { check: HealthCheck; severity: HealthSeverity; since: string; detail: string; algorithm: CameraAlgorithmKey | null }

const fmtPct = (v: number) => `${Math.round(v)}%`;
const skewText = (sec: number) => `${sec > 0 ? 'adiantado' : 'atrasado'} ${durationText(Math.abs(sec) * 1000)}`;

/** Gravidade do "sem sinal": atenção nos primeiros 5 minutos, depois crítica. */
export const noSignalSeverity = (since: string, nowIso: string): HealthSeverity => (ms(nowIso) - ms(since) >= 5 * MIN ? 'critical' : 'warning');

/**
 * Verificações de uma câmera agora. Sem sinal, as verificações de imagem e gravação ficam suspensas
 * (não há imagem para medir). Verificações desligadas na câmera não entram.
 */
export function detectChecks(
  camera: Pick<Camera, 'recordingConfig' | 'algorithms' | 'checksOff' | 'status'>,
  r: CameraReadings, limits: HealthLimits, nowIso: string
): Detection[] {
  if (camera.status === 'draft') return [];
  const now = ms(nowIso);
  const off = new Set((camera.checksOff ?? []).map(c => c.check));
  const out: Detection[] = [];
  const add = (d: Detection) => { if (!off.has(d.check)) out.push(d); };

  const silentFor = r.lastSeenAt ? now - ms(r.lastSeenAt) : Infinity;
  if (silentFor > limits.noSignalSec * 1000) {
    const since = r.lastSeenAt ?? nowIso;
    add({ check: 'no_signal', severity: noSignalSeverity(since, nowIso), since, algorithm: null,
      detail: r.dropsLastHour >= 3 ? `Não responde (${r.dropsLastHour} quedas na última hora)` : 'Não responde' });
    return out;
  }
  if (r.dropsLastHour >= 3) add({ check: 'unstable', severity: 'warning', since: new Date(now - HOUR).toISOString(), algorithm: null, detail: `${r.dropsLastHour} quedas na última hora` });

  const recordingOn = camera.recordingConfig?.mode === 'continuous';
  if (recordingOn) {
    const noFileFor = r.lastFileAt ? now - ms(r.lastFileAt) : Infinity;
    if (noFileFor > limits.notRecordingSec * 1000) add({ check: 'not_recording', severity: 'critical', since: r.lastFileAt ?? nowIso, algorithm: null, detail: 'Sinal ok, nenhum arquivo novo' });
    else if (r.shortGapsLastHour > limits.choppyPerHour) add({ check: 'choppy', severity: 'warning', since: new Date(now - HOUR).toISOString(), algorithm: null, detail: `${r.shortGapsLastHour} falhas curtas na última hora` });
  }

  if (r.darkPct > limits.darkPct && !r.night) add({ check: 'covered', severity: 'warning', since: r.darkSince ?? nowIso, algorithm: null, detail: `Imagem ${fmtPct(r.darkPct)} escura de repente` });
  else {
    if (r.sceneDiffPct > limits.movedPct) add({ check: 'moved', severity: 'warning', since: r.sceneSince ?? nowIso, algorithm: null, detail: `Cena ${fmtPct(r.sceneDiffPct)} diferente da referência` });
    const lowLong = r.lowImageSince && now - ms(r.lowImageSince) >= 30 * MIN;
    if (lowLong && r.sharpnessPct < 60) add({ check: 'blurry', severity: 'info', since: r.lowImageSince!, algorithm: null, detail: `Nitidez ${fmtPct(100 - r.sharpnessPct)} abaixo do normal` });
    if (lowLong && r.brightnessPct < 50 && !r.night) add({ check: 'dark', severity: 'info', since: r.lowImageSince!, algorithm: null, detail: `Brilho ${fmtPct(100 - r.brightnessPct)} abaixo do normal` });
  }
  if (r.fpsRatio < 0.5 && r.lowFpsSince && now - ms(r.lowFpsSince) >= 10 * MIN) add({ check: 'low_fps', severity: 'info', since: r.lowFpsSince, algorithm: null, detail: `${fmtPct(r.fpsRatio * 100)} dos quadros configurados` });
  if (Math.abs(r.clockSkewSec) > limits.clockSec) add({ check: 'clock', severity: 'warning', since: new Date(now - 10 * MIN).toISOString(), algorithm: null, detail: `Relógio ${skewText(r.clockSkewSec)}` });

  const enabled = new Set((camera.algorithms ?? []).filter(a => a.enabled).map(a => a.key));
  for (const a of r.ai) {
    if (!enabled.has(a.key)) continue;
    const quietFor = a.lastResultAt ? now - ms(a.lastResultAt) : Infinity;
    if (a.busy && quietFor >= HOUR) add({ check: 'ai_stalled', severity: 'warning', since: a.lastResultAt ?? nowIso, algorithm: a.key, detail: `${algorithmNames[a.key]}: nenhum resultado desde ${a.lastResultAt ? clockBr(a.lastResultAt) : 'o início'}` });
    else if (a.queueDelayMin > 15) add({ check: 'ai_stalled', severity: 'warning', since: new Date(now - a.queueDelayMin * MIN).toISOString(), algorithm: a.key, detail: `${algorithmNames[a.key]}: fila atrasada ${a.queueDelayMin} min` });
  }
  if (enabled.has('plates') && r.plateFullPct != null && r.plateBaselinePct != null && r.plateBaselinePct - r.plateFullPct >= 10 && r.plateFullPct < 90)
    add({ check: 'plate_reads', severity: 'warning', since: new Date(now - 24 * HOUR).toISOString(), algorithm: 'plates', detail: `Placas lidas inteiras: ${fmtPct(r.plateFullPct)} (era ${fmtPct(r.plateBaselinePct)})` });
  return out;
}

/** Mesma verificação (e mesmo algoritmo) = mesmo problema aberto. */
export const sameProblem = (p: Pick<CameraProblem, 'cameraId' | 'check' | 'algorithm'>, cameraId: string, d: Pick<Detection, 'check' | 'algorithm'>) =>
  p.cameraId === cameraId && p.check === d.check && (p.algorithm ?? null) === (d.algorithm ?? null);

/* ---------- Manutenção ---------- */

/** Manutenção valendo agora para a câmera (null = nenhuma). */
export function activeMaintenance(maints: Maintenance[], cameraId: string, nowIso: string): Maintenance | null {
  const now = ms(nowIso);
  return maints.find(m => m.cameraId === cameraId && !m.endedAt && ms(m.start) <= now && ms(m.until) > now) ?? null;
}
/** Manutenção que venceu sem ser encerrada (a câmera continua com problema = "manutenção vencida"). */
export function overdueMaintenance(maints: Maintenance[], cameraId: string, nowIso: string): Maintenance | null {
  const now = ms(nowIso);
  const past = maints.filter(m => m.cameraId === cameraId && !m.endedAt && ms(m.until) <= now).sort((a, b) => ms(b.until) - ms(a.until));
  return past[0] ?? null;
}

export function maintenanceProblem(d: { reason: MaintenanceReason | ''; note: string; until: string }, nowIso: string): [string, string] | null {
  if (!d.reason) return ['mt-reason', 'Escolha o motivo.'];
  if (d.reason === 'other' && d.note.trim().length < 5) return ['mt-note', 'Explique o motivo em poucas palavras.'];
  if (!d.until || !Number.isFinite(ms(d.until))) return ['mt-until', 'Informe até quando.'];
  if (ms(d.until) <= ms(nowIso)) return ['mt-until', 'O prazo precisa ser depois de agora.'];
  if (ms(d.until) - ms(nowIso) > 90 * DAY) return ['mt-until', 'Use no máximo 90 dias. Câmera sem contrato pode ser desativada.'];
  return null;
}

/* ---------- Por que importa e ordem de urgência ---------- */

export interface UrgencyContext {
  nowIso: string;
  perimeters: Array<Pick<Perimeter, 'id' | 'name' | 'cameraId' | 'priority' | 'active' | 'windows' | 'outsideBusinessHours' | 'companyId'>>;
  companies: Array<Pick<Company, 'id' | 'businessHours'>>;
  maintenances: Maintenance[];
  /** Problemas abertos (para contar quedas do mesmo local). */
  open: CameraProblem[];
}

/** Regra crítica da câmera valendo neste momento (null = nenhuma). */
export function criticalRuleNow(cameraId: string, ctx: Pick<UrgencyContext, 'nowIso' | 'perimeters' | 'companies'>) {
  const d = new Date(ms(ctx.nowIso) - BR);
  const weekday = d.getUTCDay(), hhmm = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return ctx.perimeters.find(r => r.cameraId === cameraId && r.priority === 'critical'
    && ruleActiveAt(r, weekday, hhmm, ctx.companies.find(c => c.id === r.companyId)?.businessHours ?? [])) ?? null;
}

/** "Por que importa": título e detalhe para a lista do painel. */
export function problemImpact(p: CameraProblem, ctx: UrgencyContext): { title: string; detail: string } {
  const rule = criticalRuleNow(p.cameraId, ctx);
  const ruleText = rule ? `Regra crítica "${rule.name}" ativa` : '';
  const span = durationText(ms(ctx.nowIso) - ms(p.since));
  const site = p.siteGroupId ? ctx.open.filter(x => x.siteGroupId === p.siteGroupId && !x.until).length : 0;
  if (activeMaintenance(ctx.maintenances, p.cameraId, ctx.nowIso)) return { title: 'Avisos pausados até o fim do prazo', detail: 'Em manutenção' };
  switch (p.check) {
    case 'not_recording': return { title: `Perde prova: ${span} sem gravação`, detail: ruleText || 'O ao vivo funciona, mas nada fica guardado' };
    case 'no_signal': return { title: rule ? 'Área com regra crítica sem vigilância' : 'Sem imagem e sem gravação', detail: site > 1 ? `${site} câmeras do mesmo local caíram juntas` : ruleText || `Fora do ar há ${span}` };
    case 'covered': return { title: 'Pode ser sabotagem', detail: p.eventId ? 'Virou ocorrência de atenção' : ruleText || 'Confira a câmera no local' };
    case 'moved': return { title: 'A câmera pode não mostrar o que deveria', detail: ruleText || 'Áreas das regras podem ter saído do lugar' };
    case 'ai_stalled': return { title: `${algorithmNames[p.algorithm ?? 'plates']} parou`, detail: ruleText || 'Sem resultados em horário de movimento' };
    case 'choppy': return { title: 'Vídeo com buracos de alguns segundos', detail: 'Sinal instável ou rede saturada' };
    case 'unstable': return { title: 'Cai e volta várias vezes', detail: 'Confira rede e alimentação' };
    case 'plate_reads': return { title: 'Verificar foco e ângulo da câmera de placa', detail: ruleText || 'Leituras incompletas ou trocadas vão para Leituras para corrigir' };
    case 'clock': return { title: 'Hora errada estraga a prova e a busca', detail: 'Ajuste o relógio (NTP) da câmera' };
    default: return { title: 'Qualidade da imagem abaixo do normal', detail: ruleText || 'Informativo, sem aviso imediato' };
  }
}

/**
 * Posição na fila (menor = mais urgente):
 * 1 sem gravar com regra crítica · 2 sem sinal com regra crítica · 3 imagem tampada ·
 * 4 sem gravar ou sem sinal nas demais · 5 posição, picotada, relógio, inteligência, instável · 6 informativas · 9 em manutenção.
 */
export function urgencyRank(p: CameraProblem, ctx: UrgencyContext): number {
  if (activeMaintenance(ctx.maintenances, p.cameraId, ctx.nowIso)) return 9;
  const critical = !!criticalRuleNow(p.cameraId, ctx);
  if (p.check === 'not_recording' && critical) return 1;
  if (p.check === 'no_signal' && critical) return 2;
  if (p.check === 'covered') return 3;
  if (p.check === 'not_recording' || p.check === 'no_signal') return 4;
  if (p.severity === 'info') return 6;
  return 5;
}

/** Problemas abertos em ordem de urgência (os mais antigos primeiro dentro de cada nível). */
export function sortByUrgency(problems: CameraProblem[], ctx: UrgencyContext): CameraProblem[] {
  return [...problems].sort((a, b) => urgencyRank(a, ctx) - urgencyRank(b, ctx) || ms(a.since) - ms(b.since));
}

/* ---------- Quedas do mesmo local ---------- */

/** Janela para considerar quedas "juntas". */
export const SITE_WINDOW_MS = 5 * MIN;

/**
 * Grupo de local para uma queda nova: outra câmera da mesma empresa e do mesmo ponto (ou local)
 * que caiu até 5 minutos antes ou depois. Devolve o id do grupo existente, um id novo, ou null.
 */
export function siteGroupFor(
  cameraId: string, since: string, open: CameraProblem[], cameras: Array<Pick<Camera, 'id' | 'companyId'>>, newGroupId: () => string
): { groupId: string; members: string[] } | null {
  const cam = cameras.find(c => c.id === cameraId);
  if (!cam?.companyId) return null;
  const near = open.filter(p => !p.until && p.check === 'no_signal' && p.cameraId !== cameraId
    && cameras.find(c => c.id === p.cameraId)?.companyId === cam.companyId && Math.abs(ms(p.since) - ms(since)) <= SITE_WINDOW_MS);
  if (!near.length) return null;
  const groupId = near.find(p => p.siteGroupId)?.siteGroupId ?? newGroupId();
  return { groupId, members: near.map(p => p.id) };
}

export type AttentionRow =
  | { kind: 'problem'; id: string; problem: CameraProblem; rank: number }
  | { kind: 'site'; id: string; groupId: string; companyId: string | null; problems: CameraProblem[]; rank: number; since: string };

/** Linhas do "Precisa de atenção": quedas do mesmo local viram uma linha só. */
export function attentionRows(open: CameraProblem[], ctx: UrgencyContext): AttentionRow[] {
  const rows: AttentionRow[] = [];
  const groups = new Map<string, CameraProblem[]>();
  for (const p of open) if (p.siteGroupId && p.check === 'no_signal') groups.set(p.siteGroupId, [...(groups.get(p.siteGroupId) ?? []), p]);
  const grouped = new Set<string>();
  for (const [groupId, list] of groups) {
    if (list.length < 2) continue;
    list.forEach(p => grouped.add(p.id));
    const sorted = sortByUrgency(list, ctx);
    rows.push({ kind: 'site', id: 'site-' + groupId, groupId, companyId: list[0].companyId, problems: sorted, rank: Math.min(...list.map(p => urgencyRank(p, ctx))), since: sorted.reduce((a, p) => (ms(p.since) < ms(a) ? p.since : a), sorted[0].since) });
  }
  for (const p of open) if (!grouped.has(p.id)) rows.push({ kind: 'problem', id: p.id, problem: p, rank: urgencyRank(p, ctx) });
  const sinceOf = (r: AttentionRow) => (r.kind === 'site' ? r.since : r.problem.since);
  return rows.sort((a, b) => a.rank - b.rank || ms(sinceOf(a)) - ms(sinceOf(b)));
}

/* ---------- Cards ---------- */

export interface HealthSummary {
  total: number;
  /** Funcionando: com sinal, gravando e sem problema crítico ou de atenção, fora de manutenção. */
  working: number;
  workingPct: number;
  noSignal: number;
  noSignalOverHour: number;
  notRecording: number;
  /** Imagem com problema: tampada, girada, escura, fora de foco. */
  image: number;
  maintenance: number;
}

export function healthSummary(cameras: Array<Pick<Camera, 'id' | 'status'>>, open: CameraProblem[], maints: Maintenance[], nowIso: string): HealthSummary {
  const active = cameras.filter(c => c.status !== 'draft');
  const inMaint = new Set(active.filter(c => activeMaintenance(maints, c.id, nowIso)).map(c => c.id));
  const live = open.filter(p => !p.until && !inMaint.has(p.cameraId));
  const camsWith = (pred: (p: CameraProblem) => boolean) => new Set(live.filter(pred).map(p => p.cameraId));
  const noSignal = camsWith(p => p.check === 'no_signal');
  const overHour = camsWith(p => p.check === 'no_signal' && ms(nowIso) - ms(p.since) > HOUR);
  const notRecording = camsWith(p => p.check === 'not_recording');
  const image = camsWith(p => checkCatalog[p.check].area === 'image');
  const troubled = camsWith(p => p.severity !== 'info');
  const working = active.filter(c => !inMaint.has(c.id) && !troubled.has(c.id)).length;
  return {
    total: active.length, working, workingPct: active.length ? Math.round((working / active.length) * 1000) / 10 : 100,
    noSignal: noSignal.size, noSignalOverHour: overHour.size, notRecording: notRecording.size, image: image.size, maintenance: inMaint.size
  };
}

/* ---------- Chamados ---------- */

export const nextTicketNumber = (tickets: Array<Pick<Ticket, 'number'>>) => tickets.reduce((m, t) => Math.max(m, t.number), 300) + 1;

/** Para quem dá para mandar o chamado: o integrador da empresa, os técnicos dele e os da própria empresa. */
export function ticketAssignees(
  company: Pick<Company, 'id' | 'integratorId'> | null | undefined, resellers: Array<Pick<Reseller, 'id' | 'name' | 'kind'>>, users: Array<Pick<User, 'id' | 'name' | 'role' | 'resellerId' | 'companyId' | 'status'>>
): Array<{ kind: 'partner' | 'tech'; id: string; name: string; hint: string }> {
  if (!company) return [];
  const out: Array<{ kind: 'partner' | 'tech'; id: string; name: string; hint: string }> = [];
  const partner = resellers.find(r => r.id === company.integratorId);
  if (partner) out.push({ kind: 'partner', id: partner.id, name: partner.name, hint: 'Integrador responsável' });
  for (const u of users) {
    if (u.status === 'disabled') continue;
    if (partner && u.resellerId === partner.id && u.role === 'technician') out.push({ kind: 'tech', id: u.id, name: u.name, hint: `Técnico · ${partner.name}` });
    else if (u.companyId === company.id && u.role === 'technician') out.push({ kind: 'tech', id: u.id, name: u.name, hint: 'Técnico da empresa' });
  }
  return out;
}

/**
 * Novo estado ao marcar "resolvido": só fecha se as verificações dos problemas do chamado passaram;
 * senão fica "aguardando verificação" e fecha sozinho quando passar.
 */
export function resolveOutcome(ticket: Pick<Ticket, 'problemIds'>, problems: Array<Pick<CameraProblem, 'id' | 'until'>>): TicketStatus {
  const still = problems.filter(p => ticket.problemIds.includes(p.id) && !p.until);
  return still.length ? 'verifying' : 'resolved';
}

/** O integrador (ou técnico) responsável pode atualizar o chamado que recebeu. */
export const ticketIsMine = (t: Pick<Ticket, 'assignee'>, me: { id?: string; resellerId?: string | null }) =>
  (t.assignee.kind === 'tech' && t.assignee.id === me.id) || (t.assignee.kind === 'partner' && !!me.resellerId && t.assignee.id === me.resellerId);

/* ---------- Disponibilidade ---------- */

type Span = [number, number];
const merge = (spans: Span[]): Span[] => {
  const s = spans.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Span[] = [];
  for (const sp of s) {
    const last = out[out.length - 1];
    if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]); else out.push([...sp] as Span);
  }
  return out;
};
const clip = (spans: Span[], from: number, to: number): Span[] => spans.map(([a, b]) => [Math.max(a, from), Math.min(b, to)] as Span).filter(([a, b]) => b > a);
const total = (spans: Span[]) => spans.reduce((t, [a, b]) => t + (b - a), 0);
const minus = (spans: Span[], cut: Span[]): Span[] => {
  let out = spans;
  for (const [ca, cb] of cut) out = out.flatMap(([a, b]) => (cb <= a || ca >= b ? [[a, b]] : [[a, ca], [cb, b]].filter(([x, y]) => y > x)) as Span[]);
  return out;
};

export interface Availability {
  /** % no ar (sem contar manutenção). */
  upPct: number;
  /** % gravando (null = câmera sem gravação contínua). */
  recPct: number | null;
  drops: number;
  /** Maior queda (min). */
  longestMin: number;
  /** Tempo em falha e em manutenção (min). */
  downMin: number;
  maintenanceMin: number;
}

/**
 * Disponibilidade de uma câmera entre `from` e `to`. Sem sinal conta como fora do ar e sem gravar;
 * sem gravar conta só para "% gravando". O tempo em manutenção fica separado e não conta como falha.
 */
export function cameraAvailability(
  cameraId: string, problems: CameraProblem[], maints: Maintenance[], from: string, to: string, opts: { recording: boolean; createdAt?: string | null }
): Availability {
  let a = ms(from);
  const b = ms(to);
  if (opts.createdAt) a = Math.max(a, ms(`${opts.createdAt}T00:00:00-03:00`));
  if (b <= a) return { upPct: 100, recPct: opts.recording ? 100 : null, drops: 0, longestMin: 0, downMin: 0, maintenanceMin: 0 };
  const mine = problems.filter(p => p.cameraId === cameraId);
  const span = (p: CameraProblem): Span => [ms(p.since), p.until ? ms(p.until) : b];
  const maint = merge(clip(maints.filter(m => m.cameraId === cameraId).map(m => [ms(m.start), m.endedAt ? ms(m.endedAt) : ms(m.until)] as Span), a, b));
  const down = minus(merge(clip(mine.filter(p => p.check === 'no_signal').map(span), a, b)), maint);
  const noRec = minus(merge(clip(mine.filter(p => p.check === 'no_signal' || p.check === 'not_recording').map(span), a, b)), maint);
  const base = (b - a) - total(maint);
  const pct = (lost: number) => (base <= 0 ? 100 : Math.max(0, Math.round(((base - lost) / base) * 1000) / 10));
  return {
    upPct: pct(total(down)), recPct: opts.recording ? pct(total(noRec)) : null,
    drops: down.length, longestMin: Math.round(Math.max(0, ...down.map(([x, y]) => y - x)) / MIN),
    downMin: Math.round(total(down) / MIN), maintenanceMin: Math.round(total(maint) / MIN)
  };
}

/** Dias (AAAA-MM-DD) de `days` dias terminando em `lastDay`. */
export function lastDays(lastDay: string, days = 30): string[] {
  const end = ms(`${lastDay}T12:00:00Z`);
  return Array.from({ length: days }, (_, i) => new Date(end - (days - 1 - i) * DAY).toISOString().slice(0, 10));
}

/** Disponibilidade média por dia (um traço por dia no painel); o dia de hoje vai até agora. */
export function dailyAvailability(
  cameras: Array<Pick<Camera, 'id' | 'createdAt' | 'status'>>, problems: CameraProblem[], maints: Maintenance[], days: string[], nowIso: string
): Array<{ day: string; pct: number; worst: { cameraId: string; pct: number } | null }> {
  const active = cameras.filter(c => c.status !== 'draft');
  return days.map(day => {
    const from = dayStart(day), end = Math.min(ms(dayStart(day)) + DAY, ms(nowIso));
    if (end <= ms(from)) return { day, pct: 100, worst: null };
    const to = new Date(end).toISOString();
    const per = active.filter(c => !c.createdAt || c.createdAt <= day).map(c => ({ cameraId: c.id, pct: cameraAvailability(c.id, problems, maints, from, to, { recording: false }).upPct }));
    if (!per.length) return { day, pct: 100, worst: null };
    const worst = per.reduce((w, x) => (x.pct < w.pct ? x : w), per[0]);
    return { day, pct: Math.round((per.reduce((t, x) => t + x.pct, 0) / per.length) * 10) / 10, worst: worst.pct < 100 ? worst : null };
  });
}

/** Média simples de várias câmeras (por unidade, hoje ou em 30 dias). */
export function groupAvailability(cameraIds: string[], problems: CameraProblem[], maints: Maintenance[], from: string, to: string, cameras: Array<Pick<Camera, 'id' | 'createdAt'>>): number {
  if (!cameraIds.length) return 100;
  const values = cameraIds.map(id => cameraAvailability(id, problems, maints, from, to, { recording: false, createdAt: cameras.find(c => c.id === id)?.createdAt }).upPct);
  return Math.round((values.reduce((t, v) => t + v, 0) / values.length) * 10) / 10;
}

export interface ReportRow { cameraId: string; name: string; unit: string; availability: Availability }
export interface ReportUnit { unitId: string | null; unit: string; companyName: string; rows: ReportRow[]; upPct: number; recPct: number | null; drops: number; longestMin: number; maintenanceMin: number }

/** Relatório de disponibilidade do mês (por unidade e por câmera). `month` = AAAA-MM. */
export function availabilityReport(
  month: string, cameras: Array<Pick<Camera, 'id' | 'name' | 'unit' | 'unitId' | 'companyId' | 'createdAt' | 'status' | 'recordingConfig'>>,
  companies: Array<Pick<Company, 'id' | 'name'>>, problems: CameraProblem[], maints: Maintenance[], nowIso: string
): { from: string; to: string; units: ReportUnit[] } {
  const [y, m] = month.split('-').map(Number);
  const from = new Date(`${month}-01T00:00:00-03:00`).toISOString();
  const next = new Date(`${m === 12 ? y + 1 : y}-${pad(m === 12 ? 1 : m + 1)}-01T00:00:00-03:00`).toISOString();
  const to = ms(next) > ms(nowIso) ? nowIso : next;
  const byUnit = new Map<string, ReportRow[]>();
  for (const c of cameras.filter(x => x.status !== 'draft')) {
    const key = `${c.companyId ?? ''}|${c.unitId ?? c.unit}`;
    const availability = cameraAvailability(c.id, problems, maints, from, to, { recording: c.recordingConfig?.mode === 'continuous', createdAt: c.createdAt });
    byUnit.set(key, [...(byUnit.get(key) ?? []), { cameraId: c.id, name: c.name, unit: c.unit, availability }]);
  }
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((t, v) => t + v, 0) / xs.length) * 10) / 10 : 100);
  const units: ReportUnit[] = [...byUnit.entries()].map(([key, rows]) => {
    const [companyId, unitId] = key.split('|');
    const cam = cameras.find(c => c.id === rows[0].cameraId)!;
    const rec = rows.map(r => r.availability.recPct).filter((v): v is number => v !== null);
    return {
      unitId: unitId || null, unit: cam.unit, companyName: companies.find(c => c.id === companyId)?.name ?? '', rows,
      upPct: avg(rows.map(r => r.availability.upPct)), recPct: rec.length ? avg(rec) : null,
      drops: rows.reduce((t, r) => t + r.availability.drops, 0), longestMin: Math.max(0, ...rows.map(r => r.availability.longestMin)),
      maintenanceMin: rows.reduce((t, r) => t + r.availability.maintenanceMin, 0)
    };
  }).sort((a, b) => a.companyName.localeCompare(b.companyName) || a.unit.localeCompare(b.unit));
  return { from, to, units };
}

/* ---------- Servidores ---------- */

/** Sem dado há mais de 2 minutos = "Sem dados". */
export const STALE_MS = 2 * MIN;
export const isStale = (s: Pick<VideoServerInfo, 'lastDataAt'>, nowIso: string) => ms(nowIso) - ms(s.lastDataAt) > STALE_MS;
export const staleText = (s: Pick<VideoServerInfo, 'lastDataAt'>, nowIso: string) => `Sem dados há ${durationText(ms(nowIso) - ms(s.lastDataAt)).replace(/ s$/, ' s')}`;

/** Câmeras no servidor: as desta demonstração mais as de outros clientes. */
export const serverCameraCount = (s: Pick<VideoServerInfo, 'id' | 'otherCameras'>, cameras: Array<Pick<Camera, 'videoServer' | 'status'>>) =>
  s.otherCameras + cameras.filter(c => c.status !== 'draft' && c.videoServer?.id === s.id).length;

/** Dias de gravação que o disco aguenta com as câmeras atuais. */
export function guaranteedDays(s: Pick<VideoServerInfo, 'diskTb' | 'medianGbDay'>, cameraCount: number) {
  if (!cameraCount || !s.medianGbDay) return null;
  return Math.floor((s.diskTb * 1000 * 0.95) / (cameraCount * s.medianGbDay));
}

/** Em quantos dias o disco enche no ritmo atual (null = não enche ou sem dado). */
export function diskFullInDays(s: Pick<VideoServerInfo, 'diskPct' | 'diskTb' | 'growthGbDay'>) {
  if (s.diskPct === null || s.growthGbDay <= 0) return null;
  const freeGb = s.diskTb * 1000 * (1 - s.diskPct / 100);
  return Math.max(0, Math.floor(freeGb / s.growthGbDay + 1e-9));
}

/** Quantas câmeras ainda cabem (limite de câmeras e disco para a gravação garantida). */
export function freeSlots(s: VideoServerInfo, cameraCount: number, keepDays = 30) {
  const byLimit = s.cameraLimit - cameraCount;
  const byDisk = s.medianGbDay ? Math.floor((s.diskTb * 1000 * 0.95) / (keepDays * s.medianGbDay)) - cameraCount : byLimit;
  return Math.max(0, Math.min(byLimit, byDisk));
}

/** Situação do servidor: operando, atenção (disco enchendo, serviço lento) ou sem dados. */
export function serverState(s: VideoServerInfo, nowIso: string): 'ok' | 'warning' | 'stale' {
  if (isStale(s, nowIso)) return 'stale';
  const full = diskFullInDays(s);
  if ((full !== null && full < 30) || s.services.some(x => x.status !== 'ok') || (s.diskPct ?? 0) >= 90) return 'warning';
  return 'ok';
}

/**
 * Recado do cartão: previsão de disco cheio (com sugestão de para onde mover), sem dados ou folga.
 * A previsão só aparece quando faltar menos de 30 dias.
 */
export function serverAdvice(s: VideoServerInfo, all: VideoServerInfo[], cameras: Array<Pick<Camera, 'videoServer' | 'status'>>, nowIso: string): { tone: 'warning' | 'danger' | 'success' | 'info'; text: string } {
  const count = serverCameraCount(s, cameras);
  if (isStale(s, nowIso)) return { tone: 'danger', text: `Último dado às ${clockBr(s.lastDataAt)}. Os números são dessa hora. Confira se as ${count} câmeras continuam gravando.` };
  const full = diskFullInDays(s);
  if (full !== null && full < 30) {
    const target = all.filter(o => o.id !== s.id && o.region === s.region && !isStale(o, nowIso) && freeSlots(o, serverCameraCount(o, cameras)) > 0)
      .sort((a, b) => freeSlots(b, serverCameraCount(b, cameras)) - freeSlots(a, serverCameraCount(a, cameras)))[0];
    const move = Math.max(1, Math.ceil((s.growthGbDay * 30) / Math.max(1, s.medianGbDay * 30)));
    return { tone: 'warning', text: `No ritmo atual o disco enche em ${full} ${full === 1 ? 'dia' : 'dias'}. ${target ? `Sugestão: mover ${move} câmeras para ${target.name}` : 'Sugestão: aumentar o disco'}.` };
  }
  const slots = freeSlots(s, count);
  if (s.services.some(x => x.status !== 'ok')) return { tone: 'warning', text: `Serviço em atenção: ${s.services.filter(x => x.status !== 'ok').map(x => x.name.toLowerCase()).join(', ')}.` };
  return slots > 0 ? { tone: 'success', text: `Folga para mais ${slots} câmeras.` } : { tone: 'info', text: 'Sem folga para câmeras novas.' };
}

/** Escolha do servidor para câmera nova: com dado recente, com folga de câmeras e de disco, da região se houver. */
export function pickServer(servers: VideoServerInfo[], cameras: Array<Pick<Camera, 'videoServer' | 'status'>>, region: string, nowIso: string, ownerResellerId: string | null = null): VideoServerInfo | null {
  const ok = servers.filter(s => !isStale(s, nowIso) && freeSlots(s, serverCameraCount(s, cameras)) > 0 && (diskFullInDays(s) ?? Infinity) >= 30
    && (s.ownerResellerId === null || s.ownerResellerId === ownerResellerId));
  const near = ok.filter(s => region && s.region.toLowerCase() === region.toLowerCase());
  const pool = near.length ? near : ok;
  const load = (s: VideoServerInfo) => serverCameraCount(s, cameras) / s.cameraLimit;
  return [...pool].sort((a, b) => load(a) - load(b) || a.name.localeCompare(b.name))[0] ?? null;
}

/** Dias realmente gravados de uma câmera (o mais antigo disponível), limitado pelos dias guardados. */
export function recordedDays(c: Pick<Camera, 'retention' | 'createdAt' | 'recordingConfig'>, problems: CameraProblem[], cameraId: string, nowIso: string): number {
  if (c.recordingConfig?.mode === 'off') return 0;
  const age = c.createdAt ? Math.floor((ms(nowIso) - ms(`${c.createdAt}T00:00:00-03:00`)) / DAY) : c.retention;
  const openNoRec = problems.find(p => p.cameraId === cameraId && !p.until && (p.check === 'not_recording' || p.check === 'no_signal'));
  const lostDays = openNoRec ? Math.floor((ms(nowIso) - ms(openNoRec.since)) / DAY) : 0;
  return Math.max(0, Math.min(c.retention, age) - lostDays);
}

/* ---------- Quem vê o quê ---------- */

/**
 * Câmeras do painel de saúde: as que a pessoa vê; o coordenador, só as dos grupos que coordena
 * (se não coordena nenhum, as que vê); o operador, só a unidade dele (regra de scopeCameras).
 */
export function healthCameras<C extends Pick<Camera, 'id' | 'companyId'> & { unitId?: string | null }>(
  user: UserLike, cameras: C[], groups: Array<GroupLike & { coordinatorId?: string | null }>, companies: CompanyLike[]
): C[] {
  const seen = scopeCameras(user, cameras, groups, companies);
  if (user.role !== 'coordinator' || user.tier === 'plataforma' || user.tier === 'revenda') return seen;
  const mine = new Set(groups.filter(g => g.coordinatorId === user.id).flatMap(g => g.cameraIds));
  return mine.size ? seen.filter(c => mine.has(c.id)) : seen;
}
