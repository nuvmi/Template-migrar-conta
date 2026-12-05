// Passo 8: busca avançada e IA. Cada bloco segue um item do "Como conferir" do PDF.
import { beforeEach, describe, expect, it } from 'vitest';
import { createMockApi } from '../api/mock';
import type { DescriptionSearchInput, PlateSearchQuery } from '../api/types';
import { ApiError } from '../api/client';
import {
  applyPill, faceRequestEligible, globalIntent, matchTerm, parseDescription, plateSearchProblem, recordingLink, searchPeriod, suggestionsFor, termKind, understandingPills, understandingText
} from './search';
import { brAt } from './plateTraffic';
import { exampleRoute } from '../pages/inicio/MapaDeTelas';
import { appRoutes } from '../routes';
import { heatCells, HEAT_COLS, HEAT_ROWS } from './sceneIndex';

const DAY = '2026-12-01';
const NOW = brAt(DAY, 15, 45);
const today = searchPeriod('today', NOW);
const input = (text: string, over: Partial<DescriptionSearchInput> = {}): DescriptionSearchInput => ({
  companyId: 'emp-01', text, understood: parseDescription(text).understood, ...today, unitIds: [], cameraIds: [], group: true, onlyWithPlate: false, order: 'best', ...over
});
const plateQuery = (plates: string[], over: Partial<PlateSearchQuery> = {}): PlateSearchQuery => ({
  companyId: 'emp-01', plates, exclude: { plates: [], groups: [] }, ...today, unitIds: [], cameraIds: [], sense: 'all',
  vehicle: { types: [], colors: [], model: '', plateKinds: [] }, similar: true, onlyFull: false, ...over
});

describe('o que a busca entende (regras puras)', () => {
  it('"SUV escuro" vira veículo · SUV · cor escura', () => {
    const p = parseDescription('SUV escuro');
    expect(p.understood).toMatchObject({ target: 'vehicle', types: ['suv'], colors: ['preto', 'cinza', 'grafite'] });
    expect(understandingText(p.understood)).toBe('veículo · SUV · cor escura (preto, cinza, grafite)');
  });
  it('lugar e hora do texto preenchem os filtros', () => {
    const p = parseDescription('pessoa de camisa branca no jardim ontem à noite');
    expect(p.understood).toMatchObject({ target: 'person', colors: ['branco'] });
    expect(p).toMatchObject({ place: 'jardim', preset: 'yesterday', dayPart: 'night' });
  });
  it('tirar a pílula "SUV" deixa só veículo e cor; trocar a cor escura por preto', () => {
    const u = parseDescription('SUV escuro').understood;
    const pills = understandingPills(u);
    const noSuv = applyPill(u, pills.find(p => p.id === 'type:suv')!);
    expect(noSuv.types).toEqual([]);
    const black = applyPill(u, pills.find(p => p.id === 'colors')!, ['preto']);
    expect(black.colors).toEqual(['preto']);
  });
  it('termos sensíveis nunca aparecem nas sugestões e são marcados no texto', () => {
    for (const t of ['condominio', 'empresa', 'loja']) expect(suggestionsFor(t).join(' ')).not.toMatch(/arma|faca|briga/);
    expect(parseDescription('pessoa com faca').understood.sensitive).toBe(true);
    expect(suggestionsFor('condominio')).toContain('entregador de moto na portaria');
  });
  it('"Ver vídeo (30 s)" abre 30 s antes; "Gerar corte" leva o fim e o corte', () => {
    expect(recordingLink('cam-01', brAt(DAY, 15, 38, 10))).toBe('/gravacoes?camera=cam-01&date=2026-12-01&time=15%3A37%3A40');
    expect(recordingLink('cam-01', brAt(DAY, 15, 38, 10), { clip: true })).toContain('ate=15%3A38%3A40&corte=1');
  });
});

describe('busca de placas (regras puras)', () => {
  it('NUV?M4? acha NUV7M41 e NUV2M48 com os caracteres destacados', () => {
    expect(termKind('NUV?M4?')).toBe('fragment');
    const a = matchTerm('NUV?M4?', 'NUV7M41', true)!, b = matchTerm('NUV?M4?', 'NUV2M48', true)!;
    expect(a.matched).toEqual([0, 1, 2, 4, 5]);
    expect(b.why).toBe('Pedaço NUV?M4?');
    expect(matchTerm('NUV?M4?', 'NUV7M51', true)).toBeNull();
  });
  it('leitura parecida diz qual caractere mudou; desligada, não aparece', () => {
    const m = matchTerm('ABC1D23', 'ABC1O23', true)!;
    expect(m).toMatchObject({ changed: [4], why: 'Parecida com ABC1D23', whyNote: 'O no lugar de D' });
    expect(matchTerm('ABC1D23', 'ABC1O23', false)).toBeNull();
    expect(matchTerm('QWE*', 'QWE9R87', true)?.why).toBe('Começa com QWE');
  });
  it('com pedaço de placa o período não passa de 7 dias', () => {
    const vehicle = { types: [], colors: [], model: '', plateKinds: [] };
    expect(plateSearchProblem({ plates: ['NUV?M4?'], vehicle, ...searchPeriod('retention', NOW, 30) })?.[0]).toBe('ps-period');
    expect(plateSearchProblem({ plates: ['NUV?M4?'], vehicle, ...searchPeriod('7d', NOW) })).toBeNull();
    expect(plateSearchProblem({ plates: ['ABC1D23'], vehicle, ...searchPeriod('retention', NOW, 30) })).toBeNull();
    expect(plateSearchProblem({ plates: ['A*B'], vehicle, ...today })?.[0]).toBe('ps-plates');
  });
});

describe('lupa do topo', () => {
  it('"ABC1D23" oferece buscar placa; "carro vermelho", buscar nas imagens', () => {
    expect(globalIntent('ABC1D23')).toEqual({ kind: 'plate', plate: 'ABC1D23' });
    expect(globalIntent('abc-1d23')).toEqual({ kind: 'plate', plate: 'ABC1D23' });
    expect(globalIntent('NUV?M4?')).toEqual({ kind: 'plate', plate: 'NUV?M4?' });
    expect(globalIntent('carro vermelho')).toEqual({ kind: 'description', text: 'carro vermelho' });
    expect(globalIntent('Gravações')).toBeNull();
  });
});

describe('busca por descrição (servidor de exemplo)', () => {
  beforeEach(() => localStorage.clear());

  it('"SUV escuro" acha o ABC1D23 com motivo em palavras e nunca número técnico', async () => {
    const api = createMockApi();
    const r = await api.search.description(input('SUV escuro'));
    expect(r.total).toBeGreaterThan(5);
    expect(r.hits.every(h => ['high', 'medium', 'low'].includes(h.likeness) && h.type === 'suv' && ['preto', 'cinza', 'grafite'].includes(h.color!))).toBe(true);
    expect(JSON.stringify(r.hits)).not.toMatch(/"score"|0\.\d{4}/);
    const all = [...r.hits];
    for (let next = r.nextCursor; next !== null;) { const p = await api.search.description({ ...input('SUV escuro'), cursor: next, searchId: r.searchId }); all.push(...p.hits); next = p.nextCursor; }
    const abc = all.find(h => h.plate?.text === 'ABC1D23');
    expect(abc?.reasons).toEqual(['tipo SUV', 'cor cinza-escuro']);
    expect(abc?.plate?.situation).toBe('watch');
  });

  it('tirar a pílula "SUV" muda os resultados', async () => {
    const api = createMockApi();
    const suv = await api.search.description(input('SUV escuro'));
    const u = parseDescription('SUV escuro').understood;
    const dark = await api.search.description(input('SUV escuro', { understood: applyPill(u, understandingPills(u).find(p => p.id === 'type:suv')!) }));
    expect(dark.total).toBeGreaterThan(suv.total);
  });

  it('fotos seguidas viram um resultado com "3 fotos"; "todas as imagens" abre o grupo', async () => {
    const api = createMockApi();
    const grouped = await api.search.description(input('SUV escuro'));
    expect(grouped.hits.some(h => h.photos === 3)).toBe(true);
    const flat = await api.search.description(input('SUV escuro', { group: false }));
    expect(flat.total).toBe(grouped.total);
    expect(flat.images).toBe(grouped.images);
    expect(flat.hits.every(h => h.photos === 1)).toBe(true);
  });

  it('"Mais como este" num carro vermelho, com "manter a cor", traz só vermelhos', async () => {
    const api = createMockApi();
    const reds = await api.search.description(input('carro vermelho', { ...searchPeriod('7d', NOW) }));
    const src = reds.hits[0];
    expect(src.color).toBe('vermelho');
    const more = await api.search.description(input('', { ...searchPeriod('7d', NOW), photo: { source: 'result', hitId: src.id, box: src.box, keepColor: true, sameType: false } }));
    expect(more.total).toBeGreaterThan(0);
    expect(more.hits.every(h => h.color === 'vermelho' && h.target === 'vehicle')).toBe(true);
    const anyColor = await api.search.description(input('', { ...searchPeriod('7d', NOW), photo: { source: 'result', hitId: src.id, box: src.box, keepColor: false, sameType: false } }));
    // Sem manter a cor vêm outras cores também (os vermelhos continuam primeiro: são os mais parecidos).
    expect(anyColor.total).toBeGreaterThan(more.total);
    expect(anyColor.hits[0].color).toBe('vermelho');
  });

  it('recortar uma pessoa busca pela roupa (com motivo) e nunca pelo rosto', async () => {
    const api = createMockApi();
    const crop = { source: 'crop' as const, cameraId: 'cam-04', at: NOW, box: [0.73, 0.37, 0.08, 0.2] as [number, number, number, number], keepColor: true, sameType: true };
    await expect(api.search.description(input('', { companyId: 'emp-03', photo: crop }))).rejects.toMatchObject({ status: 428 });
    const r = await api.search.description(input('', { companyId: 'emp-03', photo: crop, reason: 'Procurar visitante que esqueceu a bolsa' }));
    expect(r.photo).toMatchObject({ target: 'person', color: 'branco' });
    expect(r.photo?.note).toMatch(/nunca pelo rosto/);
    expect(JSON.stringify(r)).not.toMatch(/rosto\b.*semelhan|face/i);
    // Na mesma sessão não pede de novo.
    await expect(api.search.description(input('pessoa de camisa branca', { companyId: 'emp-03' }))).resolves.toBeTruthy();
  });

  it('texto que a busca não entende mostra o aviso da demonstração', async () => {
    const r = await createMockApi().search.description(input('xpto qualquer coisa'));
    expect(r.notice).toBe('Na demonstração, experimente uma das sugestões.');
    expect(r.hits).toEqual([]);
  });

  it('todas as buscas entram no registro de atividades', async () => {
    const api = createMockApi();
    await api.search.description(input('SUV escuro'));
    await api.search.plates(plateQuery(['ABC1D23']));
    const up = await api.search.uploadPhoto({ name: 'carro.jpg', bytes: 120_000 }, 'emp-01');
    expect(Date.parse(up.expiresAt) - Date.parse(NOW)).toBeGreaterThanOrEqual(24 * 3600_000 - 60_000);
    const log = await api.list('audit');
    expect(log.slice(0, 3).map(e => e.action)).toEqual(['search.upload', 'search.plates', 'search.description']);
    expect(log.find(e => e.action === 'search.plates')?.text).toContain('ABC1D23');
    const recent = await api.search.history();
    expect(recent[0]).toMatchObject({ kind: 'plates', label: 'ABC1D23' });
  });

  it('"Avisar quando aparecer" cria um alerta de Características', async () => {
    const api = createMockApi();
    const rec = await api.search.save({ kind: 'description', name: 'SUV escuro na portaria', label: 'SUV escuro', params: '{"text":"SUV escuro"}', companyId: 'emp-01',
      notify: { category: 'suspect', reason: 'Ronda noturna: SUV escuro rondando', validUntil: brAt('2026-12-30', 12), types: ['suv'], colors: ['preto', 'cinza', 'grafite'] } });
    const entry = (await api.list('watchEntries')).find(e => e.id === rec.watchEntryId)!;
    expect(entry.kind).toBe('features');
    expect(entry.features).toMatchObject({ types: ['Carro'], colors: ['Preta', 'Cinza'] });
    expect(entry.features?.models).toContain('Compass');
  });
});

describe('busca de placas (servidor de exemplo)', () => {
  beforeEach(() => localStorage.clear());

  it('NUV?M4? acha NUV7M41 e NUV2M48 hoje', async () => {
    const r = await createMockApi().search.plates(plateQuery(['NUV?M4?']));
    expect(new Set(r.rows.map(x => x.plate))).toEqual(new Set(['NUV7M41', 'NUV2M48']));
    expect(r.rows.every(x => x.matched.length === 5)).toBe(true);
  });

  it('pedaço de placa com 30 dias é recusado', async () => {
    await expect(createMockApi().search.plates(plateQuery(['NUV?M4?'], searchPeriod('retention', NOW, 30)))).rejects.toBeInstanceOf(ApiError);
  });

  it('"Moradores cadastrados" em Deixar de fora some com as placas de moradores', async () => {
    const api = createMockApi();
    const q = plateQuery([], { vehicle: { types: ['suv'], colors: [], model: '', plateKinds: [] } });
    const all = await api.search.plates(q);
    expect(all.rows.some(x => x.situation === 'resident' || x.plate === 'ABC1D23')).toBe(true);
    const out = await api.search.plates({ ...q, exclude: { plates: [], groups: ['residents'] } });
    expect(out.excluded).toBeGreaterThan(0);
    expect(out.rows.some(x => x.situation === 'resident')).toBe(false);
    expect(out.rows.some(x => x.plate === 'ABC1D23')).toBe(false);
  });

  it('leitura parecida aparece com o motivo; só inteiras tira as incompletas', async () => {
    const api = createMockApi();
    const r = await api.search.plates(plateQuery(['ABC1D23']));
    expect(r.rows.find(x => x.plate === 'ABC1O23')).toMatchObject({ why: 'Parecida com ABC1D23', whyNote: 'O no lugar de D', weak: true });
    const q = await api.search.plates(plateQuery(['QWE*']));
    expect(q.rows.some(x => x.plate === 'QWE9R87')).toBe(true);
    const full = await api.search.plates(plateQuery(['QWE*'], { onlyFull: true }));
    expect(full.rows.every(x => !x.plate.includes('?'))).toBe(true);
  });

  it('sentido: só "Entrando" fica com as câmeras de entrada', async () => {
    const r = await createMockApi().search.plates(plateQuery(['ABC1D23'], { sense: 'in' }));
    expect(r.senseAvailable).toBe(true);
    expect(r.rows.length).toBeGreaterThan(0);
    expect(r.rows.every(x => x.sense === 'in')).toBe(true);
  });
});

describe('busca de rosto', () => {
  beforeEach(() => localStorage.clear());

  it('sem busca.faces não abre (coordenador)', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-06', 'Teste da busca de rosto');
    await expect(api.search.faces({ origin: { kind: 'watch', entryId: 'wl-05' }, reason: 'Pessoa desaparecida, pedido da família' })).rejects.toMatchObject({ status: 403 });
  });

  it('com a permissão: só de pessoa da lista ou pedido aprovado com documento, sempre com motivo e sem nome ou CPF', async () => {
    const api = createMockApi();
    await expect(api.search.faces({ origin: { kind: 'watch', entryId: 'wl-05' }, reason: 'curto' })).rejects.toMatchObject({ status: 400 });
    const fs = await api.search.faces({ origin: { kind: 'watch', entryId: 'wl-05' }, reason: 'Pessoa desaparecida, pedido da família' });
    expect(fs.results.length).toBeGreaterThan(0);
    expect(JSON.stringify(fs)).not.toMatch(/cpf|endereço|address/i);
    await expect(api.search.faces({ origin: { kind: 'watch', entryId: 'wl-01' }, reason: 'Pessoa desaparecida, pedido da família' })).rejects.toMatchObject({ status: 403 });
    const req = await api.get('accessRequests', 'req-04');
    expect(faceRequestEligible(req!)).toBe(true);
    const viaReq = await api.search.faces({ origin: { kind: 'request', requestId: 'req-04', upload: { name: 'foto.jpg', bytes: 80_000 } }, reason: 'Ofício GCM 0815/2026, dano ao portão' });
    expect(viaReq.photoExpiresAt).toBeTruthy();
    await expect(api.search.faces({ origin: { kind: 'request', requestId: 'req-03', upload: { name: 'foto.jpg', bytes: 80_000 } }, reason: 'Pedido sem aprovação nenhuma' })).rejects.toMatchObject({ status: 403 });
    const log = await api.list('audit');
    expect(log.filter(e => e.action === 'search.face')).toHaveLength(2);
  });
});

describe('contagem e mapa de calor da cena', () => {
  beforeEach(() => localStorage.clear());

  it('contagem por câmera e por linha (entrou/saiu), sem futuro', async () => {
    const api = createMockApi();
    const all = await api.search.sceneCount({ cameraId: 'cam-01', object: 'vehicle', lineId: null, from: today.from, to: brAt(DAY, 23, 59, 59), scale: '1h', compare: 'weeks4' });
    expect(all.total).toBeGreaterThan(100);
    expect(all.series[20].count).toBeNull();
    expect(all.lines.map(l => l.id)).toEqual(expect.arrayContaining(['per-02']));
    const line = await api.search.sceneCount({ cameraId: 'cam-01', object: 'vehicle', lineId: 'per-02', from: today.from, to: brAt(DAY, 23, 59, 59), scale: '1h', compare: 'weeks4' });
    expect(line.total).toBeLessThan(all.total);
    expect(line.entered! + line.exited!).toBe(line.total);
    const people = await api.search.sceneCount({ cameraId: 'cam-04', object: 'person', lineId: null, ...today, scale: '1h', compare: 'yesterday' });
    expect(people.total).toBeGreaterThan(0);
  });

  it('mapa de calor: números de 0 a 1, sem veículo na recepção', async () => {
    const api = createMockApi();
    const heat = await api.search.sceneHeat({ cameraId: 'cam-04', object: 'person', mode: 'passage', ...today });
    expect(heat.cells).toHaveLength(HEAT_COLS * HEAT_ROWS);
    expect(Math.max(...heat.cells)).toBeGreaterThan(0.3);
    expect(heat.cells.every(v => v >= 0 && v <= 1)).toBe(true);
    expect(heatCells('cam-03', 2, 'vehicle', 'passage', 50).every(v => v === 0)).toBe(true);
  });
});

describe('ajustes da conferência (seção 0)', () => {
  it('todo link do Mapa de telas aponta para um registro de exemplo', () => {
    const links = appRoutes.filter(r => r.path.includes(':id')).map(r => exampleRoute(r.path));
    expect(links.filter(l => l.includes('demo'))).toEqual([]);
    expect(exampleRoute('/acesso-liberado/:id')).toBe('/acesso-liberado/req-04');
  });

  it('ações automáticas aparecem como "Servidor NUVMI", sem IP', async () => {
    localStorage.clear();
    const api = createMockApi();
    const fs = await api.search.faces({ origin: { kind: 'request', requestId: 'req-04', upload: { name: 'foto.jpg', bytes: 80_000 } }, reason: 'Ofício GCM 0815/2026, dano ao portão' });
    expect(fs.photoDeletedAt).toBeNull();
    const auto = (await api.list('audit')).filter(e => e.actorId === 'system');
    expect(auto.length).toBeGreaterThan(0);
    expect(auto.every(e => e.origin.ip === '—' && /Servidor/.test(e.origin.device))).toBe(true);
  });
});
