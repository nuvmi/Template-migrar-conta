// /listas-alerta/:id — Um alerta de lista (Passo 6): resumo, situação e validade (renovar, pausar, encerrar, editar),
// fotos da pessoa (só com a permissão; cada abertura vai para o registro), alertas que ele disparou e os últimos 30 dias.
// Alerta recebido de parceiro ou órgão público: só leitura, com o selo de quem enviou.
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { useCollection, useWatchActions } from '../../api/hooks';
import type { WatchEntry, WatchPhoto } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { useMyPermissions } from '../../hooks/usePermissions';
import { windowLabel } from '../../lib/alarmRules';
import { brDateTime } from '../../lib/dates';
import {
  canEditEntry, canPeople, canViewLists, displayPlate, expiresSoon, hitStatusLabels, last30, matchLabels, validityText, watchKindLabels, watchShareLabels, watchStatusNow
} from '../../lib/watchlists';
import { CategoryBadge, OriginBadge, PersonFigure } from './shared';
import { useEntryActions } from './lista/EntryActions';
import { NoAccess, PriorityBadge, StatusBadge, TargetView, brDayText, notifyText, useNow, useWatchActor, whereText } from './lista/common';

const hitTone: Record<string, string> = { pending: 'warning', confirmed: 'danger', dismissed: 'neutral', unsure: 'info' };

export function WatchDetailPage() {
  const { id } = useParams();
  const actor = useWatchActor();
  const now = useNow();
  const { data: entries, isLoading } = useCollection('watchEntries');
  const entry = entries.find(e => e.id === id);

  if (!actor || isLoading) return <div className="section-stack"><PageHeader title="Alerta de lista" /><Loading /></div>;
  if (!canViewLists(actor) && !canPeople(actor)) return <div className="section-stack"><PageHeader title="Alerta de lista" /><NoAccess /></div>;
  if (!entry) {
    return <div className="section-stack"><PageHeader title="Alerta de lista" />
      <EmptyState title="Alerta não encontrado" description="Ele pode não existir ou não estar visível para você (alertas “Só eu” e de grupos dos quais você não faz parte)."
        action={<Button to="/listas-alerta" icon="chevronLeft">Voltar às listas</Button>} /></div>;
  }
  return <Detail key={entry.id} entry={entry} now={now} />;
}

function Detail({ entry: e, now }: { entry: WatchEntry; now: string }) {
  const actor = useWatchActor()!;
  const actions = useEntryActions(now);
  const { confirm, toast } = useFeedback();
  const watch = useWatchActions();
  const { data: hits } = useCollection('watchHits');
  const { data: companies } = useCollection('companies');
  const { data: groups } = useCollection('groups');
  const { data: users } = useCollection('users');
  const { data: cameras } = useVisibleCameras();
  const [photos, setPhotos] = useState<WatchPhoto[] | null>(null);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const { can } = useMyPermissions();

  const status = watchStatusNow(e, now);
  const editable = canEditEntry(actor, e, groups);
  const live = status === 'active' || status === 'paused';
  const soon = expiresSoon(e, now);
  const mine = hits.filter(h => h.entryId === e.id).sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const stats = last30(hits, e.id, now);
  const company = companies.find(c => c.id === e.companyId);
  const camName = (id: string) => cameras.find(c => c.id === id)?.name ?? 'Câmera';
  const tab = { plate: 'placas', features: 'caracteristicas', behavior: 'comportamento', person: 'pessoas' }[e.kind];
  const photosGone = !!e.person?.photosDeletedAt;
  const canRenew = editable && status !== 'closed' && !(e.kind === 'person' && photosGone);

  const title = e.kind === 'plate' ? `Placa ${e.plate ? displayPlate(e.plate.text) : ''}`
    : e.kind === 'features' ? `Características ${e.features?.fragment ?? ''}`.trim()
      : e.kind === 'behavior' ? 'Comportamento suspeito' : `Pessoa ${e.person?.reference ?? ''}`;

  const openPhotos = () => confirm({
    title: 'Ver as fotos', label: 'Ver fotos',
    body: `As fotos de ${e.person?.reference} são dado sensível. A abertura fica no registro de atividades, com o seu nome e o horário.`,
    onConfirm: async () => {
      setLoadingPhotos(true);
      try { setPhotos(await watch.photos(e.id)); }
      catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível abrir as fotos.', 'danger'); }
      finally { setLoadingPhotos(false); }
    }
  });

  const headerActions = editable && status !== 'closed' ? <>
    {live && <Button icon="edit" to={`/listas-alerta/${e.id}/editar`}>Editar</Button>}
    {status === 'active' && <Button icon="pause" onClick={() => actions.pause(e)}>Pausar</Button>}
    {status === 'paused' && <Button icon="play" onClick={() => void actions.resume(e)}>Reativar</Button>}
    <Button icon="x" variant="danger" onClick={() => actions.close(e)}>Encerrar</Button>
    {canRenew && <Button icon="refresh" variant={soon || status === 'expired' ? 'primary' : 'secondary'} onClick={() => actions.renew(e)}>Renovar</Button>}
  </> : undefined;
  // Passo 8: busca de rosto só a partir de uma pessoa ativa com fotos, e só com a permissão.
  const faceSearch = e.kind === 'person' && status === 'active' && !photosGone && (e.person?.photos.length ?? 0) > 0 && can('search.faces')
    ? <Button icon="face" to={`/busca/rosto?pessoa=${encodeURIComponent(e.id)}`}>Onde esta pessoa apareceu</Button> : null;

  return (
    <div className="section-stack wl-detail">
      <Link to={`/listas-alerta?aba=${tab}`} className="back-link"><Icon name="chevronLeft" size={14} />Listas de alerta</Link>
      <PageHeader eyebrow={`${e.number} · ${watchKindLabels[e.kind]}`} title={title}
        description={<span className="wl-head-badges"><StatusBadge status={status} /><PriorityBadge value={e.priority} /><CategoryBadge category={e.category} note={e.categoryNote} />{e.origin && <OriginBadge origin={e.origin} />}</span>}
        actions={faceSearch || headerActions ? <>{faceSearch}{headerActions}</> : undefined} />

      {e.origin && (
        <div className="callout callout-info"><Icon name="handshake" size={17} />
          <span>Alerta enviado por <strong>{e.origin.name}</strong>. Ele avisa a sua equipe normalmente, mas só quem enviou pode editar, renovar ou encerrar.</span></div>
      )}
      {soon && live && (
        <div className="callout callout-warning"><Icon name="clock" size={17} />
          <span><strong>{validityText(e.validUntil, now)[0].toUpperCase() + validityText(e.validUntil, now).slice(1)}.</strong> {canRenew ? 'Renove com um novo motivo para continuar recebendo os avisos.' : 'Avise quem cadastrou, se ainda for preciso.'}</span></div>
      )}
      {status === 'expired' && (
        <div className="callout callout-warning"><Icon name="alert" size={17} />
          <span>Este alerta venceu em {brDayText(e.validUntil)} e não avisa mais. Ele saiu da lista principal.{canRenew ? ' Renove para voltar a valer.' : ''}</span></div>
      )}
      {status === 'closed' && (
        <div className="callout"><Icon name="checkCircle" size={17} />
          <span>Encerrado{e.closedAt ? ` em ${brDateTime(e.closedAt)}` : ''}{e.closedReason ? ` · ${e.closedReason}` : ''}. Não avisa mais.</span></div>
      )}

      <div className="wl-detail-grid">
        <div className="wl-detail-main">
          <Card title="O que o alerta procura">
            <div className="wl-detail-target">
              <TargetView e={e} size="lg" />
              {e.kind === 'behavior' && e.behavior && <p className="wl-muted">Avisa quando a mesma placa passa {e.behavior.passes} vezes em até {e.behavior.minutes} minutos nas câmeras onde vale.</p>}
              {e.kind === 'features' && e.features && <p className="wl-muted">Avisa quando passa um veículo com {[e.features.fragment && `placa compatível com ${e.features.fragment}`, e.features.models.length && e.features.models.join(' ou '), e.features.colors.length && `cor ${e.features.colors.join(' ou ').toLowerCase()}`, e.features.types.length && e.features.types.join(' ou ').toLowerCase()].filter(Boolean).join(', ')}.</p>}
            </div>
            <dl className="wl-facts">
              <div><dt>Motivo</dt><dd>{e.reason}</dd></div>
              {e.basis && <div><dt>Base</dt><dd>{e.basis}</dd></div>}
              {e.attachments.length > 0 && <div><dt>Anexos</dt><dd className="chips">{e.attachments.map(a => <span key={a} className="chip"><Icon name="file" size={12} />{a}</span>)}</dd></div>}
            </dl>
          </Card>

          {e.kind === 'person' && canPeople(actor) && (
            <Card title="Fotos cadastradas" action={!photosGone && !photos ? <Button icon="eye" onClick={openPhotos} disabled={loadingPhotos}>{loadingPhotos ? 'Abrindo…' : 'Ver fotos'}</Button> : undefined}>
              {photosGone ? (
                <p className="wl-gone"><Icon name="trash" size={16} />Fotos apagadas por {status === 'closed' ? 'encerramento' : 'vencimento'} em {brDateTime(e.person!.photosDeletedAt!)}. Fica só o registro de que o cadastro existiu.</p>
              ) : photos ? (
                <>
                  <ul className="wl-gallery">{photos.map((p, i) => <li key={p.id}><PersonFigure src={p.src} label={`${e.person?.reference} foto ${i + 1}`} size="lg" /><small>Foto {i + 1}</small></li>)}</ul>
                  <p className="wl-muted">Abertura registrada no registro de atividades. Na demonstração, figuras no lugar das fotos.</p>
                </>
              ) : (
                <p className="wl-muted"><Icon name="lock" size={14} /> {e.person?.photos.length ?? 0} {e.person?.photos.length === 1 ? 'foto guardada' : 'fotos guardadas'}. Elas só abrem quando você pede, e a abertura fica no registro.</p>
              )}
            </Card>
          )}

          <Card title="Alertas disparados" className="wl-hits-card">
            {mine.length ? (
              <ul className="wl-hits">
                {mine.map(h => (
                  <li key={h.id}>
                    <Link to={`/alertas/${h.eventId}`} className="wl-hit">
                      <span className="wl-hit-when"><strong>{brDateTime(h.at).slice(0, 5)}</strong><small>{brDateTime(h.at).slice(11)}</small></span>
                      <span className="wl-hit-main">
                        <strong>{matchLabels[h.match]}{h.match === 'face' && h.similarity ? ` (${Math.round(h.similarity * 100)}%)` : ''}{h.read?.text ? ` · ${h.read.text}` : ''}</strong>
                        <small>{camName(h.cameraId)}{h.passes.length > 1 ? ` · ${h.passes.length} passagens` : ''}{h.answer ? ` · ${h.answer.byName}` : ''}</small>
                      </span>
                      <Badge tone={hitTone[h.status]}>{hitStatusLabels[h.status]}</Badge>
                      <Icon name="chevronRight" size={16} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="wl-muted">Nenhum alerta disparado ainda{e.kind === 'person' ? '' : ' nas câmeras que você vê'}.</p>}
          </Card>
        </div>

        <div className="wl-detail-side">
          <Card title="Últimos 30 dias">
            <div className="wl-mini-stats">
              <div><strong>{stats.total}</strong><span>{stats.total === 1 ? 'aviso' : 'avisos'}</span></div>
              <div><strong>{stats.confirmed}</strong><span>{stats.confirmed === 1 ? 'confirmado' : 'confirmados'}</span></div>
              <div><strong>{stats.dismissed}</strong><span>{stats.dismissed === 1 ? 'falso' : 'falsos'}</span></div>
            </div>
            {stats.total >= 3 && stats.dismissed / stats.total >= 0.5 && <p className="wl-hint"><Icon name="info" size={14} />Muitos falsos: vale revisar o alerta (só placa exata, horários ou câmeras).</p>}
          </Card>
          <Card title="Validade">
            <dl className="wl-facts">
              <div><dt>Vale até</dt><dd>{brDayText(e.validUntil)} · <span className={status === 'expired' ? 'wl-danger' : soon ? 'wl-soon-text' : 'wl-muted'}>{validityText(e.validUntil, now)}</span></dd></div>
              {e.kind === 'person' && <div><dt>Regra</dt><dd>Pessoa: no máximo 90 dias. Ao vencer, as fotos são apagadas.</dd></div>}
            </dl>
          </Card>
          <Card title="Onde e quando">
            <dl className="wl-facts">
              {companies.length > 1 && actor.tier === 'plataforma' && <div><dt>Empresa</dt><dd>{company?.name ?? '—'}</dd></div>}
              <div><dt>Câmeras</dt><dd>{whereText(e, companies, cameras)}</dd></div>
              <div><dt>Horário</dt><dd>{e.where.windows.length ? e.where.windows.map((w, i) => <span key={i} className="wl-line">{windowLabel(w)}</span>) : 'O dia todo'}</dd></div>
            </dl>
          </Card>
          <Card title="Quem é avisado">
            <dl className="wl-facts">
              <div><dt>Pessoas</dt><dd>{notifyText(e, groups, users)}</dd></div>
              <div><dt>Central</dt><dd>{e.notify.central ? 'Sim, depois de confirmado' : 'Não'}</dd></div>
              <div><dt>Corte</dt><dd>{e.notify.clip ? '30 s antes e depois, ao confirmar' : 'Não'}</dd></div>
              <div><dt>Quem vê</dt><dd>{watchShareLabels[e.share]}</dd></div>
            </dl>
          </Card>
          <Card title="Cadastro">
            <dl className="wl-facts">
              <div><dt>Por</dt><dd>{e.createdByName}</dd></div>
              <div><dt>Em</dt><dd>{brDateTime(e.createdAt)}</dd></div>
              {e.updatedAt !== e.createdAt && <div><dt>Mudou</dt><dd>{brDateTime(e.updatedAt)}</dd></div>}
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
