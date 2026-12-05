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
    { id: 'search.description', label: 'Buscar nas gravações por descrição e por foto', help: 'Escrever "SUV escuro" ou buscar por foto (veículo, objeto, roupa). Nunca pelo rosto. Busca de pessoas pede motivo e toda busca fica no registro de atividades.', analytic: 'objects' },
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
    { id: 'facial.restricted', label: 'Receber alertas de pessoas procuradas', help: 'Pessoas com mandado ou desaparecidas, informadas por órgãos públicos, no reconhecimento facial. Só para usuários de segurança pública.', analytic: 'facial', restricted: true },
    { id: 'objects.view', label: 'Ver objetos e veículos', analytic: 'objects' },
    { id: 'loss.view', label: 'Ver prevenção de perdas', analytic: 'loss' }
  ] },
  { id: 'inteligencia', label: 'Inteligência', icon: 'brain', items: [
    { id: 'perimeters.manage', label: 'Configurar regras de alarme', help: 'Áreas, linhas de passagem, horários, quem é avisado e envio à central.', analytic: 'perimeter' },
    { id: 'lists.view', label: 'Ver listas de alerta de placas', help: 'Placas, características e comportamento. O operador não precisa: ele recebe os alertas que geram ocorrência para ele.', analytic: 'plates' },
    { id: 'plates.lists', label: 'Criar e editar alertas de placa', help: 'Placa, características e comportamento. O coordenador edita só os alertas dos grupos dele. Importar planilha e compartilhar com parceiros: só o administrador.', analytic: 'plates' },
    { id: 'clones.review', label: 'Avaliar possíveis clones', help: 'A mesma placa em dois lugares longe demais para o tempo entre as passagens.', analytic: 'plates' },
    { id: 'search.faces', label: 'Buscar pessoa por foto (rosto)', help: 'Só a partir de uma pessoa da lista de alerta ou de um pedido de autoridade aprovado, sempre com motivo. Mostra possíveis correspondências, nunca nome, CPF ou endereço.', analytic: 'facial' },
    { id: 'faces.manage', label: 'Cadastrar e ver pessoas de interesse', help: 'Dado biométrico (LGPD): só o administrador ou quem recebeu esta permissão. Validade de até 90 dias e todo acesso fica registrado.', analytic: 'facial' },
    { id: 'models.manage', label: 'Gerenciar modelos de IA' },
    { id: 'phone.manage', label: 'Configurar o atendente IA', analytic: 'phone' }
  ] },
  { id: 'relatorios', label: 'Relatórios', icon: 'chart', items: [
    { id: 'reports.view', label: 'Ver relatórios de movimento', help: 'Movimento de veículos, mapa de calor e disponibilidade: só números, sem placas. O morador ou síndico vê só a própria unidade.' },
    { id: 'reports.frequent', label: 'Ver veículos frequentes', help: 'Lista das placas que mais aparecem. O coordenador vê só as câmeras dos grupos dele.', analytic: 'plates' },
    { id: 'reports.investigate', label: 'Pesquisar quem andou junto e quem passou nos mesmos pontos', help: 'Pesquisas por placa: sempre pedem motivo e ficam no registro de atividades. Não podem ser agendadas.', analytic: 'plates' },
    { id: 'reads.fix', label: 'Corrigir leituras de placa', help: 'Confirmar a sugestão, digitar a placa certa ou marcar como ilegível. A leitura original fica guardada.', analytic: 'plates' },
    { id: 'reports.schedule', label: 'Agendar envio de relatórios', help: 'Por e-mail para usuários da empresa. E-mail de fora só se o administrador aprovar o endereço.' }
  ] },
  { id: 'equipamentos', label: 'Equipamentos', icon: 'camera', items: [
    { id: 'cameras.view', label: 'Ver cadastro de câmeras' },
    { id: 'cameras.manage', label: 'Cadastrar e editar câmeras' },
    { id: 'cameras.delete', label: 'Excluir câmeras' },
    { id: 'cameras.credentials', label: 'Ver senhas e acesso técnico das câmeras', help: 'Botão "Mostrar" no acesso técnico. Cada vez fica registrada no histórico.' },
    { id: 'cameras.public', label: 'Enviar imagens a sistemas públicos', help: 'Só para sistemas com convênio ativo do parceiro.' },
    { id: 'health.view', label: 'Ver a saúde das câmeras', help: 'Painel com o que está fora do ar ou gravando mal. O coordenador vê as câmeras dos grupos dele; o operador, só a unidade dele.' },
    { id: 'health.maintenance', label: 'Pôr câmera em manutenção', help: 'Com motivo e prazo. Os avisos da câmera pausam até o prazo.' },
    { id: 'health.tickets', label: 'Abrir e atualizar chamados', help: 'Chamado para o técnico ou o integrador. O integrador atualiza os que recebeu.' },
    { id: 'health.checks', label: 'Desligar verificações e ajustar limites', help: 'Desligar uma verificação numa câmera pede motivo e fica no registro de atividades.' },
    { id: 'health.report', label: 'Gerar relatório de disponibilidade', help: 'PDF por unidade e por câmera, para mostrar ao cliente ou ao síndico.' },
    { id: 'storage.view', label: 'Ver gravação garantida', help: 'Quantos dias de gravação o plano garante e se alguma câmera está gravando menos.' },
    { id: 'server.view', label: 'Ver servidores de vídeo', help: 'Equipe NUVMI e parceiro com servidor próprio (só os dele).' },
    { id: 'org.view', label: 'Ver a organização das câmeras', help: 'Pontos, regiões e etiquetas das câmeras que a pessoa já pode ver.' },
    { id: 'org.edit', label: 'Organizar as câmeras', help: 'Criar e editar pontos e etiquetas e mover câmeras de ponto. Fica no registro de atividades.' },
    { id: 'regions.edit', label: 'Criar regiões', help: 'Agrupar empresas ou pontos (ex.: Goiânia · Sul). Só a equipe NUVMI e o parceiro.' }
  ] },
  { id: 'administracao', label: 'Administração', icon: 'settings', items: [
    { id: 'users.view', label: 'Ver usuários' },
    { id: 'users.manage', label: 'Cadastrar e editar usuários' },
    { id: 'users.sessions', label: 'Encerrar sessões de outros usuários' },
    { id: 'users.impersonate', label: 'Entrar como um usuário da equipe', help: 'Para suporte: vê o sistema como a pessoa vê, com registro no histórico.' },
    { id: 'settings.manage', label: 'Alterar e-mail e segurança' },
    { id: 'company.manage', label: 'Editar dados e marca da empresa' },
    { id: 'alerts.policy', label: 'Definir padrões de aviso por perfil', help: 'O que cada perfil recebe e se pode desligar as ocorrências críticas.' },
    { id: 'groups.manage', label: 'Criar grupos e escolher membros e câmeras', help: 'Grupo privado: só os membros veem as câmeras do grupo.' },
    { id: 'integrations.view', label: 'Ver integrações', help: 'Centrais de monitoramento, webhooks e chaves de API.' },
    { id: 'integrations.edit', label: 'Configurar integrações', help: 'Criar webhooks e chaves de API. Segredos e chaves aparecem uma vez só.' },
    { id: 'search.sensitive', label: 'Ligar termos sensíveis na busca', help: 'Arma, faca, briga. O resultado é sempre "possível", serve para alguém conferir no vídeo e nunca é prova sozinho.' },
    { id: 'integrations.faces', label: 'Enviar dados de rosto por webhook', help: 'Ligar "Incluir dados de rosto" num webhook (dado biométrico, LGPD). Nunca envia CPF.' }
  ] },
  { id: 'supervisao', label: 'Supervisão', icon: 'eye', items: [
    { id: 'logs.view', label: 'Ver o registro de atividades', help: 'Quem fez o quê, quando e de onde. O coordenador vê só o que envolve os grupos dele. Todos veem a própria atividade no perfil.' },
    { id: 'logs.export', label: 'Exportar o registro de atividades', help: 'PDF assinado ou CSV. A exportação também fica registrada.' },
    { id: 'requests.decide', label: 'Decidir pedidos de acesso', help: 'Aprovar, mandar só um corte, recusar e revogar pedidos de câmeras e de permissão extra (o coordenador, das pessoas dos grupos dele). Conta nova exige também "Cadastrar e editar usuários".' }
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
    permissions: [...byGroup('monitoramento', 'ocorrencias', 'inteligencia').filter(id => id !== 'faces.manage' && id !== 'search.faces'), 'cameras.view', 'cameras.manage', 'storage.view', 'health.view', 'health.maintenance', 'health.tickets', 'health.report',
      'reports.view', 'reports.frequent', 'reads.fix', 'reports.schedule',
      'users.view', 'users.manage', 'users.sessions', 'logs.view', 'requests.decide', 'groups.manage', 'org.view']
  },
  operator: {
    label: 'Operador', icon: 'activity',
    description: 'Monitora câmeras, verifica gravações e trata ocorrências.',
    permissions: ['live.view', 'mosaics.manage', 'map.view', 'recordings.view', 'search.description', 'recordings.export', 'ptz.control',
      'events.view', 'events.handle', 'events.alerts', 'facial.view', 'plates.view', 'plates.restricted', 'facial.restricted', 'objects.view', 'loss.view', 'cameras.view', 'health.view', 'reads.fix', 'org.view']
  },
  viewer: {
    label: 'Visualizador', icon: 'eye',
    description: 'Consulta as câmeras e as ocorrências, sem alterar nada.',
    permissions: ['live.view', 'map.view', 'recordings.view', 'events.view', 'facial.view', 'plates.view', 'plates.restricted', 'facial.restricted', 'objects.view', 'loss.view']
  },
  resident: {
    label: 'Morador / síndico', icon: 'home',
    description: 'Acesso simples de condomínio ou residência: câmeras, gravações e alertas.',
    permissions: ['live.view', 'recordings.view', 'events.view', 'events.alerts', 'reports.view']
  },
  technician: {
    label: 'Técnico', icon: 'tool',
    description: 'Equipe do integrador: instala e mantém câmeras. Vê o ao vivo para testar, sem gravações nem ocorrências.',
    permissions: ['live.view', 'map.view', 'ptz.control', 'cameras.view', 'cameras.manage', 'cameras.credentials', 'storage.view', 'server.view', 'health.view', 'health.maintenance', 'health.tickets', 'org.view', 'org.edit']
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
