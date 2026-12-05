// /solicitacoes — Solicitações de acesso: pedidos de câmera vindos de fora, permissão extra da equipe e conta nova.
// Caixa de pedidos à esquerda e pedido aberto à direita. Abaixo de 1100 px (tablet e celular), um de cada vez:
// o pedido abre como página inteira com "← Voltar aos pedidos". Aba e pedido no endereço: ?aba=&pedido=
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { useCollection, useSession } from '../../api/hooks';
import type { AccessRequest, Camera } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useDecider } from '../../hooks/useRequests';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { cx } from '../../lib/core';
import { byPriority, canDecide, effectiveStatus, expiresInText, inTab, requestTabs, type RequestTab, verifiedAgencies } from '../../lib/requests';
import { NewRequestForm } from './requests/NewRequest';
import { RequestDetail } from './requests/RequestDetail';
import { StatusBadge, askText, periodText, useNow, whenText } from './requests/shared';

const emptyText: Record<RequestTab, [string, string]> = {
  decide: ['Nada para decidir', 'Quando alguém pedir acesso às suas câmeras ou mais permissões, o pedido aparece aqui.'],
  mine: ['Você ainda não fez pedidos', 'Use "+ Pedir acesso" para pedir câmeras de outra empresa ou condomínio.'],
  approved: ['Nenhum pedido aprovado', 'Os pedidos aprovados (e os acessos revogados) ficam aqui.'],
  rejected: ['Nenhum pedido recusado', 'Os pedidos recusados ficam aqui, com o motivo.'],
  expired: ['Nenhum pedido expirado', 'Pedidos sem resposta no prazo ficam aqui.']
};

export function RequestsPage() {
  // Abaixo de ~1100 px as duas colunas apertam o pedido: lista e pedido viram uma tela cada.
  const narrow = useIsMobile(1100);
  const now = useNow();
  const { data: session } = useSession();
  const { data: requests, isLoading } = useCollection('accessRequests');
  const { data: groups } = useCollection('groups');
  const { data: cameras } = useCollection('cameras');
  const { data: companies } = useCollection('companies');
  const decider = useDecider();
  const { openModal } = useFeedback();
  const setQuery = useSetQuery();
  const tabParam = useQueryParam('aba') as RequestTab | '';
  const selectedId = useQueryParam('pedido');
  const meId = session?.user.id ?? '';

  const decidable = useMemo(() => new Set(decider ? requests.filter(r => canDecide(r, decider, groups, companies)).map(r => r.id) : []), [requests, decider, groups, companies]);
  const decidesAny = decidable.size > 0;
  const tab: RequestTab = requestTabs.some(t => t.id === tabParam) ? (tabParam as RequestTab) : decidesAny ? 'decide' : 'mine';
  const visibleTabs = decidesAny ? requestTabs : requestTabs.filter(t => t.id === 'mine');

  const byTab = useMemo(() => Object.fromEntries(requestTabs.map(t => [t.id,
    requests.filter(r => inTab(r, t.id, meId, decidable.has(r.id), now)).sort(t.id === 'decide' ? byPriority : (a, b) => b.createdAt.localeCompare(a.createdAt))
  ])) as Record<RequestTab, AccessRequest[]>, [requests, meId, decidable, now]);

  const list = byTab[tab];
  const selected = selectedId ? requests.find(r => r.id === selectedId) : undefined;

  const newRequest = () => openModal({ title: 'Pedir acesso a câmeras', body: <NewRequestForm />, wide: true });
  const open = (id: string) => setQuery({ pedido: id });
  const back = () => setQuery({ pedido: '' });
  useEffect(() => { if (narrow && selectedId) window.scrollTo({ top: 0 }); }, [narrow, selectedId]);

  const header = (
    <PageHeader title="Solicitações de acesso"
      description="Pedidos de outras pessoas para ver suas câmeras, e pedidos da sua equipe por mais permissões."
      actions={<Button variant="primary" icon="plus" onClick={newRequest}>Pedir acesso</Button>} />
  );

  if (isLoading) return <>{header}<Loading /></>;

  const detail = selected ? (
    <RequestDetail key={selected.id} r={selected} now={now} decides={decidable.has(selected.id)} meId={meId} cameras={cameras} groups={groups}
      />
  ) : selectedId ? (
    <EmptyState title="Pedido não encontrado" description="Ele pode ter sido cancelado ou não ser visível para você." />
  ) : (
    <div className="sl-placeholder"><Icon name="handshake" size={30} /><strong>Escolha um pedido</strong><span>Veja os detalhes e decida o que liberar.</span></div>
  );

  return (
    <div className="sl-page">
      {header}
      {!(narrow && selectedId) && (
        <nav className="tabs sl-tabs" aria-label="Situação dos pedidos">
          {visibleTabs.map(t => {
            const n = byTab[t.id].length;
            return (
              <Link key={t.id} className={cx('tab', tab === t.id && 'active')} to={`?aba=${t.id}`} replace aria-current={tab === t.id ? 'page' : undefined}>
                {t.label} <span className={cx('sl-count', t.id === 'decide' && n > 0 && 'is-hot')}>{n}</span>
              </Link>
            );
          })}
        </nav>
      )}
      <div className={cx('sl-layout', narrow && 'is-mobile')}>
        {!(narrow && selectedId) && (
          <section className="sl-inbox" aria-label={`Pedidos: ${requestTabs.find(t => t.id === tab)?.label}`}>
            {list.length ? (
              <ul className="sl-list">
                {list.map(r => <li key={r.id}><RequestCard r={r} now={now} cameras={cameras} active={r.id === selectedId} decides={decidable.has(r.id)} onOpen={() => open(r.id)} /></li>)}
              </ul>
            ) : <EmptyState title={emptyText[tab][0]} description={emptyText[tab][1]}
              action={tab === 'mine' ? <Button icon="plus" onClick={newRequest}>Pedir acesso</Button> : undefined} />}
          </section>
        )}
        {(!narrow || selectedId) && (
          <section className="sl-pane" aria-label="Pedido aberto">
            {narrow && <button type="button" className="back-link sl-back-page" onClick={back}><Icon name="chevronLeft" size={15} />Voltar aos pedidos</button>}
            {detail}
          </section>
        )}
      </div>
      {!(narrow && selectedId) && (
        <details className="sl-agencies">
          <summary><Icon name="shield" size={14} />Quais órgãos aparecem como verificados?</summary>
          <p>O selo "Órgão público verificado" aparece quando o pedido vem de um e-mail oficial de um destes órgãos (ou de um usuário marcado como segurança pública). O selo ajuda a decidir, mas não libera nada sozinho: quem decide continua sendo a empresa dona das câmeras.</p>
          <ul>{verifiedAgencies.map(a => <li key={a.id}>{a.name}</li>)}</ul>
          <p className="muted">Lista de exemplo, a confirmar.</p>
        </details>
      )}
    </div>
  );
}

const kindIcon = { camera: 'camera', permission: 'key', account: 'user', retention: 'harddrive' } as const;

function RequestCard({ r, now, cameras, active, decides, onOpen }: { r: AccessRequest; now: string; cameras: Camera[]; active: boolean; decides: boolean; onOpen: () => void }) {
  const status = effectiveStatus(r, now);
  const pending = status === 'pending';
  const fresh = pending && decides && !r.seenAt;
  const expires = pending ? expiresInText(r.expiresAt, now) : null;
  const short = r.kind === 'camera'
    ? [r.cameraIds.length === 1 ? '1 câmera' : `${r.cameraIds.length} câmeras`, periodText(r.period)].filter(Boolean).join(' · ')
    : r.kind === 'retention'
      ? [cameras.find(c => c.id === r.cameraIds[0])?.name ?? 'Câmera', r.retention ? `+${r.retention.days - r.retention.planDays} dias acima do plano` : ''].filter(Boolean).join(' · ')
      : r.reason;
  const soon = !!expires && Date.parse(r.expiresAt) - Date.parse(now) < 2 * 3600_000;
  return (
    <button type="button" className={cx('sl-card', active && 'is-active', fresh && 'is-new')} onClick={onOpen} aria-current={active ? 'true' : undefined}>
      <span className={cx('sl-card-icon', `k-${r.kind}`, r.kind === 'retention' && 'hc-kind-retention')} aria-hidden="true"><Icon name={kindIcon[r.kind] ?? 'user'} size={17} /></span>
      <span className="sl-card-main">
        <span className="sl-card-who"><strong>{r.requester.name}</strong>{r.requester.organization && r.requester.organization !== r.requester.name && <span> · {r.requester.organization}</span>}</span>
        {r.requester.verified && <span className="sl-verified sm"><Icon name="shield" size={12} />Órgão público verificado</span>}
        <span className="sl-card-ask">{askText(r)}</span>
        {short && <span className="sl-card-short">{short}</span>}
      </span>
      <span className="sl-card-side">
        {fresh && <Badge tone="info">nova</Badge>}
        {pending ? (expires && <span className={cx('sl-due', soon && 'is-soon')}><Icon name="clock" size={13} />{expires}</span>) : <StatusBadge r={r} now={now} />}
        {!pending && <span className="sl-when">{whenText(r.decision?.at ?? r.createdAt, now)}</span>}
      </span>
    </button>
  );
}
