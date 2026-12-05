// Passo 9 e 9.1: organização das câmeras e integrações. Cada bloco segue um item do "Como saber que ficou pronto".
import { beforeEach, describe, expect, it } from 'vitest';
import { createMockApi } from '../api/mock';
import { seedCollections } from '../api/seed';
import type { Camera, WebhookInput } from '../api/types';
import { camerasWithoutPoint, foldText, migrateFreeText, readsPlates, whereSummary, whereTree } from './organization';
import { hookProblem, hookUrlProblem, keyText, MAX_FAILURES, renderTemplate, templateProblem } from './integrations';

const hookInput = (over: Partial<WebhookInput> = {}): WebhookInput => ({
  name: 'Teste do integrador', events: ['lista.placa.detectada'], filters: { pointIds: [], cameraIds: [], listIds: [], categories: [] }, method: 'POST',
  url: 'https://integrador.exemplo.test/nuvmi', headers: [], format: 'nuvmi_v1', template: null, preset: 'generic', imagesAsLinks: true, includeFaces: false, ...over
});

describe('passagem dos textos livres (3.6)', () => {
  it('textos iguais por unidade viram um ponto, sem acento e sem maiúscula', () => {
    const base = seedCollections.cameras.find(c => c.id === 'cam-01')!;
    const cams: Camera[] = [
      { ...base, id: 'x-1', unitId: 'un-01', point: 'Acesso Principal', region: 'Goiânia · Sul', lat: -16.7, lng: -49.2 },
      { ...base, id: 'x-2', unitId: 'un-01', point: 'acesso principal', region: 'goiania · sul', lat: -16.7001, lng: -49.2 },
      { ...base, id: 'x-3', unitId: 'un-02', point: 'Acesso principal', region: 'Goiânia · Sul', lat: -16.7, lng: -49.2 },
      { ...base, id: 'x-4', unitId: 'un-01', point: '', region: '', lat: -16.7, lng: -49.2 }
    ];
    let n = 0;
    const r = migrateFreeText(cams, seedCollections.companies, { now: '2026-12-04T12:00:00Z', byName: 'teste', newId: p => `${p}-${++n}` });
    expect(r.points).toHaveLength(2);
    expect(r.regions).toHaveLength(1);
    expect(r.cameras['x-1'].pointId).toBe(r.cameras['x-2'].pointId);
    expect(r.cameras['x-1'].fineTune).toBe(false);
    expect(r.cameras['x-2'].fineTune).toBe(true);
    expect(r.cameras['x-4'].pointId).toBeNull();
    expect(foldText('  Ação  PRINCIPAL ')).toBe('acao principal');
  });
  it('na demonstração, Entrada e Visitantes do Aurora ficam no mesmo ponto; 2 câmeras sem ponto', () => {
    const cams = seedCollections.cameras;
    const p01 = cams.find(c => c.id === 'cam-01')!.pointId;
    expect(p01).toBeTruthy();
    expect(cams.find(c => c.id === 'cam-13')!.pointId).toBe(p01);
    expect(camerasWithoutPoint(cams, seedCollections.points).map(c => c.id).sort()).toEqual(['cam-09', 'cam-10']);
    expect(seedCollections.points.every(p => p.lat != null && p.address.uf === 'GO')).toBe(true);
  });
});

describe('organização (itens 2, 3 e 4)', () => {
  beforeEach(() => localStorage.clear());

  it('cria "Portão principal", põe Entrada e Saída e as duas mostram o endereço do ponto', async () => {
    const api = createMockApi();
    const p = await api.organization.savePoint({
      companyId: 'emp-01', unitId: 'un-01', name: 'Portão principal', address: { cep: '74000101', street: 'Rua das Acácias', number: '1300', district: 'Setor Bueno', city: 'Goiânia', uf: 'GO' },
      lat: -16.7075, lng: -49.2671, photoUrl: null, note: 'Poste do lado esquerdo', regionId: null, tags: ['Acesso de veículos']
    });
    expect(p.address.cep).toBe('74000-101');
    expect(p.tags).toEqual(['acesso de veículos']);
    const moved = await api.organization.moveCameras(['cam-01', 'cam-05'], p.id);
    expect(moved).toHaveLength(2);
    const cams = await api.list('cameras');
    for (const id of ['cam-01', 'cam-05']) {
      const c = cams.find(x => x.id === id)!;
      expect(c.pointId).toBe(p.id);
      expect(c.address.number).toBe('1300');
      expect(c.lat).toBe(-16.7075);
    }
    const audit = await api.list('audit');
    expect(audit.some(e => e.action === 'org.camera.move' && e.text === 'Portaria · Entrada movida de Acesso principal para Portão principal')).toBe(true);
    expect(audit.some(e => e.action === 'org.point.create')).toBe(true);
  });

  it('ajuste fino guarda a posição da câmera; mudar o ponto não mexe nela', async () => {
    const api = createMockApi();
    const cam = await api.organization.placeCamera('cam-13', { fineTune: true, lat: -16.70701, lng: -49.26699, heading: 250, sense: 'out' });
    expect(cam).toMatchObject({ fineTune: true, lat: -16.70701, sense: 'out' });
    expect(cam.address.heading).toBe(250);
    const pt = (await api.list('points')).find(p => p.id === cam.pointId)!;
    await api.organization.savePoint({ ...pt, lat: -16.7, lng: -49.2 }, pt.id);
    const after = (await api.list('cameras')).find(c => c.id === 'cam-13')!;
    expect(after.lat).toBe(-16.70701);
    await expect(api.organization.placeCamera('cam-13', { fineTune: false, heading: 400, sense: null })).rejects.toThrow('0 a 359');
  });

  it('move duas câmeras sem ponto de uma vez e apaga ponto só vazio', async () => {
    const api = createMockApi();
    const pts = await api.list('points');
    const target = pts.find(p => p.companyId === 'emp-02')!;
    await api.organization.moveCameras(['cam-09', 'cam-10'], target.id);
    const cams = await api.list('cameras');
    expect(camerasWithoutPoint(cams, await api.list('points'))).toHaveLength(0);
    await expect(api.organization.removePoint(target.id)).rejects.toThrow('Mova as câmeras');
    await expect(api.organization.moveCameras(['cam-01'], target.id)).rejects.toThrow('mesma empresa');
  });

  it('operadora vê os pontos das câmeras dela e não edita; região só o parceiro', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-02', 'Teste da organização');
    const pts = await api.list('points');
    const cams = new Set(['cam-01', 'cam-05', 'cam-13']);
    expect(pts.length).toBeGreaterThan(0);
    expect(pts.every(p => seedCollections.cameras.some(c => c.pointId === p.id && cams.has(c.id)))).toBe(true);
    await expect(api.organization.moveCameras(['cam-01'], null)).rejects.toThrow('permissão');
    await api.auth.stopImpersonation();
    await api.auth.impersonate('usr-05', 'Teste da organização');
    await expect(api.organization.saveRegion({ name: 'Centro', companyIds: ['emp-02'], pointIds: [] })).rejects.toThrow('parceiro');
    expect((await api.list('apiKeys')).every(k => k.companyId === 'emp-02')).toBe(true);
  });

  it('CEP fictício preenche o endereço; o pino acha o endereço mais próximo', async () => {
    const api = createMockApi();
    const a = await api.organization.lookupCep('74000-101');
    expect(a?.address).toMatchObject({ street: 'Rua das Acácias', city: 'Goiânia', uf: 'GO' });
    expect(await api.organization.lookupCep('01001000')).toBeNull();
    const cam = seedCollections.cameras.find(c => c.id === 'cam-01')!;
    const r = await api.organization.reverseGeocode(cam.lat + 0.0001, cam.lng);
    expect(r.address.street).toBe('Rua das Acácias');
    const far = await api.organization.reverseGeocode(-16.9, -49.5);
    expect(far.approximate).toBe(true);
  });
});

describe('seletor "Onde" (item 6)', () => {
  it('nos relatórios de placa o Hall · Elevadores não aparece; resumo no botão', () => {
    const cams = seedCollections.cameras.filter(c => c.companyId === 'emp-01');
    const plate = whereTree(cams.filter(readsPlates), seedCollections.points, seedCollections.companies);
    const names = plate.flatMap(c => c.units.flatMap(u => u.points.flatMap(p => p.cameras.map(x => x.name))));
    expect(names).not.toContain('Hall · Elevadores');
    expect(names).toContain('Portaria · Entrada');
    const text = whereSummary(['cam-01', 'cam-13'], cams, seedCollections.points, seedCollections.companies);
    expect(text).toContain('Residencial Aurora');
    expect(text).toContain('2 câmeras');
  });
});

describe('webhooks (itens 7, 8 e 9)', () => {
  beforeEach(() => localStorage.clear());

  it('só https e nada de rede interna', () => {
    expect(hookUrlProblem('http://a.exemplo.test')).toContain('https');
    for (const u of ['https://localhost/x', 'https://10.0.0.2/x', 'https://172.20.1.1/x', 'https://192.168.0.10/x', 'https://cftv.local/x']) expect(hookUrlProblem(u)).toContain('rede interna');
    expect(hookUrlProblem('https://203.0.113.10/hook')).toBeNull();
  });

  it('modelo próprio: escapa os valores e recusa HTML e JSON quebrado', () => {
    expect(templateProblem('{"t": "<b>{{placa.texto}}</b>"}')).toContain('HTML');
    expect(templateProblem('{"t": {{placa.texto}}')).toContain('JSON');
    expect(templateProblem('{"t": "{{placa.cpf}}"}')).toContain('desconhecida');
    const body = renderTemplate('{"camera": "{{camera.nome}}"}', { camera: { nome: 'Portão "A"\n' } });
    expect(JSON.parse(body).camera).toBe('Portão "A"\n');
    expect(hookProblem({ ...hookInput(), template: '', includeFaces: true }, false)?.[0]).toBe('wh-faces');
  });

  it('cria, mostra o segredo uma vez, envia exemplo e vê o código', async () => {
    const api = createMockApi();
    const { webhook, secret } = await api.integrations.createWebhook(hookInput());
    expect(secret).toMatch(/^whsec_/);
    expect(webhook.secretEnd).toBe(secret.slice(-4));
    expect(JSON.stringify(await api.list('companyWebhooks'))).not.toContain(secret);
    const d = await api.integrations.sendSample({ webhookId: webhook.id, event: 'lista.placa.detectada' });
    expect(d.status).toBe(200);
    expect(JSON.parse(d.body)).toMatchObject({ versao: 'nuvmi.v1', evento: 'lista.placa.detectada' });
    expect(d.body).not.toMatch(/cpf/i);
    const draft = await api.integrations.sendSample({ draft: hookInput({ url: 'https://falha.exemplo.test/x' }), event: 'camera.offline' });
    expect(draft.status).toBe(503);
    await expect(api.integrations.createWebhook(hookInput({ format: 'template', template: '<p>{{placa.texto}}</p>' }))).rejects.toThrow('HTML');
    const audit = await api.list('audit');
    expect(audit.some(e => e.action === 'integration.webhook.create')).toBe(true);
    expect(JSON.stringify(audit)).not.toContain(secret);
  });

  it('envio com erro tem Reenviar; 20 falhas seguidas pausam e avisam o administrador', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-05', 'Teste de webhooks');
    const { webhook } = await api.integrations.createWebhook(hookInput({ url: 'https://erro.centro.exemplo.test/x', events: ['camera.offline'] }));
    const first = await api.integrations.simulateEvents!(webhook.id, 1);
    expect(first[0].status).toBe(503);
    expect(first[0].nextRetryAt).toBeTruthy();
    const again = await api.integrations.resend(first[0].id);
    expect(again.kind).toBe('resend');
    expect(again.eventId).toBe(first[0].eventId);
    await api.integrations.simulateEvents!(webhook.id, MAX_FAILURES);
    const h = (await api.list('companyWebhooks')).find(x => x.id === webhook.id)!;
    expect(h).toMatchObject({ pausedByFailure: true, active: false });
    const notices = await api.list('integrationNotices');
    expect(notices.some(n => n.webhookId === webhook.id && n.recipients.includes('usr-05') && n.emailed)).toBe(true);
    const on = await api.integrations.updateWebhook(webhook.id, { active: true });
    expect(on).toMatchObject({ pausedByFailure: false, failures: 0, active: true });
  });

  it('evento real: placa de lista vai para o webhook de placas do Aurora', async () => {
    const api = createMockApi();
    const before = (await api.list('hookDeliveries')).length;
    const r = await api.watch.simulateRead!({ cameraId: 'cam-01', plate: 'ABC1D23' });
    expect(r.hits.length).toBeGreaterThan(0);
    const after = await api.list('hookDeliveries');
    const mine = after.filter(d => d.webhookId === 'wh-n8n-placa');
    expect(after.length).toBeGreaterThan(before);
    expect(mine[0].event).toBe('lista.placa.detectada');
    expect(JSON.parse(mine[0].body).dados.placa.texto).toBe('ABC1D23');
    // Portaria (fora do ar na demo) falha e agenda nova tentativa.
    expect(after.find(d => d.webhookId === 'wh-portaria' && d.eventId === mine[0].eventId)?.nextRetryAt).toBeTruthy();
  });
});

describe('chaves de API (item 10)', () => {
  beforeEach(() => localStorage.clear());
  it('a chave aparece uma vez; depois só o começo e o fim; revogada recusa chamadas', async () => {
    const api = createMockApi();
    const { key, token } = await api.integrations.createKey({ name: 'Portaria remota 2', scopes: ['cameras.read'], days: 90 });
    expect(token).toMatch(/^nvm_live_/);
    expect(keyText(key)).toBe(`${token.slice(0, 13)}…${token.slice(-4)}`);
    expect(JSON.stringify(await api.list('apiKeys'))).not.toContain(token);
    const used = await api.integrations.simulateKeyCall!(key.id);
    expect(used.lastUse?.ip).toMatch(/^198\.51\.100\./);
    const audit = await api.list('audit');
    expect(audit.some(e => e.action === 'integration.call' && e.actorName === 'Integração: Portaria remota 2')).toBe(true);
    await api.integrations.revokeKey(key.id);
    await expect(api.integrations.simulateKeyCall!(key.id)).rejects.toThrow('401');
    const renewed = await api.integrations.renewKey(key.id, 30);
    expect(renewed.token).not.toBe(token);
    expect(renewed.key.revokedAt).toBeNull();
  });
});
