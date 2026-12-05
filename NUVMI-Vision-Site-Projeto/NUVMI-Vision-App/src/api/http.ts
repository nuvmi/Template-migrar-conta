// Fonte de dados "http": conversa com o servidor real da NUVMI.
//
// ESTE É O ÚNICO ARQUIVO QUE PRECISA SER AJUSTADO À API DO SERVIDOR.
// Hoje ele segue uma convenção REST genérica (veja ENDPOINTS). Quando a documentação da API chegar:
//   1. ajuste os caminhos em ENDPOINTS;
//   2. ajuste fromServer/toServer se os nomes dos campos forem diferentes dos de src/api/types.ts;
//   3. ajuste video.live/playback ao formato de vídeo que o servidor entrega (WebRTC/WHEP, HLS, MJPEG…).
// As telas não mudam.
import { ApiError, type NuvmiApi } from './client';
import type { CollectionName, EventSummary, ItemOf, Profile, RealtimeMessage, Session, Settings, StreamSource } from './types';

export interface HttpConfig { baseUrl: string; realtimeUrl?: string }

export const ENDPOINTS = {
  login: '/auth/login',
  logout: '/auth/logout',
  session: '/auth/session',
  passwordReset: '/auth/password-reset',
  passwordResetConfirm: '/auth/password-reset/confirm',
  /** POST { userId, reason } → sessão do usuário (com token e impersonator). */
  impersonate: '/auth/impersonate',
  /** POST → sessão original (com token). */
  stopImpersonation: '/auth/impersonate/stop',
  /** Deve responder { open, hasNew } (veja EventSummary em types.ts). Pedido pequeno para os contadores do topo. */
  eventSummary: '/events/summary',
  settings: '/settings',
  profile: '/me',
  collections: {
    cameras: '/cameras',
    events: '/events',
    facialPeople: '/facial/people',
    mosaics: '/mosaics',
    perimeters: '/perimeters',
    users: '/users',
    companies: '/companies',
    resellers: '/resellers',
    groups: '/groups',
    opportunities: '/opportunities',
    invoices: '/invoices',
    audit: '/audit',
    plans: '/plans',
    sessions: '/sessions',
    calls: '/phone/calls',
    models: '/ml/models',
    clips: '/clips',
    timelapses: '/timelapses',
    /** GET → só as preferências de quem está logado ([AlertPrefs]). */
    alertPrefs: '/me/alert-prefs',
    alertPolicies: '/alert-policies',
    centrals: '/monitoring-centrals',
    /** GET → avisos de acesso fora do padrão que a pessoa pode ver. */
    securityAlerts: '/security-alerts',
    /** GET → pedidos que a pessoa fez ou pode decidir (o servidor marca os expirados). */
    accessRequests: '/access-requests',
    /** GET → problemas de saúde (abertos e dos últimos 30 dias) das câmeras que a pessoa vê. Só leitura. */
    cameraProblems: '/health/problems',
    /** GET → manutenções (ativas e recentes). Só leitura: use health.setMaintenance/endMaintenance. */
    maintenances: '/health/maintenances',
    /** GET → chamados das câmeras que a pessoa vê e os que ela recebeu. */
    tickets: '/health/tickets',
    /** GET → avisos de saúde enviados (queda, queda do local, volta, manutenção vencida). */
    healthNotices: '/health/notices',
    /** GET → servidores de vídeo (equipe NUVMI: todos; parceiro: os próprios). Números null = dado não chegou. */
    videoServers: '/video-servers',
    /** GET → alertas de lista que a pessoa vê (pessoas: sem as fotos; use watchPhotos). */
    watchEntries: '/watchlists',
    /** GET → alertas de lista gerados (ocorrências com a etiqueta "Lista"). */
    watchHits: '/watchlists/hits',
    /** GET → possíveis clones (quem pode avaliar). */
    plateClones: '/plates/clones',
    /** GET → leituras de placa das câmeras que a pessoa vê (últimas 24 h; aceita ?plate=). */
    plateReads: '/plates/reads',
    /** GET → veículos cadastrados na portaria a partir dos relatórios (o cadastro completo fica no módulo da portaria). */
    registeredVehicles: '/vehicles',
    /** GET → correções de leitura (original e corrigida, quem e quando). */
    plateCorrections: '/plates/corrections',
    /** GET → envios agendados de relatórios que a pessoa vê. */
    reportSchedules: '/reports/schedules',
    /** GET → pontos de câmeras (lugar físico com endereço e posição) das empresas que a pessoa vê. */
    points: '/points',
    /** GET → regiões do parceiro (agrupam pontos; não mudam quem vê o quê). */
    regions: '/regions',
    /** GET → webhooks da empresa (o segredo nunca volta, só os 4 últimos caracteres). */
    companyWebhooks: '/integrations/webhooks',
    /** GET → envios dos webhooks (30 dias). */
    hookDeliveries: '/integrations/deliveries',
    /** GET → chaves de API (a chave inteira só aparece na criação). */
    apiKeys: '/integrations/keys',
    /** GET → avisos de integração (webhook pausado por falhas). */
    integrationNotices: '/integrations/notices',
    /** GET → buscas recentes e salvas da própria pessoa (Passo 8). */
    searches: '/search/history',
    /** GET → buscas de rosto (search.faces), com motivo e quem fez. */
    faceSearches: '/search/faces',
    /** GET → avaliações dos resultados (👍/👎) — só a equipe NUVMI. */
    searchFeedback: '/search/feedback'
  } satisfies Record<CollectionName, string>,
  /** Busca avançada e IA (Passo 8). GET ?companyId= → SearchContext. */
  /** GET → câmeras da área visível do mapa (?north&south&east&west), só as que a pessoa pode ver. */
  mapCameras: '/map/cameras',
  searchContext: '/search/context',
  /** POST → describe, description, trail, rate, plates, plates/export, faces, scene-count, scene-heat. Busca de pessoa sem motivo responde 428. */
  searchRun: (kind: string) => `/search/${kind}`,
  /** POST (multipart no servidor real) → SearchUpload. A foto é apagada em 24 h. */
  searchUpload: '/search/uploads',
  /** POST → salva; DELETE /:id → apaga a busca salva. */
  searchSaved: (id?: string) => (id ? `/search/saved/${encodeURIComponent(id)}` : '/search/saved'),
  /** PUT → liga/desliga termos sensíveis da empresa (search.sensitive). */
  searchSensitive: (companyId: string) => `/companies/${encodeURIComponent(companyId)}/search-sensitive`,
  /** GET ?companyId= → ReportContext. */
  reportContext: '/reports/context',
  /** POST com o filtro → resultado (POST porque os filtros são grandes). */
  reportRun: (kind: 'movement' | 'frequent' | 'convoy' | 'same-points' | 'heatmap' | 'reads-to-fix' | 'quality') => `/reports/${kind}`,
  /** POST PassageQuery → passagens (lista de /ocr-lpr). */
  platePassages: '/plates/passages',
  /** POST { plate | "illegible" }. */
  plateCorrect: (readId: string) => `/plates/reads/${encodeURIComponent(readId)}/correct`,
  vehicleCreate: '/vehicles',
  /** POST ReportExportInput → arquivo. */
  reportExport: '/reports/export',
  /** POST cria; PATCH altera; DELETE exclui. */
  reportSchedule: (id?: string) => (id ? `/reports/schedules/${encodeURIComponent(id)}` : '/reports/schedules'),
  /** Passo 9. POST cria ponto; PATCH altera; DELETE apaga (vazio). */
  point: (id?: string) => (id ? `/points/${encodeURIComponent(id)}` : '/points'),
  /** POST { cameraIds, pointId } (registro "movida de A para B"). */
  pointMove: '/points/move',
  /** POST { cameraIds, add, remove }. */
  cameraTags: '/cameras/tags',
  /** PUT CameraPlacement. */
  cameraPlacement: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/placement`,
  region: (id?: string) => (id ? `/regions/${encodeURIComponent(id)}` : '/regions'),
  /** GET → GeoAddress (o servidor consulta o ViaCEP; null = não achou). */
  geoCep: (cep: string) => `/geo/cep/${encodeURIComponent(cep)}`,
  /** GET ?lat=&lng= → GeoAddress (o servidor guarda a chave do provedor e controla o limite). */
  geoReverse: (lat: number, lng: number) => `/geo/reverse?lat=${lat}&lng=${lng}`,
  webhook: (id?: string) => (id ? `/integrations/webhooks/${encodeURIComponent(id)}` : '/integrations/webhooks'),
  /** POST → { webhook, secret } (segredo inteiro só nesta resposta). */
  webhookSecret: (id: string) => `/integrations/webhooks/${encodeURIComponent(id)}/secret`,
  /** POST { webhookId?, draft?, event } → HookDelivery. */
  webhookSample: '/integrations/webhooks/sample',
  deliveryResend: (id: string) => `/integrations/deliveries/${encodeURIComponent(id)}/resend`,
  apiKey: (id?: string) => (id ? `/integrations/keys/${encodeURIComponent(id)}` : '/integrations/keys'),
  apiKeyRevoke: (id: string) => `/integrations/keys/${encodeURIComponent(id)}/revoke`,
  apiKeyRenew: (id: string) => `/integrations/keys/${encodeURIComponent(id)}/renew`,
  integrationNoticeRead: (id: string) => `/integrations/notices/${encodeURIComponent(id)}/read`,
  mfaSetup: (userId: string) => `/users/${encodeURIComponent(userId)}/mfa`,
  mfaConfirm: (userId: string) => `/users/${encodeURIComponent(userId)}/mfa/confirm`,
  newPassword: (userId: string) => `/users/${encodeURIComponent(userId)}/password`,
  /** PUT { password?, verificationCode?, actionHeaders? } — só escrita, sem resposta com os valores. */
  cameraSecrets: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/secrets`,
  /** POST → { username, password, verificationCode }; o servidor confere a permissão e registra no histórico. */
  cameraReveal: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/secrets/reveal`,
  /** POST { camera, secrets } → ConnectionTest (sem salvar). */
  cameraTest: '/cameras/test-connection',
  /** GET → CameraHealth. */
  cameraHealth: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/health`,
  /** POST → reinicia a transmissão. */
  cameraRestart: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/restart`,
  /** GET → minhas preferências de aviso; PATCH com as mudanças. */
  myAlertPrefs: '/me/alert-prefs',
  /** POST { classification, reason?, note? } → ocorrência atualizada (resolve e libera a central). */
  eventClassify: (eventId: string) => `/events/${encodeURIComponent(eventId)}/classify`,
  eventDispatch: (eventId: string) => `/events/${encodeURIComponent(eventId)}/dispatch`,
  /** POST { ruleId? } → ocorrência de teste. */
  alertSimulate: '/alerts/simulate',
  /** PUT { token } — só escrita. */
  centralToken: (id: string) => `/monitoring-centrals/${encodeURIComponent(id)}/token`,
  centralTest: (id: string) => `/monitoring-centrals/${encodeURIComponent(id)}/test`,
  /** POST ClipRequest → Clip (o servidor numera o protocolo e coloca na fila). */
  clipCreate: '/clips',
  timelapseCreate: '/timelapses',
  /** POST { cameraId? } → { url, filename }; registra o download. */
  fileDownload: (kind: string, id: string) => `/${kind}/${encodeURIComponent(id)}/download`,
  /** POST { hours, password? } → ShareLink & { url }. */
  fileLinks: (kind: string, id: string) => `/${kind}/${encodeURIComponent(id)}/links`,
  fileLink: (kind: string, id: string, linkId: string) => `/${kind}/${encodeURIComponent(id)}/links/${encodeURIComponent(linkId)}`,
  /** POST { validUntil } */
  fileExtend: (kind: string, id: string) => `/${kind}/${encodeURIComponent(id)}/extend`,
  fileRetry: (kind: string, id: string) => `/${kind}/${encodeURIComponent(id)}/retry`,
  /** PUT/DELETE → destrava a conta. Body { reason }. */
  userUnlock: (userId: string) => `/users/${encodeURIComponent(userId)}/unlock`,
  /** POST VideoHit (começo, continua, fim); o servidor junta numa sessão. */
  auditVideo: '/audit/video',
  /** POST { path, title }. */
  auditPage: '/audit/page',
  /** POST { action, targetId }. */
  auditSensitive: '/audit/sensitive',
  auditOpen: (id: string) => `/audit/${encodeURIComponent(id)}/open`,
  /** GET ?companyId= → { ok, checked, brokenAt, lastSeq }. */
  auditVerify: (companyId: string | null) => `/audit/verify${companyId ? '?companyId=' + encodeURIComponent(companyId) : ''}`,
  /** POST { format, filter } → { filename, mime, content, rows, hash } (exportação grande: o servidor avisa quando ficar pronta). */
  auditExport: '/audit/export',
  auditUndo: (id: string) => `/audit/${encodeURIComponent(id)}/undo`,
  /** PATCH { status, note }. */
  securityAlert: (id: string) => `/security-alerts/${encodeURIComponent(id)}`,
  requestDirectory: '/access-requests/directory',
  /** POST { kind: 'camera', ...CameraRequestInput } ou { kind: 'permission', permission, reason }. */
  requestCreate: '/access-requests',
  /** POST AccountRequestInput, sem login. */
  requestAccount: '/public/account-requests',
  requestSeen: (id: string) => `/access-requests/${encodeURIComponent(id)}/seen`,
  /** POST RequestDecision. */
  requestDecide: (id: string) => `/access-requests/${encodeURIComponent(id)}/decision`,
  requestRevoke: (id: string) => `/access-requests/${encodeURIComponent(id)}/revoke`,
  requestCancel: (id: string) => `/access-requests/${encodeURIComponent(id)}/cancel`,
  requestGrant: (id: string) => `/access-requests/${encodeURIComponent(id)}/grant`,
  /** POST { reason, note, until } → Maintenance. */
  maintenanceStart: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/maintenance`,
  maintenanceEnd: (id: string) => `/health/maintenances/${encodeURIComponent(id)}/end`,
  /** POST TicketInput → Ticket. */
  ticketCreate: '/health/tickets',
  /** PATCH { status?, note? } → Ticket ("resolved" vira "verifying" se a verificação não passou). */
  ticket: (id: string) => `/health/tickets/${encodeURIComponent(id)}`,
  /** PUT { enabled, reason }. */
  cameraCheck: (cameraId: string, check: string) => `/cameras/${encodeURIComponent(cameraId)}/checks/${encodeURIComponent(check)}`,
  cameraReference: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/reference`,
  cameraReboot: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/reboot`,
  /** POST { month, unitKeys } → AvailabilityReportData (fica no registro de atividades). */
  healthReport: '/health/report',
  serverCameras: (id: string) => `/video-servers/${encodeURIComponent(id)}/cameras`,
  /** POST { serverId }. */
  cameraMove: (cameraId: string) => `/cameras/${encodeURIComponent(cameraId)}/move`,
  /** POST cria; PUT altera. */
  watchCreate: '/watchlists',
  watch: (id: string) => `/watchlists/${encodeURIComponent(id)}`,
  /** POST { validUntil, reason }. */
  watchRenew: (id: string) => `/watchlists/${encodeURIComponent(id)}/renew`,
  /** POST { status, reason }. */
  watchStatus: (id: string) => `/watchlists/${encodeURIComponent(id)}/status`,
  /** POST { rows }. */
  watchImport: '/watchlists/import',
  /** POST { src } → qualidade da foto (rosto visível, de frente, nítido). */
  watchPhotoCheck: '/watchlists/photos/check',
  /** GET → fotos da pessoa (registrado no servidor). */
  watchPhotos: (id: string) => `/watchlists/${encodeURIComponent(id)}/photos`,
  watchHitView: (id: string) => `/watchlists/hits/${encodeURIComponent(id)}`,
  /** POST WatchAnswer. */
  watchHitAnswer: (id: string) => `/watchlists/hits/${encodeURIComponent(id)}/answer`,
  /** POST { status, note }. */
  plateCloneAnswer: (id: string) => `/plates/clones/${encodeURIComponent(id)}/answer`,
  /** Deve responder { kind: 'webrtc' | 'hls' | 'mjpeg' | 'file', url } (veja StreamSource em types.ts). */
  live: (cameraId: string, quality: string) => `/cameras/${encodeURIComponent(cameraId)}/stream?quality=${quality}`,
  playback: (cameraId: string, start: string) => `/cameras/${encodeURIComponent(cameraId)}/playback?start=${encodeURIComponent(start)}`
};

/** Converte um registro do servidor para o formato das telas. Hoje: sem conversão. */
export function fromServer<K extends CollectionName>(_name: K, record: unknown): ItemOf<K> {
  return record as ItemOf<K>;
}
/** Converte um registro das telas para o formato do servidor. Hoje: sem conversão. */
export function toServer<K extends CollectionName>(_name: K, record: Partial<ItemOf<K>>): unknown {
  return record;
}

const TOKEN_KEY = 'nuvmi-vision-token';

export function createHttpApi(config: HttpConfig): NuvmiApi {
  const base = config.baseUrl.replace(/\/+$/, '');
  let token: string | null = null;
  try { token = sessionStorage.getItem(TOKEN_KEY); } catch { /* sem armazenamento */ }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers);
    if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    let response: Response;
    try {
      response = await fetch(base + path, { ...init, headers, credentials: 'include' });
    } catch {
      throw new ApiError('Não foi possível falar com o servidor. Verifique a conexão.');
    }
    if (response.status === 401) {
      window.dispatchEvent(new CustomEvent('nuvmi:session-expired'));
      throw new ApiError('Sua sessão expirou.', 401);
    }
    if (!response.ok) {
      let message = `Erro ${response.status} no servidor.`;
      try { const body = await response.json(); if (body?.message) message = String(body.message); } catch { /* corpo vazio */ }
      throw new ApiError(message, response.status);
    }
    if (response.status === 204) return undefined as T;
    const type = response.headers.get('Content-Type') || '';
    return (type.includes('json') ? response.json() : response.text()) as Promise<T>;
  }

  const json = (body: unknown) => JSON.stringify(body);
  const setToken = (value: string | undefined | null) => {
    token = value || null;
    try { if (token) sessionStorage.setItem(TOKEN_KEY, token); else sessionStorage.removeItem(TOKEN_KEY); } catch { /* sem armazenamento */ }
  };

  return {
    mode: 'http',
    auth: {
      async session() {
        try { return await request<Session>(ENDPOINTS.session); } catch (error) {
          if (error instanceof ApiError && error.status === 401) return null;
          throw error;
        }
      },
      async login(email, password) {
        const session = await request<Session>(ENDPOINTS.login, { method: 'POST', body: json({ email, password }) });
        setToken(session.token);
        return session;
      },
      async impersonate(userId, reason) {
        const session = await request<Session>(ENDPOINTS.impersonate, { method: 'POST', body: json({ userId, reason }) });
        setToken(session.token);
        return session;
      },
      async stopImpersonation() {
        const session = await request<Session>(ENDPOINTS.stopImpersonation, { method: 'POST' });
        setToken(session.token);
        return session;
      },
      async logout() { try { await request(ENDPOINTS.logout, { method: 'POST' }); } finally { setToken(null); } },
      async requestPasswordReset(email) { await request(ENDPOINTS.passwordReset, { method: 'POST', body: json({ email }) }); },
      async resetPassword(resetToken, password) { await request(ENDPOINTS.passwordResetConfirm, { method: 'POST', body: json({ token: resetToken, password }) }); }
    },
    async list(name) {
      const rows = await request<unknown[]>(ENDPOINTS.collections[name]);
      return rows.map(row => fromServer(name, row)) as never;
    },
    async get(name, id) {
      try { return fromServer(name, await request(`${ENDPOINTS.collections[name]}/${encodeURIComponent(id)}`)); } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
    async create(name, item) {
      return fromServer(name, await request(ENDPOINTS.collections[name], { method: 'POST', body: json(toServer(name, item as never)) }));
    },
    async update(name, id, patch) {
      return fromServer(name, await request(`${ENDPOINTS.collections[name]}/${encodeURIComponent(id)}`, { method: 'PATCH', body: json(toServer(name, patch)) }));
    },
    async remove(name, id) { await request(`${ENDPOINTS.collections[name]}/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    eventSummary: () => request<EventSummary>(ENDPOINTS.eventSummary),
    settings: {
      get: () => request<Settings>(ENDPOINTS.settings),
      update: patch => request<Settings>(ENDPOINTS.settings, { method: 'PATCH', body: json(patch) })
    },
    profile: {
      get: () => request<Profile>(ENDPOINTS.profile),
      update: patch => request<Profile>(ENDPOINTS.profile, { method: 'PATCH', body: json(patch) })
    },
    video: {
      async live(cameraId, quality) {
        try { return withToken(await request<StreamSource>(ENDPOINTS.live(cameraId, quality)), token); } catch (error) {
          return { kind: 'unavailable', reason: error instanceof Error ? error.message : 'Vídeo indisponível' };
        }
      },
      async playback(cameraId, startIso) {
        try { return withToken(await request<StreamSource>(ENDPOINTS.playback(cameraId, startIso)), token); } catch (error) {
          return { kind: 'unavailable', reason: error instanceof Error ? error.message : 'Gravação indisponível' };
        }
      }
    },
    security: {
      mfaSetup: userId => request(ENDPOINTS.mfaSetup(userId), { method: 'POST' }),
      async mfaConfirm(userId, code) { await request(ENDPOINTS.mfaConfirm(userId), { method: 'POST', body: json({ code }) }); },
      async mfaReset(userId) { await request(ENDPOINTS.mfaSetup(userId), { method: 'DELETE' }); },
      async sendNewPassword(userId) { await request(ENDPOINTS.newPassword(userId), { method: 'POST' }); },
      async unlock(userId, reason) { await request(ENDPOINTS.userUnlock(userId), { method: 'POST', body: json({ reason }) }); }
    },
    cameras: {
      async saveSecrets(cameraId, secrets) { await request(ENDPOINTS.cameraSecrets(cameraId), { method: 'PUT', body: json(secrets) }); },
      revealSecrets: cameraId => request(ENDPOINTS.cameraReveal(cameraId), { method: 'POST' }),
      testConnection: (camera, secrets) => request(ENDPOINTS.cameraTest, { method: 'POST', body: json({ camera, secrets }) }),
      health: cameraId => request(ENDPOINTS.cameraHealth(cameraId)),
      async restartStream(cameraId) { await request(ENDPOINTS.cameraRestart(cameraId), { method: 'POST' }); }
    },
    clips: {
      create: draft => request(ENDPOINTS.clipCreate, { method: 'POST', body: json(draft) }),
      createTimelapse: draft => request(ENDPOINTS.timelapseCreate, { method: 'POST', body: json(draft) }),
      download: (kind, id, cameraId) => request(ENDPOINTS.fileDownload(kind, id), { method: 'POST', body: json({ cameraId }) }),
      createLink: (kind, id, options) => request(ENDPOINTS.fileLinks(kind, id), { method: 'POST', body: json(options) }),
      async revokeLink(kind, id, linkId) { await request(ENDPOINTS.fileLink(kind, id, linkId), { method: 'DELETE' }); },
      async extend(kind, id, validUntil) { await request(ENDPOINTS.fileExtend(kind, id), { method: 'POST', body: json({ validUntil }) }); },
      async retry(kind, id) { await request(ENDPOINTS.fileRetry(kind, id), { method: 'POST' }); }
    },
    alerts: {
      myPrefs: () => request(ENDPOINTS.myAlertPrefs),
      savePrefs: patch => request(ENDPOINTS.myAlertPrefs, { method: 'PATCH', body: json(patch) }),
      classify: (eventId, classification, reason, note) => request(ENDPOINTS.eventClassify(eventId), { method: 'POST', body: json({ classification, reason, note }) }),
      resendDispatch: eventId => request(ENDPOINTS.eventDispatch(eventId), { method: 'POST' }),
      simulate: ruleId => request(ENDPOINTS.alertSimulate, { method: 'POST', body: json({ ruleId }) })
    },
    audit: {
      async trackVideo(hit) { await request(ENDPOINTS.auditVideo, { method: 'POST', body: json(hit), keepalive: hit.phase === 'stop' }); },
      async trackPage(path, title) { await request(ENDPOINTS.auditPage, { method: 'POST', body: json({ path, title }) }); },
      async sensitive(action, targetId) { await request(ENDPOINTS.auditSensitive, { method: 'POST', body: json({ action, targetId }) }); },
      async open(id) { await request(ENDPOINTS.auditOpen(id), { method: 'POST' }); },
      verify: companyId => request(ENDPOINTS.auditVerify(companyId)),
      exportFile: (format, filter) => request(ENDPOINTS.auditExport, { method: 'POST', body: json({ format, filter }) }),
      undo: id => request(ENDPOINTS.auditUndo(id), { method: 'POST' }),
      setAlert: (id, status, note) => request(ENDPOINTS.securityAlert(id), { method: 'PATCH', body: json({ status, note }) })
    },
    requests: {
      directory: () => request(ENDPOINTS.requestDirectory),
      createCamera: draft => request(ENDPOINTS.requestCreate, { method: 'POST', body: json({ kind: 'camera', ...draft }) }),
      createPermission: (permission, reason) => request(ENDPOINTS.requestCreate, { method: 'POST', body: json({ kind: 'permission', permission, reason }) }),
      requestAccount: draft => request(ENDPOINTS.requestAccount, { method: 'POST', body: json(draft) }),
      async markSeen(id) { await request(ENDPOINTS.requestSeen(id), { method: 'POST' }); },
      decide: (id, decision) => request(ENDPOINTS.requestDecide(id), { method: 'POST', body: json(decision) }),
      revoke: id => request(ENDPOINTS.requestRevoke(id), { method: 'POST' }),
      async cancel(id) { await request(ENDPOINTS.requestCancel(id), { method: 'POST' }); },
      grant: id => request(ENDPOINTS.requestGrant(id))
    },
    health: {
      setMaintenance: (cameraId, draft) => request(ENDPOINTS.maintenanceStart(cameraId), { method: 'POST', body: json(draft) }),
      async endMaintenance(id) { await request(ENDPOINTS.maintenanceEnd(id), { method: 'POST' }); },
      openTicket: draft => request(ENDPOINTS.ticketCreate, { method: 'POST', body: json(draft) }),
      updateTicket: (id, patch) => request(ENDPOINTS.ticket(id), { method: 'PATCH', body: json(patch) }),
      async setCheck(cameraId, check, enabled, reason) { await request(ENDPOINTS.cameraCheck(cameraId, check), { method: 'PUT', body: json({ enabled, reason }) }); },
      async useAsReference(cameraId) { await request(ENDPOINTS.cameraReference(cameraId), { method: 'POST' }); },
      async restartCamera(cameraId) { await request(ENDPOINTS.cameraReboot(cameraId), { method: 'POST' }); },
      report: (month, unitKeys) => request(ENDPOINTS.healthReport, { method: 'POST', body: json({ month, unitKeys }) }),
      serverCameras: id => request(ENDPOINTS.serverCameras(id)),
      async moveCamera(cameraId, serverId) { await request(ENDPOINTS.cameraMove(cameraId), { method: 'POST', body: json({ serverId }) }); }
    },
    watch: {
      create: draft => request(ENDPOINTS.watchCreate, { method: 'POST', body: json(draft) }),
      update: (id, draft) => request(ENDPOINTS.watch(id), { method: 'PUT', body: json(draft) }),
      renew: (id, validUntil, reason) => request(ENDPOINTS.watchRenew(id), { method: 'POST', body: json({ validUntil, reason }) }),
      setStatus: (id, status, reason) => request(ENDPOINTS.watchStatus(id), { method: 'POST', body: json({ status, reason }) }),
      importPlates: rows => request(ENDPOINTS.watchImport, { method: 'POST', body: json({ rows }) }),
      checkPhoto: src => request(ENDPOINTS.watchPhotoCheck, { method: 'POST', body: json({ src }) }),
      photos: id => request(ENDPOINTS.watchPhotos(id)),
      hitView: id => request(ENDPOINTS.watchHitView(id)),
      answerHit: (id, answer) => request(ENDPOINTS.watchHitAnswer(id), { method: 'POST', body: json(answer) }),
      answerClone: (id, answer) => request(ENDPOINTS.plateCloneAnswer(id), { method: 'POST', body: json(answer) })
    },
    reports: {
      context: companyId => request(`${ENDPOINTS.reportContext}${companyId ? `?companyId=${encodeURIComponent(companyId)}` : ''}`),
      movement: filter => request(ENDPOINTS.reportRun('movement'), { method: 'POST', body: json(filter) }),
      frequent: query => request(ENDPOINTS.reportRun('frequent'), { method: 'POST', body: json(query) }),
      convoy: query => request(ENDPOINTS.reportRun('convoy'), { method: 'POST', body: json(query) }),
      samePoints: query => request(ENDPOINTS.reportRun('same-points'), { method: 'POST', body: json(query) }),
      heatmap: filter => request(ENDPOINTS.reportRun('heatmap'), { method: 'POST', body: json(filter) }),
      passages: query => request(ENDPOINTS.platePassages, { method: 'POST', body: json(query) }),
      quality: companyId => request(ENDPOINTS.reportRun('quality'), { method: 'POST', body: json({ companyId: companyId ?? null }) }),
      readsToFix: filter => request(ENDPOINTS.reportRun('reads-to-fix'), { method: 'POST', body: json(filter) }),
      correctRead: (readId, value) => request(ENDPOINTS.plateCorrect(readId), { method: 'POST', body: json({ plate: value }) }),
      registerVehicle: input => request(ENDPOINTS.vehicleCreate, { method: 'POST', body: json(input) }),
      exportReport: input => request(ENDPOINTS.reportExport, { method: 'POST', body: json(input) }),
      createSchedule: input => request(ENDPOINTS.reportSchedule(), { method: 'POST', body: json(input) }),
      updateSchedule: (id, input) => request(ENDPOINTS.reportSchedule(id), { method: 'PATCH', body: json(input) }),
      async removeSchedule(id) { await request(ENDPOINTS.reportSchedule(id), { method: 'DELETE' }); }
    },
    search: {
      context: companyId => request(`${ENDPOINTS.searchContext}${companyId ? `?companyId=${encodeURIComponent(companyId)}` : ''}`),
      describe: (text, companyId) => request(ENDPOINTS.searchRun('describe'), { method: 'POST', body: json({ text, companyId: companyId ?? null }) }),
      description: input => request(ENDPOINTS.searchRun('description'), { method: 'POST', body: json(input) }),
      // O servidor real recebe o arquivo (multipart); aqui o contrato leva só nome e tamanho, como a demonstração.
      uploadPhoto: (file, companyId) => request(ENDPOINTS.searchUpload, { method: 'POST', body: json({ ...file, companyId: companyId ?? null }) }),
      trail: (searchId, hitId) => request(ENDPOINTS.searchRun('trail'), { method: 'POST', body: json({ searchId, hitId }) }),
      rate: (searchId, hitId, useful, reason) => request(ENDPOINTS.searchRun('rate'), { method: 'POST', body: json({ searchId, hitId, useful, reason: reason ?? null }) }),
      history: () => request(ENDPOINTS.collections.searches),
      save: input => request(ENDPOINTS.searchSaved(), { method: 'POST', body: json(input) }),
      async removeSaved(id) { await request(ENDPOINTS.searchSaved(id), { method: 'DELETE' }); },
      plates: query => request(ENDPOINTS.searchRun('plates'), { method: 'POST', body: json(query) }),
      exportPlates: (query, format) => request(ENDPOINTS.searchRun('plates/export'), { method: 'POST', body: json({ query, format }) }),
      faces: input => request(ENDPOINTS.searchRun('faces'), { method: 'POST', body: json(input) }),
      exportFaces: id => request(`${ENDPOINTS.collections.faceSearches}/${encodeURIComponent(id)}/export`, { method: 'POST' }),
      setSensitive: (companyId, on) => request(ENDPOINTS.searchSensitive(companyId), { method: 'PUT', body: json({ on }) }),
      sceneCount: query => request(ENDPOINTS.searchRun('scene-count'), { method: 'POST', body: json(query) }),
      sceneHeat: query => request(ENDPOINTS.searchRun('scene-heat'), { method: 'POST', body: json(query) })
    },
    map: {
      cameras: b => request(`${ENDPOINTS.mapCameras}?north=${b.north}&south=${b.south}&east=${b.east}&west=${b.west}`)
    },
    organization: {
      savePoint: (input, id) => request(ENDPOINTS.point(id), { method: id ? 'PATCH' : 'POST', body: json(input) }),
      async removePoint(id) { await request(ENDPOINTS.point(id), { method: 'DELETE' }); },
      moveCameras: (cameraIds, pointId) => request(ENDPOINTS.pointMove, { method: 'POST', body: json({ cameraIds, pointId }) }),
      tagCameras: (cameraIds, add, remove) => request(ENDPOINTS.cameraTags, { method: 'POST', body: json({ cameraIds, add, remove }) }),
      placeCamera: (cameraId, placement) => request(ENDPOINTS.cameraPlacement(cameraId), { method: 'PUT', body: json(placement) }),
      saveRegion: (input, id) => request(ENDPOINTS.region(id), { method: id ? 'PATCH' : 'POST', body: json(input) }),
      async removeRegion(id) { await request(ENDPOINTS.region(id), { method: 'DELETE' }); },
      lookupCep: cep => request(ENDPOINTS.geoCep(cep)),
      reverseGeocode: (lat, lng) => request(ENDPOINTS.geoReverse(lat, lng))
    },
    integrations: {
      createWebhook: input => request(ENDPOINTS.webhook(), { method: 'POST', body: json(input) }),
      updateWebhook: (id, input) => request(ENDPOINTS.webhook(id), { method: 'PATCH', body: json(input) }),
      async removeWebhook(id) { await request(ENDPOINTS.webhook(id), { method: 'DELETE' }); },
      newSecret: id => request(ENDPOINTS.webhookSecret(id), { method: 'POST' }),
      sendSample: input => request(ENDPOINTS.webhookSample, { method: 'POST', body: json(input) }),
      resend: id => request(ENDPOINTS.deliveryResend(id), { method: 'POST' }),
      createKey: input => request(ENDPOINTS.apiKey(), { method: 'POST', body: json(input) }),
      revokeKey: id => request(ENDPOINTS.apiKeyRevoke(id), { method: 'POST' }),
      renewKey: (id, days) => request(ENDPOINTS.apiKeyRenew(id), { method: 'POST', body: json({ days }) }),
      async readNotice(id) { await request(ENDPOINTS.integrationNoticeRead(id), { method: 'POST' }); }
    },
    centrals: {
      async saveToken(id, value) { await request(ENDPOINTS.centralToken(id), { method: 'PUT', body: json({ token: value }) }); },
      testSend: id => request(ENDPOINTS.centralTest(id), { method: 'POST' })
    },
    subscribe(listener) {
      if (!config.realtimeUrl) return () => {};
      let socket: WebSocket | null = null, closed = false, retry = 1000, timer: number | undefined;
      const connect = () => {
        const url = new URL(config.realtimeUrl!, window.location.href);
        if (token) url.searchParams.set('token', token);
        socket = new WebSocket(url);
        socket.onopen = () => { retry = 1000; };
        socket.onmessage = message => {
          try { listener(JSON.parse(String(message.data)) as RealtimeMessage); } catch { /* mensagem desconhecida */ }
        };
        socket.onclose = () => {
          if (closed) return;
          timer = window.setTimeout(connect, retry);
          retry = Math.min(retry * 2, 30000);
        };
      };
      connect();
      return () => { closed = true; window.clearTimeout(timer); socket?.close(); };
    }
  };
}

/** Passa o token também para o player, quando o vídeo vem do mesmo servidor. */
function withToken(source: StreamSource, token: string | null): StreamSource {
  if (!token || (source.kind !== 'webrtc' && source.kind !== 'hls')) return source;
  return { ...source, headers: { Authorization: `Bearer ${token}`, ...source.headers } };
}
