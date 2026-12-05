// Busca avançada e IA (Passo 8): regras puras usadas pelas telas e pelo servidor de exemplo.
// - entender o texto ("SUV escuro", "pessoa de camisa branca no jardim") em pílulas que dá para tirar ou trocar;
// - semelhança em palavras (Muito parecido, Parecido, Talvez), nunca número técnico;
// - buscar por foto respeitando a cor; rosto nunca entra aqui (seção 6 do PDF);
// - busca de placas com vários termos, "?" e "*", leituras parecidas e limite de período;
// - o que a lupa do topo oferece (placa ou descrição).
import type {
  AccessRequest, BoxRect, DayPart, Likeness, PlateKind, PlateExcludeGroup, PlateSearchQuery, RatingReason, SearchPeriodPreset, SearchTarget, SearchUnderstanding, CountObject
} from '../api/types';
import { CONFUSIONS, confusable, normalizePlate, plateFormat } from './watchlists';

const DAY = 86_400_000;
/** Sem acento, minúsculo, espaços simples. */
export const fold = (v: string) => (v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/* ---------- Vocabulário ---------- */

export const targetLabels: Record<SearchTarget, string> = { vehicle: 'veículo', person: 'pessoa', animal: 'animal', object: 'objeto', scene: 'cena' };
/** Tipo → rótulo e alvo. "carro" inclui SUV na busca. */
export const typeInfo: Record<string, { label: string; target: SearchTarget }> = {
  carro: { label: 'carro', target: 'vehicle' }, suv: { label: 'SUV', target: 'vehicle' }, caminhonete: { label: 'caminhonete', target: 'vehicle' },
  moto: { label: 'moto', target: 'vehicle' }, caminhao: { label: 'caminhão', target: 'vehicle' }, van: { label: 'van', target: 'vehicle' },
  onibus: { label: 'ônibus', target: 'vehicle' }, bicicleta: { label: 'bicicleta', target: 'vehicle' },
  cachorro: { label: 'cachorro', target: 'animal' }, gato: { label: 'gato', target: 'animal' },
  portao: { label: 'portão', target: 'scene' }, porta: { label: 'porta', target: 'scene' }, luz: { label: 'luz', target: 'scene' },
  objeto_chao: { label: 'objeto no chão', target: 'object' }, aglomeracao: { label: 'aglomeração', target: 'scene' }
};
export const vehicleTypeKeys = ['carro', 'suv', 'caminhonete', 'moto', 'caminhao', 'van', 'onibus', 'bicicleta'];
/** Cores (vocabulário fechado) e a cor para pintar a caixa na imagem de exemplo. */
export const colorInfo: Record<string, { label: string; hex: string; group: 'dark' | 'light' | 'other' }> = {
  preto: { label: 'preto', hex: '#1d1f22', group: 'dark' }, cinza: { label: 'cinza', hex: '#6b7075', group: 'dark' }, grafite: { label: 'grafite', hex: '#3c4045', group: 'dark' },
  branco: { label: 'branco', hex: '#f4f4f2', group: 'light' }, prata: { label: 'prata', hex: '#b9bec4', group: 'light' }, bege: { label: 'bege', hex: '#d8c7a5', group: 'light' },
  vermelho: { label: 'vermelho', hex: '#c0392b', group: 'other' }, azul: { label: 'azul', hex: '#2f5fa8', group: 'other' }, verde: { label: 'verde', hex: '#2e7d4f', group: 'other' },
  amarelo: { label: 'amarelo', hex: '#e2b628', group: 'other' }, marrom: { label: 'marrom', hex: '#6d4c35', group: 'other' }
};
export const colorKeys = Object.keys(colorInfo);
export const DARK_COLORS = ['preto', 'cinza', 'grafite'];
export const LIGHT_COLORS = ['branco', 'prata'];
/** Cor do cadastro de veículos ("Preta", "Branca") → cor da busca. */
export function colorFromVehicle(color: string): string | null {
  const c = fold(color);
  if (c.startsWith('pret')) return 'preto';
  if (c.startsWith('branc')) return 'branco';
  if (c.startsWith('vermelh')) return 'vermelho';
  if (c.startsWith('amarel')) return 'amarelo';
  if (c.startsWith('cinz')) return 'cinza';
  return colorKeys.find(k => c.startsWith(k.slice(0, 4))) ?? null;
}
/** Cor da busca → cor do cadastro de veículos (feminino, como em "Prata", "Branca"). */
export function vehicleColorName(color: string) {
  const map: Record<string, string> = { preto: 'Preta', branco: 'Branca', vermelho: 'Vermelha', amarelo: 'Amarela', cinza: 'Cinza', grafite: 'Cinza', prata: 'Prata', azul: 'Azul', verde: 'Verde', marrom: 'Marrom', bege: 'Bege' };
  return map[color] ?? color;
}
/** Modelo e tipo do cadastro de veículos → tipo da busca (SUV pelo modelo). */
export function typeFromVehicle(model: string, type: string): string {
  const m = fold(model), t = fold(type);
  if (/compass|t-cross|kicks|creta|renegade|hr-v|tracker|duster|tiggo/.test(m)) return 'suv';
  if (t.startsWith('caminhonete')) return 'caminhonete';
  if (t.startsWith('moto')) return 'moto';
  if (t.startsWith('caminh')) return 'caminhao';
  if (t.startsWith('van')) return 'van';
  if (t.startsWith('onibus')) return 'onibus';
  return 'carro';
}
/** Tipo da busca → tipo do cadastro (lista de alerta de Características). */
export function vehicleTypeName(type: string) {
  const map: Record<string, string> = { carro: 'Carro', suv: 'Carro', caminhonete: 'Caminhonete', moto: 'Moto', caminhao: 'Caminhão', van: 'Van', onibus: 'Ônibus' };
  return map[type] ?? null;
}
export const stateLabels: Record<string, string> = { parado: 'parado', andando: 'andando', aberto: 'aberto', apagada: 'apagada' };
export const detailLabels: Record<string, string> = {
  mochila: 'mochila', bone: 'boné', capacete: 'capacete', caixa: 'carregando caixa', entregador: 'entregador', bicicleta: 'de bicicleta',
  calcada: 'na calçada', faixa: 'na faixa', mudanca: 'de mudança', grupo: 'grupo de pessoas'
};

/** Palavras → atributos. A ordem importa: frases antes de palavras soltas. */
const WORDS: Array<[RegExp, (u: SearchUnderstanding) => void]> = [
  [/\b(caminhao|caminhoes) de mudanca\b|\bmudanca\b/, u => { setTarget(u, 'vehicle'); add(u.types, 'caminhao'); add(u.details, 'mudanca'); }],
  [/\bentregador(a|es)?\b|\bmotoboy\b/, u => { setTarget(u, 'person'); add(u.details, 'entregador'); }],
  [/\b(suv|suvs|utilitario esportivo)\b/, u => { setTarget(u, 'vehicle'); add(u.types, 'suv'); }],
  [/\b(caminhonete|caminhonetes|picape|pickup)\b/, u => { setTarget(u, 'vehicle'); add(u.types, 'caminhonete'); }],
  [/\b(caminhao|caminhoes)\b/, u => { setTarget(u, 'vehicle'); add(u.types, 'caminhao'); }],
  [/\b(moto|motos|motocicleta)\b/, u => { if (u.target !== 'person') { setTarget(u, 'vehicle'); add(u.types, 'moto'); } }],
  [/\b(van|vans|furgao)\b/, u => { setTarget(u, 'vehicle'); add(u.types, 'van'); }],
  [/\b(onibus|micro-onibus)\b/, u => { setTarget(u, 'vehicle'); add(u.types, 'onibus'); }],
  [/\b(carro|carros|automovel|automoveis)\b/, u => { setTarget(u, 'vehicle'); add(u.types, 'carro'); }],
  [/\b(veiculo|veiculos)\b/, u => setTarget(u, 'vehicle')],
  [/\b(bicicleta|bicicletas|bike|ciclista)\b/, u => { if (u.target === 'person') add(u.details, 'bicicleta'); else { setTarget(u, 'vehicle'); add(u.types, 'bicicleta'); } }],
  [/\b(pessoa|pessoas|homem|mulher|alguem|crianca|pedestre|morador|visitante)\b/, u => setTarget(u, 'person')],
  [/\b(cachorro|cachorros|cao|caes)\b/, u => { setTarget(u, 'animal'); add(u.types, 'cachorro'); }],
  [/\b(gato|gatos)\b/, u => { setTarget(u, 'animal'); add(u.types, 'gato'); }],
  [/\banima(l|is)\b/, u => setTarget(u, 'animal')],
  [/\b(portao|portoes|cancela)\b/, u => { setTarget(u, 'scene'); add(u.types, 'portao'); }],
  [/\bporta\b/, u => { setTarget(u, 'scene'); add(u.types, 'porta'); }],
  [/\b(luz|luzes|lampada) apagada?s?\b|\bapagad[ao]s?\b/, u => { setTarget(u, 'scene'); add(u.types, 'luz'); add(u.states, 'apagada'); }],
  [/\b(objeto|mala|caixa|sacola) (deixad[ao]|esquecid[ao]|abandonad[ao])|no chao\b/, u => { setTarget(u, 'object'); add(u.types, 'objeto_chao'); }],
  [/\b(aglomeracao|multidao|muita gente)\b/, u => { setTarget(u, 'scene'); add(u.types, 'aglomeracao'); }],
  [/\bgrupo de pessoas\b/, u => { setTarget(u, 'person'); add(u.details, 'grupo'); }],
  [/\bmochila\b/, u => { setTarget(u, 'person'); add(u.details, 'mochila'); }],
  [/\b(bone|chapeu)\b/, u => { setTarget(u, 'person'); add(u.details, 'bone'); }],
  [/\bcapacete\b/, u => { setTarget(u, 'person'); add(u.details, 'capacete'); }],
  [/\b(carregando|com) (uma )?caixa\b/, u => { setTarget(u, 'person'); add(u.details, 'caixa'); }],
  [/\b(parad[ao]s?|estacionad[ao]s?)\b/, u => add(u.states, 'parado')],
  [/\b(andando|passando|em movimento|correndo)\b/, u => add(u.states, 'andando')],
  [/\b(abert[ao]s?)\b/, u => add(u.states, 'aberto')],
  [/\b(na|pela|sobre a) calcada\b/, u => add(u.details, 'calcada')],
  [/\b(na|pela) faixa\b/, u => add(u.details, 'faixa')]
];
/** Termos sensíveis: não aparecem nas sugestões; só valem com o administrador ligando. */
export const SENSITIVE_TERMS = /\b(arma|armas|armado|armada|revolver|pistola|faca|facas|facao|briga|brigando|agressao|tiro)\b/;
const COLOR_WORDS: Array<[RegExp, string[]]> = [
  [/\b(escur[oa]s?)\b/, DARK_COLORS], [/\b(clar[oa]s?)\b/, LIGHT_COLORS],
  [/\b(pret[oa]s?)\b/, ['preto']], [/\b(cinza|cinzas|cinzento)\b/, ['cinza']], [/\bgrafite\b/, ['grafite']],
  [/\b(branc[oa]s?)\b/, ['branco']], [/\b(prata|prateado|prateada)\b/, ['prata']], [/\b(vermelh[oa]s?)\b/, ['vermelho']],
  [/\b(azul|azuis)\b/, ['azul']], [/\b(verde|verdes)\b/, ['verde']], [/\b(amarel[oa]s?)\b/, ['amarelo']], [/\b(marrom|marrons)\b/, ['marrom']], [/\bbege\b/, ['bege']]
];
const add = (list: string[], v: string) => { if (!list.includes(v)) list.push(v); };
const setTarget = (u: SearchUnderstanding, t: SearchTarget) => { if (!u.target || (u.target === 'person' && t === 'person')) u.target = t; };

export const emptyUnderstanding = (): SearchUnderstanding => ({ target: null, types: [], colors: [], bottomColors: [], states: [], details: [], sensitive: false });
export const isEmptyUnderstanding = (u: SearchUnderstanding) => !u.target && !u.types.length && !u.colors.length && !u.bottomColors.length && !u.states.length && !u.details.length && !u.sensitive;

/** Lugares que o texto pode dizer e as palavras que procuramos no nome das câmeras. */
export const PLACES: Array<{ word: string; match: RegExp; camera: RegExp }> = [
  { word: 'garagem', match: /\b(garagem|estacionamento|subsolo)\b/, camera: /garagem|estacionamento|subsolo/ },
  { word: 'portaria', match: /\b(portaria|entrada|portao principal|guarita)\b/, camera: /portaria|acesso|portao/ },
  { word: 'jardim', match: /\b(jardim|alameda|area verde)\b/, camera: /jardim|alameda/ },
  { word: 'recepção', match: /\b(recepcao|hall|saguao|lobby)\b/, camera: /recepcao|hall/ }
];

export interface ParsedDescription { understood: SearchUnderstanding; place: string | null; preset: SearchPeriodPreset | null; dayPart: DayPart | null }
/** Entende o texto livre em português. */
export function parseDescription(text: string): ParsedDescription {
  const t = ` ${fold(text)} `;
  const u = emptyUnderstanding();
  for (const [re, apply] of WORDS) if (re.test(t)) apply(u);
  // Cor: de roupa ("camisa branca", "calça jeans") ou do veículo/objeto.
  const top = /\b(camisa|camiseta|blusa|jaqueta|casaco|moletom|uniforme|roupa)\s+(\w+)/.exec(t);
  const bottom = /\b(calca|bermuda|short|saia)\s+(\w+)/.exec(t);
  const colorsIn = (word: string) => COLOR_WORDS.find(([re]) => re.test(` ${word} `))?.[1] ?? [];
  if (top || bottom) setTarget(u, 'person');
  if (top) for (const c of colorsIn(top[2])) add(u.colors, c);
  if (bottom) for (const c of bottom[2] === 'jeans' ? ['azul'] : colorsIn(bottom[2])) add(u.bottomColors, c);
  if (/\bjeans\b/.test(t) && !u.bottomColors.length && u.target === 'person') add(u.bottomColors, 'azul');
  if (!top) {
    let rest = t;
    if (bottom) rest = rest.replace(bottom[0], ' ');
    for (const [re, colors] of COLOR_WORDS) if (re.test(rest)) for (const c of colors) add(u.colors, c);
  }
  if (u.target === 'scene' && u.types.includes('portao') && !u.states.length) add(u.states, 'aberto');
  if (SENSITIVE_TERMS.test(t)) u.sensitive = true;
  if (u.target === 'vehicle' && u.types.includes('caminhao') && u.details.includes('mudanca')) u.types = ['caminhao'];
  const place = PLACES.find(p => p.match.test(t))?.word ?? null;
  const preset: SearchPeriodPreset | null = /\bontem\b/.test(t) ? 'yesterday' : /\b(hoje|agora ha pouco)\b/.test(t) ? 'today' : /\b(ultima hora|agora)\b/.test(t) ? 'last_hour' : /\b(semana|7 dias|sete dias)\b/.test(t) ? '7d' : null;
  const dayPart: DayPart | null = /\b(noite|madrugada|anoitecer)\b/.test(t) ? 'night' : /\b(manha|cedo)\b/.test(t) ? 'morning' : /\btarde\b/.test(t) ? 'afternoon' : null;
  return { understood: u, place, preset, dayPart };
}
/** Câmeras cujo nome, unidade ou ponto combinam com o lugar dito no texto. */
export function camerasForPlace(word: string, cameras: Array<{ id: string; name: string; unit?: string; point?: string }>) {
  const p = PLACES.find(x => x.word === word);
  if (!p) return [];
  return cameras.filter(c => p.camera.test(fold(`${c.name} ${c.unit ?? ''} ${c.point ?? ''}`))).map(c => c.id);
}

/* ---------- Pílulas "Entendi assim" ---------- */

export type PillKind = 'target' | 'type' | 'color' | 'bottom' | 'state' | 'detail' | 'sensitive';
export interface Pill { id: string; kind: PillKind; label: string; values: string[]; alternatives: Array<{ label: string; values: string[] }> }
const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));
export function colorPhrase(colors: string[], prefix = 'cor') {
  if (sameSet(colors, DARK_COLORS)) return `${prefix} escura (preto, cinza, grafite)`;
  if (sameSet(colors, LIGHT_COLORS)) return `${prefix} clara (branco, prata)`;
  return `${prefix} ${colors.map(c => colorInfo[c]?.label ?? c).join(' ou ')}`;
}
/** O que a IA entendeu, em pílulas. Clicar tira; as alternativas trocam (ex.: cor escura → preto). */
export function understandingPills(u: SearchUnderstanding): Pill[] {
  const pills: Pill[] = [];
  if (u.target) pills.push({ id: 'target', kind: 'target', label: targetLabels[u.target], values: [u.target], alternatives: [] });
  for (const t of u.types) {
    const alts = u.target === 'vehicle' ? vehicleTypeKeys.filter(k => k !== t).slice(0, 5).map(k => ({ label: `tipo ${typeInfo[k].label}`, values: [k] })) : [];
    pills.push({ id: `type:${t}`, kind: 'type', label: u.target === 'vehicle' ? `tipo ${typeInfo[t]?.label ?? t}` : typeInfo[t]?.label ?? t, values: [t], alternatives: alts });
  }
  if (u.colors.length) {
    const prefix = u.target === 'person' ? 'roupa de cima' : 'cor';
    const alts = u.colors.length > 1 ? u.colors.map(c => ({ label: `${prefix} ${colorInfo[c]?.label ?? c}`, values: [c] })) : [];
    pills.push({ id: 'colors', kind: 'color', label: colorPhrase(u.colors, prefix), values: u.colors, alternatives: alts });
  }
  if (u.bottomColors.length) pills.push({ id: 'bottom', kind: 'bottom', label: colorPhrase(u.bottomColors, 'roupa de baixo'), values: u.bottomColors, alternatives: [] });
  if (u.target === 'vehicle' && !u.states.length) pills.push({ id: 'state:any', kind: 'state', label: 'parado ou andando', values: [], alternatives: [{ label: 'parado', values: ['parado'] }, { label: 'andando', values: ['andando'] }] });
  for (const s of u.states) pills.push({ id: `state:${s}`, kind: 'state', label: stateLabels[s] ?? s, values: [s], alternatives: [] });
  for (const d of u.details) pills.push({ id: `detail:${d}`, kind: 'detail', label: detailLabels[d] ?? d, values: [d], alternatives: [] });
  if (u.sensitive) pills.push({ id: 'sensitive', kind: 'sensitive', label: 'termo sensível', values: [], alternatives: [] });
  return pills;
}
/** Tira uma pílula (ou troca pelos valores da alternativa). Tirar o alvo limpa tudo. */
export function applyPill(u: SearchUnderstanding, pill: Pill, replaceWith?: string[]): SearchUnderstanding {
  const next: SearchUnderstanding = { ...u, types: [...u.types], colors: [...u.colors], bottomColors: [...u.bottomColors], states: [...u.states], details: [...u.details] };
  switch (pill.kind) {
    case 'target': return emptyUnderstanding();
    case 'type': next.types = next.types.filter(t => !pill.values.includes(t)); if (replaceWith) next.types.push(...replaceWith); break;
    case 'color': next.colors = replaceWith ?? []; break;
    case 'bottom': next.bottomColors = replaceWith ?? []; break;
    case 'state': next.states = next.states.filter(s => !pill.values.includes(s)); if (replaceWith) next.states.push(...replaceWith); break;
    case 'detail': next.details = next.details.filter(d => !pill.values.includes(d)); break;
    case 'sensitive': next.sensitive = false; break;
  }
  return next;
}
/** "veículo · SUV · cor escura". */
export const understandingText = (u: SearchUnderstanding) => understandingPills(u).filter(p => p.id !== 'state:any').map(p => p.label.replace(/^tipo /, '')).join(' · ');

/** Sugestões do campo, pelo tipo de empresa. Termos sensíveis nunca aparecem aqui. */
export function suggestionsFor(companyType: string | null | undefined): string[] {
  if (companyType === 'empresa' || companyType === 'grupo') return ['pessoa com mochila na recepção', 'pessoa de camisa branca', 'van de entregas', 'porta aberta à noite', 'SUV escuro'];
  if (companyType === 'loja') return ['pessoa com mochila perto do caixa', 'pessoa de boné', 'grupo de pessoas', 'moto parada na calçada'];
  return ['SUV escuro', 'pessoa de camisa branca no jardim', 'moto parada na calçada', 'portão aberto à noite', 'caminhão de mudança', 'entregador de moto na portaria'];
}

/** O que a busca entende (para a ajuda da tela). */
export const searchHelp: Array<{ subject: string; understands: string; not: string }> = [
  { subject: 'Veículos', understands: 'Tipo (carro, SUV, moto, caminhão, van, ônibus, bicicleta), cor, parado ou andando, na calçada ou na faixa', not: 'Placa (use a Busca de placas), ano, marca exata' },
  { subject: 'Pessoas', understands: 'Cor da roupa (parte de cima e de baixo), mochila, boné, capacete, carregando caixa, de bicicleta, grupo de pessoas', not: 'Quem é a pessoa, nome, idade, intenção ("suspeito")' },
  { subject: 'Cena', understands: 'Portão aberto, luz apagada, objeto deixado no chão, aglomeração, animal', not: 'O que aconteceu antes ou depois (veja o vídeo)' }
];

/* ---------- Período ---------- */

export const searchPeriodLabels: Record<SearchPeriodPreset, string> = { last_hour: 'Última hora', today: 'Hoje', yesterday: 'Ontem', '7d': '7 dias', retention: 'Até o fim da guarda', custom: 'Personalizado' };
/** Início do dia (Brasília) de um instante. */
const brMidnight = (ms: number) => { const d = new Date(ms - 3 * 3600_000); d.setUTCHours(0, 0, 0, 0); return d.getTime() + 3 * 3600_000; };
/** Intervalo de um período rápido. "Hoje" termina no agora. */
export function searchPeriod(preset: Exclude<SearchPeriodPreset, 'custom'>, nowIso: string, retentionDays = 30): { from: string; to: string } {
  const now = Date.parse(nowIso), midnight = brMidnight(now);
  const iso = (ms: number) => new Date(ms).toISOString();
  switch (preset) {
    case 'last_hour': return { from: iso(now - 3600_000), to: nowIso };
    case 'today': return { from: iso(midnight), to: nowIso };
    case 'yesterday': return { from: iso(midnight - DAY), to: iso(midnight - 1000) };
    case '7d': return { from: iso(midnight - 6 * DAY), to: nowIso };
    case 'retention': return { from: iso(midnight - (retentionDays - 1) * DAY), to: nowIso };
  }
}
/** Hora de Brasília (0–23) de um instante. */
export const brHour = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).getUTCHours();
export const isNight = (iso: string) => { const h = brHour(iso); return h < 6 || h >= 19; };
export function inDayPart(iso: string, part: DayPart | null | undefined) {
  if (!part) return true;
  const h = brHour(iso);
  return part === 'night' ? h < 6 || h >= 18 : part === 'morning' ? h >= 6 && h < 12 : h >= 12 && h < 18;
}
export const dayPartLabels: Record<DayPart, string> = { night: 'à noite', morning: 'de manhã', afternoon: 'à tarde' };

/* ---------- Semelhança ---------- */

export const likenessLabels: Record<Likeness, string> = { high: 'Muito parecido', medium: 'Parecido', low: 'Talvez' };
export const likenessTone: Record<Likeness, 'success' | 'warning' | 'neutral'> = { high: 'success', medium: 'warning', low: 'neutral' };
export const ratingReasons: Record<RatingReason, string> = { other_color: 'Outra cor', other_type: 'Outro tipo', nothing: 'Não tem nada' };
const likenessOrder: Likeness[] = ['high', 'medium', 'low'];
export const lowerLikeness = (l: Likeness): Likeness => likenessOrder[Math.min(2, likenessOrder.indexOf(l) + 1)];
export const likenessRank = (l: Likeness) => likenessOrder.indexOf(l);

/** Um objeto indexado pela IA (o servidor guarda tipo e cor em campos comuns, além do vetor). */
export interface IndexedObject {
  id: string; target: SearchTarget; type: string | null; color: string | null; bottomColor: string | null; states: string[]; details: string[]; night: boolean;
  /** 0–99, estável: quão nítida é a melhor foto do grupo. */
  quality: number;
}
const typeMatches = (wanted: string[], type: string | null) => !wanted.length || (!!type && (wanted.includes(type) || (wanted.includes('carro') && type === 'suv')));
/** Confere um objeto contra o que foi entendido. null = não aparece. */
export function matchObject(o: IndexedObject, u: SearchUnderstanding): { likeness: Likeness; reasons: string[]; caveat: string | null } | null {
  if (u.target && o.target !== u.target) return null;
  if (!typeMatches(u.types, o.type)) return null;
  if (u.colors.length && (!o.color || !u.colors.includes(o.color))) return null;
  if (u.bottomColors.length && (!o.bottomColor || !u.bottomColors.includes(o.bottomColor))) return null;
  if (u.states.some(s => !o.states.includes(s))) return null;
  if (u.details.some(d => !o.details.includes(d))) return null;
  const reasons: string[] = [];
  if (o.type && (u.types.length || u.target === 'vehicle')) reasons.push(`tipo ${typeInfo[o.type]?.label ?? o.type}`);
  if (o.color && u.colors.length) reasons.push(`${o.target === 'person' ? 'roupa' : 'cor'} ${o.color === 'cinza' && u.colors.length > 1 ? 'cinza-escuro' : colorInfo[o.color]?.label ?? o.color}`);
  if (o.bottomColor && u.bottomColors.length) reasons.push(`roupa de baixo ${colorInfo[o.bottomColor]?.label ?? o.bottomColor}`);
  for (const s of u.states) reasons.push(stateLabels[s] ?? s);
  for (const d of u.details) reasons.push(detailLabels[d] ?? d);
  if (!reasons.length) reasons.push(targetLabels[o.target]);
  let likeness: Likeness = o.quality >= 45 ? 'high' : o.quality >= 15 ? 'medium' : 'low';
  let caveat: string | null = null;
  if (o.night) { likeness = lowerLikeness(likeness); caveat = 'noite, imagem escura'; }
  if (u.sensitive) { likeness = 'low'; caveat = 'termo sensível: confira no vídeo, nunca é prova sozinho'; }
  return { likeness, reasons, caveat };
}
/** "Mais como este": compara com a origem. Com "manter a cor", só a mesma cor (ou do mesmo grupo claro/escuro). */
export function similarTo(source: Pick<IndexedObject, 'target' | 'type' | 'color' | 'bottomColor' | 'details'>, o: IndexedObject, opts: { keepColor: boolean; sameType: boolean }): { likeness: Likeness; reasons: string[]; caveat: string | null } | null {
  if (o.target !== source.target) return null;
  if (opts.sameType && source.type && !typeMatches([source.type], o.type)) return null;
  if (opts.keepColor && source.color && o.color !== source.color) return null;
  let points = 0;
  const reasons: string[] = [];
  if (source.type && o.type === source.type) { points += 2; reasons.push(`mesmo tipo (${typeInfo[o.type]?.label ?? o.type})`); }
  if (source.color && o.color === source.color) { points += 2; reasons.push(`mesma cor (${colorInfo[o.color]?.label ?? o.color})`); }
  else if (source.color && o.color && colorInfo[source.color]?.group === colorInfo[o.color]?.group && colorInfo[o.color]?.group !== 'other') points += 1;
  if (source.bottomColor && o.bottomColor === source.bottomColor) { points += 1; reasons.push('mesma roupa de baixo'); }
  const shared = source.details.filter(d => o.details.includes(d));
  points += shared.length;
  for (const d of shared) reasons.push(detailLabels[d] ?? d);
  if (!reasons.length) reasons.push(`mesma forma (${targetLabels[o.target]})`);
  let likeness: Likeness = points >= 4 && o.quality >= 30 ? 'high' : points >= 2 ? 'medium' : 'low';
  let caveat: string | null = null;
  if (o.night) { likeness = lowerLikeness(likeness); caveat = 'noite, imagem escura'; }
  return { likeness, reasons, caveat };
}

/* ---------- Imagens de exemplo: o que há em cada cena e onde ---------- */

/** Objetos visíveis em cada cena ilustrativa (0 portaria, 1 garagem, 2 recepção, 3 jardim). Caixas de 0 a 1. */
export const SCENE_OBJECTS: Record<number, Array<{ box: BoxRect; target: SearchTarget; type: string | null; color: string | null; bottomColor: string | null; details: string[] }>> = {
  0: [
    { box: [0.25, 0.32, 0.145, 0.18], target: 'vehicle', type: 'suv', color: 'cinza', bottomColor: null, details: [] },
    { box: [0.2, 0.46, 0.4, 0.1], target: 'scene', type: 'portao', color: null, bottomColor: null, details: [] }
  ],
  1: [
    { box: [0.495, 0.31, 0.235, 0.23], target: 'vehicle', type: 'suv', color: 'preto', bottomColor: null, details: [] },
    { box: [0.68, 0.35, 0.24, 0.25], target: 'vehicle', type: 'carro', color: 'branco', bottomColor: null, details: [] }
  ],
  2: [
    { box: [0.53, 0.42, 0.12, 0.5], target: 'scene', type: 'porta', color: null, bottomColor: null, details: [] }
  ],
  3: [
    { box: [0.745, 0.39, 0.05, 0.16], target: 'person', type: null, color: 'branco', bottomColor: 'preto', details: [] }
  ]
};
/** Caixa para desenhar um objeto do índice na imagem da cena (veículo claro ou escuro, pessoa, portão…). */
export function boxFor(scene: number, target: SearchTarget, color: string | null, type: string | null): BoxRect {
  const s = ((scene % 4) + 4) % 4;
  if (target === 'vehicle') {
    if (s === 1) return color && colorInfo[color]?.group === 'light' ? SCENE_OBJECTS[1][1].box : SCENE_OBJECTS[1][0].box;
    if (s === 0) return type === 'moto' ? [0.27, 0.36, 0.08, 0.16] : type === 'caminhao' || type === 'van' ? [0.22, 0.25, 0.2, 0.27] : SCENE_OBJECTS[0][0].box;
    return [0.3, 0.4, 0.25, 0.3];
  }
  if (target === 'person') {
    if (s === 3) return SCENE_OBJECTS[3][0].box;
    if (s === 2) return [0.6, 0.45, 0.08, 0.38];
    if (s === 0) return [0.37, 0.34, 0.04, 0.16];
    return [0.4, 0.35, 0.06, 0.25];
  }
  if (target === 'animal') return s === 3 ? [0.86, 0.72, 0.08, 0.09] : [0.45, 0.7, 0.08, 0.1];
  if (target === 'object') return s === 2 ? [0.42, 0.78, 0.1, 0.1] : [0.5, 0.75, 0.1, 0.1];
  if (type === 'portao') return SCENE_OBJECTS[0][1].box;
  if (type === 'porta') return SCENE_OBJECTS[2][0].box;
  if (type === 'aglomeracao') return [0.45, 0.4, 0.3, 0.45];
  return [0.3, 0.3, 0.4, 0.4];
}
const area = (b: BoxRect) => Math.max(0, b[2]) * Math.max(0, b[3]);
/** Parte comum entre duas caixas, sobre a menor (0 a 1). */
export function overlap(a: BoxRect, b: BoxRect) {
  const x = Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]));
  const y = Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
  const min = Math.min(area(a), area(b));
  return min ? (x * y) / min : 0;
}
/** O que está dentro da caixa recortada numa imagem de câmera (null = nada reconhecido). Rosto nunca: pessoa = aparência. */
export function objectInBox(scene: number, box: BoxRect) {
  const objs = SCENE_OBJECTS[((scene % 4) + 4) % 4] ?? [];
  let best: (typeof objs)[number] | null = null, score = 0.25;
  for (const o of objs) { const v = overlap(o.box, box); if (v > score) { score = v; best = o; } }
  return best ? { target: best.target, type: best.type, color: best.color, bottomColor: best.bottomColor, details: [...best.details] } : null;
}
/** Caixa válida (dentro da imagem, com tamanho mínimo). */
export const boxProblem = (b: BoxRect | null | undefined) =>
  !b || b.some(v => !Number.isFinite(v)) || b[2] < 0.02 || b[3] < 0.02 || b[0] < 0 || b[1] < 0 || b[0] + b[2] > 1.001 || b[1] + b[3] > 1.001 ? 'Marque o objeto com uma caixa.' : null;
/** Manter a cor fica ligado por padrão para veículos. */
export const defaultKeepColor = (target: SearchTarget | null) => target === 'vehicle';
/** Fotos de busca enviadas ficam só 24 h. */
export const UPLOAD_HOURS = 24;
/** Agrupamento: fotos da mesma câmera em até 10 s com semelhança alta viram um resultado. */
export const GROUP_SECONDS = 10;
/** "Por onde passou" sem placa: a mesma descrição nas câmeras vizinhas em ±15 min. */
export const TRAIL_MINUTES = 15;
/** Itens por bloco ("carrega mais ao rolar"). */
export const PAGE_SIZE = 24;
/** "Ver vídeo (30 s)": abre a gravação 30 s antes. */
export const VIDEO_LEAD_SECONDS = 30;

/** Endereço de /gravacoes para ver o momento (30 s antes) ou já com o corte marcado (±30 s). */
export function recordingLink(cameraId: string, atIso: string, opts: { clip?: boolean } = {}) {
  const shift = (sec: number) => new Date(Date.parse(atIso) + sec * 1000);
  const br = (d: Date) => new Date(d.getTime() - 3 * 3600_000).toISOString();
  const start = br(shift(-VIDEO_LEAD_SECONDS)), end = br(shift(VIDEO_LEAD_SECONDS));
  const q = new URLSearchParams({ camera: cameraId, date: start.slice(0, 10), time: start.slice(11, 19) });
  if (opts.clip) { q.set('ate', end.slice(11, 19)); q.set('corte', '1'); }
  return `/gravacoes?${q}`;
}

/* ---------- Busca de placas ---------- */

/** Pedaço da placa: até 7 dias por busca. Placa inteira: até o fim da guarda. */
export const PLATE_FRAGMENT_DAYS = 7;
export const plateKindLabels: Record<PlateKind, string> = { mercosul: 'Mercosul', old: 'Padrão antigo', foreign: 'Estrangeira', partial: 'Incompleta' };
export const excludeGroupLabels = (residentLabel = 'Moradores'): Record<PlateExcludeGroup, string> => ({ residents: `${residentLabel} cadastrados`, providers: 'Prestadores', fleet: 'Frota da empresa' });
/** Termo digitado: só letras, números, "?" e "*". */
export const normalizeTerm = (v: string) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9?*]/g, '');
/** Placa inteira, pedaço (com ? ou *) ou inválido. */
export function termKind(term: string): 'full' | 'fragment' | 'invalid' {
  const t = normalizeTerm(term);
  if (!t) return 'invalid';
  if (!/[?*]/.test(t)) return plateFormat(t) ? 'full' : t.length >= 2 && t.length < 7 ? 'fragment' : 'invalid';
  if (t.replace(/[?*]/g, '').length < 2) return 'invalid';
  if (t.includes('*') && (t.indexOf('*') !== t.length - 1 || t.split('*').length > 2)) return 'invalid';
  if (!t.includes('*') && t.length !== 7) return 'invalid';
  return 'fragment';
}
/** Tipo da placa lida. */
export function plateKindOf(plate: string): PlateKind {
  const p = String(plate ?? '').toUpperCase();
  if (p.includes('?') || p.length < 7) return 'partial';
  if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(p)) return 'mercosul';
  if (/^[A-Z]{3}\d{4}$/.test(p)) return 'old';
  return 'foreign';
}
/** Leitura completa (sem "?"). */
export const isFullPlate = (plate: string) => !String(plate).includes('?') && String(plate).length === 7;
export interface TermMatch { matched: number[]; changed: number[]; why: string; whyNote: string | null }
/**
 * Confere uma placa lida contra um termo. Placa inteira: igual, ou parecida (uma troca comum de leitura).
 * Pedaço: "?" = um caractere, "*" = o resto (e um pedaço sem curinga vale como "contém").
 */
export function matchTerm(termRaw: string, plateRaw: string, similar: boolean): TermMatch | null {
  const term = normalizeTerm(termRaw), plate = String(plateRaw ?? '').toUpperCase();
  const kind = termKind(term);
  if (kind === 'invalid') return null;
  if (kind === 'full') {
    if (plate === term) return { matched: [...plate].map((_, i) => i), changed: [], why: 'Placa pedida', whyNote: null };
    if (!similar || plate.length !== term.length) return null;
    const diffs = [...term].map((ch, i) => (ch === plate[i] ? -1 : i)).filter(i => i >= 0);
    if (diffs.length !== 1 || !confusable(term[diffs[0]], plate[diffs[0]])) return null;
    const i = diffs[0];
    return { matched: [...plate].map((_, k) => k).filter(k => k !== i), changed: [i], why: `Parecida com ${term}`, whyNote: `${plate[i]} no lugar de ${term[i]}` };
  }
  if (term.endsWith('*')) {
    const head = term.slice(0, -1);
    if (plate.length < head.length) return null;
    const ok = [...head].every((ch, i) => ch === '?' || ch === plate[i]);
    if (!ok) return null;
    return { matched: [...head].map((ch, i) => (ch === '?' ? -1 : i)).filter(i => i >= 0), changed: [], why: head.includes('?') ? `Pedaço ${term}` : `Começa com ${head}`, whyNote: null };
  }
  if (term.includes('?')) {
    if (plate.length !== term.length) return null;
    const ok = [...term].every((ch, i) => ch === '?' || ch === plate[i]);
    if (!ok) return null;
    return { matched: [...term].map((ch, i) => (ch === '?' ? -1 : i)).filter(i => i >= 0), changed: [], why: `Pedaço ${term}`, whyNote: null };
  }
  const at = plate.indexOf(term);
  if (at < 0) return null;
  return { matched: [...term].map((_, i) => at + i), changed: [], why: `Contém ${term}`, whyNote: null };
}
/** Alguma placa da busca é pedaço? (aí o período não passa de 7 dias). */
export const hasFragment = (plates: string[]) => plates.some(p => termKind(p) === 'fragment');
/** Primeiro problema da busca de placas: [id do campo, mensagem]. Ids: ps-plates, ps-period. */
export function plateSearchProblem(q: Pick<PlateSearchQuery, 'plates' | 'from' | 'to' | 'vehicle'>): [string, string] | null {
  const terms = q.plates.map(normalizeTerm).filter(Boolean);
  const bad = terms.find(t => termKind(t) === 'invalid');
  if (bad) return ['ps-plates', `"${bad}" não é placa nem pedaço de placa. Use ? para um caractere e * para o resto.`];
  const hasVehicle = q.vehicle.types.length || q.vehicle.colors.length || q.vehicle.model.trim() || q.vehicle.plateKinds.length;
  if (!terms.length && !hasVehicle) return ['ps-plates', 'Digite pelo menos uma placa ou pedaço, ou escolha características do veículo.'];
  if (!q.from || !q.to || Number.isNaN(Date.parse(q.from)) || Number.isNaN(Date.parse(q.to)) || q.to < q.from) return ['ps-period', 'Período inválido.'];
  if ((hasFragment(terms) || !terms.length) && Date.parse(q.to) - Date.parse(q.from) > PLATE_FRAGMENT_DAYS * DAY + 60_000)
    return ['ps-period', `Com pedaço de placa ou só características, o período vai até ${PLATE_FRAGMENT_DAYS} dias por busca.`];
  return null;
}
/** Sentido da passagem pela câmera ('both' ou sem cadastro = não se sabe). */
export const senseOf = (cameraSense: string | null | undefined): 'in' | 'out' | null => (cameraSense === 'in' ? 'in' : cameraSense === 'out' ? 'out' : null);
export const senseLabels = { all: 'Todos', in: 'Entrando', out: 'Saindo' } as const;
/** Grupo do cadastro da portaria para "Deixar de fora". */
export function excludeGroupOf(v: { kind: string; label: string }): PlateExcludeGroup | null {
  if (/frota/i.test(v.label)) return 'fleet';
  if (v.kind === 'resident') return 'residents';
  if (v.kind === 'provider') return 'providers';
  return null;
}
/** Trocas comuns de leitura, para a ajuda: "0↔O↔D, 1↔I, 8↔B, 5↔S, 2↔Z". */
export const confusionsText = CONFUSIONS.map(set => set.join('↔')).join(', ');

/* ---------- Lupa do topo ---------- */

/** O que a lupa oferece primeiro: placa ("Buscar placa ABC1D23") ou descrição ("Buscar nas imagens: carro vermelho"). */
export function globalIntent(text: string): { kind: 'plate'; plate: string } | { kind: 'description'; text: string } | null {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const compact = normalizeTerm(raw);
  if (!/\s/.test(raw.replace(/-/, '')) && compact.length >= 4 && compact.length <= 8) {
    if (/[?*]/.test(compact) && termKind(compact) === 'fragment' && /\d/.test(compact)) return { kind: 'plate', plate: compact };
    if (plateFormat(normalizePlate(raw))) return { kind: 'plate', plate: normalizePlate(raw) };
  }
  const parsed = parseDescription(raw);
  return isEmptyUnderstanding(parsed.understood) || parsed.understood.sensitive ? null : { kind: 'description', text: raw };
}
/** Quantas buscas recentes a lupa mostra. */
export const RECENT_SEARCHES = 5;

/* ---------- Rosto (seção 6) ---------- */

/** Pedido de autoridade que permite buscar rosto: aprovado, de câmera, com quem pediu verificado e documento anexado. */
export function faceRequestEligible(r: Pick<AccessRequest, 'kind' | 'status' | 'requester' | 'attachments' | 'revoked'>) {
  return r.kind === 'camera' && r.status === 'approved' && r.requester.verified && r.attachments.length > 0 && !r.revoked;
}
/** Problema do pedido de busca de rosto (motivo obrigatório; foto no caso do pedido de autoridade). Ids: fs-reason, fs-photo. */
export function faceSearchProblem(input: { reason: string; needsPhoto: boolean; hasPhoto: boolean }): [string, string] | null {
  if (input.reason.trim().length < 10) return ['fs-reason', 'Escreva o motivo (pelo menos 10 letras). Ele vai para o registro de atividades e para a exportação.'];
  if (input.needsPhoto && !input.hasPhoto) return ['fs-photo', 'Envie a foto da pessoa que está no pedido.'];
  return null;
}
/** Dias para trás da busca de rosto ("Onde esta pessoa apareceu"). */
export const FACE_DAYS = 30;
/** Semelhança do rosto: % sempre como "possível correspondência". */
export const faceSimilarityText = (pct: number) => `${Math.round(pct)}% de semelhança · possível correspondência`;

/* ---------- Contagem e mapa de calor da cena ---------- */

export const countObjectLabels: Record<CountObject, { one: string; many: string }> = {
  person: { one: 'pessoa', many: 'pessoas' }, vehicle: { one: 'veículo', many: 'veículos' }, bicycle: { one: 'bicicleta', many: 'bicicletas' }
};
export const heatModeLabels = { passage: 'Onde mais passam', dwell: 'Onde ficam parados' } as const;
/** Cor da célula do mapa de calor (0 a 1), do verde-claro ao laranja, sem fundo escuro. */
export function heatColor(v: number) {
  const x = Math.max(0, Math.min(1, v));
  if (x < 0.05) return 'transparent';
  const stops: Array<[number, [number, number, number]]> = [[0, [57, 181, 74]], [0.5, [242, 201, 76]], [1, [230, 103, 45]]];
  const i = x <= 0.5 ? 0 : 1;
  const [a, ca] = stops[i], [b, cb] = stops[i + 1];
  const t = (x - a) / (b - a);
  const c = ca.map((v0, k) => Math.round(v0 + (cb[k] - v0) * t));
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${(0.18 + x * 0.5).toFixed(2)})`;
}

/* ---------- Parâmetros guardados (buscas recentes e salvas) ---------- */

/** O que vai em SearchRecord.params (JSON) para repetir a busca. Campos ausentes = padrão da tela. */
export interface DescriptionParams {
  text: string;
  preset?: SearchPeriodPreset;
  from?: string; to?: string;
  unitIds?: string[]; cameraIds?: string[];
  group?: boolean; onlyWithPlate?: boolean; order?: 'best' | 'recent';
  /** Pílulas ajustadas à mão (se não vier, entende o texto de novo). */
  understood?: SearchUnderstanding;
}
export type PlateParams = Partial<Omit<PlateSearchQuery, 'cursor'>> & { preset?: SearchPeriodPreset };
/** Lê os parâmetros guardados sem quebrar a tela (JSON inválido = vazio). */
export function readParams<T>(json: string): Partial<T> {
  try { const v = JSON.parse(json); return v && typeof v === 'object' ? v as Partial<T> : {}; } catch { return {}; }
}
/** Modelos que contam como SUV (para "Avisar quando aparecer" virar um alerta de Características). */
export const SUV_MODELS = ['Compass', 'Kicks', 'T-Cross', 'Creta', 'Renegade', 'HR-V', 'Tracker', 'Duster', 'Tiggo'];
