// Funções puras reaproveitadas pelas telas (as mesmas da demonstração, em shared/core.js).
import type { Camera, VmsEvent } from '../api/types';

export const normalize = (value: unknown) =>
  String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

export function filterRows<T>(rows: T[], query: string, fields: Array<keyof T>): T[] {
  const q = normalize(query);
  return (Array.isArray(rows) ? rows : []).filter(row => !q || fields.some(field => normalize(row[field]).includes(q)));
}

export const validateEmail = (value: unknown) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());

export function stats(cameras: Camera[], events: VmsEvent[]) {
  const total = cameras.length, online = cameras.filter(c => c.status === 'online').length;
  return {
    total, online,
    offline: cameras.filter(c => c.status === 'offline').length,
    error: cameras.filter(c => c.status === 'error').length,
    open: events.filter(e => e.status !== 'resolved').length,
    events: events.length,
    availability: total ? Math.round((online / total) * 100) : 0
  };
}

export const eventsForDay = (events: VmsEvent[], day: string) => events.filter(event => event.date === day);

export const latestEvents = (events: VmsEvent[], limit = 4) =>
  events.map((event, index) => ({ event, index }))
    .sort((a, b) => `${b.event.date} ${b.event.time}`.localeCompare(`${a.event.date} ${a.event.time}`) || b.index - a.index)
    .slice(0, limit).map(x => x.event);

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(x => x[0] || '').join('');

/** Junta classes CSS ignorando valores vazios. */
export const cx = (...values: Array<string | false | null | undefined>) => values.filter(Boolean).join(' ');

export function downloadText(filename: string, text: string, mime = 'text/plain') {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` }), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Próximo horário depois do último evento (usado para criar eventos de exemplo). */
export function nextMoment(events: VmsEvent[], demoDate: string) {
  const moments = events.map(x => Date.parse(`${x.date}T${x.time}:00Z`)).filter(Number.isFinite);
  const next = new Date(Math.max(Date.parse(`${demoDate}T15:42:00Z`), ...moments) + 60000);
  return { date: next.toISOString().slice(0, 10), time: next.toISOString().slice(11, 16) };
}
