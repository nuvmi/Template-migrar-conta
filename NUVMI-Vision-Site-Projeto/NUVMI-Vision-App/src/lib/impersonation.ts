// "Entrar como usuário" (suporte): quem pode ver o sistema como outra pessoa. Sem React; testado em impersonation.test.ts.
// O servidor real deve aplicar a mesma regra e registrar início e fim no histórico (AuditEntry).
import type { UserTier } from '../api/types';

/** Posição na hierarquia: só se entra como alguém de posição menor. */
export const TIER_RANK: Record<UserTier, number> = { plataforma: 5, revenda: 4, gerente: 3, coordenador: 2, operador: 1, residencial: 1 };

export interface ImpersonationActor { id: string; tier: UserTier | string; companyId?: string | null; resellerId?: string | null; permissions: string[] }
export interface ImpersonationTarget { id: string; tier: UserTier | string; status: string; companyId: string | null; resellerId: string | null }
export interface CompanyRef { id: string; resellerId: string | null; integratorId?: string | null }

export const REASON_MIN = 10;
export const REASON_MAX = 300;

const rank = (tier: string) => TIER_RANK[tier as UserTier] ?? 0;

/** Por que não dá para entrar como o usuário (ou null se dá). */
export function impersonationBlock(actor: ImpersonationActor | null | undefined, target: ImpersonationTarget, companies: CompanyRef[], alreadyImpersonating = false): string | null {
  if (!actor) return 'Entre na sua conta primeiro.';
  if (alreadyImpersonating) return 'Volte para a sua conta antes de entrar como outra pessoa.';
  if (!actor.permissions.includes('users.impersonate')) return 'Você não tem a permissão "Entrar como um usuário da equipe".';
  if (actor.id === target.id) return 'Este é você.';
  if (target.status !== 'active') return 'Só dá para entrar como usuários ativos.';
  if (rank(target.tier) >= rank(actor.tier)) return 'Só dá para entrar como alguém abaixo de você na hierarquia.';
  if (actor.tier === 'plataforma') return null;
  if (actor.tier === 'revenda') {
    if (!actor.resellerId) return 'Seu usuário não está ligado a um parceiro.';
    if (target.resellerId === actor.resellerId) return null;
    const company = companies.find(c => c.id === target.companyId);
    return company && (company.resellerId === actor.resellerId || company.integratorId === actor.resellerId) ? null : 'Este usuário é de uma empresa que o seu parceiro não atende.';
  }
  return actor.companyId && actor.companyId === target.companyId ? null : 'Este usuário é de outra empresa.';
}

export const canImpersonate = (...args: Parameters<typeof impersonationBlock>) => impersonationBlock(...args) === null;

export function reasonProblem(reason: string): string | null {
  const r = reason.trim();
  if (r.length < REASON_MIN) return `Conte em pelo menos ${REASON_MIN} caracteres o motivo (fica no histórico).`;
  if (r.length > REASON_MAX) return `O motivo pode ter até ${REASON_MAX} caracteres.`;
  return null;
}
