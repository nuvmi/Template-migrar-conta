// Peças comuns das telas de usuários.
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useCollection } from '../../../api/hooks';
import type { Company, Role, SecurityPolicy, User, UserTier } from '../../../api/types';
import { Badge, Icon } from '../../../components/ui';
import { rolePresets, tiers } from '../../../lib/permissions';
import { kindLabel } from '../../plataforma/rules';
import { planAnalyticsFor, platformPolicy } from './model';

export const tierLabel = (tier: string) => tiers[tier as UserTier]?.label ?? 'Papel indefinido';
export const roleLabel = (role: string) => rolePresets[role as Role]?.label ?? 'Perfil indefinido';

/** Empresas, planos, parceiros e usuários: o que as telas de usuários cruzam. */
export function useUserContext() {
  const users = useCollection('users');
  const companies = useCollection('companies');
  const plans = useCollection('plans');
  const resellers = useCollection('resellers');
  return useMemo(() => {
    const company = (id: string | null) => companies.data.find(c => c.id === id) ?? null;
    const reseller = (id: string | null) => resellers.data.find(r => r.id === id) ?? null;
    const user = (id: string | null) => users.data.find(u => u.id === id) ?? null;
    return {
      isLoading: users.isLoading || companies.isLoading || plans.isLoading || resellers.isLoading,
      users: users.data, companies: companies.data, plans: plans.data, resellers: resellers.data,
      company, reseller, user,
      unitName: (companyId: string | null, unitId: string | null) => company(companyId)?.units.find(u => u.id === unitId)?.name ?? null,
      planAnalytics: (companyId: string | null) => planAnalyticsFor(companyId, companies.data, plans.data),
      planName: (companyId: string | null) => plans.data.find(p => p.id === company(companyId)?.planId)?.name ?? null,
      policy: (companyId: string | null): { policy: SecurityPolicy; source: string } => {
        const c = company(companyId);
        return c ? { policy: c.security, source: `da empresa ${c.name}` } : { policy: platformPolicy, source: 'da plataforma' };
      }
    };
  }, [users.data, companies.data, plans.data, resellers.data, users.isLoading, companies.isLoading, plans.isLoading, resellers.isLoading]);
}

export type UserContext = ReturnType<typeof useUserContext>;

export function MfaBadge({ enabled }: { enabled: boolean }) {
  return enabled ? <Badge tone="success">Ativo</Badge> : <Badge tone="neutral">Não ativado</Badge>;
}

/** Empresa (com link) e unidade; parceiro (revenda ou integrador) para a equipe do parceiro. */
export function Affiliation({ user, ctx, compact = false }: { user: User; ctx: UserContext; compact?: boolean }) {
  const company: Company | null = ctx.company(user.companyId);
  if (company) {
    const unit = ctx.unitName(user.companyId, user.unitId) ?? 'Todas as unidades';
    return <span className="ad-list-text"><Link className="link" to={`/empresas/${encodeURIComponent(company.id)}`}>{company.name}</Link>{!compact && <small>{unit}</small>}</span>;
  }
  const reseller = ctx.reseller(user.resellerId);
  if (reseller) return <span className="ad-list-text"><Link className="link" to={`/parceiros/${encodeURIComponent(reseller.id)}`}>{reseller.name}</Link>{!compact && <small>Parceiro · {kindLabel(reseller.kind)}</small>}</span>;
  return <span className="ad-list-text"><strong>NUVMI</strong>{!compact && <small>Plataforma</small>}</span>;
}

/** Linha "rótulo + valor" de uma ficha. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt>{label}</dt><dd>{children}</dd></div>;
}

/** Texto de ajuda com ícone (explica por que um campo aparece, sumiu ou está travado). */
export function Hint({ children, icon = 'info', tone }: { children: ReactNode; icon?: string; tone?: 'warning' }) {
  return <p className={`us-hint${tone ? ` us-hint-${tone}` : ''}`}><Icon name={icon} size={14} /><span>{children}</span></p>;
}
