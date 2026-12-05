// Passo 7: relatórios de placas. Cada bloco segue um item do "Como conferir" do PDF.
import { beforeEach, describe, expect, it } from 'vitest';
import type { PlateRead } from '../api/types';
import { createMockApi } from '../api/mock';
import { autoScale, convoyReport, movementReport, periodRange, plateCandidates, readsToFix, samePointsReport, situationResolver, visibleReports } from './reports';
import { brAt } from './plateTraffic';

const DAY = '2026-12-01';
const read = (id: string, cameraId: string, at: string, plate: string, over: Partial<PlateRead> = {}): PlateRead =>
  ({ id, cameraId, companyId: 'emp-01', at, plate, confidence: 96, vehicle: { model: 'Onix', color: 'Prata', type: 'Carro' }, ...over });
const noSituation = situationResolver([], []);

describe('movimento (regras puras)', () => {
  const NOW = brAt(DAY, 15, 12);
  const reads = [read('a', 'cam-01', brAt(DAY, 7, 10), 'AAA1A11'), read('b', 'cam-05', brAt(DAY, 17, 30), 'AAA1A11'), read('c', 'cam-01', brAt(DAY, 15, 5), 'BBB2B22'),
    read('d', 'cam-05', brAt(DAY, 15, 8), 'AAA1A11')];
  const r = movementReport({
    reads, ...periodRange('today', NOW), scale: '1h', compare: 'weeks4', nowIso: NOW, cameras: [{ id: 'cam-01', name: 'Entrada' }, { id: 'cam-05', name: 'Saída' }],
    situationOf: noSituation, countIn: () => 1
  });
  it('às 15:12 o gráfico vai até 15h (em andamento) e não desenha nada depois', () => {
    const h15 = r.series[15], h16 = r.series[16];
    expect(h15).toMatchObject({ inProgress: true, passages: 2 });
    expect(h16.passages).toBeNull();
    expect(r.series.slice(16).every(p => p.passages === null && !p.inProgress)).toBe(true);
    // A linha do dia normal continua para o dia todo.
    expect(r.series[20].normal).toBe(1);
  });
  it('a hora mais cheia nunca é futura; a passagem das 17:30 ainda não aconteceu', () => {
    expect(r.passages).toBe(3);
    expect(Date.parse(r.busiest!.start)).toBeLessThanOrEqual(Date.parse(NOW));
  });
  it('um carro que entra e sai conta 2 passagens e 1 veículo diferente', () => {
    const two = movementReport({ reads: reads.slice(0, 2), from: brAt(DAY, 0), to: brAt(DAY, 23, 59, 59), scale: '1h', compare: 'none', nowIso: brAt(DAY, 23, 59), cameras: [], situationOf: noSituation, countIn: () => 0 });
    expect(two.passages).toBe(2);
    expect(two.distinct).toBe(1);
    expect(two.deltaVsNormal).toBeNull();
  });
  it('com 30 dias a escala vira 1 dia; com hoje, 1 hora', () => {
    const p30 = periodRange('30d', NOW), today = periodRange('today', NOW);
    expect(autoScale(p30.from, p30.to)).toBe('1d');
    expect(autoScale(today.from, today.to)).toBe('1h');
  });
});

describe('pesquisas (regras puras)', () => {
  it('andaram juntos: conta uma vez por passagem da placa pesquisada', () => {
    const t = (h: number, m: number, s = 0) => brAt(DAY, h, m, s);
    const reads = [read('1', 'cam-01', t(10, 0), 'ABC1D23'), read('2', 'cam-01', t(10, 0, 40), 'RTA4B21'), read('3', 'cam-01', t(10, 1, 10), 'RTA4B21'),
      read('4', 'cam-01', t(12, 0), 'ABC1D23'), read('5', 'cam-01', t(12, 0, 35), 'RTA4B21'), read('6', 'cam-05', t(12, 0, 20), 'XYZ9Z99')];
    const rows = convoyReport(reads, 'ABC1D23', 120, 2, noSituation);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ plate: 'RTA4B21', times: 2, side: 'after' });
  });
  it('mesmos pontos: 3 de 3 e, com "2 de 3", também os vistos em 2', () => {
    const segs = [[read('1', 'cam-01', brAt(DAY, 14, 51), 'RTA4B21'), read('2', 'cam-01', brAt(DAY, 14, 49), 'KLM7C55')],
      [read('3', 'cam-02', brAt(DAY, 15, 4), 'RTA4B21')], [read('4', 'cam-05', brAt(DAY, 15, 33), 'RTA4B21'), read('5', 'cam-05', brAt(DAY, 15, 37), 'KLM7C55')]];
    expect(samePointsReport(segs, 3, noSituation).map(r => r.plate)).toEqual(['RTA4B21']);
    expect(samePointsReport(segs, 2, noSituation).map(r => `${r.plate}:${r.count}`)).toEqual(['RTA4B21:3', 'KLM7C55:2']);
  });
  it('leitura para corrigir: ABC1O23 sugere ABC1D23 (placa da lista)', () => {
    expect(plateCandidates('ABC1O23')).toContain('ABC1D23');
    const list = readsToFix([read('x', 'cam-01', brAt(DAY, 14, 40), 'ABC1O23', { confidence: 61 })],
      { watch: new Map([['ABC1D23', 'Furto ou roubo']]), registry: new Map(), seen: new Map() }, new Set());
    expect(list[0]).toMatchObject({ suggestion: 'ABC1D23', kind: 'low' });
    expect(list[0].why).toMatch(/O↔D, 61%.*Furto ou roubo/);
  });
  it('sem reports.investigate a lista não mostra as pesquisas', () => {
    const can = (p: string) => ['reports.view', 'reports.frequent'].includes(p);
    const kinds = visibleReports(can, true).map(r => r.kind);
    expect(kinds).toContain('movement');
    expect(kinds).not.toContain('convoy');
    expect(kinds).not.toContain('same_points');
  });
});

describe('servidor de demonstração', () => {
  beforeEach(() => localStorage.clear());
  const reason = { kind: 'event' as const, text: 'furto na garagem', eventId: null };

  it('Movimento abre com a empresa da pessoa e o dia de hoje, só com números', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-06', 'Teste de relatórios');
    const ctx = await api.reports.context();
    expect(ctx.companyId).toBe('emp-01');
    const now = new Date().toISOString();
    const res = await api.reports.movement({ companyId: null, unitIds: ctx.unitIds, cameraIds: [], ...periodRange('today', '2026-12-01T18:45:00.000Z') });
    expect(res.scale).toBe('1h');
    expect(res.passages).toBeGreaterThan(300);
    expect(res.distinct).toBeLessThan(res.passages);
    expect(res.fullReadPct).toBeGreaterThan(90);
    expect(res.series.filter(p => p.inProgress)).toHaveLength(1);
    expect(JSON.stringify(res)).not.toMatch(/ABC1D23/);
    void now;
  });

  it('Andaram juntos não pesquisa sem motivo; com motivo vai para o registro', async () => {
    const api = createMockApi();
    const p = periodRange('30d', '2026-12-01T18:45:00.000Z');
    const q = { plate: 'ABC1D23', windowSec: 120, minTimes: 3, ...p, unitIds: [], cameraIds: [], companyId: 'emp-01' };
    await expect(api.reports.convoy({ ...q, reason: { kind: 'other', text: '' } })).rejects.toThrow(/motivo/i);
    const res = await api.reports.convoy({ ...q, reason });
    expect(res.rows[0]).toMatchObject({ plate: 'RTA4B21', times: 7, days: 5, side: 'after' });
    expect(Math.abs(res.rows[0].avgDeltaSec - 40)).toBeLessThanOrEqual(5);
    expect(res.rows.map(r => r.plate)).toEqual(expect.arrayContaining(['KLM7C55', 'RTY2B34', 'HJK3F80']));
    expect(res.rows.find(r => r.plate === 'RTY2B34')?.situation).toBe('watch');
    const audit = await api.list('audit');
    expect(audit.some(a => a.action === 'report.search' && a.text.includes('ABC1D23') && /furto na garagem/.test(a.reason ?? ''))).toBe(true);
  });

  it('Mesmos pontos: 3 trechos de hoje mostram só RTA4B21; com "2 de 3" entra KLM7C55', async () => {
    const api = createMockApi();
    const segments = [
      { cameraIds: ['cam-01'], from: brAt(DAY, 14, 46), to: brAt(DAY, 14, 56) },
      { cameraIds: ['cam-02'], from: brAt(DAY, 15, 0), to: brAt(DAY, 15, 10) },
      { cameraIds: ['cam-05'], from: brAt(DAY, 15, 30), to: brAt(DAY, 15, 40) }
    ];
    const all = await api.reports.samePoints({ companyId: 'emp-01', segments, minSegments: 3, reason });
    expect(all.rows.map(r => r.plate)).toEqual(['RTA4B21']);
    const some = await api.reports.samePoints({ companyId: 'emp-01', segments, minSegments: 2, reason });
    expect(some.rows.find(r => r.plate === 'KLM7C55')?.count).toBe(2);
  });

  it('Corrigir ABC1O23 para ABC1D23 guarda as duas e gera o alerta tardio da lista "Furto ou roubo"', async () => {
    const api = createMockApi();
    const list = await api.reports.readsToFix({ companyId: 'emp-01', unitIds: [], cameraIds: [], ...periodRange('today', '2026-12-01T18:45:00.000Z') });
    const item = list.find(x => x.plate === 'ABC1O23')!;
    expect(item.suggestion).toBe('ABC1D23');
    const { correction, lateHit } = await api.reports.correctRead(item.id, 'ABC1D23');
    expect(correction).toMatchObject({ original: 'ABC1O23', corrected: 'ABC1D23' });
    expect(lateHit).toMatchObject({ entryId: 'wl-10', late: { original: 'ABC1O23' } });
    const ev = (await api.list('events')).find(e => e.id === lateHit!.eventId)!;
    expect(ev.description).toMatch(/Lida errado às 14:40/);
    const again = await api.reports.readsToFix({ companyId: 'emp-01', unitIds: [], cameraIds: [], ...periodRange('today', '2026-12-01T18:45:00.000Z') });
    expect(again.some(x => x.id === item.id)).toBe(false);
  });

  it('Frequentes: "só não cadastrados" esconde moradores e mostra o carro que entra todo dia útil', async () => {
    const api = createMockApi();
    const rows = await api.reports.frequent({ companyId: 'emp-01', unitIds: [], cameraIds: [], ...periodRange('30d', '2026-12-01T18:45:00.000Z'), onlyUnregistered: true, minDays: 5 });
    expect(rows.every(r => r.situation === 'unregistered' || (r.situation === 'watch' && !/Morador/.test(r.situationLabel)))).toBe(true);
    const daily = rows.find(r => r.plate === 'PRS3T45')!;
    expect(daily.typical).toMatch(/dias úteis, 0[78]h/);
  });

  it('Envio semanal do Movimento sai como anexo; Frequentes, como link; pesquisa não agenda', async () => {
    const api = createMockApi();
    const base = { companyId: 'emp-01', filter: { unitIds: [], cameraIds: [], period: 'last_week' as const }, frequency: 'weekly' as const, day: 1, time: '07:00', recipients: { userIds: ['usr-06'], emails: [] } };
    const mov = await api.reports.createSchedule({ ...base, report: 'movement', name: 'Movimento semanal', format: 'pdf' });
    expect((await api.reports.sendNow!(mov.id)).delivery).toBe('attachment');
    const freq = await api.reports.createSchedule({ ...base, report: 'frequent', name: 'Frequentes semanal', format: 'pdf' });
    expect(freq.format).toBe('link');
    expect((await api.reports.sendNow!(freq.id)).delivery).toBe('link');
    await expect(api.reports.createSchedule({ ...base, report: 'convoy' as never, name: 'Pesquisa', format: 'pdf' })).rejects.toThrow(/não podem ser agendadas/);
  });

  it('Exportar Andaram juntos leva no rodapé quem exportou e o motivo', async () => {
    const api = createMockApi();
    const q = { plate: 'ABC1D23', windowSec: 120, minTimes: 3, ...periodRange('30d', '2026-12-01T18:45:00.000Z'), unitIds: [], cameraIds: [], companyId: 'emp-01', reason };
    const file = await api.reports.exportReport({ kind: 'convoy', format: 'csv', params: q, title: 'Andaram juntos', filtersText: 'ABC1D23 · 2 min · 3 vezes' });
    expect(file.footer).toMatch(/^Exportado por Carlos Mendes em .* · motivo: .*furto na garagem/);
    expect(file.content).toContain('RTA4B21');
  });

  it('operador não pesquisa nem vê frequentes; corrige leituras', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-02', 'Teste de permissões dos relatórios');
    const p = periodRange('today', '2026-12-01T18:45:00.000Z');
    await expect(api.reports.convoy({ plate: 'ABC1D23', windowSec: 120, minTimes: 3, ...p, unitIds: [], cameraIds: [], reason })).rejects.toThrow(/permissão/);
    await expect(api.reports.frequent({ unitIds: [], cameraIds: [], ...p })).rejects.toThrow(/permissão/);
    const fix = await api.reports.readsToFix({ unitIds: [], cameraIds: [], ...p });
    expect(fix.some(x => x.plate === 'ABC1O23')).toBe(true);
  });

  it('Qualidade de leitura da câmera de placa vai para a Saúde (garagem B caiu)', async () => {
    const api = createMockApi();
    await api.list('cameraProblems');
    const open = (await api.list('cameraProblems')).filter(x => !x.until && x.check === 'plate_reads');
    expect(open.map(x => x.cameraId)).toEqual(['cam-06']);
  });

  it('Qualidade por câmera: quem corrige leituras vê a mesma conta da Saúde (24 h × 7 dias)', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-02', 'Teste de relatórios');
    const ana = await api.reports.quality();
    expect(ana.map(q => q.cameraId).sort()).toEqual(['cam-01', 'cam-05', 'cam-13']);
    expect(ana.every(q => q.baselinePct !== null && !q.low)).toBe(true);
    await api.auth.stopImpersonation?.();
    const all = await createMockApi().reports.quality('emp-01');
    expect(all.filter(q => q.low).map(q => q.cameraId)).toEqual(['cam-06']);
  });

  it('Só câmeras que enxergam veículos leem placa; o Aurora tem 5 e mostra o mapa de calor', async () => {
    const api = createMockApi();
    const cams = await api.list('cameras');
    const plates = (id: string) => cams.find(c => c.id === id)!.algorithms.some(a => a.key === 'plates' && a.enabled);
    expect(['cam-03', 'cam-07', 'cam-12'].some(plates)).toBe(false);
    expect(plates('cam-13')).toBe(true);
    const ctx = await api.reports.context('emp-01');
    expect(ctx.cameras.map(c => c.id).sort()).toEqual(['cam-01', 'cam-02', 'cam-05', 'cam-06', 'cam-13']);
    expect(ctx.heatmapEligible).toBe(true);
  });
});
