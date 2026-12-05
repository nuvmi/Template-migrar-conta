import { describe, expect, it } from 'vitest';
import { activeNavItem, allowedPath, HOME, navigation, tabForPath, topItems, visibleGroups } from './navigation';
import { effectivePermissions } from '../lib/permissions';
import { appRoutes } from '../routes';

describe('menu lateral', () => {
  it('marca o item mais específico do endereço', () => {
    expect(activeNavItem('/usuarios/perfis')).toBe('/usuarios/perfis');
    expect(activeNavItem('/usuarios/usr-01')).toBe('/usuarios');
    expect(activeNavItem('/facial/pessoas')).toBe('/listas-alerta');
    expect(activeNavItem('/facial/evt-003')).toBe('/facial');
    expect(activeNavItem('/inicio')).toBe('/inicio');
    expect(activeNavItem('/painel')).toBe('/painel');
  });

  it('esconde o grupo Plataforma de quem não tem acesso', () => {
    expect(visibleGroups(false).some(g => g.id === 'plataforma')).toBe(false);
    expect(visibleGroups(true).some(g => g.id === 'plataforma')).toBe(true);
  });

  it('todo item do menu aponta para uma tela que existe', () => {
    const paths = new Set(appRoutes.map(r => r.path));
    for (const item of [...topItems, ...navigation.flatMap(g => g.items)]) expect(paths.has(item.to), item.to).toBe(true);
  });

  it('aba do celular: pessoas de referência fica em Mais', () => {
    expect(tabForPath('/facial/pessoas')).toBe('/mais');
    expect(tabForPath('/facial')).toBe('/alertas');
  });

  it('Visão geral é a primeira tela e o Painel vem logo abaixo', () => {
    expect(topItems.map(x => x.to)).toEqual([HOME, '/painel', '/relatorios']);
    expect(tabForPath('/painel')).toBe(HOME);
    expect(tabForPath(HOME)).toBe(HOME);
  });

  it('Plataforma tem um cadastro só de parceiros', () => {
    const plataforma = navigation.find(g => g.id === 'plataforma')!;
    expect(plataforma.items.map(x => x.to)).toEqual(['/parceiros', '/empresas', '/servidores', '/oportunidades', '/cobranca']);
    expect(navigation.find(g => g.id === 'administracao')!.items.some(x => x.to === '/grupos')).toBe(true);
  });
});

describe('menu e telas por permissão', () => {
  const canOf = (role: string) => { const list = effectivePermissions({ role }); return (id: string) => list.includes(id); };
  it('operador não vê Usuários nem Plataforma; administrador vê tudo', () => {
    const ids = visibleGroups(false, canOf('operator')).flatMap(g => g.items.map(i => i.to));
    expect(ids).toContain('/ao-vivo');
    expect(ids).not.toContain('/usuarios');
    expect(visibleGroups(false, canOf('operator')).some(g => g.id === 'administracao')).toBe(false);
    expect(visibleGroups(true, canOf('admin')).flatMap(g => g.items).length).toBe(navigation.flatMap(g => g.items).length);
  });
  it('telas internas herdam a regra; perfil e preferências sempre abrem', () => {
    expect(allowedPath('/usuarios/novo', false, canOf('operator'))).toBe(false);
    expect(allowedPath('/usuarios/novo', false, canOf('admin'))).toBe(true);
    expect(allowedPath('/empresas', false, canOf('admin'))).toBe(false);
    expect(allowedPath('/perfil', false, canOf('resident'))).toBe(true);
    expect(allowedPath('/cameras', false, canOf('resident'))).toBe(true);
    expect(allowedPath('/painel', false, canOf('resident'))).toBe(true);
  });
});
