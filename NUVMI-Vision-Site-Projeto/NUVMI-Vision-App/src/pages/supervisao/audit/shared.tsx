// Pedaços pequenos usados pela lista e pelo detalhe do registro de atividades.
import type { AuditEntry } from '../../../api/types';
import { Badge, Icon } from '../../../components/ui';
import { auditCategories } from '../../../lib/audit';
import { brClock, brDate, brDay, todayIso } from '../../../lib/dates';

export const categoryIcon = (e: AuditEntry) => auditCategories.find(c => c.id === e.category)?.icon ?? 'activity';

/** "15:42" hoje; "30/11 15:42" em outro dia. */
export function whenText(iso: string) {
  const day = brDay(iso);
  return day === todayIso() ? brClock(iso) : `${brDate(day).slice(0, 5)} ${brClock(iso)}`;
}

export function ResultBadge({ entry }: { entry: AuditEntry }) {
  if (entry.result === 'denied') return <Badge tone="danger">Negado</Badge>;
  if (entry.result === 'failed') return <Badge tone="warning">Falhou</Badge>;
  return null;
}

export function SupportBadge({ entry }: { entry: AuditEntry }) {
  if (!entry.viaSupport) return null;
  return <span className="sv-support"><Icon name="user" size={13} />pelo suporte: {entry.viaSupport.name}</span>;
}

export const appLabel: Record<AuditEntry['origin']['app'], string> = { web: 'Navegador', android: 'App Android', ios: 'App iPhone', api: 'Integração (API)' };

/** Mensagem de erro da API, para o toast. */
export const errorText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);
