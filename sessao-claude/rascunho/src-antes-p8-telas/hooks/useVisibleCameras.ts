// Câmeras que quem está logado pode ver (grupos privados e unidade). Use no lugar de useCollection('cameras')
// em toda tela de operação: Ao vivo, Mosaicos, Mapa, Gravações, Câmeras, Painel, Ocorrências e busca.
// Com o servidor real a lista já chega filtrada; com os dados de exemplo o filtro é feito aqui.
import { useMemo } from 'react';
import { api } from '../api';
import { useCollection, useSession } from '../api/hooks';
import type { Camera } from '../api/types';
import { scopeCameras, type UserLike } from '../lib/visibility';

const NO_GROUPS: never[] = [];

/**
 * `includeDrafts`: inclui as câmeras em rascunho (só a tela de cadastro de Câmeras). Rascunho não aparece
 * no ao vivo, mosaicos, mapa, gravações nem painel, e não conta no plano.
 */
export function useVisibleCameras({ includeDrafts = false }: { includeDrafts?: boolean } = {}) {
  const cameras = useCollection('cameras');
  const { data: session } = useSession();
  const filter = api.mode === 'mock';
  const groups = useCollection('groups');
  const companies = useCollection('companies');
  const scoped = useMemo<Camera[]>(() => {
    const u = session?.user;
    if (!filter) return cameras.data;
    // Enquanto a sessão, os grupos ou as empresas carregam, não mostra nada (para não piscar câmera de grupo privado).
    if (!u || groups.isLoading || companies.isLoading) return [];
    const user: UserLike = { id: u.id ?? '', tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, unitId: u.unitId ?? null };
    return scopeCameras(user, cameras.data, groups.data ?? NO_GROUPS, companies.data);
  }, [filter, session, cameras.data, groups.data, companies.data, groups.isLoading, companies.isLoading]);
  const data = useMemo(() => (includeDrafts ? scoped : scoped.filter(c => c.status !== 'draft')), [scoped, includeDrafts]);
  // "Escondida" é só a câmera que a pessoa não pode ver (rascunho não conta como escondido).
  const ids = useMemo(() => new Set(scoped.map(c => c.id)), [scoped]);
  return {
    ...cameras,
    data,
    isLoading: cameras.isLoading || (filter && (groups.isLoading || companies.isLoading)),
    /** A câmera existe mas a pessoa não pode vê-la (para mostrar "sem acesso" em vez de "não encontrada"). */
    isHidden: (id: string | null | undefined) => !!id && !ids.has(id) && cameras.data.some(c => c.id === id),
    isVisible: (id: string | null | undefined) => !!id && ids.has(id)
  };
}
