// Registro de atividades (Passo 4): catálogo de ações, corrente de integridade, "antes e depois",
// filtros, resumo do dia, exportação CSV e detecção de acesso fora do padrão. Funções puras.
// O servidor real deve aplicar as mesmas regras; o mock (src/api/mock.ts) usa estas funções.
import type { AccessWindow, AuditCategory, AuditChange, AuditEntry, AuditObjectKind, SupervisionLimits } from '../api/types';

/** Categorias, na ordem dos botões de filtro. "Páginas visitadas" só aparece se alguém liga o registro delas. */
export const auditCategories: Array<{ id: AuditCategory; label: string; icon: string }> = [
  { id: 'video', label: 'Vídeo', icon: 'play' },
  { id: 'change', label: 'Alterações', icon: 'edit' },
  { id: 'download', label: 'Downloads', icon: 'download' },
  { id: 'security', label: 'Login e segurança', icon: 'lock' },
  { id: 'support', label: 'Suporte', icon: 'user' },
  { id: 'sensitive', label: 'Dados sensíveis', icon: 'eye' },
  { id: 'navigation', label: 'Páginas visitadas', icon: 'file' }
];
export const categoryLabel = (c: AuditCategory) => auditCategories.find(x => x.id === c)?.label ?? c;

/**
 * Catálogo de ações: todo registro tem um código fixo daqui e uma frase. Não existe "rota não identificada".
 * `label` é o nome curto (filtro "Ação" e exportação).
 */
export const auditActions: Record<string, { category: AuditCategory; label: string }> = {
  'video.live': { category: 'video', label: 'Assistiu ao vivo' },
  'video.recording': { category: 'video', label: 'Assistiu gravação' },
  'clip.create': { category: 'download', label: 'Gerou corte' },
  'clip.download': { category: 'download', label: 'Baixou corte' },
  'clip.delete': { category: 'download', label: 'Excluiu corte' },
  'timelapse.create': { category: 'download', label: 'Gerou timelapse' },
  'timelapse.download': { category: 'download', label: 'Baixou timelapse' },
  'timelapse.delete': { category: 'download', label: 'Excluiu timelapse' },
  'file.link': { category: 'download', label: 'Criou link de compartilhamento' },
  'file.link.revoke': { category: 'download', label: 'Cancelou link' },
  'file.extend': { category: 'download', label: 'Prorrogou validade' },
  'camera.create': { category: 'change', label: 'Cadastrou câmera' },
  'camera.update': { category: 'change', label: 'Alterou câmera' },
  'camera.activate': { category: 'change', label: 'Ativou câmera' },
  'camera.delete': { category: 'change', label: 'Excluiu câmera' },
  'camera.restart': { category: 'change', label: 'Reiniciou transmissão' },
  'rule.create': { category: 'change', label: 'Criou regra' },
  'rule.update': { category: 'change', label: 'Alterou regra' },
  'rule.delete': { category: 'change', label: 'Excluiu regra' },
  'user.create': { category: 'change', label: 'Cadastrou usuário' },
  'user.update': { category: 'change', label: 'Alterou usuário' },
  'user.delete': { category: 'change', label: 'Excluiu usuário' },
  'group.create': { category: 'change', label: 'Criou grupo' },
  'group.update': { category: 'change', label: 'Alterou grupo' },
  'group.delete': { category: 'change', label: 'Excluiu grupo' },
  'company.create': { category: 'change', label: 'Cadastrou empresa' },
  'company.update': { category: 'change', label: 'Alterou empresa' },
  'company.delete': { category: 'change', label: 'Excluiu empresa' },
  'plan.create': { category: 'change', label: 'Criou plano' },
  'plan.update': { category: 'change', label: 'Alterou plano' },
  'plan.delete': { category: 'change', label: 'Excluiu plano' },
  'partner.create': { category: 'change', label: 'Cadastrou parceiro' },
  'partner.update': { category: 'change', label: 'Alterou parceiro' },
  'partner.delete': { category: 'change', label: 'Excluiu parceiro' },
  'central.create': { category: 'change', label: 'Cadastrou central' },
  'central.update': { category: 'change', label: 'Alterou central' },
  'central.delete': { category: 'change', label: 'Excluiu central' },
  'mosaic.create': { category: 'change', label: 'Criou mosaico' },
  'mosaic.update': { category: 'change', label: 'Alterou mosaico' },
  'mosaic.delete': { category: 'change', label: 'Excluiu mosaico' },
  'policy.update': { category: 'change', label: 'Alterou padrões de aviso' },
  'event.update': { category: 'change', label: 'Tratou ocorrência' },
  'change.undo': { category: 'change', label: 'Desfez alteração' },
  'request.create': { category: 'change', label: 'Pediu acesso' },
  'request.seen': { category: 'change', label: 'Abriu pedido' },
  'request.approve': { category: 'change', label: 'Aprovou pedido' },
  'request.clip': { category: 'change', label: 'Enviou só um corte' },
  'request.reject': { category: 'change', label: 'Recusou pedido' },
  'request.revoke': { category: 'change', label: 'Revogou acesso' },
  'request.expire': { category: 'change', label: 'Pedido expirou' },
  'request.cancel': { category: 'change', label: 'Cancelou pedido' },
  'grant.open': { category: 'video', label: 'Abriu acesso liberado' },
  'health.maintenance.start': { category: 'change', label: 'Pôs câmera em manutenção' },
  'health.maintenance.end': { category: 'change', label: 'Tirou câmera da manutenção' },
  'health.ticket.open': { category: 'change', label: 'Abriu chamado' },
  'health.ticket.update': { category: 'change', label: 'Atualizou chamado' },
  'health.check.off': { category: 'change', label: 'Desligou verificação' },
  'health.check.on': { category: 'change', label: 'Religou verificação' },
  'health.reference': { category: 'change', label: 'Trocou foto de referência' },
  'health.camera.restart': { category: 'change', label: 'Reiniciou câmera' },
  'health.report': { category: 'download', label: 'Gerou relatório de disponibilidade' },
  'server.move': { category: 'change', label: 'Moveu câmera de servidor' },
  'retention.request': { category: 'change', label: 'Pediu dias acima do plano' },
  'billing.rates': { category: 'change', label: 'Alterou a tabela de preços' },
  'watch.create': { category: 'change', label: 'Criou alerta de lista' },
  'watch.update': { category: 'change', label: 'Alterou alerta de lista' },
  'watch.renew': { category: 'change', label: 'Renovou alerta de lista' },
  'watch.pause': { category: 'change', label: 'Pausou alerta de lista' },
  'watch.resume': { category: 'change', label: 'Reativou alerta de lista' },
  'watch.close': { category: 'change', label: 'Encerrou alerta de lista' },
  'watch.expire': { category: 'change', label: 'Alerta de lista venceu' },
  'watch.remind': { category: 'change', label: 'Avisou vencimento de alerta' },
  'watch.import': { category: 'change', label: 'Importou planilha de alertas' },
  'watch.hit.answer': { category: 'change', label: 'Conferiu alerta de lista' },
  'watch.clone.answer': { category: 'change', label: 'Avaliou possível clone' },
  'watch.person.create': { category: 'sensitive', label: 'Cadastrou pessoa de interesse' },
  'watch.person.update': { category: 'sensitive', label: 'Alterou pessoa de interesse' },
  'watch.photos.view': { category: 'sensitive', label: 'Viu fotos de pessoa de interesse' },
  'watch.photos.delete': { category: 'sensitive', label: 'Fotos apagadas' },
  'report.search': { category: 'sensitive', label: 'Pesquisou placa (relatório)' },
  'report.export': { category: 'download', label: 'Exportou relatório' },
  'search.description': { category: 'sensitive', label: 'Buscou nas gravações por descrição' },
  'search.photo': { category: 'sensitive', label: 'Buscou nas gravações por foto' },
  'search.upload': { category: 'sensitive', label: 'Enviou foto para buscar' },
  'search.plates': { category: 'sensitive', label: 'Buscou placas' },
  'search.face': { category: 'sensitive', label: 'Buscou pessoa por foto (rosto)' },
  'search.save': { category: 'change', label: 'Salvou busca' },
  'search.photo.delete': { category: 'change', label: 'Apagou a foto enviada para busca (24 h)' },
  'search.sensitive': { category: 'change', label: 'Ligou ou desligou termos sensíveis na busca' },
  'report.read.fix': { category: 'change', label: 'Corrigiu leitura de placa' },
  'report.vehicle.register': { category: 'change', label: 'Cadastrou veículo na portaria' },
  'report.schedule.create': { category: 'change', label: 'Agendou envio de relatório' },
  'report.schedule.update': { category: 'change', label: 'Alterou envio agendado' },
  'report.schedule.delete': { category: 'change', label: 'Excluiu envio agendado' },
  'report.schedule.send': { category: 'download', label: 'Relatório agendado enviado' },
  'org.point.create': { category: 'change', label: 'Criou ponto de câmeras' },
  'org.point.update': { category: 'change', label: 'Alterou ponto de câmeras' },
  'org.point.delete': { category: 'change', label: 'Excluiu ponto de câmeras' },
  'org.camera.move': { category: 'change', label: 'Moveu câmera de ponto' },
  'org.camera.place': { category: 'change', label: 'Ajustou direção e posição da câmera' },
  'org.tags': { category: 'change', label: 'Mudou etiquetas' },
  'org.region.create': { category: 'change', label: 'Criou região' },
  'org.region.update': { category: 'change', label: 'Alterou região' },
  'org.region.delete': { category: 'change', label: 'Excluiu região' },
  'integration.webhook.create': { category: 'change', label: 'Criou webhook' },
  'integration.webhook.update': { category: 'change', label: 'Alterou webhook' },
  'integration.webhook.delete': { category: 'change', label: 'Excluiu webhook' },
  'integration.webhook.secret': { category: 'change', label: 'Gerou novo segredo do webhook' },
  'integration.webhook.test': { category: 'change', label: 'Enviou exemplo do webhook' },
  'integration.webhook.resend': { category: 'change', label: 'Reenviou aviso do webhook' },
  'integration.webhook.paused': { category: 'change', label: 'Webhook pausado por falhas' },
  'integration.key.create': { category: 'change', label: 'Criou chave de API' },
  'integration.key.revoke': { category: 'change', label: 'Revogou chave de API' },
  'integration.key.renew': { category: 'change', label: 'Renovou chave de API' },
  'integration.call': { category: 'security', label: 'Chamada pela API' },
  'auth.login': { category: 'security', label: 'Entrou' },
  'auth.logout': { category: 'security', label: 'Saiu' },
  'auth.failed': { category: 'security', label: 'Senha errada' },
  'auth.locked': { category: 'security', label: 'Conta travada' },
  'auth.unlock': { category: 'security', label: 'Desbloqueou conta' },
  'auth.denied': { category: 'security', label: 'Acesso negado' },
  'session.end': { category: 'security', label: 'Encerrou sessão' },
  'mfa.enable': { category: 'security', label: 'Ativou o autenticador' },
  'mfa.reset': { category: 'security', label: 'Desativou o autenticador' },
  'password.send': { category: 'security', label: 'Enviou senha nova' },
  'alert.resolve': { category: 'security', label: 'Resolveu aviso de segurança' },
  'audit.denied': { category: 'security', label: 'Tentou alterar o registro' },
  'impersonation.start': { category: 'support', label: 'Entrou como outro usuário' },
  'impersonation.end': { category: 'support', label: 'Voltou para a própria conta' },
  'camera.credentials.view': { category: 'sensitive', label: 'Viu credenciais da câmera' },
  'camera.credentials.update': { category: 'sensitive', label: 'Trocou credenciais da câmera' },
  'camera.rtsp.view': { category: 'sensitive', label: 'Mostrou endereço RTSP' },
  'central.token': { category: 'sensitive', label: 'Trocou token da central' },
  'audit.export': { category: 'sensitive', label: 'Exportou o registro' },
  'audit.open': { category: 'sensitive', label: 'Abriu um registro' },
  'page.view': { category: 'navigation', label: 'Abriu página' }
};

export const actionLabel = (code: string) => auditActions[code]?.label ?? code;
export const actionCategory = (code: string): AuditCategory => auditActions[code]?.category ?? 'change';

/** Nome das coisas por tipo de objeto, para as frases ("a regra", "o usuário"). */
export const objectNouns: Record<AuditObjectKind, { noun: string; article: 'o' | 'a' }> = {
  camera: { noun: 'câmera', article: 'a' }, rule: { noun: 'regra', article: 'a' }, user: { noun: 'usuário', article: 'o' },
  group: { noun: 'grupo', article: 'o' }, clip: { noun: 'corte', article: 'o' }, timelapse: { noun: 'timelapse', article: 'o' },
  plan: { noun: 'plano', article: 'o' }, company: { noun: 'empresa', article: 'a' }, partner: { noun: 'parceiro', article: 'o' },
  request: { noun: 'pedido', article: 'o' }, central: { noun: 'central', article: 'a' }, event: { noun: 'ocorrência', article: 'a' },
  session: { noun: 'sessão', article: 'a' }, audit: { noun: 'registro', article: 'o' }, mosaic: { noun: 'mosaico', article: 'o' },
  policy: { noun: 'padrão de aviso', article: 'o' }, ticket: { noun: 'chamado', article: 'o' }, server: { noun: 'servidor', article: 'o' }, watch: { noun: 'alerta de lista', article: 'o' }, report: { noun: 'relatório', article: 'o' }, point: { noun: 'ponto', article: 'o' }, region: { noun: 'região', article: 'a' }, webhook: { noun: 'webhook', article: 'o' }, apikey: { noun: 'chave de API', article: 'a' }, search: { noun: 'busca', article: 'a' }, other: { noun: 'item', article: 'o' }
};

/** Endereço da tela do objeto (para "Abrir a regra", "Abrir a câmera"…); null = sem tela. */
export function objectPath(kind: AuditObjectKind | null, id: string): string | null {
  if (!kind || !id) return null;
  const e = encodeURIComponent(id);
  switch (kind) {
    case 'camera': return `/cameras/${e}`;
    case 'rule': return `/perimetros/${e}`;
    case 'user': return `/usuarios/${e}`;
    case 'group': return `/grupos/${e}`;
    case 'clip': return `/gravacoes/cortes/${e}`;
    case 'timelapse': return `/gravacoes/timelapse/${e}`;
    case 'company': return `/empresas/${e}`;
    case 'partner': return `/parceiros/${e}`;
    case 'request': return `/solicitacoes?pedido=${e}`;
    case 'event': return `/alertas/${e}`;
    case 'plan': return `/empresas/planos`;
    case 'mosaic': return `/mosaicos`;
    case 'ticket': return `/saude?chamado=${e}`;
    case 'server': return `/servidores/${e}`;
    case 'watch': return `/listas-alerta/${e}`;
    case 'report': return `/relatorios`;
    case 'search': return `/busca`;
    case 'point': return `/organizacao/pontos/${e}`;
    case 'region': return `/organizacao?visao=regiao`;
    case 'webhook': return `/integracoes/webhooks/${e}`;
    case 'apikey': return `/integracoes/chaves`;
    default: return null;
  }
}

/** Frase das alterações comuns: "Alterou a regra Jardim lateral". */
export function changePhrase(verb: 'create' | 'update' | 'delete', kind: AuditObjectKind, name: string) {
  const { noun, article } = objectNouns[kind];
  const v = verb === 'create' ? (kind === 'camera' || kind === 'user' || kind === 'company' || kind === 'partner' || kind === 'central' ? 'Cadastrou' : 'Criou') : verb === 'update' ? 'Alterou' : 'Excluiu';
  return `${v} ${article} ${noun} ${name}`.trim();
}

// ---------- Corrente de integridade ----------

export const GENESIS = '0'.repeat(64);
const chainKey = (companyId: string | null) => companyId ?? 'plataforma';

/** Texto estável (chaves em ordem) de qualquer valor. */
export function stableJson(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(stableJson).join(',') + ']';
  if (value && typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return '{' + Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stableJson(o[k])).join(',') + '}';
  }
  return JSON.stringify(value ?? null);
}

/** Conteúdo que entra no resumo (tudo menos o próprio hash). */
const canonical = (e: Omit<AuditEntry, 'hash'>) => stableJson(e);

/**
 * Resumo do registro. Na demonstração é um resumo simples em 64 caracteres (não criptográfico);
 * o servidor real usa SHA-256 sobre o mesmo conteúdo.
 */
export const entryHash = (e: Omit<AuditEntry, 'hash'>) => demoHash(canonical(e));

/** 64 caracteres hexadecimais que dependem de TODO o texto (8 passadas FNV-1a com sementes diferentes). */
export function demoHash(text: string) {
  let out = '';
  for (let round = 0; round < 8; round++) {
    let h = (2166136261 ^ Math.imul(round + 1, 0x9e3779b1)) >>> 0;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13;
    out += (h >>> 0).toString(16).padStart(8, '0');
  }
  return out;
}

/** Último registro da corrente da empresa (o de maior número). */
export function chainTail(entries: AuditEntry[], companyId: string | null): AuditEntry | null {
  const key = chainKey(companyId);
  let tail: AuditEntry | null = null;
  for (const e of entries) if (chainKey(e.companyId) === key && (!tail || e.seq > tail.seq)) tail = e;
  return tail;
}

/** Monta o registro novo, com número, resumo do anterior e o próprio resumo. */
export function sealEntry(entries: AuditEntry[], draft: Omit<AuditEntry, 'seq' | 'prevHash' | 'hash'>): AuditEntry {
  const tail = chainTail(entries, draft.companyId);
  const base = { ...draft, seq: (tail?.seq ?? 0) + 1, prevHash: tail?.hash ?? GENESIS };
  return { ...base, hash: entryHash(base) };
}

/**
 * Confere a corrente de uma empresa: números sem buraco, cada um apontando para o anterior e o conteúdo
 * batendo com o resumo. `brokenAt` = primeiro registro com problema.
 */
export function verifyChain(entries: AuditEntry[], companyId: string | null): { ok: boolean; checked: number; brokenAt: string | null; lastSeq: number } {
  const key = chainKey(companyId);
  const chain = entries.filter(e => chainKey(e.companyId) === key).sort((a, b) => a.seq - b.seq);
  let prev = GENESIS;
  for (let i = 0; i < chain.length; i++) {
    const e = chain[i];
    const { hash, ...rest } = e;
    if (e.seq !== i + 1 || e.prevHash !== prev || entryHash(rest) !== hash) return { ok: false, checked: i, brokenAt: e.id, lastSeq: chain.at(-1)?.seq ?? 0 };
    prev = hash;
  }
  return { ok: true, checked: chain.length, brokenAt: null, lastSeq: chain.at(-1)?.seq ?? 0 };
}

// ---------- Antes e depois ----------

/** Rótulos dos campos por tipo de objeto. Campo sem rótulo não entra no "antes e depois". */
export const fieldLabels: Partial<Record<AuditObjectKind, Record<string, string>>> = {
  point: { name: 'Nome', unitId: 'Unidade', address: 'Endereço', lat: 'Latitude', lng: 'Longitude', photoUrl: 'Foto do local', note: 'Observação', regionId: 'Região', tags: 'Etiquetas' },
  webhook: {
    name: 'Nome', active: 'Ligado', pausedByFailure: 'Pausado por falhas', events: 'Eventos', filters: 'Filtros', method: 'Método', url: 'Endereço', headers: 'Cabeçalhos',
    format: 'Formato', template: 'Modelo', imagesAsLinks: 'Imagens por link temporário', includeFaces: 'Dados de rosto'
  },
  rule: {
    name: 'Nome', cameraId: 'Câmera', active: 'Ativa', priority: 'Prioridade', type: 'Tipo', objects: 'Objetos', trigger: 'Gatilho', dwellSeconds: 'Tempo na área (s)',
    sensitivity: 'Sensibilidade', minConfidence: 'Confiança mínima', windows: 'Quando vale', outsideBusinessHours: 'Só fora do horário comercial',
    notify: 'Quem é avisado', responses: 'Respostas', shape: 'Desenho', zone: 'Área'
  },
  camera: {
    name: 'Nome', location: 'Local', unitId: 'Unidade', mode: 'Tipo', connection: 'Conexão', lan: 'Rede local', recordingConfig: 'Gravação',
    retention: 'Dias guardados', algorithms: 'Inteligência', address: 'Endereço', actions: 'Botões de ação', publicSystems: 'Sistemas públicos', status: 'Estado',
    manufacturer: 'Fabricante', model: 'Modelo', audio: 'Áudio', ptz: 'PTZ', alarm: 'Alarme', liveQuality: 'Qualidade do ao vivo', recording: 'Gravando',
    videoServer: 'Servidor de vídeo', retentionRequested: 'Dias pedidos acima do plano', pointId: 'Ponto', sense: 'Sentido', fineTune: 'Ajuste fino', tags: 'Etiquetas'
  },
  user: {
    name: 'Nome', email: 'E-mail', phone: 'Telefone', tier: 'Papel', role: 'Perfil de acesso', companyId: 'Empresa', unitId: 'Unidade', status: 'Situação',
    permissions: 'Permissões', access: 'Regras de acesso', publicSecurity: 'Segurança pública', apartment: 'Apartamento', lockedUntil: 'Travada até', coordinatorId: 'Coordenador'
  },
  group: { name: 'Nome', description: 'Descrição', visibility: 'Visibilidade', alerts: 'Avisos', coordinatorId: 'Coordenador', userIds: 'Membros', cameraIds: 'Câmeras' },
  company: {
    name: 'Nome', legalName: 'Razão social', type: 'Tipo', document: 'Documento', contact: 'Contato', email: 'E-mail', phone: 'Telefone', city: 'Cidade', address: 'Endereço',
    resellerId: 'Revenda', integratorId: 'Integrador', planId: 'Plano', status: 'Situação', units: 'Unidades', security: 'Segurança', brand: 'Marca',
    monitoring: 'Central de monitoramento', businessHours: 'Horário comercial', supervision: 'Limites fora do padrão', accessCode: 'Código para pedir acesso',
    healthLimits: 'Limites das verificações de saúde', healthReport: 'Relatório de disponibilidade por e-mail'
  },
  plan: { name: 'Nome', description: 'Descrição', monthlyPrice: 'Preço mensal', maxCameras: 'Câmeras', maxUsers: 'Usuários', retentionDays: 'Dias de gravação', analytics: 'Analíticos', active: 'Ativo', clips: 'Cortes', auditDays: 'Dias de registro' },
  partner: { name: 'Nome', kind: 'Tipo', status: 'Situação', email: 'E-mail', phone: 'Telefone', city: 'Cidade', brand: 'Marca' },
  central: { name: 'Nome', kind: 'Tipo', host: 'Endereço', port: 'Porta', username: 'Usuário', active: 'Ativa', tokenSet: 'Token cadastrado' },
  mosaic: { name: 'Nome', layout: 'Formato', cameraIds: 'Câmeras', cameras: 'Câmeras' },
  policy: { roles: 'Padrões por perfil' },
  event: { status: 'Situação', note: 'Observação', classification: 'Classificação', falseReason: 'Motivo', assignee: 'Responsável' }
};

const valueLabels: Record<string, Record<string, string>> = {
  priority: { critical: 'Crítica', warning: 'Atenção', info: 'Informativa' },
  status: { active: 'Ativo', invited: 'Convidado', disabled: 'Desativado', online: 'Online', offline: 'Offline', error: 'Com erro', draft: 'Rascunho', trial: 'Em avaliação', suspended: 'Suspenso', inactive: 'Inativo', new: 'Nova', acknowledged: 'Em análise', resolved: 'Resolvida' },
  classification: { confirmed: 'Confirmado', false_positive: 'Falso positivo', test: 'Teste' },
  visibility: { private: 'Privado', public: 'Público' }
};
const sensitivityLabels = ['', 'Muito baixa', 'Baixa', 'Média', 'Alta', 'Muito alta'];
const DAY = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Texto de um valor para o "antes e depois". `resolve` troca ids por nomes (câmera, grupo, usuário…). */
export function formatValue(key: string, value: unknown, resolve?: (key: string, id: string) => string | undefined): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (key === 'sensitivity' && typeof value === 'number') return sensitivityLabels[value] ?? String(value);
  if (key === 'windows' || key === 'businessHours' || key === 'schedule') {
    const list = value as Array<{ days?: number[]; from: string; to: string }>;
    if (!Array.isArray(list) || !list.length) return 'Sempre';
    return list.map(w => `${w.days && w.days.length && w.days.length < 7 ? w.days.map(d => DAY[d]).join(', ') + ' ' : ''}${w.from} → ${w.to}`).join('; ');
  }
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (typeof value === 'number') return value.toLocaleString('pt-BR');
  if (typeof value === 'string') {
    if (value.startsWith('data:')) return '(imagem)';
    const named = resolve?.(key, value);
    if (named) return named;
    const label = valueLabels[key]?.[value];
    return label ?? (value.length > 120 ? value.slice(0, 117) + '…' : value);
  }
  if (Array.isArray(value)) {
    if (!value.length) return 'Nenhum';
    if (value.every(v => typeof v === 'string')) {
      const names = (value as string[]).map(v => resolve?.(key, v) ?? v);
      const text = names.join(', ');
      return text.length > 120 ? `${names.length} itens` : text;
    }
    return `${value.length} ${value.length === 1 ? 'item' : 'itens'}`;
  }
  const json = JSON.stringify(value, (_k, v) => (typeof v === 'string' && v.startsWith('data:') ? '(imagem)' : v));
  return json.length > 120 ? json.slice(0, 117) + '…' : json;
}

/**
 * O que mudou entre dois registros, só nos campos com rótulo. Senhas e tokens nunca estão nos registros
 * (ficam fora das coleções), então nunca entram aqui.
 */
export function diffRecords(kind: AuditObjectKind, before: object, after: object, resolve?: (key: string, id: string) => string | undefined): AuditChange[] {
  const labels = fieldLabels[kind];
  if (!labels) return [];
  const a = before as Record<string, unknown>, b = after as Record<string, unknown>;
  const out: AuditChange[] = [];
  for (const [key, field] of Object.entries(labels)) {
    if (JSON.stringify(a[key] ?? null) === JSON.stringify(b[key] ?? null)) continue;
    if (key === 'permissions' && (Array.isArray(a[key]) || Array.isArray(b[key]))) {
      const was = new Set((a[key] as string[] | null) ?? []), now = new Set((b[key] as string[] | null) ?? []);
      const added = [...now].filter(x => !was.has(x)), removed = [...was].filter(x => !now.has(x));
      const name = (id: string) => resolve?.('permission', id) ?? id;
      out.push({ field, key, before: removed.length ? removed.map(name).join(', ') : a[key] === null ? 'As do perfil' : null, after: added.length ? added.map(name).join(', ') : b[key] === null ? 'As do perfil' : null });
      continue;
    }
    // Campos com partes (respostas, regras de acesso): mostra só as partes que mudaram.
    const av = a[key], bv = b[key];
    if (av && bv && typeof av === 'object' && typeof bv === 'object' && !Array.isArray(av) && !Array.isArray(bv)) {
      const sub = new Set([...Object.keys(av), ...Object.keys(bv)]);
      for (const k of sub) {
        const x = (av as Record<string, unknown>)[k], y = (bv as Record<string, unknown>)[k];
        if (JSON.stringify(x ?? null) === JSON.stringify(y ?? null)) continue;
        out.push({ field: `${field} · ${subLabel(k)}`, key, before: formatValue(k, x, resolve), after: formatValue(k, y, resolve) });
      }
      continue;
    }
    out.push({ field, key, before: formatValue(key, av, resolve), after: formatValue(key, bv, resolve) });
  }
  return out;
}

const subLabels: Record<string, string> = {
  alert: 'aviso na tela', markRecording: 'marcar gravação', autoClip: 'corte automático', actionId: 'botão de ação', central: 'central',
  groupIds: 'grupos', userIds: 'pessoas', channels: 'canais', mfa: 'autenticador', mfaEnabled: 'autenticador ativo', maxSessions: 'sessões simultâneas',
  lockAfter: 'travar após', idleMinutes: 'minutos parado', ipAllow: 'IPs permitidos', validUntil: 'válido até', appAccess: 'acesso pelo app', logPages: 'páginas visitadas',
  schedule: 'horários', downloadsPerHour: 'downloads por hora', camerasPer10Min: 'câmeras em 10 min', requestHours: 'prazo dos pedidos (h)',
  centralId: 'central', account: 'conta', partition: 'partição', maxHours: 'horas por corte', maxDays: 'validade máxima', blockId: 'bloco', number: 'número'
};
const subLabel = (k: string) => subLabels[k] ?? k;

// ---------- Filtros e resumo ----------

export type PeriodPreset = 'today' | '7d' | '30d' | 'custom';
export const periodPresets: Array<{ id: PeriodPreset; label: string }> = [
  { id: 'today', label: 'Hoje' }, { id: '7d', label: '7 dias' }, { id: '30d', label: '30 dias' }, { id: 'custom', label: 'Escolher datas' }
];

/** Primeiro e último dia (AAAA-MM-DD) de um período rápido. */
export function periodRange(preset: PeriodPreset, today: string, custom?: { from: string; to: string }): { from: string; to: string } {
  const back = (days: number) => new Date(Date.parse(today + 'T12:00:00Z') - days * 86_400_000).toISOString().slice(0, 10);
  if (preset === 'today') return { from: today, to: today };
  if (preset === '7d') return { from: back(6), to: today };
  if (preset === '30d') return { from: back(29), to: today };
  return custom ?? { from: back(6), to: today };
}

/** Dia (AAAA-MM-DD) no horário de Brasília. */
export const brDayOf = (iso: string) => new Date(Date.parse(iso) - 3 * 3600_000).toISOString().slice(0, 10);

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface AuditFilter {
  q?: string;
  from?: string | null;
  to?: string | null;
  companyId?: string | null;
  categories?: AuditCategory[];
  actorId?: string | null;
  /** Objeto: registros do objeto ou de vídeo dele (câmera). */
  targetId?: string | null;
  sessionId?: string | null;
  result?: AuditEntry['result'] | null;
}

export function filterAudit(entries: AuditEntry[], f: AuditFilter): AuditEntry[] {
  const q = f.q ? fold(f.q.trim()) : '';
  return entries.filter(e => {
    if (f.from && brDayOf(e.at) < f.from) return false;
    if (f.to && brDayOf(e.at) > f.to) return false;
    if (f.companyId && e.companyId !== f.companyId && e.actorCompanyId !== f.companyId) return false;
    if (f.categories?.length && !f.categories.includes(e.category)) return false;
    if (f.actorId && e.actorId !== f.actorId) return false;
    if (f.targetId && e.targetId !== f.targetId && e.video?.cameraId !== f.targetId) return false;
    if (f.sessionId && e.origin.sessionId !== f.sessionId) return false;
    if (f.result && e.result !== f.result) return false;
    if (q) {
      const hay = fold([e.actorName, e.targetName, e.text, e.origin.ip, e.origin.city, actionLabel(e.action), e.reason, String(e.seq)].join(' '));
      if (!q.split(/\s+/).every(part => hay.includes(part))) return false;
    }
    return true;
  }).sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.seq - a.seq);
}

/** Sugestões da busca única: pessoas, objetos (câmeras, regras…) e endereços IP que aparecem no registro. */
export function auditSuggestions(entries: AuditEntry[], q: string, limit = 8): Array<{ kind: 'person' | 'object' | 'ip'; id: string; label: string; hint: string }> {
  const term = fold(q.trim());
  if (term.length < 2) return [];
  const seen = new Map<string, { kind: 'person' | 'object' | 'ip'; id: string; label: string; hint: string }>();
  for (const e of entries) {
    if (fold(e.actorName).includes(term) && !seen.has('p' + e.actorId)) seen.set('p' + e.actorId, { kind: 'person', id: e.actorId, label: e.actorName, hint: e.actorRole });
    if (e.targetName && e.targetKind && fold(e.targetName).includes(term) && !seen.has('o' + e.targetId)) seen.set('o' + e.targetId, { kind: 'object', id: e.targetId, label: e.targetName, hint: objectNouns[e.targetKind].noun });
    if (e.origin.ip !== '—' && e.origin.ip.includes(term) && !seen.has('i' + e.origin.ip)) seen.set('i' + e.origin.ip, { kind: 'ip', id: e.origin.ip, label: e.origin.ip, hint: e.origin.city || 'endereço' });
    if (seen.size >= limit * 3) break;
  }
  const order = { person: 0, object: 1, ip: 2 };
  return [...seen.values()].sort((a, b) => order[a.kind] - order[b.kind]).slice(0, limit);
}

/** Números do topo da tela: vídeo, downloads, alterações (do dia) e avisos de segurança abertos. */
export function summarizeDay(entries: AuditEntry[], day: string, openAlerts: number) {
  const today = entries.filter(e => brDayOf(e.at) === day);
  const video = today.filter(e => e.category === 'video');
  const downloads = today.filter(e => e.category === 'download');
  return {
    videos: video.length,
    videoPeople: new Set(video.map(e => e.actorId)).size,
    downloads: downloads.filter(e => e.action !== 'file.link').length,
    shares: downloads.filter(e => e.action === 'file.link').length,
    changes: today.filter(e => e.category === 'change').length,
    anomalies: openAlerts
  };
}

/** Duração assistida em texto: "4 min", "1 h 05 min". */
export function watchedText(seconds: number) {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} s`;
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

// ---------- Exportação ----------

/** Protege contra fórmula na planilha (=, +, -, @ no começo) e põe entre aspas. */
const cell = (v: string | number | null | undefined) => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};

/** CSV (separado por ponto e vírgula, como o Excel em português abre). */
export function auditCsv(entries: AuditEntry[], fmt: (iso: string) => string): string {
  const head = ['Nº', 'Quando', 'Quem', 'Perfil', 'Pelo suporte', 'Categoria', 'Ação', 'O quê', 'Objeto', 'Mudanças', 'IP', 'Cidade aprox.', 'Aparelho', 'Resultado', 'Resumo'];
  const rows = entries.map(e => [
    e.seq, fmt(e.at), e.actorName, e.actorRole, e.viaSupport?.name ?? '', categoryLabel(e.category), actionLabel(e.action), e.text, e.targetName,
    e.changes.map(c => `${c.field}: ${c.before ?? '—'} → ${c.after ?? '—'}`).join(' | '), e.origin.ip, e.origin.city, e.origin.device,
    e.result === 'ok' ? 'ok' : e.result === 'denied' ? 'negado' : 'falhou', e.hash
  ].map(cell).join(';'));
  return '﻿' + [head.map(cell).join(';'), ...rows].join('\r\n');
}

// ---------- Acesso fora do padrão ----------

/** Padrão da NUVMI (a empresa pode mudar em "Minha empresa"). */
export const DEFAULT_SUPERVISION: SupervisionLimits = { downloadsPerHour: 20, camerasPer10Min: 30, requestHours: 6 };
export const supervisionOf = (limits: SupervisionLimits | null | undefined): SupervisionLimits => ({ ...DEFAULT_SUPERVISION, ...(limits ?? {}) });

export const securityAlertLabels: Record<string, string> = {
  new_location: 'Login de local novo', failed_logins: 'Senhas erradas', many_downloads: 'Muitos downloads',
  off_hours: 'Fora do horário', double_session: 'Dois lugares ao mesmo tempo', many_cameras: 'Muitas câmeras abertas'
};

const within = (e: AuditEntry, actorId: string, sinceMs: number, nowMs: number) => e.actorId === actorId && Date.parse(e.at) >= sinceMs && Date.parse(e.at) <= nowMs;

/** Cortes e downloads da pessoa na última hora (gerar e baixar contam). */
export function downloadsLastHour(entries: AuditEntry[], actorId: string, nowIso: string) {
  const now = Date.parse(nowIso);
  return entries.filter(e => within(e, actorId, now - 3600_000, now) && ['clip.create', 'clip.download', 'timelapse.create', 'timelapse.download'].includes(e.action)).length;
}

/** Câmeras diferentes abertas pela pessoa nos últimos 10 minutos. */
export function camerasLast10Min(entries: AuditEntry[], actorId: string, nowIso: string) {
  const now = Date.parse(nowIso);
  return new Set(entries.filter(e => e.video && e.actorId === actorId && Date.parse(e.video.end) >= now - 600_000).map(e => e.video!.cameraId)).size;
}

/** Endereço nunca usado pela pessoa num login que deu certo. */
export const isNewLocation = (entries: AuditEntry[], actorId: string, ip: string) =>
  !entries.some(e => e.actorId === actorId && e.action === 'auth.login' && e.result === 'ok' && e.origin.ip === ip);

/** Está fora dos horários permitidos do usuário? Lista vazia = qualquer horário. */
export function outsideSchedule(schedule: AccessWindow[], nowIso: string) {
  if (!schedule.length) return false;
  const local = new Date(Date.parse(nowIso) - 3 * 3600_000);
  const day = local.getUTCDay(), hhmm = local.toISOString().slice(11, 16);
  const yesterday = (day + 6) % 7;
  return !schedule.some(w => {
    if (w.from <= w.to) return w.days.includes(day) && hhmm >= w.from && hhmm < w.to;
    return (w.days.includes(day) && hhmm >= w.from) || (w.days.includes(yesterday) && hhmm < w.to);
  });
}
