// Preferências de aviso por usuário (Passo 3): matriz tipo de aviso × canal, padrões por perfil,
// bloqueio das críticas, horário de silêncio e "Não perturbe". Funções puras.
import type { AlertChannel, AlertKind, AlertPolicy, AlertPrefs, AlertSound, Role, Severity } from '../api/types';

export const alertKinds: Array<{ id: AlertKind; label: string; help: string }> = [
  { id: 'critical', label: 'Ocorrências críticas', help: 'Pessoa em área restrita, pânico, arma.' },
  { id: 'warning', label: 'Ocorrências de atenção', help: 'Pessoa não identificada, objeto deixado.' },
  { id: 'watchlist', label: 'Listas de alerta', help: 'Placa ou face de interesse.' },
  { id: 'group', label: 'Ocorrências do grupo', help: 'Disparos das câmeras dos meus grupos.' },
  { id: 'health', label: 'Saúde das câmeras', help: 'Câmera sem sinal ou sem capturas, em resumo.' },
  { id: 'files', label: 'Cortes e timelapses prontos', help: 'Quando o arquivo pode ser baixado.' }
];

/** Colunas da matriz. Telegram só aparece se o parceiro tiver o canal ligado. */
export const prefChannels: Array<{ id: AlertChannel; label: string }> = [
  { id: 'screen', label: 'Tela' },
  { id: 'sound', label: 'Som' },
  { id: 'push', label: 'Celular' },
  { id: 'email', label: 'E-mail' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'telegram', label: 'Telegram' }
];

export const sounds: Array<{ id: AlertSound; label: string }> = [
  { id: 'siren', label: 'Sirene curta' },
  { id: 'double', label: 'Dois toques' },
  { id: 'pulse', label: 'Pulso' },
  { id: 'chime', label: 'Sino' },
  { id: 'soft', label: 'Toque suave' },
  { id: 'none', label: 'Sem som' }
];

/** Quanto dura o "Não perturbe". minutes null = até desligar. */
export const dndOptions: Array<{ minutes: number | null; label: string }> = [
  { minutes: 30, label: '30 minutos' }, { minutes: 60, label: '1 hora' }, { minutes: null, label: 'Até eu desligar' }
];

type Matrix = AlertPrefs['matrix'];
const row = (...on: AlertChannel[]) => Object.fromEntries(on.map(c => [c, true])) as Partial<Record<AlertChannel, boolean>>;

/** Padrão de cada perfil quando a empresa não definiu outro. */
export function roleDefaultMatrix(role: Role | string): Matrix {
  switch (role) {
    case 'admin':
    case 'coordinator':
      return { critical: row('screen', 'sound', 'push', 'whatsapp'), warning: row('screen', 'sound', 'push'), watchlist: row('screen', 'sound', 'push'), group: row('screen'), health: row('screen', 'email'), files: row('screen', 'push') };
    case 'operator':
      return { critical: row('screen', 'sound', 'push'), warning: row('screen', 'sound'), watchlist: row('screen', 'sound'), group: row('screen'), health: row('screen'), files: row('screen') };
    case 'resident':
      return { critical: row('push'), warning: row('push'), watchlist: {}, group: row('push'), health: {}, files: row('push') };
    case 'technician':
      return { critical: {}, warning: {}, watchlist: {}, group: {}, health: row('screen', 'push', 'email'), files: {} };
    default:
      return { critical: row('screen', 'sound'), warning: row('screen'), watchlist: row('screen'), group: row('screen'), health: {}, files: row('screen') };
  }
}

export function defaultPrefs(userId: string, role: Role | string, policy?: AlertPolicy | null): AlertPrefs {
  const fromPolicy = policy?.roles[role as Role]?.matrix;
  return {
    id: userId,
    matrix: structuredCloneSafe(fromPolicy ?? roleDefaultMatrix(role)),
    unitIds: [],
    sounds: { critical: 'siren', warning: 'double', info: 'none' },
    repeatUntilOpened: role === 'operator' || role === 'coordinator',
    volume: 80,
    quiet: { enabled: false, from: '23:00', to: '07:00' },
    dndUntil: null,
    healthDigestHours: 12
  };
}

const structuredCloneSafe = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** Críticas bloqueadas pelo administrador para este perfil (contas de operação 24 h). */
export const criticalLocked = (policy: AlertPolicy | null | undefined, role: Role | string) => !!policy?.roles[role as Role]?.lockCritical;

/** Canais das críticas que o usuário não pode desligar quando o bloqueio está ativo. */
export const LOCKED_CHANNELS: AlertChannel[] = ['screen', 'sound'];

/** Pode mudar esta célula da matriz? */
export function cellLocked(policy: AlertPolicy | null | undefined, role: Role | string, kind: AlertKind, channel: AlertChannel) {
  return kind === 'critical' && LOCKED_CHANNELS.includes(channel) && criticalLocked(policy, role);
}

/** Aplica o bloqueio: as células travadas ficam sempre ligadas. */
export function enforcePolicy(prefs: AlertPrefs, policy: AlertPolicy | null | undefined, role: Role | string): AlertPrefs {
  if (!criticalLocked(policy, role)) return prefs;
  const critical = { ...prefs.matrix.critical };
  LOCKED_CHANNELS.forEach(c => { critical[c] = true; });
  return { ...prefs, matrix: { ...prefs.matrix, critical } };
}

const mins = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/** Está dentro do horário de silêncio? (aceita atravessar a meia-noite). */
export function inQuietHours(quiet: AlertPrefs['quiet'], hhmm: string) {
  if (!quiet.enabled) return false;
  const now = mins(hhmm), from = mins(quiet.from), to = mins(quiet.to);
  if (from === to) return true;
  return from < to ? now >= from && now < to : now >= from || now < to;
}

/** "Não perturbe" ativo agora? */
export const dndActive = (prefs: Pick<AlertPrefs, 'dndUntil'>, nowIso: string) => prefs.dndUntil === 'forever' || (!!prefs.dndUntil && prefs.dndUntil > nowIso);

export function dndUntilFrom(nowIso: string, minutes: number | null) {
  return minutes === null ? 'forever' : new Date(Date.parse(nowIso) + minutes * 60_000).toISOString();
}

export const kindForSeverity = (s: Severity): AlertKind => (s === 'critical' ? 'critical' : s === 'warning' ? 'warning' : 'group');

/**
 * Por onde um aviso chega a esta pessoa agora.
 * - Horário de silêncio: celular e WhatsApp ficam quietos, menos nas críticas.
 * - "Não perturbe": sem pop-up e sem som, menos nas críticas bloqueadas pelo administrador.
 */
export function deliveryChannels(prefs: AlertPrefs, kind: AlertKind, opts: { hhmm: string; nowIso: string; locked?: boolean }): AlertChannel[] {
  const on = (Object.entries(prefs.matrix[kind] ?? {}) as Array<[AlertChannel, boolean]>).filter(([, v]) => v).map(([c]) => c);
  let out = on;
  if (kind !== 'critical' && inQuietHours(prefs.quiet, opts.hhmm)) out = out.filter(c => c !== 'push' && c !== 'whatsapp');
  if (dndActive(prefs, opts.nowIso) && !(kind === 'critical' && opts.locked)) out = out.filter(c => c !== 'screen' && c !== 'sound');
  return out;
}

/** Canais da regra que chegam à pessoa: só os que ela também ligou (as críticas bloqueadas sempre chegam na tela). */
export function ruleReach(ruleChannels: AlertChannel[], prefs: AlertPrefs, kind: AlertKind, locked = false) {
  return ruleChannels.filter(c => c === 'central' || prefs.matrix[kind]?.[c] || (locked && kind === 'critical' && LOCKED_CHANNELS.includes(c)));
}
