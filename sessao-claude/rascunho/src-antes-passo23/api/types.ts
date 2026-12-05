// Formato dos dados que as telas usam.
// O servidor real pode responder em outro formato: a conversão fica em src/api/http.ts (funções "fromServer"/"toServer"),
// para que as telas não precisem mudar.

export type CameraStatus = 'online' | 'offline' | 'error' | 'draft';

/** Como o vídeo chega à NUVMI. Senhas e códigos nunca vêm do servidor: só `…Set: true`. */
export type CameraConnection =
  | { type: 'rtsp'; host: string; port: number; channel: number; username: string; passwordSet: boolean; mainPath: string; subPath: string }
  | { type: 'p2p'; vendor: string; accountKeyId: string; serial: string; verificationSet: boolean }
  | { type: 'onvif'; host: string; port: number; username: string; passwordSet: boolean }
  | { type: 'push'; protocol: 'rtmp' | 'ftp' };
export type ConnectionType = CameraConnection['type'];

/** Faixa de horário em dias da semana (0 = domingo). */
export interface TimeWindow { days: number[]; from: string; to: string }

/** Algoritmos que a câmera pode receber (cobrados por câmera). */
export type CameraAlgorithmKey = 'plates' | 'facial' | 'objects' | 'perimeter' | 'loss';
export interface CameraAlgorithm {
  key: CameraAlgorithmKey;
  enabled: boolean;
  /** Onde roda: na própria câmera, recebido por FTP, ou na nuvem NUVMI. */
  source: 'camera' | 'ftp' | 'cloud';
  recordsDays: number;
  imagesDays: number;
  /** Placas: sentido ou faixa monitorada. */
  lane?: string;
  /** Saúde: avisar se ficar sem capturas por X minutos dentro da agenda. 0 = não avisar. */
  health: { noCaptureMinutes: number; schedule: TimeWindow[] };
}

/** Botão de ação na câmera (abrir portão, acionar sirene…). Cabeçalhos com valor ficam só no servidor. */
export interface CameraAction {
  id: string;
  name: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  /** Nomes dos cabeçalhos guardados (os valores nunca voltam do servidor). */
  headerNames: string[];
  body: string;
}

/** Credenciais da câmera: só são enviadas ao salvar e só voltam por "Mostrar" (com permissão e registro). */
export interface CameraSecrets {
  password?: string;
  verificationCode?: string;
  /** Valores dos cabeçalhos dos botões de ação: { [actionId]: { [nome]: valor } }. */
  actionHeaders?: Record<string, Record<string, string>>;
}

/** Resultado de "Testar conexão". */
export interface ConnectionTest {
  ok: boolean;
  message: string;
  codec?: string;
  resolution?: string;
  fps?: number;
  bitrateKbps?: number;
  latencyMs?: number;
  /** Servidor de vídeo escolhido automaticamente (menos ocupado e mais próximo). */
  server?: { id: string; name: string; region: string };
}

/** Página de saúde da câmera. */
export interface CameraHealth {
  /** Disponibilidade dos últimos 30 dias (0 a 100), do mais antigo ao de hoje. */
  uptime: number[];
  drops: Array<{ at: string; kind: 'lost' | 'restored' | 'password' | 'restart'; minutes: number | null; by?: string }>;
  algorithms: Array<{ key: CameraAlgorithmKey; state: 'receiving' | 'silent' | 'off'; lastCaptureAt: string | null }>;
  signal: { codec: string; resolution: string; fps: number; bitrateKbps: number; latencyMs: number; monthlyGb: number };
  /** IPs que o cliente precisa liberar no firewall. */
  firewall: string[];
}

export interface Camera {
  id: string;
  name: string;
  /** Nome da unidade, como aparece nas telas. */
  unit: string;
  /** Empresa dona da câmera e unidade dentro dela. */
  companyId?: string | null;
  unitId?: string | null;
  location: string;
  status: CameraStatus;
  /** Cena ilustrativa (0 a 3) usada só nos dados de exemplo. */
  scene: number;
  ip: string;
  model: string;
  resolution: string;
  /** Dias de gravação guardados (espelha recordingConfig, para as telas antigas). */
  retention: number;
  /** Gravação ligada (recordingConfig.mode diferente de 'off'). */
  recording: boolean;
  lat: number;
  lng: number;
  /** O que a câmera envia: vídeo contínuo, só capturas (placas por FTP) ou os dois. */
  mode: 'video' | 'captures' | 'both';
  reference: string;
  serial: string;
  notes: string;
  manufacturer: string;
  timezone: string;
  audio: boolean;
  ptz: boolean;
  alarm: boolean;
  connection: CameraConnection;
  /** Avançado: endereço na rede local e link personalizado. */
  lan: { host: string; port: number | null; customUrl: string };
  /** Qualidade do ao vivo: fluxo principal ou secundário (mais leve). */
  liveQuality: 'main' | 'sub';
  /** Servidor de vídeo escolhido pelo sistema (null = ainda não escolhido, rascunho). */
  videoServer: { id: string; name: string; region: string } | null;
  recordingConfig: { mode: 'continuous' | 'event' | 'off'; quality: 'main' | 'sub'; schedule: TimeWindow[] };
  algorithms: CameraAlgorithm[];
  address: { cep: string; city: string; district: string; street: string; number: string; heading: number | null };
  /** Região ou município e ponto de câmeras (várias câmeras do mesmo local). */
  region: string;
  point: string;
  /** Entra no mosaico padrão da empresa. */
  defaultMosaic: boolean;
  actions: CameraAction[];
  /** Envio a sistemas públicos conveniados: { [idDoSistema]: ligado }. */
  publicSystems: Record<string, boolean>;
  /** Data de cadastro (AAAA-MM-DD). */
  createdAt: string;
}

export type EventType = 'person' | 'face' | 'plate' | 'vehicle' | 'object' | 'loss';
export type Severity = 'critical' | 'warning' | 'info';
export type EventStatus = 'new' | 'reviewing' | 'resolved';

export interface VmsEvent {
  id: string;
  type: EventType;
  title: string;
  cameraId: string;
  /** HH:MM */
  time: string;
  /** AAAA-MM-DD */
  date: string;
  confidence: number;
  severity: Severity;
  status: EventStatus;
  description: string;
  area?: string;
  plate?: string;
  person?: string;
  note?: string;
  /** Perímetro que gerou o evento, quando houver. */
  perimeterId?: string;
  history?: HistoryEntry[];
}

/** Linha do histórico de um registro (eventos, modelos). */
export interface HistoryEntry { label: string; date: string; text: string }

/** Área monitorada, em porcentagem da imagem. */
export interface Zone { left: number; top: number; width: number; height: number }

export interface FacialPerson { id: string; name: string; reference: string; category: string; notes: string }

export interface Mosaic { id: string; name: string; layout: number; cameras: string[]; favorite: boolean }

export interface Perimeter {
  id: string;
  name: string;
  cameraId: string;
  mode: 'alarm' | 'record' | string;
  schedule: string;
  active: boolean;
  type: 'person' | 'vehicle' | 'object' | string;
  zone?: Zone | null;
}

/**
 * Perfil de acesso: o modelo de permissões do usuário (veja src/lib/permissions.ts).
 * É separado do papel na hierarquia (UserTier).
 */
export type Role = 'admin' | 'coordinator' | 'operator' | 'viewer' | 'resident' | 'technician';

/** Papel na hierarquia: a quem o usuário pertence e responde. */
export type UserTier = 'plataforma' | 'revenda' | 'gerente' | 'coordenador' | 'operador' | 'residencial';

/** Política de login. Na empresa vale como padrão; no usuário, `null` = seguir o padrão da empresa. */
export interface SecurityPolicy {
  /** "required": todos precisam ativar; "optional": só quem quiser. */
  mfa: 'required' | 'optional';
  /** Sessões abertas ao mesmo tempo (0 = sem limite). */
  maxSessions: number;
  /** Tentativas de senha erradas até bloquear (0 = não bloqueia). */
  lockAfter: number;
  /** Minutos sem uso até encerrar a sessão. */
  idleMinutes: number;
}

/** Horário em que o acesso é permitido. Dias: 0 = domingo … 6 = sábado. */
export interface AccessWindow { days: number[]; from: string; to: string }

export interface UserAccess {
  /** `null` = segue a política da empresa. */
  mfa: SecurityPolicy['mfa'] | null;
  /** O usuário já ativou o aplicativo autenticador. */
  mfaEnabled: boolean;
  maxSessions: number | null;
  lockAfter: number | null;
  idleMinutes: number | null;
  /** Endereços IP permitidos (vazio = qualquer um). */
  ipAllow: string[];
  /** Último dia em que o acesso vale (AAAA-MM-DD), ou null. */
  validUntil: string | null;
  /** Pode entrar pelo aplicativo do celular. */
  appAccess: boolean;
  /** Registra as ações do usuário no histórico. */
  logs: boolean;
  /** Vazio = qualquer horário. */
  schedule: AccessWindow[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  tier: UserTier;
  /** Perfil de acesso (modelo de permissões). */
  role: Role | string;
  /** Empresa a que pertence (gerente, coordenador, operador, residencial). */
  companyId: string | null;
  /** Revenda a que pertence (usuários da revenda). */
  resellerId: string | null;
  /** Unidade da empresa; vazio = todas. */
  unitId: string | null;
  coordinatorId: string | null;
  managerId: string | null;
  status: 'active' | 'invited' | 'disabled' | string;
  lastAccess: string;
  previousStatus?: string;
  notifications: { email: boolean; sms: boolean; whatsapp: boolean; telegram: boolean };
  /** Permissões escolhidas à mão; `null` = as do perfil de acesso. */
  permissions: string[] | null;
  access: UserAccess;
  /** Texto antigo de unidade, mantido para telas que ainda mostram o nome. */
  unit: string;
  /**
   * Usuário de segurança pública (polícia, guarda, órgão público). Libera as permissões restritas
   * (ex.: alertas de placas com restrição). Só a equipe NUVMI marca ou desmarca.
   */
  publicSecurity: boolean;
  /** Morador: bloco e apartamento no condomínio (Company.housing). */
  apartment: { blockId: string; number: string } | null;
}

/** Como os blocos e apartamentos do condomínio foram gerados (para gerar de novo). */
export interface HousingConfig {
  /** Nome dos blocos: letras (A, B, C…) ou números (1, 2, 3…). */
  naming: 'letters' | 'numbers';
  /** Primeiro e último bloco (ex.: "A" e "H", ou "1" e "4"). */
  start: string;
  end: string;
  /** Usar o nome do bloco antes do número do apartamento ("A-101"). */
  prefixBlock: boolean;
  floors: number;
  /** Apartamentos por andar (1 a 20). */
  perFloor: number;
}

export interface Block { id: string; name: string; apartments: string[] }

/** Blocos e apartamentos de um condomínio (para moradores, portaria e avisos). */
export interface Housing { config: HousingConfig; blocks: Block[] }

/** Registro de ações sensíveis (entrar como outro usuário). */
export interface AuditEntry {
  id: string;
  /** Data e hora ISO. */
  at: string;
  actorId: string;
  actorName: string;
  action: 'impersonation.start' | 'impersonation.end' | string;
  targetId: string;
  targetName: string;
  reason: string;
}

/** Sessão aberta de um usuário (computador ou aplicativo). */
export interface UserSession {
  id: string;
  userId: string;
  kind: 'web' | 'app';
  ip: string;
  device: string;
  startedAt: string;
  lastActivity: string;
}

/** Marca própria (revenda ou empresa): aparece no login, nas capturas e no termo de uso. */
export interface Brand {
  /** Imagem em data URL (dados de exemplo) ou endereço vindo do servidor. */
  logo: string;
  color: string;
  /** Texto gravado sobre as capturas. Variáveis: {id}, {nome}, {email}, {data}. */
  watermark: string;
  /** Qual termo de uso o usuário aceita: só o da NUVMI, só o próprio ou os dois. */
  terms: 'system' | 'own' | 'both';
  termsText: string;
}

export type CompanyType = 'empresa' | 'condominio' | 'grupo' | 'residencial';

export interface Unit { id: string; name: string }

export interface Company {
  id: string;
  name: string;
  legalName: string;
  type: CompanyType;
  /** CPF ou CNPJ. */
  document: string;
  contact: string;
  email: string;
  phone: string;
  city: string;
  address: string;
  /** Parceiro comercial (revenda); null = cliente direto da NUVMI. */
  resellerId: string | null;
  /** Parceiro que instala e mantém as câmeras; null = nenhum. Pode ser o mesmo da revenda. */
  integratorId: string | null;
  planId: string | null;
  status: 'active' | 'trial' | 'suspended' | 'inactive' | string;
  previousStatus?: string;
  /** AAAA-MM-DD */
  since: string;
  units: Unit[];
  security: SecurityPolicy;
  /** Marca própria; vazia = usa a da revenda. */
  brand: Brand | null;
  /** Blocos e apartamentos (condomínio ou residencial); null = não usa. */
  housing: Housing | null;
}

/** O que o parceiro faz: vende a plataforma, instala e mantém as câmeras, ou os dois. */
export type PartnerKind = 'revenda' | 'integrador' | 'revenda-integrador';

/** Canal de aviso com conta própria do parceiro (SMS, WhatsApp, Telegram). A chave fica só no servidor. */
export interface PartnerChannel {
  enabled: boolean;
  /** Remetente que o cliente vê: número, nome do bot… */
  sender: string;
  /** O servidor já tem a chave da conta do parceiro (o valor nunca vem para a tela). */
  keyConfigured: boolean;
}

export type WebhookEvent = 'event.created' | 'event.updated' | 'camera.offline' | 'camera.online';

export interface Webhook { id: string; name: string; url: string; events: WebhookEvent[]; active: boolean }

/**
 * Parceiro da NUVMI (revenda e/ou integrador). Um cadastro só: o tipo diz o que ele faz.
 * A coleção continua se chamando `resellers` (e o campo `resellerId`) para não mudar a API.
 */
export interface Reseller {
  id: string;
  kind: PartnerKind;
  name: string;
  legalName: string;
  document: string;
  contact: string;
  email: string;
  phone: string;
  city: string;
  status: 'active' | 'inactive' | string;
  previousStatus?: string;
  since: string;
  brand: Brand;
  /** O que o parceiro contratou da NUVMI. */
  limits: { cameras: number; storageTb: number };
  /** Endereço próprio do sistema (ex.: monitoramento.parceiro.test). Vazio = endereço da NUVMI. */
  domain: string;
  /** Links dos aplicativos com a marca do parceiro. Vazio = aplicativos da NUVMI. */
  apps: { ios: string; android: string };
  /** Avisos com contas próprias do parceiro. Desligado = usa as contas da NUVMI. */
  channels: { sms: PartnerChannel; whatsapp: PartnerChannel; telegram: PartnerChannel };
  /** De quanto em quanto tempo avisar sobre câmeras com problema (minutos, 30 a 1440). */
  problemAlertMinutes: number;
  webhooks: Webhook[];
  /** Final do token da API (só os 4 últimos caracteres); vazio = sem token. */
  apiTokenHint: string;
  /** Sistemas públicos com convênio ativo (ids de publicSystemCatalog). */
  publicAgreements: string[];
}

/** Grupo de uma empresa: junta usuários e câmeras. Privado = só os membros veem as câmeras do grupo. */
export interface Group {
  id: string;
  companyId: string;
  name: string;
  description: string;
  visibility: 'private' | 'public';
  /** Membros recebem os alertas das câmeras do grupo. */
  alerts: boolean;
  /** Coordenador responsável (pode editar o grupo). */
  coordinatorId: string | null;
  userIds: string[];
  cameraIds: string[];
}

/** Oportunidade de venda: o parceiro reserva um cliente que está negociando. A NUVMI aprova. */
export interface Opportunity {
  id: string;
  partnerId: string;
  /** CNPJ ou CPF do cliente. */
  document: string;
  name: string;
  city: string;
  cameras: number;
  analytics: AnalyticKey[];
  notes: string;
  status: 'pending' | 'approved' | 'rejected' | 'won' | 'expired' | string;
  /** AAAA-MM-DD */
  createdAt: string;
  /** Até quando a reserva vale (AAAA-MM-DD), depois de aprovada. */
  validUntil: string | null;
  decisionNote?: string;
}

/** Fatura mensal da NUVMI para o parceiro. */
export interface Invoice {
  id: string;
  partnerId: string;
  /** AAAA-MM */
  month: string;
  amount: number;
  cameras: number;
  status: 'paid' | 'open' | 'overdue' | string;
  /** AAAA-MM-DD */
  dueDate: string;
}

/** Analíticos que um plano pode liberar. */
export type AnalyticKey = 'perimeter' | 'facial' | 'plates' | 'objects' | 'loss' | 'phone';

export interface Plan {
  id: string;
  /** null = plano da NUVMI, para clientes diretos. */
  resellerId: string | null;
  name: string;
  description: string;
  monthlyPrice: number;
  maxCameras: number;
  maxUsers: number;
  retentionDays: number;
  analytics: AnalyticKey[];
  active: boolean;
}


export interface Call { id: string; contact: string; number: string; time: string; duration: string; status: 'completed' | 'missed' | string; summary: string; reviewed?: boolean }

export interface Model { id: string; name: string; type: string; version: string; status: 'active' | 'testing' | 'paused' | 'inactive' | string; accuracy: number; updated: string; history?: HistoryEntry[] }

export interface Collections {
  cameras: Camera[];
  events: VmsEvent[];
  facialPeople: FacialPerson[];
  mosaics: Mosaic[];
  perimeters: Perimeter[];
  users: User[];
  companies: Company[];
  resellers: Reseller[];
  groups: Group[];
  opportunities: Opportunity[];
  invoices: Invoice[];
  audit: AuditEntry[];
  plans: Plan[];
  sessions: UserSession[];
  calls: Call[];
  models: Model[];
}

export type CollectionName = keyof Collections;
export type ItemOf<K extends CollectionName> = Collections[K][number];

export interface Settings {
  notifications: boolean;
  email: string;
  smtpHost: string;
  smtpPort: string;
  retention: number;
  twoFactor: boolean;
  phoneAgent: string;
  phoneEnabled: boolean;
  phoneGreeting: string;
  storageThreshold: number;
}

export interface Profile { name: string; email: string; company: string; phone: string }

/** Resumo para os contadores do topo e do menu: pedido pequeno, separado da lista de eventos. */
export interface EventSummary {
  /** Ocorrências que ainda não foram resolvidas. */
  open: number;
  /** Há ocorrência nova, ainda não vista (ponto vermelho do sino). */
  hasNew: boolean;
}

export interface Session {
  user: {
    /** Id do usuário logado (para a regra "ninguém dá mais acesso do que tem"). */
    id?: string;
    name: string;
    email: string;
    role: Role;
    tier?: UserTier;
    /** Dono da plataforma ou revenda: vê o grupo Plataforma do menu. */
    platformAccess?: boolean;
    /** Permissões efetivas de quem está logado; ausente = as do perfil `role`. */
    permissions?: string[];
    companyId?: string | null;
    resellerId?: string | null;
    unitId?: string | null;
    publicSecurity?: boolean;
  };
  token?: string;
  /** Presente quando alguém do suporte entrou como este usuário. */
  impersonator?: { id: string; name: string; reason: string; startedAt: string };
}

/** De onde o player tira o vídeo de uma câmera. */
export type StreamSource =
  | { kind: 'webrtc'; url: string; headers?: Record<string, string> } // WHEP (WebRTC-HTTP Egress Protocol)
  | { kind: 'hls'; url: string; headers?: Record<string, string> }
  | { kind: 'mjpeg'; url: string }
  | { kind: 'file'; url: string } // MP4/WebM direto
  | { kind: 'demo'; scene: number } // imagem ilustrativa dos dados de exemplo
  | { kind: 'unavailable'; reason: string };

export type StreamQuality = 'main' | 'sub';

/** Mensagem do canal em tempo real. */
export type RealtimeMessage =
  | { type: 'event.created'; event: VmsEvent }
  | { type: 'event.updated'; event: VmsEvent }
  | { type: 'camera.status'; cameraId: string; status: CameraStatus }
  | { type: 'invalidate'; collection: CollectionName };
