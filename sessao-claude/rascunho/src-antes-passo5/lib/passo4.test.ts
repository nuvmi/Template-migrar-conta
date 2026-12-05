// Passo 4: registro de atividades e solicitações de acesso (regras puras e servidor de demonstração).
import { describe, expect, it } from 'vitest';
import type { AccessRequest, AuditEntry } from '../api/types';
import { seedAccessRequests, seedAudit } from '../api/seedAudit';
import { createMockApi } from '../api/mock';
import { auditActions, auditCsv, diffRecords, filterAudit, outsideSchedule, sealEntry, summarizeDay, verifyChain } from './audit';
import { canDecide, effectiveStatus, grantAllows, grantState, nextRequestNumber } from './requests';

const draft = (over: Partial<AuditEntry> = {}): Omit<AuditEntry, 'seq' | 'prevHash' | 'hash'> => ({
  id: 'x', at: '2026-12-01T15:00:00.000Z', actorId: 'u', actorName: 'Ana', actorRole: 'Operadora', actorCompanyId: 'emp', viaSupport: null,
  action: 'rule.update', category: 'change', text: 'Alterou a regra A', targetId: 'r', targetName: 'A', targetKind: 'rule', companyId: 'emp',
  reason: '', changes: [], snapshot: null, video: null, rows: null, origin: { ip: '203.0.113.1', city: 'Goiânia', device: 'Chrome', app: 'web', sessionId: 's' }, result: 'ok', ...over
});

describe('corrente de integridade', () => {
  it('números seguidos por empresa e cada um aponta para o anterior', () => {
    const list: AuditEntry[] = [];
    for (let i = 0; i < 3; i++) list.unshift(sealEntry(list, draft({ id: 'e' + i })));
    list.unshift(sealEntry(list, draft({ id: 'outra', companyId: 'emp-2' })));
    expect(list.filter(e => e.companyId === 'emp').map(e => e.seq).sort()).toEqual([1, 2, 3]);
    expect(list[0].seq).toBe(1);
    expect(verifyChain(list, 'emp')).toMatchObject({ ok: true, checked: 3 });
  });
  it('mexer num registro quebra a corrente', () => {
    const list: AuditEntry[] = [];
    for (let i = 0; i < 3; i++) list.unshift(sealEntry(list, draft({ id: 'e' + i })));
    const tampered = list.map(e => (e.id === 'e1' ? { ...e, text: 'Outra coisa' } : e));
    expect(verifyChain(tampered, 'emp')).toMatchObject({ ok: false, brokenAt: 'e1' });
    const removed = list.filter(e => e.id !== 'e1');
    expect(verifyChain(removed, 'emp').ok).toBe(false);
  });
  it('o registro de exemplo confere em todas as empresas', () => {
    for (const c of [null, 'emp-01', 'emp-02', 'emp-03']) expect(verifyChain(seedAudit, c).ok).toBe(true);
  });
  it('toda ação do exemplo tem código no catálogo (nada de "rota não identificada")', () => {
    for (const e of seedAudit) { expect(auditActions[e.action], e.action).toBeTruthy(); expect(e.text.length).toBeGreaterThan(3); }
  });
});

describe('antes e depois', () => {
  it('sensibilidade e horário da regra em texto', () => {
    const before = { sensitivity: 3, windows: [{ days: [0, 1, 2, 3, 4, 5, 6], from: '22:00', to: '06:00' }], name: 'A' };
    const after = { ...before, sensitivity: 4, windows: [{ days: [0, 1, 2, 3, 4, 5, 6], from: '20:00', to: '06:00' }] };
    expect(diffRecords('rule', before, after)).toEqual([
      { field: 'Sensibilidade', key: 'sensitivity', before: 'Média', after: 'Alta' },
      { field: 'Quando vale', key: 'windows', before: '22:00 → 06:00', after: '20:00 → 06:00' }
    ]);
  });
  it('permissões mostram só o que entrou e saiu, com nome', () => {
    const c = diffRecords('user', { permissions: ['a', 'b'] }, { permissions: ['b', 'c'] }, (_k, id) => id.toUpperCase());
    expect(c).toEqual([{ field: 'Permissões', key: 'permissions', before: 'A', after: 'C' }]);
  });
});

describe('filtros, resumo e exportação', () => {
  it('busca sem acento e por categoria', () => {
    expect(filterAudit(seedAudit, { q: 'garagem bloco b' }).some(e => e.id === 'aud-17')).toBe(true);
    expect(filterAudit(seedAudit, { categories: ['support'] }).every(e => e.category === 'support')).toBe(true);
    expect(filterAudit(seedAudit, { from: '2026-12-01', to: '2026-12-01' }).every(e => e.at >= '2026-12-01T03:00')).toBe(true);
  });
  it('resumo do dia', () => {
    const s = summarizeDay(seedAudit, '2026-12-01', 1);
    expect(s.videos).toBe(4);
    expect(s.shares).toBe(1);
    expect(s.anomalies).toBe(1);
  });
  it('CSV protege contra fórmula', () => {
    const e = sealEntry([], draft({ text: '=HYPERLINK("x")' }));
    expect(auditCsv([e], iso => iso)).toContain(`"'=HYPERLINK(""x"")"`);
  });
  it('horário permitido (atravessa a meia-noite)', () => {
    const w = [{ days: [1, 2, 3, 4, 5], from: '07:00', to: '19:00' }];
    expect(outsideSchedule(w, '2026-12-01T09:40:00.000Z')).toBe(true); // terça 06:40
    expect(outsideSchedule(w, '2026-12-01T15:00:00.000Z')).toBe(false);
    expect(outsideSchedule([], '2026-12-01T09:40:00.000Z')).toBe(false);
  });
});

describe('pedidos de acesso (regras)', () => {
  const pm = seedAccessRequests.find(r => r.id === 'req-01')!;
  const approved: AccessRequest = { ...pm, status: 'approved', decision: { byId: 'usr-06', byName: 'Bruno', at: '2026-12-01T18:00:00.000Z', note: '', outcome: 'access', granted: ['recording'], accessUntil: '2026-12-08T18:00:00.000Z', clipId: null, role: null, groupId: null } };
  it('número sem pular', () => { expect(nextRequestNumber(2026, seedAccessRequests)).toBe('SOL-2026-0096'); });
  it('sem resposta no prazo, expira', () => {
    expect(effectiveStatus(pm, '2026-12-01T20:00:00.000Z')).toBe('pending');
    expect(effectiveStatus(pm, '2026-12-01T21:15:00.000Z')).toBe('expired');
  });
  it('polícia com "só o período pedido, 7 dias": só as 2 câmeras, só o período, sem ao vivo, depois vence', () => {
    const now = '2026-12-02T12:00:00.000Z';
    expect(grantAllows(approved, 'cam-01', 'recording', now, '2026-11-30T22:00:00.000Z').ok).toBe(true);
    expect(grantAllows(approved, 'cam-02', 'recording', now, '2026-11-30T22:00:00.000Z').ok).toBe(false);
    expect(grantAllows(approved, 'cam-01', 'recording', now, '2026-11-29T22:00:00.000Z').ok).toBe(false);
    expect(grantAllows(approved, 'cam-01', 'live', now).ok).toBe(false);
    expect(grantAllows(approved, 'cam-01', 'recording', '2026-12-09T00:00:00.000Z').reason).toBe('Acesso expirado.');
    expect(grantState({ ...approved, status: 'revoked' }, now)).toBe('revoked');
  });
  it('coordenador decide só as câmeras dos grupos dele', () => {
    const groups = [{ id: 'g', companyId: 'emp-01', name: 'G', description: '', visibility: 'private' as const, alerts: true, coordinatorId: 'usr-06', userIds: [], cameraIds: ['cam-01', 'cam-05'] }];
    const coord = { id: 'usr-06', tier: 'coordenador', role: 'coordinator', companyId: 'emp-01', resellerId: null, permissions: ['requests.decide'] };
    expect(canDecide(pm, coord, groups)).toBe(true);
    expect(canDecide({ ...pm, cameraIds: ['cam-01', 'cam-02'] }, coord, groups)).toBe(false);
    expect(canDecide(pm, { ...coord, companyId: 'emp-02' }, groups)).toBe(false);
  });
});

describe('servidor de demonstração', () => {
  const fresh = () => { localStorage.clear(); return createMockApi(); };
  it('mudar a sensibilidade de uma regra gera registro com antes e depois, e dá para desfazer', async () => {
    const api = fresh();
    await api.update('perimeters', 'per-03', { sensitivity: 5 });
    const [e] = await api.list('audit');
    expect(e).toMatchObject({ action: 'rule.update', category: 'change', targetId: 'per-03' });
    expect(e.changes[0]).toMatchObject({ field: 'Sensibilidade', after: 'Muito alta' });
    const undo = await api.audit.undo(e.id);
    expect(undo.action).toBe('change.undo');
    expect((await api.get('perimeters', 'per-03'))!.sensitivity).not.toBe(5);
    await expect(api.audit.undo(e.id)).rejects.toThrow(/já foi desfeita/);
    expect((await api.audit.verify('emp-02')).ok).toBe(true);
  });
  it('não existe editar nem apagar registro: a tentativa dá erro e fica registrada', async () => {
    const api = fresh();
    await expect(api.remove('audit', 'aud-01')).rejects.toThrow(/não pode ser alterado/);
    await expect(api.update('audit', 'aud-01', { text: 'x' })).rejects.toThrow();
    const list = await api.list('audit');
    expect(list.some(e => e.id === 'aud-01')).toBe(true);
    expect(list[0]).toMatchObject({ action: 'audit.denied', result: 'denied' });
  });
  it('assistir vira UM registro com o período', async () => {
    const api = fresh();
    const before = (await api.list('audit')).length;
    await api.audit.trackVideo({ cameraId: 'cam-01', mode: 'recording', phase: 'start', position: '2026-11-30T21:00:00.000Z' });
    for (let i = 0; i < 5; i++) await api.audit.trackVideo({ cameraId: 'cam-01', mode: 'recording', phase: 'beat', position: `2026-11-30T21:0${i + 1}:00.000Z` });
    await api.audit.trackVideo({ cameraId: 'cam-01', mode: 'recording', phase: 'stop', position: '2026-11-30T21:20:00.000Z' });
    const list = await api.list('audit');
    expect(list.length).toBe(before + 1);
    expect(list[0].video).toMatchObject({ cameraId: 'cam-01', mode: 'recording', start: '2026-11-30T21:00:00.000Z', end: '2026-11-30T21:20:00.000Z' });
    expect(list[0].text).toContain('30/11 18:00–18:20');
  });
  it('exportar e mostrar RTSP ficam registrados; senha nunca aparece', async () => {
    const api = fresh();
    await api.cameras.saveSecrets('cam-01', { password: 'senha-secreta-777' });
    await api.audit.sensitive('camera.rtsp.view', 'cam-01');
    const file = await api.audit.exportFile('csv', {});
    const list = await api.list('audit');
    expect(list[0]).toMatchObject({ action: 'audit.export', category: 'sensitive' });
    expect(list[1]).toMatchObject({ action: 'camera.rtsp.view', category: 'sensitive' });
    expect(file.content + JSON.stringify(list)).not.toContain('senha-secreta-777');
  });
  it('5 senhas erradas travam a conta; o desbloqueio registra quem destravou', async () => {
    const api = fresh();
    for (let i = 0; i < 4; i++) await expect(api.auth.login('pedro@exemplo.test', 'errada')).rejects.toThrow(/incorretos/);
    await expect(api.auth.login('pedro@exemplo.test', 'errada')).rejects.toThrow(/travada/);
    expect((await api.get('users', 'usr-03'))!.lockedUntil).toBeTruthy();
    expect((await api.list('securityAlerts'))[0]).toMatchObject({ kind: 'failed_logins', userId: 'usr-03', status: 'open' });
    await api.security.unlock('usr-03', 'Confirmado por telefone.');
    expect((await api.get('users', 'usr-03'))!.lockedUntil).toBeNull();
    expect((await api.list('audit'))[0]).toMatchObject({ action: 'auth.unlock', actorName: 'Carlos Mendes' });
  });
  it('"Enviar só um corte" gera corte com protocolo e não libera as câmeras', async () => {
    const api = fresh();
    const r = await api.requests.decide('req-01', { outcome: 'clip', granted: [], hours: null, note: '' });
    expect(r.decision).toMatchObject({ outcome: 'clip' });
    expect(r.decision!.clipId).toBeTruthy();
    const clip = await api.get('clips', r.decision!.clipId!);
    expect(clip!.protocol).toMatch(/^CRT-2026-/);
    expect(grantAllows(r, 'cam-01', 'recording', '2026-12-01T19:00:00.000Z').ok).toBe(false);
  });
  it('aprovar e revogar: o acesso corta na hora', async () => {
    const api = fresh();
    const r = await api.requests.decide('req-01', { outcome: 'access', granted: ['recording'], hours: 168, note: '' });
    expect(grantState(r, '2026-12-01T19:00:00.000Z')).toBe('active');
    const out = await api.requests.revoke('req-01');
    expect(out.status).toBe('revoked');
    await expect(api.audit.trackVideo({ cameraId: 'cam-01', mode: 'recording', phase: 'start', requestId: 'req-01', position: '2026-11-30T21:00:00.000Z' })).rejects.toThrow(/revogado/);
  });
  it('recusar exige motivo', async () => {
    const api = fresh();
    await expect(api.requests.decide('req-01', { outcome: 'reject', granted: [], hours: null, note: '' })).rejects.toThrow(/motivo/);
  });
  it('conta nova pela tela de login, com o código da empresa', async () => {
    const api = fresh();
    await expect(api.requests.requestAccount({ name: 'Teste Silva', email: 't@exemplo.test', phone: '(62) 99999-0000', accessCode: 'NAOEXISTE', role: 'Morador', reason: '' })).rejects.toThrow(/Código/);
    const { number } = await api.requests.requestAccount({ name: 'Teste Silva', email: 't@exemplo.test', phone: '(62) 99999-0000', accessCode: 'aurora-2026', role: 'Morador do 101', reason: '' });
    expect(number).toMatch(/^SOL-2026-/);
    const r = (await api.list('accessRequests')).find(x => x.number === number)!;
    const done = await api.requests.decide(r.id, { outcome: 'access', granted: [], hours: null, note: '', role: 'resident', groupId: null });
    expect(done.status).toBe('approved');
    expect((await api.list('users')).some(u => u.email === 't@exemplo.test' && u.status === 'invited')).toBe(true);
  });
});
