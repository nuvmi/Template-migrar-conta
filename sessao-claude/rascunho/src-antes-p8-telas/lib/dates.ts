// "Hoje" do sistema: com os dados de exemplo é 01/12/2026 (data da demonstração); com o servidor real é a data atual.
import { api } from '../api';
import { DEMO_DATE, DEMO_NOW } from '../api/seed';

export function todayIso() {
  if (api.mode === 'mock') return DEMO_DATE;
  const d = new Date(), p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const parse = (iso: string) => new Date(`${iso}T12:00:00`);

/** "Terça-feira, 1 de dezembro" */
export function longDate(iso = todayIso()) {
  const text = parse(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "TERÇA, 01 DEZ" */
export function shortDateLabel(iso = todayIso()) {
  const d = parse(iso);
  const weekday = d.toLocaleDateString('pt-BR', { weekday: 'long' }).split('-')[0];
  const month = d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
  return `${weekday}, ${String(d.getDate()).padStart(2, '0')} ${month}`.toUpperCase();
}

/** "01/12/2026" */
export const brDate = (iso: string) => iso.split('-').reverse().join('/');

const OPENED_AT = Date.now();

/** "Agora" (ISO, UTC). Com os dados de exemplo: 01/12/2026 15:45 + o tempo que a página está aberta. */
export function nowIso() {
  if (api.mode === 'mock') return new Date(Date.parse(DEMO_NOW) + (Date.now() - OPENED_AT)).toISOString();
  return new Date().toISOString();
}

const BR_OFFSET = 3 * 3600_000;
const p2 = (n: number) => String(n).padStart(2, '0');
/** Hora de Brasília de um momento ISO: "15:45". */
export function brClock(iso: string, seconds = false) {
  const d = new Date(Date.parse(iso) - BR_OFFSET);
  return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}${seconds ? ':' + p2(d.getUTCSeconds()) : ''}`;
}
/** Dia da semana em Brasília (0 = domingo). */
export const brWeekday = (iso: string) => new Date(Date.parse(iso) - BR_OFFSET).getUTCDay();
/** Data de Brasília (AAAA-MM-DD) de um momento ISO. */
export const brDay = (iso: string) => new Date(Date.parse(iso) - BR_OFFSET).toISOString().slice(0, 10);
/** "01/12/2026 15:45". */
export const brDateTime = (iso: string) => `${brDate(brDay(iso))} ${brClock(iso)}`;
/** Momento ISO a partir de data (AAAA-MM-DD) e hora de Brasília ("HH:MM" ou "HH:MM:SS"). */
export const brIso = (day: string, hhmm: string) => new Date(`${day}T${hhmm.length === 5 ? hhmm + ':00' : hhmm}-03:00`).toISOString();
