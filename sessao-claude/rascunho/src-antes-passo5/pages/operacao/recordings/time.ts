// Contas de horário da tela Gravações (segundos do dia, horário de Brasília).
import type { Camera } from '../../../api/types';
import { isDemo, pad2 } from '../shared';

export const DAY_SECONDS = 86400;
export const LAST_SECOND = DAY_SECONDS - 1;
const FIRST_DEMO_DATE = '2026-11-25';
const DEMO_CLIPS: Array<[number, number]> = [[0, 7950], [10020, 21000], [21900, 34200], [34800, 49740], [49950, 68100], [69000, DAY_SECONDS]];

export type Segment = [number, number];

/** "HH:MM" ou "HH:MM:SS" → segundos do dia (null se inválido). */
export function parseTime(str: string | null | undefined) {
  const parts = /^(\d{2}):([0-5]\d)(?::([0-5]\d))?$/.exec(str || '');
  if (!parts || Number(parts[1]) > 23) return null;
  return Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3] || 0);
}

export function clock(seconds: number, showSeconds = true) {
  const s = Math.max(0, Math.min(LAST_SECOND, Math.round(seconds)));
  const hhmm = pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor(s % 3600 / 60));
  return showSeconds ? hhmm + ':' + pad2(s % 60) : hhmm;
}

export const clampSecond = (seconds: number) => Math.max(0, Math.min(LAST_SECOND, Math.round(seconds)));

export function recordingsDate(value: string, today: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return today;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? today : value;
}

/** Soma dias a uma data AAAA-MM-DD. */
export function addDays(date: string, step: number) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + step);
  return d.toISOString().slice(0, 10);
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Atalhos: Hoje, Ontem e os 5 dias anteriores pelo nome ("Sex 27"). Do mais antigo para hoje. */
export function dayShortcuts(today: string) {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, -i);
    const d = new Date(date + 'T12:00:00Z');
    const label = i === 0 ? 'Hoje' : i === 1 ? 'Ontem' : `${WEEKDAYS[d.getUTCDay()]} ${pad2(d.getUTCDate())}`;
    return { date, label };
  }).reverse();
}

/**
 * Trechos gravados do dia. Ainda não há índice de gravações no contrato da API,
 * então os trechos seguem o índice de exemplo da demonstração.
 */
export function recordingClips(camera: Camera | null | undefined, date: string, today: string): Segment[] {
  if (!camera?.recording || date > today || (isDemo() && date < FIRST_DEMO_DATE)) return [];
  const age = Math.round((Date.parse(today) - Date.parse(date)) / 86400000);
  if (age >= Number(camera.retention)) return [];
  if (date === today) return DEMO_CLIPS;
  const offset = ((Number(camera.scene) + age) % 5) * 60;
  return DEMO_CLIPS.map(([start, end]) => [start ? start + offset : start, end === DAY_SECONDS ? end : end - offset]);
}

/** Horário de Brasília. */
export const isoAt = (date: string, seconds: number) => `${date}T${clock(seconds)}-03:00`;

/** Marcas da linha do tempo para o zoom (segundos visíveis). */
export function tickStep(zoom: number) {
  if (zoom >= 86400) return 3 * 3600;
  if (zoom >= 3600) return 10 * 60;
  if (zoom >= 1800) return 5 * 60;
  return 60;
}

/** Início da janela visível, centrada em `center` e dentro do dia. */
export const windowStart = (center: number, zoom: number) => Math.max(0, Math.min(DAY_SECONDS - zoom, Math.round(center - zoom / 2)));
