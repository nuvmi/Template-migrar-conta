import { describe, expect, it } from 'vitest';
import { capturedSeconds, canDownload, clipLimits, clipProblems, gapsIn, isExpired, nextProtocol, timelapseMath, timelapseProblems, validUntilFrom, demoSha256 } from './clips';
import { blankRule, crossesMidnight, dispatchOnClassify, dispatchOnCreate, legacyFields, ruleActiveAt, ruleProblems, ruleSentence, ruleStats, shapeProblem, windowActive, windowLabel } from './alarmRules';
import { cellLocked, defaultPrefs, deliveryChannels, dndActive, dndUntilFrom, enforcePolicy, inQuietHours, ruleReach } from './alertPrefs';
import type { AlertPolicy, Perimeter, VmsEvent } from '../api/types';
import { createMockApi } from '../api/mock';

describe('cortes', () => {
  it('limites do plano: básico só 7 dias; planos maiores podem manter', () => {
    expect(clipLimits({ clips: { maxHours: 2, maxDays: 7 } }).validities).toEqual([7]);
    expect(clipLimits({ clips: { maxHours: 12, maxDays: 90 } }).validities).toEqual([7, 30, 90]);
    expect(clipLimits({ clips: { maxHours: 12, maxDays: null } }).validities).toEqual([7, 30, 90, null]);
    expect(clipLimits(null).maxSeconds).toBe(7200);
  });
  it('protocolo sequencial por empresa e ano', () => {
    const list = [{ protocol: 'CRT-2026-000141', companyId: 'a' }, { protocol: 'CRT-2026-000009', companyId: 'b' }, { protocol: 'CRT-2025-000999', companyId: 'a' }];
    expect(nextProtocol('CRT', 2026, list, 'a')).toBe('CRT-2026-000142');
    expect(nextProtocol('CRT', 2026, list, 'c')).toBe('CRT-2026-000001');
  });
  it('conta trechos sem gravação dentro do corte', () => {
    const seg: Array<[number, number]> = [[0, 100], [200, 300]];
    expect(gapsIn(10, 90, seg)).toBe(0);
    expect(gapsIn(50, 250, seg)).toBe(1);
    expect(gapsIn(50, 350, seg)).toBe(2);
    expect(gapsIn(120, 180, seg)).toBe(1);
  });
  it('valida o formulário de corte', () => {
    const limits = clipLimits({ clips: { maxHours: 2, maxDays: 7 } });
    expect(clipProblems({ name: 'x', startSec: 0, endSec: 60, validityDays: 7, cameraIds: ['c'] }, limits, 0)).toEqual([]);
    expect(clipProblems({ name: '', startSec: 0, endSec: 9000, validityDays: null, cameraIds: ['c'] }, limits, 3)).toHaveLength(4);
  });
  it('validade e download', () => {
    expect(validUntilFrom('2026-12-01', 7)).toBe('2026-12-08');
    expect(validUntilFrom('2026-12-01', null)).toBeNull();
    expect(isExpired('2026-11-30', '2026-12-01')).toBe(true);
    expect(isExpired('2026-12-01', '2026-12-01')).toBe(false);
    expect(canDownload({ status: 'ready', validUntil: null }, '2026-12-01')).toBe(true);
    expect(canDownload({ status: 'processing', validUntil: null }, '2026-12-01')).toBe(false);
    expect(demoSha256('abc')).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('timelapse', () => {
  it('intervalo = segundos de imagem ÷ (duração × fps)', () => {
    const m = timelapseMath('2026-12-02T12:00:00-03:00', '2026-12-04T12:00:00-03:00', null, 30);
    expect(m.photos).toBe(900);
    expect(m.intervalSeconds).toBe(192);
    expect(m.acceleration).toBe(5760);
  });
  it('janela diária conta só o horário escolhido (e aceita atravessar a meia-noite)', () => {
    const day = capturedSeconds('2026-11-30T00:00:00-03:00', '2026-12-01T00:00:00-03:00', { from: '07:00', to: '18:00', days: [] });
    expect(day).toBe(11 * 3600);
    const night = capturedSeconds('2026-11-30T00:00:00-03:00', '2026-12-02T00:00:00-03:00', { from: '22:00', to: '02:00', days: [] });
    expect(night).toBe(2 * 3600 + 4 * 3600 + 2 * 3600);
    // 30/11/2026 é segunda; só sábado: nada
    expect(capturedSeconds('2026-11-30T00:00:00-03:00', '2026-12-01T00:00:00-03:00', { from: '07:00', to: '18:00', days: [6] })).toBe(0);
  });
  it('valida origem e período', () => {
    const now = '2026-12-01T18:45:00.000Z';
    const base = { name: 'Obra', cameraId: 'c', durationSeconds: 60, dailyWindow: null };
    expect(timelapseProblems({ ...base, origin: 'recorded', start: '2026-11-25T10:00:00-03:00', end: '2026-11-28T10:00:00-03:00' }, now, null)).toEqual([]);
    expect(timelapseProblems({ ...base, origin: 'recorded', start: '2026-11-25T10:00:00-03:00', end: '2026-12-05T10:00:00-03:00' }, now, null)[0]).toMatch(/antes de agora/);
    expect(timelapseProblems({ ...base, origin: 'scheduled', start: '2026-11-25T10:00:00-03:00', end: '2026-11-28T10:00:00-03:00' }, now, null)[0]).toMatch(/depois de agora/);
  });
});

const rule = (patch: Partial<Perimeter>): Perimeter => ({ ...blankRule('cam-01'), id: 'r1', name: 'Regra', ...patch });

describe('regras de alarme', () => {
  it('janela 20:00 → 06:00 numa linha só, disparando às 02:00', () => {
    const w = { days: [1], from: '20:00', to: '06:00' };
    expect(crossesMidnight(w)).toBe(true);
    expect(windowActive(w, 1, '21:00')).toBe(true);
    expect(windowActive(w, 2, '02:00')).toBe(true); // madrugada de terça pertence à janela de segunda
    expect(windowActive(w, 1, '02:00')).toBe(false);
    expect(windowActive(w, 2, '07:00')).toBe(false);
    expect(windowLabel({ days: [0, 1, 2, 3, 4, 5, 6], from: '20:00', to: '06:00' })).toBe('Todos os dias · 20:00 → 06:00 (atravessa a meia-noite)');
  });
  it('fora do horário comercial', () => {
    const r = rule({ outsideBusinessHours: true });
    const business = [{ days: [1, 2, 3, 4, 5], from: '08:00', to: '18:00' }];
    expect(ruleActiveAt(r, 1, '10:00', business)).toBe(false);
    expect(ruleActiveAt(r, 1, '19:00', business)).toBe(true);
    expect(ruleActiveAt(r, 0, '10:00', business)).toBe(true);
    expect(ruleActiveAt({ ...r, active: false }, 0, '10:00', business)).toBe(false);
  });
  it('a frase muda com objetos, gatilho e tempo', () => {
    expect(ruleSentence(rule({ objects: ['person', 'motorcycle'], trigger: 'enter', minConfidence: 0 }))).toBe('Dispara quando pelo menos uma pessoa ou moto entrar na área.');
    expect(ruleSentence(rule({ objects: ['car'], trigger: 'dwell', dwellSeconds: 30, minConfidence: 0 }))).toBe('Dispara quando pelo menos um carro ficar na área por mais de 30 s.');
    expect(ruleSentence(rule({ objects: ['person'], trigger: 'cross', minConfidence: 80, shape: { kind: 'line', a: [0, 0], b: [1, 1], direction: 'ab' } }))).toContain('cruzar a linha no sentido A → B (confiança de 80% ou mais)');
    expect(ruleSentence(rule({ trigger: 'count', objects: ['person'], shape: { kind: 'line', a: [0, 0], b: [1, 1], direction: 'both' } }))).toMatch(/^Não dispara alerta/);
    expect(ruleSentence(rule({ kind: 'panic' }))).toMatch(/pânico/);
  });
  it('desenho: polígono com 3+ pontos, linha com sentido', () => {
    expect(shapeProblem({ kind: 'polygon', points: [[0, 0], [1, 0]] }, 'enter')).toMatch(/3 pontos/);
    expect(shapeProblem({ kind: 'polygon', points: [[0.1, 0.1], [0.6, 0.1], [0.5, 0.7]] }, 'enter')).toBeNull();
    expect(shapeProblem({ kind: 'line', a: [0.1, 0.5], b: [0.9, 0.5], direction: 'ab' }, 'cross')).toBeNull();
    expect(shapeProblem({ kind: 'line', a: [0.1, 0.5], b: [0.9, 0.5], direction: 'ab' }, 'enter')).toMatch(/cruzar/);
  });
  it('valida a regra e o pânico', () => {
    const ok = rule({ shape: { kind: 'polygon', points: [[0.1, 0.1], [0.6, 0.1], [0.5, 0.7]] }, notify: { groupIds: ['g'], userIds: [], channels: ['screen'] } });
    expect(ruleProblems(ok)).toEqual([]);
    expect(ruleProblems({ ...ok, windows: [{ days: [], from: '10:00', to: '10:00' }] })).toHaveLength(2);
    expect(ruleProblems(rule({ kind: 'panic', cameraId: '', shape: null, objects: [], notify: { groupIds: ['g'], userIds: [], channels: [] } }))).toEqual([]);
    expect(legacyFields(ok).zone).toEqual({ left: 10, top: 10, width: 50, height: 60 });
  });
  it('disparos e % de falso positivo em 7 dias', () => {
    const ev = (date: string, classification?: VmsEvent['classification']) => ({ id: date + classification, perimeterId: 'r1', date, classification }) as VmsEvent;
    const s = ruleStats([ev('2026-12-01', 'false_positive'), ev('2026-11-30', 'confirmed'), ev('2026-11-29'), ev('2026-11-20', 'false_positive')], 'r1', '2026-12-01');
    expect(s).toEqual({ fired: 3, falsePositives: 1, rate: 50 });
  });
  it('central: só depois de confirmar', () => {
    const d = dispatchOnCreate('ctr', true, 't0');
    expect(d.status).toBe('waiting');
    expect(dispatchOnClassify(d, 'confirmed', 't1').status).toBe('sent');
    expect(dispatchOnClassify(d, 'false_positive', 't1').status).toBe('cancelled');
    expect(dispatchOnCreate('ctr', false, 't0').status).toBe('sent');
  });
});

describe('preferências de aviso', () => {
  const policy: AlertPolicy = { id: 'emp', roles: { operator: { lockCritical: true, matrix: { critical: {}, warning: {}, watchlist: {}, group: {}, health: {}, files: {}, security: {}, requests: {} } } } };
  it('padrão do perfil e bloqueio das críticas', () => {
    const p = defaultPrefs('u', 'operator', policy);
    expect(p.matrix.critical.screen).toBeUndefined();
    const locked = enforcePolicy(p, policy, 'operator');
    expect(locked.matrix.critical.screen && locked.matrix.critical.sound).toBe(true);
    expect(cellLocked(policy, 'operator', 'critical', 'screen')).toBe(true);
    expect(cellLocked(policy, 'operator', 'critical', 'email')).toBe(false);
    expect(cellLocked(policy, 'coordinator', 'critical', 'screen')).toBe(false);
  });
  it('horário de silêncio deixa as críticas passarem', () => {
    const p = { ...defaultPrefs('u', 'admin'), quiet: { enabled: true, from: '23:00', to: '07:00' } };
    expect(inQuietHours(p.quiet, '02:00')).toBe(true);
    expect(inQuietHours(p.quiet, '12:00')).toBe(false);
    expect(deliveryChannels(p, 'warning', { hhmm: '02:00', nowIso: '2026-12-01T05:00:00Z' })).not.toContain('push');
    expect(deliveryChannels(p, 'critical', { hhmm: '02:00', nowIso: '2026-12-01T05:00:00Z' })).toContain('push');
  });
  it('não perturbe silencia tela e som, menos crítica bloqueada', () => {
    const now = '2026-12-01T18:45:00.000Z';
    const p = { ...defaultPrefs('u', 'admin'), dndUntil: dndUntilFrom(now, 30) };
    expect(dndActive(p, now)).toBe(true);
    expect(dndActive(p, '2026-12-01T19:20:00.000Z')).toBe(false);
    expect(deliveryChannels(p, 'critical', { hhmm: '15:45', nowIso: now })).not.toContain('screen');
    expect(deliveryChannels(p, 'critical', { hhmm: '15:45', nowIso: now, locked: true })).toContain('screen');
    expect(dndActive({ dndUntil: 'forever' }, now)).toBe(true);
  });
  it('o canal da regra só chega a quem também o ligou', () => {
    const p = defaultPrefs('u', 'operator');
    expect(ruleReach(['screen', 'email', 'central'], p, 'critical')).toEqual(['screen', 'central']);
  });
});

describe('mock: cortes, avisos e centrais', () => {
  it('cria corte com protocolo, segue a fila e registra o download', async () => {
    localStorage.clear();
    const api = createMockApi();
    const clip = await api.clips.create({ cameraIds: ['cam-01'], name: 'Teste', start: '2026-12-01T15:00:00-03:00', end: '2026-12-01T15:01:00-03:00', speed: 'normal', eventId: 'evt-002', options: { timestamp: true, watermark: true }, validityDays: 30 });
    expect(clip.protocol).toBe('CRT-2026-000143');
    expect(clip.status).toBe('queued');
    expect(clip.validUntil).toBe('2026-12-31');
    await expect(api.clips.download('clips', clip.id)).rejects.toThrow(/pronto/);
    await expect(api.clips.create({ cameraIds: ['cam-01'], name: 'Longo', start: '2026-12-01T00:00:00-03:00', end: '2026-12-01T13:00:00-03:00', speed: 'normal', eventId: null, options: { timestamp: true, watermark: true }, validityDays: 7 })).rejects.toThrow(/12 h/);
    const ev = await api.get('events', 'evt-002');
    expect(ev?.clipId).toBe(clip.id);
    await api.clips.download('clips', 'crt-01');
    const after = await api.get('clips', 'crt-01');
    expect(after?.accessLog[0].kind).toBe('download');
    expect((await api.get('clips', 'crt-04'))?.status).toBe('expired');
    await expect(api.clips.download('clips', 'crt-04')).rejects.toThrow(/venceu/);
  });
  it('link com senha: a senha nunca volta', async () => {
    localStorage.clear();
    const api = createMockApi();
    const link = await api.clips.createLink('clips', 'crt-01', { hours: 24, password: 'segredo-123' });
    expect(link.hasPassword).toBe(true);
    expect(JSON.stringify(await api.list('clips'))).not.toContain('segredo-123');
    expect(await api.exportDemo!()).not.toContain('segredo-123');
  });
  it('classificar: confirmado libera a central; falso positivo pede motivo', async () => {
    localStorage.clear();
    const api = createMockApi();
    await expect(api.alerts.classify('evt-016', 'false_positive')).rejects.toThrow(/motivo/);
    const ev = await api.alerts.classify('evt-016', 'confirmed');
    expect(ev.status).toBe('resolved');
    expect(ev.dispatch?.status).toBe('sent');
  });
  it('token da central é só escrita; preferências são da pessoa logada', async () => {
    localStorage.clear();
    const api = createMockApi();
    await api.centrals.saveToken('ctr-02', 'tok-xyz-987');
    expect((await api.get('centrals', 'ctr-02'))?.tokenSet).toBe(true);
    expect(JSON.stringify(await api.list('centrals'))).not.toContain('tok-xyz-987');
    expect(localStorage.getItem('nuvmi-vision-app-v3')).toContain('tok-xyz-987'); // só no cofre do mock, nunca nas coleções
    const prefs = await api.alerts.savePrefs({ volume: 40 });
    expect(prefs.id).toBe('usr-01');
    expect((await api.list('alertPrefs'))).toHaveLength(1);
  });
});
