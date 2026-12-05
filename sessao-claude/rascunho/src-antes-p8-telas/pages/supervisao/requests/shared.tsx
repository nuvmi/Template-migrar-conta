// Textos e pedaços comuns das telas de Solicitações de acesso (lista, detalhe, acesso liberado).
import { useEffect, useState, type ReactNode } from 'react';
import { api } from '../../../api';
import type { AccessMode, AccessRequest, AccessRequestStatus } from '../../../api/types';
import { Badge, Icon } from '../../../components/ui';
import { brClock, brDate, brDay, brDateTime, nowIso } from '../../../lib/dates';
import { allPermissions } from '../../../lib/permissions';
import { effectiveStatus, grantState, statusLabels } from '../../../lib/requests';

export const isDemo = () => api.mode === 'mock';

/** "Agora" que anda sozinho (a cada 30 s), para prazos e "vence em". */
export function useNow(every = 30_000) {
  const [now, setNow] = useState(nowIso);
  useEffect(() => { const t = window.setInterval(() => setNow(nowIso()), every); return () => window.clearInterval(t); }, [every]);
  return now;
}

const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const permissionInfo = (id: string | null) => allPermissions.find(p => p.id === id);

/** O que a pessoa pede, numa frase: "pede gravações de 2 câmeras". */
export function askText(r: AccessRequest) {
  if (r.kind === 'permission') return `pede permissão para ${lowerFirst(permissionInfo(r.permission)?.label ?? r.permission ?? 'algo')}`;
  if (r.kind === 'account') return `pede conta como ${lowerFirst(r.account?.role || 'usuário')}`;
  if (r.kind === 'retention') return r.retention ? `pede ${r.retention.days} dias de gravação (o plano inclui ${r.retention.planDays})` : 'pede mais dias de gravação';
  const cams = plural(r.cameraIds.length, 'câmera', 'câmeras');
  const parts: string[] = [];
  if (r.wants.includes('recording')) parts.push('gravações');
  if (r.wants.includes('live')) parts.push(parts.length ? 'ao vivo' : 'o ao vivo');
  const base = parts.length ? `pede ${parts.join(' e ')} de ${cams}` : `pede acesso a ${cams}`;
  return r.wants.includes('download') ? `${base}, com download` : base;
}

/** Período curto: "30/11 18:00 – 22:00" ou "28/11 22:00 – 29/11 02:00". */
export function periodText(p: { start: string; end: string } | null) {
  if (!p) return '';
  const d1 = brDay(p.start), d2 = brDay(p.end), short = (d: string) => brDate(d).slice(0, 5);
  return d1 === d2 ? `${short(d1)} ${brClock(p.start)} – ${brClock(p.end)}` : `${short(d1)} ${brClock(p.start)} – ${short(d2)} ${brClock(p.end)}`;
}

/** "hoje às 12:14", "ontem às 08:30", "em 28/11/2026 às 10:20". */
export function whenText(iso: string, now: string) {
  const day = brDay(iso), today = brDay(now), yesterday = brDay(new Date(Date.parse(now) - 86_400_000).toISOString());
  const at = `às ${brClock(iso)}`;
  return day === today ? `hoje ${at}` : day === yesterday ? `ontem ${at}` : `em ${brDate(day)} ${at}`;
}

export const modesText = (modes: AccessMode[]) => modes.map(m => ({ live: 'ao vivo', recording: 'gravação do período', download: 'baixar' })[m]).join(', ');

export const hoursText = (h: number | null) => (h === null ? 'sem prazo' : h >= 48 ? `${Math.round(h / 24)} dias` : `${h} h`);

export const bytesText = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

const statusTone: Record<AccessRequestStatus, string> = { pending: 'warning', approved: 'success', rejected: 'danger', expired: 'neutral', revoked: 'danger' };

/** Selo da situação: aguardando, aprovado, corte enviado, recusado, cancelado, expirado, revogado. */
export function StatusBadge({ r, now }: { r: AccessRequest; now: string }) {
  const s = effectiveStatus(r, now);
  if (s === 'revoked') return <Badge tone="danger">revogado</Badge>;
  if (s === 'approved' && r.decision?.outcome === 'clip') return <Badge tone="success">corte enviado</Badge>;
  if (s === 'approved' && grantState(r, now) === 'expired') return <Badge tone="neutral">acesso vencido</Badge>;
  if (s === 'rejected' && r.decision?.byId && r.decision.byId === r.requester.userId) return <Badge tone="neutral">cancelado</Badge>;
  return <Badge tone={statusTone[s]}>{statusLabels[s].toLowerCase()}</Badge>;
}

export function VerifiedBadge() {
  return <span className="sl-verified"><Icon name="shield" size={13} />Órgão público verificado</span>;
}

/** Lista de fatos (rótulo e valor). */
export function Facts({ items }: { items: Array<[string, ReactNode] | null | false> }) {
  return (
    <dl className="sl-facts">
      {items.filter((x): x is [string, ReactNode] => !!x).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
    </dl>
  );
}

export const fullDateTime = (iso: string) => brDateTime(iso).replace(' ', ' às ');

/** Grupo de botões alternáveis (aria-pressed). */
export function ToggleGroup<T extends string | number | null>({ label, options, isOn, onToggle, id, single }: {
  label: string; id?: string; single?: boolean; options: Array<{ value: T; label: string; disabled?: boolean; hint?: string }>; isOn: (v: T) => boolean; onToggle: (v: T) => void;
}) {
  return (
    <div className={`sl-toggles${single ? ' is-single' : ''}`} role="group" aria-label={label} id={id}>
      {options.map(o => (
        <button key={String(o.value)} type="button" className="sl-toggle" aria-pressed={isOn(o.value)} disabled={o.disabled} title={o.hint} onClick={() => onToggle(o.value)}>
          <span className="sl-toggle-mark" aria-hidden="true">{isOn(o.value) && (single ? <i className="sl-dot" /> : <Icon name="check" size={13} />)}</span>{o.label}
        </button>
      ))}
    </div>
  );
}

/** "Nome · Organização" (sem repetir quando são iguais). */
export const whoText = (r: AccessRequest) =>
  r.requester.organization && r.requester.organization !== r.requester.name ? `${r.requester.name} · ${r.requester.organization}` : r.requester.name;
