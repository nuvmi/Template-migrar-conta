import { describe, expect, it } from 'vitest';
import { activeNavItem, HOME, navigation, tabForPath, topItems, visibleGroups } from './navigation';
import { appRoutes } from '../routes';

describe('menu lateral', () => {
  it('marca o item mais específico do endereço', () => {
    expect(activeNavItem('/usuarios/perfis')).toBe('/usuarios/perfis');
    expect(activeNavItem('/usuarios/usr-01')).toBe('/usuarios');
    expect(activeNavItem('/facial/pessoas')).toBe('/facial/pessoas');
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
    expect(topItems.map(x => x.to)).toEqual([HOME, '/painel']);
    expect(tabForPath('/painel')).toBe(HOME);
    expect(tabForPath(HOME)).toBe(HOME);
  });

  it('Plataforma tem um cadastro só de parceiros', () => {
    const plataforma = navigation.find(g => g.id === 'plataforma')!;
    expect(plataforma.items.map(x => x.to)).toEqual(['/parceiros', '/empresas', '/oportunidades', '/cobranca']);
    expect(navigation.find(g => g.id === 'administracao')!.items.some(x => x.to === '/grupos')).toBe(true);
  });
});
