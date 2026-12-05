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
  /**
   * Textos livres antigos de região e ponto (antes do Passo 9). Ficam só para a passagem dos dados:
   * o ponto de verdade é `pointId` e a região vem do ponto.
   */
  region: string;
  point: string;
  /** Ponto de câmeras (Passo 9): o lugar físico. Sem ponto = aparece em "Câmeras sem ponto". */
  pointId?: string | null;
  /** Sentido de quem passa na frente da câmera (a direção em graus fica em address.heading). */
  sense?: CameraSense | null;
  /** Ajuste fino: a câmera guarda a própria posição em vez da posição do ponto (ex.: mesmo poste, lados diferentes). */
  fineTune?: boolean;
  /** Etiquetas livres ("acesso de veículos", "24 h"). Só agrupam; não mudam quem vê. */
  tags?: string[];
  /** Entra no mosaico padrão da empresa. */
  defaultMosaic: boolean;
  actions: CameraAction[];
  /** Envio a sistemas públicos conveniados: { [idDoSistema]: ligado }. */
  publicSystems: Record<string, boolean>;
  /** Data de cadastro (AAAA-MM-DD). */
  createdAt: string;
  /** Verificações de saúde desligadas nesta câmera (exceção, com motivo). */
  checksOff: CheckOff[];
  /** Quando a foto de referência da cena foi tirada (cadastro ou "Usar como referência"). */
  referenceAt: string | null;
  /** Dias guardados pedidos acima do plano, aguardando aprovação do parceiro (null = nenhum). */
  retentionRequested: number | null;
}

export type CameraSense = 'in' | 'out' | 'both';

/* ---------- Organização das câmeras (Passo 9) ---------- */

export interface PointAddress { cep: string; street: string; number: string; district: string; city: string; uf: string }

/** Ponto de câmeras: o lugar físico (portão, poste, cruzamento) que junta as câmeras do mesmo local. */
export interface CameraPoint {
  id: string;
  companyId: string;
  unitId: string | null;
  name: string;
  address: PointAddress;
  lat: number | null;
  lng: number | null;
  /** Foto do local (opcional; na demo, cena ilustrativa "scene:N"). */
  photoUrl: string | null;
  /** Observação para o técnico ("poste do lado esquerdo do portão"). */
  note: string;
  regionId: string | null;
  tags: string[];
  createdAt: string;
  createdByName: string;
}

/** Região: agrupamento do parceiro (ex.: "Goiânia · Sul"). Não muda quem vê. */
export interface Region {
  id: string;
  resellerId: string | null;
  name: string;
  companyIds: string[];
  pointIds: string[];
  createdAt: string;
}

/* ---------- Integrações (Passo 9) ---------- */

export type HookEvent = 'lista.placa.detectada' | 'lista.pessoa.detectada' | 'regra.disparada' | 'camera.offline' | 'camera.online'
  | 'ocorrencia.confirmada' | 'corte.pronto' | 'solicitacao.criada';

/** Webhook da empresa (Passo 9). O webhook do parceiro (Passo 1) é o tipo `Webhook`. */
export interface CompanyWebhook {
  id: string;
  companyId: string;
  name: string;
  active: boolean;
  /** Pausado sozinho depois de 20 falhas seguidas. */
  pausedByFailure: boolean;
  events: HookEvent[];
  filters: { pointIds: string[]; cameraIds: string[]; listIds: string[]; categories: string[] };
  method: 'POST' | 'PUT';
  url: string;
  /** Cabeçalhos extras: o valor nunca volta do servidor (só os 4 últimos caracteres). */
  headers: Array<{ name: string; valueEnd: string }>;
  format: 'nuvmi_v1' | 'template';
  template: string | null;
  /** Modelo pronto usado na criação. */
  preset: 'n8n' | 'generic' | null;
  /** Segredo da assinatura: só os 4 últimos caracteres. */
  secretEnd: string;
  imagesAsLinks: boolean;
  includeFaces: boolean;
  failures: number;
  lastDeliveryAt: string | null;
  lastStatus: number | null;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface HookDelivery {
  id: string;
  webhookId: string;
  companyId: string;
  /** X-Nuvmi-Event-Id: o mesmo em todas as tentativas do mesmo evento. */
  eventId: string;
  event: HookEvent;
  at: string;
  attempt: number;
  kind: 'event' | 'test' | 'resend';
  status: number | null;
  ms: number | null;
  error: string | null;
  /** Corpo enviado e resposta (guardados por 30 dias). */
  body: string;
  response: string | null;
  /** Próxima tentativa (1 min, 5 min, 30 min, 2 h); null = não tenta mais. */
  nextRetryAt: string | null;
  /** Assinatura enviada (X-Nuvmi-Signature). */
  signature: string;
}

export type ApiScope = 'cameras.read' | 'events.read' | 'plates.read' | 'events.create';

export interface ApiKey {
  id: string;
  companyId: string;
  name: string;
  /** Começo e fim da chave (a chave inteira aparece só uma vez, ao criar). */
  prefix: string;
  end: string;
  scopes: ApiScope[];
  expiresAt: string | null;
  lastUse: { at: string; ip: string } | null;
  revokedAt: string | null;
  createdAt: string;
  createdByName: string;
}

/** Aviso do sistema no sino (ex.: webhook pausado por falhas). */
export interface IntegrationNotice {
  id: string;
  at: string;
  companyId: string;
  webhookId: string | null;
  text: string;
  recipients: string[];
  readBy: string[];
  /** Também foi por e-mail (na demo, simulado). */
  emailed: boolean;
}

/** Criar ou alterar um ponto. */
export interface PointInput {
  companyId: string; unitId: string | null; name: string; address: PointAddress; lat: number | null; lng: number | null;
  photoUrl: string | null; note: string; regionId: string | null; tags: string[];
}
/** Posição própria da câmera: com ajuste fino guarda lat/lng; sem, herda do ponto. Direção 0–359° e sentido. */
export interface CameraPlacement { fineTune: boolean; lat?: number | null; lng?: number | null; heading: number | null; sense: CameraSense | null }
/** Endereço achado pelo CEP ou pela posição do pino. */
export interface GeoAddress { address: PointAddress; lat: number | null; lng: number | null; approximate: boolean }
export interface RegionInput { name: string; companyIds: string[]; pointIds: string[] }

/** Criar ou alterar webhook. Valor de cabeçalho só vai (nunca volta); `keep` mantém o valor guardado. */
export interface WebhookInput {
  companyId?: string | null; name: string; events: HookEvent[]; filters: CompanyWebhook['filters']; method: 'POST' | 'PUT'; url: string;
  headers: Array<{ name: string; value: string; keep?: boolean }>; format: 'nuvmi_v1' | 'template'; template: string | null;
  preset: 'n8n' | 'generic' | null; imagesAsLinks: boolean; includeFaces: boolean;
}
export interface ApiKeyInput { companyId?: string | null; name: string; scopes: ApiScope[]; days: number | null }

/* ---------- Busca avançada e IA (Passo 8) ---------- */

/** O que a busca procura. */
export type SearchTarget = 'vehicle' | 'person' | 'animal' | 'object' | 'scene';
/**
 * O que a IA entendeu do texto (ou da foto). Vocabulário fechado, em src/lib/search.ts:
 * tipos (carro, suv, caminhonete, moto, caminhao, van, onibus, bicicleta; cachorro, gato; portao, luz, objeto_chao, aglomeracao),
 * cores (preto, cinza, grafite, branco, prata, vermelho, azul, verde, amarelo, marrom, bege),
 * estados (parado, andando, aberto, apagada) e detalhes (mochila, bone, capacete, caixa, entregador, bicicleta, calcada, faixa, mudanca, grupo).
 */
export interface SearchUnderstanding {
  target: SearchTarget | null;
  types: string[];
  /** Cor do veículo ou da roupa de cima. */
  colors: string[];
  /** Roupa de baixo (pessoa). */
  bottomColors: string[];
  states: string[];
  details: string[];
  /** Arma, faca, briga: só vale se o administrador ligar (Company.search.sensitive). Resultado sempre "Talvez". */
  sensitive: boolean;
}
/** Período rápido da busca. "retention" = até o fim da guarda do plano. */
export type SearchPeriodPreset = 'last_hour' | 'today' | 'yesterday' | '7d' | 'retention' | 'custom';
/** Parte do dia entendida no texto ("à noite"). */
export type DayPart = 'night' | 'morning' | 'afternoon';
/** Resposta de "entender" o texto: o que a IA entendeu e os filtros que o texto já preenche. */
export interface SearchDescribeResult {
  text: string;
  understood: SearchUnderstanding;
  /** Lugar dito no texto ("na garagem"): câmeras que combinam (null = o texto não disse lugar). */
  place: { word: string; cameraIds: string[] } | null;
  /** Período dito no texto ("ontem"). */
  preset: SearchPeriodPreset | null;
  dayPart: DayPart | null;
  /** O texto não virou nada que a busca entende. */
  empty: boolean;
}
/** Caixa marcada numa imagem: [x, y, largura, altura], de 0 a 1. */
export type BoxRect = [number, number, number, number];
/** Buscar por foto: "Mais como este", foto enviada ou recorte de uma imagem de câmera. Rosto nunca entra aqui. */
export interface PhotoQuery {
  source: 'result' | 'upload' | 'crop';
  /** "Mais como este": o resultado de origem. */
  hitId?: string;
  /** Recorte: câmera e momento da imagem. */
  cameraId?: string;
  at?: string;
  /** Foto enviada (uploadPhoto). Fica guardada só 24 h. */
  uploadId?: string;
  box: BoxRect;
  /** Manter a cor (ligado por padrão para veículos) e mesmo tipo. */
  keepColor: boolean;
  sameType: boolean;
}
export interface DescriptionSearchInput {
  /** Equipe NUVMI e parceiro escolhem a empresa; vazio = todas as câmeras que a pessoa vê. */
  companyId?: string | null;
  text: string;
  /** O que a IA entendeu, já com as pílulas que a pessoa tirou ou trocou. Ignorado na busca por foto. */
  understood: SearchUnderstanding;
  from: string;
  to: string;
  dayPart?: DayPart | null;
  unitIds: string[];
  cameraIds: string[];
  /** Área desenhada no mapa: [lat, lng] dos vértices (só câmeras com localização dentro dela). */
  area?: Array<[number, number]> | null;
  /** true = um resultado por veículo ou pessoa; false = todas as imagens. */
  group: boolean;
  onlyWithPlate: boolean;
  order: 'best' | 'recent';
  photo?: PhotoQuery | null;
  /** Busca de pessoas (pela roupa): motivo pedido na primeira busca da sessão. */
  reason?: string;
  /** Paginação ("carrega mais ao rolar"): posição do próximo bloco e o searchId devolvido no primeiro (não registra de novo). */
  cursor?: number;
  searchId?: string;
}
/** Semelhança em palavras: Muito parecido, Parecido, Talvez. Nunca número técnico. */
export type Likeness = 'high' | 'medium' | 'low';
export interface DescriptionHit {
  /** Id do resultado (grupo ou, em "todas as imagens", grupo#n). */
  id: string;
  groupId: string;
  cameraId: string;
  cameraName: string;
  /** Momento da foto principal (ISO). */
  at: string;
  start: string;
  end: string;
  /** Fotos seguidas do mesmo veículo ou pessoa (1 em "todas as imagens"). */
  photos: number;
  /** Cena ilustrativa (demo) e caixa do objeto. */
  scene: number;
  box: BoxRect;
  target: SearchTarget;
  type: string | null;
  color: string | null;
  bottomColor: string | null;
  details: string[];
  likeness: Likeness;
  /** Por que apareceu: ["tipo SUV", "cor cinza-escuro"]. */
  reasons: string[];
  /** Motivo de ser "Talvez": "noite, imagem escura". */
  caveat: string | null;
  plate: { text: string; full: boolean; situation: VehicleSituation | null; label: string } | null;
  /** Avaliação de quem buscou (👍/👎). */
  rating: { useful: boolean; reason: RatingReason | null } | null;
}
export type RatingReason = 'other_color' | 'other_type' | 'nothing';
export interface DescriptionSearchResult {
  searchId: string;
  understood: SearchUnderstanding;
  /** Na busca por foto: o que a IA viu na caixa. */
  photo: { target: SearchTarget; type: string | null; color: string | null; details: string[]; note: string | null } | null;
  from: string;
  to: string;
  /** Período cortado na guarda do plano. */
  clamped: boolean;
  retentionDays: number;
  /** Total de resultados (veículos/pessoas) e de imagens, e em quantas câmeras. */
  total: number;
  images: number;
  cameras: number;
  hits: DescriptionHit[];
  nextCursor: number | null;
  /** Aviso no lugar da lista: "Na demonstração, experimente uma das sugestões", termos sensíveis desligados… */
  notice: string | null;
}
/** Foto enviada para buscar. Apagada em 24 h; o envio fica no registro de atividades. */
export interface SearchUpload { uploadId: string; name: string; expiresAt: string }
/** "Por onde passou": com placa, vai para a Busca de placas; sem placa, a mesma descrição nas câmeras vizinhas em ±15 min. */
export type SearchTrail = { kind: 'plate'; plate: string } | { kind: 'nearby'; hits: DescriptionHit[]; minutes: number };

/** Busca salva ou recente (a lupa do topo mostra as 5 últimas). */
export interface SearchRecord {
  id: string;
  userId: string;
  companyId: string | null;
  kind: 'description' | 'photo' | 'plates';
  /** "SUV escuro", "Foto: carro prata", "ABC1D23, NUV?M4?". */
  label: string;
  /** Parâmetros para repetir (JSON da busca, sem fotos). */
  params: string;
  at: string;
  saved: boolean;
  name: string;
  /** "Avisar quando aparecer": alerta de Características criado na lista de alerta (Passo 6). */
  watchEntryId: string | null;
}
export interface SaveSearchInput {
  kind: SearchRecord['kind'];
  name: string;
  label: string;
  params: string;
  companyId?: string | null;
  /** Só veículos: cria um alerta de Características com estes dados. */
  notify?: { category: WatchCategory; reason: string; validUntil: string; types: string[]; colors: string[] } | null;
}
/** Avaliação de um resultado (números para a equipe NUVMI medir a qualidade). */
export interface SearchFeedback {
  id: string;
  searchId: string;
  hitId: string;
  companyId: string | null;
  useful: boolean;
  reason: RatingReason | null;
  /** O que foi buscado e o que o resultado era (sem foto). */
  query: string;
  hitText: string;
  byId: string;
  at: string;
}

/** Busca de placas (/ocr-lpr/busca). `?` = um caractere que não se sabe; `*` = o resto. */
export type PlateExcludeGroup = 'residents' | 'providers' | 'fleet';
export type PlateKind = 'mercosul' | 'old' | 'foreign' | 'partial';
export interface PlateSearchQuery {
  companyId?: string | null;
  plates: string[];
  exclude: { plates: string[]; groups: PlateExcludeGroup[] };
  from: string;
  to: string;
  unitIds: string[];
  cameraIds: string[];
  /** Precisa do sentido no cadastro da câmera (Passo 1/9). */
  sense: 'all' | 'in' | 'out';
  vehicle: { types: string[]; colors: string[]; model: string; plateKinds: PlateKind[] };
  /** Leituras parecidas (0↔O↔D, 1↔I, 8↔B, 5↔S, 2↔Z). */
  similar: boolean;
  onlyFull: boolean;
  cursor?: number;
  searchId?: string;
}
export interface PlateSearchRow {
  id: string;
  cameraId: string;
  cameraName: string;
  at: string;
  plate: string;
  /** Posições que combinaram com o que foi pedido (para destacar). */
  matched: number[];
  /** Posições trocadas por leitura parecida. */
  changed: number[];
  /** "Placa pedida", "Pedaço NUV?M4?", "Começa com QWE", "Parecida com ABC1D23". */
  why: string;
  /** "O no lugar de D". */
  whyNote: string | null;
  term: string;
  sense: 'in' | 'out' | null;
  vehicle: { model: string; color: string; type: string };
  confidence: number;
  /** Leitura fraca: botão "Corrigir" (Passo 7). */
  weak: boolean;
  situation: VehicleSituation;
  situationLabel: string;
}
export interface PlateSearchResult {
  searchId: string;
  from: string;
  to: string;
  clamped: boolean;
  retentionDays: number;
  total: number;
  /** Placas diferentes no resultado. */
  plates: number;
  rows: PlateSearchRow[];
  nextCursor: number | null;
  /** Quantas passagens ficaram de fora por "Deixar de fora". */
  excluded: number;
  /** Alguma câmera do filtro tem sentido (entrando/saindo) no cadastro. */
  senseAvailable: boolean;
}

/** Busca de pessoa por foto (rosto): só Administrador ou busca.faces, nos dois casos da seção 6 do Passo 8. */
export type FaceSearchOrigin =
  | { kind: 'watch'; entryId: string }
  | { kind: 'request'; requestId: string; upload: { name: string; bytes: number } };
export interface FaceSearchInput { origin: FaceSearchOrigin; reason: string; companyId?: string | null }
export interface FaceSearch {
  id: string;
  companyId: string;
  origin: { kind: 'watch'; entryId: string; label: string } | { kind: 'request'; requestId: string; label: string };
  reason: string;
  /** Foto enviada apagada em 24 h (na origem "lista", as fotos são as do cadastro). */
  photoExpiresAt: string | null;
  photoDeletedAt: string | null;
  from: string;
  to: string;
  /** Possíveis correspondências: foto da câmera, % de semelhança, onde e quando. Nunca nome, CPF ou endereço. */
  results: Array<{ id: string; cameraId: string; cameraName: string; at: string; scene: number; box: BoxRect; similarity: number }>;
  byId: string;
  byName: string;
  at: string;
}

/** Contagem por câmera (Central de relatórios) e mapa de calor da cena (/cameras/:id, aba Movimento). Só números. */
export type CountObject = 'person' | 'vehicle' | 'bicycle';
export interface SceneCountQuery {
  companyId?: string | null;
  cameraId: string;
  object: CountObject;
  /** Linha de uma regra de alarme da câmera (entrou/saiu); null = câmera inteira. */
  lineId: string | null;
  from: string;
  to: string;
  scale?: ReportScale | 'auto';
  compare?: ReportCompare;
}
export interface SceneCountPoint { start: string; end: string; count: number | null; normal: number | null; entered: number | null; exited: number | null; inProgress: boolean }
export interface SceneCountResult {
  cameraId: string;
  cameraName: string;
  object: CountObject;
  lineId: string | null;
  lineName: string | null;
  from: string;
  to: string;
  scale: ReportScale;
  compare: ReportCompare;
  total: number;
  entered: number | null;
  exited: number | null;
  /** % contra o normal (null sem comparação). */
  deltaVsNormal: number | null;
  busiest: { start: string; end: string; count: number } | null;
  series: SceneCountPoint[];
  /** Linhas de regra de alarme da câmera (para escolher). */
  lines: Array<{ id: string; name: string }>;
  generatedAt: string;
}
export interface SceneHeatQuery { cameraId: string; object: 'person' | 'vehicle'; mode: 'passage' | 'dwell'; from: string; to: string }
export interface SceneHeatResult {
  cameraId: string;
  scene: number;
  object: 'person' | 'vehicle';
  mode: 'passage' | 'dwell';
  from: string;
  to: string;
  cols: number;
  rows: number;
  /** Intensidade de cada célula (0 a 1), linha por linha. */
  cells: number[];
  /** Total de passagens (ou minutos parados) no período. */
  total: number;
  generatedAt: string;
}

/* ---------- Saúde das câmeras e servidores (Passo 5) ---------- */

/** Verificações automáticas de saúde. */
export type HealthCheck = 'no_signal' | 'unstable' | 'not_recording' | 'choppy' | 'covered' | 'moved' | 'blurry' | 'dark' | 'low_fps' | 'clock' | 'ai_stalled' | 'plate_reads';
export type HealthSeverity = 'critical' | 'warning' | 'info';

/** Verificação desligada numa câmera (pede motivo e vai para o registro de atividades). */
export interface CheckOff { check: HealthCheck; reason: string; byId: string; byName: string; at: string }

/** Limites das verificações (por empresa; null = padrão da NUVMI). */
export interface HealthLimits {
  /** Segundos sem resposta para "sem sinal". */
  noSignalSec: number;
  /** Segundos sem arquivo novo, com sinal, para "sem gravar". */
  notRecordingSec: number;
  /** Buracos curtos (menos de 30 s) por hora para "gravação picotada". */
  choppyPerHour: number;
  /** % de diferença da cena para "posição alterada". */
  movedPct: number;
  /** % da imagem escura ou de cor única para "imagem tampada". */
  darkPct: number;
  /** Segundos de diferença do relógio. */
  clockSec: number;
}

/** Problema detectado numa câmera. Aberto enquanto `until` for null. */
export interface CameraProblem {
  id: string;
  cameraId: string;
  companyId: string | null;
  unitId: string | null;
  check: HealthCheck;
  severity: HealthSeverity;
  since: string;
  /** Quando voltou ao normal (null = continua). */
  until: string | null;
  /** Detalhe técnico em uma linha: "Imagem 92% escura de repente". */
  detail: string;
  /** Inteligência parada: qual algoritmo. */
  algorithm: CameraAlgorithmKey | null;
  /** Quedas do mesmo local ao mesmo tempo têm o mesmo id. */
  siteGroupId: string | null;
  ticketId: string | null;
  /** Ocorrência aberta junto (imagem tampada). */
  eventId: string | null;
}

export type MaintenanceReason = 'swap' | 'works' | 'adjust' | 'no_contract' | 'other';
/** Câmera em manutenção: os avisos pausam até o prazo. */
export interface Maintenance {
  id: string;
  cameraId: string;
  companyId: string | null;
  reason: MaintenanceReason;
  note: string;
  start: string;
  until: string;
  byId: string;
  byName: string;
  /** Tirada da manutenção antes do prazo (null = ainda vale ou venceu sozinha). */
  endedAt: string | null;
  /** O aviso "manutenção vencida" já saiu. */
  overdueNotified: boolean;
}

export type TicketStatus = 'open' | 'on_way' | 'verifying' | 'resolved';
/** Chamado para o técnico ou integrador. "Resolvido" só fecha quando a verificação passa. */
export interface Ticket {
  id: string;
  number: number;
  companyId: string | null;
  cameraIds: string[];
  problemIds: string[];
  /** "Sem gravar · Acesso · Serviço" */
  title: string;
  assignee: { kind: 'partner' | 'tech'; id: string; name: string };
  status: TicketStatus;
  /** Hora da última imagem boa da câmera (vai junto no chamado). */
  lastGoodAt: string | null;
  openedAt: string;
  openedById: string;
  openedByName: string;
  resolvedAt: string | null;
  notes: Array<{ at: string; byName: string; text: string; status: TicketStatus | null }>;
}

/** Aviso de saúde enviado (queda, queda do local, volta, manutenção vencida). */
export interface HealthNotice {
  id: string;
  at: string;
  companyId: string | null;
  kind: 'down' | 'site_down' | 'back' | 'maintenance_over';
  severity: HealthSeverity;
  text: string;
  cameraIds: string[];
  problemIds: string[];
  /** Quem recebeu (ids de usuário). */
  recipients: string[];
  /** Na hora (críticos) ou no resumo de 6, 12 ou 24 h. */
  delivery: 'now' | 'digest';
}

/** Servidor de vídeo. Números null = o dado não chegou (a tela nunca mostra 0% nesse caso). */
export interface VideoServerInfo {
  id: string;
  name: string;
  region: string;
  /** Parceiro dono do servidor (null = da NUVMI). */
  ownerResellerId: string | null;
  cameraLimit: number;
  /** Câmeras de clientes fora desta demonstração que também estão no servidor. */
  otherCameras: number;
  cpuPct: number | null;
  memoryPct: number | null;
  diskPct: number | null;
  networkPct: number | null;
  /** Último dado recebido; com mais de 2 min a tela mostra "Sem dados há X min". */
  lastDataAt: string;
  /** Disco de vídeo (TB). */
  diskTb: number;
  /** Consumo mediano por câmera (GB por dia). */
  medianGbDay: number;
  /** Quanto o disco cresce por dia no ritmo atual (GB; 0 = estável). */
  growthGbDay: number;
  services: Array<{ id: string; name: string; status: 'ok' | 'slow' | 'stopped' }>;
  volumes: Array<{ name: string; usedTb: number; totalTb: number }>;
  /** Últimas 24 h (de hora em hora) e últimos 30 dias. */
  history: {
    hours: Array<{ at: string; cpu: number | null; memory: number | null; disk: number | null; network: number | null }>;
    days: Array<{ day: string; disk: number | null; cameras: number }>;
  };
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
  /** Alerta de lista que gerou esta ocorrência (etiqueta "Lista"). */
  watchHitId?: string;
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
export type AuditObjectKind = 'camera' | 'rule' | 'user' | 'group' | 'clip' | 'timelapse' | 'plan' | 'company' | 'partner' | 'request' | 'central' | 'event' | 'session' | 'audit' | 'mosaic' | 'policy' | 'ticket' | 'server' | 'watch' | 'report' | 'point' | 'region' | 'webhook' | 'apikey' | 'search' | 'other';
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
export type AccessRequestKind = 'camera' | 'permission' | 'account' | 'retention';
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
  /** Dias guardados acima do plano (decide o parceiro ou a NUVMI). */
  retention: { days: number; planDays: number } | null;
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
  /** Limites das verificações de saúde; null = padrão da NUVMI. */
  healthLimits: HealthLimits | null;
  /** Relatório de disponibilidade enviado todo mês por e-mail. */
  healthReport: { monthly: boolean; emails: string[] };
  /** E-mails de fora da empresa aprovados pelo administrador para receber relatórios agendados (Passo 7). */
  reportEmails?: string[];
  /** Busca nas gravações (Passo 8): termos sensíveis (arma, faca, briga) ligados pelo administrador. */
  search?: { sensitive: boolean; changedByName: string; changedAt: string } | null;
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

/* ---------- Listas de alerta de placas e faces (Passo 6) ---------- */

/** Categoria fixa (a NUVMI mantém a lista; a empresa liga ou desliga). */
export type WatchCategory = 'theft' | 'suspect' | 'banned' | 'missing' | 'cloned' | 'behavior' | 'other';
export type WatchKind = 'plate' | 'features' | 'behavior' | 'person';
export type WatchStatus = 'active' | 'paused' | 'expired' | 'closed';
/** Com quem o alerta é compartilhado. */
export type WatchShare = 'me' | 'groups' | 'company' | 'partners';
export type PlateFormat = 'mercosul' | 'old';

/** Alerta de lista (o cadastro). Número LST-AAAA-NNNN por empresa. */
export interface WatchEntry {
  id: string;
  companyId: string;
  number: string;
  kind: WatchKind;
  category: WatchCategory;
  /** Descrição da categoria "Outro". */
  categoryNote: string;
  priority: Severity;
  /** Motivo obrigatório (ex.: número do B.O.). */
  reason: string;
  /** Base do cadastro (B.O., pedido da família, decisão da administração). */
  basis: string;
  attachments: string[];
  plate: { text: string; format: PlateFormat; exactOnly: boolean } | null;
  /** Fragmento com "?" como curinga (ex.: NUV?M4?) e listas de modelo, cor e tipo (vazio = qualquer). */
  features: { fragment: string; models: string[]; colors: string[]; types: string[] } | null;
  /** Qualquer veículo que passe N vezes em M minutos. */
  behavior: { passes: number; minutes: number } | null;
  /** Pessoa de interesse: só referência interna, nome opcional e fotos (sem CPF, endereço, filiação ou antecedentes). */
  person: { reference: string; name: string; photos: WatchPhoto[]; photosDeletedAt: string | null } | null;
  /** Onde e quando vale: unidades e câmeras (vazio = todas a que o dono tem acesso) e horários (podem atravessar a meia-noite). */
  where: { unitIds: string[]; cameraIds: string[]; windows: TimeWindow[] };
  /** Quem é avisado e o que acontece ao confirmar. */
  notify: { groupIds: string[]; userIds: string[]; central: boolean; clip: boolean };
  share: WatchShare;
  /** Alerta recebido de fora (parceiro ou órgão público): só quem enviou edita. */
  origin: { kind: 'partner' | 'agency'; name: string } | null;
  validUntil: string;
  status: WatchStatus;
  createdById: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
  /** Aviso de vencimento já mandado ao dono: 7 dias antes e no dia. */
  reminders: { week: boolean; day: boolean };
  closedAt: string | null;
  closedReason: string;
}

/** Foto de pessoa de interesse. Na demonstração, `src` aponta para uma figura fictícia. */
export interface WatchPhoto { id: string; src: string; quality: { face: boolean; frontal: boolean; sharp: boolean } }

/** Leitura de placa de uma câmera (base para "por onde passou", comportamento e clones). */
export interface PlateRead {
  id: string;
  cameraId: string;
  companyId: string;
  at: string;
  plate: string;
  confidence: number;
  vehicle: { model: string; color: string; type: string };
}

export type WatchHitStatus = 'pending' | 'confirmed' | 'dismissed' | 'unsure';
export type WatchDismissReason = 'misread' | 'similar' | 'recovered' | 'closed' | 'other';
/** Como a passagem combinou com o alerta. "similar" = uma letra trocada por erro comum de leitura (vira atenção). */
export type WatchMatch = 'exact' | 'similar' | 'features' | 'behavior' | 'face';

/** Alerta de lista gerado (a ocorrência entra em /alertas com a etiqueta "Lista"). */
export interface WatchHit {
  id: string;
  companyId: string;
  entryId: string;
  eventId: string;
  cameraId: string;
  at: string;
  match: WatchMatch;
  severity: Severity;
  /** Leitura × lista, com as posições que diferiram. */
  read: { text: string; listed: string; confidence: number; diffs: number[] } | null;
  /** Face: 0–1, sempre "possível correspondência". */
  similarity: number | null;
  vehicle: { model: string; color: string; type: string } | null;
  /** Passagens agrupadas (mesma placa em até 10 min) ou as N passagens do comportamento. */
  passes: Array<{ cameraId: string; at: string; plate: string }>;
  status: WatchHitStatus;
  answer: { byId: string; byName: string; at: string; reason: WatchDismissReason | null; note: string } | null;
  /** O que foi feito ao confirmar. */
  actions: { central: boolean; clipId: string | null; notified: string[] } | null;
  /** Alerta tardio (Passo 7): a leitura foi corrigida à mão depois de passar. */
  late?: { original: string; readAt: string; correctedAt: string; byName: string } | null;
}

/** Possível clone: a mesma placa em dois pontos longe demais para o tempo entre as passagens. */
export interface PlateClone {
  id: string;
  companyId: string;
  plate: string;
  a: CloneSighting;
  b: CloneSighting;
  distanceKm: number;
  minutes: number;
  speedKmh: number;
  status: 'pending' | 'clone' | 'not' | 'unsure';
  answer: { byId: string; byName: string; at: string; note: string; entryIds: string[] } | null;
}
/** Uma passagem do par. `cameraId` null = câmera de rede parceira compartilhada (só o local aparece). */
export interface CloneSighting { cameraId: string | null; place: string; city: string; lat: number; lng: number; at: string; vehicle: { model: string; color: string; type: string } }


/* ---------- Passo 7: relatórios de placas ---------- */

export type ReportKind = 'movement' | 'frequent' | 'convoy' | 'same_points' | 'heatmap' | 'reads_fix' | 'availability' | 'scene_count';
/** Intervalo do gráfico. */
export type ReportScale = '15m' | '1h' | '1d' | '1w';
/** Com o que comparar: média dos mesmos dias da semana das últimas 4 semanas, ontem, mesmo dia da semana passada, nada. */
export type ReportCompare = 'weeks4' | 'yesterday' | 'last_week' | 'none';
/** Situação de uma placa: cadastro da portaria e listas de alerta. */
export type VehicleSituation = 'resident' | 'provider' | 'visitor' | 'unregistered' | 'watch';

/** Veículo cadastrado na portaria (morador, prestador ou visitante frequente). */
export interface RegisteredVehicle {
  id: string;
  companyId: string;
  plate: string;
  kind: 'resident' | 'provider' | 'visitor';
  /** "Morador · bloco B", "Prestador · entregas". */
  label: string;
  vehicle: { model: string; color: string; type: string };
  unitId: string | null;
  createdAt: string;
  createdByName: string;
}

/** Filtro comum dos relatórios. Vazio = tudo o que a pessoa vê. */
export interface ReportFilter {
  /** Equipe NUVMI e parceiro escolhem a empresa; os demais usam a própria. */
  companyId?: string | null;
  unitIds: string[];
  cameraIds: string[];
  from: string;
  to: string;
  scale?: ReportScale | 'auto';
  compare?: ReportCompare;
}

export interface MovementPoint {
  start: string;
  end: string;
  /** null = ainda não aconteceu (não desenhar). */
  passages: number | null;
  normal: number | null;
  /** Hora (ou dia) em andamento: desenhar tracejado. */
  inProgress: boolean;
}

export interface MovementResult {
  companyId: string;
  from: string;
  to: string;
  scale: ReportScale;
  compare: ReportCompare;
  cameraIds: string[];
  /** Passagens até agora (o mesmo carro entrando e saindo conta 2). */
  passages: number;
  /** Placas diferentes (cada uma contada uma vez; leituras pela metade ficam de fora). */
  distinct: number;
  unregistered: number;
  unregisteredPct: number;
  /** Diferença sobre o normal no mesmo horário (+0.06 = +6%). null sem comparação. */
  deltaVsNormal: number | null;
  /** Intervalo mais cheio, só entre os que já aconteceram. */
  busiest: { start: string; end: string; passages: number } | null;
  series: MovementPoint[];
  byCamera: Array<{ cameraId: string; name: string; passages: number }>;
  byType: Array<{ type: string; passages: number; pct: number }>;
  bySituation: Array<{ situation: 'resident' | 'visitor_provider' | 'unregistered'; label: string; passages: number; pct: number }>;
  /** % de placas lidas inteiras e quantas leituras estão para corrigir. */
  fullReadPct: number;
  partialReads: number;
  generatedAt: string;
}

export interface FrequentQuery extends ReportFilter {
  onlyUnregistered?: boolean;
  /** Apareceu em pelo menos N dias diferentes. */
  minDays?: number;
  /** Só passagens entre 22h e 05h. */
  nightOnly?: boolean;
}

export interface FrequentRow {
  plate: string;
  vehicle: { model: string; color: string; type: string };
  passages: number;
  days: number;
  firstAt: string;
  lastAt: string;
  /** "dias úteis, 07h–08h". */
  typical: string;
  situation: VehicleSituation;
  situationLabel: string;
  watchEntryId: string | null;
  cameraIds: string[];
}

export type SearchReasonKind = 'event' | 'authority' | 'client' | 'other';
/** Motivo obrigatório das pesquisas por placa (vai para o registro de atividades). */
export interface SearchReason { kind: SearchReasonKind; text: string; eventId?: string | null }

export interface ConvoyQuery {
  companyId?: string | null;
  plate: string;
  /** Diferença de tempo, antes ou depois (30, 60, 120, 300 ou 600 s). */
  windowSec: number;
  /** Vezes juntos, no mínimo (2 a 10). */
  minTimes: number;
  from: string;
  to: string;
  unitIds: string[];
  cameraIds: string[];
  hideResidents?: boolean;
  reason: SearchReason;
}

export interface ConvoyPass { cameraId: string; targetAt: string; otherAt: string; /** + depois, − antes. */ deltaSec: number }

export interface ConvoyRow {
  plate: string;
  vehicle: { model: string; color: string; type: string };
  times: number;
  days: number;
  avgDeltaSec: number;
  side: 'before' | 'after' | 'both';
  cameraIds: string[];
  lastAt: string;
  situation: VehicleSituation;
  situationLabel: string;
  watchEntryId: string | null;
  passes: ConvoyPass[];
}

export interface ConvoyResult {
  searchId: string;
  plate: string;
  target: { vehicle: { model: string; color: string; type: string } | null; situationLabel: string; passages: number };
  from: string;
  to: string;
  /** O período pedido passava da guarda das leituras e foi cortado. */
  clamped: boolean;
  rows: ConvoyRow[];
  reason: SearchReason;
}

export interface SamePointsSegment { cameraIds: string[]; from: string; to: string }
export interface SamePointsQuery { companyId?: string | null; segments: SamePointsSegment[]; /** "Pelo menos N de M". */ minSegments: number; reason: SearchReason }
export interface SamePointsRow {
  plate: string;
  vehicle: { model: string; color: string; type: string };
  /** Uma passagem por trecho (null = não vista naquele trecho). */
  hits: Array<{ cameraId: string; at: string } | null>;
  count: number;
  situation: VehicleSituation;
  situationLabel: string;
  watchEntryId: string | null;
}
export interface SamePointsResult { searchId: string; segments: SamePointsSegment[]; minSegments: number; rows: SamePointsRow[]; reason: SearchReason }

export interface HeatmapResult {
  companyId: string;
  /** A empresa tem 5 ou mais câmeras de placa com localização. */
  eligible: boolean;
  cameras: Array<{ cameraId: string; name: string; lat: number; lng: number; passages: number; byHour: number[] }>;
  /** Câmeras de placa sem localização ("definir no mapa"). */
  missing: Array<{ cameraId: string; name: string }>;
  max: number;
}

/** Qualidade de leitura de uma câmera de placa: % de placas lidas inteiras nas últimas 24 h e nos 7 dias anteriores. */
export interface PlateQuality { cameraId: string; name: string; fullPct: number | null; baselinePct: number | null; low: boolean }

/** Passagem de placa (lista de /ocr-lpr filtrada por horário e câmeras). */
export interface PlatePassage {
  id: string;
  cameraId: string;
  companyId: string;
  at: string;
  plate: string;
  /** Leitura original, quando foi corrigida. */
  original: string | null;
  confidence: number;
  vehicle: { model: string; color: string; type: string };
  situation: VehicleSituation;
  situationLabel: string;
}
export interface PassageQuery { companyId?: string | null; cameraIds: string[]; from: string; to: string; plate?: string }

/** Leitura na fila "Leituras para corrigir". */
export interface ReadToFix {
  id: string;
  cameraId: string;
  companyId: string;
  at: string;
  plate: string;
  confidence: number;
  kind: 'low' | 'partial';
  suggestion: string | null;
  /** "O↔D, 61%. A sugestão já é uma placa conhecida (na lista Furto ou roubo)." */
  why: string;
}

export interface PlateCorrection {
  id: string;
  readId: string;
  companyId: string;
  cameraId: string;
  readAt: string;
  original: string;
  /** Placa corrigida ou "illegible". */
  corrected: string;
  suggestion: string | null;
  byId: string;
  byName: string;
  at: string;
  lateHitId: string | null;
}

export type SchedulePeriod = 'yesterday' | 'last_week' | 'last_month';
export interface ReportSchedule {
  id: string;
  companyId: string;
  report: 'movement' | 'frequent' | 'heatmap' | 'availability';
  name: string;
  filter: { unitIds: string[]; cameraIds: string[]; period: SchedulePeriod };
  frequency: 'daily' | 'weekly' | 'monthly';
  /** Semanal: 0 (domingo) a 6. Mensal: dia 1 a 28. */
  day: number | null;
  time: string;
  recipients: { userIds: string[]; emails: string[] };
  /** Relatórios com placas vão sempre como link que pede login. */
  format: 'pdf' | 'xlsx' | 'link';
  active: boolean;
  createdById: string;
  createdByName: string;
  createdAt: string;
  history: Array<{ at: string; to: number; ok: boolean; delivery: 'attachment' | 'link' }>;
}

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
  cameraProblems: CameraProblem[];
  maintenances: Maintenance[];
  tickets: Ticket[];
  healthNotices: HealthNotice[];
  videoServers: VideoServerInfo[];
  watchEntries: WatchEntry[];
  watchHits: WatchHit[];
  plateClones: PlateClone[];
  plateReads: PlateRead[];
  registeredVehicles: RegisteredVehicle[];
  plateCorrections: PlateCorrection[];
  reportSchedules: ReportSchedule[];
  points: CameraPoint[];
  regions: Region[];
  companyWebhooks: CompanyWebhook[];
  hookDeliveries: HookDelivery[];
  apiKeys: ApiKey[];
  integrationNotices: IntegrationNotice[];
  searches: SearchRecord[];
  faceSearches: FaceSearch[];
  searchFeedback: SearchFeedback[];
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
  /** Tabela de preços da NUVMI (R$ por mês). Sem valor = tabela de exemplo (DEFAULT_BILLING_RATES). Só a equipe NUVMI muda. */
  billingRates?: BillingRates | null;
}

export interface BillingRates {
  /** Por câmera cobrada. */
  cameraBase: number;
  /** Adicional por câmera para cada analítico ligado. */
  analytics: Record<AnalyticKey, number>;
  /** Adicional por câmera pela faixa de dias de gravação (a menor faixa que cobre a retenção). */
  retention: Array<{ days: number; price: number }>;
  /** Por empresa cobrada. */
  company: number;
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

/* ---------- Mapa (Passo 9.2) ---------- */

/** Estados no mapa (os mesmos do VMS antigo): com erro = degraded; rascunho = provisioning. */
export type MapCameraStatus = 'online' | 'offline' | 'degraded' | 'provisioning' | 'disabled';

/** Área visível do mapa (graus). */
export interface MapBounds { north: number; south: number; east: number; west: number }

/** Câmera no mapa: GET /map/cameras?north&south&east&west (só as que a pessoa pode ver, só as da área). */
export interface MapCamera {
  id: string;
  name: string;
  site?: string;
  address?: string;
  latitude: number;
  longitude: number;
  status: MapCameraStatus;
  lastHeartbeatAt?: string | null;
  record: boolean;
  retentionDays?: number;
  thumbnailPath?: string;
  /** Passo 9: ponto de câmeras e direção. */
  pontoId?: string | null;
  pontoNome?: string | null;
  direcaoGraus?: number | null;
}
