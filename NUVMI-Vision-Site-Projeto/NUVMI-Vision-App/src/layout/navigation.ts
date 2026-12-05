import type { IconName } from '../components/ui';

export interface NavItem {
  to: string; label: string; icon: IconName;
  /** Permissão para ver o item e abrir a tela (basta uma, se forem várias). Sem nada = todos. */
  permission?: string | string[];
  /** Outros começos de endereço que também marcam este item (ex.: timelapse marca "Cortes e timelapses"). */
  match?: string[];
}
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
export const panelItem: NavItem = { to: '/painel', label: 'Painel', icon: 'grid', permission: 'live.view' };
/** Central de relatórios (Passo 7): fica no menu principal, logo abaixo do Painel. */
export const reportsItem: NavItem = { to: '/relatorios', label: 'Relatórios', icon: 'chart', permission: ['reports.view', 'reports.frequent', 'reports.investigate', 'reads.fix', 'live.view'] };
export const topItems: NavItem[] = [homeItem, panelItem, reportsItem];

/** Menu lateral, em grupos que abrem e fecham. */
export const navigation: NavGroup[] = [
  { id: 'monitoramento', label: 'Monitoramento', icon: 'video', hint: 'Ver agora', defaultOpen: true, items: [
    { to: '/ao-vivo', label: 'Ao vivo', icon: 'video', permission: 'live.view' },
    { to: '/mosaicos', label: 'Mosaicos', icon: 'layout', permission: 'live.view' },
    { to: '/mapa', label: 'Mapa', icon: 'map', permission: 'map.view' },
    { to: '/gravacoes', label: 'Gravações', icon: 'film', permission: 'recordings.view' },
    { to: '/busca', label: 'Buscar nas gravações', icon: 'search', permission: 'search.description' },
    { to: '/gravacoes/cortes', label: 'Cortes e timelapses', icon: 'folder', permission: 'recordings.export', match: ['/gravacoes/timelapse'] }] },
  { id: 'ocorrencias', label: 'Ocorrências', icon: 'bell', hint: 'O que aconteceu', defaultOpen: true, items: [
    { to: '/alertas', label: 'Todas as ocorrências', icon: 'bell', permission: 'events.view' },
    { to: '/facial', label: 'Reconhecimento facial', icon: 'face', permission: 'facial.view' },
    { to: '/objetos', label: 'Objetos e veículos', icon: 'box', permission: 'objects.view' },
    { to: '/prevencao-de-perdas', label: 'Prevenção de perdas', icon: 'shield', permission: 'loss.view' },
    { to: '/ocr-lpr', label: 'Leitura de placas', icon: 'plate', permission: 'plates.view' }] },
  { id: 'inteligencia', label: 'Inteligência', icon: 'brain', hint: 'Como o sistema detecta', items: [
    { to: '/perimetros', label: 'Regras de alarme', icon: 'route', permission: 'perimeters.manage' },
    { to: '/listas-alerta', label: 'Listas de alerta', icon: 'plate', permission: ['lists.view', 'faces.manage', 'clones.review'], match: ['/facial/pessoas'] },
    { to: '/machine-learning', label: 'Modelos de IA', icon: 'brain', permission: 'models.manage' },
    { to: '/ia-telefonica', label: 'Atendente IA (telefone)', icon: 'phone', permission: 'phone.manage' }] },
  { id: 'equipamentos', label: 'Equipamentos', icon: 'camera', hint: 'O que está instalado', items: [
    { to: '/saude', label: 'Saúde das câmeras', icon: 'activity', permission: 'health.view' },
    { to: '/cameras', label: 'Câmeras', icon: 'camera', permission: ['cameras.view', 'live.view'] },
    { to: '/organizacao', label: 'Organização', icon: 'layers', permission: 'org.view' }] },
  { id: 'administracao', label: 'Administração', icon: 'settings', hint: 'Quem usa e como', items: [
    { to: '/usuarios', label: 'Usuários', icon: 'users', permission: 'users.view' },
    { to: '/usuarios/perfis', label: 'Perfis de acesso', icon: 'key', permission: 'users.view' },
    { to: '/grupos', label: 'Grupos', icon: 'users', permission: 'groups.manage' },
    { to: '/minha-empresa', label: 'Minha empresa', icon: 'building', permission: 'company.manage' },
    { to: '/integracoes', label: 'Integrações', icon: 'link', permission: 'integrations.view' },
    { to: '/avisos/padroes', label: 'Padrões de aviso', icon: 'bell', permission: 'alerts.policy' },
    { to: '/email-seguranca', label: 'E-mail e segurança', icon: 'mail', permission: 'settings.manage' }] },
  { id: 'supervisao', label: 'Supervisão', icon: 'eye', hint: 'Quem fez o quê', items: [
    { to: '/auditoria', label: 'Registro de atividades', icon: 'activity', permission: 'logs.view' },
    { to: '/solicitacoes', label: 'Solicitações', icon: 'key', match: ['/acesso-liberado'] }] },
  { id: 'plataforma', label: 'Plataforma', icon: 'layers', hint: 'Parceiros e clientes', platformOnly: true, items: [
    { to: '/parceiros', label: 'Parceiros', icon: 'handshake', permission: 'resellers.manage' },
    { to: '/empresas', label: 'Empresas', icon: 'building', permission: 'companies.manage' },
    { to: '/servidores', label: 'Servidores de vídeo', icon: 'server', permission: 'server.view' },
    { to: '/oportunidades', label: 'Oportunidades', icon: 'target', permission: ['opportunities.create', 'opportunities.manage'] },
    { to: '/cobranca', label: 'Cobrança', icon: 'receipt', permission: 'billing.view' }] }
];

/** Menu da conta (avatar no topo). */
export const accountItems: NavItem[] = [
  { to: '/perfil', label: 'Meu perfil', icon: 'user' },
  { to: '/preferencias', label: 'Preferências', icon: 'sliders' },
  { to: '/preferencias/avisos', label: 'Avisos e alertas', icon: 'bell' }
];

/** Tamanho do começo de endereço do item que combina com `pathname` (-1 = não combina). */
function matchLength(item: NavItem, pathname: string) {
  return [item.to, ...(item.match ?? [])].filter(p => pathname === p || pathname.startsWith(p + '/')).reduce((a, p) => Math.max(a, p.length), -1);
}

/**
 * Item do menu que corresponde ao endereço: o de caminho mais longo que combina
 * (assim /usuarios/perfis marca "Perfis de acesso", e não "Usuários").
 */
export function activeNavItem(pathname: string, groups: NavGroup[] = navigation): string | null {
  let best: string | null = null, bestLength = -1;
  for (const item of [...topItems, ...groups.flatMap(g => g.items)]) {
    const hit = matchLength(item, pathname);
    if (hit > bestLength) { best = item.to; bestLength = hit; }
  }
  return best;
}

/** Grupos que a sessão pode ver. */
export const visibleGroups = (platformAccess: boolean | undefined, can: (id: string) => boolean = () => true) =>
  navigation
    .filter(group => !group.platformOnly || platformAccess)
    .map(group => ({ ...group, items: group.items.filter(item => allowedItem(item, can)) }))
    .filter(group => group.items.length > 0);

/** O item pode ser visto por quem tem estas permissões. */
export function allowedItem(item: NavItem, can: (id: string) => boolean) {
  if (!item.permission) return true;
  return (Array.isArray(item.permission) ? item.permission : [item.permission]).some(can);
}

/**
 * Item do menu que "manda" no endereço (o de caminho mais longo), para conferir a permissão da tela.
 * Telas internas herdam: /usuarios/novo segue a regra de Usuários.
 */
export function navItemFor(pathname: string): NavItem | null {
  let best: NavItem | null = null, bestLength = -1;
  for (const item of [...topItems, ...navigation.flatMap(g => g.items)]) {
    const hit = matchLength(item, pathname);
    if (hit > bestLength) { best = item; bestLength = hit; }
  }
  return best;
}

/**
 * Telas com regra própria: as que ficam fora do menu (Planos sai de Parceiros) e as que pedem mais do que a lista
 * de onde saem (ver mosaicos é de quem vê o ao vivo; criar e editar pede "Gerenciar mosaicos").
 * Toda tela nova de cadastro que não tenha item no menu precisa de uma linha aqui.
 */
export const pathRules: Array<{ test: RegExp; permission?: string | string[]; platformOnly?: boolean }> = [
  { test: /^\/planos(\/|$)/, permission: 'plans.manage', platformOnly: true },
  { test: /^\/mosaicos\/(novo|[^/]+\/editar)$/, permission: 'mosaics.manage' }
];

/**
 * Telas internas sem regra de permissão, de propósito: são da própria pessoa, só de consulta, ou só redirecionam.
 * O teste "toda tela interna tem regra" usa esta lista: tela nova fora do menu entra aqui ou em `pathRules`.
 */
export const openPaths = ['/perfil', '/preferencias', '/preferencias/avisos', '/mais', '/design-system', '/mapa-de-telas', '/servidor', '/armazenamento', '/acesso-negado', '/indisponivel', '/404'];

/** A pessoa pode abrir este endereço? Fora do menu (perfil, preferências…) sempre pode; Plataforma exige o acesso à plataforma. */
export function allowedPath(pathname: string, platformAccess: boolean | undefined, can: (id: string) => boolean) {
  for (const rule of pathRules) {
    if (!rule.test.test(pathname)) continue;
    if (rule.platformOnly && !platformAccess) return false;
    if (rule.permission && !(Array.isArray(rule.permission) ? rule.permission : [rule.permission]).some(can)) return false;
  }
  const item = navItemFor(pathname);
  if (!item) return true;
  const group = navigation.find(g => g.items.includes(item));
  if (group?.platformOnly && !platformAccess) return false;
  return allowedItem(item, can);
}

/** Abas de baixo (celular). */
export const mobileTabs: NavItem[] = [
  { to: HOME, label: 'Início', icon: 'home' },
  { to: '/cameras', label: 'Câmeras', icon: 'video', permission: ['cameras.view', 'live.view'] },
  { to: '/alertas', label: 'Ocorrências', icon: 'bell', permission: 'events.view' },
  { to: '/gravacoes', label: 'Gravações', icon: 'film', permission: 'recordings.view' },
  { to: '/mais', label: 'Mais', icon: 'grid' }
];

export function tabForPath(value: string) {
  const path = String(value || '').split('?')[0];
  const within = (root: string) => path === root || path.startsWith(root + '/');
  if (within(HOME) || within('/painel')) return HOME;
  if (['/cameras', '/ao-vivo', '/mapa', '/mosaicos'].some(within)) return '/cameras';
  if (within('/facial/pessoas') || within('/listas-alerta')) return '/mais';
  if (['/alertas', '/facial', '/objetos', '/prevencao-de-perdas', '/ocr-lpr'].some(within)) return '/alertas';
  if (within('/gravacoes')) return '/gravacoes';
  return '/mais';
}

export const mobileDescriptions: Record<string, string> = {
  '/mapa': 'Encontre suas câmeras', '/ao-vivo': 'Acompanhe uma câmera', '/mosaicos': 'Seus painéis de imagens',
  '/usuarios': 'Equipe e permissões', '/perimetros': 'Áreas e regras de detecção', '/facial': 'Ocorrências de reconhecimento',
  '/objetos': 'Pessoas, veículos e objetos', '/prevencao-de-perdas': 'Acompanhe ocorrências', '/ocr-lpr': 'Leituras de placas',
  '/machine-learning': 'Modelos e avaliações', '/ia-telefonica': 'Assistente e chamadas', '/saude': 'Fora do ar ou gravando mal',
  '/servidores': 'Capacidade e disco cheio', '/parceiros': 'Revendas e integradores', '/empresas': 'Organizações e unidades',
  '/email-seguranca': 'Notificações e preferências', '/oportunidades': 'Clientes em negociação', '/cobranca': 'Estimativa e faturas', '/grupos': 'Usuários e câmeras juntos',
  '/busca': 'Descreva e ache o momento', '/listas-alerta': 'Placas, pessoas e clones', '/relatorios': 'Movimento, frequentes e pesquisas', '/usuarios/perfis': 'Permissões por perfil',
  '/auditoria': 'Quem fez o quê, quando e de onde', '/solicitacoes': 'Pedidos de câmeras e permissões', '/minha-empresa': 'Dados e horário comercial', '/organizacao': 'Pontos, regiões e etiquetas', '/integracoes': 'Centrais, webhooks e chaves de API', '/avisos/padroes': 'Avisos por perfil'
};

export const mobilePrimary = new Set([HOME, '/cameras', '/alertas', '/gravacoes']);
