import { describe, expect, it } from 'vitest';
import type { AnalyticKey } from '../api/types';
import { seedCollections } from '../api/seed';
import { cameraCharge } from '../pages/plataforma/commercial';
import { allProblems, blankCamera, blankConnection, changedFields, connectionSummary, pickVideoServer, planImpact, stepProblems, syncLegacy, type CameraDraft } from './cameraSetup';

const plan = { analytics: ['plates', 'perimeter'] as AnalyticKey[], maxCameras: 3, retentionDays: 15 };
const ok = (): CameraDraft => ({
  ...blankCamera('emp-01', '2026-12-01'), name: 'Portaria', location: 'Entrada', unitId: 'un-01',
  connection: { ...blankConnection('rtsp'), host: '203.0.113.10', username: 'operador', passwordSet: true } as CameraDraft['connection']
});

describe('etapas do cadastro', () => {
  it('rascunho em branco aponta o que falta em cada etapa', () => {
    const d = blankCamera(null);
    expect(stepProblems('identificacao', d).map(p => p.field)).toEqual(['name', 'companyId', 'location']);
    expect(stepProblems('conexao', d).map(p => p.field)).toEqual(['host', 'username', 'password']);
    expect(allProblems(ok(), { companyHasUnits: true })).toEqual([]);
  });
  it('senha digitada agora vale; senha já guardada também', () => {
    const d = ok();
    d.connection = { ...blankConnection('rtsp'), host: 'portaria.exemplo.test', username: 'a' } as CameraDraft['connection'];
    expect(stepProblems('conexao', d).some(p => p.field === 'password')).toBe(true);
    expect(stepProblems('conexao', d, { secrets: { password: true, verificationCode: false } })).toEqual([]);
  });
  it('cada caminho pede só os seus campos', () => {
    const d = ok();
    d.connection = blankConnection('p2p');
    expect(stepProblems('conexao', d).map(p => p.field)).toEqual(['accountKeyId', 'serial', 'verificationCode']);
    d.connection = blankConnection('push');
    expect(stepProblems('conexao', d)).toEqual([]);
    d.mode = 'captures';
    expect(stepProblems('conexao', d).map(p => p.field)).toEqual(['mode']);
  });
  it('não aceita usuário e senha dentro do link', () => {
    const d = ok();
    d.lan = { host: '', port: null, customUrl: 'rtsp://admin:123@10.0.0.2/stream' };
    expect(stepProblems('conexao', d).map(p => p.field)).toContain('customUrl');
  });
  it('agenda, algoritmos e botões são conferidos', () => {
    const d = ok();
    d.recordingConfig = { ...d.recordingConfig, schedule: [{ days: [1], from: '18:00', to: '08:00' }] };
    expect(stepProblems('gravacao', d)[0].message).toMatch(/início/);
    d.algorithms = d.algorithms.map(a => (a.key === 'plates' ? { ...a, enabled: true, imagesDays: 40, recordsDays: 30 } : a));
    expect(stepProblems('inteligencia', d)[0].message).toMatch(/imagens/);
    d.actions = [{ id: 'a', name: 'Portão', method: 'POST', url: 'ftp://x', headerNames: [], body: '{x' }];
    expect(stepProblems('integracoes', d).length).toBe(2);
  });
});

describe('impacto no plano', () => {
  it('soma só os algoritmos ligados que o plano libera; avisa o que está fora', () => {
    const d = { ...ok(), status: 'online' as const, retention: 15 };
    d.algorithms = d.algorithms.map(a => ({ ...a, enabled: a.key === 'plates' || a.key === 'facial' }));
    const r = planImpact(d, plan, []);
    expect(r.outOfPlan).toEqual(['facial']);
    expect(r.monthly).toBe(12 + 10 + 4);
    expect(r.overRetention).toBe(false);
  });
  it('dias acima do plano viram custo adicional; câmeras acima do limite avisam', () => {
    const d = { ...ok(), status: 'online' as const, retention: 30 };
    const r = planImpact(d, plan, [{ id: 'x', status: 'online' }, { id: 'y', status: 'offline' }, { id: 'z', status: 'online' }]);
    expect(r.overRetention).toBe(true);
    expect(r.extraRetention).toBe(3);
    expect(r.overCameras).toBe(true);
  });
  it('rascunho não conta no plano nem na cobrança', () => {
    const d = ok();
    expect(planImpact(d, plan, [{ id: 'x', status: 'draft' }])).toMatchObject({ cameras: 0, monthly: 0, draft: true });
    expect(planImpact(d, plan, [], { activating: true }).draft).toBe(false);
    expect(cameraCharge({ ...d, status: 'draft' }, { analytics: ['plates'] }).billed).toBe(false);
  });
  it('a cobrança dos dados de exemplo não mudou (algoritmos ligados = analíticos do plano)', () => {
    const c = seedCollections.cameras[0];
    expect(cameraCharge(c, { analytics: ['plates', 'facial'] }).analyticKeys).toEqual(['facial', 'plates']);
    expect(cameraCharge({ ...c, algorithms: c.algorithms.map(a => ({ ...a, enabled: false })) }, { analytics: ['plates', 'phone'] }).analyticKeys).toEqual(['phone']);
  });
});

describe('servidor de vídeo e exibição', () => {
  const servers = [
    { id: 'a', name: 'A', region: 'Sul', used: 10, capacity: 100, online: true },
    { id: 'b', name: 'B', region: 'Sudeste', used: 299, capacity: 300, online: true },
    { id: 'c', name: 'C', region: 'Sudeste', used: 50, capacity: 300, online: true },
    { id: 'd', name: 'D', region: 'Sudeste', used: 0, capacity: 300, online: false }
  ];
  it('escolhe online, com vaga, da região e menos ocupado', () => {
    expect(pickVideoServer(servers, 'Sudeste')?.id).toBe('c');
    expect(pickVideoServer(servers, 'Norte')?.id).toBe('a');
    expect(pickVideoServer([], 'Sul')).toBeNull();
  });
  it('resumo da conexão nunca mostra senha', () => {
    const d = ok();
    expect(connectionSummary(d.connection)).toBe('rtsp://203.0.113.10:554 · canal 1');
    expect(JSON.stringify(d)).not.toMatch(/senha|password"\s*:\s*"/i);
  });
  it('histórico lista o que mudou e espelha os campos antigos', () => {
    const a = ok(), b = { ...ok(), name: 'Outro', retention: 30 };
    expect(changedFields(a, b)).toEqual(['nome', 'dias guardados']);
    expect(syncLegacy({ ...a, recordingConfig: { ...a.recordingConfig, mode: 'off' } })).toMatchObject({ recording: false, ip: '203.0.113.10' });
  });
});
