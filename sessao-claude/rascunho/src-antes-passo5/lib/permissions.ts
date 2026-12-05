// Permissões da NUVMI Vision: catálogo agrupado (os mesmos grupos do menu), perfis de acesso prontos
// e as regras de quem pode dar o quê. O servidor real deve aplicar as mesmas regras; aqui elas guiam as telas.
import type { AnalyticKey, Role, UserTier } from '../api/types';

export interface Permission {
  id: string;
  label: string;
  /** Explica o que a permissão libera, quando o nome não basta. */
  help?: string;
  /** Analítico que precisa estar no plano da empresa para a permissão valer. */
  analytic?: AnalyticKey;
  /** Só vale para usuários de segurança pública (User.publicSecurity), marcados pela equipe NUVMI. */
  restricted?: boolean;
}

export interface PermissionGroup { id: string; label: string; icon: string; items: Permission[] }

export const permissionGroups: PermissionGroup[] = [
  { id: 'monitoramento', label: 'Monitoramento', icon: 'video', items: [
    { id: 'live.view', label: 'Ver câmeras ao vivo' },
    { id: 'mosaics.manage', label: 'Criar e editar mosaicos' },
    { id: 'map.view', label: 'Ver mapa das câmeras' },
    { id: 'recordings.view', label: 'Ver gravações', help: 'Sem esta permissão, a pessoa continua vendo o ao vivo.' },
    { id: 'recordings.export', label: 'Baixar trechos de vídeo', help: 'Gerar cortes e timelapses e baixar os arquivos.' },
    { id: 'recordings.share', label: 'Compartilhar vídeo com link externo', help: 'Link com validade e senha opcional, para entregar à polícia ou ao cliente sem criar usuário.' },
    { id: 'recordings.team', label: 'Ver cortes de toda a equipe', help: 'Sem esta permissão, a pessoa vê só os próprios cortes e timelapses.' },
    { id: 'recordings.schedule', label: 'Agendar timelapse', help: 'Captura programada para obras e eventos (ocupa capacidade de captura).' },
    { id: 'ptz.control', label: 'Mover câmeras (PTZ)' },
    { id: 'ptz.priority', label: 'Prioridade no controle PTZ', help: 'Assume o controle quando outra pessoa está movendo a câmera.' }
  ] },
  { id: 'ocorrencias', label: 'Ocorrências', icon: 'bell', items: [
    { id: 'events.view', label: 'Ver ocorrências' },
    { id: 'events.handle', label: 'Tratar ocorrências', help: 'Mudar status e registrar observações.' },
    { id: 'events.alerts', label: 'Receber alertas' },
    { id: 'events.export', label: 'Exportar ocorrências' },
    { id: 'facial.view', label: 'Ver reconhecimento facial', analytic: 'facial' },
    { id: 'plates.view', label: 'Ver leitura de placas', analytic: 'plates' },
    { id: 'plates.restricted', label: 'Receber alertas de placas com restrição', help: 'Veículos com restrição informada por órgãos públicos. Só para usuários de segurança pública.', analytic: 'plates', restricted: true },
    { id: 'objects.view', label: 'Ver objetos e veículos', analytic: 'objects' },
    { id: 'loss.view', label: 'Ver prevenção de perdas', analytic: 'loss' }
  ] },
  { id: 'inteligencia', label: 'Inteligência', icon: 'brain', items: [
    { id: 'perimeters.manage', label: 'Configurar regras de alarme', help: 'Áreas, linhas de passagem, horários, quem é avisado e envio à central.', analytic: 'perimeter' },
    { id: 'faces.manage', label: 'Cadastrar pessoas de referência', analytic: 'facial' },
    { id: 'plates.lists', label: 'Gerenciar listas de placas', help: 'Placas de alerta e placas liberadas.', analytic: 'plates' },
    { id: 'models.manage', label: 'Gerenciar modelos de IA' },
    { id: 'phone.manage', label: 'Configurar o atendente IA', analytic: 'phone' }
  ] },
  { id: 'equipamentos', label: 'Equipamentos', icon: 'camera', items: [
    { id: 'cameras.view', label: 'Ver cadastro de câmeras' },
    { id: 'cameras.manage', label: 'Cadastrar e editar câmeras' },
    { id: 'cameras.delete', label: 'Excluir câmeras' },
    { id: 'cameras.credentials', label: 'Ver senhas e acesso técnico das câmeras', help: 'Botão "Mostrar" no acesso técnico. Cada vez fica registrada no histórico.' },
    { id: 'cameras.public', label: 'Enviar imagens a sistemas públicos', help: 'Só para sistemas com convênio ativo do parceiro.' },
    { id: 'storage.view', label: 'Ver armazenamento' },
    { id: 'server.view', label: 'Ver status do servidor' }
  ] },
  { id: 'administracao', label: 'Administração', icon: 'settings', items: [
    { id: 'users.view', label: 'Ver usuários' },
    { id: 'users.manage', label: 'Cadastrar e editar usuários' },
    { id: 'users.sessions', label: 'Encerrar sessões de outros usuários' },
    { id: 'users.impersonate', label: 'Entrar como um usuário da equipe', help: 'Para suporte: vê o sistema como a pessoa vê, com registro no histórico.' },
    { id: 'settings.manage', label: 'Alterar e-mail e segurança' },
    { id: 'company.manage', label: 'Editar dados e marca da empresa' },
    { id: 'alerts.policy', label: 'Definir padrões de aviso por perfil', help: 'O que cada perfil recebe e se pode desligar as ocorrências críticas.' },
    { id: 'groups.manage', label: 'Criar grupos e escolher membros e câmeras', help: 'Grupo privado: só os membros veem as câmeras do grupo.' }
  ] },
  { id: 'supervisao', label: 'Supervisão', icon: 'eye', items: [
    { id: 'logs.view', label: 'Ver o registro de atividades', help: 'Quem fez o quê, quando e de onde. O coordenador vê só o que envolve os grupos dele. Todos veem a própria atividade no perfil.' },
    { id: 'logs.export', label: 'Exportar o registro de atividades', help: 'PDF assinado ou CSV. A exportação também fica registrada.' },
    { id: 'requests.decide', label: 'Decidir pedidos de acesso', help: 'Aprovar, mandar só um corte, recusar e revogar pedidos de câmeras. Conta nova exige também "Cadastrar e editar usuários".' }
  ] },
  { id: 'plataforma', label: 'Plataforma', icon: 'layers', items: [
    { id: 'companies.manage', label: 'Gerenciar empresas clientes' },
    { id: 'plans.manage', label: 'Gerenciar planos e valores' },
    { id: 'resellers.manage', label: 'Gerenciar parceiros (revendas e integradores)' },
    { id: 'partner.settings', label: 'Configurar o próprio parceiro', help: 'Marca, domínio, aplicativos, canais de aviso, API e webhooks.' },
    { id: 'centrals.manage', label: 'Cadastrar centrais de monitoramento', help: 'Sigma, SigmaWeb, Moni, Vigisoft ou Contact ID, e a conta de cada empresa.' },
    { id: 'opportunities.create', label: 'Registrar oportunidades de venda', help: 'Reserva um cliente em negociação para o parceiro.' },
    { id: 'opportunities.manage', label: 'Aprovar oportunidades de todos os parceiros' },
    { id: 'billing.view', label: 'Ver cobrança e faturas do parceiro' },
    { id: 'billing.manage', label: 'Ver a cobrança de todos os parceiros' }
  ] }
];

export const allPermissions = permissionGroups.flatMap(g => g.items);
const ALL = allPermissions.map(p => p.id);
const byGroup = (...ids: string[]) => permissionGroups.filter(g => ids.includes(g.id)).flatMap(g => g.items.map(p => p.id));

/** Perfis de acesso prontos: o ponto de partida de cada usuário. */
export const rolePresets: Record<Role, { label: string; description: string; icon: string; permissions: string[] }> = {
  admin: {
    label: 'Administrador', icon: 'shield',
    description: 'Configura o ambiente, gerencia acessos e acompanha a operação.',
    permissions: ALL
  },
  coordinator: {
    label: 'Coordenador', icon: 'users',
    description: 'Coordena a equipe de operação: trata ocorrências, configura analíticos e cuida dos usuários da unidade.',
    permissions: [...byGroup('monitoramento', 'ocorrencias', 'inteligencia'), 'cameras.view', 'cameras.manage', 'storage.view', 'users.view', 'users.manage', 'users.sessions', 'logs.view', 'requests.decide', 'groups.manage']
  },
  operator: {
    label: 'Operador', icon: 'activity',
    description: 'Monitora câmeras, verifica gravações e trata ocorrências.',
    permissions: ['live.view', 'mosaics.manage', 'map.view', 'recordings.view', 'recordings.export', 'ptz.control',
      'events.view', 'events.handle', 'events.alerts', 'facial.view', 'plates.view', 'plates.restricted', 'objects.view', 'loss.view', 'cameras.view']
  },
  viewer: {
    label: 'Visualizador', icon: 'eye',
    description: 'Consulta as câmeras e as ocorrências, sem alterar nada.',
    permissions: ['live.view', 'map.view', 'recordings.view', 'events.view', 'facial.view', 'plates.view', 'plates.restricted', 'objects.view', 'loss.view']
  },
  resident: {
    label: 'Morador / síndico', icon: 'home',
    description: 'Acesso simples de condomínio ou residência: câmeras, gravações e alertas.',
    permissions: ['live.view', 'recordings.view', 'events.view', 'events.alerts']
  },
  technician: {
    label: 'Técnico', icon: 'tool',
    description: 'Equipe do integrador: instala e mantém câmeras. Vê o ao vivo para testar, sem gravações nem ocorrências.',
    permissions: ['live.view', 'map.view', 'ptz.control', 'cameras.view', 'cameras.manage', 'cameras.credentials', 'storage.view', 'server.view']
  }
};

export const roleOptions = (Object.keys(rolePresets) as Role[]).map(value => ({ value, label: rolePresets[value].label }));

/** Papéis na hierarquia, com o perfil de acesso sugerido para cada um. */
export const tiers: Record<UserTier, { label: string; description: string; defaultRole: Role; scope: 'platform' | 'reseller' | 'company' }> = {
  plataforma: { label: 'Equipe NUVMI', description: 'Administra a plataforma inteira.', defaultRole: 'admin', scope: 'platform' },
  revenda: { label: 'Equipe do parceiro', description: 'Pessoa de uma revenda ou integrador. Atende as empresas do parceiro.', defaultRole: 'admin', scope: 'reseller' },
  gerente: { label: 'Gerente', description: 'Responsável pela conta da empresa. Pode ter marca própria.', defaultRole: 'admin', scope: 'company' },
  coordenador: { label: 'Coordenador', description: 'Responde ao gerente e coordena os operadores.', defaultRole: 'coordinator', scope: 'company' },
  operador: { label: 'Operador', description: 'Uso do dia a dia. Responde a um coordenador.', defaultRole: 'operator', scope: 'company' },
  residencial: { label: 'Residencial', description: 'Morador, síndico ou cliente de residência.', defaultRole: 'resident', scope: 'company' }
};

export const tierOptions = (Object.keys(tiers) as UserTier[]).map(value => ({ value, label: tiers[value].label }));

export const RESTRICTED = allPermissions.filter(p => p.restricted).map(p => p.id);
export const isRestricted = (id: string) => RESTRICTED.includes(id);

/**
 * Permissões que valem para o usuário: as escolhidas à mão ou as do perfil.
 * As restritas só valem para quem é de segurança pública, mesmo que estejam marcadas.
 */
export function effectivePermissions(user: { role: string; permissions?: string[] | null; publicSecurity?: boolean }): string[] {
  const list = Array.isArray(user.permissions) ? user.permissions.filter(id => ALL.includes(id)) : rolePresets[user.role as Role]?.permissions ?? [];
  return user.publicSecurity ? list : list.filter(id => !isRestricted(id));
}

/** Quem edita e quem recebe: muda as regras das permissões restritas. */
export interface GrantContext {
  /** O usuário editado é de segurança pública. */
  targetPublicSecurity?: boolean;
  /** Quem edita é da equipe NUVMI (pode liberar as restritas para usuários de segurança pública). */
  editorIsPlatform?: boolean;
}

/**
 * Por que uma permissão não pode ser marcada por quem está editando (ou null se pode).
 * Regras: ninguém dá mais acesso do que tem; analítico fora do plano da empresa não pode ser liberado.
 */
export function lockReason(id: string, editor: string[], planAnalytics: AnalyticKey[] | null, ctx: GrantContext = {}): string | null {
  if (isRestricted(id) && !ctx.targetPublicSecurity) return 'Só para usuários de segurança pública.';
  if (!editor.includes(id) && !(isRestricted(id) && ctx.editorIsPlatform)) return 'Você não tem esta permissão, então não pode liberá-la.';
  const analytic = allPermissions.find(p => p.id === id)?.analytic;
  if (analytic && planAnalytics && !planAnalytics.includes(analytic)) return 'Este analítico não está no plano da empresa.';
  return null;
}

/**
 * Junta o que foi pedido com o que quem edita não pode mexer:
 * as permissões travadas ficam exatamente como estavam.
 */
export function mergeGrant(requested: string[], current: string[], editor: string[], planAnalytics: AnalyticKey[] | null, ctx: GrantContext = {}): string[] {
  const result = new Set<string>();
  for (const id of ALL) {
    // Restrita para quem deixou de ser de segurança pública: sai sempre.
    if (isRestricted(id) && !ctx.targetPublicSecurity) continue;
    const locked = lockReason(id, editor, planAnalytics, ctx) !== null;
    if (locked ? current.includes(id) : requested.includes(id)) result.add(id);
  }
  return ALL.filter(id => result.has(id));
}

/** Rótulos dos analíticos dos planos. */
export const analyticLabels: Record<AnalyticKey, string> = {
  perimeter: 'Perímetros', facial: 'Reconhecimento facial', plates: 'Leitura de placas',
  objects: 'Objetos e veículos', loss: 'Prevenção de perdas', phone: 'Atendente IA'
};
