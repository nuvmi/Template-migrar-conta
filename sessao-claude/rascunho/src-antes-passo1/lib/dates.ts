// "Hoje" do sistema: com os dados de exemplo é 01/12/2026 (data da demonstração); com o servidor real é a data atual.
import { api } from '../api';
import { DEMO_DATE } from '../api/seed';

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
