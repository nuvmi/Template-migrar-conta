// Revisão de 05/12: nenhuma tela de cadastro fica aberta para quem não pode, e a demonstração recusa a gravação.
import { beforeEach, describe, expect, it } from 'vitest';
import { createMockApi } from '../api/mock';
import { allowedPath, navItemFor, openPaths, pathRules } from '../layout/navigation';
import { appRoutes } from '../routes';
import type { Role } from '../api/types';
import { effectivePermissions } from './permissions';

const canOf = (role: Role) => { const list = effectivePermissions({ role }); return (id: string) => list.includes(id); };
/** Endereço de exemplo de uma rota (":id" vira um código qualquer). */
const sample = (path: string) => path.replace(/\/:[^/]+\?/g, '').replace(/:[^/]+/g, 'x-1');

describe('endereços com regra própria', () => {
  it('Planos: só Plataforma com "Gerenciar planos"', () => {
    for (const path of ['/planos', '/planos/novo', '/planos/pl-01/editar']) {
      expect(allowedPath(path, false, canOf('resident')), path).toBe(false);
      expect(allowedPath(path, false, canOf('viewer')), path).toBe(false);
      expect(allowedPath(path, false, canOf('admin')), `${path} (admin sem acesso à plataforma)`).toBe(false);
      expect(allowedPath(path, true, canOf('technician')), `${path} (técnico do parceiro)`).toBe(false);
      expect(allowedPath(path, true, canOf('admin')), path).toBe(true);
    }
  });

  it('Mosaicos: ver é de quem vê o ao vivo; criar e editar pede "Gerenciar mosaicos"', () => {
    for (const role of ['viewer', 'resident', 'technician'] as const) {
      expect(allowedPath('/mosaicos', false, canOf(role)), role).toBe(true);
      expect(allowedPath('/mosaicos/mos-01', false, canOf(role)), role).toBe(true);
      expect(allowedPath('/mosaicos/novo', false, canOf(role)), role).toBe(false);
      expect(allowedPath('/mosaicos/mos-01/editar', false, canOf(role)), role).toBe(false);
    }
    expect(allowedPath('/mosaicos/novo', false, canOf('operator'))).toBe(true);
    expect(allowedPath('/mosaicos/mos-01/editar', false, canOf('operator'))).toBe(true);
  });

  it('toda tela interna tem regra: item do menu, linha em pathRules ou a lista de telas abertas', () => {
    const semRegra = appRoutes
      .filter(r => !r.auth && !r.public)
      .map(r => r.path)
      .filter(path => !navItemFor(sample(path)) && !pathRules.some(rule => rule.test.test(sample(path))) && !openPaths.includes(path));
    expect(semRegra).toEqual([]);
  });
});

describe('gravações genéricas da demonstração conferem a permissão', () => {
  beforeEach(() => localStorage.clear());
  const denied = async (run: () => Promise<unknown>) => { await expect(run()).rejects.toMatchObject({ status: 403 }); };

  it('moradora (usr-08) não muda plano, mosaico, câmera nem ocorrência', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-08', 'Teste das permissões de gravação');
    await denied(() => api.update('plans', 'pl-01', { name: 'Outro nome' }));
    await denied(() => api.remove('plans', 'pl-01'));
    await denied(() => api.update('mosaics', 'mos-01', { favorite: true }));
    await denied(() => api.update('cameras', 'cam-01', { name: 'Outro nome' }));
    await denied(() => api.update('events', 'evt-001', { status: 'resolved' }));
    await api.auth.stopImpersonation();
    expect((await api.get('plans', 'pl-01'))?.name).toBe('Essencial');
  });

  it('visualizador não anota ocorrência nem cria mosaico', async () => {
    const api = createMockApi();
    const mosaic = await api.get('mosaics', 'mos-01');
    // A visualizadora dos dados de exemplo (usr-04) está desativada; o Pedro (usr-03) vira visualizador para o teste.
    await api.update('users', 'usr-03', { role: 'viewer', permissions: null });
    await api.auth.impersonate('usr-03', 'Teste das permissões de gravação');
    await denied(() => api.update('events', 'evt-001', { status: 'reviewing' }));
    await denied(() => api.create('mosaics', { ...mosaic!, id: undefined, name: 'Cópia' }));
  });

  it('operadora (usr-02) trata ocorrência e mosaico, mas não mexe em usuário nem em regra', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-02', 'Teste das permissões de gravação');
    expect((await api.update('mosaics', 'mos-01', { favorite: true })).favorite).toBe(true);
    await denied(() => api.update('users', 'usr-03', { name: 'Outro nome' }));
    await denied(() => api.remove('perimeters', 'per-01'));
  });

  it('administradora da empresa (usr-05) tem a permissão, mas plano é só da Plataforma; o parceiro (usr-07) grava', async () => {
    const api = createMockApi();
    await api.auth.impersonate('usr-05', 'Teste das permissões de gravação');
    await denied(() => api.update('plans', 'pl-01', { name: 'Outro nome' }));
    await api.auth.stopImpersonation();
    await api.auth.impersonate('usr-07', 'Teste das permissões de gravação');
    expect((await api.update('plans', 'pl-01', { name: 'Essencial +' })).name).toBe('Essencial +');
  });
});
