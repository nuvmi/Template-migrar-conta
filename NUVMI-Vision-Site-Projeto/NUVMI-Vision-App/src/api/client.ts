import type { MapBounds, MapCamera, PlateQuality, ApiKey, ApiKeyInput, Camera, CameraPlacement, CameraPoint, CompanyWebhook, GeoAddress, HookDelivery, HookEvent, PointInput, Region, RegionInput, WebhookInput,
  AccessMode, AccessRequest, AuditEntry, SecurityAlert, SecurityAlertKind,
  HealthCheck, Maintenance, MaintenanceReason, Ticket, TicketStatus,
  ConvoyQuery, ConvoyResult, FrequentQuery, FrequentRow, HeatmapResult, MovementResult, PassageQuery, PlateCorrection, PlatePassage, ReadToFix, RegisteredVehicle,
  ReportFilter, ReportKind, ReportSchedule, SamePointsQuery, SamePointsResult, SearchReason,
  Company, DescriptionSearchInput, DescriptionSearchResult, FaceSearch, FaceSearchInput, PlateSearchQuery, PlateSearchResult, RatingReason, SaveSearchInput,
  SceneCountQuery, SceneCountResult, SceneHeatQuery, SceneHeatResult, SearchDescribeResult, SearchFeedback, SearchRecord, SearchTrail, SearchUpload,
  PlateClone, PlateRead, Severity, WatchDismissReason, WatchEntry, WatchHit, WatchPhoto,
  AlertPrefs, Clip, EventClassification, ShareLink, Timelapse, VmsEvent,
  CameraHealth, CameraSecrets, CollectionName, Collections, ConnectionTest, EventSummary, ItemOf, Profile, RealtimeMessage, Session, Settings, StreamQuality, StreamSource
} from './types';

/**
 * Contrato entre as telas e o servidor.
 * As telas só conversam com este contrato (pelos hooks de src/api/hooks.ts).
 * Existem duas implementações: mock.ts (dados de exemplo no navegador) e http.ts (servidor real).
 */
export interface NuvmiApi {
  readonly mode: 'mock' | 'http';

  auth: {
    session(): Promise<Session | null>;
    login(email: string, password: string): Promise<Session>;
    logout(): Promise<void>;
    requestPasswordReset(email: string): Promise<void>;
    resetPassword(token: string, password: string): Promise<void>;
    /**
     * Suporte: entra como outro usuário (abaixo na hierarquia), com motivo. O servidor confere a permissão,
     * registra no histórico e devolve a sessão desse usuário com `impersonator` preenchido.
     */
    impersonate(userId: string, reason: string): Promise<Session>;
    /** Volta para a própria conta (e registra no histórico). */
    stopImpersonation(): Promise<Session>;
  };

  list<K extends CollectionName>(name: K): Promise<Collections[K]>;
  get<K extends CollectionName>(name: K, id: string): Promise<ItemOf<K> | null>;
  create<K extends CollectionName>(name: K, item: Omit<ItemOf<K>, 'id'> & { id?: string }): Promise<ItemOf<K>>;
  update<K extends CollectionName>(name: K, id: string, patch: Partial<ItemOf<K>>): Promise<ItemOf<K>>;
  remove<K extends CollectionName>(name: K, id: string): Promise<void>;

  /** Contadores do topo (ocorrências em aberto e se há novas). Chamado depois que a tela aparece. */
  eventSummary(): Promise<EventSummary>;

  settings: { get(): Promise<Settings>; update(patch: Partial<Settings>): Promise<Settings> };
  profile: { get(): Promise<Profile>; update(patch: Partial<Profile>): Promise<Profile> };

  video: {
    /** Vídeo ao vivo. "sub" = fluxo de menor resolução, para mosaicos e miniaturas. */
    live(cameraId: string, quality: StreamQuality): Promise<StreamSource>;
    /** Gravação a partir de um momento (ISO 8601). */
    playback(cameraId: string, startIso: string): Promise<StreamSource>;
  };

  /** Segurança da conta de um usuário. */
  security: {
    /** Começa a ativação do aplicativo autenticador: devolve a chave e o endereço otpauth:// para o QR code. */
    mfaSetup(userId: string): Promise<{ secret: string; otpauthUrl: string }>;
    /** Confirma com o código de 6 dígitos do aplicativo. */
    mfaConfirm(userId: string, code: string): Promise<void>;
    /** Desativa o autenticador (a pessoa precisará ativar de novo). */
    mfaReset(userId: string): Promise<void>;
    /** Gera uma senha nova e envia por e-mail ao usuário. */
    sendNewPassword(userId: string): Promise<void>;
    /** Destrava a conta travada por senhas erradas (fica registrado quem destravou). */
    unlock(userId: string, reason: string): Promise<void>;
  };

  /**
   * Registro de atividades (Passo 4). A lista vem pela coleção `audit`, já filtrada pelo servidor:
   * todos veem a própria atividade; com "logs.view", o administrador vê a empresa e o coordenador, os grupos dele.
   * O registro só é acrescentado pelo servidor: criar, alterar ou apagar pela coleção é recusado (e registrado).
   */
  audit: {
    /**
     * Visualização de vídeo: a tela avisa o começo, que continua assistindo (a cada 30 s) e o fim.
     * O servidor junta tudo em UM registro por sessão de visualização.
     */
    trackVideo(hit: VideoHit): Promise<void>;
    /** Página aberta (só vale para quem tem "Registrar também as páginas visitadas"). */
    trackPage(path: string, title: string): Promise<void>;
    /** Dado sensível exibido na tela (ex.: endereço RTSP da câmera). */
    sensitive(action: 'camera.rtsp.view', targetId: string): Promise<void>;
    /** Abrir o detalhe de um registro também fica registrado ("quem vigia o vigia"). */
    open(entryId: string): Promise<void>;
    /** Confere a corrente de integridade da empresa (null = registros da plataforma). */
    verify(companyId: string | null): Promise<{ ok: boolean; checked: number; brokenAt: string | null; lastSeq: number }>;
    /** Exporta (precisa de "logs.export") e registra a exportação. O hash do conteúdo vai no rodapé. */
    exportFile(format: 'csv' | 'pdf', filter: AuditExportFilter): Promise<{ filename: string; mime: string; content: string; rows: number; hash: string }>;
    /** Desfaz uma alteração: cria um registro novo, não apaga o antigo. Precisa poder editar o objeto. */
    undo(entryId: string): Promise<AuditEntry>;
    /** Avisos de acesso fora do padrão (coleção `securityAlerts`): marcar como visto ou resolvido. */
    setAlert(alertId: string, status: 'seen' | 'resolved', note?: string): Promise<SecurityAlert>;
    /** Só na demonstração: gera um acesso fora do padrão para ver o aviso. */
    simulate?(kind: Extract<SecurityAlertKind, 'new_location' | 'failed_logins' | 'off_hours' | 'many_downloads'>): Promise<void>;
  };

  /**
   * Solicitações de acesso (Passo 4). A lista vem pela coleção `accessRequests` (o servidor filtra:
   * quem pediu vê os próprios; quem decide vê os da empresa). Pedidos sem resposta expiram no prazo.
   */
  requests: {
    /** Câmeras de outras empresas que dá para pedir (nome e local, sem imagem). */
    directory(): Promise<Array<{ companyId: string; companyName: string; cameras: Array<{ id: string; name: string; location: string }> }>>;
    createCamera(draft: CameraRequestInput): Promise<AccessRequest>;
    createPermission(permission: string, reason: string): Promise<AccessRequest>;
    /** Pedido de conta nova pela tela de login (sem estar logado). */
    requestAccount(draft: AccountRequestInput): Promise<{ number: string }>;
    markSeen(id: string): Promise<void>;
    decide(id: string, decision: RequestDecision): Promise<AccessRequest>;
    /** Corta o acesso liberado na hora. */
    revoke(id: string): Promise<AccessRequest>;
    /** Quem pediu desiste (só enquanto aguarda). */
    cancel(id: string): Promise<void>;
    /** Quem recebeu o acesso abre o que foi liberado (o servidor confere câmera, período e prazo). */
    grant(id: string): Promise<{ request: AccessRequest; cameras: Array<{ id: string; name: string; location: string }> }>;
  };

  /**
   * Câmeras: o que não cabe no cadastro comum. Senhas, códigos de verificação e cabeçalhos com token
   * só são ENVIADOS (saveSecrets); a lista e o detalhe da câmera nunca os trazem, só `passwordSet` etc.
   */
  cameras: {
    /** Grava as credenciais (só escrita). Campos ausentes ficam como estavam; string vazia apaga. */
    saveSecrets(cameraId: string, secrets: CameraSecrets): Promise<void>;
    /** "Mostrar" do acesso técnico: exige permissão e fica registrado no histórico. */
    revealSecrets(cameraId: string): Promise<{ username: string; password: string; verificationCode: string }>;
    /** Testa a conexão com o que está no formulário (sem salvar) e escolhe o servidor de vídeo. */
    testConnection(camera: Record<string, unknown>, secrets: CameraSecrets): Promise<ConnectionTest>;
    /** Saúde: disponibilidade de 30 dias, quedas, algoritmos, sinal e IPs do firewall. */
    health(cameraId: string): Promise<CameraHealth>;
    /** Reinicia a transmissão (fica no histórico). */
    restartStream(cameraId: string): Promise<void>;
  };

  /**
   * Cortes e timelapses (Passo 2). A lista vem pelas coleções `clips` e `timelapses` (o servidor já filtra:
   * cada pessoa vê os próprios; quem tem "recordings.team" vê os da empresa). Criar e baixar passam por aqui,
   * porque o servidor numera o protocolo, calcula o código de integridade e registra cada acesso.
   */
  clips: {
    create(draft: ClipRequest): Promise<Clip>;
    createTimelapse(draft: TimelapseRequest): Promise<Timelapse>;
    /** Endereço para baixar (registra quem baixou, quando e de qual IP). */
    download(kind: FileKind, id: string, cameraId?: string): Promise<{ url: string; filename: string }>;
    /** Link de compartilhamento sem criar usuário. A senha, se houver, fica só no servidor. */
    createLink(kind: FileKind, id: string, options: { hours: number; password?: string }): Promise<ShareLink & { url: string }>;
    revokeLink(kind: FileKind, id: string, linkId: string): Promise<void>;
    /** Prorroga a validade (respeita o limite do plano). null = manter. */
    extend(kind: FileKind, id: string, validUntil: string | null): Promise<void>;
    retry(kind: FileKind, id: string): Promise<void>;
  };

  /** Avisos (Passo 3): preferências da pessoa logada, classificação e central. */
  alerts: {
    /** Preferências de quem está logado (o servidor cria as do padrão do perfil na primeira vez). */
    myPrefs(): Promise<AlertPrefs>;
    savePrefs(patch: Partial<Omit<AlertPrefs, 'id'>>): Promise<AlertPrefs>;
    /** Classifica e resolve a ocorrência. Confirmado libera o envio à central que aguardava. */
    classify(eventId: string, classification: EventClassification, reason?: string, note?: string): Promise<VmsEvent>;
    /** Reenvia à central (depois de uma falha). */
    resendDispatch(eventId: string): Promise<VmsEvent>;
    /** Dispara uma ocorrência de teste da regra (ou crítica genérica), para conferir avisos e som. */
    simulate(ruleId?: string): Promise<VmsEvent>;
  };

  /** Centrais de monitoramento (cadastro na coleção `centrals`). O token é só escrita. */
  centrals: {
    saveToken(centralId: string, token: string): Promise<void>;
    testSend(centralId: string): Promise<{ ok: boolean; message: string }>;
  };

  /**
   * Saúde das câmeras e servidores (Passo 5). As listas vêm pelas coleções `cameraProblems`, `maintenances`,
   * `tickets`, `healthNotices` e `videoServers` (o servidor filtra pelo que a pessoa vê). Elas só mudam por aqui.
   */
  health: {
    /** Põe em manutenção com motivo e prazo (os avisos da câmera pausam até o prazo). */
    setMaintenance(cameraId: string, draft: { reason: MaintenanceReason; note: string; until: string }): Promise<Maintenance>;
    /** Tira da manutenção antes do prazo. */
    endMaintenance(maintenanceId: string): Promise<void>;
    /** Abre chamado já preenchido (câmera, problema, desde, última imagem boa). */
    openTicket(draft: TicketInput): Promise<Ticket>;
    /** Atualiza o chamado. "resolved" só fecha se a verificação passar; senão fica "aguardando verificação". */
    updateTicket(ticketId: string, patch: { status?: TicketStatus; note?: string }): Promise<Ticket>;
    /** Liga ou desliga uma verificação numa câmera (desligar pede motivo e vai para o registro). */
    setCheck(cameraId: string, check: HealthCheck, enabled: boolean, reason: string): Promise<void>;
    /** "Usar como referência": a cena atual vira a foto de referência (limpa "posição alterada"). */
    useAsReference(cameraId: string): Promise<void>;
    /** Reinicia a câmera (quando ela permite, como ONVIF). */
    restartCamera(cameraId: string): Promise<void>;
    /** Relatório de disponibilidade do mês (AAAA-MM) para as unidades escolhidas ("empresa|unidade"). Fica registrado. */
    report(month: string, unitKeys: string[]): Promise<AvailabilityReportData>;
    /** Câmeras de um servidor: dias realmente gravados e consumo. */
    serverCameras(serverId: string): Promise<ServerCameraRow[]>;
    /** Muda a câmera de servidor (equipe NUVMI). */
    moveCamera(cameraId: string, serverId: string): Promise<void>;
    /** Só na demonstração: simula um problema ou a volta. */
    simulate?(kind: HealthSimulation, targetId: string): Promise<void>;
  };

  /** Listas de alerta de placas e faces (Passo 6). Coleções: watchEntries, watchHits, plateClones, plateReads. */
  watch: {
    /** Cria alerta. Sem categoria, motivo e validade não salva (regras em src/lib/watchlists.ts). Pessoa: só com faces.manage. */
    create(draft: WatchInput): Promise<WatchEntry>;
    /** Altera (recebido de fora: ninguém daqui edita; coordenador, só os dos grupos dele). */
    update(id: string, draft: WatchInput): Promise<WatchEntry>;
    /** Renova a validade pedindo de novo o motivo. */
    renew(id: string, validUntil: string, reason: string): Promise<WatchEntry>;
    /** Pausa, reativa ou encerra (encerrar pessoa apaga as fotos). */
    setStatus(id: string, status: 'active' | 'paused' | 'closed', reason: string): Promise<WatchEntry>;
    /** Importa placas da planilha já conferida (só administrador). */
    importPlates(rows: WatchImportInput[]): Promise<{ created: number; numbers: string[] }>;
    /** Confere uma foto antes de aceitar: rosto visível, de frente e nítido. */
    checkPhoto(src: string): Promise<WatchPhoto['quality']>;
    /** Fotos de uma pessoa de interesse (só com faces.manage; cada abertura vai para o registro). */
    photos(id: string): Promise<WatchPhoto[]>;
    /** Tudo o que a tela de conferência precisa (também para o operador, que não vê a lista nem a galeria). */
    hitView(hitId: string): Promise<WatchHitView>;
    /** "É o veículo/É a pessoa" (envia à central, gera o corte, avisa), "Não é" (com motivo) ou "Não sei". */
    answerHit(hitId: string, answer: WatchAnswer): Promise<{ hit: WatchHit; suggestClose: boolean }>;
    /** Possível clone: "É clone" cria um alerta "Clonado ou adulterado"; "Não é" pede o motivo. */
    answerClone(cloneId: string, answer: { status: 'clone' | 'not' | 'unsure'; note: string }): Promise<PlateClone>;
    /** Só na demonstração: simula a leitura de uma placa (ou numa cidade distante, para o clone). */
    simulateRead?(input: SimulatedRead): Promise<{ hits: WatchHit[]; clone: PlateClone | null; read: PlateRead }>;
    /** Só na demonstração: simula um rosto parecido com uma pessoa de interesse. */
    simulateFace?(entryId: string, cameraId: string, similarity?: number): Promise<WatchHit>;
  };

  /** Relatórios de placas (Passo 7). O servidor filtra pelas câmeras que a pessoa vê e corta no "agora". */
  reports: {
    /** O que a central mostra: empresas que a pessoa pode escolher, filtro padrão, guarda das leituras e se o mapa de calor vale. */
    context(companyId?: string | null): Promise<ReportContext>;
    /** Movimento de veículos (só números; sem placas). */
    movement(filter: ReportFilter): Promise<MovementResult>;
    /** Veículos frequentes (lista de placas: reports.frequent). */
    frequent(query: FrequentQuery): Promise<FrequentRow[]>;
    /** Andaram juntos (reports.investigate). Sem motivo não pesquisa; a pesquisa vai para o registro de atividades. */
    convoy(query: ConvoyQuery): Promise<ConvoyResult>;
    /** Passaram nos mesmos pontos (reports.investigate). Mesmo cuidado do "Andaram juntos". */
    samePoints(query: SamePointsQuery): Promise<SamePointsResult>;
    /** Mapa de calor (passagens por câmera e por hora). */
    heatmap(filter: ReportFilter): Promise<HeatmapResult>;
    /** Passagens de placa num intervalo e câmeras (lista de /ocr-lpr filtrada; plates.view). */
    passages(query: PassageQuery): Promise<PlatePassage[]>;
    /** Qualidade por câmera (reads.fix ou reports.view): a mesma conta da Saúde, 24 h × 7 dias anteriores. */
    quality(companyId?: string | null): Promise<PlateQuality[]>;
    /** Fila de leituras para corrigir (reads.fix). */
    readsToFix(filter: ReportFilter): Promise<ReadToFix[]>;
    /** Corrige uma leitura (placa ou "illegible"). Guarda a original; se a corrigida estiver numa lista, gera o alerta tardio. */
    correctRead(readId: string, value: string): Promise<{ correction: PlateCorrection; lateHit: WatchHit | null }>;
    /** "Cadastrar na portaria" a partir de Veículos frequentes. */
    registerVehicle(input: Pick<RegisteredVehicle, 'plate' | 'kind' | 'label' | 'vehicle'> & { companyId?: string | null }): Promise<RegisteredVehicle>;
    /** Exporta PDF (na demo, página pronta para imprimir) ou planilha (CSV). Relatórios com placas levam no rodapé quem exportou e o motivo. */
    exportReport(input: ReportExportInput): Promise<{ filename: string; mime: string; content: string; footer: string }>;
    createSchedule(input: ScheduleInput): Promise<ReportSchedule>;
    updateSchedule(id: string, input: Partial<ScheduleInput> & { active?: boolean }): Promise<ReportSchedule>;
    removeSchedule(id: string): Promise<void>;
    /** Só na demonstração: faz o envio agora (anexo para agregados; link que pede login para listas de placas). */
    sendNow?(id: string): Promise<{ delivery: 'attachment' | 'link'; to: number; schedule: ReportSchedule }>;
  };

  /**
   * Busca avançada e IA (Passo 8). O servidor filtra pelas câmeras que a pessoa vê e corta no "agora" e na guarda.
   * Toda busca entra no registro de atividades (com o texto ou as placas pesquisadas).
   */
  search: {
    /** O que a tela de busca mostra: empresas, câmeras (com cena e sentido), unidades, guarda, tipo de empresa e termos sensíveis. */
    context(companyId?: string | null): Promise<SearchContext>;
    /** Entende o texto em português: pílulas, lugar e período ditos no texto. Não busca nem registra. */
    describe(text: string, companyId?: string | null): Promise<SearchDescribeResult>;
    /**
     * Busca por descrição ou por foto (search.description). Busca de pessoa (pela roupa) pede motivo na primeira vez da sessão:
     * sem ele, ApiError 428. Rosto nunca entra aqui.
     */
    description(input: DescriptionSearchInput): Promise<DescriptionSearchResult>;
    /** Envia uma foto para buscar (fica 24 h; o envio vai para o registro de atividades). Na demonstração, só o nome e o tamanho. */
    uploadPhoto(file: { name: string; bytes: number }, companyId?: string | null): Promise<SearchUpload>;
    /** "Por onde passou": com placa, vai para a Busca de placas; sem placa, a mesma descrição nas câmeras vizinhas em ±15 min. */
    trail(searchId: string, hitId: string): Promise<SearchTrail>;
    /** 👍 / 👎 num resultado (o 👎 pede o motivo). Os números vão para a equipe NUVMI. */
    rate(searchId: string, hitId: string, useful: boolean, reason?: RatingReason | null): Promise<SearchFeedback>;
    /** Buscas recentes e salvas da própria pessoa (as mais novas primeiro). */
    history(): Promise<SearchRecord[]>;
    /** Salva a busca. Com `notify` (só veículos), cria um alerta de Características na lista de alerta (Passo 6). */
    save(input: SaveSearchInput): Promise<SearchRecord>;
    removeSaved(id: string): Promise<void>;
    /** Busca de placas (plates.view): várias placas, pedaços com ? e *, deixar de fora, sentido, veículo, leituras parecidas. */
    plates(query: PlateSearchQuery): Promise<PlateSearchResult>;
    /** Exporta a busca de placas com a marca de quem exportou. */
    exportPlates(query: PlateSearchQuery, format: 'pdf' | 'csv'): Promise<{ filename: string; mime: string; content: string; footer: string }>;
    /** Busca de rosto (search.faces): só de uma pessoa da lista de alerta ou de um pedido de autoridade aprovado, sempre com motivo. */
    faces(input: FaceSearchInput): Promise<FaceSearch>;
    /** Exporta o resultado da busca de rosto (marca de quem exportou e o motivo). */
    exportFaces(id: string): Promise<{ filename: string; mime: string; content: string; footer: string }>;
    /** Liga ou desliga termos sensíveis (arma, faca, briga) na busca da empresa (search.sensitive). */
    setSensitive(companyId: string, on: boolean): Promise<Company>;
    /** Contagem da cena por câmera (quem vê a câmera): pessoas, veículos ou bicicletas, câmera inteira ou ao cruzar uma linha. */
    sceneCount(query: SceneCountQuery): Promise<SceneCountResult>;
    /** Mapa de calor da cena (quem vê a câmera): onde passam mais ou ficam parados. Só números agregados. */
    sceneHeat(query: SceneHeatQuery): Promise<SceneHeatResult>;
  };

  /** Mapa (Passo 9.2): só as câmeras da área visível, pedidas de novo quando o mapa para de mexer. */
  map: {
    cameras(bounds: MapBounds): Promise<MapCamera[]>;
  };

  /** Organização das câmeras (Passo 9): pontos, regiões, etiquetas. Ler: organizacao.ver; mudar: organizacao.editar. */
  organization: {
    /** Cria (sem id) ou altera um ponto. Endereço e posição passam para as câmeras do ponto sem ajuste fino. */
    savePoint(input: PointInput, id?: string): Promise<CameraPoint>;
    /** Apaga um ponto vazio (com câmeras, mova antes). */
    removePoint(id: string): Promise<void>;
    /** Move câmeras para um ponto (null = sem ponto). Cada câmera entra no registro: "X movida de A para B". */
    moveCameras(cameraIds: string[], pointId: string | null): Promise<Camera[]>;
    /** Etiquetas em lote. */
    tagCameras(cameraIds: string[], add: string[], remove: string[]): Promise<Camera[]>;
    /** Direção, sentido e ajuste fino de uma câmera. */
    placeCamera(cameraId: string, placement: CameraPlacement): Promise<Camera>;
    /** Regiões são do parceiro (regioes.editar). */
    saveRegion(input: RegionInput, id?: string): Promise<Region>;
    removeRegion(id: string): Promise<void>;
    /** CEP → endereço (ViaCEP no servidor; na demonstração, CEPs fictícios). null = não achou. */
    lookupCep(cep: string): Promise<GeoAddress | null>;
    /** Posição → endereço. Pedir só quando o pino é solto, nunca a cada movimento. */
    reverseGeocode(lat: number, lng: number): Promise<GeoAddress>;
  };

  /** Central de Integrações (Passo 9): webhooks e chaves de API. Ver: integracoes.ver; mudar: integracoes.editar. */
  integrations: {
    /** O segredo volta inteiro só aqui (e em newSecret). */
    createWebhook(input: WebhookInput): Promise<{ webhook: CompanyWebhook; secret: string }>;
    /** `active: true` também tira a pausa por falhas e zera a contagem. */
    updateWebhook(id: string, input: Partial<WebhookInput> & { active?: boolean }): Promise<CompanyWebhook>;
    removeWebhook(id: string): Promise<void>;
    newSecret(id: string): Promise<{ webhook: CompanyWebhook; secret: string }>;
    /** "Enviar exemplo": de um webhook salvo ou do rascunho do formulário. Mostra código e corpo da resposta. */
    sendSample(input: { webhookId?: string; draft?: WebhookInput; event: HookEvent }): Promise<HookDelivery>;
    /** "Reenviar" um envio (mesmo X-Nuvmi-Event-Id e corpo). */
    resend(deliveryId: string): Promise<HookDelivery>;
    /** A chave volta inteira só aqui (e em renewKey). */
    createKey(input: ApiKeyInput): Promise<{ key: ApiKey; token: string }>;
    revokeKey(id: string): Promise<ApiKey>;
    /** Nova chave com o mesmo nome e escopos; a anterior deixa de valer. */
    renewKey(id: string, days: number | null): Promise<{ key: ApiKey; token: string }>;
    readNotice(id: string): Promise<void>;
    /** Só na demonstração: dispara eventos de exemplo pelo webhook (para ver falhas e a pausa depois de 20). */
    simulateEvents?(webhookId: string, count: number): Promise<HookDelivery[]>;
    /** Só na demonstração: uma chamada de outro sistema com a chave (último uso e registro "Integração: nome"). */
    simulateKeyCall?(keyId: string): Promise<ApiKey>;
  };

  /** Canal em tempo real (eventos novos, status de câmeras). Devolve a função que cancela a inscrição. */
  subscribe(listener: (message: RealtimeMessage) => void): () => void;

  /** Só nos dados de exemplo: volta tudo ao estado inicial. */
  resetDemo?(): Promise<void>;
  /** Só nos dados de exemplo: exporta tudo em JSON. */
  exportDemo?(): Promise<string>;
}

export type FileKind = 'clips' | 'timelapses';

export interface VideoHit {
  cameraId: string;
  mode: 'live' | 'recording';
  phase: 'start' | 'beat' | 'stop';
  /** Gravação: o ponto do vídeo que está sendo visto (ISO). */
  position?: string;
  /** Vendo pelo acesso liberado de um pedido. */
  requestId?: string;
}

export interface AuditExportFilter {
  q?: string; from?: string | null; to?: string | null; companyId?: string | null;
  categories?: string[]; actorId?: string | null; targetId?: string | null; sessionId?: string | null;
}

export interface CameraRequestInput {
  companyId: string; cameraIds: string[]; wants: AccessMode[]; period: { start: string; end: string } | null;
  reason: string; desiredHours: number | null; attachments: Array<{ name: string; bytes: number }>;
}

export interface AccountRequestInput { name: string; email: string; phone: string; accessCode: string; role: string; reason: string }

export interface RequestDecision {
  outcome: 'access' | 'clip' | 'reject';
  /** Acesso: o que liberar (ao vivo, gravação, baixar). */
  granted: AccessMode[];
  /** Horas de acesso; null = até revogar. */
  hours: number | null;
  /** Motivo (obrigatório ao recusar) ou observação. */
  note: string;
  /** Conta nova: perfil e grupo. */
  role?: string;
  groupId?: string | null;
}

export interface TicketInput {
  cameraIds: string[];
  problemIds: string[];
  assignee: { kind: 'partner' | 'tech'; id: string };
  note: string;
}

/** Simulações da demonstração: tampar, girar, parar a gravação, derrubar o sinal (da câmera ou do local), voltar, servidor sem dados. */
export type HealthSimulation = 'cover' | 'rotate' | 'stop_recording' | 'no_signal' | 'site_down' | 'recover' | 'server_silent' | 'server_back';

export interface AvailabilityReportData {
  month: string;
  from: string;
  to: string;
  generatedAt: string;
  generatedBy: string;
  units: import('../lib/health').ReportUnit[];
}

export interface ServerCameraRow {
  cameraId: string;
  name: string;
  companyName: string;
  status: 'online' | 'offline' | 'error' | 'draft';
  /** Problema aberto mais grave (rótulo curto) ou vazio. */
  problem: string;
  retention: number;
  /** Dias realmente gravados (o mais antigo disponível). */
  recordedDays: number;
  oldestAt: string | null;
  gbDay: number;
}

export interface ClipRequest {
  cameraIds: string[];
  name: string;
  start: string;
  end: string;
  speed: Clip['speed'];
  eventId: string | null;
  options: Clip['options'];
  /** Dias de validade; null = manter. */
  validityDays: number | null;
}

export type TimelapseRequest = Pick<Timelapse, 'cameraId' | 'name' | 'origin' | 'start' | 'end' | 'dailyWindow' | 'durationSeconds' | 'appearance'> & { validityDays: number | null };

/** Cadastro de alerta de lista. `companyId` só é usado pela equipe NUVMI e pelo parceiro (os demais usam a própria empresa). */
export type WatchInput = Pick<WatchEntry, 'kind' | 'category' | 'categoryNote' | 'priority' | 'reason' | 'basis' | 'attachments' | 'plate' | 'features' | 'behavior' | 'where' | 'notify' | 'share' | 'validUntil'>
  & { companyId?: string; person: { reference: string; name: string; photos: Array<Pick<WatchPhoto, 'src' | 'quality'>> } | null };

export interface WatchImportInput { plate: string; category: WatchEntry['category']; reason: string; validUntil: string; priority: Severity }

export interface WatchAnswer {
  status: 'confirmed' | 'dismissed' | 'unsure';
  /** Obrigatório em "Não é". */
  reason?: WatchDismissReason;
  note?: string;
  /** Encerrar o alerta junto (veículo recuperado, pessoa localizada). */
  closeEntry?: boolean;
}

/** Tela de conferência do alerta de lista. */
export interface WatchHitView {
  hit: WatchHit;
  entry: Pick<WatchEntry, 'id' | 'number' | 'kind' | 'category' | 'categoryNote' | 'priority' | 'reason' | 'basis' | 'validUntil' | 'status' | 'plate' | 'features' | 'behavior' | 'origin' | 'notify' | 'share' | 'createdByName'>
    & { target: string; person: { reference: string; name: string } | null };
  /** Uma foto cadastrada, só para a comparação lado a lado (face). */
  photo: string | null;
  /** Passagens da placa nas últimas 24 h nas câmeras que a pessoa vê. */
  trail: PlateRead[];
  canAnswer: boolean;
  canEdit: boolean;
}

export interface SimulatedRead {
  plate: string;
  cameraId: string | null;
  vehicle?: { model: string; color: string; type: string };
  /** Horário da leitura (padrão: agora). */
  at?: string;
  /** Leitura numa câmera de rede parceira, longe daqui (para testar o possível clone). */
  remote?: { place: string; city: string; lat: number; lng: number };
}

/** Contexto da central de relatórios. */
export interface ReportContext {
  companies: Array<{ id: string; name: string }>;
  companyId: string;
  /** Unidade da pessoa (ou todas) e as câmeras de placa que ela vê. */
  unitIds: string[];
  units: Array<{ id: string; name: string }>;
  cameras: Array<{ id: string; name: string; unitId: string | null; lat: number | null; lng: number | null }>;
  /** Dias de guarda das leituras com placa (o período das pesquisas não passa disso). */
  retentionDays: number;
  heatmapEligible: boolean;
  /** Tem cadastro da portaria (para "Quem passou"). */
  hasRegistry: boolean;
  /** "Moradores" ou "Funcionários". */
  residentLabel: string;
  /** E-mails de fora já aprovados pelo administrador. */
  approvedEmails: string[];
}

/** Contexto da busca (/busca, /ocr-lpr/busca, /busca/rosto). */
export interface SearchContext {
  companies: Array<{ id: string; name: string }>;
  companyId: string;
  companyType: Company['type'];
  /** Câmeras que a pessoa vê (cena da imagem de exemplo, sentido, se lê placa, se tem localização). */
  cameras: Array<{ id: string; name: string; unitId: string | null; unit: string; scene: number; sense: 'in' | 'out' | 'both' | null; plates: boolean; lat: number | null; lng: number | null }>;
  units: Array<{ id: string; name: string }>;
  unitIds: string[];
  /** Dias de guarda das gravações (busca por descrição) e das leituras de placa. */
  retentionDays: number;
  plateRetentionDays: number;
  /** Termos sensíveis ligados pelo administrador. */
  sensitive: { on: boolean; changedByName: string; changedAt: string } | null;
  /** Já deu o motivo da busca de pessoas nesta sessão. */
  personReasonGiven: boolean;
  residentLabel: string;
}

export interface ReportExportInput {
  kind: ReportKind;
  format: 'pdf' | 'csv' | 'xlsx';
  /** Os parâmetros do relatório (o mesmo objeto enviado para gerar). */
  params: ReportFilter | FrequentQuery | ConvoyQuery | SamePointsQuery | SceneCountQuery;
  /** Título e filtros em texto, para o cabeçalho do arquivo. */
  title: string;
  filtersText: string;
}

export interface ScheduleInput {
  companyId?: string | null;
  report: ReportSchedule['report'];
  name: string;
  filter: ReportSchedule['filter'];
  frequency: ReportSchedule['frequency'];
  day: number | null;
  time: string;
  recipients: ReportSchedule['recipients'];
  format: ReportSchedule['format'];
}

export type { SearchReason };

export class ApiError extends Error {
  constructor(message: string, readonly status?: number) { super(message); this.name = 'ApiError'; }
}
