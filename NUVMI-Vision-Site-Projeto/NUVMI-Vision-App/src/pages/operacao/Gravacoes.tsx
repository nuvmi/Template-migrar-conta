// Gravações (/gravacoes). Conversão de recordingsPage/mountRecordings em web/operacao.js e mobile/operacao.js.
// O vídeo vem de usePlaybackSource (api.video.playback) a partir do horário escolhido na linha do tempo.
// Passo 2: corte direto na tela (alças na linha do tempo, "Marcar início/fim", painel "Novo corte" e "Meus cortes").
// Abertura a partir de uma ocorrência: ?camera=<id>&date=AAAA-MM-DD&time=HH:MM(:SS)&event=<evtId> já marca 30 s antes e depois.
// Passo 8 (busca): ?ate=HH:MM(:SS)&corte=1 marca o trecho de time até ate e leva ao painel "Novo corte" já preenchido.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { usePlaybackSource, useCollection, useWatchTracking } from '../../api/hooks';
import type { Camera, VmsEvent } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { VideoNotice, VideoSurface, type PlayerState } from '../../components/VideoPlayer';
import { WherePicker } from '../../components/WherePicker';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { downloadText } from '../../lib/core';
import { todayIso } from '../../lib/dates';
import { ClipPanel } from './recordings/ClipPanel';
import { DayShortcuts } from './recordings/DayShortcuts';
import { MyClips } from './recordings/MyClips';
import { Timeline, type Selection } from './recordings/Timeline';
import { DAY_SECONDS, LAST_SECOND, addDays, clampSecond, clock, isoAt, parseTime, recordingClips, recordingsDate, type Segment } from './recordings/time';
import { NoAccess, SimulationNote, cameraEvents, cameraPath, formatDate, isDemo } from './shared';

const DEMO_TIMESTAMP = '01/12/2026 15:42:08';
/** Margem do trecho aberto a partir de uma ocorrência (antes e depois). */
const EVENT_MARGIN = 30;

export function GravacoesPage() {
  const { data: cameras, isLoading, isHidden } = useVisibleCameras();
  const { data: allEvents } = useCollection('events');
  const today = todayIso();
  const cameraParam = useQueryParam('camera'), cameraIdParam = useQueryParam('cameraId');
  const dateParam = useQueryParam('date'), timeParam = useQueryParam('time'), eventParam = useQueryParam('event');
  const untilParam = useQueryParam('ate'), cutParam = useQueryParam('corte') === '1';
  const linked = eventParam ? allEvents.find(e => e.id === eventParam) ?? null : null;
  const requested = cameraParam || cameraIdParam || linked?.cameraId || '';
  const camera = cameras.find(c => c.id === requested) || (!requested ? cameras.find(c => c.recording) || cameras[0] : null);
  const date = recordingsDate(dateParam || linked?.date || '', today);
  const events = camera ? cameraEvents(allEvents, camera.id).filter(event => event.date === date && parseTime(event.time) !== null) : [];
  const clips = recordingClips(camera, date, today);
  const eventLinked = linked && camera && linked.cameraId === camera.id && linked.date === date ? linked : null;
  const eventTime = eventLinked ? parseTime(timeParam) ?? parseTime(eventLinked.time) : null;
  const start = eventTime !== null
    ? clampSecond(eventTime - EVENT_MARGIN)
    : parseTime(timeParam) ?? (events.length ? parseTime(events[0].time)! : clips[0]?.[0] ?? 0);
  // Trecho pedido pelo endereço (busca nas gravações): de time até ate, na mesma câmera e data.
  const until = eventTime === null ? parseTime(untilParam) : null;
  const askedCut = until !== null && until > start ? { start, end: until } : null;
  const selection: Selection = eventTime !== null
    ? { start: clampSecond(eventTime - EVENT_MARGIN), end: Math.max(clampSecond(eventTime + EVENT_MARGIN), clampSecond(eventTime - EVENT_MARGIN) + 1) }
    : askedCut ?? { start: Math.min(start, LAST_SECOND - 1), end: Math.min(LAST_SECOND, Math.max(start + 60, Math.min(start, LAST_SECOND - 1) + 1)) };
  if (isHidden(requested)) return <div className="section-stack"><NoAccess to="/gravacoes" label="Voltar às gravações" /></div>;
  if (isLoading) return <Loading />;
  return <Recordings key={`${camera?.id}|${date}|${start}|${eventLinked?.id ?? ''}|${askedCut?.end ?? ''}`} cameras={cameras} camera={camera || null} date={date} today={today}
    events={events} clips={clips} start={start} initialSelection={selection} eventId={eventLinked?.id ?? null} openCut={cutParam && !!askedCut} />;
}

function Recordings({ cameras, camera, date, today, events, clips, start, initialSelection, eventId, openCut }: {
  cameras: Camera[]; camera: Camera | null; date: string; today: string; events: VmsEvent[]; clips: Segment[]; start: number;
  initialSelection: Selection; eventId: string | null; openCut?: boolean;
}) {
  const mobile = useIsMobile();
  const demo = isDemo();
  const { toast } = useFeedback();
  const { can } = useMyPermissions();
  const canCut = can('recordings.export');
  const setQuery = useSetQuery();
  const [position, setPosition] = useState(start);
  const [base, setBase] = useState(start);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [selection, setSelection] = useState(initialSelection);
  const [player, setPlayer] = useState<{ state: PlayerState; message?: string }>({ state: 'connecting' });
  const visible = clips.some(([first, end]) => first <= position && position < end);
  const { data: source } = usePlaybackSource(camera && visible ? camera.id : undefined, isoAt(date, base));
  // Registro de atividades: assistir a gravação vira UM registro com o período visto.
  useWatchTracking(camera?.id, 'recording', playing && visible, isoAt(date, position));

  const seek = (seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    const next = Math.max(0, Math.min(DAY_SECONDS - 1, Math.round(seconds)));
    setPosition(next);
    setBase(next);
  };

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      setPosition(p => {
        const next = Math.min(DAY_SECONDS - 1, p + speed);
        if (next >= DAY_SECONDS - 1) setPlaying(false);
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [playing, speed]);

  const toggle = () => {
    if (!clips.length) return;
    if (playing) { setPlaying(false); return; }
    if (position >= DAY_SECONDS - 1) seek(0);
    setPlaying(true);
  };

  // corte=1: leva ao painel "Novo corte" (já com o trecho marcado) e realça por alguns segundos.
  const cutRef = useRef<HTMLDivElement>(null);
  const [cutFocus, setCutFocus] = useState(!!openCut);
  useEffect(() => {
    if (!openCut) return;
    const frame = requestAnimationFrame(() => cutRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    const timer = setTimeout(() => setCutFocus(false), 4000);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [openCut]);

  const pickDay = (day: string) => setQuery({ date: day, time: '', event: '', ate: '', corte: '' });

  const exportCsv = () => {
    if (!camera || !clips.length) return;
    const csvCell = (text: string) => '"' + (/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replace(/"/g, '""') + '"';
    const rows = clips.map(([first, end]) => [camera.name, date, clock(first), clock(end), demo ? 'simulado' : 'gravado'].map(csvCell).join(','));
    downloadText('indice-gravacoes-' + date + '.csv', '﻿câmera,data,início,fim,origem\r\n' + rows.join('\r\n'), 'text/csv');
    toast(demo ? 'Índice de demonstração exportado.' : 'Índice de gravações exportado.', 'success');
  };

  const streamProblem = !demo && (source?.kind === 'unavailable' ? source.reason : player.state === 'error' ? player.message : null);
  // Outras câmeras do mesmo ponto (Passo 9: pelo pointId; sem ele, pelo texto antigo do ponto).
  const siblings = camera && (camera.pointId || camera.point)
    ? cameras.filter(c => c.id !== camera.id && (camera.pointId ? c.pointId === camera.pointId : c.point === camera.point) && (c.companyId ?? null) === (camera.companyId ?? null) && c.status !== 'draft')
    : [];
  const timelineEvents = events.map(e => ({ id: e.id, title: e.title, time: e.time, seconds: parseTime(e.time)! }));

  const stage = camera ? (
    <div className="op-recording-stage">
      <div hidden={!visible}>
        <div className="camera-tile">
          <div className="camera-frame">
            {visible && <VideoSurface source={source} label={camera.name} onStateChange={(state, message) => setPlayer({ state, message })} />}
            <div className="camera-top"><span className="camera-live"><span />{demo ? 'Gravação · exemplo' : 'Gravação'}</span><span className="camera-resolution">HD</span></div>
            {streamProblem && <VideoNotice icon="film" title="Sem vídeo" detail={String(streamProblem)} />}
            <div className="camera-bottom"><span className="mono">{demo ? DEMO_TIMESTAMP : `${formatDate(date)} ${clock(position)}`}</span><Icon name="maximize" size={15} /></div>
            {demo && <span className="camera-demo-label">CENA ILUSTRATIVA</span>}
          </div>
          <div className="camera-meta"><div><strong>{camera.name}</strong><span>{camera.unit}</span></div><Icon name="more" size={18} /></div>
        </div>
      </div>
      <div className="op-recording-gap" hidden={visible}>
        <Icon name="film" size={35} />
        <strong>{clips.length ? 'Sem imagem neste horário' : 'Sem gravações'}</strong>
        <small>{clips.length ? 'Selecione um trecho disponível na linha do tempo.' : 'Escolha outra câmera ou data.'}</small>
      </div>
      {demo && <span className="op-recording-label mono">SIMULAÇÃO</span>}
    </div>
  ) : (
    <div className="op-recording-gap"><Icon name="film" size={35} /><strong>Selecione uma câmera</strong><small>A linha do tempo é carregada para a câmera escolhida.</small></div>
  );

  const playerCard = (
    <Card title={demo ? 'Reprodução demonstrativa' : 'Reprodução'} className="op-recording-card"
      action={camera ? <Button to={cameraPath(camera.id)} variant="ghost" icon="arrowUpRight">Ver câmera</Button> : undefined}>
      <div className="op-recording-filters">
        <div className="op-filter og-where-full"><span>Câmera</span>
          <WherePicker cameras={cameras} value={camera ? [camera.id] : []} single required label="Câmera" allLabel="Escolha uma câmera"
            onChange={ids => { const id = ids[ids.length - 1]; if (id) setQuery({ camera: id, cameraId: '', time: '', event: '', ate: '', corte: '' }); }} />
        </div>
        <label className="op-filter"><span>Data</span>
          <input className="field-control" aria-label="Data das gravações" type="date" value={date} id="op-recordings-date" max={today}
            onChange={e => setQuery({ date: e.target.value, time: '', event: '' })} /></label>
        <div className="op-day-navigation" aria-label="Navegar entre dias">
          <button type="button" className="op-toggle" onClick={() => pickDay(addDays(date, -1))} aria-label="Dia anterior" title="Dia anterior"><Icon name="chevronLeft" size={18} />{mobile && 'Dia anterior'}</button>
          <button type="button" className="op-toggle" onClick={() => pickDay(addDays(date, 1))} aria-label="Próximo dia" title="Próximo dia">{mobile && 'Próximo dia'}<Icon name="chevronRight" size={18} /></button>
        </div>
      </div>
      <DayShortcuts camera={camera} date={date} today={today} onPick={pickDay} />
      {stage}
      <div className="op-transport">
        <div className="op-transport-buttons">
          <Button variant="ghost" disabled={!camera} onClick={() => seek(position - 30)}>−30 s</Button>
          <button type="button" className="op-play" onClick={toggle} aria-label={playing ? 'Pausar' : 'Reproduzir'} title={playing ? 'Pausar' : 'Reproduzir'} aria-pressed={playing} disabled={!clips.length}>
            <span hidden={playing}><Icon name="play" size={20} /></span><span hidden={!playing}><Icon name="pause" size={20} /></span>
          </button>
          <Button variant="ghost" disabled={!camera} onClick={() => seek(position + 30)}>+30 s</Button>
        </div>
        <time className="mono op-playback-time">{clock(position)}</time>
        <label className="op-speed"><span>Velocidade</span>
          <select className="field-control" id="op-recordings-speed" disabled={!clips.length} value={speed} onChange={e => setSpeed(Number(e.target.value))}>
            {[1, 2, 4].map(s => <option key={s} value={s}>{s}×</option>)}
          </select></label>
      </div>
      <SimulationNote>{demo ? 'A reprodução percorre o índice de exemplo e exibe uma cena estática. Horário de Brasília.' : 'Horário de Brasília.'}</SimulationNote>
    </Card>
  );

  const timeline = <Timeline date={date} position={position} onSeek={s => { seek(s); }} clips={clips} events={timelineEvents}
    selection={selection} onSelection={setSelection} canCut={canCut && !!camera} mobile={mobile} disabled={!camera} />;

  const clipPanel = camera
    ? <div ref={cutRef} className={cutFocus ? 'bu-cut-focus' : undefined}><ClipPanel camera={camera} date={date} selection={selection} onSelection={setSelection} segments={clips} events={events} siblings={siblings} initialEventId={eventId} /></div>
    : null;
  const myClips = canCut && camera ? <MyClips cameraId={camera.id} /> : null;

  const eventsCard = (
    <Card title="Eventos no período" action={<Badge>{String(events.length)}</Badge>}>
      {events.length ? (
        <div className="op-event-list">
          {events.map(event => (
            <div key={event.id} className="op-event op-recording-event">
              <button type="button" className="op-event-seek" onClick={() => seek(parseTime(event.time)!)} aria-label={'Ir para ' + event.time + ' · ' + event.title}>
                <span className="op-event-icon"><Icon name="bell" size={16} /></span>
                <span className="op-event-text"><strong>{event.title}</strong><small className="mono">{event.time}</small></span>
              </button>
              <Link className="op-event-details" to={'/alertas/' + encodeURIComponent(event.id)} aria-label={'Detalhes de ' + event.title}><Icon name="arrowUpRight" size={17} /></Link>
            </div>
          ))}
        </div>
      ) : <EmptyState title="Nenhum evento no período" description="Escolha uma câmera com eventos na data selecionada." />}
    </Card>
  );

  const segmentsCard = (
    <Card title="Trechos disponíveis" action={<Badge>{String(clips.length)}</Badge>}>
      {clips.length ? (
        <div className="op-clip-list">
          {clips.map(([first, end]) => (
            <button key={first} type="button" onClick={() => seek(first)}>
              <Icon name="play" size={15} /><span className="mono">{clock(first, false)} — {clock(end, false)}</span><Icon name="chevronRight" size={14} />
            </button>
          ))}
        </div>
      ) : <EmptyState title="Sem gravações" description={demo ? 'Os trechos de referência são exibidos para câmeras com gravação ativa e datas disponíveis.' : 'Nenhum trecho gravado para esta câmera e data.'} />}
    </Card>
  );

  const actions: ReactNode[] = [];
  if (can('search.description')) actions.push(<Button key="search" to={camera ? `/busca?camera=${encodeURIComponent(camera.id)}` : '/busca'} icon="search" variant="ghost">Buscar por descrição</Button>);
  if (canCut) actions.push(<Button key="files" to="/gravacoes/cortes" icon="folder" variant="secondary">Cortes e timelapses</Button>);
  if (clips.length) actions.push(<Button key="csv" icon="download" variant="secondary" onClick={exportCsv}>Exportar índice CSV</Button>);

  return (
    <div className="section-stack" id="op-recordings">
      <PageHeader title="Gravações" description={canCut ? 'Consulte trechos e eventos por câmera, data e horário. Marque um trecho para gerar um corte.' : 'Consulte trechos e eventos por câmera, data e horário.'}
        actions={actions.length ? <>{actions}</> : undefined} />
      {mobile ? (
        <div className="section-stack gv-stack">
          {playerCard}{timeline}{clipPanel}{myClips}{eventsCard}{segmentsCard}
        </div>
      ) : (
        <div className="op-recording-layout gv-layout">
          <div className="section-stack">{playerCard}{timeline}{myClips}</div>
          <aside className="section-stack">{clipPanel}{eventsCard}{segmentsCard}</aside>
        </div>
      )}
    </div>
  );
}
