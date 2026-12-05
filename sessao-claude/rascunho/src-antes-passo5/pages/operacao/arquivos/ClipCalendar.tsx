// Calendário de cortes (mês, semana e dia). Cada corte aparece no dia do período gravado,
// com protocolo e câmera; clicar abre o detalhe. Substitui a "agenda de gravações" da referência.
import { Link } from 'react-router';
import type { Camera, Clip } from '../../../api/types';
import { Button, Icon } from '../../../components/ui';
import { useQueryParam, useSetQuery } from '../../../hooks/useQueryParams';
import { CLIP_STATUS } from '../../../lib/clips';
import { cx } from '../../../lib/core';
import { brClock, brDay, todayIso } from '../../../lib/dates';
import { cameraName, filePath, periodLabel } from './shared';

type Scale = 'mes' | 'semana' | 'dia';
const SCALES: Array<{ value: Scale; label: string }> = [{ value: 'mes', label: 'Mês' }, { value: 'semana', label: 'Semana' }, { value: 'dia', label: 'Dia' }];
const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const asDate = (day: string) => new Date(day + 'T12:00:00Z');
const isoOf = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (day: string, n: number) => { const d = asDate(day); d.setUTCDate(d.getUTCDate() + n); return isoOf(d); };
const addMonths = (day: string, n: number) => { const d = asDate(day.slice(0, 8) + '01'); d.setUTCMonth(d.getUTCMonth() + n); return isoOf(d); };
const weekStart = (day: string) => addDays(day, -asDate(day).getUTCDay());
const validDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(asDate(v).getTime());

function title(scale: Scale, day: string) {
  const d = asDate(day);
  if (scale === 'mes') return `${MONTHS[d.getUTCMonth()].charAt(0).toUpperCase()}${MONTHS[d.getUTCMonth()].slice(1)} de ${d.getUTCFullYear()}`;
  if (scale === 'dia') { const t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); return t.charAt(0).toUpperCase() + t.slice(1); }
  const start = weekStart(day), end = addDays(start, 6);
  const a = asDate(start), b = asDate(end);
  return a.getUTCMonth() === b.getUTCMonth()
    ? `${a.getUTCDate()} a ${b.getUTCDate()} de ${MONTHS[b.getUTCMonth()]}`
    : `${a.getUTCDate()} de ${MONTHS[a.getUTCMonth()]} a ${b.getUTCDate()} de ${MONTHS[b.getUTCMonth()]}`;
}

function ClipChip({ clip, cameras, detailed = false }: { clip: Clip; cameras: Camera[]; detailed?: boolean }) {
  const camera = cameraName(cameras, clip.cameraIds[0]) + (clip.cameraIds.length > 1 ? ` +${clip.cameraIds.length - 1}` : '');
  return (
    <Link className={cx('ar-cal-chip', `tone-${CLIP_STATUS[clip.status]?.tone ?? 'neutral'}`)} to={filePath(clip)}
      title={`${clip.protocol} · ${clip.name} · ${camera}`}>
      <span className="ar-cal-time mono">{brClock(clip.start)}</span>
      <span className="ar-cal-text">
        <strong className="mono">{clip.protocol}</strong>
        <small>{camera}</small>
        {detailed && <small>{clip.name} · {periodLabel(clip.start, clip.end)} · {clip.createdByName} · {CLIP_STATUS[clip.status]?.label}</small>}
      </span>
    </Link>
  );
}

export function ClipCalendar({ clips, cameras, mobile }: { clips: Clip[]; cameras: Camera[]; mobile: boolean }) {
  const setQuery = useSetQuery();
  const today = todayIso();
  const scaleParam = useQueryParam('escala', 'mes');
  const scale: Scale = (['mes', 'semana', 'dia'] as const).includes(scaleParam as Scale) ? scaleParam as Scale : 'mes';
  const dayParam = useQueryParam('dia');
  const day = validDay(dayParam) ? dayParam : today;

  const byDay = new Map<string, Clip[]>();
  clips.slice().sort((a, b) => a.start.localeCompare(b.start)).forEach(c => {
    const key = brDay(c.start);
    byDay.set(key, [...(byDay.get(key) ?? []), c]);
  });

  const move = (step: number) => setQuery({ dia: scale === 'mes' ? addMonths(day, step) : addDays(day, scale === 'semana' ? step * 7 : step) });
  const openDay = (d: string) => setQuery({ escala: 'dia', dia: d });

  const header = (
    <div className="ar-cal-head">
      <div className="ar-cal-nav">
        <button type="button" className="icon-button" aria-label="Anterior" onClick={() => move(-1)}><Icon name="chevronLeft" size={18} /></button>
        <button type="button" className="icon-button" aria-label="Próximo" onClick={() => move(1)}><Icon name="chevronRight" size={18} /></button>
        <Button variant="ghost" className="btn-sm" onClick={() => setQuery({ dia: '' })}>Hoje</Button>
        <h2 className="ar-cal-title">{title(scale, day)}</h2>
      </div>
      <div className="segmented" role="group" aria-label="Escala do calendário">
        {SCALES.map(s => <button key={s.value} type="button" className={cx(scale === s.value && 'active')} aria-pressed={scale === s.value} onClick={() => setQuery({ escala: s.value === 'mes' ? '' : s.value })}>{s.label}</button>)}
      </div>
    </div>
  );

  if (scale === 'mes') {
    const first = day.slice(0, 8) + '01';
    const start = weekStart(first);
    const month = first.slice(0, 7);
    const weeks: string[][] = [];
    for (let d = start; weeks.length < 6; ) {
      const week = Array.from({ length: 7 }, (_, i) => addDays(d, i));
      weeks.push(week);
      d = addDays(d, 7);
      if (d.slice(0, 7) > month) break;
    }
    return (
      <section className="card ar-cal" aria-label="Calendário de cortes">
        {header}
        <div className="ar-cal-month" role="grid">
          <div className="ar-cal-row ar-cal-weekdays" role="row">{WEEKDAYS.map(w => <span key={w} role="columnheader">{mobile ? w[0] : w}</span>)}</div>
          {weeks.map(week => (
            <div className="ar-cal-row" role="row" key={week[0]}>
              {week.map(d => {
                const items = byDay.get(d) ?? [];
                const outside = d.slice(0, 7) !== month;
                return (
                  <div key={d} role="gridcell" className={cx('ar-cal-cell', outside && 'outside', d === today && 'today', items.length > 0 && 'has')}>
                    <button type="button" className="ar-cal-day" onClick={() => openDay(d)} aria-label={`${Number(d.slice(8))} de ${MONTHS[Number(d.slice(5, 7)) - 1]}: ${items.length} ${items.length === 1 ? 'corte' : 'cortes'}`}>
                      {Number(d.slice(8))}
                    </button>
                    {mobile
                      ? items.length > 0 && <span className="ar-cal-count">{items.length}</span>
                      : <>
                        {items.slice(0, 3).map(c => <ClipChip key={c.id} clip={c} cameras={cameras} />)}
                        {items.length > 3 && <button type="button" className="ar-cal-more" onClick={() => openDay(d)}>+{items.length - 3} cortes</button>}
                      </>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {mobile && <p className="muted small ar-cal-hint">Toque num dia para ver os cortes.</p>}
      </section>
    );
  }

  if (scale === 'semana') {
    const start = weekStart(day);
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    return (
      <section className="card ar-cal" aria-label="Calendário de cortes">
        {header}
        <div className="ar-cal-week">
          {days.map(d => {
            const items = byDay.get(d) ?? [];
            return (
              <div key={d} className={cx('ar-cal-col', d === today && 'today')}>
                <button type="button" className="ar-cal-col-head" onClick={() => openDay(d)}>
                  <span>{WEEKDAYS[asDate(d).getUTCDay()]}</span><strong>{Number(d.slice(8))}</strong>
                </button>
                <div className="ar-cal-col-body">
                  {items.length ? items.map(c => <ClipChip key={c.id} clip={c} cameras={cameras} />) : <span className="ar-cal-empty">—</span>}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  const items = byDay.get(day) ?? [];
  return (
    <section className="card ar-cal" aria-label="Calendário de cortes">
      {header}
      {items.length ? (
        <ol className="ar-cal-day-list">
          {items.map(c => <li key={c.id}><ClipChip clip={c} cameras={cameras} detailed /></li>)}
        </ol>
      ) : <p className="muted ar-cal-none">Nenhum corte gravado neste dia.</p>}
    </section>
  );
}
