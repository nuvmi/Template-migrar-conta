// Peças comuns das pesquisas de investigação (Andaram juntos e Passaram nos mesmos pontos): trava de permissão,
// motivo obrigatório, aviso de registro, escolha da empresa e textos de data e situação.
import { useMemo, type ReactNode } from 'react';
import type { ReportContext } from '../../../api/client';
import type { SearchReason, SearchReasonKind, VehicleSituation } from '../../../api/types';
import { useSession } from '../../../api/hooks';
import { Badge, EmptyState, Icon, Loading, SelectField, Tabs, TextField } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import { useVisibleEvents } from '../../../hooks/useVisibleEvents';
import { brClock, brDate, brDay, nowIso } from '../../../lib/dates';
import { exportFooter, reasonKinds, reasonProblem, reasonText } from '../../../lib/reports';
import { RequestPermissionButton } from '../../supervisao/RequestPermission';
import { ReportShell } from '../shared';

export const INVESTIGATE = 'reports.investigate';

/** Abas no topo (no celular a lista lateral some). */
export function InvestigationTabs({ current }: { current: 'convoy' | 'same_points' }) {
  return (
    <Tabs items={[
      { label: 'Andaram juntos', to: '/relatorios/andaram-juntos', active: current === 'convoy' },
      { label: 'Passaram nos mesmos pontos', to: '/relatorios/mesmos-pontos', active: current === 'same_points' }
    ]} />
  );
}

/** Moldura + trava: sem a permissão, explica e oferece "Pedir permissão". */
export function InvestigationShell({ kind, title, description, actions, children }: {
  kind: 'convoy' | 'same_points'; title: string; description: string; actions?: ReactNode; children: ReactNode;
}) {
  const { can } = useMyPermissions();
  const { data: session } = useSession();
  if (!session) return <Loading />;
  if (!can(INVESTIGATE)) {
    return (
      <ReportShell kind={kind} title={title} description={description}>
        <div className="card">
          <EmptyState
            title="Pesquisa de investigação"
            description="Esta pesquisa mostra por onde uma placa andou e quem andou com ela. Por isso só abre para quem recebeu a permissão “Pesquisar quem andou junto e quem passou nos mesmos pontos”. Peça ao administrador da empresa."
            action={<RequestPermissionButton permission={INVESTIGATE} variant="secondary" />}
          />
        </div>
      </ReportShell>
    );
  }
  return <ReportShell kind={kind} title={title} description={description} actions={actions}>{children}</ReportShell>;
}

export function CompanyField({ ctx, value, onChange }: { ctx: ReportContext; value: string | null; onChange: (id: string) => void }) {
  if (ctx.companies.length < 2) return null;
  return (
    <SelectField label="Empresa" id="ri-company" value={value ?? ctx.companyId} onChange={e => onChange(e.target.value)}
      options={ctx.companies.map(c => ({ value: c.id, label: c.name }))} />
  );
}

/* ---------- Motivo ---------- */

export interface ReasonDraft { kind: SearchReasonKind | ''; text: string; eventId: string }
export const emptyReason: ReasonDraft = { kind: '', text: '', eventId: '' };
export const toReason = (d: ReasonDraft): SearchReason => ({ kind: (d.kind || 'other') as SearchReasonKind, text: d.text.trim(), eventId: d.kind === 'event' && d.eventId ? d.eventId : null });
export const reasonDraftProblem = (d: ReasonDraft) => reasonProblem(d.kind ? toReason(d) : null);
/** Mensagens do servidor que são sobre o motivo (aparecem no campo do motivo). */
export const isReasonMessage = (msg: string) => /motivo/i.test(msg);

/** Ocorrências abertas da empresa (para escolher como motivo). */
export function useOpenEvents(companyId: string | undefined) {
  const { data: events } = useVisibleEvents();
  const { data: cameras } = useVisibleCameras();
  return useMemo(() => {
    const company = new Map(cameras.map(c => [c.id, c.companyId ?? null]));
    return events
      .filter(e => e.status !== 'resolved' && (!companyId || !e.cameraId || company.get(e.cameraId) === companyId))
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
      .slice(0, 40);
  }, [events, cameras, companyId]);
}

export function ReasonFields({ value, onChange, error, companyId }: { value: ReasonDraft; onChange: (d: ReasonDraft) => void; error: string | null; companyId?: string }) {
  const events = useOpenEvents(companyId);
  const kinds = Object.entries(reasonKinds) as Array<[SearchReasonKind, string]>;
  const needsText = !(value.kind === 'event' && value.eventId);
  return (
    <fieldset className="ri-reason">
      <legend className="ri-legend">Motivo da pesquisa <span className="required">*</span></legend>
      <div className="ri-reason-grid">
        <SelectField label="Por quê" id="ri-reason-kind" value={value.kind} onChange={e => onChange({ ...value, kind: e.target.value as SearchReasonKind | '', eventId: '' })}
          options={[{ value: '', label: 'Escolha…' }, ...kinds.map(([k, label]) => ({ value: k, label }))]} />
        {value.kind === 'event' && (
          <SelectField label="Ocorrência aberta" id="ri-reason-event" value={value.eventId} onChange={e => onChange({ ...value, eventId: e.target.value })}
            options={[{ value: '', label: events.length ? 'Nenhuma: descrever' : 'Nenhuma ocorrência aberta' }, ...events.map(e => ({ value: e.id, label: `${e.title} · ${brDate(e.date).slice(0, 5)} ${e.time}` }))]} />
        )}
        <TextField label={needsText ? 'Descreva' : 'Observação (opcional)'} id="ri-reason-text" value={value.text} maxLength={300}
          placeholder={value.kind === 'authority' ? 'Ex.: ofício da Polícia Civil nº 123/2026' : 'Ex.: furto de bicicleta na garagem do bloco A'}
          onChange={e => onChange({ ...value, text: e.target.value })} aria-invalid={!!error} aria-describedby={error ? 'ri-reason-error' : undefined} />
      </div>
      {error && <p className="ri-field-error" id="ri-reason-error" role="alert"><Icon name="alert" size={14} />{error}</p>}
    </fieldset>
  );
}

/** Faixa amarela fixa: a pesquisa fica registrada. */
export function AuditNotice({ children }: { children?: ReactNode }) {
  return (
    <p className="callout callout-warning ri-audit">
      <Icon name="shield" size={16} />
      <span>{children ?? 'Esta pesquisa fica registrada com a placa, o período e o motivo.'}</span>
    </p>
  );
}

/** Rodapé que vai no PDF e na planilha (o servidor monta o mesmo texto ao exportar). */
export function ExportFooterNote({ reason, eventTitle }: { reason: SearchReason; eventTitle?: string }) {
  const { data: session } = useSession();
  const now = nowIso();
  const text = exportFooter(session?.user.name ?? '—', `${brDate(brDay(now))} ${brClock(now)}`, reasonText(reason, eventTitle));
  return <p className="ri-footer"><Icon name="file" size={14} /><span>Ao exportar, o arquivo leva no rodapé: “{text}”.</span></p>;
}

export function useEventTitle(eventId?: string | null) {
  const { data: events } = useVisibleEvents();
  return eventId ? events.find(e => e.id === eventId)?.title : undefined;
}

/* ---------- Textos ---------- */

export function situationTone(s: VehicleSituation) {
  return s === 'watch' ? 'danger' : s === 'unregistered' ? 'warning' : s === 'resident' ? 'success' : 'info';
}
export function SituationBadge({ situation, label }: { situation: VehicleSituation; label: string }) {
  return <Badge tone={situationTone(situation)}>{situation === 'watch' && <Icon name="bell" size={12} />}{label}</Badge>;
}

/** "hoje 15:04", "ontem 19:41", "28/11 22:03". */
export function whenText(iso: string) {
  const today = brDay(nowIso());
  const day = brDay(iso);
  const yesterday = brDay(new Date(Date.parse(`${today}T12:00:00-03:00`) - 86_400_000).toISOString());
  const prefix = day === today ? 'hoje' : day === yesterday ? 'ontem' : brDate(day).slice(0, 5);
  return `${prefix} ${brClock(iso)}`;
}
export const vehicleText = (v: { model: string; color: string; type: string } | null | undefined) =>
  v ? [v.model || v.type, v.color?.toLowerCase()].filter(Boolean).join(' ') : '';

/** Gravação daquele momento (player com câmera, dia e hora). */
export const recordingLink = (cameraId: string, iso: string) =>
  `/gravacoes?${new URLSearchParams({ camera: cameraId, date: brDay(iso), time: brClock(iso, true) })}`;

export const cameraNameOf = (ctx: ReportContext | undefined, id: string) => ctx?.cameras.find(c => c.id === id)?.name ?? id;
