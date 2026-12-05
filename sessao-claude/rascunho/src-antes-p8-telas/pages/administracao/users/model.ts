// Regras puras das telas de usuários: vínculos por papel, validação, segurança efetiva, horários,
// endereços IP e o resumo de diferenças de permissões. Sem React, para poder testar.
import type { AccessWindow, AnalyticKey, Company, Plan, Role, SecurityPolicy, User, UserAccess, UserTier } from '../../../api/types';
import { validateEmail } from '../../../lib/core';
import { hasApartment } from '../../../lib/housing';
import { rolePresets, tiers } from '../../../lib/permissions';

export type UserDraft = Omit<User, 'id' | 'lastAccess'> & { id?: string; lastAccess?: string };

/** Política usada por quem não pertence a uma empresa (equipe NUVMI e revendas). */
export const platformPolicy: SecurityPolicy = { mfa: 'required', maxSessions: 0, lockAfter: 5, idleMinutes: 30 };

export const emptyAccess = (): UserAccess => ({
  mfa: null, mfaEnabled: false, maxSessions: null, lockAfter: null, idleMinutes: null,
  ipAllow: [], validUntil: null, appAccess: true, logPages: false, schedule: []
});

export function blankUser(companyId: string | null = null): UserDraft {
  const tier: UserTier = 'operador';
  return {
    name: '', email: '', phone: '', tier, role: tiers[tier].defaultRole,
    companyId, resellerId: null, unitId: null, coordinatorId: null, managerId: null,
    status: 'invited', notifications: { email: true, sms: false, whatsapp: false, telegram: false },
    permissions: null, access: emptyAccess(), unit: '', publicSecurity: false, apartment: null, lockedUntil: null
  };
}

/** Quais vínculos cada papel usa. */
export interface TierLinks { company: boolean; reseller: boolean; coordinator: boolean; manager: boolean }

export function tierLinks(tier: UserTier | string): TierLinks {
  switch (tier) {
    case 'plataforma': return { company: false, reseller: false, coordinator: false, manager: false };
    case 'revenda': return { company: false, reseller: true, coordinator: false, manager: false };
    case 'gerente': return { company: true, reseller: false, coordinator: false, manager: false };
    case 'coordenador': return { company: true, reseller: false, coordinator: false, manager: true };
    case 'operador': return { company: true, reseller: false, coordinator: true, manager: true };
    default: return { company: true, reseller: false, coordinator: false, manager: true };
  }
}

const tierName = (tier: string) => tiers[tier as UserTier]?.label ?? tier;

/** Explica, para o papel escolhido, quais vínculos aparecem e por quê. */
export function tierLinkHelp(tier: UserTier | string): string {
  switch (tier) {
    case 'plataforma': return 'A equipe NUVMI administra a plataforma inteira, então não fica presa a empresa, parceiro, coordenador ou gerente.';
    case 'revenda': return 'A equipe do parceiro pertence a uma revenda ou integrador e atende as empresas dele. Por isso empresa, coordenador e gerente não aparecem.';
    case 'gerente': return 'O gerente responde pela conta da empresa: escolha a empresa. Coordenador e gerente não se aplicam, porque ele está no topo da empresa.';
    case 'coordenador': return 'O coordenador pertence a uma empresa e responde a um gerente dela. O campo coordenador não aparece porque ele é o próprio coordenador.';
    case 'operador': return 'O operador pertence a uma empresa e responde a um coordenador (e, se houver, a um gerente) da mesma empresa.';
    default: return 'Moradores e síndicos pertencem a uma empresa (condomínio ou residência). O gerente é opcional; coordenador não se aplica.';
  }
}

/**
 * Troca o papel: sugere o perfil de acesso do papel e limpa os vínculos que deixam de valer.
 * Devolve o rascunho novo e as explicações do que mudou.
 */
export function applyTierChange(draft: UserDraft, tier: UserTier): { draft: UserDraft; notes: string[] } {
  if (tier === draft.tier) return { draft, notes: [] };
  const links = tierLinks(tier);
  const next: UserDraft = { ...draft, tier };
  const notes: string[] = [];
  const label = tierName(tier);
  const suggested = tiers[tier].defaultRole;
  if (draft.role !== suggested) {
    next.role = suggested;
    notes.push(`Perfil de acesso trocado para ${rolePresets[suggested].label}, o sugerido para ${label}. Você pode escolher outro.`);
  }
  if (!links.company && (draft.companyId || draft.unitId)) {
    next.companyId = null; next.unitId = null;
    notes.push(`Empresa e unidade removidas: o papel ${label} não pertence a uma empresa.`);
  }
  if (!links.reseller && draft.resellerId) { next.resellerId = null; notes.push(`Parceiro removido: só o papel Equipe do parceiro fica ligado a um parceiro.`); }
  if (!links.coordinator && draft.coordinatorId) { next.coordinatorId = null; notes.push(`Coordenador removido: o papel ${label} não responde a um coordenador.`); }
  if (!links.manager && draft.managerId) { next.managerId = null; notes.push(`Gerente removido: o papel ${label} não responde a um gerente.`); }
  if (tier !== 'residencial' && draft.apartment) { next.apartment = null; notes.push(`Apartamento removido: só o papel Residencial mora em um apartamento.`); }
  return { draft: next, notes };
}

/** Troca a empresa: unidade, coordenador, gerente e apartamento de outra empresa deixam de valer. */
export function applyCompanyChange(draft: UserDraft, companyId: string | null, companies: Company[], users: User[]): { draft: UserDraft; notes: string[] } {
  if (companyId === draft.companyId) return { draft, notes: [] };
  const next: UserDraft = { ...draft, companyId };
  const notes: string[] = [];
  const company = companies.find(c => c.id === companyId);
  const sameCompany = (id: string | null) => !!id && users.some(u => u.id === id && u.companyId === companyId);
  if (draft.unitId && !company?.units.some(u => u.id === draft.unitId)) { next.unitId = null; notes.push('Unidade removida: ela é de outra empresa.'); }
  if (draft.coordinatorId && !sameCompany(draft.coordinatorId)) { next.coordinatorId = null; notes.push('Coordenador removido: ele é de outra empresa.'); }
  if (draft.managerId && !sameCompany(draft.managerId)) { next.managerId = null; notes.push('Gerente removido: ele é de outra empresa.'); }
  // Os blocos são de cada condomínio: o apartamento nunca vale na outra empresa, mesmo com o mesmo número.
  if (draft.apartment) { next.apartment = null; notes.push('Apartamento removido: ele é de outra empresa.'); }
  return { draft: next, notes };
}

export function validatePhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

function validIpv4(text: string) {
  const parts = text.split('.');
  return parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p) && Number(p) <= 255 && (p === '0' || !p.startsWith('0')));
}

function validIpv6(text: string) {
  if (!/^[0-9a-f:]+$/i.test(text) || text.includes(':::')) return false;
  const halves = text.split('::');
  if (halves.length > 2) return false;
  const groups = halves.flatMap(h => (h ? h.split(':') : []));
  if (!groups.every(g => /^[0-9a-f]{1,4}$/i.test(g))) return false;
  return halves.length === 2 ? groups.length < 8 : groups.length === 8;
}

/** IPv4 ou IPv6, com faixa opcional (/24, /64). */
export function isValidIp(value: string) {
  const text = value.trim();
  const [address, prefix, extra] = text.split('/');
  if (extra !== undefined || !address) return false;
  const v4 = validIpv4(address), v6 = !v4 && validIpv6(address);
  if (!v4 && !v6) return false;
  if (prefix === undefined) return true;
  return /^\d{1,3}$/.test(prefix) && Number(prefix) <= (v4 ? 32 : 128);
}

/** Normaliza para comparar endereços repetidos. */
export const normalizeIp = (value: string) => value.trim().toLowerCase();

export const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const weekDaysLong = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** "Seg a sex", "Todos os dias", "Fins de semana", "Seg, qua, sex". */
export function describeDays(days: number[]) {
  const list = [...new Set(days)].filter(d => d >= 0 && d <= 6).sort((a, b) => a - b);
  if (!list.length) return 'Nenhum dia';
  if (list.length === 7) return 'Todos os dias';
  if (list.length === 2 && list[0] === 0 && list[1] === 6) return 'Fins de semana';
  const consecutive = list.every((d, i) => i === 0 || d === list[i - 1] + 1);
  if (consecutive && list.length >= 3) return `${weekDays[list[0]]} a ${weekDays[list[list.length - 1]].toLowerCase()}`;
  if (list.length === 1) return `Só ${weekDaysLong[list[0]]}`;
  return list.map((d, i) => (i === 0 ? weekDays[d] : weekDays[d].toLowerCase())).join(', ');
}

export const crossesMidnight = (w: AccessWindow) => w.from > w.to;

export function describeWindow(w: AccessWindow) {
  return `${describeDays(w.days)}, ${w.from} às ${w.to}${crossesMidnight(w) ? ' (termina no dia seguinte)' : ''}`;
}

export function describeSchedule(schedule: AccessWindow[]) {
  return schedule.length ? schedule.map(describeWindow).join(' · ') : 'Qualquer horário';
}

/** Chave do autenticador em grupos de 4, para digitar sem errar. */
export const formatSecret = (secret: string) => secret.replace(/\s+/g, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');

/**
 * Desenho no estilo QR code, determinístico a partir do texto (não é um QR code de verdade).
 * Tem os três quadrados de posição para parecer com o que o aplicativo espera ler.
 */
export function qrMatrix(text: string, size = 25): boolean[][] {
  let seed = 2166136261;
  for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619) >>> 0;
  const next = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed; };
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => (next() & 1) === 1));
  const finder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
      const y = top + r, x = left + c;
      if (y < 0 || x < 0 || y >= size || x >= size) continue;
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
      grid[y][x] = r >= 0 && r <= 6 && c >= 0 && c <= 6 && ring !== 2;
    }
  };
  finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
  return grid;
}

/** O que a seleção tem a mais e a menos que o perfil. */
export function permissionDiff(selected: string[], role: string) {
  const base = rolePresets[role as Role]?.permissions ?? [];
  return { added: selected.filter(id => !base.includes(id)), removed: base.filter(id => !selected.includes(id)) };
}

/** "3 a mais e 2 a menos que o perfil Operador". */
export function diffLabel(selected: string[], role: string) {
  const { added, removed } = permissionDiff(selected, role);
  const name = rolePresets[role as Role]?.label ?? role;
  if (!added.length && !removed.length) return `Igual ao perfil ${name}`;
  const parts = [added.length && `${added.length} a mais`, removed.length && `${removed.length} a menos`].filter(Boolean);
  return `${parts.join(' e ')} que o perfil ${name}`;
}

/** Analíticos do plano da empresa; null quando o usuário não pertence a uma empresa. */
export function planAnalyticsFor(companyId: string | null, companies: Company[], plans: Plan[]): AnalyticKey[] | null {
  if (!companyId) return null;
  const company = companies.find(c => c.id === companyId);
  if (!company) return null;
  return plans.find(p => p.id === company.planId)?.analytics ?? [];
}

/** Política que vale para o usuário, mais de onde veio cada valor. */
export function effectiveSecurity(access: UserAccess, policy: SecurityPolicy) {
  return {
    mfa: access.mfa ?? policy.mfa,
    maxSessions: access.maxSessions ?? policy.maxSessions,
    lockAfter: access.lockAfter ?? policy.lockAfter,
    idleMinutes: access.idleMinutes ?? policy.idleMinutes,
    inherited: { mfa: access.mfa === null, maxSessions: access.maxSessions === null, lockAfter: access.lockAfter === null, idleMinutes: access.idleMinutes === null }
  };
}

export const mfaLabel = (mfa: SecurityPolicy['mfa']) => (mfa === 'required' ? 'Obrigatório' : 'Opcional');
export const sessionsLabel = (n: number) => (n === 0 ? 'Sem limite' : n === 1 ? '1 sessão' : `${n} sessões`);
export const lockLabel = (n: number) => (n === 0 ? 'Não bloquear' : `Após ${n} tentativas`);
export const idleLabel = (n: number) => `${n} min`;

/** Data AAAA-MM-DD em formato brasileiro. */
export function brDate(iso: string | null) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

/** "2026-12-01 15:40" → "01/12/2026, 15:40". */
export function brDateTime(value: string) {
  const [date, time] = value.split(' ');
  return time ? `${brDate(date)}, ${time}` : brDate(date);
}

export interface Problem { field: string; tab: 'dados' | 'acesso' | 'permissoes'; message: string }

/** Confere o rascunho antes de salvar. Devolve o primeiro problema, com a aba e o campo para levar o foco. */
export function validateDraft(draft: UserDraft, users: User[], companies: Company[] = []): Problem | null {
  const links = tierLinks(draft.tier);
  if (!draft.name.trim()) return { tab: 'dados', field: 'name', message: 'Informe o nome do usuário.' };
  if (!validateEmail(draft.email.trim())) return { tab: 'dados', field: 'email', message: 'Informe um e-mail válido.' };
  const email = draft.email.trim().toLowerCase();
  if (users.some(u => u.id !== draft.id && u.email.trim().toLowerCase() === email)) return { tab: 'dados', field: 'email', message: 'Já existe um usuário com este e-mail.' };
  const needsPhone = draft.notifications.sms || draft.notifications.whatsapp;
  if (needsPhone && !draft.phone.trim()) return { tab: 'dados', field: 'phone', message: 'Informe o telefone para receber avisos por SMS ou WhatsApp.' };
  if (draft.phone.trim() && !validatePhone(draft.phone)) return { tab: 'dados', field: 'phone', message: 'Informe o telefone com DDD, como (11) 90000-0000.' };
  if (links.company && !draft.companyId) return { tab: 'dados', field: 'companyId', message: `Escolha a empresa: o papel ${tierName(draft.tier)} pertence a uma empresa.` };
  if (links.reseller && !draft.resellerId) return { tab: 'dados', field: 'resellerId', message: 'Escolha o parceiro do usuário.' };
  if (draft.apartment) {
    if (draft.tier !== 'residencial') return { tab: 'dados', field: 'blockId', message: 'Só o papel Residencial fica ligado a um apartamento.' };
    const housing = companies.find(c => c.id === draft.companyId)?.housing;
    if (!draft.apartment.number) return { tab: 'dados', field: 'apartment', message: 'Escolha o apartamento ou deixe o bloco vazio.' };
    if (!hasApartment(housing, draft.apartment)) return { tab: 'dados', field: 'blockId', message: 'Este apartamento não existe nos blocos da empresa. Escolha outro.' };
  }
  if (!Object.hasOwn(rolePresets, draft.role)) return { tab: 'dados', field: 'role', message: 'Escolha um perfil de acesso.' };
  const a = draft.access;
  if (a.maxSessions !== null && (!Number.isInteger(a.maxSessions) || a.maxSessions < 0 || a.maxSessions > 50)) return { tab: 'acesso', field: 'maxSessions', message: 'Sessões simultâneas: use um número inteiro de 0 a 50 (0 = sem limite).' };
  if (a.idleMinutes !== null && (!Number.isInteger(a.idleMinutes) || a.idleMinutes < 1 || a.idleMinutes > 1440)) return { tab: 'acesso', field: 'idleMinutes', message: 'Expiração por inatividade: use de 1 a 1.440 minutos, ou deixe vazio.' };
  if (a.validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(a.validUntil)) return { tab: 'acesso', field: 'validUntil', message: 'Informe uma data de validade válida.' };
  const bad = a.ipAllow.find(ip => !isValidIp(ip));
  if (bad) return { tab: 'acesso', field: 'ipAllow', message: `O endereço ${bad} não é um IP válido.` };
  for (let i = 0; i < a.schedule.length; i++) {
    const w = a.schedule[i];
    if (!w.days.length) return { tab: 'acesso', field: `schedule-${i}`, message: `Horário ${i + 1}: escolha pelo menos um dia da semana.` };
    if (!/^\d{2}:\d{2}$/.test(w.from) || !/^\d{2}:\d{2}$/.test(w.to)) return { tab: 'acesso', field: `schedule-${i}`, message: `Horário ${i + 1}: informe o início e o fim.` };
    if (w.from === w.to) return { tab: 'acesso', field: `schedule-${i}`, message: `Horário ${i + 1}: o início e o fim não podem ser iguais.` };
  }
  if (Array.isArray(draft.permissions) && !draft.permissions.length) return { tab: 'permissoes', field: 'permissions', message: 'Marque pelo menos uma permissão ou use as do perfil.' };
  return null;
}
