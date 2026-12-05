// Linha do tempo da tela Gravações: zoom (24 h, 1 h, 30 min, 5 min) centrado no cursor, trechos gravados,
// eventos e, para quem pode cortar, as duas alças do trecho (mouse, toque e teclado).
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Badge, Button, Card, Icon } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { TIMELINE_ZOOMS } from '../../../lib/clips';
import { formatDate, isDemo } from '../shared';
import { DAY_SECONDS, LAST_SECOND, clampSecond, clock, parseTime, tickStep, windowStart, type Segment } from './time';

export interface Selection { start: number; end: number }
export interface TimelineEvent { id: string; title: string; time: string; seconds: number }

const DEFAULT_LENGTH = 60;

export function Timeline({ date, position, onSeek, clips, events, selection, onSelection, canCut, mobile, disabled }: {
  date: string; position: number; onSeek: (seconds: number) => void; clips: Segment[]; events: TimelineEvent[];
  selection: Selection; onSelection: (next: Selection) => void; canCut: boolean; mobile: boolean; disabled: boolean;
}) {
  const [zoom, setZoom] = useState(DAY_SECONDS);
  const [anchor, setAnchor] = useState(position);
  const [seen, setSeen] = useState(position);
  const [timeDraft, setTimeDraft] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<'start' | 'end' | null>(null);

  let viewStart = windowStart(anchor, zoom);
  // O cursor saiu da janela (reprodução, −30 s / +30 s, evento): a janela volta a ficar centrada nele.
  if (seen !== position) {
    setSeen(position);
    if (position < viewStart || position >= viewStart + zoom) { setAnchor(position); viewStart = windowStart(position, zoom); }
  }
  const viewEnd = viewStart + zoom;
  const ratio = (t: number) => (t - viewStart) / zoom;
  const pct = (t: number) => (100 * Math.max(0, Math.min(1, ratio(t)))).toFixed(4) + '%';

  const changeZoom = (value: number) => { setZoom(value); setAnchor(position); };
  const pan = (step: number) => setAnchor(windowStart(viewStart + zoom / 2 + step * zoom / 2, zoom) + zoom / 2);

  const secondsAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || !rect.width) return viewStart;
    return clampSecond(viewStart + Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * zoom);
  };

  const move = (which: 'start' | 'end', seconds: number) => {
    const s = clampSecond(seconds);
    if (which === 'start') onSelection({ start: Math.min(s, selection.end - 1), end: selection.end });
    else onSelection({ start: selection.start, end: Math.max(s, selection.start + 1) });
  };

  const markStart = () => {
    const start = Math.min(position, LAST_SECOND - 1);
    onSelection({ start, end: selection.end > start ? selection.end : Math.min(LAST_SECOND, start + DEFAULT_LENGTH) });
  };
  const markEnd = () => {
    const end = Math.max(position, 1);
    onSelection({ start: selection.start < end ? selection.start : Math.max(0, end - DEFAULT_LENGTH), end });
  };

  const handle = (which: 'start' | 'end') => {
    const value = selection[which];
    const out = value < viewStart || value > viewEnd;
    const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
      const step = e.shiftKey ? 10 : 1;
      const keys: Record<string, number | undefined> = {
        ArrowLeft: value - step, ArrowDown: value - step, ArrowRight: value + step, ArrowUp: value + step,
        PageDown: value - 60, PageUp: value + 60,
        Home: which === 'start' ? 0 : selection.start + 1, End: which === 'start' ? selection.end - 1 : LAST_SECOND
      };
      const next = keys[e.key];
      if (next === undefined) return;
      e.preventDefault();
      move(which, next);
    };
    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
      e.preventDefault(); e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      e.currentTarget.focus();
      dragging.current = which;
    };
    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => { if (dragging.current === which) move(which, secondsAt(e.clientX)); };
    const stop = () => { dragging.current = null; };
    const label = which === 'start' ? 'Início do corte' : 'Fim do corte';
    return (
      <div role="slider" tabIndex={0} className={cx('gv-handle', 'gv-handle-' + which, out && 'out')} style={{ left: pct(value) }}
        aria-label={label} aria-valuemin={0} aria-valuemax={LAST_SECOND} aria-valuenow={value} aria-valuetext={clock(value)}
        title={`${label}: ${clock(value)} · arraste ou use as setas`}
        onKeyDown={onKeyDown} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}>
        <span />
      </div>
    );
  };

  const step = tickStep(zoom);
  const ticks: number[] = [];
  for (let t = Math.ceil(viewStart / step) * step; t <= viewEnd; t += step) ticks.push(t);

  const visibleEvents = events.filter(e => e.seconds >= viewStart && e.seconds < viewEnd);
  const eventButton = (event: TimelineEvent, chip: boolean) => (
    <button key={event.id} type="button" className={cx('op-time-marker', chip ? 'gv-event-chip' : 'gv-event-marker')} style={chip ? undefined : { left: pct(event.seconds) }}
      onClick={() => onSeek(event.seconds)} title={event.title + ' · ' + event.time} aria-label={'Ir para ' + event.time + ' · ' + event.title}>
      {chip && <><Icon name="bell" size={15} /><span className="mono">{event.time}</span></>}
    </button>
  );

  const selLeft = Math.max(selection.start, viewStart), selRight = Math.min(selection.end, viewEnd);

  return (
    <Card title="Linha do tempo" action={<Badge>{formatDate(date)}</Badge>} className="op-timeline-card gv-timeline">
      <div className="gv-timeline-tools">
        <div className="gv-zoom">
          <span className="gv-label" id="gv-zoom-label">Zoom</span>
          <div className="segmented" role="radiogroup" aria-labelledby="gv-zoom-label">
            {TIMELINE_ZOOMS.map(z => (
              <button key={z.value} type="button" role="radio" aria-checked={zoom === z.value} className={zoom === z.value ? 'active' : ''}
                onClick={() => changeZoom(z.value)} disabled={disabled}>{z.label}</button>
            ))}
          </div>
          {zoom < DAY_SECONDS && <div className="gv-pan">
            <button type="button" className="op-toggle" onClick={() => pan(-1)} disabled={viewStart <= 0} aria-label="Voltar na linha do tempo" title="Voltar"><Icon name="chevronLeft" size={16} /></button>
            <button type="button" className="op-toggle" onClick={() => pan(1)} disabled={viewEnd >= DAY_SECONDS} aria-label="Avançar na linha do tempo" title="Avançar"><Icon name="chevronRight" size={16} /></button>
          </div>}
        </div>
        {canCut && <div className="gv-mark">
          <Button variant="secondary" icon="chevronRight" onClick={markStart} disabled={disabled} aria-label={`Marcar início em ${clock(position)}`}>Marcar início</Button>
          <Button variant="secondary" icon="chevronLeft" onClick={markEnd} disabled={disabled} aria-label={`Marcar fim em ${clock(position)}`}>Marcar fim</Button>
        </div>}
      </div>
      {mobile && <>
        <label className="op-filter op-time-field"><span>Ir para horário</span>
          <input className="field-control" type="time" id="op-recordings-time" step={1} disabled={disabled} value={timeDraft ?? clock(position)}
            onFocus={() => setTimeDraft(clock(position))} onBlur={() => setTimeDraft(null)}
            onChange={e => {
              setTimeDraft(e.target.value);
              const seconds = parseTime(e.target.value);
              if (seconds !== null) onSeek(seconds);
            }} /></label>
        <p className="op-timeline-help">{canCut ? 'Toque na linha para ir a um horário. Arraste as alças para escolher o trecho do corte.' : 'Arraste a linha ou informe o horário acima.'}</p>
      </>}
      <div className="gv-ticks mono" aria-hidden="true">
        {ticks.map(t => {
          const r = ratio(t);
          return <span key={t} className={cx(r < .04 && 'edge-start', r > .96 && 'edge-end')} style={{ left: pct(t) }}>{t >= DAY_SECONDS ? '24:00' : clock(t, false)}</span>;
        })}
      </div>
      <div className={cx('op-time-track', 'gv-track', canCut && 'can-cut')} ref={trackRef}>
        <div className="op-time-rail" aria-hidden="true">
          {clips.map(([first, end]) => {
            const a = Math.max(first, viewStart), b = Math.min(end, viewEnd);
            return b > a ? <span key={first} className="op-time-clip" style={{ left: pct(a), width: (100 * (b - a) / zoom).toFixed(4) + '%' }} /> : null;
          })}
        </div>
        {canCut && selRight > selLeft && <span className="gv-selection" aria-hidden="true" style={{ left: pct(selLeft), width: (100 * (selRight - selLeft) / zoom).toFixed(4) + '%' }} />}
        <input className="op-time-input" type="range" min={viewStart} max={viewEnd - 1} step={1} value={Math.max(viewStart, Math.min(viewEnd - 1, position))} id="op-recordings-range"
          aria-label="Horário da gravação" aria-valuetext={clock(position)} disabled={disabled} onChange={e => onSeek(e.target.valueAsNumber)} />
        <i className="op-time-cursor" aria-hidden="true" style={{ left: (100 * (position - viewStart) / Math.max(1, zoom - 1)) + '%' }} />
        {mobile
          ? visibleEvents.map(event => <i key={event.id} className="op-time-event-dot" aria-hidden="true" style={{ left: pct(event.seconds) }} />)
          : visibleEvents.map(event => eventButton(event, false))}
        {canCut && !disabled && <>{handle('start')}{handle('end')}</>}
      </div>
      <div className="op-time-legend gv-legend">
        <span><i /> {isDemo() ? 'Segmento simulado' : 'Segmento gravado'}</span><span><i /> Sem cobertura</span><span><i /> Evento</span>
        {canCut && <span className="gv-legend-cut"><i /> Trecho do corte</span>}
      </div>
      {canCut && !disabled && !mobile && <p className="gv-help">Alças: arraste com o mouse ou o dedo, ou use as setas do teclado (Shift avança 10 s, Page Up/Down 1 min).</p>}
      {mobile && events.length > 0 && <div className="op-time-events" role="group" aria-label="Ir para um evento">{events.map(event => eventButton(event, true))}</div>}
    </Card>
  );
}
