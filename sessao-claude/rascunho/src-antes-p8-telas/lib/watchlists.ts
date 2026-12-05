// Listas de alerta de placas e faces (Passo 6). Funções puras: categorias, formato de placa, comparação com erros
// comuns de leitura, fragmentos com curinga, comportamento (N passagens em M minutos), agrupamento, possíveis clones,
// validade e vencimento, importação de planilha e regras de quem pode o quê.
// O servidor real deve aplicar as mesmas regras; a demonstração (mock.ts) usa estas funções.
import type {
  Camera, Group, PlateFormat, PlateRead, Severity, TimeWindow, WatchCategory, WatchDismissReason, WatchEntry, WatchHit, WatchKind, WatchMatch,
  WatchShare, WatchStatus
} from '../api/types';
import { windowActive } from './alarmRules';

/* ---------- Catálogos ---------- */

export const watchCategories: Record<WatchCategory, { label: string; priority: Severity; kinds: WatchKind[]; icon: string }> = {
  theft: { label: 'Furto ou roubo', priority: 'critical', kinds: ['plate', 'features'], icon: 'alert' },
  suspect: { label: 'Suspeito no local', priority: 'warning', kinds: ['plate', 'features', 'person'], icon: 'eye' },
  banned: { label: 'Proibido de entrar', priority: 'warning', kinds: ['plate', 'person'], icon: 'lock' },
  missing: { label: 'Desaparecido', priority: 'critical', kinds: ['plate', 'person'], icon: 'search' },
  cloned: { label: 'Clonado ou adulterado', priority: 'critical', kinds: ['plate'], icon: 'copy' },
  behavior: { label: 'Comportamento', priority: 'warning', kinds: ['behavior'], icon: 'route' },
  other: { label: 'Outro', priority: 'info', kinds: ['plate', 'features', 'behavior'], icon: 'info' }
};
export const watchCategoryKeys = Object.keys(watchCategories) as WatchCategory[];
/** Categorias que podem ser usadas num tipo de alerta. */
export const categoriesFor = (kind: WatchKind) => watchCategoryKeys.filter(k => watchCategories[k].kinds.includes(kind));

export const watchKindLabels: Record<WatchKind, string> = { plate: 'Placa', features: 'Características', behavior: 'Comportamento', person: 'Pessoa' };
export const watchStatusLabels: Record<WatchStatus, string> = { active: 'Ativo', paused: 'Pausado', expired: 'Vencido', closed: 'Encerrado' };
export const watchShareLabels: Record<WatchShare, string> = { me: 'Só eu', groups: 'Meus grupos', company: 'Empresa toda', partners: 'Parceiros' };
export const matchLabels: Record<WatchMatch, string> = {
  exact: 'Placa igual', similar: 'Placa parecida', features: 'Características', behavior: 'Comportamento', face: 'Possível correspondência'
};
export const hitStatusLabels: Record<WatchHit['status'], string> = { pending: 'Aguardando conferência', confirmed: 'Confirmado', dismissed: 'Descartado', unsure: 'Não sei' };
export const dismissReasons: Record<WatchDismissReason, string> = {
  misread: 'Leitura errada', similar: 'Placa parecida, não é o veículo', recovered: 'Veículo já recuperado', closed: 'Motivo encerrado', other: 'Outro'
};
/** Respostas de "Não é" para pessoa. */
export const personDismissReasons: WatchDismissReason[] = ['similar', 'closed', 'other'];

/** Cores e tipos de veículo usados na busca por características (a câmera devolve estes nomes). */
export const vehicleColors = ['Branca', 'Prata', 'Preta', 'Cinza', 'Vermelha', 'Azul', 'Verde', 'Amarela', 'Marrom'];
export const vehicleTypes = ['Carro', 'Caminhonete', 'Moto', 'Caminhão', 'Ônibus', 'Van'];

/* ---------- Validade ---------- */

export const DEFAULT_VALID_DAYS = 90;
export const MAX_VALID_DAYS = 365;
/** Pessoa: no máximo 90 dias (dado biométrico, LGPD). */
export const MAX_PERSON_DAYS = 90;
export const REMIND_DAYS = 7;
const DAY = 86_400_000;

export const maxDaysFor = (kind: WatchKind) => (kind === 'person' ? MAX_PERSON_DAYS : MAX_VALID_DAYS);
/** Data de validade a N dias de `nowIso`, às 23:59 de Brasília. */
export function validUntilIn(days: number, nowIso: string) {
  const day = new Date(Date.parse(nowIso) - 3 * 3600_000 + days * DAY).toISOString().slice(0, 10);
  return new Date(`${day}T23:59:00-03:00`).toISOString();
}
/** Dias inteiros até vencer (negativo = vencido). */
export const daysLeft = (validUntil: string, nowIso: string) => Math.ceil((Date.parse(validUntil) - Date.parse(nowIso)) / DAY);

/** Situação de agora: um ativo com a validade passada está vencido. */
export function watchStatusNow(e: Pick<WatchEntry, 'status' | 'validUntil'>, nowIso: string): WatchStatus {
  if (e.status === 'active' || e.status === 'paused') return Date.parse(e.validUntil) < Date.parse(nowIso) ? 'expired' : e.status;
  return e.status;
}
/** Vence nos próximos 7 dias (e ainda vale). */
export const expiresSoon = (e: Pick<WatchEntry, 'status' | 'validUntil'>, nowIso: string) =>
  watchStatusNow(e, nowIso) === 'active' && daysLeft(e.validUntil, nowIso) <= REMIND_DAYS;
/** "vence hoje", "vence em 3 dias", "venceu há 2 dias". */
export function validityText(validUntil: string, nowIso: string) {
  const d = daysLeft(validUntil, nowIso);
  if (Date.parse(validUntil) < Date.parse(nowIso)) {
    // Dias de calendário em Brasília: venceu às 23:59 de ontem = "venceu há 1 dia".
    const brDayNum = (iso: string) => Math.floor((Date.parse(iso) - 3 * 3600_000) / DAY);
    const ago = brDayNum(nowIso) - brDayNum(validUntil);
    return ago <= 0 ? 'venceu hoje' : `venceu há ${ago} ${ago === 1 ? 'dia' : 'dias'}`;
  }
  if (d <= 0) return 'vence hoje';
  return d === 1 ? 'vence amanhã' : `vence em ${d} dias`;
}

/* ---------- Placas ---------- */

export const normalizePlate = (value: string) => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const OLD = /^[A-Z]{3}[0-9]{4}$/;
const MERCOSUL = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/;
export function plateFormat(value: string): PlateFormat | null {
  const p = normalizePlate(value);
  return MERCOSUL.test(p) ? 'mercosul' : OLD.test(p) ? 'old' : null;
}
/** Conversão oficial: o 5º caractere (dígito 0–9) vira letra A–J no Mercosul, e o contrário. */
export function convertPlate(value: string): string | null {
  const p = normalizePlate(value);
  if (OLD.test(p)) return p.slice(0, 4) + String.fromCharCode(65 + Number(p[4])) + p.slice(5);
  if (MERCOSUL.test(p)) { const n = p.charCodeAt(4) - 65; return n >= 0 && n <= 9 ? p.slice(0, 4) + n + p.slice(5) : null; }
  return null;
}
/** "ABC-1234" ou "ABC1D23". */
export const displayPlate = (value: string) => { const p = normalizePlate(value); return plateFormat(p) === 'old' ? `${p.slice(0, 3)}-${p.slice(3)}` : p; };

/** Trocas comuns de leitura: 0↔O↔D, 1↔I, 8↔B, 5↔S, 2↔Z. */
export const CONFUSIONS: string[][] = [['0', 'O', 'D'], ['1', 'I'], ['8', 'B'], ['5', 'S'], ['2', 'Z']];
export const confusable = (a: string, b: string) => a === b || CONFUSIONS.some(set => set.includes(a) && set.includes(b));

export interface PlateComparison { match: 'exact' | 'similar'; diffs: number[]; listed: string }
/**
 * Compara a leitura com a placa da lista. Igual (também na conversão antigo ↔ Mercosul) = exata.
 * Uma única posição trocada por erro comum de leitura = parecida (vira atenção), a não ser que o alerta peça "só placa exata".
 */
export function comparePlate(readValue: string, listedValue: string, exactOnly = false): PlateComparison | null {
  const read = normalizePlate(readValue), listed = normalizePlate(listedValue);
  if (!read || !listed) return null;
  const forms = [listed, convertPlate(listed)].filter((x): x is string => !!x);
  if (forms.includes(read)) return { match: 'exact', diffs: [], listed };
  if (exactOnly) return null;
  for (const f of forms) {
    if (f.length !== read.length) continue;
    const diffs = [...f].map((c, i) => (c === read[i] ? -1 : i)).filter(i => i >= 0);
    if (diffs.length === 1 && confusable(f[diffs[0]], read[diffs[0]])) return { match: 'similar', diffs, listed: f };
  }
  return null;
}

/** Fragmento com "?" (um caractere qualquer). Com 7 caracteres compara a placa inteira; mais curto, qualquer trecho. */
export function fragmentMatches(fragment: string, plateValue: string) {
  const f = String(fragment ?? '').toUpperCase().replace(/[^A-Z0-9?]/g, '');
  const plate = normalizePlate(plateValue);
  if (!f) return true;
  const re = new RegExp((f.length >= 7 ? '^' : '') + f.replace(/\?/g, '.') + (f.length >= 7 ? '$' : ''));
  if (re.test(plate)) return true;
  const other = convertPlate(plate);
  return !!other && re.test(other);
}
export const fragmentProblem = (fragment: string) => {
  const f = fragment.toUpperCase().replace(/[^A-Z0-9?]/g, '');
  if (!f) return null;
  if (f.length < 3) return 'Use pelo menos 3 caracteres no pedaço da placa.';
  if (f.length > 7) return 'A placa tem 7 caracteres.';
  if (f.replace(/\?/g, '').length < 2) return 'Informe pelo menos 2 caracteres conhecidos.';
  return null;
};
const sameText = (a: string, b: string) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' }) === 0;
/** Características: fragmento + modelo, cor e tipo (lista vazia = qualquer). */
export function featuresMatch(f: NonNullable<WatchEntry['features']>, read: Pick<PlateRead, 'plate' | 'vehicle'>) {
  if (!fragmentMatches(f.fragment, read.plate)) return false;
  if (f.models.length && !f.models.some(m => sameText(m, read.vehicle.model))) return false;
  if (f.colors.length && !f.colors.some(c => sameText(c, read.vehicle.color))) return false;
  if (f.types.length && !f.types.some(t => sameText(t, read.vehicle.type))) return false;
  return true;
}

/* ---------- Onde e quando ---------- */

/** Câmeras em que o alerta vale: as escolhidas, as das unidades, ou (vazio) todas as que o dono vê. */
export function entryCameraIds(e: Pick<WatchEntry, 'where' | 'companyId'>, visibleCameras: Pick<Camera, 'id' | 'unitId' | 'companyId'>[]) {
  const company = visibleCameras.filter(c => c.companyId === e.companyId);
  if (!e.where.cameraIds.length && !e.where.unitIds.length) return company.map(c => c.id);
  return company.filter(c => e.where.cameraIds.includes(c.id) || (!!c.unitId && e.where.unitIds.includes(c.unitId))).map(c => c.id);
}
const brParts = (iso: string) => { const d = new Date(Date.parse(iso) - 3 * 3600_000); return { weekday: d.getUTCDay(), hhmm: d.toISOString().slice(11, 16) }; };
/** O horário vale agora? Sem janelas = o dia todo. */
export function activeAt(windows: TimeWindow[], iso: string) {
  if (!windows.length) return true;
  const { weekday, hhmm } = brParts(iso);
  return windows.some(w => windowActive(w, weekday, hhmm));
}

/* ---------- Avaliação de uma leitura ---------- */

/** Passagens da mesma placa em até 10 minutos viram um alerta só. */
export const GROUP_MS = 10 * 60_000;

export interface WatchMatchResult { entry: WatchEntry; match: WatchMatch; severity: Severity; diffs: number[]; listed: string; passes: PlateRead[] }

/**
 * O que uma leitura de placa dispara: alertas de placa (exata ou parecida), de características e de comportamento.
 * `recent` são as leituras anteriores (para o comportamento). Só alertas ativos, na câmera e no horário certos.
 */
export function evaluateRead(read: PlateRead, entries: WatchEntry[], cameraIdsOf: (e: WatchEntry) => string[], recent: PlateRead[], nowIso: string): WatchMatchResult[] {
  const out: WatchMatchResult[] = [];
  for (const e of entries) {
    if (e.kind === 'person' || watchStatusNow(e, nowIso) !== 'active') continue;
    if (e.companyId !== read.companyId) continue;
    if (!cameraIdsOf(e).includes(read.cameraId) || !activeAt(e.where.windows, read.at)) continue;
    if (e.kind === 'plate' && e.plate) {
      const cmp = comparePlate(read.plate, e.plate.text, e.plate.exactOnly);
      if (cmp) out.push({ entry: e, match: cmp.match, severity: cmp.match === 'similar' ? 'warning' : e.priority, diffs: cmp.diffs, listed: cmp.listed, passes: [read] });
    } else if (e.kind === 'features' && e.features) {
      if (featuresMatch(e.features, read)) out.push({ entry: e, match: 'features', severity: e.priority, diffs: [], listed: e.features.fragment, passes: [read] });
    } else if (e.kind === 'behavior' && e.behavior) {
      const cams = new Set(cameraIdsOf(e));
      const from = Date.parse(read.at) - e.behavior.minutes * 60_000;
      const passes = [...recent, read]
        .filter(r => r.plate === read.plate && cams.has(r.cameraId) && Date.parse(r.at) >= from && Date.parse(r.at) <= Date.parse(read.at) && activeAt(e.where.windows, r.at))
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      const unique = passes.filter((r, i) => passes.findIndex(x => x.id === r.id) === i);
      if (unique.length >= e.behavior.passes) out.push({ entry: e, match: 'behavior', severity: e.priority, diffs: [], listed: read.plate, passes: unique });
    }
  }
  return out;
}

/** Alerta em aberto da mesma placa e do mesmo cadastro nos últimos 10 minutos (para juntar a passagem nova). */
export function groupTarget(hits: WatchHit[], entryId: string, plate: string, atIso: string) {
  return hits.find(h => h.entryId === entryId && h.status === 'pending' && h.read?.text === plate
    && Date.parse(atIso) - Date.parse(h.passes[h.passes.length - 1]?.at ?? h.at) <= GROUP_MS && Date.parse(atIso) >= Date.parse(h.at)) ?? null;
}

/** "Por onde passou": leituras da placa nas últimas 24 h nas câmeras dadas. */
export function trail(reads: PlateRead[], plate: string, cameraIds: Set<string>, nowIso: string, hours = 24) {
  const from = Date.parse(nowIso) - hours * 3600_000;
  const p = normalizePlate(plate);
  return reads.filter(r => r.plate === p && cameraIds.has(r.cameraId) && Date.parse(r.at) >= from && Date.parse(r.at) <= Date.parse(nowIso))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/* ---------- Possíveis clones ---------- */

/** Velocidade acima disto, em linha reta, vira "possível clone" (limite a calibrar). */
export const CLONE_KMH = 150;
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371, rad = (x: number) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
/** Pares de erro comum que a referência exclui: 0↔A, 8↔I, 1↔B (aqui também os de CONFUSIONS). */
const CLONE_NOISE: string[][] = [['0', 'A'], ['8', 'I'], ['1', 'B'], ...CONFUSIONS];
/** As duas placas só diferem por um erro comum de leitura (fica fora por padrão). */
export function onlyReadNoise(a: string, b: string) {
  const x = normalizePlate(a), y = normalizePlate(b);
  if (x.length !== y.length || x === y) return false;
  const diffs = [...x].map((c, i) => (c === y[i] ? -1 : i)).filter(i => i >= 0);
  return diffs.length === 1 && CLONE_NOISE.some(set => set.includes(x[diffs[0]]) && set.includes(y[diffs[0]]));
}
/** Duas passagens da mesma placa são um possível clone? Devolve distância, minutos e velocidade. */
export function cloneCheck(a: { lat: number; lng: number; at: string }, b: { lat: number; lng: number; at: string }, limitKmh = CLONE_KMH) {
  const km = distanceKm(a, b);
  const minutes = Math.abs(Date.parse(b.at) - Date.parse(a.at)) / 60_000;
  const speed = minutes > 0 ? km / (minutes / 60) : km > 1 ? Infinity : 0;
  return { suspicious: km >= 5 && speed > limitKmh, distanceKm: Math.round(km * 10) / 10, minutes: Math.round(minutes), speedKmh: Number.isFinite(speed) ? Math.round(speed) : 9999 };
}

/* ---------- Estatística ---------- */

/** Últimos 30 dias de um alerta: avisos, confirmados e falsos. */
export function last30(hits: WatchHit[], entryId: string, nowIso: string) {
  const from = Date.parse(nowIso) - 30 * DAY;
  const mine = hits.filter(h => h.entryId === entryId && Date.parse(h.at) >= from);
  return { total: mine.length, passes: mine.reduce((t, h) => t + Math.max(1, h.passes.length), 0), confirmed: mine.filter(h => h.status === 'confirmed').length, dismissed: mine.filter(h => h.status === 'dismissed').length, pending: mine.filter(h => h.status === 'pending').length };
}

/* ---------- Validação do cadastro ---------- */

export type WatchDraft = Pick<WatchEntry, 'kind' | 'category' | 'categoryNote' | 'priority' | 'reason' | 'basis' | 'plate' | 'features' | 'behavior' | 'where' | 'notify' | 'share' | 'validUntil'>
  & { person: { reference: string; name: string; photos: Array<{ quality: { face: boolean; frontal: boolean; sharp: boolean } }> } | null };

/** Problema no cadastro: [id do campo, mensagem] ou null. Sem categoria, motivo e validade não salva. */
export function watchProblem(d: WatchDraft, nowIso: string): [string, string] | null {
  if (!d.category) return ['wl-category', 'Escolha a categoria.'];
  if (!watchCategories[d.category]?.kinds.includes(d.kind)) return ['wl-category', 'Esta categoria não vale para este tipo de alerta.'];
  if (d.category === 'other' && d.categoryNote.trim().length < 3) return ['wl-category-note', 'Descreva a categoria "Outro".'];
  if (d.kind === 'plate') {
    if (!d.plate || !plateFormat(d.plate.text)) return ['wl-plate', 'Placa inválida. Use o formato antigo (ABC-1234) ou Mercosul (ABC1D23).'];
  }
  if (d.kind === 'features') {
    const f = d.features;
    if (!f) return ['wl-fragment', 'Informe as características.'];
    const fp = fragmentProblem(f.fragment);
    if (fp) return ['wl-fragment', fp];
    if (!f.fragment.trim() && !f.models.length && !f.colors.length && !f.types.length) return ['wl-fragment', 'Informe pelo menos um critério: pedaço da placa, modelo, cor ou tipo.'];
    if (!f.fragment.trim() && f.models.length + f.colors.length + f.types.length < 2) return ['wl-fragment', 'Sem pedaço da placa, combine pelo menos dois critérios (ex.: modelo e cor).'];
  }
  if (d.kind === 'behavior') {
    const b = d.behavior;
    if (!b || !Number.isInteger(b.passes) || b.passes < 2 || b.passes > 20) return ['wl-passes', 'Número de passagens: de 2 a 20.'];
    if (!Number.isInteger(b.minutes) || b.minutes < 1 || b.minutes > 24 * 60) return ['wl-minutes', 'Intervalo: de 1 minuto a 24 horas.'];
  }
  if (d.kind === 'person') {
    const p = d.person;
    if (!p || p.reference.trim().length < 3) return ['wl-reference', 'Informe a referência interna (ex.: PES-0007).'];
    if (!p.photos.length) return ['wl-photos', 'Envie de 1 a 5 fotos do rosto.'];
    if (p.photos.length > 5) return ['wl-photos', 'No máximo 5 fotos.'];
    if (p.photos.some(f => !photoOk(f.quality))) return ['wl-photos', 'Alguma foto não passou na conferência (rosto visível, de frente e nítido). Troque a foto.'];
    if (!d.basis.trim()) return ['wl-basis', 'Informe a base do cadastro (B.O., pedido da família ou decisão da administração).'];
  }
  if (d.reason.trim().length < 5) return ['wl-reason', 'Escreva o motivo (ex.: número do B.O.).'];
  if (!d.validUntil) return ['wl-valid', 'Informe a validade.'];
  const days = daysLeft(d.validUntil, nowIso);
  if (Date.parse(d.validUntil) <= Date.parse(nowIso)) return ['wl-valid', 'A validade precisa ser no futuro.'];
  if (days > maxDaysFor(d.kind) + 1) return ['wl-valid', d.kind === 'person' ? 'Pessoa: validade de no máximo 90 dias (renovável).' : 'Validade de no máximo 1 ano.'];
  return null;
}
export const photoOk = (q: { face: boolean; frontal: boolean; sharp: boolean }) => q.face && q.frontal && q.sharp;
export function photoProblemText(q: { face: boolean; frontal: boolean; sharp: boolean }) {
  if (!q.face) return 'Nenhum rosto encontrado.';
  if (!q.frontal) return 'O rosto não está de frente.';
  if (!q.sharp) return 'A foto está tremida ou desfocada.';
  return null;
}

/* ---------- Número ---------- */

export function nextWatchNumber(year: number, entries: Array<Pick<WatchEntry, 'number' | 'companyId'>>, companyId: string) {
  const prefix = `LST-${year}-`;
  const max = entries.filter(e => e.companyId === companyId && e.number.startsWith(prefix)).reduce((m, e) => Math.max(m, Number(e.number.slice(prefix.length)) || 0), 0);
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
}
export function nextPersonReference(entries: Array<Pick<WatchEntry, 'person' | 'companyId'>>, companyId: string) {
  const max = entries.filter(e => e.companyId === companyId && e.person).reduce((m, e) => Math.max(m, Number(e.person!.reference.replace(/\D/g, '')) || 0), 0);
  return `PES-${String(max + 1).padStart(4, '0')}`;
}

/* ---------- Importação de planilha ---------- */

export const IMPORT_TEMPLATE = 'placa;categoria;motivo;validade;prioridade\nABC1D23;Furto ou roubo;B.O. 1234/2026;2027-03-01;critica\n';
const categoryByLabel = (v: string) => watchCategoryKeys.find(k => sameText(watchCategories[k].label, v.trim()) || k === v.trim().toLowerCase()) ?? null;
const priorityByLabel = (v: string): Severity | null => {
  const t = v.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return t === 'critica' || t === 'critical' ? 'critical' : t === 'atencao' || t === 'warning' ? 'warning' : t === 'informativa' || t === 'info' ? 'info' : t === '' ? null : null;
};
export interface ImportRow { line: number; plate: string; category: WatchCategory | null; reason: string; validUntil: string; priority: Severity | null; errors: string[] }
/** Lê a planilha (CSV com ";" ou ",") e mostra os erros antes de salvar. Datas AAAA-MM-DD ou DD/MM/AAAA. */
export function parseImport(text: string, nowIso: string, existingPlates: string[] = []): ImportRow[] {
  const lines = text.replace(/\r/g, '').split('\n').map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const sep = lines[0].includes(';') ? ';' : ',';
  const body = /placa/i.test(lines[0]) ? lines.slice(1) : lines;
  const seen = new Set(existingPlates.map(normalizePlate));
  return body.map((l, i) => {
    const [plateRaw = '', cat = '', reason = '', valid = '', prio = ''] = l.split(sep).map(x => x.trim());
    const plate = normalizePlate(plateRaw);
    const errors: string[] = [];
    if (!plateFormat(plate)) errors.push('placa inválida');
    else if (seen.has(plate)) errors.push('placa repetida');
    const category = categoryByLabel(cat);
    if (!category) errors.push('categoria desconhecida');
    else if (!watchCategories[category].kinds.includes('plate')) errors.push('categoria não vale para placa');
    if (reason.length < 5) errors.push('motivo curto');
    const m = valid.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const day = m ? `${m[3]}-${m[2]}-${m[1]}` : valid;
    const validUntil = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T23:59:00-03:00`).toISOString() : '';
    if (!validUntil) errors.push('validade inválida');
    else if (Date.parse(validUntil) <= Date.parse(nowIso)) errors.push('validade no passado');
    else if (daysLeft(validUntil, nowIso) > MAX_VALID_DAYS + 1) errors.push('validade acima de 1 ano');
    const priority = priorityByLabel(prio) ?? (category ? watchCategories[category].priority : null);
    if (prio && !priorityByLabel(prio)) errors.push('prioridade desconhecida');
    if (plateFormat(plate)) seen.add(plate);
    return { line: i + (body === lines ? 1 : 2), plate, category, reason, validUntil, priority, errors };
  });
}

/* ---------- Quem pode o quê ---------- */

export interface WatchActor { id: string; tier: string; role: string; companyId: string | null; permissions: string[] }
const platform = (u: WatchActor) => u.tier === 'plataforma';
/** Ver a lista de alertas de placas: administrador e coordenador (lists.view). */
export const canViewLists = (u: WatchActor) => platform(u) || u.permissions.includes('lists.view');
/** Ver e cadastrar pessoas (e a galeria de fotos): só quem tem faces.manage. */
export const canPeople = (u: WatchActor) => platform(u) || u.permissions.includes('faces.manage');
/** Avaliar possíveis clones. */
export const canClones = (u: WatchActor) => platform(u) || u.permissions.includes('clones.review');
/** Importar planilha e compartilhar com parceiros: administrador. */
export const isCompanyAdmin = (u: WatchActor) => platform(u) || (u.role === 'admin' && u.permissions.includes('plates.lists'));

/** Pode editar este alerta? Recebido de fora: ninguém daqui. Coordenador: só os dele ou dos grupos que coordena. */
export function canEditEntry(u: WatchActor, e: Pick<WatchEntry, 'kind' | 'origin' | 'companyId' | 'createdById' | 'notify'>, groups: Pick<Group, 'id' | 'coordinatorId'>[]) {
  if (e.origin) return false;
  if (platform(u)) return true;
  if (u.companyId !== e.companyId) return false;
  if (e.kind === 'person') return u.permissions.includes('faces.manage');
  if (!u.permissions.includes('plates.lists')) return false;
  if (u.role === 'admin') return true;
  const mine = new Set(groups.filter(g => g.coordinatorId === u.id).map(g => g.id));
  return e.createdById === u.id || e.notify.groupIds.some(id => mine.has(id));
}

/** Alertas que a pessoa vê na lista. Pessoas só com faces.manage; "Só eu" só o dono; "Meus grupos" quem é dos grupos. */
export function visibleEntries(u: WatchActor, entries: WatchEntry[], groups: Pick<Group, 'id' | 'userIds' | 'coordinatorId'>[]) {
  if (platform(u)) return entries;
  if (!canViewLists(u) && !canPeople(u)) return [];
  const myGroups = new Set(groups.filter(g => g.userIds.includes(u.id) || g.coordinatorId === u.id).map(g => g.id));
  return entries.filter(e => {
    if (e.companyId !== u.companyId) return false;
    if (e.kind === 'person' ? !canPeople(u) : !canViewLists(u)) return false;
    if (e.createdById === u.id || u.role === 'admin') return true;
    if (e.share === 'me') return false;
    if (e.share === 'groups') return e.notify.groupIds.some(id => myGroups.has(id));
    return true;
  });
}

/** Ordem da lista: vence logo primeiro (para renovar), depois críticas, depois mais novos. */
const prioRank: Record<Severity, number> = { critical: 0, warning: 1, info: 2 };
export function sortEntries(entries: WatchEntry[], nowIso: string) {
  return [...entries].sort((a, b) =>
    Number(expiresSoon(b, nowIso)) - Number(expiresSoon(a, nowIso)) || prioRank[a.priority] - prioRank[b.priority] || Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

/** Frase do alvo: "ABC1D23", "NUV?M4? · Hilux · Branca", "3 passagens em 20 min", "PES-0007". */
export function targetText(e: WatchEntry) {
  if (e.kind === 'plate') return displayPlate(e.plate?.text ?? '');
  if (e.kind === 'features') return [e.features?.fragment, ...(e.features?.models ?? []), ...(e.features?.colors ?? []), ...(e.features?.types ?? [])].filter(Boolean).join(' · ') || 'Qualquer veículo';
  if (e.kind === 'behavior') return `Qualquer veículo · ${e.behavior?.passes} passagens em ${e.behavior?.minutes} min`;
  return e.person ? [e.person.reference, e.person.name].filter(Boolean).join(' · ') : '';
}
/** Título da ocorrência gerada. */
export function hitTitle(e: WatchEntry, match: WatchMatch, plate?: string) {
  const cat = e.category === 'other' && e.categoryNote ? e.categoryNote : watchCategories[e.category].label;
  if (match === 'face') return `Lista · Possível correspondência · ${cat}`;
  if (match === 'behavior') return `Lista · Comportamento · ${displayPlate(plate ?? '')}`;
  if (match === 'similar') return `Lista · Placa parecida · ${normalizePlate(plate ?? '')}`;
  return `Lista · ${cat} · ${displayPlate(plate ?? '')}`;
}
