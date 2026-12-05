// Hooks que as telas usam para ler e alterar dados. Eles chamam o contrato NuvmiApi,
// guardam em cache (TanStack Query) e atualizam as telas quando algo muda.
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './index';
import type { MapBounds, AlertPrefs, CollectionName, Collections, EventClassification, ItemOf, Profile, RealtimeMessage, Settings, StreamQuality, CameraSecrets } from './types';
import type { AccountRequestInput, AuditExportFilter, CameraRequestInput, ClipRequest, FileKind, RequestDecision, TimelapseRequest, SimulatedRead, WatchAnswer, WatchImportInput, WatchInput } from './client';
import type { HealthCheck, MaintenanceReason, SecurityAlertKind, TicketStatus } from './types';
import type { HealthSimulation, TicketInput } from './client';
import type { ReportExportInput, ScheduleInput } from './client';
import type { ConvoyQuery, FrequentQuery, PassageQuery, RegisteredVehicle, ReportFilter, SamePointsQuery } from './types';
import type { DescriptionSearchInput, FaceSearchInput, PlateSearchQuery, RatingReason, SaveSearchInput, SceneCountQuery, SceneHeatQuery } from './types';
import type { ApiKeyInput, CameraPlacement, HookEvent, PointInput, RegionInput, WebhookInput } from './types';

export const keys = {
  collection: (name: CollectionName) => ['collection', name] as const,
  settings: ['settings'] as const,
  eventSummary: ['event-summary'] as const,
  profile: ['profile'] as const,
  session: ['session'] as const,
  live: (cameraId: string, quality: StreamQuality) => ['video', 'live', cameraId, quality] as const,
  playback: (cameraId: string, start: string) => ['video', 'playback', cameraId, start] as const
};

const EMPTY: never[] = [];

/** Lista completa de uma coleção (câmeras, eventos, usuários…). `data` nunca é undefined. */
export function useCollection<K extends CollectionName>(name: K) {
  const query = useQuery({ queryKey: keys.collection(name), queryFn: () => api.list(name) });
  return { ...query, data: (query.data ?? EMPTY) as Collections[K] };
}

/** Um registro pelo id. Lê da lista em cache, então não faz chamada extra quando a lista já foi carregada. */
export function useItem<K extends CollectionName>(name: K, id: string | undefined) {
  const { data, isLoading, error } = useCollection(name);
  const item = useMemo(() => (id ? (data as Array<ItemOf<K>>).find(x => x.id === id) ?? null : null), [data, id]);
  return { data: item, isLoading, error };
}

/** Criar, alterar e remover registros de uma coleção. Cada função devolve uma Promise. */
export function useCollectionActions<K extends CollectionName>(name: K) {
  const client = useQueryClient();
  const refresh = useCallback(async () => {
    await client.invalidateQueries({ queryKey: keys.collection(name) });
    if (name === 'events') await client.invalidateQueries({ queryKey: keys.eventSummary });
  }, [client, name]);
  const create = useMutation({ mutationFn: (item: Omit<ItemOf<K>, 'id'> & { id?: string }) => api.create(name, item), onSuccess: refresh });
  const update = useMutation({ mutationFn: ({ id, patch }: { id: string; patch: Partial<ItemOf<K>> }) => api.update(name, id, patch), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => api.remove(name, id), onSuccess: refresh });
  return useMemo(() => ({
    create: create.mutateAsync,
    update: (id: string, patch: Partial<ItemOf<K>>) => update.mutateAsync({ id, patch }),
    remove: remove.mutateAsync,
    isSaving: create.isPending || update.isPending || remove.isPending
  }), [create.mutateAsync, update.mutateAsync, remove.mutateAsync, create.isPending, update.isPending, remove.isPending]);
}

/** Verdadeiro depois da primeira pintura da tela (ou quando o navegador fica livre). */
export function useAfterPaint() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let done = false;
    const go = () => { if (!done) { done = true; setReady(true); } };
    const idle = typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(go, { timeout: 1200 }) : undefined;
    const timer = window.setTimeout(go, 1200);
    return () => { done = true; window.clearTimeout(timer); if (idle !== undefined) window.cancelIdleCallback?.(idle); };
  }, []);
  return ready;
}

/**
 * Contadores do topo e do menu (ocorrências em aberto, ponto do sino).
 * Só pede depois que a tela aparece, para não atrasar a abertura.
 */
export function useEventSummary() {
  const ready = useAfterPaint();
  const query = useQuery({ queryKey: keys.eventSummary, queryFn: () => api.eventSummary(), enabled: ready, staleTime: 30_000 });
  return query.data ?? { open: 0, hasNew: false };
}

export function useSettings() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: keys.settings, queryFn: () => api.settings.get() });
  const mutation = useMutation({ mutationFn: (patch: Partial<Settings>) => api.settings.update(patch), onSuccess: data => client.setQueryData(keys.settings, data) });
  return { ...query, update: mutation.mutateAsync, isSaving: mutation.isPending };
}

export function useProfile() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: keys.profile, queryFn: () => api.profile.get() });
  const mutation = useMutation({
    mutationFn: (patch: Partial<Profile>) => api.profile.update(patch),
    onSuccess: data => { client.setQueryData(keys.profile, data); client.invalidateQueries({ queryKey: keys.session }); }
  });
  return { ...query, update: mutation.mutateAsync, isSaving: mutation.isPending };
}

export function useSession() {
  return useQuery({ queryKey: keys.session, queryFn: () => api.auth.session(), staleTime: 60_000 });
}

export function useAuthActions() {
  const client = useQueryClient();
  return useMemo(() => ({
    async login(email: string, password: string) {
      const session = await api.auth.login(email, password);
      client.setQueryData(keys.session, session);
      await client.invalidateQueries({ predicate: q => q.queryKey[0] !== 'session' });
      return session;
    },
    /** Suporte: entra como outro usuário. Todas as telas recarregam com o acesso dele. */
    async impersonate(userId: string, reason: string) {
      const session = await api.auth.impersonate(userId, reason);
      client.setQueryData(keys.session, session);
      await client.invalidateQueries({ predicate: q => q.queryKey[0] !== 'session' });
      return session;
    },
    async stopImpersonation() {
      const session = await api.auth.stopImpersonation();
      client.setQueryData(keys.session, session);
      await client.invalidateQueries({ predicate: q => q.queryKey[0] !== 'session' });
      return session;
    },
    async logout() {
      await api.auth.logout();
      client.setQueryData(keys.session, null);
      client.removeQueries({ predicate: q => q.queryKey[0] !== 'session' });
    },
    requestPasswordReset: (email: string) => api.auth.requestPasswordReset(email),
    resetPassword: (token: string, password: string) => api.auth.resetPassword(token, password)
  }), [client]);
}

/** Fonte de vídeo ao vivo de uma câmera. */
export function useLiveSource(cameraId: string | undefined, quality: StreamQuality = 'sub') {
  return useQuery({
    queryKey: keys.live(cameraId || '', quality),
    queryFn: () => api.video.live(cameraId!, quality),
    enabled: !!cameraId,
    staleTime: 30_000
  });
}

/** Fonte de vídeo de uma gravação. */
export function usePlaybackSource(cameraId: string | undefined, startIso: string) {
  return useQuery({
    queryKey: keys.playback(cameraId || '', startIso),
    queryFn: () => api.video.playback(cameraId!, startIso),
    enabled: !!cameraId
  });
}

/** Aplica no cache as mensagens do canal em tempo real. Fica montado uma vez, no App. */
export function useRealtime() {
  const client = useQueryClient();
  useEffect(() => api.subscribe(message => applyRealtime(client, message)), [client]);
}

export function applyRealtime(client: QueryClient, message: RealtimeMessage) {
  switch (message.type) {
    case 'event.created':
    case 'event.updated':
      client.setQueryData<Collections['events']>(keys.collection('events'), old => {
        if (!old) return old;
        const rest = old.filter(x => x.id !== message.event.id);
        return message.type === 'event.created' ? [message.event, ...rest] : old.map(x => (x.id === message.event.id ? message.event : x));
      });
      client.invalidateQueries({ queryKey: keys.eventSummary });
      break;
    case 'camera.status':
      client.setQueryData<Collections['cameras']>(keys.collection('cameras'), old =>
        old?.map(c => (c.id === message.cameraId ? { ...c, status: message.status } : c)));
      client.invalidateQueries({ queryKey: ['video', 'live', message.cameraId] });
      break;
    case 'invalidate':
      client.invalidateQueries({ queryKey: keys.collection(message.collection) });
      if (message.collection === 'events') client.invalidateQueries({ queryKey: keys.eventSummary });
      break;
  }
}

/** Ações de segurança da conta de um usuário (autenticador e senha). Atualiza a lista de usuários depois. */
export function useSecurityActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = () => client.invalidateQueries({ queryKey: keys.collection('users') });
    return {
      mfaSetup: (userId: string) => api.security.mfaSetup(userId),
      async mfaConfirm(userId: string, code: string) { await api.security.mfaConfirm(userId, code); await refresh(); },
      async mfaReset(userId: string) { await api.security.mfaReset(userId); await refresh(); },
      sendNewPassword: (userId: string) => api.security.sendNewPassword(userId)
    };
  }, [client]);
}

/** Ações próprias de câmera (credenciais, teste de conexão, reinício). Atualiza a lista e o histórico depois. */
export function useCameraActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = () => Promise.all([
      client.invalidateQueries({ queryKey: keys.collection('cameras') }),
      client.invalidateQueries({ queryKey: keys.collection('audit') })
    ]);
    return {
      async saveSecrets(cameraId: string, secrets: CameraSecrets) { await api.cameras.saveSecrets(cameraId, secrets); await refresh(); },
      async revealSecrets(cameraId: string) { const r = await api.cameras.revealSecrets(cameraId); await refresh(); return r; },
      testConnection: (camera: Record<string, unknown>, secrets: CameraSecrets) => api.cameras.testConnection(camera, secrets),
      async restartStream(cameraId: string) { await api.cameras.restartStream(cameraId); await refresh(); }
    };
  }, [client]);
}

/** Saúde de uma câmera (atualiza a cada minuto enquanto a tela está aberta). */
export function useCameraHealth(cameraId: string | undefined) {
  return useQuery({ queryKey: ['camera-health', cameraId], queryFn: () => api.cameras.health(cameraId!), enabled: !!cameraId, refetchInterval: 60_000 });
}

/**
 * Cortes e timelapses (Passo 2). As listas vêm de useCollection('clips' | 'timelapses');
 * enquanto houver algo na fila ou gerando, use `useFileProgress` para atualizar sozinho.
 */
export function useClipActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = (kind: FileKind) => Promise.all([
      client.invalidateQueries({ queryKey: keys.collection(kind) }),
      client.invalidateQueries({ queryKey: keys.collection('events') }),
      client.invalidateQueries({ queryKey: keys.collection('audit') })
    ]);
    return {
      async create(draft: ClipRequest) { const c = await api.clips.create(draft); await refresh('clips'); return c; },
      async createTimelapse(draft: TimelapseRequest) { const t = await api.clips.createTimelapse(draft); await refresh('timelapses'); return t; },
      async download(kind: FileKind, id: string, cameraId?: string) { const r = await api.clips.download(kind, id, cameraId); await refresh(kind); return r; },
      async createLink(kind: FileKind, id: string, options: { hours: number; password?: string }) { const r = await api.clips.createLink(kind, id, options); await refresh(kind); return r; },
      async revokeLink(kind: FileKind, id: string, linkId: string) { await api.clips.revokeLink(kind, id, linkId); await refresh(kind); },
      async extend(kind: FileKind, id: string, validUntil: string | null) { await api.clips.extend(kind, id, validUntil); await refresh(kind); },
      async retry(kind: FileKind, id: string) { await api.clips.retry(kind, id); await refresh(kind); },
      async remove(kind: FileKind, id: string) { await api.remove(kind, id); await refresh(kind); }
    };
  }, [client]);
}

/** Atualiza a lista a cada 2 s enquanto algum corte ou timelapse estiver na fila ou gerando. */
export function useFileProgress<K extends FileKind>(kind: K) {
  const query = useQuery({
    queryKey: keys.collection(kind),
    queryFn: () => api.list(kind),
    refetchInterval: q => ((q.state.data as Array<{ status: string }> | undefined)?.some(x => ['queued', 'processing', 'generating'].includes(x.status)) ? 2000 : false)
  });
  return { ...query, data: (query.data ?? EMPTY) as Collections[K] };
}

export const alertKeys = { prefs: ['alert-prefs'] as const };

/** Preferências de aviso de quem está logado (Passo 3). */
export function useMyAlertPrefs() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: alertKeys.prefs, queryFn: () => api.alerts.myPrefs(), staleTime: 30_000 });
  const mutation = useMutation({
    mutationFn: (patch: Partial<Omit<AlertPrefs, 'id'>>) => api.alerts.savePrefs(patch),
    onSuccess: data => client.setQueryData(alertKeys.prefs, data)
  });
  return { ...query, save: mutation.mutateAsync, isSaving: mutation.isPending };
}

/** Classificar ocorrência, reenviar à central e simular um disparo. */
export function useAlertActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = () => Promise.all([
      client.invalidateQueries({ queryKey: keys.collection('events') }),
      client.invalidateQueries({ queryKey: keys.eventSummary })
    ]);
    return {
      async classify(eventId: string, classification: EventClassification, reason?: string, note?: string) { const e = await api.alerts.classify(eventId, classification, reason, note); await refresh(); return e; },
      async resendDispatch(eventId: string) { const e = await api.alerts.resendDispatch(eventId); await refresh(); return e; },
      async simulate(ruleId?: string) { const e = await api.alerts.simulate(ruleId); await refresh(); return e; }
    };
  }, [client]);
}

/** Centrais de monitoramento: token (só escrita) e envio de teste. */
export function useCentralActions() {
  const client = useQueryClient();
  return useMemo(() => ({
    async saveToken(id: string, token: string) { await api.centrals.saveToken(id, token); await client.invalidateQueries({ queryKey: keys.collection('centrals') }); },
    testSend: (id: string) => api.centrals.testSend(id)
  }), [client]);
}

// ---------- Passo 4: registro de atividades e solicitações de acesso ----------

/** Ações do registro de atividades. A lista vem de useCollection('audit') e os avisos de useCollection('securityAlerts'). */
export function useAuditActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = (...names: CollectionName[]) => Promise.all(['audit' as const, ...names].map(n => client.invalidateQueries({ queryKey: keys.collection(n) })));
    return {
      async open(entryId: string) { await api.audit.open(entryId); await refresh(); },
      async sensitive(action: 'camera.rtsp.view', targetId: string) { await api.audit.sensitive(action, targetId); await refresh(); },
      verify: (companyId: string | null) => api.audit.verify(companyId),
      async exportFile(format: 'csv' | 'pdf', filter: AuditExportFilter) { const r = await api.audit.exportFile(format, filter); await refresh(); return r; },
      /** Desfaz e atualiza também a coleção do objeto (regra, grupo, usuário…). */
      async undo(entryId: string) { const r = await api.audit.undo(entryId); await client.invalidateQueries({ queryKey: ['collection'] }); return r; },
      async setAlert(alertId: string, status: 'seen' | 'resolved', note?: string) { const r = await api.audit.setAlert(alertId, status, note); await refresh('securityAlerts'); return r; },
      async unlock(userId: string, reason: string) { await api.security.unlock(userId, reason); await refresh('users', 'securityAlerts'); },
      /** Só na demonstração (api.audit.simulate existe só no mock). */
      simulate: api.audit.simulate ? async (kind: Extract<SecurityAlertKind, 'new_location' | 'failed_logins' | 'off_hours' | 'many_downloads'>) => { await api.audit.simulate!(kind); await refresh('securityAlerts', 'users'); } : undefined
    };
  }, [client]);
}

/** Selo de integridade da corrente de uma empresa (null = plataforma). */
export function useAuditSeal(companyId: string | null | undefined, enabled = true) {
  return useQuery({ queryKey: ['audit-seal', companyId ?? 'plataforma'], queryFn: () => api.audit.verify(companyId ?? null), enabled: enabled && companyId !== undefined, staleTime: 15_000 });
}

/**
 * Registra uma sessão de vídeo: avisa o começo, "continua assistindo" a cada 30 s e o fim.
 * O servidor junta tudo em UM registro. `position` (gravação) é o ponto que está sendo visto.
 */
export function useWatchTracking(cameraId: string | undefined, mode: 'live' | 'recording', active: boolean, position?: string, requestId?: string) {
  const pos = useRef(position);
  pos.current = position;
  useEffect(() => {
    if (!cameraId || !active) return;
    const hit = (phase: 'start' | 'beat' | 'stop') => { api.audit.trackVideo({ cameraId, mode, phase, position: pos.current, requestId }).catch(() => { /* registro não pode travar o vídeo */ }); };
    hit('start');
    const timer = window.setInterval(() => hit('beat'), 30_000);
    const leave = () => hit('stop');
    window.addEventListener('pagehide', leave);
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', leave); hit('stop'); };
  }, [cameraId, mode, active, requestId]);
}

/** Câmeras de outras empresas que dá para pedir. */
export function useRequestDirectory(enabled = true) {
  return useQuery({ queryKey: ['request-directory'], queryFn: () => api.requests.directory(), enabled, staleTime: 60_000 });
}

/** Ações dos pedidos de acesso. A lista vem de useCollection('accessRequests'). */
export function useRequestActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = (...names: CollectionName[]) => Promise.all(['accessRequests' as const, 'audit' as const, ...names].map(n => client.invalidateQueries({ queryKey: keys.collection(n) })));
    return {
      async createCamera(draft: CameraRequestInput) { const r = await api.requests.createCamera(draft); await refresh(); return r; },
      async createPermission(permission: string, reason: string) { const r = await api.requests.createPermission(permission, reason); await refresh(); return r; },
      requestAccount: (draft: AccountRequestInput) => api.requests.requestAccount(draft),
      async markSeen(id: string) { await api.requests.markSeen(id); await refresh(); },
      async decide(id: string, decision: RequestDecision) { const r = await api.requests.decide(id, decision); await refresh('users', 'groups', 'clips'); return r; },
      async revoke(id: string) { const r = await api.requests.revoke(id); await refresh(); return r; },
      async cancel(id: string) { await api.requests.cancel(id); await refresh(); }
    };
  }, [client]);
}

/** O que foi liberado num pedido (para quem pediu). */
export function useGrant(id: string | undefined) {
  return useQuery({ queryKey: ['grant', id], queryFn: () => api.requests.grant(id!), enabled: !!id, retry: false });
}

// ---------- Saúde das câmeras e servidores (Passo 5) ----------

/** Ações do painel de saúde. Depois de cada uma, as listas de saúde, câmeras e o registro são atualizados. */
export function useHealthActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = () => Promise.all((['cameraProblems', 'maintenances', 'tickets', 'healthNotices', 'cameras', 'events', 'audit', 'videoServers'] as CollectionName[])
      .map(n => client.invalidateQueries({ queryKey: keys.collection(n) })).concat(client.invalidateQueries({ queryKey: ['camera-health'] }), client.invalidateQueries({ queryKey: ['server-cameras'] }), client.invalidateQueries({ queryKey: keys.eventSummary })));
    const run = async <T,>(p: Promise<T>) => { const r = await p; await refresh(); return r; };
    return {
      setMaintenance: (cameraId: string, draft: { reason: MaintenanceReason; note: string; until: string }) => run(api.health.setMaintenance(cameraId, draft)),
      endMaintenance: (id: string) => run(api.health.endMaintenance(id)),
      openTicket: (draft: TicketInput) => run(api.health.openTicket(draft)),
      updateTicket: (id: string, patch: { status?: TicketStatus; note?: string }) => run(api.health.updateTicket(id, patch)),
      setCheck: (cameraId: string, check: HealthCheck, enabled: boolean, reason: string) => run(api.health.setCheck(cameraId, check, enabled, reason)),
      useAsReference: (cameraId: string) => run(api.health.useAsReference(cameraId)),
      restartCamera: (cameraId: string) => run(api.health.restartCamera(cameraId)),
      report: (month: string, unitKeys: string[]) => run(api.health.report(month, unitKeys)),
      moveCamera: (cameraId: string, serverId: string) => run(api.health.moveCamera(cameraId, serverId)),
      /** Só na demonstração (undefined com o servidor real). */
      simulate: api.health.simulate ? (kind: HealthSimulation, targetId: string) => run(api.health.simulate!(kind, targetId)) : undefined
    };
  }, [client]);
}

/** Ações das listas de alerta (Passo 6). Todas recarregam as listas, as ocorrências e o registro. */
export function useWatchActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = () => Promise.all((['watchEntries', 'watchHits', 'plateClones', 'plateReads', 'events', 'audit', 'clips'] as CollectionName[])
      .map(n => client.invalidateQueries({ queryKey: keys.collection(n) })).concat(client.invalidateQueries({ queryKey: ['watch-hit'] }), client.invalidateQueries({ queryKey: keys.eventSummary })));
    const run = async <T,>(p: Promise<T>) => { const r = await p; await refresh(); return r; };
    return {
      create: (draft: WatchInput) => run(api.watch.create(draft)),
      update: (id: string, draft: WatchInput) => run(api.watch.update(id, draft)),
      renew: (id: string, validUntil: string, reason: string) => run(api.watch.renew(id, validUntil, reason)),
      setStatus: (id: string, status: 'active' | 'paused' | 'closed', reason: string) => run(api.watch.setStatus(id, status, reason)),
      importPlates: (rows: WatchImportInput[]) => run(api.watch.importPlates(rows)),
      checkPhoto: (src: string) => api.watch.checkPhoto(src),
      /** Abre a galeria (fica no registro). */
      photos: (id: string) => run(api.watch.photos(id)),
      answerHit: (hitId: string, answer: WatchAnswer) => run(api.watch.answerHit(hitId, answer)),
      answerClone: (cloneId: string, answer: { status: 'clone' | 'not' | 'unsure'; note: string }) => run(api.watch.answerClone(cloneId, answer)),
      /** Só na demonstração (undefined com o servidor real). */
      simulateRead: api.watch.simulateRead ? (input: SimulatedRead) => run(api.watch.simulateRead!(input)) : undefined,
      simulateFace: api.watch.simulateFace ? (entryId: string, cameraId: string, similarity?: number) => run(api.watch.simulateFace!(entryId, cameraId, similarity)) : undefined
    };
  }, [client]);
}

/* ---------- Relatórios de placas (Passo 7) ---------- */

/** Empresas, filtro padrão, câmeras de placa, guarda das leituras e se o mapa de calor vale. */
export function useReportContext(companyId?: string | null) {
  return useQuery({ queryKey: ['report-context', companyId ?? null], queryFn: () => api.reports.context(companyId) });
}
/** Movimento de veículos (recalcula a cada minuto, para a hora em andamento). */
export function useMovementReport(filter: ReportFilter | null) {
  return useQuery({ queryKey: ['report', 'movement', filter], queryFn: () => api.reports.movement(filter!), enabled: !!filter, refetchInterval: 60_000 });
}
export function useFrequentReport(query: FrequentQuery | null) {
  return useQuery({ queryKey: ['report', 'frequent', query], queryFn: () => api.reports.frequent(query!), enabled: !!query });
}
export function useHeatmapReport(filter: ReportFilter | null) {
  return useQuery({ queryKey: ['report', 'heatmap', filter], queryFn: () => api.reports.heatmap(filter!), enabled: !!filter });
}
/** Passagens (lista de /ocr-lpr filtrada por horário e câmeras). */
export function usePlatePassages(query: PassageQuery | null) {
  return useQuery({ queryKey: ['report', 'passages', query], queryFn: () => api.reports.passages(query!), enabled: !!query });
}
/** Qualidade de leitura por câmera (24 h × 7 dias anteriores). */
export function usePlateQuality(companyId: string | null | undefined, enabled = true) {
  return useQuery({ queryKey: ['report', 'quality', companyId ?? null], queryFn: () => api.reports.quality(companyId), enabled });
}
export function useReadsToFix(filter: ReportFilter | null) {
  return useQuery({ queryKey: ['report', 'reads-to-fix', filter], queryFn: () => api.reports.readsToFix(filter!), enabled: !!filter });
}
/**
 * Ações dos relatórios. "Andaram juntos" e "Mesmos pontos" são ações (não consultas automáticas):
 * cada pesquisa pede motivo e vai para o registro de atividades, então só rodam no botão "Pesquisar".
 */
export function useReportActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = (...names: CollectionName[]) => Promise.all(names.map(n => client.invalidateQueries({ queryKey: keys.collection(n) }))
      .concat(client.invalidateQueries({ queryKey: ['report'] }), client.invalidateQueries({ queryKey: ['report-context'] })));
    const run = async <T,>(p: Promise<T>, ...names: CollectionName[]) => { const r = await p; await refresh('audit', ...names); return r; };
    return {
      convoy: (q: ConvoyQuery) => run(api.reports.convoy(q)),
      samePoints: (q: SamePointsQuery) => run(api.reports.samePoints(q)),
      correctRead: (readId: string, value: string) => run(api.reports.correctRead(readId, value), 'plateCorrections', 'watchHits', 'events'),
      registerVehicle: (input: Pick<RegisteredVehicle, 'plate' | 'kind' | 'label' | 'vehicle'> & { companyId?: string | null }) => run(api.reports.registerVehicle(input), 'registeredVehicles'),
      exportReport: (input: ReportExportInput) => run(api.reports.exportReport(input)),
      createSchedule: (input: ScheduleInput) => run(api.reports.createSchedule(input), 'reportSchedules', 'companies'),
      updateSchedule: (id: string, input: Partial<ScheduleInput> & { active?: boolean }) => run(api.reports.updateSchedule(id, input), 'reportSchedules', 'companies'),
      removeSchedule: (id: string) => run(api.reports.removeSchedule(id), 'reportSchedules'),
      /** Só na demonstração (undefined com o servidor real). */
      sendNow: api.reports.sendNow ? (id: string) => run(api.reports.sendNow!(id), 'reportSchedules') : undefined
    };
  }, [client]);
}

/* ---------- Busca avançada e IA (Passo 8) ---------- */

/** Empresas, câmeras (com cena e sentido), guarda e termos sensíveis para as telas de busca. */
export function useSearchContext(companyId?: string | null) {
  return useQuery({ queryKey: ['search-context', companyId ?? null], queryFn: () => api.search.context(companyId) });
}
/** "Entendi assim": entende o texto (sem buscar nem registrar). */
export function useSearchDescribe(text: string, companyId?: string | null) {
  const t = text.trim();
  return useQuery({ queryKey: ['search-describe', t, companyId ?? null], queryFn: () => api.search.describe(t, companyId), enabled: t.length >= 2, staleTime: 60_000 });
}
/** Buscas recentes e salvas da pessoa (a lupa do topo mostra as 5 últimas). */
export function useSearchHistory() {
  return useQuery({ queryKey: keys.collection('searches'), queryFn: () => api.search.history() });
}
/** Contagem da cena (Central de relatórios). */
export function useSceneCount(query: SceneCountQuery | null) {
  return useQuery({ queryKey: ['scene-count', query], queryFn: () => api.search.sceneCount(query!), enabled: !!query, refetchInterval: 60_000 });
}
/** Mapa de calor da cena (/cameras/:id, aba Movimento). */
/**
 * Câmeras da área visível do mapa (Passo 9.2). A tela passa a área já com a espera de 400 ms;
 * o estado é buscado de novo a cada `pollingSeconds` (15 s). Enquanto chega a área nova, mostra a anterior.
 */
export function useMapCameras(bounds: MapBounds | null, pollingSeconds = 15) {
  return useQuery({
    queryKey: ['map-cameras', bounds && [bounds.north, bounds.south, bounds.east, bounds.west].map(n => n.toFixed(5))],
    queryFn: () => api.map.cameras(bounds!), enabled: !!bounds, refetchInterval: pollingSeconds * 1000, placeholderData: prev => prev
  });
}
export function useSceneHeat(query: SceneHeatQuery | null) {
  return useQuery({ queryKey: ['scene-heat', query], queryFn: () => api.search.sceneHeat(query!), enabled: !!query });
}
/**
 * Ações da busca. As buscas são ações (não consultas automáticas): cada uma entra no registro de atividades,
 * então só rodam no botão "Buscar" (e ao carregar mais, com o searchId da primeira página, sem registrar de novo).
 * Busca de pessoa sem motivo na sessão: ApiError 428 (a tela pede o motivo e tenta de novo com `reason`).
 */
export function useSearchActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = (...names: CollectionName[]) => Promise.all(names.map(n => client.invalidateQueries({ queryKey: keys.collection(n) }))
      .concat(client.invalidateQueries({ queryKey: ['search-context'] })));
    const run = async <T,>(p: Promise<T>, ...names: CollectionName[]) => { const r = await p; await refresh('audit', ...names); return r; };
    return {
      description: (input: DescriptionSearchInput) => run(api.search.description(input), 'searches'),
      uploadPhoto: (file: { name: string; bytes: number }, companyId?: string | null) => run(api.search.uploadPhoto(file, companyId)),
      trail: (searchId: string, hitId: string) => api.search.trail(searchId, hitId),
      rate: (searchId: string, hitId: string, useful: boolean, reason?: RatingReason | null) => run(api.search.rate(searchId, hitId, useful, reason), 'searchFeedback'),
      save: (input: SaveSearchInput) => run(api.search.save(input), 'searches', 'watchEntries'),
      removeSaved: (id: string) => run(api.search.removeSaved(id), 'searches'),
      plates: (query: PlateSearchQuery) => run(api.search.plates(query), 'searches'),
      exportPlates: (query: PlateSearchQuery, format: 'pdf' | 'csv') => run(api.search.exportPlates(query, format)),
      faces: (input: FaceSearchInput) => run(api.search.faces(input), 'faceSearches'),
      exportFaces: (id: string) => run(api.search.exportFaces(id)),
      setSensitive: (companyId: string, on: boolean) => run(api.search.setSensitive(companyId, on), 'companies')
    };
  }, [client]);
}

/** Tela de conferência de um alerta de lista (/alertas/:id quando a ocorrência tem watchHitId). */
export function useWatchHit(hitId: string | undefined) {
  return useQuery({ queryKey: ['watch-hit', hitId], queryFn: () => api.watch.hitView(hitId!), enabled: !!hitId });
}

/** Câmeras de um servidor (dias realmente gravados e consumo). */
export function useServerCameras(serverId: string | undefined) {
  return useQuery({ queryKey: ['server-cameras', serverId], queryFn: () => api.health.serverCameras(serverId!), enabled: !!serverId });
}

/** Atualiza as listas de saúde de tempos em tempos (o painel mostra "Atualizado há X s"). */
export function useHealthPolling(ms = 30_000) {
  const client = useQueryClient();
  useEffect(() => {
    const t = setInterval(() => {
      for (const n of ['cameraProblems', 'maintenances', 'tickets', 'healthNotices', 'videoServers', 'cameras'] as CollectionName[]) client.invalidateQueries({ queryKey: keys.collection(n) });
    }, ms);
    return () => clearInterval(t);
  }, [client, ms]);
}

/* ---------- Organização das câmeras e Integrações (Passo 9) ---------- */

/**
 * Ações da organização. As listas vêm de useCollection('points' | 'regions' | 'cameras').
 * Cada mudança recarrega câmeras, pontos, regiões e o registro de atividades.
 */
export function useOrganizationActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = () => Promise.all((['cameras', 'points', 'regions', 'audit'] as CollectionName[]).map(n => client.invalidateQueries({ queryKey: keys.collection(n) })));
    const run = async <T,>(p: Promise<T>) => { const r = await p; await refresh(); return r; };
    return {
      savePoint: (input: PointInput, id?: string) => run(api.organization.savePoint(input, id)),
      removePoint: (id: string) => run(api.organization.removePoint(id)),
      moveCameras: (cameraIds: string[], pointId: string | null) => run(api.organization.moveCameras(cameraIds, pointId)),
      tagCameras: (cameraIds: string[], add: string[], remove: string[] = []) => run(api.organization.tagCameras(cameraIds, add, remove)),
      placeCamera: (cameraId: string, placement: CameraPlacement) => run(api.organization.placeCamera(cameraId, placement)),
      saveRegion: (input: RegionInput, id?: string) => run(api.organization.saveRegion(input, id)),
      removeRegion: (id: string) => run(api.organization.removeRegion(id)),
      /** CEP → endereço (sem mudar nada; não recarrega listas). */
      lookupCep: (cep: string) => api.organization.lookupCep(cep),
      /** Posição → endereço. Chame só quando o pino for solto. */
      reverseGeocode: (lat: number, lng: number) => api.organization.reverseGeocode(lat, lng)
    };
  }, [client]);
}

/**
 * Ações da Central de Integrações. Listas: useCollection('companyWebhooks' | 'hookDeliveries' | 'apiKeys' | 'integrationNotices').
 * Segredo do webhook e chave de API voltam inteiros só na resposta de criar/gerar: mostre uma vez e não guarde.
 */
export function useIntegrationActions() {
  const client = useQueryClient();
  return useMemo(() => {
    const refresh = () => Promise.all((['companyWebhooks', 'hookDeliveries', 'apiKeys', 'integrationNotices', 'audit'] as CollectionName[]).map(n => client.invalidateQueries({ queryKey: keys.collection(n) })));
    const run = async <T,>(p: Promise<T>) => { const r = await p; await refresh(); return r; };
    return {
      createWebhook: (input: WebhookInput) => run(api.integrations.createWebhook(input)),
      updateWebhook: (id: string, input: Partial<WebhookInput> & { active?: boolean }) => run(api.integrations.updateWebhook(id, input)),
      removeWebhook: (id: string) => run(api.integrations.removeWebhook(id)),
      newSecret: (id: string) => run(api.integrations.newSecret(id)),
      sendSample: (input: { webhookId?: string; draft?: WebhookInput; event: HookEvent }) => run(api.integrations.sendSample(input)),
      resend: (deliveryId: string) => run(api.integrations.resend(deliveryId)),
      createKey: (input: ApiKeyInput) => run(api.integrations.createKey(input)),
      revokeKey: (id: string) => run(api.integrations.revokeKey(id)),
      renewKey: (id: string, days: number | null) => run(api.integrations.renewKey(id, days)),
      readNotice: (id: string) => run(api.integrations.readNotice(id)),
      /** Só na demonstração (undefined no servidor real). */
      simulateEvents: api.integrations.simulateEvents ? (id: string, count: number) => run(api.integrations.simulateEvents!(id, count)) : undefined,
      simulateKeyCall: api.integrations.simulateKeyCall ? (id: string) => run(api.integrations.simulateKeyCall!(id)) : undefined
    };
  }, [client]);
}
