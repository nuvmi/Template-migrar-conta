// Gravações (/gravacoes). Conversão de recordingsPage/mountRecordings em web/operacao.js e mobile/operacao.js.
// O vídeo vem de usePlaybackSource (api.video.playback) a partir do horário escolhido na linha do tempo.
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { usePlaybackSource, useCollection } from '../../api/hooks';
import type { Camera, VmsEvent } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { VideoNotice, VideoSurface, type PlayerState } from '../../components/VideoPlayer';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { downloadText } from '../../lib/core';
import { todayIso } from '../../lib/dates';
import { NoAccess, SelectQuery, SimulationNote, cameraEvents, cameraPath, formatDate, isDemo, pad2 } from './shared';

const DAY_SECONDS = 86400;
const FIRST_DEMO_DATE = '2026-11-25';
const DEMO_CLIPS: Array<[number, number]> = [[0, 7950], [10020, 21000], [21900, 34200], [34800, 49740], [49950, 68100], [69000, DAY_SECONDS]];
const DEMO_TIMESTAMP = '01/12/2026 15:42:08';

function parseTime(str: string | null | undefined) {
  const parts = /^(\d{2}):([0-5]\d)(?::([0-5]\d))?$/.exec(str || '');
  if (!parts || Number(parts[1]) > 23) return null;
  return Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3] || 0);
}

function clock(seconds: number, showSeconds = true) {
  const hhmm = pad2(Math.floor(seconds / 3600)) + ':' + pad2(Math.floor(seconds % 3600 / 60));
  return showSeconds ? hhmm + ':' + pad2(seconds % 60) : hhmm;
}

function recordingsDate(value: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return today;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? today : value;
}

/**
 * Trechos gravados do dia. Ainda não há índice de gravações no contrato da API,
 * então os trechos seguem o índice de exemplo da demonstração.
 */
function recordingClips(camera: Camera | null | undefined, date: string, today: string): Array<[number, number]> {
  if (!camera?.recording || date > today || (isDemo() && date < FIRST_DEMO_DATE)) return [];
  const age = Math.round((Date.parse(today) - Date.parse(date)) / 86400000);
  if (age >= Number(camera.retention)) return [];
  if (date === today) return DEMO_CLIPS;
  const offset = ((Number(camera.scene) + age) % 5) * 60;
  return DEMO_CLIPS.map(([start, end]) => [start ? start + offset : start, end === DAY_SECONDS ? end : end - offset]);
}

/** Horário de Brasília. */
const isoAt = (date: string, seconds: number) => `${date}T${clock(seconds)}-03:00`;

export function GravacoesPage() {
  const { data: cameras, isLoading, isHidden } = useVisibleCameras();
  const { data: allEvents } = useCollection('events');
  const today = todayIso();
  const cameraParam = useQueryParam('camera'), cameraIdParam = useQueryParam('cameraId');
  const dateParam = useQueryParam('date'), timeParam = useQueryParam('time');
  const requested = cameraParam || cameraIdParam;
  const camera = cameras.find(c => c.id === requested) || (!requested ? cameras.find(c => c.recording) || cameras[0] : null);
  const date = recordingsDate(dateParam, today);
  const events = camera ? cameraEvents(allEvents, camera.id).filter(event => event.date === date && parseTime(event.time) !== null) : [];
  const clips = recordingClips(camera, date, today);
  const start = parseTime(timeParam) ?? (events.length ? parseTime(events[0].time)! : clips[0]?.[0] ?? 0);
  if (isHidden(requested)) return <div className="section-stack"><NoAccess to="/gravacoes" label="Voltar às gravações" /></div>;
  if (isLoading) return <Loading />;
  return <Recordings key={`${camera?.id}|${date}|${start}`} cameras={cameras} camera={camera || null} date={date} events={events} clips={clips} start={start} />;
}

function Recordings({ cameras, camera, date, events, clips, start }: {
  cameras: Camera[]; camera: Camera | null; date: string; events: VmsEvent[]; clips: Array<[number, number]>; start: number;
}) {
  const mobile = useIsMobile();
  const demo = isDemo();
  const { toast } = useFeedback();
  const setQuery = useSetQuery();
  const [position, setPosition] = useState(start);
  const [base, setBase] = useState(start);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [timeDraft, setTimeDraft] = useState<string | null>(null);
  const [player, setPlayer] = useState<{ state: PlayerState; message?: string }>({ state: 'connecting' });
  const visible = clips.some(([first, end]) => first <= position && position < end);
  const { data: source } = usePlaybackSource(camera && visible ? camera.id : undefined, isoAt(date, base));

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

  const changeDay = (step: number) => {
    const d = new Date(date + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + step);
    setQuery({ date: d.toISOString().slice(0, 10), time: '' });
  };

  const exportCsv = () => {
    if (!camera || !clips.length) return;
    const csvCell = (text: string) => '"' + (/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replace(/"/g, '""') + '"';
    const rows = clips.map(([first, end]) => [camera.name, date, clock(first), clock(end), demo ? 'simulado' : 'gravado'].map(csvCell).join(','));
    downloadText('indice-gravacoes-' + date + '.csv', '﻿câmera,data,início,fim,origem\r\n' + rows.join('\r\n'), 'text/csv');
    toast(demo ? 'Índice de demonstração exportado.' : 'Índice de gravações exportado.', 'success');
  };

  const cameraOptions = [{ value: '', label: 'Escolha uma câmera' }, ...cameras.map(c => ({ value: c.id, label: c.name }))];
  const percent = (time: number) => (100 * time / DAY_SECONDS).toFixed(4) + '%';
  const streamProblem = !demo && (source?.kind === 'unavailable' ? source.reason : player.state === 'error' ? player.message : null);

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

  const eventMarkers = events.map(event => {
    const time = parseTime(event.time)!;
    return mobile
      ? <button key={event.id} type="button" className="op-time-marker" onClick={() => seek(time)} title={event.title + ' · ' + event.time} aria-label={'Ir para ' + event.time + ' · ' + event.title}>
        <Icon name="bell" size={15} /><span className="mono">{event.time}</span></button>
      : <button key={event.id} type="button" className="op-time-marker" style={{ left: percent(time) }} onClick={() => seek(time)} title={event.title + ' · ' + event.time} aria-label={'Ir para ' + event.time + ' · ' + event.title} />;
  });

  return (
    <div className="section-stack" id="op-recordings">
      <PageHeader title="Gravações" description="Consulte trechos e eventos por câmera, data e horário."
        actions={clips.length ? <Button icon="download" variant="secondary" onClick={exportCsv}>Exportar índice CSV</Button> : undefined} />
      <div className="op-recording-layout">
        <div className="section-stack">
          <Card title={demo ? 'Reprodução demonstrativa' : 'Reprodução'} className="op-recording-card"
            action={camera ? <Button to={cameraPath(camera.id)} variant="ghost" icon="arrowUpRight">Ver câmera</Button> : undefined}>
            <div className="op-recording-filters">
              <SelectQuery queryKey="camera" label="Câmera" entries={cameraOptions} value={camera?.id || ''} />
              <label className="op-filter"><span>Data</span>
                <input className="field-control" aria-label="Data das gravações" type="date" value={date} id="op-recordings-date"
                  onChange={e => setQuery({ date: e.target.value, time: '' })} /></label>
              <div className="op-day-navigation" aria-label="Navegar entre dias">
                <button type="button" className="op-toggle" onClick={() => changeDay(-1)} aria-label="Dia anterior" title="Dia anterior"><Icon name="chevronLeft" size={18} />{mobile && 'Dia anterior'}</button>
                <button type="button" className="op-toggle" onClick={() => changeDay(1)} aria-label="Próximo dia" title="Próximo dia">{mobile && 'Próximo dia'}<Icon name="chevronRight" size={18} /></button>
              </div>
            </div>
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
          <Card title="Linha do tempo" action={<Badge>{formatDate(date)}</Badge>} className="op-timeline-card">
            {mobile && <>
              <label className="op-filter op-time-field"><span>Ir para horário</span>
                <input className="field-control" type="time" id="op-recordings-time" step={1} disabled={!camera} value={timeDraft ?? clock(position)}
                  onFocus={() => setTimeDraft(clock(position))} onBlur={() => setTimeDraft(null)}
                  onChange={e => {
                    setTimeDraft(e.target.value);
                    const seconds = parseTime(e.target.value);
                    if (seconds !== null) { setPlaying(false); seek(seconds); }
                  }} /></label>
              <p className="op-timeline-help">Arraste a linha ou informe o horário acima.</p>
            </>}
            <div className="op-time-ticks mono" aria-hidden="true">{[0, 3, 6, 9, 12, 15, 18, 21, 24].map(h => <span key={h}>{pad2(h)}:00</span>)}</div>
            <div className="op-time-track">
              <div className="op-time-rail" aria-hidden="true">
                {clips.map(([first, end]) => <span key={first} className="op-time-clip" style={{ left: percent(first), width: percent(end - first) }} />)}
              </div>
              <input className="op-time-input" type="range" min={0} max={DAY_SECONDS - 1} step={1} value={position} id="op-recordings-range"
                aria-label="Horário da gravação" aria-valuetext={clock(position)} disabled={!camera} onChange={e => seek(e.target.valueAsNumber)} />
              <i className="op-time-cursor" aria-hidden="true" style={{ left: (100 * position / (DAY_SECONDS - 1)) + '%' }} />
              {mobile
                ? events.map(event => <i key={event.id} className="op-time-event-dot" aria-hidden="true" style={{ left: percent(parseTime(event.time)!) }} />)
                : eventMarkers}
            </div>
            <div className="op-time-legend"><span><i /> {demo ? 'Segmento simulado' : 'Segmento gravado'}</span><span><i /> Sem cobertura</span><span><i /> Evento</span></div>
            {mobile && eventMarkers.length > 0 && <div className="op-time-events" role="group" aria-label="Ir para um evento">{eventMarkers}</div>}
          </Card>
        </div>
        <aside className="section-stack">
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
        </aside>
      </div>
    </div>
  );
}
