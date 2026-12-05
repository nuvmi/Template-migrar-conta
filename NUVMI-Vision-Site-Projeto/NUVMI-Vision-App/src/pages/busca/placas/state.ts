// Busca de placas (/ocr-lpr/busca): estado do formulário, conversão para a consulta e para os parâmetros guardados.
import type { PlateExcludeGroup, PlateKind, PlateSearchQuery, SearchPeriodPreset } from '../../../api/types';
import { api } from '../../../api';
import { brClock, brDay, brIso, nowIso } from '../../../lib/dates';
import { normalizeTerm, searchPeriod, type PlateParams } from '../../../lib/search';

export type PlatePreset = 'today' | 'yesterday' | '7d' | 'retention' | 'custom';
export const platePresets: PlatePreset[] = ['today', 'yesterday', '7d', 'retention', 'custom'];

export interface PlateFormState {
  plates: string[];
  excludePlates: string[];
  groups: PlateExcludeGroup[];
  preset: PlatePreset;
  /** Personalizado: valores dos campos de data e hora ("2026-12-01T08:00"), horário de Brasília. */
  from: string;
  to: string;
  cameraIds: string[];
  sense: 'all' | 'in' | 'out';
  type: string;
  color: string;
  model: string;
  plateKind: PlateKind | '';
  similar: boolean;
  onlyFull: boolean;
}

export const isDemo = () => api.mode === 'mock';

/** Valor do campo datetime-local (horário de Brasília) de um instante ISO. */
export const toLocalInput = (iso: string) => `${brDay(iso)}T${brClock(iso)}`;
/** Instante ISO de um valor do campo datetime-local (horário de Brasília). */
export function fromLocalInput(v: string) {
  const [day, time] = v.split('T');
  if (!day || !time) return '';
  try { return brIso(day, time.slice(0, 5)); } catch { return ''; }
}

export function emptyForm(): PlateFormState {
  const today = searchPeriod('today', nowIso());
  return {
    plates: [], excludePlates: [], groups: [], preset: 'today', from: toLocalInput(today.from), to: toLocalInput(today.to),
    cameraIds: [], sense: 'all', type: '', color: '', model: '', plateKind: '', similar: true, onlyFull: false
  };
}

/** Início e fim do período escolhido. */
export function periodOf(f: PlateFormState, retentionDays: number) {
  if (f.preset === 'custom') return { from: fromLocalInput(f.from), to: fromLocalInput(f.to) };
  return searchPeriod(f.preset, nowIso(), retentionDays);
}

/** Termos digitados: maiúsculos, sem repetir. */
export function splitTerms(text: string) {
  return text.split(/[\s,;]+/).map(normalizeTerm).filter(Boolean);
}
export const addTerms = (list: string[], text: string) => [...new Set([...list, ...splitTerms(text)])];

export function toQuery(f: PlateFormState, companyId: string, retentionDays: number, senseAvailable: boolean): PlateSearchQuery {
  const { from, to } = periodOf(f, retentionDays);
  return {
    companyId, plates: f.plates, exclude: { plates: f.excludePlates, groups: f.groups }, from, to, unitIds: [], cameraIds: f.cameraIds,
    sense: senseAvailable ? f.sense : 'all',
    vehicle: { types: f.type ? [f.type] : [], colors: f.color ? [f.color] : [], model: f.model.trim(), plateKinds: f.plateKind ? [f.plateKind] : [] },
    similar: f.similar, onlyFull: f.onlyFull
  };
}

/** O que vai em SearchRecord.params ao salvar (com o atalho do período, para repetir com a janela de agora). */
export function toParams(q: PlateSearchQuery, preset: PlatePreset): PlateParams {
  const { cursor: _c, searchId: _s, ...rest } = q;
  return preset === 'custom' ? { ...rest, preset } : { ...rest, preset: preset as SearchPeriodPreset };
}

/** Parâmetros guardados → formulário (campos ausentes ficam no padrão). */
export function fromParams(p: Partial<PlateParams>, retentionDays: number): PlateFormState {
  const f = emptyForm();
  const list = (v: unknown) => (Array.isArray(v) ? v.map(x => normalizeTerm(String(x))).filter(Boolean) : []);
  f.plates = list(p.plates);
  f.excludePlates = list(p.exclude?.plates);
  f.groups = Array.isArray(p.exclude?.groups) ? p.exclude.groups.filter((g): g is PlateExcludeGroup => ['residents', 'providers', 'fleet'].includes(g)) : [];
  f.cameraIds = Array.isArray(p.cameraIds) ? p.cameraIds.map(String) : [];
  f.sense = p.sense === 'in' || p.sense === 'out' ? p.sense : 'all';
  f.type = p.vehicle?.types?.[0] ?? '';
  f.color = p.vehicle?.colors?.[0] ?? '';
  f.model = p.vehicle?.model ?? '';
  f.plateKind = p.vehicle?.plateKinds?.[0] ?? '';
  f.similar = p.similar ?? true;
  f.onlyFull = p.onlyFull ?? false;
  const preset = p.preset;
  if (preset && preset !== 'custom' && preset !== 'last_hour') f.preset = preset;
  else if (preset === 'last_hour') {
    const r = searchPeriod('last_hour', nowIso(), retentionDays);
    f.preset = 'custom'; f.from = toLocalInput(r.from); f.to = toLocalInput(r.to);
  } else if (p.from && p.to && !Number.isNaN(Date.parse(p.from)) && !Number.isNaN(Date.parse(p.to))) {
    f.preset = 'custom'; f.from = toLocalInput(p.from); f.to = toLocalInput(p.to);
  }
  return f;
}

/** "ABC1D23, NUV?M4?" ou "Só características do veículo". */
export const queryLabel = (q: Pick<PlateSearchQuery, 'plates'>) => q.plates.join(', ') || 'Só características do veículo';
