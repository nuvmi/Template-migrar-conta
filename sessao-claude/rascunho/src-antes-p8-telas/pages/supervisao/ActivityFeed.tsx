// Lista compacta do registro de atividades (Passo 4), usada na ficha do usuário, da câmera e em "Meu perfil".
// Recebe os registros já filtrados por quem chama, ou um filtro simples (pessoa e/ou objeto).
// Só leitura: registros nunca são editados nem apagados.
import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useCollection } from '../../api/hooks';
import type { AuditEntry } from '../../api/types';
import { Badge, Button, EmptyState, Icon, Loading } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { auditCategories, categoryLabel, filterAudit, watchedText } from '../../lib/audit';
import { brClock, brDate, brDay, nowIso } from '../../lib/dates';

export interface ActivityFeedProps {
  /** Registros já filtrados por quem chama. Sem isto, usa `filter` sobre a coleção "audit". */
  entries?: AuditEntry[];
  filter?: { actorId?: string; targetId?: string };
  /** Quantos mostrar antes de "Mostrar mais" (padrão 20). */
  limit?: number;
  /** "Minha atividade": não repete o nome de quem fez. */
  mine?: boolean;
  /** Rodapé "Ver no registro completo" (só com logs.view). */
  footer?: boolean;
  emptyTitle?: string;
  emptyText?: ReactNode;
  /** Nome acessível da lista. */
  label?: string;
}

const appLabel: Record<AuditEntry['origin']['app'], string> = { web: 'navegador', android: 'app Android', ios: 'app iOS', api: 'sistema' };

/** "14:05" se for hoje; "27/11 14:05" nos outros dias (com ano se for de outro ano). */
export function feedWhen(iso: string, today = brDay(nowIso())) {
  const day = brDay(iso);
  if (day === today) return brClock(iso);
  const d = brDate(day);
  return `${day.slice(0, 4) === today.slice(0, 4) ? d.slice(0, 5) : d} ${brClock(iso)}`;
}

/** IP · cidade · aparelho (sem o que não houver). */
export function originText(o: AuditEntry['origin']) {
  return [o.ip && o.ip !== '—' ? o.ip : '', o.city, o.device || appLabel[o.app]].filter(Boolean).join(' · ');
}

export function ActivityFeed({ entries, filter, limit = 20, mine = false, footer = false, emptyTitle = 'Nada registrado ainda', emptyText, label = 'Atividades' }: ActivityFeedProps) {
  const { can } = useMyPermissions();
  const audit = useCollection('audit');
  const [shown, setShown] = useState(limit);
  const canOpen = can('logs.view');
  const list = useMemo(() => {
    if (entries) return [...entries].sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.seq - a.seq);
    return filterAudit(audit.data, { actorId: filter?.actorId ?? null, targetId: filter?.targetId ?? null });
  }, [entries, audit.data, filter?.actorId, filter?.targetId]);
  if (!entries && audit.isLoading) return <Loading />;
  const fullLink = filter?.actorId ? `/auditoria?pessoa=${encodeURIComponent(filter.actorId)}` : filter?.targetId ? `/auditoria?objeto=${encodeURIComponent(filter.targetId)}` : '/auditoria';
  if (!list.length) return <div className="at-empty"><EmptyState title={emptyTitle} description={emptyText ?? 'Quando houver alguma ação, ela aparece aqui.'} /></div>;
  const today = brDay(nowIso());
  const visible = list.slice(0, shown);
  return (
    <div className="at-feed">
      <ol className="at-list" aria-label={label}>
        {visible.map(e => {
          const cat = auditCategories.find(c => c.id === e.category);
          return (
            <li key={e.id} className={`at-item at-cat-${e.category}${e.result !== 'ok' ? ' at-bad' : ''}`}>
              <span className="at-icon" title={categoryLabel(e.category)} aria-hidden="true"><Icon name={cat?.icon ?? 'activity'} size={16} /></span>
              <div className="at-main">
                <p className="at-text">
                  {!mine && <><strong>{e.actorName}</strong>{' '}</>}
                  <span>{mine ? e.text : lower(e.text)}</span>
                  {e.video && <span className="muted"> · {watchedText(e.video.watchedSeconds)}</span>}
                  {e.result === 'denied' && <> <Badge tone="danger">negado</Badge></>}
                  {e.result === 'failed' && <> <Badge tone="warning">falhou</Badge></>}
                  {e.viaSupport && <> <span title={`Feito por ${e.viaSupport.name}, do suporte`}><Badge tone="info">pelo suporte</Badge></span></>}
                </p>
                <p className="at-meta">
                  <time dateTime={e.at}>{feedWhen(e.at, today)}</time>
                  {originText(e.origin) && <span className="at-origin">{originText(e.origin)}</span>}
                  {canOpen && <Link className="link at-open" to={`/auditoria?registro=${encodeURIComponent(e.id)}`} aria-label={`Ver detalhe: ${e.text}`}>ver detalhe</Link>}
                </p>
              </div>
            </li>
          );
        })}
      </ol>
      {(list.length > shown || (footer && canOpen)) && (
        <div className="at-foot">
          {list.length > shown && <Button variant="ghost" icon="chevron" onClick={() => setShown(n => n + limit)}>Mostrar mais ({list.length - shown})</Button>}
          {footer && canOpen && <Link className="link at-full" to={fullLink}>Ver no registro completo <Icon name="arrowUpRight" size={14} /></Link>}
        </div>
      )}
    </div>
  );
}

/** "Alterou a regra…" depois do nome: "Ana Martins alterou a regra…" (mantém siglas como "RTSP"). */
function lower(text: string) {
  if (!text) return text;
  const first = text.split(' ')[0];
  return first.length > 1 && first === first.toUpperCase() ? text : text[0].toLocaleLowerCase('pt-BR') + text.slice(1);
}
