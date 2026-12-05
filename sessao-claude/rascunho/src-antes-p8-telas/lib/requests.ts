// Solicitações de acesso (Passo 4): pedidos de câmera de fora, permissão extra e conta nova.
// Regras puras: número do pedido, prazo, situação, quem decide e o que o acesso liberado permite.
import type { AccessMode, AccessRequest, AccessRequestKind, AccessRequestStatus, Camera, Company, Group } from '../api/types';

export const modeLabels: Record<AccessMode, string> = { live: 'Ao vivo', recording: 'Gravação', download: 'Baixar' };
export const kindLabels: Record<AccessRequestKind, string> = { camera: 'Acesso a câmeras', permission: 'Permissão extra', account: 'Conta nova', retention: 'Dias acima do plano' };
export const statusLabels: Record<AccessRequestStatus, string> = { pending: 'Aguardando', approved: 'Aprovado', rejected: 'Recusado', expired: 'Expirado', revoked: 'Revogado' };

/** Prazos do acesso liberado. hours null = até revogar. */
export const accessDurations: Array<{ hours: number | null; label: string }> = [
  { hours: 24, label: 'Acesso por 24 h' }, { hours: 168, label: 'Acesso por 7 dias' }, { hours: null, label: 'Até eu revogar' }
];

/** Prazos que quem pede pode sugerir. */
export const desiredDurations: Array<{ hours: number | null; label: string }> = [
  { hours: 24, label: '24 horas' }, { hours: 168, label: '7 dias' }, { hours: 720, label: '30 dias' }, { hours: null, label: 'Sem prazo' }
];

/** Próximo número: SOL-2026-0094 (sequência no ano). */
export function nextRequestNumber(year: number, existing: Array<Pick<AccessRequest, 'number'>>) {
  const prefix = `SOL-${year}-`;
  const max = existing.filter(r => r.number.startsWith(prefix)).reduce((m, r) => Math.max(m, Number(r.number.slice(prefix.length)) || 0), 0);
  return prefix + String(max + 1).padStart(4, '0');
}

const addHours = (iso: string, hours: number) => new Date(Date.parse(iso) + hours * 3600_000).toISOString();
export const expiryFrom = (createdAt: string, hours: number) => addHours(createdAt, hours);
export const accessUntilFrom = (decidedAt: string, hours: number | null) => (hours === null ? null : addHours(decidedAt, hours));

/** Situação de agora: um pedido sem resposta depois do prazo está expirado. */
export function effectiveStatus(r: Pick<AccessRequest, 'status' | 'expiresAt'>, nowIso: string): AccessRequestStatus {
  return r.status === 'pending' && Date.parse(r.expiresAt) <= Date.parse(nowIso) ? 'expired' : r.status;
}

/** Quanto falta para expirar: "vence em 3 h", "vence em 25 min". null se já venceu. */
export function expiresInText(expiresAt: string, nowIso: string) {
  const ms = Date.parse(expiresAt) - Date.parse(nowIso);
  if (ms <= 0) return null;
  const min = Math.ceil(ms / 60_000);
  return min < 60 ? `vence em ${min} min` : min < 48 * 60 ? `vence em ${Math.round(min / 60)} h` : `vence em ${Math.round(min / 1440)} dias`;
}

/** Acesso liberado: ativo, vencido ou revogado (só para pedidos de câmera aprovados com acesso). */
export type GrantState = 'none' | 'active' | 'expired' | 'revoked';
export function grantState(r: AccessRequest, nowIso: string): GrantState {
  if (r.kind !== 'camera' || !r.decision || r.decision.outcome !== 'access') return 'none';
  if (r.status === 'revoked' || r.revoked) return 'revoked';
  if (r.status !== 'approved') return 'none';
  if (r.decision.accessUntil && Date.parse(r.decision.accessUntil) <= Date.parse(nowIso)) return 'expired';
  return 'active';
}

/**
 * O acesso liberado permite isto? Câmera fora da lista, modo não liberado, horário fora do período
 * pedido (gravação e download), acesso vencido ou revogado: não.
 */
export function grantAllows(r: AccessRequest, cameraId: string, mode: AccessMode, nowIso: string, atIso?: string): { ok: boolean; reason: string } {
  const state = grantState(r, nowIso);
  if (state === 'revoked') return { ok: false, reason: 'Este acesso foi revogado.' };
  if (state === 'expired') return { ok: false, reason: 'Acesso expirado.' };
  if (state !== 'active') return { ok: false, reason: 'Este pedido não liberou acesso às câmeras.' };
  if (!r.cameraIds.includes(cameraId)) return { ok: false, reason: 'Esta câmera não faz parte do acesso liberado.' };
  if (!r.decision!.granted.includes(mode)) return { ok: false, reason: mode === 'live' ? 'O ao vivo não foi liberado, só a gravação do período pedido.' : mode === 'download' ? 'Baixar não foi liberado.' : 'A gravação não foi liberada.' };
  if (mode !== 'live' && atIso && r.period && (Date.parse(atIso) < Date.parse(r.period.start) || Date.parse(atIso) > Date.parse(r.period.end))) {
    return { ok: false, reason: 'Fora do período liberado.' };
  }
  return { ok: true, reason: '' };
}

/** Quem está decidindo: a sessão com o necessário para as regras. */
export interface Decider { id: string; tier: string; role: string; companyId: string | null; resellerId: string | null; permissions: string[] }

/**
 * Pode decidir este pedido?
 * - Equipe NUVMI: sim (suporte).
 * - Dias acima do plano: o parceiro (revenda) da empresa, com "companies.manage".
 * - Câmeras: precisa de "requests.decide" e ser da empresa dona; coordenador só se coordena um grupo com as câmeras.
 * - Permissão extra: administrador (com "users.manage") ou coordenador (com "requests.decide") de um grupo de quem pediu.
 * - Conta nova: administrador da empresa (precisa de "users.manage").
 */
export function canDecide(r: AccessRequest, d: Decider, groups: Group[], companies: Array<Pick<Company, 'id' | 'resellerId'>> = []): boolean {
  if (d.tier === 'plataforma') return true;
  if (r.kind === 'retention') {
    const co = companies.find(c => c.id === r.companyId);
    return d.tier === 'revenda' && !!d.resellerId && co?.resellerId === d.resellerId && d.permissions.includes('companies.manage');
  }
  if (!d.companyId || d.companyId !== r.companyId) return false;
  const coordinated = groups.filter(g => g.coordinatorId === d.id && g.companyId === r.companyId);
  if (r.kind === 'permission') {
    if (d.role === 'admin') return d.permissions.includes('users.manage');
    return d.role === 'coordinator' && d.permissions.includes('requests.decide') && !!r.requester.userId && r.requester.userId !== d.id
      && coordinated.some(g => g.userIds.includes(r.requester.userId!));
  }
  if (r.kind !== 'camera') return d.permissions.includes('users.manage') && d.role === 'admin';
  if (!d.permissions.includes('requests.decide')) return false;
  if (d.role === 'admin') return true;
  const mine = new Set(coordinated.flatMap(g => g.cameraIds));
  return r.cameraIds.length > 0 && r.cameraIds.every(id => mine.has(id));
}

/** Abas da tela: para decidir, que pedi, aprovadas (inclui revogadas), recusadas, expiradas. */
export type RequestTab = 'decide' | 'mine' | 'approved' | 'rejected' | 'expired';
export const requestTabs: Array<{ id: RequestTab; label: string }> = [
  { id: 'decide', label: 'Para decidir' }, { id: 'mine', label: 'Que pedi' }, { id: 'approved', label: 'Aprovadas' },
  { id: 'rejected', label: 'Recusadas' }, { id: 'expired', label: 'Expiradas' }
];

export function inTab(r: AccessRequest, tab: RequestTab, meId: string, decides: boolean, nowIso: string): boolean {
  const s = effectiveStatus(r, nowIso);
  switch (tab) {
    case 'decide': return decides && s === 'pending';
    case 'mine': return r.requester.userId === meId;
    case 'approved': return decides && (s === 'approved' || s === 'revoked');
    case 'rejected': return decides && s === 'rejected';
    case 'expired': return decides && s === 'expired';
  }
}

/** Pedidos de órgão público verificado vêm primeiro; depois os que vencem antes. */
export const byPriority = (a: AccessRequest, b: AccessRequest) =>
  Number(b.requester.verified) - Number(a.requester.verified) || Date.parse(a.expiresAt) - Date.parse(b.expiresAt);

/** Acessos concedidos de uma câmera (para o bloco "Acessos concedidos" da câmera). */
export const grantsForCamera = (requests: AccessRequest[], cameraId: string) =>
  requests.filter(r => r.kind === 'camera' && r.decision?.outcome === 'access' && r.cameraIds.includes(cameraId));

export interface CameraRequestDraft {
  companyId: string; cameraIds: string[]; wants: AccessMode[]; period: { start: string; end: string } | null;
  reason: string; desiredHours: number | null; attachments: Array<{ name: string; bytes: number }>;
}

/** Problema no pedido de câmera ([campo, mensagem]) ou null. */
export function cameraRequestProblem(d: CameraRequestDraft, cameras: Pick<Camera, 'id' | 'companyId'>[]): [string, string] | null {
  if (!d.companyId) return ['rq-company', 'Escolha a empresa ou o condomínio.'];
  if (!d.cameraIds.length) return ['rq-cameras', 'Escolha pelo menos uma câmera.'];
  if (d.cameraIds.some(id => cameras.find(c => c.id === id)?.companyId !== d.companyId)) return ['rq-cameras', 'Todas as câmeras precisam ser da mesma empresa.'];
  if (!d.wants.length) return ['rq-wants', 'Diga o que você quer ver.'];
  if (d.wants.some(w => w !== 'live')) {
    if (!d.period) return ['rq-start', 'Informe o período da gravação.'];
    if (Date.parse(d.period.end) <= Date.parse(d.period.start)) return ['rq-end', 'O fim precisa ser depois do início.'];
    if (Date.parse(d.period.end) - Date.parse(d.period.start) > 7 * 86_400_000) return ['rq-end', 'Peça no máximo 7 dias de gravação por pedido.'];
  }
  if (d.reason.trim().length < 10) return ['rq-reason', 'Explique o motivo (por exemplo, o número da ocorrência).'];
  return null;
}

export interface AccountRequestDraft { name: string; email: string; phone: string; accessCode: string; unitId: string | null; role: string; reason: string }

export function accountRequestProblem(d: AccountRequestDraft): [string, string] | null {
  if (d.name.trim().length < 3) return ['ar-name', 'Informe seu nome completo.'];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) return ['ar-email', 'Informe um e-mail válido.'];
  if (d.phone.replace(/\D/g, '').length < 10) return ['ar-phone', 'Informe um telefone com DDD.'];
  if (!d.accessCode.trim()) return ['ar-code', 'Informe o código que a administração passou.'];
  if (!d.role.trim()) return ['ar-role', 'Diga quem você é (por exemplo, síndica do Bloco B).'];
  return null;
}

/**
 * Órgãos públicos que aparecem como "verificados" nos pedidos (lista de exemplo, a confirmar pelo dono).
 * Verificado = o e-mail é do domínio oficial do órgão, ou a pessoa é usuária marcada como segurança pública.
 * Na demonstração os domínios são fictícios (exemplo.test); o servidor real usa os domínios oficiais.
 */
export const verifiedAgencies = [
  { id: 'pm', name: 'Polícia Militar', domain: 'pm.exemplo.test' },
  { id: 'pc', name: 'Polícia Civil', domain: 'pc.exemplo.test' },
  { id: 'gcm', name: 'Guarda Civil Municipal', domain: 'gcm.exemplo.test' },
  { id: 'pf', name: 'Polícia Federal', domain: 'pf.exemplo.test' },
  { id: 'prf', name: 'Polícia Rodoviária Federal', domain: 'prf.exemplo.test' },
  { id: 'bombeiros', name: 'Corpo de Bombeiros', domain: 'bombeiros.exemplo.test' },
  { id: 'mp', name: 'Ministério Público', domain: 'mp.exemplo.test' },
  { id: 'tj', name: 'Poder Judiciário', domain: 'tj.exemplo.test' },
  { id: 'defesa-civil', name: 'Defesa Civil', domain: 'defesacivil.exemplo.test' }
] as const;

/** Órgão verificado pelo e-mail (domínio exato ou subdomínio), ou null. */
export function agencyForEmail(email: string | null | undefined) {
  const domain = String(email ?? '').trim().toLowerCase().split('@')[1] ?? '';
  if (!domain) return null;
  return verifiedAgencies.find(a => domain === a.domain || domain.endsWith('.' + a.domain)) ?? null;
}
