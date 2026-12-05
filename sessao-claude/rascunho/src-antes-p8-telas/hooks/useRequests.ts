// Pedidos de acesso que a pessoa logada pode decidir agora (contador do menu e aba "Para decidir").
import { useMemo } from 'react';
import { useCollection, useSession } from '../api/hooks';
import type { AccessRequest } from '../api/types';
import { nowIso } from '../lib/dates';
import { byPriority, canDecide, effectiveStatus, type Decider } from '../lib/requests';
import { useMyPermissions } from './usePermissions';

/** Dados de quem decide, para canDecide(). */
export function useDecider(): Decider | null {
  const { data: session } = useSession();
  const { list } = useMyPermissions();
  const u = session?.user;
  return useMemo(() => (u ? { id: u.id ?? '', tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, permissions: list } : null), [u, list]);
}

export function useRequestsToDecide(): { items: AccessRequest[]; count: number; decider: Decider | null } {
  const { data: requests } = useCollection('accessRequests');
  const { data: groups } = useCollection('groups');
  const { data: companies } = useCollection('companies');
  const decider = useDecider();
  return useMemo(() => {
    if (!decider) return { items: [], count: 0, decider };
    const now = nowIso();
    const items = requests.filter(r => effectiveStatus(r, now) === 'pending' && canDecide(r, decider, groups, companies)).sort(byPriority);
    return { items, count: items.length, decider };
  }, [requests, groups, companies, decider]);
}
