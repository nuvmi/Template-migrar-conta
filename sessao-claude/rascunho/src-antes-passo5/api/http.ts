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
    accessRequests: '/access-requests'
  } satisfies Record<CollectionName, string>,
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
