import type {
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

  /** Canal em tempo real (eventos novos, status de câmeras). Devolve a função que cancela a inscrição. */
  subscribe(listener: (message: RealtimeMessage) => void): () => void;

  /** Só nos dados de exemplo: volta tudo ao estado inicial. */
  resetDemo?(): Promise<void>;
  /** Só nos dados de exemplo: exporta tudo em JSON. */
  exportDemo?(): Promise<string>;
}

export type FileKind = 'clips' | 'timelapses';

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

export class ApiError extends Error {
  constructor(message: string, readonly status?: number) { super(message); this.name = 'ApiError'; }
}
