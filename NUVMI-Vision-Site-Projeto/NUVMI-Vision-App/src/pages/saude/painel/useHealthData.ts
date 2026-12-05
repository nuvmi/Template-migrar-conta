// Dados do painel de saúde: câmeras do painel (regra de quem vê), problemas abertos, manutenções, chamados,
// linhas do "Precisa de atenção" em ordem de urgência e o resumo dos cards. Tudo derivado de src/lib/health.ts.
import { useEffect, useMemo, useState } from 'react';
import { api } from '../../../api';
import { useCollection, useSession } from '../../../api/hooks';
import type { Camera, CameraProblem, Company, Maintenance, Ticket } from '../../../api/types';
import { activeMaintenance, attentionRows, checkCatalog, healthCameras, healthSummary, overdueMaintenance, type AttentionRow, type UrgencyContext } from '../../../lib/health';
import { nowIso } from '../../../lib/dates';

/** Filtros do painel (?filtro=). */
export type HealthFilter = '' | 'sinal' | 'gravacao' | 'imagem' | 'ia' | 'outros' | 'manutencao';
export const filterLabels: Record<Exclude<HealthFilter, ''>, string> = {
  sinal: 'Sem sinal', gravacao: 'Gravação', imagem: 'Imagem', ia: 'Inteligência parada', outros: 'Outros', manutencao: 'Em manutenção'
};
const areaOf: Record<string, HealthFilter> = { signal: 'sinal', recording: 'gravacao', image: 'imagem', ai: 'ia', other: 'outros' };

/** Linha do painel: problema, queda do local ou câmera em manutenção sem problema aberto. */
export type PanelRow = AttentionRow | { kind: 'maintenance'; id: string; maintenance: Maintenance; rank: number };

export const unitKey = (c: Pick<Camera, 'companyId' | 'unitId'>) => `${c.companyId ?? ''}|${c.unitId ?? ''}`;

/** "Agora" que anda sozinho (a cada `ms`), para os textos "há 2 h 10" e o "Atualizado há 40 s". */
export function useTick(ms = 10_000) {
  const [, setN] = useState(0);
  useEffect(() => { const t = setInterval(() => setN(n => n + 1), ms); return () => clearInterval(t); }, [ms]);
  return nowIso();
}

export function useHealthData() {
  const now = useTick(15_000);
  const { data: session } = useSession();
  const cameras = useCollection('cameras');
  const groups = useCollection('groups');
  const companies = useCollection('companies');
  const problems = useCollection('cameraProblems');
  const maints = useCollection('maintenances');
  const tickets = useCollection('tickets');
  const perimeters = useCollection('perimeters');
  const plans = useCollection('plans');

  const user = session?.user;
  const panelCameras = useMemo<Camera[]>(() => {
    if (!user) return [];
    if (api.mode !== 'mock') return cameras.data.filter(c => c.status !== 'draft');
    const u = { id: user.id ?? '', tier: user.tier ?? 'plataforma', role: user.role, companyId: user.companyId ?? null, resellerId: user.resellerId ?? null, unitId: user.unitId ?? null };
    return healthCameras(u, cameras.data, groups.data, companies.data).filter(c => c.status !== 'draft');
  }, [user, cameras.data, groups.data, companies.data]);

  const camIds = useMemo(() => new Set(panelCameras.map(c => c.id)), [panelCameras]);
  const open = useMemo(() => problems.data.filter(p => !p.until && camIds.has(p.cameraId)), [problems.data, camIds]);

  const ctx = useMemo<UrgencyContext>(() => ({
    nowIso: now, perimeters: perimeters.data, companies: companies.data, maintenances: maints.data, open
  }), [now, perimeters.data, companies.data, maints.data, open]);

  const rows = useMemo<PanelRow[]>(() => {
    const base: PanelRow[] = attentionRows(open, ctx);
    const withProblem = new Set(open.map(p => p.cameraId));
    for (const m of maints.data) {
      if (!camIds.has(m.cameraId) || withProblem.has(m.cameraId)) continue;
      if (activeMaintenance(maints.data, m.cameraId, now)?.id === m.id) base.push({ kind: 'maintenance', id: 'mt-' + m.id, maintenance: m, rank: 9 });
    }
    return base;
  }, [open, ctx, maints.data, camIds, now]);

  const summary = useMemo(() => healthSummary(panelCameras, open, maints.data, now), [panelCameras, open, maints.data, now]);

  const camera = (id: string) => cameras.data.find(c => c.id === id);
  const company = (id: string | null | undefined): Company | undefined => companies.data.find(c => c.id === id);
  /** Nome da unidade ("Torre 1"); sem unidade cadastrada, o nome do local. */
  const unitName = (c: Pick<Camera, 'companyId' | 'unitId' | 'unit'>) => company(c.companyId)?.units?.find(u => u.id === c.unitId)?.name ?? (c.unit || 'Sem unidade');
  /** "Torre 1 · Centro Empresarial" */
  const placeOf = (c: Pick<Camera, 'companyId' | 'unitId' | 'unit'>) => { const u = unitName(c), co = company(c.companyId)?.name ?? c.unit; return u && co && u !== co ? `${u} · ${co}` : u || co || ''; };
  const ticket = (id: string | null | undefined): Ticket | undefined => (id ? tickets.data.find(t => t.id === id) : undefined);
  const inMaintenance = (cameraId: string) => activeMaintenance(maints.data, cameraId, now);
  const overdue = (cameraId: string) => overdueMaintenance(maints.data, cameraId, now);

  /** Câmeras que precisam de atenção (crítico ou atenção), fora de manutenção. */
  const attentionCount = useMemo(() => new Set(open.filter(p => p.severity !== 'info' && !activeMaintenance(maints.data, p.cameraId, now)).map(p => p.cameraId)).size, [open, maints.data, now]);

  return {
    now, user, loading: cameras.isLoading || problems.isLoading || maints.isLoading,
    error: problems.error, refetch: () => { void problems.refetch(); void maints.refetch(); void tickets.refetch(); },
    updatedAt: problems.dataUpdatedAt,
    cameras: panelCameras, allCameras: cameras.data, companies: companies.data, plans: plans.data,
    problems: problems.data, open, maintenances: maints.data, tickets: tickets.data, ctx, rows, summary, attentionCount,
    camera, company, ticket, inMaintenance, overdue, unitName, placeOf
  };
}
export type HealthData = ReturnType<typeof useHealthData>;

/** A linha passa no filtro do painel? */
export function rowMatches(row: PanelRow, filter: HealthFilter, unit: string, data: Pick<HealthData, 'camera' | 'inMaintenance'>): boolean {
  const problems: CameraProblem[] = row.kind === 'problem' ? [row.problem] : row.kind === 'site' ? row.problems : [];
  const cameraIds = row.kind === 'maintenance' ? [row.maintenance.cameraId] : problems.map(p => p.cameraId);
  if (unit) {
    if (!cameraIds.some(id => { const c = data.camera(id); return c && unitKey(c) === unit; })) return false;
  }
  if (!filter) return true;
  const maint = row.kind === 'maintenance' || cameraIds.every(id => !!data.inMaintenance(id));
  if (filter === 'manutencao') return maint;
  if (maint) return false;
  return problems.some(p => areaOf[checkCatalog[p.check].area] === filter);
}
