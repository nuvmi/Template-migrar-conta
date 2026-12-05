// Busca nas gravações (/busca): estado dos filtros e contas pequenas da tela. As regras ficam em src/lib/search.ts.
import { api } from '../../../api';
import type { BoxRect, DayPart, DescriptionHit, DescriptionSearchInput, PhotoQuery, SearchPeriodPreset, SearchTarget } from '../../../api/types';
import { brClock, brDate, brDay, brIso, nowIso } from '../../../lib/dates';
import { colorInfo, searchPeriod, targetLabels, typeInfo } from '../../../lib/search';

export const isDemo = () => api.mode === 'mock';

/** Filtros da busca (o que as pílulas mostram). */
export interface Filters {
  preset: SearchPeriodPreset;
  /** Personalizado: dias (AAAA-MM-DD) de início e fim. */
  fromDay: string;
  toDay: string;
  cameraIds: string[];
  dayPart: DayPart | null;
  group: boolean;
  onlyWithPlate: boolean;
  order: 'best' | 'recent';
}
/** Quais filtros foram preenchidos pelo texto ("pelo texto"). */
export interface AutoMarks { period: boolean; cameras: boolean; dayPart: boolean }

export const defaultFilters = (): Filters => {
  const today = brDay(nowIso());
  return { preset: 'today', fromDay: today, toDay: today, cameraIds: [], dayPart: null, group: true, onlyWithPlate: false, order: 'best' };
};

/** Intervalo de busca a partir dos filtros. */
export function periodOf(f: Filters, retentionDays: number): { from: string; to: string } {
  if (f.preset === 'custom') {
    const a = f.fromDay <= f.toDay ? f.fromDay : f.toDay, b = f.fromDay <= f.toDay ? f.toDay : f.fromDay;
    return { from: brIso(a, '00:00:00'), to: brIso(b, '23:59:59') };
  }
  return searchPeriod(f.preset, nowIso(), retentionDays);
}

/** "Hoje, 00:00 → 15:45", "Ontem", "7 dias", "02/11 → 01/12". */
export function periodSummary(f: Filters, retentionDays: number) {
  const today = brDay(nowIso());
  if (f.preset === 'today') return `Hoje, 00:00 → ${brClock(nowIso())}`;
  if (f.preset === 'retention') return `Até o fim da guarda (${retentionDays} dias)`;
  if (f.preset === 'custom') {
    const short = (d: string) => brDate(d).slice(0, 5);
    if (f.fromDay === f.toDay) return f.fromDay === today ? 'Hoje' : brDate(f.fromDay);
    return `${short(f.fromDay <= f.toDay ? f.fromDay : f.toDay)} → ${short(f.fromDay <= f.toDay ? f.toDay : f.fromDay)}`;
  }
  return f.preset === 'last_hour' ? 'Última hora' : f.preset === 'yesterday' ? 'Ontem' : '7 dias';
}

/** "hoje 15:31:12", "ontem 23:12:04", "28/11 10:20:00". */
export function whenText(iso: string, seconds = false) {
  const day = brDay(iso), today = brDay(nowIso());
  const yesterday = brDay(new Date(Date.parse(nowIso()) - 86_400_000).toISOString());
  const prefix = day === today ? 'hoje' : day === yesterday ? 'ontem' : brDate(day).slice(0, 5);
  return `${prefix} ${brClock(iso, seconds)}`;
}
/** Hora curta para o cartão: só a hora quando é hoje. */
export function cardWhen(iso: string) {
  return brDay(iso) === brDay(nowIso()) ? brClock(iso) : whenText(iso);
}

/** Plural do alvo: "veículos", "pessoas" ou "resultados". */
export function targetPlural(target: SearchTarget | null | undefined, n: number) {
  if (target === 'vehicle') return n === 1 ? targetLabels.vehicle : 'veículos';
  if (target === 'person') return n === 1 ? targetLabels.person : 'pessoas';
  return n === 1 ? 'resultado' : 'resultados';
}
export const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;

/** Rótulo sobre a caixa: "SUV · cinza-escuro", "pessoa · branco". */
export function hitLabel(hit: Pick<DescriptionHit, 'target' | 'type' | 'color' | 'reasons'>) {
  const what = hit.type ? typeInfo[hit.type]?.label ?? hit.type : targetLabels[hit.target];
  const fromReason = hit.reasons.find(r => r.startsWith('cor '))?.slice(4);
  const color = fromReason ?? (hit.color ? colorInfo[hit.color]?.label ?? hit.color : null);
  return [what, color].filter(Boolean).join(' · ');
}

/** O que a IA viu na foto: "veículo · carro · vermelho". */
export function photoSeen(p: { target: SearchTarget; type: string | null; color: string | null }) {
  return [targetLabels[p.target], p.type ? typeInfo[p.type]?.label ?? p.type : null, p.color ? colorInfo[p.color]?.label ?? p.color : null].filter(Boolean).join(' · ');
}

/** Prévia da busca por foto (fica na faixa de cima enquanto a busca por foto está ativa). */
export type PhotoPreview =
  | { kind: 'scene'; scene: number; box: BoxRect; caption: string }
  | { kind: 'image'; url: string; box: BoxRect; caption: string };
/** `hit`: o resultado de origem do "Mais como este" (para ajustar depois). */
export interface PhotoSearch { query: PhotoQuery; preview: PhotoPreview; hit?: DescriptionHit | null }

/** Busca atual (para carregar mais): a entrada sem cursor, o searchId e as páginas já recebidas. */
export type SearchInput = DescriptionSearchInput & { preset?: SearchPeriodPreset };
