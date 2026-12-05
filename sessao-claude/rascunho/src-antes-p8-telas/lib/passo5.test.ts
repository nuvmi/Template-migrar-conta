// Passo 5: saúde das câmeras e servidores (regras puras e servidor de demonstração).
import { describe, expect, it } from 'vitest';
import type { Camera, CameraProblem, Maintenance } from '../api/types';
import { seedCollections } from '../api/seed';
import { seedProblems, seedServers } from '../api/seedHealth';
import { createMockApi } from '../api/mock';
import {
  activeMaintenance, attentionRows, availabilityReport, cameraAvailability, DEFAULT_HEALTH_LIMITS, detectChecks, diskFullInDays, guaranteedDays, healthSummary,
  isStale, overdueMaintenance, resolveOutcome, serverAdvice, siteGroupFor, sortByUrgency, staleText, urgencyRank, type CameraReadings, type UrgencyContext
} from './health';
import { canDecide } from './requests';

const NOW = '2026-12-01T18:45:00.000Z'; // 15:45 em Brasília
const ago = (min: number) => new Date(Date.parse(NOW) - min * 60_000).toISOString();
const healthy = (over: Partial<CameraReadings> = {}): CameraReadings => ({
  lastSeenAt: ago(0.1), dropsLastHour: 0, lastFileAt: ago(0.3), shortGapsLastHour: 0, darkPct: 3, darkSince: null, night: false, sceneDiffPct: 4, sceneSince: null,
  sharpnessPct: 100, brightnessPct: 100, lowImageSince: null, fpsRatio: 1, lowFpsSince: null, clockSkewSec: 0, ai: [], ...over
});
const cam = (id = 'cam-09'): Camera => seedCollections.cameras.find(c => c.id === id)!;
const ctx = (open: CameraProblem[], maintenances: Maintenance[] = []): UrgencyContext => ({
  nowIso: NOW, perimeters: seedCollections.perimeters, companies: seedCollections.companies, maintenances, open
});
const p = (over: Partial<CameraProblem> & Pick<CameraProblem, 'id' | 'cameraId' | 'check'>): CameraProblem => ({
  companyId: 'emp-02', unitId: null, severity: 'warning', since: ago(30), until: null, detail: '', algorithm: null, siteGroupId: null, ticketId: null, eventId: null, ...over
});

describe('verificações automáticas', () => {
  it('sinal ok mas sem arquivo novo há 3 min = "sem gravar", crítica, no topo', () => {
    const found = detectChecks(cam('cam-09'), healthy({ lastFileAt: ago(3) }), DEFAULT_HEALTH_LIMITS, NOW);
    expect(found).toMatchObject([{ check: 'not_recording', severity: 'critical' }]);
    const list = [p({ id: 'a', cameraId: 'cam-06', check: 'covered' }), p({ id: 'b', cameraId: 'cam-09', check: 'not_recording', severity: 'critical', since: ago(3) })];
    expect(urgencyRank(list[1], ctx(list))).toBe(1); // regra crítica "Doca de serviço" ativa às 15:45
    expect(sortByUrgency(list, ctx(list))[0].id).toBe('b');
  });
  it('sem sinal: atenção no começo, crítica depois de 5 min; sem sinal suspende as de imagem', () => {
    expect(detectChecks(cam(), healthy({ lastSeenAt: ago(2), darkPct: 99 }), DEFAULT_HEALTH_LIMITS, NOW)).toMatchObject([{ check: 'no_signal', severity: 'warning' }]);
    expect(detectChecks(cam(), healthy({ lastSeenAt: ago(6) }), DEFAULT_HEALTH_LIMITS, NOW)[0].severity).toBe('critical');
  });
  it('imagem 95% escura de dia = tampada; de noite não', () => {
    expect(detectChecks(cam(), healthy({ darkPct: 95, darkSince: ago(1) }), DEFAULT_HEALTH_LIMITS, NOW)[0].check).toBe('covered');
    expect(detectChecks(cam(), healthy({ darkPct: 95, night: true }), DEFAULT_HEALTH_LIMITS, NOW)).toEqual([]);
  });
  it('cena 40% diferente = posição alterada; verificação desligada não aparece', () => {
    expect(detectChecks(cam(), healthy({ sceneDiffPct: 40 }), DEFAULT_HEALTH_LIMITS, NOW)[0].check).toBe('moved');
    const off = { ...cam(), checksOff: [{ check: 'moved' as const, reason: 'Câmera PTZ', byId: 'u', byName: 'U', at: NOW }] };
    expect(detectChecks(off, healthy({ sceneDiffPct: 40 }), DEFAULT_HEALTH_LIMITS, NOW)).toEqual([]);
  });
  it('picotada, relógio, FPS e inteligência parada', () => {
    const found = detectChecks(cam('cam-05'), healthy({ shortGapsLastHour: 8, clockSkewSec: -180, fpsRatio: 0.3, lowFpsSince: ago(15), ai: [{ key: 'plates', lastResultAt: ago(70), busy: true, queueDelayMin: 0 }] }), DEFAULT_HEALTH_LIMITS, NOW);
    expect(found.map(d => d.check).sort()).toEqual(['ai_stalled', 'choppy', 'clock', 'low_fps']);
  });
});

describe('local, manutenção e chamados', () => {
  it('três câmeras do mesmo local caindo juntas viram UMA linha', () => {
    const open = [p({ id: 'x1', cameraId: 'cam-04', check: 'no_signal', companyId: 'emp-03', since: ago(10), siteGroupId: 'g' }),
      p({ id: 'x2', cameraId: 'cam-08', check: 'no_signal', companyId: 'emp-03', since: ago(9), siteGroupId: 'g' }),
      p({ id: 'x3', cameraId: 'cam-11', check: 'no_signal', companyId: 'emp-03', since: ago(8), siteGroupId: 'g' })];
    const rows = attentionRows(open, ctx(open));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'site' });
    expect(siteGroupFor('cam-08', ago(9), [open[0]], seedCollections.cameras, () => 'novo')).toMatchObject({ groupId: 'g' });
    expect(siteGroupFor('cam-09', ago(9), [open[0]], seedCollections.cameras, () => 'novo')).toBeNull();
  });
  it('manutenção até amanhã 18:00 vale; às 18:01 vira "vencida"', () => {
    const m: Maintenance = { id: 'm', cameraId: 'cam-12', companyId: 'emp-01', reason: 'swap', note: '', start: ago(60), until: '2026-12-02T21:00:00.000Z', byId: 'u', byName: 'U', endedAt: null, overdueNotified: false };
    expect(activeMaintenance([m], 'cam-12', NOW)).toBe(m);
    expect(activeMaintenance([m], 'cam-12', '2026-12-02T21:01:00.000Z')).toBeNull();
    expect(overdueMaintenance([m], 'cam-12', '2026-12-02T21:01:00.000Z')).toBe(m);
    const open = [p({ id: 'z', cameraId: 'cam-12', check: 'no_signal', severity: 'critical' })];
    expect(urgencyRank(open[0], ctx(open, [m]))).toBe(9);
    expect(healthSummary(seedCollections.cameras, open, [m], NOW)).toMatchObject({ maintenance: 1, noSignal: 0 });
  });
  it('chamado só fecha quando a verificação passa', () => {
    expect(resolveOutcome({ problemIds: ['a'] }, [{ id: 'a', until: null }])).toBe('verifying');
    expect(resolveOutcome({ problemIds: ['a'] }, [{ id: 'a', until: NOW }])).toBe('resolved');
  });
});

describe('disponibilidade', () => {
  it('manutenção fica separada e não conta como falha', () => {
    const from = '2026-11-10T03:00:00.000Z', to = '2026-11-11T03:00:00.000Z';
    const down = [p({ id: 'd', cameraId: 'cam-04', check: 'no_signal', since: '2026-11-10T12:00:00.000Z', until: '2026-11-10T18:00:00.000Z' })];
    const m: Maintenance = { id: 'm', cameraId: 'cam-04', companyId: 'emp-03', reason: 'adjust', note: '', start: '2026-11-10T12:00:00.000Z', until: '2026-11-10T15:00:00.000Z', byId: 'u', byName: 'U', endedAt: null, overdueNotified: false };
    const a = cameraAvailability('cam-04', down, [m], from, to, { recording: true });
    expect(a).toMatchObject({ maintenanceMin: 180, downMin: 180, drops: 1 });
    expect(a.upPct).toBeCloseTo(((21 * 60 - 180) / (21 * 60)) * 100, 0);
  });
  it('relatório do mês por unidade e câmera', () => {
    const r = availabilityReport('2026-11', seedCollections.cameras, seedCollections.companies, seedProblems, [], '2026-12-01T18:45:00.000Z');
    expect(r.units.length).toBeGreaterThan(3);
    const oliveiras = r.units.find(u => u.unitId === 'un-08')!;
    expect(oliveiras.longestMin).toBeGreaterThanOrEqual(160); // queda do provedor em 17/11 (2 h 40)
  });
});

describe('servidores', () => {
  it('sem dado há mais de 2 min mostra "Sem dados há X min", nunca 0%', () => {
    const sp = seedServers.find(s => s.id === 'srv-sp-01')!;
    expect(isStale(sp, NOW)).toBe(true);
    expect(staleText(sp, NOW)).toBe('Sem dados há 6 min');
  });
  it('previsão de disco cheio quando faltar menos de 30 dias', () => {
    const go1 = seedServers.find(s => s.id === 'srv-go-01')!;
    expect(diskFullInDays(go1)).toBe(19);
    expect(guaranteedDays(go1, 212)).toBe(30);
    expect(serverAdvice({ ...go1, lastDataAt: NOW }, seedServers.map(s => ({ ...s, lastDataAt: NOW })), seedCollections.cameras, NOW).text).toMatch(/enche em 19 dias.*Goiânia 2/);
    expect(diskFullInDays(seedServers.find(s => s.id === 'srv-go-02')!)).toBeNull();
  });
});

describe('servidor de demonstração', () => {
  const fresh = () => { localStorage.clear(); return createMockApi(); };
  it('abre com os mesmos problemas do exemplo (a verificação não inventa nem apaga)', async () => {
    const api = fresh();
    const open = (await api.list('cameraProblems')).filter(x => !x.until).map(x => x.id).sort();
    expect(open).toEqual(seedProblems.filter(x => !x.until).map(x => x.id).sort());
  });
  it('tampar gera "Imagem tampada" e uma ocorrência de atenção', async () => {
    const api = fresh();
    await api.health.simulate!('cover', 'cam-01');
    const prob = (await api.list('cameraProblems')).find(x => x.cameraId === 'cam-01' && x.check === 'covered' && !x.until)!;
    expect(prob.eventId).toBeTruthy();
    expect((await api.get('events', prob.eventId!))).toMatchObject({ severity: 'warning', cameraId: 'cam-01' });
  });
  it('girar gera "Posição alterada"; "Usar como referência" limpa', async () => {
    const api = fresh();
    await api.health.simulate!('rotate', 'cam-01');
    expect((await api.list('cameraProblems')).some(x => x.cameraId === 'cam-01' && x.check === 'moved' && !x.until)).toBe(true);
    await api.health.useAsReference('cam-01');
    expect((await api.list('cameraProblems')).some(x => x.cameraId === 'cam-01' && x.check === 'moved' && !x.until)).toBe(false);
  });
  it('queda do local inteiro = uma linha e UM aviso; a volta avisa quem recebeu', async () => {
    const api = fresh();
    await api.health.simulate!('site_down', 'cam-03');
    const open = (await api.list('cameraProblems')).filter(x => !x.until && x.check === 'no_signal' && x.companyId === 'emp-02');
    expect(open.length).toBe(4);
    expect(new Set(open.map(x => x.siteGroupId)).size).toBe(1);
    const notices = (await api.list('healthNotices')).filter(n => n.companyId === 'emp-02' && n.kind !== 'back' && Date.parse(n.at) > Date.parse('2026-12-01T18:44:00Z'));
    expect(notices.filter(n => n.kind === 'site_down')).toHaveLength(1);
    expect(notices.filter(n => n.kind === 'down' && n.cameraIds.some(id => open.some(o => o.cameraId === id)))).toHaveLength(0);
    await api.health.simulate!('recover', 'cam-03');
    const back = (await api.list('healthNotices')).find(n => n.kind === 'back' && n.companyId === 'emp-02')!;
    expect(back.text).toMatch(/4 câmeras .* voltaram/);
  });
  it('em manutenção não avisa; desligar verificação pede motivo e vai para o registro', async () => {
    const api = fresh();
    await api.health.setMaintenance('cam-01', { reason: 'adjust', note: '', until: '2026-12-02T21:00:00.000Z' });
    const before = (await api.list('healthNotices')).length;
    await api.health.simulate!('no_signal', 'cam-01');
    expect((await api.list('healthNotices')).length).toBe(before);
    await expect(api.health.setCheck('cam-02', 'blurry', false, '')).rejects.toThrow(/Explique/);
    await api.health.setCheck('cam-02', 'blurry', false, 'Lente antiga, troca em janeiro');
    expect((await api.list('audit'))[0]).toMatchObject({ action: 'health.check.off', reason: 'Lente antiga, troca em janeiro' });
    expect((await api.list('cameraProblems')).some(x => x.cameraId === 'cam-02' && x.check === 'blurry' && !x.until)).toBe(false);
  });
  it('chamado "resolvido" espera a verificação e fecha sozinho quando a câmera volta', async () => {
    const api = fresh();
    await api.health.simulate!('stop_recording', 'cam-01');
    const prob = (await api.list('cameraProblems')).find(x => x.cameraId === 'cam-01' && x.check === 'not_recording' && !x.until)!;
    const t = await api.health.openTicket({ cameraIds: ['cam-01'], problemIds: [prob.id], assignee: { kind: 'partner', id: 'rev-03' }, note: '' });
    expect((await api.health.updateTicket(t.id, { status: 'resolved' })).status).toBe('verifying');
    await api.health.simulate!('recover', 'cam-01');
    expect((await api.get('tickets', t.id))!.status).toBe('resolved');
  });
  it('servidor parado aparece como sem dados; os outros continuam atualizados', async () => {
    const api = fresh();
    const servers = await api.list('videoServers');
    const now = '2026-12-01T18:45:30.000Z';
    expect(isStale(servers.find(s => s.id === 'srv-sp-01')!, now)).toBe(true);
    expect(isStale(servers.find(s => s.id === 'srv-go-01')!, now)).toBe(false);
  });
});

describe('respostas do Passo 4', () => {
  const coord = { id: 'usr-06', tier: 'coordenador', role: 'coordinator', companyId: 'emp-01', resellerId: null, permissions: ['requests.decide', 'users.manage'] };
  const perm = (userId: string) => ({ ...seedCollections.accessRequests.find(r => r.kind === 'permission')!, requester: { userId, name: 'X', organization: '', verified: false, email: '', phone: '' }, companyId: 'emp-01' });
  it('coordenador decide pedido de permissão de quem está nos grupos dele', () => {
    expect(canDecide(perm('usr-02'), coord, seedCollections.groups)).toBe(true);
    expect(canDecide(perm('usr-08'), coord, seedCollections.groups)).toBe(false);
  });
  it('dias acima do plano viram pedido para o parceiro', async () => {
    localStorage.clear();
    const api = createMockApi();
    await api.auth.impersonate('usr-05', 'Teste de dias acima do plano');
    const saved = await api.update('cameras', 'cam-03', { retention: 120 });
    expect(saved).toMatchObject({ retention: 30, retentionRequested: 120 });
    const req = (await api.list('accessRequests')).find(r => r.kind === 'retention' && r.cameraIds[0] === 'cam-03')!;
    expect(req.retention).toEqual({ days: 120, planDays: 60 });
    await api.auth.stopImpersonation();
    await api.requests.decide(req.id, { outcome: 'access', granted: [], hours: null, note: '' });
    expect(await api.get('cameras', 'cam-03')).toMatchObject({ retention: 120, retentionRequested: null });
  });
});
