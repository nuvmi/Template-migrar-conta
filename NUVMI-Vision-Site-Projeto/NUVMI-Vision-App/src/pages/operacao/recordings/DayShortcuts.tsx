// Atalhos de dia: Hoje, Ontem e os 5 dias anteriores. Marca os dias que têm gravação.
import type { Camera } from '../../../api/types';
import { cx } from '../../../lib/core';
import { formatDate } from '../shared';
import { dayShortcuts, recordingClips } from './time';

export function DayShortcuts({ camera, date, today, onPick }: { camera: Camera | null; date: string; today: string; onPick: (date: string) => void }) {
  return (
    <div className="gv-days" role="group" aria-label="Atalhos de dia">
      {dayShortcuts(today).map(day => {
        const has = recordingClips(camera, day.date, today).length > 0;
        const active = day.date === date;
        return (
          <button key={day.date} type="button" className={cx('gv-day', active && 'active', has && 'has-recording')} aria-pressed={active}
            onClick={() => onPick(day.date)} title={`${formatDate(day.date)} · ${has ? 'com gravação' : 'sem gravação'}`}
            aria-label={`${day.label}, ${formatDate(day.date)}, ${has ? 'com gravação' : 'sem gravação'}`}>
            <span>{day.label}</span><i aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
