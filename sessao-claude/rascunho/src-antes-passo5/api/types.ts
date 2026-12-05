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
  /** Como a ocorrência foi classificada ao resolver. */
  classification?: EventClassification;
  /** Motivo do falso positivo (sombra, animal, chuva, reflexo, outro). */
  falseReason?: string;
  /** Envio à central de monitoramento. */
  dispatch?: CentralDispatch;
  /** Corte gerado a partir desta ocorrência. */
  clipId?: string;
}

/** Linha do histórico de um registro (eventos, modelos). */
export interface HistoryEntry { label: string; date: string; text: string }

/** Área monitorada, em porcentagem da imagem. */
export interface Zone { left: number; top: number; width: number; height: number }

export interface FacialPerson { id: string; name: string; reference: string; category: string; notes: string }

export interface Mosaic { id: string; name: string; layout: number; cameras: string[]; favorite: boolean }

/** Canto da imagem (marca e data e hora no timelapse). */
export type Corner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

/** Por onde um aviso chega. "central" = central de monitoramento do parceiro. */
export type AlertChannel = 'screen' | 'sound' | 'push' | 'email' | 'whatsapp' | 'telegram' | 'central';

/** Desenho da regra sobre a imagem, em frações de 0 a 1 (x, y). */
export type RuleShape =
  | { kind: 'polygon'; points: Array<[number, number]> }
  | { kind: 'line'; a: [number, number]; b: [number, number]; direction: 'ab' | 'ba' | 'both' };

export type RuleTrigger = 'enter' | 'leave' | 'dwell' | 'cross' | 'count';

/**
 * Regra de alarme (antes "perímetro"). Uma câmera pode ter várias. `cameraId` vazio = botão de pânico.
 * Os campos `mode`, `schedule`, `type` e `zone` continuam preenchidos para as telas e integrações antigas.
 */
export interface Perimeter {
  id: string;
  name: string;
  cameraId: string;
  /** Empresa dona da regra (a da câmera; no botão de pânico, escolhida no cadastro). */
  companyId: string | null;
  mode: 'alarm' | 'record' | string;
  schedule: string;
  active: boolean;
  type: 'person' | 'vehicle' | 'object' | string;
  zone?: Zone | null;
  /** Regra comum (com câmera) ou botão de pânico (app, botão físico ou API; sempre crítica). */
  kind: 'detection' | 'panic';
  priority: Severity;
  shape: RuleShape | null;
  /** Objetos que disparam (ids de ruleObjects em src/lib/alarmRules.ts). */
  objects: string[];
  trigger: RuleTrigger;
  /** Segundos na área (gatilho "permanecer"). */
  dwellSeconds: number;
  /** 1 (pouco sensível) a 5 (muito sensível). */
  sensitivity: number;
  /** Confiança mínima, 0 a 100. */
  minConfidence: number;
  /** Quando a regra vale. Vazio = sempre. Início maior que o fim = atravessa a meia-noite. */
  windows: TimeWindow[];
  /** Só fora do horário comercial da empresa (soma às janelas). */
  outsideBusinessHours: boolean;
  notify: { groupIds: string[]; userIds: string[]; channels: AlertChannel[] };
  responses: {
    alert: boolean;
    markRecording: boolean;
    /** Corte automático de 30 s antes a 30 s depois (Passo 2). */
    autoClip: boolean;
    /** Botão de ação da câmera acionado no disparo (Passo 1). */
    actionId: string | null;
    /** Envio à central de monitoramento da empresa. */
    central: { zone: string; partition: string; onlyAfterConfirm: boolean } | null;
  };
}

/** Classificação da ocorrência ao resolver. */
export type EventClassification = 'confirmed' | 'false_positive' | 'test';

/** Envio de uma ocorrência à central de monitoramento. */
export interface CentralDispatch {
  centralId: string;
  status: 'waiting' | 'sent' | 'received' | 'failed' | 'cancelled';
  history: Array<{ at: string; status: CentralDispatch['status']; text: string }>;
}

/** Central de monitoramento cadastrada no parceiro. O token fica só no servidor. */
export interface MonitoringCentral {
  id: string;
  partnerId: string;
  kind: 'sigma' | 'sigmaweb' | 'moni' | 'vigisoft' | 'contactid';
  name: string;
  host: string;
  port: number | null;
  username: string;
  /** O servidor já tem o token ou a senha (o valor nunca volta). */
  tokenSet: boolean;
  active: boolean;
}

/** Tipos de aviso (linhas da matriz de preferências). */
export type AlertKind = 'critical' | 'warning' | 'watchlist' | 'group' | 'health' | 'files' | 'security' | 'requests';

/** Som de aviso (gerado no navegador, sem arquivo). */
export type AlertSound = 'siren' | 'double' | 'pulse' | 'chime' | 'soft' | 'none';

/** Preferências de aviso de um usuário (id = id do usuário). */
export interface AlertPrefs {
  id: string;
  /** Tipo de aviso × canal. Canal ausente = desligado. */
  matrix: Record<AlertKind, Partial<Record<AlertChannel, boolean>>>;
  /** Unidades das quais recebe avisos compartilhados (vazio = todas). */
  unitIds: string[];
  sounds: Record<Severity, AlertSound>;
  repeatUntilOpened: boolean;
  /** 0 a 100. */
  volume: number;
  /** Horário de silêncio para celular e WhatsApp. As críticas continuam. */
  quiet: { enabled: boolean; from: string; to: string };
  /** "Não perturbe": ISO até quando, 'forever' (até desligar) ou null. */
  dndUntil: string | null;
  /** Resumo de saúde das câmeras a cada X horas. */
  healthDigestHours: 6 | 12 | 24;
}

/** Padrão de avisos por perfil de acesso, definido pelo administrador da empresa (id = id da empresa). */
export interface AlertPolicy {
  id: string;
  roles: Partial<Record<Role, { matrix: AlertPrefs['matrix']; lockCritical: boolean }>>;
}

/** Corte de gravação: cópia de um trecho, com validade, protocolo e registro de quem baixou. */
export interface Clip {
  id: string;
  /** CRT-2026-000142: único por empresa. */
  protocol: string;
  companyId: string | null;
  /** Primeira = câmera principal; as outras são do mesmo ponto. */
  cameraIds: string[];
  name: string;
  /** Início e fim (ISO 8601, horário de Brasília). */
  start: string;
  end: string;
  speed: 'normal' | '2x' | '8x';
  eventId: string | null;
  options: { timestamp: boolean; watermark: boolean };
  status: 'queued' | 'processing' | 'ready' | 'failed' | 'expired';
  progress: number;
  failReason: string | null;
  /** O trecho tem partes sem gravação. */
  gaps: number;
  files: Array<{ cameraId: string; bytes: number; sha256: string }>;
  /** Último dia (AAAA-MM-DD); null = manter. */
  validUntil: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  links: ShareLink[];
  accessLog: Array<{ at: string; who: string; ip: string; kind: 'download' | 'link-open' | 'link-created' | 'link-revoked' | 'extended' }>;
}

/** Link de compartilhamento (polícia, cliente…), sem criar usuário. A senha fica só no servidor. */
export interface ShareLink { id: string; createdAt: string; expiresAt: string; hasPassword: boolean; opens: number; revoked: boolean }

/** Timelapse: horas ou dias de imagem num vídeo curto. */
export interface Timelapse {
  id: string;
  /** TLP-2026-000012 */
  protocol: string;
  companyId: string | null;
  cameraId: string;
  name: string;
  /** Imagens já gravadas ou captura agendada a partir de agora. */
  origin: 'recorded' | 'scheduled';
  start: string;
  end: string;
  /** Só neste horário de cada dia (ex.: obra das 7 h às 18 h). */
  dailyWindow: { from: string; to: string; days: number[] } | null;
  durationSeconds: number;
  fps: number;
  intervalSeconds: number;
  photos: number;
  appearance: { logo: Corner | null; timestamp: Corner | null; effect: 'none' | 'deflicker' | 'dissolve' };
  status: 'scheduled' | 'capturing' | 'generating' | 'ready' | 'failed' | 'expired';
  progress: number;
  failReason: string | null;
  file: { bytes: number; sha256: string } | null;
  validUntil: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  links: ShareLink[];
  accessLog: Clip['accessLog'];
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
  /**
   * Registra também as páginas visitadas (vem desligado). Login, alterações, vídeo, downloads,
   * compartilhamentos e dados sensíveis são SEMPRE registrados, não dá para desligar.
   */
  logPages: boolean;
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
  /** Conta travada por senhas erradas até este momento (ISO); null = livre. */
  lockedUntil: string | null;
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

/** Categoria de um registro de atividade (Passo 4). */
export type AuditCategory = 'video' | 'download' | 'change' | 'security' | 'support' | 'sensitive' | 'navigation';
/** O tipo do objeto a que o registro se refere (para o link "Abrir"). */
export type AuditObjectKind = 'camera' | 'rule' | 'user' | 'group' | 'clip' | 'timelapse' | 'plan' | 'company' | 'partner' | 'request' | 'central' | 'event' | 'session' | 'audit' | 'mosaic' | 'policy' | 'other';
/** Um campo que mudou: rótulo para ler e os valores (texto) de antes e depois. `key` permite desfazer. */
export interface AuditChange { field: string; key?: string; before: string | null; after: string | null }

/**
 * Registro de atividade (quem fez o quê, quando e de onde). Só é acrescentado, nunca editado nem apagado:
 * cada um leva o resumo (hash) do anterior da mesma empresa, formando uma corrente.
 */
export interface AuditEntry {
  id: string;
  /** Número na sequência da empresa (não pula). */
  seq: number;
  /** Data e hora ISO. */
  at: string;
  actorId: string;
  actorName: string;
  /** Perfil de quem fez (rótulo) e empresa (vazio = equipe NUVMI ou parceiro). */
  actorRole: string;
  actorCompanyId: string | null;
  /** Quando foi feito por alguém do suporte "como" este usuário. */
  viaSupport: { id: string; name: string } | null;
  /** Código do catálogo (src/lib/audit.ts), ex.: "rule.update", "video.recording". */
  action: string;
  category: AuditCategory;
  /** Frase completa: "Alterou a regra Jardim lateral". */
  text: string;
  targetId: string;
  targetName: string;
  targetKind: AuditObjectKind | null;
  /** Empresa dona do objeto (escopo de quem pode ver); null = plataforma. */
  companyId: string | null;
  /** Motivo (suporte, pedido de acesso) ou detalhe curto. */
  reason: string;
  changes: AuditChange[];
  /** Exclusões: cópia do que foi apagado (JSON), sem segredos. */
  snapshot: string | null;
  /** Vídeo assistido: uma sessão de visualização vira um registro. */
  video: { cameraId: string; mode: 'live' | 'recording'; start: string; end: string; watchedSeconds: number } | null;
  /** Dados sensíveis exportados: quantidade de linhas. */
  rows: number | null;
  origin: { ip: string; city: string; device: string; app: 'web' | 'android' | 'ios' | 'api'; sessionId: string };
  result: 'ok' | 'denied' | 'failed';
  prevHash: string;
  hash: string;
}

/** Acesso fora do padrão, avisado ao administrador. */
export type SecurityAlertKind = 'new_location' | 'failed_logins' | 'many_downloads' | 'off_hours' | 'double_session' | 'many_cameras';
export interface SecurityAlert {
  id: string;
  userId: string;
  userName: string;
  companyId: string | null;
  at: string;
  kind: SecurityAlertKind;
  /** Frase curta: "Login de um endereço novo (198.51.100.7, São Paulo)". */
  text: string;
  entryIds: string[];
  status: 'open' | 'seen' | 'resolved';
  resolvedBy: string | null;
  resolvedAt: string | null;
  note: string;
}

/** O que dá para ver de uma câmera num pedido de acesso. */
export type AccessMode = 'live' | 'recording' | 'download';
export type AccessRequestKind = 'camera' | 'permission' | 'account';
export type AccessRequestStatus = 'pending' | 'approved' | 'rejected' | 'expired' | 'revoked';

/** Pedido de acesso (Passo 4): câmeras de outra empresa, permissão extra ou conta nova. */
export interface AccessRequest {
  id: string;
  /** SOL-AAAA-NNNN */
  number: string;
  kind: AccessRequestKind;
  requester: { userId: string | null; name: string; organization: string; verified: boolean; email: string; phone: string };
  /** Empresa que decide (dona das câmeras ou da equipe). */
  companyId: string;
  cameraIds: string[];
  wants: AccessMode[];
  /** Período da gravação pedida (ISO). */
  period: { start: string; end: string } | null;
  /** Permissão pedida (ex.: "recordings.export"). */
  permission: string | null;
  /** Conta nova: unidade e papel informados ("síndica do Bloco B"). */
  account: { unitId: string | null; role: string } | null;
  reason: string;
  attachments: Array<{ name: string; bytes: number }>;
  /** Prazo de acesso desejado (horas); null = não informou. */
  desiredHours: number | null;
  status: AccessRequestStatus;
  createdAt: string;
  /** Sem resposta até aqui, o pedido expira. */
  expiresAt: string;
  seenAt: string | null;
  decision: {
    byId: string; byName: string; at: string; note: string;
    /** "access" = liberou as câmeras; "clip" = mandou só um corte; "reject" = recusou. */
    outcome: 'access' | 'clip' | 'reject';
    granted: AccessMode[];
    /** Fim do acesso liberado (ISO); null = até revogar. */
    accessUntil: string | null;
    clipId: string | null;
    /** Conta nova: perfil e grupo escolhidos ao aprovar. */
    role: string | null;
    groupId: string | null;
  } | null;
  revoked: { byId: string; byName: string; at: string } | null;
}

/** Limites de "acesso fora do padrão" e prazo dos pedidos (por empresa; null = padrão da NUVMI). */
export interface SupervisionLimits {
  /** Cortes e downloads por pessoa em 1 hora. */
  downloadsPerHour: number;
  /** Câmeras diferentes abertas por pessoa em 10 minutos. */
  camerasPer10Min: number;
  /** Horas até um pedido sem resposta expirar. */
  requestHours: number;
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
  /** Central de monitoramento que atende a empresa (conta e partição padrão); null = nenhuma. */
  monitoring: { centralId: string; account: string; partition: string } | null;
  /** Horário comercial (para regras "fora do horário comercial"). */
  businessHours: TimeWindow[];
  /** Código que a pessoa informa ao pedir uma conta nova pela tela de login. */
  accessCode: string;
  /** Limites de acesso fora do padrão e prazo dos pedidos; null = padrão da NUVMI. */
  supervision: SupervisionLimits | null;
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
  /** Cortes e timelapses: duração máxima de um corte (horas) e maior validade (dias; null = pode manter). */
  clips: { maxHours: number; maxDays: number | null };
  /** Por quantos dias o registro de atividades fica disponível na tela (depois vai para o arquivo frio). */
  auditDays: number;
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
  clips: Clip[];
  timelapses: Timelapse[];
  alertPrefs: AlertPrefs[];
  alertPolicies: AlertPolicy[];
  centrals: MonitoringCentral[];
  securityAlerts: SecurityAlert[];
  accessRequests: AccessRequest[];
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
    /** Registra também as páginas visitadas (a tela avisa o servidor a cada troca de página). */
    logPages?: boolean;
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
