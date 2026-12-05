// Peças das telas de cadastro e gestão das listas de alerta (Passo 6): quem está logado (para as regras de
// src/lib/watchlists.ts), "agora" da demo, textos de onde vale / quem é avisado / validade e selos.
import { useEffect, useMemo, useState } from 'react';
import { useSession } from '../../../api/hooks';
import type { Camera, Company, Group, Severity, User, WatchEntry, WatchHit, WatchStatus } from '../../../api/types';
import { Badge, EmptyState, Icon } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { crossesMidnight, daysLabel, priorityLabels } from '../../../lib/alarmRules';
import { brDate, brDay, nowIso } from '../../../lib/dates';
import { convertPlate, displayPlate, last30, plateFormat, watchStatusLabels, type WatchActor } from '../../../lib/watchlists';
import { PersonFigure, PlateTag } from '../shared';

/** Quem está logado, no formato das regras puras (canViewLists, canEditEntry…). */
export function useWatchActor(): WatchActor | null {
  const { data: session } = useSession();
  const { list } = useMyPermissions();
  return useMemo(() => {
    const u = session?.user;
    if (!u) return null;
    return { id: u.id ?? '', tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, permissions: list };
  }, [session, list]);
}

/** "Agora" da demonstração, atualizado a cada minuto. */
export function useNow() {
  const [now, setNow] = useState(nowIso);
  useEffect(() => { const t = window.setInterval(() => setNow(nowIso()), 60_000); return () => window.clearInterval(t); }, []);
  return now;
}

export const priorityTone: Record<Severity, string> = { critical: 'danger', warning: 'warning', info: 'info' };
export function PriorityBadge({ value }: { value: Severity }) {
  return <Badge tone={priorityTone[value]}>{priorityLabels[value]}</Badge>;
}

const statusTone: Record<WatchStatus, string> = { active: 'success', paused: 'neutral', expired: 'danger', closed: 'neutral' };
export function StatusBadge({ status }: { status: WatchStatus }) {
  return <Badge tone={statusTone[status]}><span className="status-dot" />{watchStatusLabels[status]}</Badge>;
}

/** "01/12/2026" de um momento ISO (Brasília). */
export const brDayText = (iso: string) => brDate(brDay(iso));

/** Horários resumidos: "22:00 → 05:00", "Seg a sex · 08:00 → 18:00". */
export function windowsText(e: Pick<WatchEntry, 'where'>) {
  return e.where.windows.map(w => {
    const days = w.days.length === 7 || !w.days.length ? '' : `${daysLabel(w.days)} · `;
    return `${days}${w.from} → ${w.to}${crossesMidnight(w) ? ' (noite)' : ''}`;
  }).join(' + ');
}

/** Onde vale: unidades e câmeras ou "Todas as câmeras". */
export function whereText(e: Pick<WatchEntry, 'where' | 'companyId'>, companies: Company[], cameras: Pick<Camera, 'id' | 'name'>[]) {
  const company = companies.find(c => c.id === e.companyId);
  const units = e.where.unitIds.map(id => company?.units.find(u => u.id === id)?.name ?? 'Unidade');
  const cams = e.where.cameraIds.map(id => cameras.find(c => c.id === id)?.name ?? 'Câmera');
  const parts = [...units, ...cams];
  if (!parts.length) return 'Todas as câmeras';
  if (parts.length > 2) return `${parts.slice(0, 2).join(', ')} e mais ${parts.length - 2}`;
  return parts.join(' e ');
}

/** Quem é avisado: grupos e pessoas; a central e o corte vêm à parte. */
export function notifyText(e: Pick<WatchEntry, 'notify'>, groups: Pick<Group, 'id' | 'name'>[], users: Pick<User, 'id' | 'name'>[]) {
  const names = [
    ...e.notify.groupIds.map(id => groups.find(g => g.id === id)?.name ?? 'Grupo'),
    ...e.notify.userIds.map(id => users.find(u => u.id === id)?.name ?? 'Pessoa')
  ];
  if (!names.length) return 'Quem cuida das câmeras';
  if (names.length > 2) return `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`;
  return names.join(' e ');
}

/** Linha de apoio da placa: "Mercosul · também vale ABC1234" ou "Só placa exata". */
export function plateHint(text: string, exactOnly: boolean) {
  const fmt = plateFormat(text);
  if (!fmt) return '';
  const other = convertPlate(text);
  const conv = other ? `também vale ${displayPlate(other)}` : '';
  return [fmt === 'mercosul' ? 'Mercosul' : 'Modelo antigo', exactOnly ? 'só placa exata' : conv].filter(Boolean).join(' · ');
}

/** O alvo desenhado: placa, pedaço da placa, comportamento ou pessoa. */
export function TargetView({ e, size = 'md' }: { e: WatchEntry; size?: 'sm' | 'md' | 'lg' }) {
  if (e.kind === 'plate' && e.plate) {
    return (
      <div className="wl-target">
        <PlateTag text={e.plate.text} size={size} />
        <small>{plateHint(e.plate.text, e.plate.exactOnly)}</small>
      </div>
    );
  }
  if (e.kind === 'features' && e.features) {
    const f = e.features;
    const extra = [...f.models, ...f.colors, ...f.types].join(' · ');
    return (
      <div className="wl-target">
        {f.fragment ? <PlateTag text={f.fragment} fragment size={size} /> : <span className="wl-target-any"><Icon name="search" size={16} />Sem placa</span>}
        <small>{extra || 'Qualquer modelo e cor'}{f.fragment ? ' · pedaço da placa' : ''}</small>
      </div>
    );
  }
  if (e.kind === 'behavior' && e.behavior) {
    return (
      <div className="wl-target wl-target-row">
        <span className={`wl-target-icon wl-target-icon-${size}`}><Icon name="route" size={size === 'lg' ? 26 : 18} /></span>
        <span><strong>Qualquer veículo</strong><small>{e.behavior.passes} passagens em {e.behavior.minutes} min</small></span>
      </div>
    );
  }
  if (e.person) {
    return (
      <div className="wl-target wl-target-row">
        <PersonFigure src={`face:${e.person.reference.replace(/\D/g, '')}`} label={e.person.reference} size={size === 'lg' ? 'lg' : 'md'} />
        <span><strong>{e.person.reference}</strong><small>{e.person.name || 'Pessoa de interesse'}</small></span>
      </div>
    );
  }
  return null;
}

/** Últimos 30 dias: avisos / confirmados / falsos. */
export function Last30({ hits, entryId, now }: { hits: WatchHit[]; entryId: string; now: string }) {
  const s = last30(hits, entryId, now);
  if (!s.total) return <span className="wl-muted">Nenhum aviso</span>;
  const sub = [s.confirmed && `${s.confirmed} ${s.confirmed === 1 ? 'confirmado' : 'confirmados'}`, s.dismissed && `${s.dismissed} ${s.dismissed === 1 ? 'falso' : 'falsos'}`,
    s.pending && `${s.pending} ${s.pending === 1 ? 'aguardando' : 'aguardando'}`].filter(Boolean).join(' · ');
  return <span className="wl-stack"><strong>{s.total} {s.total === 1 ? 'aviso' : 'avisos'}</strong><small>{sub}</small></span>;
}

export function NoAccess() {
  return <EmptyState title="Sem acesso às listas de alerta" description="Peça ao administrador da empresa a permissão de ver listas de alerta. Os alertas que geram ocorrência para você continuam chegando em Alertas." />;
}
