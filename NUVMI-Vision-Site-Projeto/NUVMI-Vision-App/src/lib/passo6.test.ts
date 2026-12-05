// Passo 6: listas de alerta (placas, características, comportamento, pessoas e possíveis clones).
// Cada bloco segue um item do "Como conferir" do PDF.
import { beforeEach, describe, expect, it } from 'vitest';
import type { PlateRead, WatchEntry } from '../api/types';
import type { WatchInput } from '../api/client';
import { createMockApi } from '../api/mock';
import { seedWatchEntries } from '../api/seedWatch';
import {
  cloneCheck, comparePlate, convertPlate, evaluateRead, featuresMatch, onlyReadNoise, parseImport, validUntilIn, watchProblem, type WatchDraft
} from './watchlists';

const NOW = '2026-12-01T18:45:00.000Z'; // 15:45 em Brasília

const draft = (over: Partial<WatchDraft> = {}): WatchDraft => ({
  kind: 'plate', category: 'theft', categoryNote: '', priority: 'critical', reason: 'B.O. 1234/2026', basis: '',
  plate: { text: 'ABC1D23', format: 'mercosul', exactOnly: false }, features: null, behavior: null, person: null,
  where: { unitIds: [], cameraIds: [], windows: [] }, notify: { groupIds: ['grp-01'], userIds: [], central: true, clip: true },
  share: 'company', validUntil: validUntilIn(90, NOW), ...over
});
const input = (over: Partial<WatchDraft> = {}): WatchInput => ({ ...draft(over), attachments: [], companyId: 'emp-01' } as unknown as WatchInput);

describe('cadastro', () => {
  it('não salva sem categoria, motivo e validade', () => {
    expect(watchProblem(draft({ category: '' as never }), NOW)?.[0]).toBe('wl-category');
    expect(watchProblem(draft({ reason: ' ' }), NOW)?.[0]).toBe('wl-reason');
    expect(watchProblem(draft({ validUntil: '' }), NOW)?.[0]).toBe('wl-valid');
    expect(watchProblem(draft(), NOW)).toBeNull();
  });
  it('validade: até 1 ano para placa, até 90 dias para pessoa', () => {
    expect(watchProblem(draft({ validUntil: validUntilIn(400, NOW) }), NOW)?.[0]).toBe('wl-valid');
    const person = { reference: 'PES-0009', name: '', photos: [{ quality: { face: true, frontal: true, sharp: true } }] };
    expect(watchProblem(draft({ kind: 'person', category: 'missing', plate: null, person, basis: 'B.O. 1/2026', validUntil: validUntilIn(120, NOW) }), NOW)?.[0]).toBe('wl-valid');
  });
  it('converte placa antiga ↔ Mercosul', () => {
    expect(convertPlate('ABC1234')).toBe('ABC1C34');
    expect(convertPlate('ABC1C34')).toBe('ABC1234');
  });
});

describe('leitura parecida', () => {
  it('ABC1023 × ABC1D23: "possível", com o caractere trocado marcado', () => {
    expect(comparePlate('ABC1D23', 'ABC1D23')).toMatchObject({ match: 'exact' });
    expect(comparePlate('ABC1023', 'ABC1D23')).toEqual({ match: 'similar', diffs: [4], listed: 'ABC1D23' });
  });
  it('com "só placa exata" não avisa', () => {
    expect(comparePlate('ABC1023', 'ABC1D23', true)).toBeNull();
  });
  it('troca que não é confusão comum não avisa', () => {
    expect(comparePlate('ABC1X23', 'ABC1D23')).toBeNull();
  });
});

const read = (over: Partial<PlateRead>): PlateRead => ({
  id: 'r', cameraId: 'cam-x', companyId: 'emp-03', at: NOW, plate: 'PQR5S67', confidence: 95, vehicle: { model: 'Hilux', color: 'Branca', type: 'Caminhonete' }, ...over
});

describe('características e comportamento', () => {
  it('NUV?M4? + Hilux + branca dispara', () => {
    const f = { fragment: 'NUV?M4?', models: ['Hilux'], colors: ['Branca'], types: [] };
    expect(featuresMatch(f, read({ plate: 'NUV7M41' }))).toBe(true);
    expect(featuresMatch(f, read({ plate: 'NUV7M41', vehicle: { model: 'Hilux', color: 'Preta', type: 'Caminhonete' } }))).toBe(false);
    expect(featuresMatch(f, read({ plate: 'NUX7M41' }))).toBe(false);
  });
  it('3 passagens em 20 min, 22:00→05:00: só dentro da janela', () => {
    const e = seedWatchEntries.find(x => x.id === 'wl-04')!;
    const cams = () => ['cam-x'];
    // 23:10, 23:18 e 23:25 em Brasília (02:10Z…) → dispara
    const night = ['2026-12-02T02:10:00.000Z', '2026-12-02T02:18:00.000Z', '2026-12-02T02:25:00.000Z'].map((at, i) => read({ id: `n${i}`, at }));
    expect(evaluateRead(night[2], [e], cams, night.slice(0, 2), night[2].at)).toMatchObject([{ match: 'behavior', passes: night }]);
    // 15:10, 15:18 e 15:25 → fora da janela, nada
    const day = ['2026-12-01T18:10:00.000Z', '2026-12-01T18:18:00.000Z', '2026-12-01T18:25:00.000Z'].map((at, i) => read({ id: `d${i}`, at }));
    expect(evaluateRead(day[2], [e], cams, day.slice(0, 2), day[2].at)).toEqual([]);
    // Só 2 passagens → nada
    expect(evaluateRead(night[2], [e], cams, night.slice(1, 2), night[2].at)).toEqual([]);
  });
});

describe('vencimento', () => {
  it('alerta vencido não dispara mais', () => {
    const e = { ...seedWatchEntries.find(x => x.id === 'wl-01')!, validUntil: '2026-11-30T12:00:00.000Z' };
    const r = read({ plate: 'QWE4R56', companyId: 'emp-01', cameraId: 'cam-01' });
    expect(evaluateRead(r, [e], () => ['cam-01'], [], NOW)).toEqual([]);
    expect(evaluateRead(r, [{ ...e, validUntil: validUntilIn(10, NOW) }], () => ['cam-01'], [], NOW)).toHaveLength(1);
  });
});

describe('possível clone', () => {
  it('mesma placa em Goiânia e, 20 min depois, a 120 km → suspeito', () => {
    const goiania = { lat: -16.6799, lng: -49.255, at: NOW };
    const far = { lat: -15.85, lng: -48.65, at: new Date(Date.parse(NOW) + 20 * 60_000).toISOString() };
    const chk = cloneCheck(goiania, far);
    expect(chk.distanceKm).toBeGreaterThan(100);
    expect(chk.speedKmh).toBeGreaterThan(150);
    expect(chk.suspicious).toBe(true);
  });
  it('pares 0↔A, 8↔I, 1↔B são erro de leitura, não clone', () => {
    expect(onlyReadNoise('ABC1023', 'ABC1A23')).toBe(true);
    expect(onlyReadNoise('ABC1234', 'XYZ9876')).toBe(false);
  });
});

describe('importar planilha', () => {
  it('mostra os erros de cada linha antes de criar', () => {
    const rows = parseImport('placa;categoria;motivo;validade;prioridade\nABC1D23;Furto ou roubo;B.O. 1;2027-03-01;critica\nXX12;Furto ou roubo;;2027-03-01;critica\nQWE4R56;Inventada;B.O. 2;2030-01-01;alta\n', NOW, ['QWE4R56']);
    expect(rows).toHaveLength(3);
    expect(rows[0].errors).toEqual([]);
    expect(rows[1].errors.length).toBeGreaterThanOrEqual(2); // placa inválida + sem motivo
    expect(rows[2].errors.length).toBeGreaterThanOrEqual(2); // categoria, validade e/ou já cadastrada
  });
});

describe('servidor de demonstração', () => {
  beforeEach(() => localStorage.clear());

  it('ABC1D23 crítica: leitura simulada gera o alerta com as duas placas; "É o veículo" gera o corte', async () => {
    const api = createMockApi();
    const e = await api.watch.create(input());
    expect(e.number).toMatch(/^LST-\d{4}-\d{4}$/);
    const hits = (await api.watch.simulateRead!({ plate: 'ABC1D23', cameraId: 'cam-01' })).hits.filter(h => h.entryId === e.id);
    expect(hits).toHaveLength(1);
    const view = await api.watch.hitView(hits[0].id);
    expect(view.hit).toMatchObject({ match: 'exact', severity: 'critical', read: { text: 'ABC1D23', listed: 'ABC1D23' } });
    expect(view.canAnswer).toBe(true);
    const ev = (await api.list('events')).find(x => x.id === hits[0].eventId)!;
    expect(ev.watchHitId).toBe(hits[0].id);
    const { hit } = await api.watch.answerHit(hits[0].id, { status: 'confirmed' });
    expect(hit.actions?.clipId).toBeTruthy();
    expect(hit.actions?.notified.length).toBeGreaterThan(0);
    const clip = (await api.list('clips')).find(c => c.id === hit.actions!.clipId)!;
    expect(Date.parse(clip.end) - Date.parse(clip.start)).toBe(60_000);
  });

  it('ABC1023 vira "possível"; com só placa exata, nada', async () => {
    const api = createMockApi();
    const e = await api.watch.create(input());
    const r1 = await api.watch.simulateRead!({ plate: 'ABC1023', cameraId: 'cam-01' });
    r1.hits = r1.hits.filter(h => h.entryId === e.id);
    expect(r1.hits).toMatchObject([{ match: 'similar', severity: 'warning', read: { diffs: [4] } }]);
    await api.watch.update(e.id, { ...input({ plate: { text: 'ABC1D23', format: 'mercosul', exactOnly: true } }) });
    const r2 = await api.watch.simulateRead!({ plate: 'ABC1023', cameraId: 'cam-02', at: new Date(Date.now() + 3600_000 * 2).toISOString() });
    expect(r2.hits.filter(h => h.entryId === e.id && h.id !== r1.hits[0].id)).toEqual([]);
  });

  it('3 passagens em 10 min viram um alerta só, com o rastro', async () => {
    const api = createMockApi();
    const e = await api.watch.create(input());
    const base = Date.now() + 3 * 3600_000;
    const ids = new Set<string>();
    for (const [i, cam] of ['cam-01', 'cam-05', 'cam-02'].entries()) {
      const { hits } = await api.watch.simulateRead!({ plate: 'ABC1D23', cameraId: cam, at: new Date(base + i * 3 * 60_000).toISOString() });
      hits.filter(h => h.entryId === e.id).forEach(h => ids.add(h.id));
    }
    expect(ids.size).toBe(1);
    const view = await api.watch.hitView([...ids][0]);
    expect(view.hit.passes).toHaveLength(3);
  });

  it('"Não é" pede o motivo; "recuperado" sugere encerrar o cadastro', async () => {
    const api = createMockApi();
    const e = await api.watch.create(input());
    const { hits } = await api.watch.simulateRead!({ plate: 'ABC1D23', cameraId: 'cam-01' });
    await expect(api.watch.answerHit(hits[0].id, { status: 'dismissed' })).rejects.toThrow(/por que/);
    const out = await api.watch.answerHit(hits[0].id, { status: 'dismissed', reason: 'recovered' });
    expect(out.suggestClose).toBe(true);
    expect(out.hit.actions).toBeNull();
    expect((await api.get('watchEntries', e.id))?.status).toBe('active');
  });

  it('pessoa vencida: fotos apagadas e registro "fotos apagadas por vencimento"', async () => {
    const api = createMockApi();
    const entries = await api.list('watchEntries') as WatchEntry[];
    const wl06 = entries.find(x => x.id === 'wl-06')!;
    expect(wl06.status).toBe('expired');
    expect(wl06.person?.photos).toEqual([]);
    expect(wl06.person?.photosDeletedAt).toBeTruthy();
    const audit = await api.list('audit');
    expect(audit.some(a => a.action === 'watch.photos.delete' && /apagadas por vencimento/i.test(a.text))).toBe(true);
  });

  it('vence em até 7 dias: avisa o dono (registro "watch.remind")', async () => {
    const api = createMockApi();
    await api.list('watchEntries');
    const audit = await api.list('audit');
    expect(audit.some(a => a.action === 'watch.remind' && a.targetId === 'wl-02')).toBe(true);
  });

  it('rosto: sempre "possível correspondência", sem nada para fora antes de conferir', async () => {
    const api = createMockApi();
    const hit = await api.watch.simulateFace!('wl-05', 'cam-02', 0.87);
    expect(hit).toMatchObject({ match: 'face', status: 'pending', similarity: 0.87, actions: null });
    const ev = (await api.list('events')).find(x => x.id === hit.eventId)!;
    expect(ev.dispatch ?? null).toBeNull();
  });

  it('operador sem a permissão de pessoas não abre a galeria, mas vê a comparação', async () => {
    const api = createMockApi();
    const hit = await api.watch.simulateFace!('wl-05', 'cam-01', 0.87);
    await api.auth.impersonate('usr-02', 'Teste da galeria de pessoas');
    await expect(api.watch.photos('wl-05')).rejects.toThrow(/permissão/);
    const view = await api.watch.hitView(hit.id);
    expect(view.photo).toBe('face:1');
    expect(view.canAnswer).toBe(true);
  });

  it('leitura remota a 120 km, 20 min depois → "possível clone"; "É clone" cria o alerta Clonado', async () => {
    const api = createMockApi();
    const t0 = Date.now() + 5 * 3600_000;
    await api.watch.simulateRead!({ plate: 'GHT4E21', cameraId: 'cam-01', at: new Date(t0).toISOString() });
    const { clone } = await api.watch.simulateRead!({ plate: 'GHT4E21', cameraId: null, at: new Date(t0 + 20 * 60_000).toISOString(),
      remote: { place: 'Rodovia (rede parceira)', city: 'Cidade Exemplo', lat: -15.85, lng: -48.65 } });
    expect(clone).toMatchObject({ plate: 'GHT4E21', status: 'pending', minutes: 20 });
    expect(clone!.speedKmh).toBeGreaterThan(150);
    const pc = await api.watch.answerClone(clone!.id, { status: 'clone', note: '' });
    const created = await api.get('watchEntries', pc.answer!.entryIds[0]);
    expect(created).toMatchObject({ category: 'cloned', plate: { text: 'GHT4E21' } });
  });
});
