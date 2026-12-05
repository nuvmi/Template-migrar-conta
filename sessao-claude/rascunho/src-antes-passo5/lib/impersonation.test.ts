import { describe, expect, it } from 'vitest';
import { impersonationBlock, reasonProblem } from './impersonation';

const companies = [
  { id: 'emp-1', resellerId: 'rev-1', integratorId: 'rev-9' },
  { id: 'emp-2', resellerId: 'rev-2', integratorId: null }
];
const ALL = ['users.impersonate'];
const user = (id: string, tier: string, extra: Partial<{ companyId: string | null; resellerId: string | null; status: string }> = {}) =>
  ({ id, tier, companyId: null, resellerId: null, status: 'active', ...extra });

describe('impersonationBlock', () => {
  const platform = { id: 'p', tier: 'plataforma', permissions: ALL };
  it('equipe NUVMI entra como qualquer um abaixo', () => {
    expect(impersonationBlock(platform, user('a', 'operador', { companyId: 'emp-2' }), companies)).toBeNull();
    expect(impersonationBlock(platform, user('b', 'revenda', { resellerId: 'rev-1' }), companies)).toBeNull();
  });
  it('precisa da permissão, de alvo ativo, abaixo e diferente de si', () => {
    expect(impersonationBlock({ ...platform, permissions: [] }, user('a', 'operador'), companies)).toMatch(/permissão/);
    expect(impersonationBlock(platform, user('a', 'operador', { status: 'disabled' }), companies)).toMatch(/ativos/);
    expect(impersonationBlock(platform, user('x', 'plataforma'), companies)).toMatch(/abaixo/);
    expect(impersonationBlock(platform, user('p', 'operador'), companies)).toMatch(/você/);
  });
  it('não deixa entrar de novo sem voltar', () => {
    expect(impersonationBlock(platform, user('a', 'operador'), companies, true)).toMatch(/Volte/);
  });
  it('parceiro: só empresas que atende (revenda ou integrador) e a própria equipe', () => {
    const partner = { id: 'r', tier: 'revenda', resellerId: 'rev-9', permissions: ALL };
    expect(impersonationBlock(partner, user('a', 'gerente', { companyId: 'emp-1' }), companies)).toBeNull();
    expect(impersonationBlock(partner, user('b', 'gerente', { companyId: 'emp-2' }), companies)).toMatch(/não atende/);
    expect(impersonationBlock(partner, user('c', 'revenda', { resellerId: 'rev-9' }), companies)).toMatch(/abaixo/);
  });
  it('gerente e coordenador: só a própria empresa', () => {
    const manager = { id: 'g', tier: 'gerente', companyId: 'emp-1', permissions: ALL };
    expect(impersonationBlock(manager, user('a', 'operador', { companyId: 'emp-1' }), companies)).toBeNull();
    expect(impersonationBlock(manager, user('b', 'operador', { companyId: 'emp-2' }), companies)).toMatch(/outra empresa/);
    expect(impersonationBlock(manager, user('c', 'gerente', { companyId: 'emp-1' }), companies)).toMatch(/abaixo/);
    const coord = { id: 'c', tier: 'coordenador', companyId: 'emp-1', permissions: ALL };
    expect(impersonationBlock(coord, user('d', 'residencial', { companyId: 'emp-1' }), companies)).toBeNull();
  });
});

describe('reasonProblem', () => {
  it('pede um motivo de verdade', () => {
    expect(reasonProblem('  teste  ')).toMatch(/pelo menos/);
    expect(reasonProblem('Conferir o mosaico da portaria')).toBeNull();
    expect(reasonProblem('x'.repeat(301))).toMatch(/até/);
  });
});
