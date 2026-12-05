import { describe, expect, it } from 'vitest';
import { seedCollections } from '../../api/seed';
import type { Company } from '../../api/types';
import {
  companyUsage, dataUrlBytes, documentTaken, effectiveBrand, lockOptions, parsePrice, planChoiceProblem, planCompanies,
  plansAllowed, renderWatermark, resellerUsage, toggleSuspension, unitCameras, unitsProblem, unknownVariables, usage,
  generateToken, installs, isHostname, isHttpsUrl, kindMatches, kindOf, maintenanceQueue, partnerKinds, problemAlertLabel,
  resellerStatuses, sells, servedBy, tokenHint, webhookProblem
} from './rules';

const { companies, resellers, plans, cameras, users } = seedCollections;
const company = (id: string) => companies.find(c => c.id === id)!;

describe('uso x limite', () => {
  it('calcula porcentagem, acima e perto do limite', () => {
    expect(usage(8, 20)).toMatchObject({ percent: 40, over: false, near: false });
    expect(usage(18, 20)).toMatchObject({ near: true, over: false });
    expect(usage(21, 20)).toMatchObject({ over: true });
    expect(usage(5, 0)).toMatchObject({ limit: 0, percent: 0, over: false });
  });

  it('conta câmeras e usuários da empresa a partir dos cadastros', () => {
    const c = company('emp-01');
    const u = companyUsage(c, plans.find(p => p.id === c.planId), cameras, users);
    expect(u.cameras.used).toBe(cameras.filter(x => x.companyId === 'emp-01').length);
    expect(u.cameras.limit).toBe(20);
    expect(u.users.used).toBe(users.filter(x => x.companyId === 'emp-01').length);
  });

  it('soma as câmeras das empresas da revenda', () => {
    const r = resellers.find(x => x.id === 'rev-01')!;
    const ids = companies.filter(c => c.resellerId === 'rev-01').map(c => c.id);
    const u = resellerUsage(r, companies, cameras);
    expect(u.companies).toBe(ids.length);
    expect(u.cameras.used).toBe(cameras.filter(c => ids.includes(c.companyId ?? '')).length);
    expect(u.cameras.limit).toBe(120);
  });
});

describe('planos', () => {
  it('só oferece planos de quem vende (ou NUVMI para cliente direto)', () => {
    expect(plansAllowed('rev-01', plans).every(p => p.resellerId === 'rev-01')).toBe(true);
    expect(plansAllowed(null, plans).every(p => p.resellerId === null)).toBe(true);
    const inactive = plans.map(p => (p.id === 'pl-01' ? { ...p, active: false } : p));
    expect(plansAllowed('rev-01', inactive).some(p => p.id === 'pl-01')).toBe(false);
    expect(plansAllowed('rev-01', inactive, 'pl-01').some(p => p.id === 'pl-01')).toBe(true);
  });

  it('recusa plano de outra revenda', () => {
    const pl04 = plans.find(p => p.id === 'pl-04')!;
    expect(planChoiceProblem('rev-01', pl04)).toMatch(/não pertence/);
    expect(planChoiceProblem(null, pl04)).toMatch(/NUVMI/);
    expect(planChoiceProblem('rev-02', pl04)).toBeNull();
  });

  it('conta as empresas que usam o plano', () => {
    expect(planCompanies('pl-02', companies).map(c => c.id)).toEqual(['emp-01']);
    expect(planCompanies('pl-01', companies)).toHaveLength(0);
  });

  it('lê preço em formato brasileiro', () => {
    expect(parsePrice('199,90')).toBe(199.9);
    expect(parsePrice('1.490,00')).toBe(1490);
    expect(parsePrice('R$ 49')).toBe(49);
    expect(parsePrice('abc')).toBeNaN();
    expect(parsePrice('')).toBeNaN();
  });
});

describe('cadastro', () => {
  it('documento único ignora pontuação e o próprio registro', () => {
    expect(documentTaken('00000000000100', companies)).toBe(true);
    expect(documentTaken('00.000.000/0001-00', companies, 'emp-01')).toBe(false);
    expect(documentTaken('11.111.111/0001-11', companies)).toBe(false);
  });

  it('unidades: nomes obrigatórios e sem repetição; câmeras ligadas impedem remoção', () => {
    expect(unitsProblem([{ id: 'a', name: 'Portaria' }, { id: 'b', name: ' portaria ' }])).toMatch(/duas unidades/);
    expect(unitsProblem([{ id: 'a', name: '' }])).toMatch(/nome/);
    expect(unitsProblem([{ id: 'a', name: 'Portaria' }])).toBeNull();
    expect(unitCameras('emp-01', 'un-01', cameras).length).toBeGreaterThan(0);
    expect(unitCameras('emp-01', 'un-nova', cameras)).toHaveLength(0);
  });

  it('opções de bloqueio sem duplicar o valor atual', () => {
    expect(lockOptions(5).map(o => o.value)).toEqual(['0', '3', '5', '10']);
    expect(lockOptions(7).map(o => o.value)).toEqual(['0', '3', '5', '7', '10']);
    expect(lockOptions(NaN).map(o => o.value)).toEqual(['0', '3', '5', '10']);
  });

  it('suspender guarda o status anterior e reativar volta a ele', () => {
    const trial = { status: 'trial' } as Pick<Company, 'status' | 'previousStatus'>;
    const paused = toggleSuspension(trial, ['active', 'trial', 'suspended']);
    expect(paused).toEqual({ status: 'suspended', previousStatus: 'trial' });
    expect(toggleSuspension({ ...paused }, ['active', 'trial', 'suspended'])).toEqual({ status: 'trial', previousStatus: undefined });
    expect(toggleSuspension({ status: 'suspended' }, ['active'])).toEqual({ status: 'active', previousStatus: undefined });
  });
});

describe('marca', () => {
  it('própria vence a da revenda; sem nenhuma, vale a da plataforma', () => {
    const rev = resellers[0];
    expect(effectiveBrand(company('emp-02'), rev).source).toBe('own');
    expect(effectiveBrand(company('emp-01'), rev).source).toBe('reseller');
    expect(effectiveBrand({ brand: null }, null).source).toBe('platform');
  });

  it('marca d’água troca as variáveis e aponta as desconhecidas', () => {
    const values = { id: 'u1', nome: 'Pessoa', email: 'p@exemplo.test', data: '01/12/2026' };
    expect(renderWatermark('{nome} · {email} · {data} · {id}', values)).toBe('Pessoa · p@exemplo.test · 01/12/2026 · u1');
    expect(renderWatermark('{cpf}', values)).toBe('{cpf}');
    expect(unknownVariables('{nome} {cpf} {x}')).toEqual(['cpf', 'x']);
  });

  it('mede o tamanho de um data URL', () => {
    expect(dataUrlBytes('data:image/png;base64,AAAA')).toBe(3);
    expect(dataUrlBytes('data:image/png;base64,AAA=')).toBe(2);
    expect(dataUrlBytes('https://exemplo.test/logo.png')).toBe(0);
  });
});

describe('parceiros', () => {
  const partner = (id: string) => resellers.find(r => r.id === id)!;

  it('tipo diz quem vende e quem instala', () => {
    expect(sells('revenda')).toBe(true);
    expect(installs('revenda')).toBe(false);
    expect(sells('integrador')).toBe(false);
    expect(installs('integrador')).toBe(true);
    expect(sells('revenda-integrador') && installs('revenda-integrador')).toBe(true);
    expect(kindOf(undefined)).toBe('revenda');
    expect(partnerKinds.integrador.icon).toBe('tool');
    expect(resellerStatuses.active[0]).toBe('Ativo');
  });

  it('filtro de tipo: revenda-integrador entra nos dois', () => {
    expect(kindMatches('revenda-integrador', 'revenda')).toBe(true);
    expect(kindMatches('revenda-integrador', 'integrador')).toBe(true);
    expect(kindMatches('integrador', 'revenda')).toBe(false);
    expect(kindMatches('revenda', 'integrador')).toBe(false);
    expect(kindMatches('integrador', '')).toBe(true);
    const integradores = resellers.filter(r => kindMatches(r.kind, 'integrador')).map(r => r.id);
    expect(integradores).toEqual(expect.arrayContaining(['rev-01', 'rev-03', 'rev-04']));
    expect(integradores).not.toContain('rev-02');
  });

  it('empresas atendidas e fila de manutenção', () => {
    const served = servedBy('rev-03', companies);
    expect(served.every(c => c.integratorId === 'rev-03')).toBe(true);
    expect(served.length).toBe(companies.filter(c => c.integratorId === 'rev-03').length);
    const queue = maintenanceQueue('rev-03', companies, cameras);
    expect(queue.every(c => served.some(s => s.id === c.companyId) && (c.status === 'offline' || c.status === 'error'))).toBe(true);
  });

  it('integrador puro não tem carteira nem limite', () => {
    const u = resellerUsage(partner('rev-03'), companies, cameras);
    expect(u.companies).toBe(0);
    expect(u.cameras.limit).toBe(0);
    expect(u.served).toBe(servedBy('rev-03', companies).length);
    expect(resellerUsage(partner('rev-02'), companies, cameras).served).toBe(0);
  });

  it('valida domínio próprio, links https e webhooks', () => {
    expect(isHostname('')).toBe(true);
    expect(isHostname('monitoramento.parceiro.test')).toBe(true);
    expect(isHostname('https://parceiro.test')).toBe(false);
    expect(isHostname('parceiro')).toBe(false);
    expect(isHostname('-x.test')).toBe(false);
    expect(isHttpsUrl('', true)).toBe(true);
    expect(isHttpsUrl('')).toBe(false);
    expect(isHttpsUrl('http://apps.exemplo.test')).toBe(false);
    expect(isHttpsUrl('https://apps.exemplo.test/ios')).toBe(true);
    expect(webhookProblem({ name: '', url: 'https://a.exemplo.test', events: ['event.created'] })).toMatch(/nome/);
    expect(webhookProblem({ name: 'Central', url: 'http://a.exemplo.test', events: ['event.created'] })).toMatch(/https/);
    expect(webhookProblem({ name: 'Central', url: 'https://a.exemplo.test', events: [] })).toMatch(/evento/);
    expect(webhookProblem({ name: 'Central', url: 'https://a.exemplo.test/x', events: ['camera.offline'] })).toBeNull();
  });

  it('token: aleatório e só os 4 últimos guardados', () => {
    const token = generateToken(new Uint8Array([0, 1, 170, 255]));
    expect(token).toBe('nvm_0001aaff');
    expect(tokenHint(token)).toBe('aaff');
    expect(generateToken()).not.toBe(generateToken());
    expect(problemAlertLabel(120)).toBe('A cada 2 horas');
  });
});
