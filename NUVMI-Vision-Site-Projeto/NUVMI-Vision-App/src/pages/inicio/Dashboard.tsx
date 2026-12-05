// Painel (/painel): a antiga primeira tela, com números, câmeras e eventos. Conversão de web/inicio.js e mobile/inicio.js da demonstração.
import { Link } from 'react-router';
import { api } from '../../api';
import { useCollection, useProfile } from '../../api/hooks';
import type { VmsEvent } from '../../api/types';
import { CameraTile } from '../../components/CameraTile';
import { Badge, Button, Card, EmptyState, Icon, PageHeader, Stat } from '../../components/ui';
import { useIsMobile } from '../../hooks/useQueryParams';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { useHiddenCameraIds, useVisibleEvents, withoutHidden } from '../../hooks/useVisibleEvents';
import { eventsForDay, latestEvents, stats } from '../../lib/core';
import { longDate, shortDateLabel, todayIso } from '../../lib/dates';
import { eventIcon, eventStatusLabel } from '../shared/events';

export function DashboardPage() {
  return useIsMobile() ? <MobileDashboard /> : <DesktopDashboard />;
}

function DesktopDashboard() {
  const { data: cameras } = useVisibleCameras();
  const { data: events } = useVisibleEvents();
  const perimeters = withoutHidden(useCollection('perimeters').data, useHiddenCameraIds());
  const { data: companies } = useCollection('companies');
  const today = todayIso();
  const daily = eventsForDay(events, today);
  const s = { ...stats(cameras, events), events: daily.length };
  const live = cameras.filter(x => x.status === 'online').slice(0, 4);
  const recent = latestEvents(events, 4);
  const problems = cameras.filter(x => x.status !== 'online');
  const hours = Array.from({ length: 12 }, (_, i) => daily.filter(x => parseInt(x.time, 10) === i + 8).length);
  const max = Math.max(...hours, 1);
  const demo = api.mode === 'mock';
  const infra = useInfraLink();
  const canAddCamera = useMyPermissions().can('cameras.manage');

  return <>
    <PageHeader title="Central de monitoramento" eyebrow="SUA OPERAÇÃO CONECTADA"
      description={`${longDate(today)} · Todas as unidades`}
      actions={<><Button to="/mapa" icon="map">Ver mapa</Button>{canAddCamera && <Button to="/cameras/nova" icon="plus" variant="primary">Adicionar câmera</Button>}</>} />

    <div className="stats-grid">
      <Stat label="Câmeras online" value={s.online} icon="camera"
        meta={<><span className="positive">{s.total - s.online === 0 ? 'Todas conectadas' : `${s.total - s.online} precisam de atenção`}</span><span> / {s.total} no total</span></>} />
      <Stat label="Eventos hoje" value={s.events} icon="activity" meta={<span>Imagens transformadas em informação</span>} />
      <Stat label="Alertas em aberto" value={s.open} icon="bell" tone="warning"
        meta={<><span className="negative">{events.filter(x => x.status !== 'resolved' && x.severity === 'critical').length} prioritário</span><span>para revisar</span></>} />
      <Stat label="Perímetros ativos" value={perimeters.filter(x => x.active).length} icon="shield"
        meta={<span>{perimeters.filter(x => x.active && x.mode === 'alarm').length} com alarme · {perimeters.length} configurados</span>} />
    </div>

    <div className="dashboard-main">
      <section className="card dash-monitor">
        <div className="card-header">
          <div className="dash-live-heading"><h2 className="card-title">Sua operação, em um olhar</h2>{demo ? <Badge tone="success">DEMO</Badge> : <Badge tone="success">AO VIVO</Badge>}</div>
          <Link className="link" to="/ao-vivo">Abrir monitoramento</Link>
        </div>
        <div className="card-body">
          <div className="monitor-grid">
            {live.length ? live.map((c, i) => <CameraTile key={c.id} camera={c} detection={demo && i === 0} />)
              : <EmptyState title="Nenhuma câmera online" description="Abra Câmeras para verificar as conexões." />}
          </div>
        </div>
      </section>
      <section className="card event-feed">
        <div className="card-header"><h2 className="card-title">Últimos eventos</h2><span className="count">{s.events}</span></div>
        <div className="card-body">
          {recent.length ? recent.map(x => <EventItem key={x.id} event={x} camera={cameras.find(c => c.id === x.cameraId)} />)
            : <EmptyState title="Tudo tranquilo" description="Nenhum evento registrado." />}
        </div>
        <Link to="/alertas" className="event-feed-footer">Ver todos os eventos</Link>
      </section>
    </div>

    <div className="dashboard-bottom">
      <Card title="Atividade da operação" action={<Link className="link" to="/alertas">Hoje · {shortDateLabel(today).split(', ')[1].toLowerCase()}</Link>}>
        <div className="chart-title-line"><strong>{s.events}</strong><span>eventos registrados hoje</span></div>
        <div className="activity-chart" role="img" aria-label="Eventos por hora, das 08h às 19h">
          {hours.map((n, i) => (
            <div key={i} className={`activity-bar ${n === max ? 'accent' : ''}`} style={{ height: `${Math.max(3, (n / max) * 93)}%` }} title={`${i + 8}h: ${n} eventos`}>
              <span className="sr-only">{i + 8}h: {n} eventos</span>
            </div>
          ))}
        </div>
        <div className="chart-axis"><span>08:00</span><span>10:00</span><span>12:00</span><span>14:00</span><span>16:00</span><span>19:00</span></div>
        <div className="health-list">
          <span><strong>{daily.filter(x => x.type === 'person' || x.type === 'face').length}</strong>Pessoas e faces</span>
          <span><strong>{daily.filter(x => x.type === 'plate' || x.type === 'vehicle').length}</strong>Veículos e placas</span>
          <span><strong>{daily.filter(x => x.type === 'object' || x.type === 'loss').length}</strong>Objetos</span>
        </div>
      </Card>
      <Card title="Câmeras que precisam de atenção" action={<Link className="link" to="/cameras">Ver câmeras</Link>}>
        {problems.length ? problems.map(c => (
          <Link key={c.id} className="attention-row" to={`/cameras/${c.id}`}>
            <div className="inline"><span><Icon name="camera" size={17} /></span><div><strong>{c.name}</strong><small>{c.unit}</small></div></div>
            <Badge tone={c.status === 'offline' ? 'neutral' : 'warning'}>{c.status === 'offline' ? 'Offline' : 'Com erro'}</Badge>
          </Link>
        )) : <EmptyState title="Todas conectadas" description="Nenhuma câmera precisa de atenção." />}
        <div className="divider" />
        <div className="metric-row"><span>Câmeras conectadas</span><strong>{s.availability}%</strong></div>
        <div className="progress"><span style={{ width: `${s.availability}%` }} /></div>
        <div className="health-list"><span><strong>{s.online}</strong>Online</span><span><strong>{s.offline}</strong>Offline</span><span><strong>{s.error}</strong>Com erro</span></div>
      </Card>
    </div>

    <div className="system-strip">
      <div className="inline"><Icon name="cloud" size={18} /><strong>{demo ? 'Seu ambiente de demonstração está pronto.' : 'Seu ambiente está conectado.'}</strong></div>
      <div className="system-bits"><span>{s.total} câmeras</span><span>{companies.length} unidades</span>{demo && <span>Dados de exemplo</span>}</div>
      {infra && <Link className="link" to={infra.to}>{infra.label}</Link>}
    </div>
  </>;
}

/** Servidores para a equipe NUVMI e o parceiro com servidor próprio; saúde das câmeras para o cliente. */
function useInfraLink() {
  const { can, tier } = useMyPermissions();
  if (tier === 'plataforma' || (tier === 'revenda' && can('server.view'))) return { to: '/servidores', label: 'Ver servidores de vídeo' };
  if (can('health.view')) return { to: '/saude', label: 'Ver saúde das câmeras' };
  return null;
}

function EventItem({ event: x, camera }: { event: VmsEvent; camera?: { name: string; unit: string } }) {
  return (
    <Link className="event-item" to={`/alertas/${x.id}`}>
      <span className={`event-icon ${x.severity}`}><Icon name={eventIcon(x.type)} size={18} /></span>
      <div>
        <h3>{x.title}</h3>
        <span className="event-time">{x.time}</span>
        <p>{camera?.name || 'Câmera indisponível'}<br />{camera?.unit || ''}</p>
        <Badge tone={x.severity === 'critical' ? 'danger' : x.severity === 'warning' ? 'warning' : 'neutral'}>{eventStatusLabel(x.status)}</Badge>
      </div>
    </Link>
  );
}

function MobileDashboard() {
  const { data: cameras } = useVisibleCameras();
  const { data: events } = useVisibleEvents();
  const { data: profile } = useProfile();
  const today = todayIso();
  const s = stats(cameras, events), daily = eventsForDay(events, today);
  const name = String(profile?.name || '').trim().split(/\s+/)[0] || 'bem-vindo';
  const priority = latestEvents(events.filter(x => x.status !== 'resolved' && x.severity === 'critical'), 1)[0]
    || latestEvents(events.filter(x => x.status !== 'resolved'), 1)[0];
  const priorityCamera = priority ? cameras.find(x => x.id === priority.cameraId) : null;
  const recent = latestEvents(events, 4), online = cameras.filter(x => x.status === 'online').slice(0, 3), attention = cameras.filter(x => x.status !== 'online');

  return <>
    <div className="m-home-heading">
      <div><span className="m-date-label">{shortDateLabel(today)} · SEU DIA</span><h1>Olá, {name}.</h1><p>Sua operação, sempre por perto.</p></div>
      {api.mode === 'mock' && <span className="m-demo-pill">DEMO</span>}
    </div>

    <section className="m-health" aria-label="Resumo das câmeras">
      <div className="m-health-label"><Icon name="video" size={18} /><span>Câmeras online</span></div>
      <div className="m-health-main">
        <div><strong className="m-health-value">{s.online}<span>/ {s.total}</span></strong><p>{s.total - s.online ? `${s.total - s.online} precisam de atenção` : 'Todas as câmeras estão conectadas'}</p></div>
        <div className="m-health-ring">
          <svg viewBox="0 0 68 68" role="img" aria-label={`${s.availability}% das câmeras online`}>
            <circle cx="34" cy="34" r="29" fill="none" stroke="#ffffff26" strokeWidth="4" />
            <circle cx="34" cy="34" r="29" fill="none" stroke="#80f0ca" strokeWidth="4" pathLength={100} strokeDasharray={`${s.availability} 100`} strokeLinecap="round" />
          </svg>
          <span aria-hidden="true">{s.availability}%</span>
        </div>
      </div>
      <div className="m-health-foot"><Link to="/cameras"><Icon name="building" size={14} />Todas as unidades</Link><Link to="/ao-vivo">Abrir câmeras <Icon name="video" size={14} /></Link></div>
    </section>
    <div className="m-mini-stats">
      <Link to="/alertas" className="m-mini-stat"><Icon name="activity" size={22} /><span><strong>{daily.length}</strong><small>Eventos hoje</small></span></Link>
      <Link to="/alertas?status=open" className="m-mini-stat"><Icon name="bell" size={22} /><span><strong>{s.open}</strong><small>Em aberto</small></span></Link>
    </div>

    {priority && (
      <Link className="m-priority" to={`/alertas/${priority.id}`}>
        <span className="m-priority-icon"><Icon name="alert" size={21} /></span>
        <span className="m-priority-copy">
          <small>{priority.severity === 'critical' ? 'Sua atenção agora' : 'Para acompanhar'}</small>
          <strong>{priority.title}</strong>
          <p>{priorityCamera?.name || 'Câmera indisponível'} · {priority.time}</p>
        </span>
        <Icon name="chevronRight" size={18} />
      </Link>
    )}

    <section className="m-home-block">
      <div className="m-block-heading"><h2>Câmeras em destaque</h2><Link to="/cameras">Ver todas</Link></div>
      {online.length ? <>
        <div className="m-camera-rail" aria-label="Câmeras em destaque; deslize para explorar">{online.map(c => <CameraTile key={c.id} camera={c} />)}</div>
        {online.length > 1 && <p className="m-swipe-hint">Deslize para ver mais câmeras</p>}
      </> : <EmptyState title="Nenhuma câmera online" description="Abra o inventário para acompanhar as conexões." action={<Button to="/cameras">Ver câmeras</Button>} />}
    </section>

    <nav className="m-quick-grid" aria-label="Atalhos da operação">
      <Link to="/mosaicos"><Icon name="layout" size={23} />Mosaicos</Link>
      <Link to="/mapa"><Icon name="map" size={23} />Mapa</Link>
      <Link to="/perimetros"><Icon name="route" size={23} />Perímetros</Link>
    </nav>

    <section className="m-home-block">
      <div className="m-block-heading"><h2>Últimos eventos</h2><Link to="/alertas">Ver todos</Link></div>
      {recent.length ? (
        <div className="m-event-list">
          {recent.map(event => {
            const camera = cameras.find(c => c.id === event.cameraId);
            return (
              <Link key={event.id} className="m-event-row" to={`/alertas/${event.id}`}>
                <span className={`m-event-icon ${event.severity}`}><Icon name={eventIcon(event.type)} size={18} /></span>
                <div>
                  <h3>{event.title}<time>{event.time}</time></h3>
                  <p>{camera?.name || 'Câmera indisponível'}<br />{camera?.unit || ''}</p>
                  <Badge tone={event.status === 'resolved' ? 'neutral' : event.severity === 'critical' ? 'danger' : 'warning'}>{eventStatusLabel(event.status)}</Badge>
                </div>
              </Link>
            );
          })}
        </div>
      ) : <EmptyState title="Tudo tranquilo" description="Os novos eventos aparecerão aqui." />}
    </section>

    {attention.length > 0 && (
      <section className="m-home-block">
        <div className="m-block-heading"><h2>Precisa de atenção</h2><Link to="/cameras">Ver câmeras</Link></div>
        <div className="m-attention-list">
          {attention.map(c => (
            <Link key={c.id} to={`/cameras/${c.id}`}><Icon name="camera" size={21} /><div><strong>{c.name}</strong><small>{c.unit}</small></div>
              <Badge tone={c.status === 'error' ? 'warning' : 'neutral'}>{c.status === 'error' ? 'Com erro' : 'Offline'}</Badge></Link>
          ))}
        </div>
      </section>
    )}
  </>;
}
