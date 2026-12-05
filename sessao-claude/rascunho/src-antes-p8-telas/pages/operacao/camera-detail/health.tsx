// Ficha da câmera, aba Saúde: problema aberto (com "por que importa", chamado e ações), faixa de manutenção,
// foto de referência do teste de posição alterada e eventos recentes.
import { Link } from 'react-router';
import { ApiError } from '../../../api';
import { useCameraActions, useCollection, useHealthActions, useHealthPolling } from '../../../api/hooks';
import type { Camera, CameraProblem, Maintenance, Ticket } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useVisibleEvents } from '../../../hooks/useVisibleEvents';
import { cx } from '../../../lib/core';
import { brDateTime, nowIso, todayIso } from '../../../lib/dates';
import {
  activeMaintenance, agoText, checkCatalog, maintenanceReasons, overdueMaintenance, problemImpact, severityLabels, ticketStatusLabels, type UrgencyContext
} from '../../../lib/health';
import { ProblemBadge, shortWhen, useHealthAbilities, useHealthDialogs } from '../../saude/shared';
import { cameraEvents, formatDate, isDemo, link } from '../shared';

const signalChecks = new Set(['no_signal', 'unstable']);
const ticketTone = { open: 'warning', on_way: 'info', verifying: 'info', resolved: 'success' } as const;

/** A câmera aceita reinício remoto (ONVIF). */
export const canRestartRemotely = (camera: Camera) => camera.connection.type === 'onvif';

/** "Reiniciar stream" com confirmação (usado no topo da ficha e no quadro do problema). */
export function useRestartStream(camera: Camera) {
  const { confirm, toast } = useFeedback();
  const { restartStream } = useCameraActions();
  return () => confirm({
    title: 'Reiniciar a transmissão?',
    body: `O vídeo de ${camera.name} para por alguns segundos e volta sozinho. A gravação continua do ponto em que parou. Fica registrado no histórico da câmera.`,
    label: 'Reiniciar',
    async onConfirm() {
      try { await restartStream(camera.id); toast(isDemo() ? 'Transmissão reiniciada (simulação).' : 'Transmissão reiniciada.', 'success'); }
      catch (error) { toast(error instanceof ApiError && error.status === 403 ? 'Você não tem permissão para reiniciar esta câmera.' : 'Não foi possível reiniciar a transmissão. Tente novamente.', 'danger'); }
    }
  });
}

function useRestartCamera(camera: Camera) {
  const { confirm, toast } = useFeedback();
  const { restartCamera } = useHealthActions();
  return () => confirm({
    title: 'Reiniciar a câmera?',
    body: `${camera.name} desliga e liga de novo. Leva cerca de 1 minuto, sem imagem e sem gravação nesse tempo. Fica registrado no histórico da câmera.`,
    label: 'Reiniciar câmera',
    async onConfirm() {
      try { await restartCamera(camera.id); toast(isDemo() ? 'Pedido de reinício enviado à câmera (simulação).' : 'Pedido de reinício enviado à câmera.', 'success'); }
      catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível reiniciar a câmera.', 'danger'); }
    }
  });
}

function useReference(camera: Camera) {
  const { confirm, toast } = useFeedback();
  const { useAsReference } = useHealthActions();
  return () => confirm({
    title: 'Usar a imagem atual como referência?',
    body: `A cena de agora vira a foto de referência de ${camera.name}. O teste de "posição alterada" passa a comparar com ela. Use só se a câmera estiver mostrando o que deveria.`,
    label: 'Usar como referência',
    async onConfirm() {
      try { await useAsReference(camera.id); toast('Foto de referência atualizada.', 'success'); }
      catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível trocar a foto de referência.', 'danger'); }
    }
  });
}

/** Dados de saúde da câmera (problemas, manutenção, chamados) e o contexto do "por que importa". */
function useCameraHealthState(camera: Camera) {
  const { data: problems } = useCollection('cameraProblems');
  const { data: maintenances } = useCollection('maintenances');
  const { data: tickets } = useCollection('tickets');
  const { data: perimeters } = useCollection('perimeters');
  const { data: companies } = useCollection('companies');
  const now = nowIso();
  const allOpen = problems.filter(p => !p.until);
  const open = allOpen.filter(p => p.cameraId === camera.id).sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
  const active = activeMaintenance(maintenances, camera.id, now);
  const overdue = active ? null : overdueMaintenance(maintenances, camera.id, now);
  const ctx: UrgencyContext = { nowIso: now, perimeters, companies, maintenances, open: allOpen };
  return { now, open, active, overdue: open.length ? overdue : null, tickets, ctx };
}

/** Quadro do topo da aba Saúde: faixa de manutenção e problema aberto, com as ações. */
export function HealthNow({ camera }: { camera: Camera }) {
  useHealthPolling(30_000);
  const { now, open, active, overdue, tickets, ctx } = useCameraHealthState(camera);
  const abilities = useHealthAbilities();
  const dialogs = useHealthDialogs();
  const { can } = useMyPermissions();
  const restartStream = useRestartStream(camera);
  const restartCamera = useRestartCamera(camera);
  const reference = useReference(camera);
  const maintain = abilities.maintain(camera);
  const canTicket = abilities.ticket(camera);
  const canRestart = can('cameras.manage') || maintain;
  const ticketOf = (p: CameraProblem) => (p.ticketId ? tickets.find(t => t.id === p.ticketId) : undefined);
  // Problemas sem chamado em andamento: é para eles que "Abrir chamado" serve.
  const withoutTicket = open.filter(p => { const t = ticketOf(p); return !t || t.status === 'resolved'; });
  const signal = open.some(p => signalChecks.has(p.check));
  const worst = open.find(p => p.severity === 'critical') ?? open.find(p => p.severity === 'warning') ?? open[0];
  const off = camera.checksOff?.length ?? 0;

  const actions = <>
    {canTicket && withoutTicket.length > 0 && <Button icon="send" variant="primary" onClick={() => dialogs.ticket([camera], withoutTicket)}>Abrir chamado</Button>}
    {maintain && !active && <Button icon="tool" onClick={() => dialogs.maintenance(camera)}>Pôr em manutenção</Button>}
    {signal && can('cameras.manage') && <Button icon="refresh" onClick={restartStream}>Reiniciar stream</Button>}
    {canRestart && signal && canRestartRemotely(camera) && <Button icon="power" onClick={restartCamera}>Reiniciar câmera</Button>}
  </>;

  return (
    <div className="hc-now">
      {active && <MaintenanceStrip m={active} camera={camera} canEnd={maintain} onEnd={() => dialogs.endMaintenance(active, camera.name)} />}
      {overdue && <MaintenanceStrip m={overdue} camera={camera} canEnd={maintain} overdue onEnd={() => dialogs.endMaintenance(overdue, camera.name)} />}
      {open.length ? (
        <section className={cx('card hc-problems', worst && `is-${active ? 'paused' : worst.severity}`)} aria-labelledby="hc-problems-title">
          <header className="hc-problems-head">
            <div>
              <h2 id="hc-problems-title">{open.length === 1 ? 'Problema agora' : `${open.length} problemas agora`}</h2>
              <p>{active ? 'Os avisos estão pausados pela manutenção.' : 'Detectado pelas verificações automáticas. Fecha sozinho quando a verificação passar.'}</p>
            </div>
            <div className="hc-actions">{actions}</div>
          </header>
          <ul className="hc-problem-list">
            {open.map(p => (
              <ProblemItem key={p.id} p={p} now={now} ctx={ctx} ticket={ticketOf(p)} paused={!!active}
                onReference={p.check === 'moved' && canRestart ? reference : undefined} />
            ))}
          </ul>
        </section>
      ) : (
        <section className="card hc-ok" aria-label="Situação da câmera">
          <span className="hc-ok-icon"><Icon name="checkCircle" size={20} /></span>
          <div className="hc-ok-text">
            <strong>{camera.status === 'online' ? 'Nenhum problema agora' : 'Nenhum problema aberto'}</strong>
            <span>As verificações automáticas passaram{off ? '' : ' (todas ligadas)'}.
              {off > 0 && <> <Link className="link" to="?aba=inteligencia">{off === 1 ? '1 verificação desligada' : `${off} verificações desligadas`}</Link> nesta câmera.</>}</span>
          </div>
          {maintain && !active && <div className="hc-actions"><Button icon="tool" onClick={() => dialogs.maintenance(camera)}>Pôr em manutenção</Button></div>}
        </section>
      )}
    </div>
  );
}

function MaintenanceStrip({ m, camera, overdue, canEnd, onEnd }: { m: Maintenance; camera: Camera; overdue?: boolean; canEnd: boolean; onEnd: () => void }) {
  const reason = maintenanceReasons[m.reason] ?? m.reason;
  return (
    <div className={cx('hc-maint', overdue && 'is-overdue')} role="status">
      <span className="hc-maint-icon"><Icon name={overdue ? 'alert' : 'tool'} size={18} /></span>
      <div className="hc-maint-text">
        <strong>{overdue ? `Manutenção vencida em ${shortWhen(m.until)}` : `Em manutenção até ${shortWhen(m.until)}`}</strong>
        <span>{reason}{m.note ? ` · ${m.note}` : ''}</span>
        <small>{overdue
          ? `A câmera continua com problema e os avisos voltaram. Posta por ${m.byName} em ${brDateTime(m.start)}.`
          : `Os avisos de ${camera.name} estão pausados até o prazo. Posta por ${m.byName} em ${brDateTime(m.start)}.`}</small>
      </div>
      {canEnd && <Button icon="check" onClick={onEnd}>Tirar da manutenção</Button>}
    </div>
  );
}

function ProblemItem({ p, now, ctx, ticket, paused, onReference }: {
  p: CameraProblem; now: string; ctx: UrgencyContext; ticket?: Ticket; paused: boolean; onReference?: () => void;
}) {
  const impact = problemImpact(p, ctx);
  const info = checkCatalog[p.check];
  return (
    <li className={cx('hc-problem', `is-${paused ? 'paused' : p.severity}`)}>
      <div className="hc-problem-top">
        <ProblemBadge check={p.check} severity={p.severity} muted={paused} />
        <span className="hc-since"><Icon name="clock" size={13} />desde {shortWhen(p.since)} · {agoText(p.since, now)}</span>
        <span className="hc-sev">{severityLabels[p.severity]}</span>
      </div>
      <p className="hc-detail"><strong>{info.label}.</strong> {p.detail}.</p>
      <p className="hc-why"><span>Por que importa</span>{impact.title}. {impact.detail}.</p>
      {ticket ? (
        <p className="hc-ticket">
          <Icon name="tool" size={14} />
          <span>Chamado <strong>#{ticket.number}</strong></span>
          <Badge tone={ticketTone[ticket.status]}>{ticketStatusLabels[ticket.status]}</Badge>
          <span className="hc-ticket-who">com {ticket.assignee.name} · aberto {shortWhen(ticket.openedAt)}</span>
        </p>
      ) : <p className="hc-ticket is-none"><Icon name="tool" size={14} /><span>Sem chamado aberto.</span></p>}
      {p.eventId && <p className="hc-ticket"><Icon name="bell" size={14} /><Link className="link" to={`/alertas/${encodeURIComponent(p.eventId)}`}>Ver a ocorrência aberta junto</Link></p>}
      {onReference && <div className="hc-problem-actions"><Button variant="ghost" icon="target" onClick={onReference}>Usar imagem atual como referência</Button>
        <small>Se a nova posição estiver certa, isso limpa o aviso.</small></div>}
    </li>
  );
}

/** Foto de referência do teste de "posição alterada". */
export function ReferenceCard({ camera }: { camera: Camera }) {
  const abilities = useHealthAbilities();
  const { can } = useMyPermissions();
  const reference = useReference(camera);
  const allowed = can('cameras.manage') || abilities.maintain(camera);
  const off = camera.checksOff?.some(x => x.check === 'moved');
  return (
    <Card title="Foto de referência">
      <p className="hc-ref-text">
        {camera.referenceAt
          ? <>Tirada em <strong>{brDateTime(camera.referenceAt)}</strong>.</>
          : <>Ainda não há foto de referência.</>}
        {' '}O teste de posição alterada compara a cena com ela{off ? ' (o teste está desligado nesta câmera)' : ''}.
      </p>
      {allowed
        ? <Button icon="target" onClick={reference}>Usar imagem atual como referência</Button>
        : <p className="muted small">Só quem cuida da câmera troca a foto de referência.</p>}
    </Card>
  );
}

/** Últimas ocorrências da câmera. */
export function RecentEvents({ camera, canRecordings }: { camera: Camera; canRecordings: boolean }) {
  const { data: events } = useVisibleEvents();
  const list = cameraEvents(events, camera.id).slice(0, 5);
  return (
    <Card title="Eventos recentes" action={canRecordings ? <Button to={link('/gravacoes', { camera: camera.id, date: todayIso() })} icon="film" variant="ghost">Consultar gravações</Button> : undefined}>
      {list.length ? (
        <div className="op-event-list">
          {list.map(event => (
            <Link key={event.id} className="op-event" to={'/alertas/' + encodeURIComponent(event.id)}>
              <span className="op-event-icon"><Icon name="bell" size={16} /></span>
              <span className="op-event-text"><strong>{event.title}</strong><small>{formatDate(event.date)} · {event.time}</small></span>
              <Icon name="chevronRight" size={16} />
            </Link>
          ))}
        </div>
      ) : <EmptyState title="Nenhum evento nesta câmera" description="As ocorrências desta câmera aparecem aqui." />}
    </Card>
  );
}
