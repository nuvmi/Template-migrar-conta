import type { IconName } from '../components/ui';

export interface NavItem { to: string; label: string; icon: IconName }
export interface NavGroup {
  id: string;
  label: string;
  icon: IconName;
  /** Resumo do grupo ("ver agora", "o que aconteceu"…), usado como dica e na página Mais do celular. */
  hint: string;
  items: NavItem[];
  /** Começa aberto na primeira visita (grupos de uso diário). */
  defaultOpen?: boolean;
  /** Só aparece para quem tem acesso à plataforma (dono ou revenda): `session.user.platformAccess`. */
  platformOnly?: boolean;
}

/** Primeira tela: neutra e leve (logo, saudação e dica). */
export const HOME = '/inicio';

/** Itens soltos no topo do menu, sempre visíveis: a Visão geral e, logo abaixo, o Painel. */
export const homeItem: NavItem = { to: HOME, label: 'Visão geral', icon: 'home' };
export const panelItem: NavItem = { to: '/painel', label: 'Painel', icon: 'grid' };
export const topItems: NavItem[] = [homeItem, panelItem];

/** Menu lateral, em grupos que abrem e fecham. */
export const navigation: NavGroup[] = [
  { id: 'monitoramento', label: 'Monitoramento', icon: 'video', hint: 'Ver agora', defaultOpen: true, items: [
    { to: '/ao-vivo', label: 'Ao vivo', icon: 'video' },
    { to: '/mosaicos', label: 'Mosaicos', icon: 'layout' },
    { to: '/mapa', label: 'Mapa', icon: 'map' },
    { to: '/gravacoes', label: 'Gravações', icon: 'film' }] },
  { id: 'ocorrencias', label: 'Ocorrências', icon: 'bell', hint: 'O que aconteceu', defaultOpen: true, items: [
    { to: '/alertas', label: 'Todas as ocorrências', icon: 'bell' },
    { to: '/facial', label: 'Reconhecimento facial', icon: 'face' },
    { to: '/objetos', label: 'Objetos e veículos', icon: 'box' },
    { to: '/prevencao-de-perdas', label: 'Prevenção de perdas', icon: 'shield' },
    { to: '/ocr-lpr', label: 'Leitura de placas', icon: 'plate' }] },
  { id: 'inteligencia', label: 'Inteligência', icon: 'brain', hint: 'Como o sistema detecta', items: [
    { to: '/perimetros', label: 'Perímetros e regras', icon: 'route' },
    { to: '/facial/pessoas', label: 'Pessoas de referência', icon: 'user' },
    { to: '/machine-learning', label: 'Modelos de IA', icon: 'brain' },
    { to: '/ia-telefonica', label: 'Atendente IA (telefone)', icon: 'phone' }] },
  { id: 'equipamentos', label: 'Equipamentos', icon: 'camera', hint: 'O que está instalado', items: [
    { to: '/cameras', label: 'Câmeras', icon: 'camera' },
    { to: '/armazenamento', label: 'Armazenamento', icon: 'harddrive' },
    { to: '/servidor', label: 'Status do servidor', icon: 'server' }] },
  { id: 'administracao', label: 'Administração', icon: 'settings', hint: 'Quem usa e como', items: [
    { to: '/usuarios', label: 'Usuários', icon: 'users' },
    { to: '/usuarios/perfis', label: 'Perfis de acesso', icon: 'key' },
    { to: '/grupos', label: 'Grupos', icon: 'folder' },
    { to: '/email-seguranca', label: 'E-mail e segurança', icon: 'mail' }] },
  { id: 'plataforma', label: 'Plataforma', icon: 'layers', hint: 'Parceiros e clientes', platformOnly: true, items: [
    { to: '/parceiros', label: 'Parceiros', icon: 'handshake' },
    { to: '/empresas', label: 'Empresas', icon: 'building' },
    { to: '/oportunidades', label: 'Oportunidades', icon: 'target' },
    { to: '/cobranca', label: 'Cobrança', icon: 'receipt' }] }
];

/** Menu da conta (avatar no topo). */
export const accountItems: NavItem[] = [
  { to: '/perfil', label: 'Meu perfil', icon: 'user' },
  { to: '/preferencias', label: 'Preferências', icon: 'sliders' }
];

/**
 * Item do menu que corresponde ao endereço: o de caminho mais longo que combina
 * (assim /usuarios/perfis marca "Perfis de acesso", e não "Usuários").
 */
export function activeNavItem(pathname: string, groups: NavGroup[] = navigation): string | null {
  let best: string | null = null;
  for (const item of [...topItems, ...groups.flatMap(g => g.items)]) {
    const match = pathname === item.to || pathname.startsWith(item.to + '/');
    if (match && (!best || item.to.length > best.length)) best = item.to;
  }
  return best;
}

/** Grupos que a sessão pode ver. */
export const visibleGroups = (platformAccess: boolean | undefined) =>
  navigation.filter(group => !group.platformOnly || platformAccess);

/** Abas de baixo (celular). */
export const mobileTabs: NavItem[] = [
  { to: HOME, label: 'Início', icon: 'home' },
  { to: '/cameras', label: 'Câmeras', icon: 'video' },
  { to: '/alertas', label: 'Ocorrências', icon: 'bell' },
  { to: '/gravacoes', label: 'Gravações', icon: 'film' },
  { to: '/mais', label: 'Mais', icon: 'grid' }
];

export function tabForPath(value: string) {
  const path = String(value || '').split('?')[0];
  const within = (root: string) => path === root || path.startsWith(root + '/');
  if (within(HOME) || within('/painel')) return HOME;
  if (['/cameras', '/ao-vivo', '/mapa', '/mosaicos'].some(within)) return '/cameras';
  if (within('/facial/pessoas')) return '/mais';
  if (['/alertas', '/facial', '/objetos', '/prevencao-de-perdas', '/ocr-lpr'].some(within)) return '/alertas';
  if (within('/gravacoes')) return '/gravacoes';
  return '/mais';
}

export const mobileDescriptions: Record<string, string> = {
  '/mapa': 'Encontre suas câmeras', '/ao-vivo': 'Acompanhe uma câmera', '/mosaicos': 'Seus painéis de imagens',
  '/usuarios': 'Equipe e permissões', '/perimetros': 'Áreas e regras de detecção', '/facial': 'Ocorrências de reconhecimento',
  '/objetos': 'Pessoas, veículos e objetos', '/prevencao-de-perdas': 'Acompanhe ocorrências', '/ocr-lpr': 'Leituras de placas',
  '/machine-learning': 'Modelos e avaliações', '/ia-telefonica': 'Assistente e chamadas', '/armazenamento': 'Capacidade e retenção',
  '/servidor': 'Saúde da infraestrutura', '/parceiros': 'Revendas e integradores', '/empresas': 'Organizações e unidades',
  '/email-seguranca': 'Notificações e preferências', '/oportunidades': 'Clientes em negociação', '/cobranca': 'Estimativa e faturas', '/grupos': 'Usuários e câmeras juntos',
  '/facial/pessoas': 'Base de referências', '/usuarios/perfis': 'Permissões por perfil'
};

export const mobilePrimary = new Set([HOME, '/cameras', '/alertas', '/gravacoes']);
