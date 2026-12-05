// Filtros do registro de atividades, guardados no endereço para outras telas abrirem já filtrado:
// /auditoria?pessoa=usr-02 · ?objeto=cam-01 · ?sessao=ses-… · ?registro=aud-33 · ?q= · ?periodo= · ?de= · ?ate= · ?empresa= · ?cat= · ?ip=
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { AuditCategory, AuditEntry } from '../../../api/types';
import { auditCategories, periodRange, type AuditFilter, type PeriodPreset } from '../../../lib/audit';
import { todayIso } from '../../../lib/dates';

const presets: PeriodPreset[] = ['today', '7d', '30d', 'custom'];
const validCats = new Set(auditCategories.map(c => c.id));
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

export interface AuditUrlState {
  q: string;
  period: PeriodPreset;
  from: string;
  to: string;
  company: string;
  categories: AuditCategory[];
  person: string;
  object: string;
  session: string;
  ip: string;
  entry: string;
}

export function useAuditUrl(): AuditUrlState {
  const [params] = useSearchParams();
  return useMemo(() => {
    const get = (k: string) => params.get(k) ?? '';
    const p = get('periodo') as PeriodPreset;
    const period: PeriodPreset = presets.includes(p) ? p : '7d';
    const today = todayIso();
    const custom = { from: isDay(get('de')) ? get('de') : '', to: isDay(get('ate')) ? get('ate') : '' };
    const fallback = periodRange('7d', today);
    const range = period === 'custom' ? { from: custom.from || fallback.from, to: custom.to || today } : periodRange(period, today);
    return {
      q: get('q'), period, from: range.from, to: range.to, company: get('empresa'),
      categories: get('cat').split(',').filter(c => validCats.has(c as AuditCategory)) as AuditCategory[],
      person: get('pessoa'), object: get('objeto'), session: get('sessao'), ip: get('ip'), entry: get('registro')
    };
  }, [params]);
}

/** Filtro para filterAudit (o IP escolhido nas sugestões é filtrado à parte, por igualdade). */
export function toAuditFilter(s: AuditUrlState): AuditFilter {
  return {
    q: s.q, from: s.from, to: s.to, companyId: s.company || null, categories: s.categories,
    actorId: s.person || null, targetId: s.object || null, sessionId: s.session || null
  };
}

export const byIp = (entries: AuditEntry[], ip: string) => (ip ? entries.filter(e => e.origin.ip === ip) : entries);

/** Algum filtro além do período padrão? */
export const hasFilters = (s: AuditUrlState) =>
  !!(s.q || s.company || s.categories.length || s.person || s.object || s.session || s.ip || s.period !== '7d');

export const clearFilters = { q: '', periodo: '', de: '', ate: '', empresa: '', cat: '', pessoa: '', objeto: '', sessao: '', ip: '' };
