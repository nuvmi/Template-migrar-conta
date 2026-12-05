// Hooks que as telas usam para ler e alterar dados. Eles chamam o contrato NuvmiApi,
// guardam em cache (TanStack Query) e atualizam as telas quando algo muda.
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './index';
import type { CollectionName, Collections, ItemOf, Profile, RealtimeMessage, Settings, StreamQuality, CameraSecrets } from './types';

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
