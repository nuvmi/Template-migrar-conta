// Fonte de dados "mock": tudo roda no navegador, com os dados de exemplo da demonstração.
// As alterações ficam salvas no localStorage deste navegador.
import { ApiError, type NuvmiApi } from './client';
import { seedCollections, seedProfile, seedSettings } from './seed';
import type { AuditEntry, Camera, CameraHealth, CameraSecrets, CollectionName, Collections, ItemOf, Profile, RealtimeMessage, Session, Settings, User } from './types';
import { effectivePermissions } from '../lib/permissions';
import { impersonationBlock, reasonProblem } from '../lib/impersonation';
import { scopeCameras } from '../lib/visibility';
import { changedFields, pickVideoServer, type VideoServer } from '../lib/cameraSetup';

/** Servidores de vídeo da demonstração (o sistema escolhe sozinho, pelo menos ocupado e mais próximo). */
const VIDEO_SERVERS: VideoServer[] = [
  { id: 'srv-go-01', name: 'Goiânia 1', region: 'Centro-Oeste', used: 212, capacity: 300, online: true },
  { id: 'srv-go-02', name: 'Goiânia 2', region: 'Centro-Oeste', used: 141, capacity: 300, online: true },
  { id: 'srv-sp-01', name: 'São Paulo 1', region: 'Sudeste', used: 288, capacity: 300, online: true },
  { id: 'srv-sp-02', name: 'São Paulo 2', region: 'Sudeste', used: 96, capacity: 300, online: true }
];
const serverRef = (s: VideoServer | null) => (s ? { id: s.id, name: s.name, region: s.region } : null);
/** Número estável a partir de um texto (dados de exemplo repetíveis). */
const hash = (text: string) => [...text].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

// Os dados salvos são migrados ao abrir (normalizeRecords): quem já usava a demonstração não perde o que fez
// quando os registros ganham campos novos.
const STORAGE_KEY = 'nuvmi-vision-app-v3';
const OLD_KEYS = ['nuvmi-vision-app-v2'];
/** Usuário "dono" da demonstração (perfil Carlos Mendes, equipe NUVMI). */
const OWNER_ID = 'usr-01';

interface Impersonation { userId: string; reason: string; startedAt: string }
interface MockState {
  collections: Collections; settings: Settings; profile: Profile; loggedIn: boolean; impersonation: Impersonation | null;
  /** Credenciais das câmeras, fora das coleções: nunca saem em list/get/export. */
  secrets: Record<string, CameraSecrets>;
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function initialState(): MockState {
  return { collections: clone(seedCollections), settings: clone(seedSettings), profile: clone(seedProfile), loggedIn: true, impersonation: null, secrets: {} };
}

type Rec = Record<string, unknown>;
const isRecord = (x: unknown): x is Rec => !!x && typeof x === 'object' && !Array.isArray(x);

/** Valor vazio do mesmo tipo do exemplo (para campos novos de registros que não estão nos dados de exemplo). */
function blankLike(sample: unknown): unknown {
  if (Array.isArray(sample)) return [];
  if (typeof sample === 'boolean') return false;
  if (typeof sample === 'number') return 0;
  if (typeof sample === 'string') return '';
  if (isRecord(sample)) return clone(sample);
  return null;
}

/**
 * Completa os registros salvos com os campos que surgiram depois: pega do registro de exemplo com o mesmo id,
 * ou um valor vazio do mesmo tipo. Nada do que a pessoa já tinha é apagado.
 */
export function normalizeRecords<T extends { id: string }>(saved: Rec[], seed: T[]): T[] {
  const sample = seed[0] as unknown as Rec | undefined;
  if (!sample) return saved as unknown as T[];
  return saved.map(item => {
    const twin = seed.find(x => x.id === item.id) as unknown as Rec | undefined;
    const out: Rec = { ...item };
    for (const key of Object.keys(sample)) if (!(key in out)) out[key] = twin && key in twin ? clone(twin[key]) : blankLike(sample[key]);
    return out as unknown as T;
  });
}

/** Formato antigo: integradores eram uma lista separada; viram parceiros do tipo "integrador". */
function migrateIntegrators(saved: Rec) {
  const integrators = saved.integrators;
  if (!Array.isArray(integrators)) return;
  const resellers = (Array.isArray(saved.resellers) ? saved.resellers : []) as Rec[];
  const companies = (Array.isArray(saved.companies) ? saved.companies : []) as Rec[];
  const seedPartners = seedCollections.resellers.filter(r => r.kind === 'integrador');
  integrators.filter(isRecord).forEach((old, i) => {
    const twin = seedPartners.find(p => p.name === old.name) ?? seedPartners[i];
    const id = twin && !resellers.some(r => r.id === twin.id) ? twin.id : newId('rev');
    resellers.push({ ...old, id, kind: 'integrador' });
    for (const c of companies) if (c.integratorId === old.id) c.integratorId = id;
  });
  saved.resellers = resellers;
  delete saved.integrators;
}

function readSaved(): { saved: Partial<MockState>; from: string } | null {
  for (const key of [STORAGE_KEY, ...OLD_KEYS]) {
    const raw = localStorage.getItem(key);
    if (raw) return { saved: JSON.parse(raw) as Partial<MockState>, from: key };
  }
  return null;
}

function load(): MockState {
  const base = initialState();
  try {
    const found = readSaved();
    if (!found) return base;
    const { saved } = found;
    const collections = (isRecord(saved.collections) ? saved.collections : {}) as Rec;
    migrateIntegrators(collections);
    for (const key of Object.keys(base.collections) as CollectionName[]) {
      const value = collections[key];
      if (Array.isArray(value) && value.every(x => isRecord(x) && typeof x.id === 'string')) {
        (base.collections as unknown as Record<string, unknown>)[key] = normalizeRecords(value as Rec[], seedCollections[key] as Array<{ id: string }>);
      }
    }
    if (saved.settings && typeof saved.settings === 'object') base.settings = { ...base.settings, ...saved.settings };
    if (saved.profile && typeof saved.profile === 'object') base.profile = { ...base.profile, ...saved.profile };
    if (typeof saved.loggedIn === 'boolean') base.loggedIn = saved.loggedIn;
    if (isRecord(saved.secrets)) base.secrets = saved.secrets as Record<string, CameraSecrets>;
    if (isRecord(saved.impersonation) && typeof saved.impersonation.userId === 'string') base.impersonation = saved.impersonation as unknown as Impersonation;
    if (found.from !== STORAGE_KEY) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(base));
      OLD_KEYS.forEach(k => localStorage.removeItem(k));
    }
  } catch { /* dados salvos inválidos: começa do zero */ }
  return base;
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const PREFIX: Record<CollectionName, string> = {
  cameras: 'cam', events: 'evt', facialPeople: 'reference', mosaics: 'mos', perimeters: 'per',
  users: 'usr', companies: 'emp', resellers: 'rev', groups: 'grp', opportunities: 'opo', invoices: 'fat', plans: 'pl', sessions: 'ses', calls: 'call', models: 'mod', audit: 'aud'
};

export function createMockApi(): NuvmiApi {
  let state = load();
  const listeners = new Set<(m: RealtimeMessage) => void>();
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* sem armazenamento: vale só nesta sessão */ } };
  const done = <T,>(value: T) => Promise.resolve(clone(value));
  const list = <K extends CollectionName>(name: K) => state.collections[name] as unknown as Array<ItemOf<K>>;
  const owner = (): User | undefined => state.collections.users.find(u => u.id === OWNER_ID);
  const sessionOf = (u: User): Session['user'] => ({
    id: u.id, name: u.name, email: u.email, role: u.role as Session['user']['role'], tier: u.tier,
    platformAccess: u.tier === 'plataforma' || u.tier === 'revenda',
    permissions: effectivePermissions(u), companyId: u.companyId, resellerId: u.resellerId, unitId: u.unitId, publicSecurity: u.publicSecurity
  });
  const session = (): Session => {
    const imp = state.impersonation;
    const target = imp && state.collections.users.find(u => u.id === imp.userId);
    if (imp && target) return { user: sessionOf(target), impersonator: { id: OWNER_ID, name: state.profile.name, reason: imp.reason, startedAt: imp.startedAt } };
    // Dono da demonstração: nome e e-mail do perfil; sempre equipe NUVMI com todas as permissões do perfil.
    return { user: { id: OWNER_ID, name: state.profile.name, email: state.profile.email, role: 'admin', tier: 'plataforma', platformAccess: true, companyId: null, resellerId: null, unitId: null, publicSecurity: owner()?.publicSecurity ?? false } };
  };
  const audit = (action: AuditEntry['action'], target: { id: string; name: string }, reason: string) => {
    // Quem fez: quem está logado (no "entrar como", a pessoa vista; o início e o fim ficam em nome do suporte).
    const imp = action.startsWith('impersonation.') ? null : state.impersonation;
    const actor = imp ? state.collections.users.find(u => u.id === imp.userId) : null;
    state.collections.audit.unshift({ id: newId('aud'), at: new Date().toISOString(), actorId: actor?.id ?? OWNER_ID, actorName: actor ? `${actor.name} (suporte: ${state.profile.name})` : state.profile.name, action, targetId: target.id, targetName: target.name, reason });
  };
  const myPermissions = () => { const u = session().user; return u.permissions ?? effectivePermissions({ role: u.role, publicSecurity: u.publicSecurity }); };
  const camera = (id: string) => {
    const c = state.collections.cameras.find(x => x.id === id);
    if (!c) throw new ApiError('Câmera não encontrada.', 404);
    return c;
  };
  /** Ao ativar (sair do rascunho), escolhe o servidor de vídeo. */
  const withServer = (c: Camera): Camera => (c.status !== 'draft' && !c.videoServer ? { ...c, videoServer: serverRef(pickVideoServer(VIDEO_SERVERS, 'Centro-Oeste')) } : c);

  return {
    mode: 'mock',
    auth: {
      session: () => done(state.loggedIn ? session() : null),
      async login(email, password) {
        if (!email || !password) throw new ApiError('Informe e-mail e senha.', 400);
        state.loggedIn = true; save();
        return session();
      },
      async logout() {
        const imp = state.impersonation, target = imp && state.collections.users.find(u => u.id === imp.userId);
        if (imp && target) audit('impersonation.end', target, imp.reason);
        state.impersonation = null; state.loggedIn = false; save();
      },
      async impersonate(userId, reason) {
        const target = state.collections.users.find(u => u.id === userId);
        if (!target) throw new ApiError('Usuário não encontrado.', 404);
        const problem = reasonProblem(reason);
        if (problem) throw new ApiError(problem, 400);
        const me = owner();
        const actor = { id: OWNER_ID, tier: me?.tier ?? 'plataforma', companyId: me?.companyId ?? null, resellerId: me?.resellerId ?? null, permissions: me ? effectivePermissions({ ...me, role: me.role }) : [] };
        const block = impersonationBlock(actor, target, state.collections.companies, !!state.impersonation);
        if (block) throw new ApiError(block, 403);
        state.impersonation = { userId, reason: reason.trim(), startedAt: new Date().toISOString() };
        audit('impersonation.start', target, reason.trim()); save();
        return session();
      },
      async stopImpersonation() {
        const imp = state.impersonation, target = imp && state.collections.users.find(u => u.id === imp.userId);
        if (imp && target) audit('impersonation.end', target, imp.reason);
        state.impersonation = null; save();
        return session();
      },
      async requestPasswordReset() { /* na demonstração nenhum e-mail é enviado */ },
      async resetPassword() { /* na demonstração nenhuma senha é alterada */ }
    },
    list: name => done(state.collections[name]),
    get: (name, id) => done(list(name).find(x => x.id === id) ?? null),
    async create(name, item) {
      let record = { ...item, id: item.id || newId(PREFIX[name]) } as ItemOf<typeof name>;
      if (name === 'cameras') {
        const c = withServer(record as unknown as Camera);
        record = c as unknown as ItemOf<typeof name>;
        audit('camera.create', c, c.status === 'draft' ? 'Câmera criada como rascunho.' : 'Câmera criada e ativada.');
      }
      list(name).push(record); save();
      if (name === 'events') listeners.forEach(fn => fn({ type: 'event.created', event: clone(record) as never }));
      return clone(record);
    },
    async update(name, id, patch) {
      const items = list(name), index = items.findIndex(x => x.id === id);
      if (index < 0) throw new ApiError('Registro não encontrado.', 404);
      const before = items[index];
      items[index] = { ...items[index], ...patch, id };
      if (name === 'cameras') {
        const prev = before as unknown as Camera;
        const next = withServer(items[index] as unknown as Camera);
        items[index] = next as unknown as ItemOf<typeof name>;
        const changed = changedFields(prev, next);
        if (prev.status === 'draft' && next.status !== 'draft') audit('camera.activate', next, 'Câmera ativada.');
        else if (changed.length) audit('camera.update', next, `Alterou: ${changed.join(', ')}.`);
      }
      save();
      return clone(items[index]);
    },
    async remove(name, id) {
      const items = list(name), index = items.findIndex(x => x.id === id);
      if (index >= 0) items.splice(index, 1);
      if (name === 'cameras') delete state.secrets[id];
      // Grupos não guardam membros nem câmeras que não existem mais (o servidor real deve fazer o mesmo).
      if (name === 'users' || name === 'cameras') {
        for (const g of state.collections.groups) {
          if (name === 'users') { g.userIds = g.userIds.filter(x => x !== id); if (g.coordinatorId === id) g.coordinatorId = null; }
          else g.cameraIds = g.cameraIds.filter(x => x !== id);
        }
      }
      save();
    },
    eventSummary: () => {
      // Só conta as ocorrências das câmeras que a pessoa vê (o mesmo filtro das telas).
      const u = session().user, c = state.collections;
      const visible = new Set(scopeCameras({ id: u.id ?? '', tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, unitId: u.unitId ?? null }, c.cameras, c.groups, c.companies).map(x => x.id));
      const events = c.events.filter(e => !e.cameraId || visible.has(e.cameraId));
      return done({ open: events.filter(x => x.status !== 'resolved').length, hasNew: events.some(x => x.status === 'new') });
    },
    settings: {
      get: () => done(state.settings),
      async update(patch) { state.settings = { ...state.settings, ...patch }; save(); return clone(state.settings); }
    },
    profile: {
      get: () => done(state.profile),
      async update(patch) { state.profile = { ...state.profile, ...patch }; save(); return clone(state.profile); }
    },
    video: {
      async live(cameraId) {
        const camera = state.collections.cameras.find(c => c.id === cameraId);
        if (!camera) return { kind: 'unavailable', reason: 'Câmera não encontrada' };
        if (camera.status !== 'online') return { kind: 'unavailable', reason: camera.status === 'error' ? 'Verifique a configuração' : 'Aguardando reconexão' };
        return { kind: 'demo', scene: Number(camera.scene) % 4 };
      },
      async playback(cameraId) {
        const camera = state.collections.cameras.find(c => c.id === cameraId);
        return camera ? { kind: 'demo', scene: Number(camera.scene) % 4 } : { kind: 'unavailable', reason: 'Câmera não encontrada' };
      }
    },
    security: {
      async mfaSetup(userId) {
        const user = state.collections.users.find(u => u.id === userId);
        if (!user) throw new ApiError('Usuário não encontrado.', 404);
        // Chave fictícia: nos dados de exemplo nenhum código é conferido de verdade.
        const secret = 'NUVMIDEMO' + userId.replace(/[^A-Z0-9]/gi, '').toUpperCase().padEnd(7, 'X').slice(0, 7);
        return { secret, otpauthUrl: `otpauth://totp/NUVMI%20Vision:${encodeURIComponent(user.email)}?secret=${secret}&issuer=NUVMI%20Vision` };
      },
      async mfaConfirm(userId, code) {
        if (!/^\d{6}$/.test(code)) throw new ApiError('Digite os 6 números do aplicativo.', 400);
        const user = state.collections.users.find(u => u.id === userId);
        if (!user) throw new ApiError('Usuário não encontrado.', 404);
        user.access = { ...user.access, mfaEnabled: true }; save();
      },
      async mfaReset(userId) {
        const user = state.collections.users.find(u => u.id === userId);
        if (user) { user.access = { ...user.access, mfaEnabled: false }; save(); }
      },
      async sendNewPassword() { /* na demonstração nenhum e-mail é enviado */ }
    },
    cameras: {
      async saveSecrets(cameraId, secrets) {
        const c = camera(cameraId);
        const cur = { ...(state.secrets[cameraId] ?? {}) };
        if (secrets.password !== undefined) cur.password = secrets.password || undefined;
        if (secrets.verificationCode !== undefined) cur.verificationCode = secrets.verificationCode || undefined;
        if (secrets.actionHeaders) {
          // Junta por botão e por cabeçalho: digitar um valor não apaga os outros já guardados; vazio apaga aquele.
          const all = { ...(cur.actionHeaders ?? {}) };
          for (const [actionId, headers] of Object.entries(secrets.actionHeaders)) {
            const merged = { ...(all[actionId] ?? {}), ...headers };
            for (const k of Object.keys(merged)) if (!merged[k]) delete merged[k];
            all[actionId] = merged;
          }
          cur.actionHeaders = all;
        }
        state.secrets[cameraId] = cur;
        // O registro só fica sabendo SE existe senha, nunca qual é.
        const conn = c.connection;
        if ((conn.type === 'rtsp' || conn.type === 'onvif') && secrets.password !== undefined) c.connection = { ...conn, passwordSet: !!secrets.password };
        if (conn.type === 'p2p' && secrets.verificationCode !== undefined) c.connection = { ...conn, verificationSet: !!secrets.verificationCode };
        if (secrets.password || secrets.verificationCode) audit('camera.credentials.update', c, 'Credenciais alteradas.');
        save();
      },
      async revealSecrets(cameraId) {
        const c = camera(cameraId);
        if (!myPermissions().includes('cameras.credentials')) throw new ApiError('Você não tem permissão para ver as credenciais desta câmera.', 403);
        const stored = state.secrets[cameraId] ?? {};
        const conn = c.connection;
        const has = (conn.type === 'rtsp' || conn.type === 'onvif') ? conn.passwordSet : false;
        audit('camera.credentials.view', c, 'Viu as credenciais no acesso técnico.'); save();
        return {
          username: conn.type === 'rtsp' || conn.type === 'onvif' ? conn.username : '',
          // Câmeras de exemplo: senha fictícia; as cadastradas aqui mostram a que foi digitada.
          password: stored.password ?? (has ? 'exemplo-' + c.id.replace(/\D/g, '') : ''),
          verificationCode: stored.verificationCode ?? (conn.type === 'p2p' && conn.verificationSet ? 'ABCDEF' : '')
        };
      },
      async testConnection(draft, secrets) {
        await new Promise(r => setTimeout(r, 450));
        const c = draft as unknown as Camera;
        const conn = c.connection;
        const id = String(c.id ?? '');
        const stored = id ? state.secrets[id] ?? {} : {};
        if (conn.type === 'rtsp' || conn.type === 'onvif') {
          if (!conn.host?.trim()) return { ok: false, message: 'Informe o endereço da câmera.' };
          if (!conn.passwordSet && !secrets.password && !stored.password) return { ok: false, message: 'Informe a senha da câmera.' };
          if (/falha|offline/i.test(conn.host)) return { ok: false, message: `Sem resposta de ${conn.host}:${conn.port}. Confira se a porta está liberada no roteador.` };
        }
        if (conn.type === 'p2p' && !conn.serial?.trim()) return { ok: false, message: 'Informe o número de série.' };
        if (conn.type === 'push') return { ok: true, message: 'Aguardando a câmera enviar. Configure nela o endereço e a chave abaixo.', server: serverRef(pickVideoServer(VIDEO_SERVERS, 'Centro-Oeste')) ?? undefined };
        const h = hash(JSON.stringify(conn));
        const resolution = ['1920 × 1080', '2560 × 1440', '1280 × 720'][h % 3];
        return {
          ok: true, message: 'Conectada.', codec: h % 4 === 0 ? 'H.265' : 'H.264', resolution, fps: [25, 30, 15][h % 3],
          bitrateKbps: 1200 + (h % 2400), latencyMs: 40 + (h % 90), server: serverRef(pickVideoServer(VIDEO_SERVERS, 'Centro-Oeste')) ?? undefined
        };
      },
      async health(cameraId): Promise<CameraHealth> {
        const c = camera(cameraId);
        const h = hash(c.id);
        const now = Date.parse('2026-12-01T15:00:00-03:00');
        const uptime = Array.from({ length: 30 }, (_, i) => {
          if (i === 29 && c.status !== 'online') return c.status === 'error' ? 62 : 35;
          return (h + i * 7) % 11 === 0 ? 96 + ((h + i) % 3) : 100;
        });
        const iso = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
        const drops: CameraHealth['drops'] = uptime.map((u, i) => ({ u, i })).filter(x => x.u < 100).slice(-4).reverse().map(({ u, i }) => ({
          at: iso((29 - i) * 1440 + (h % 600)), kind: 'lost' as const, minutes: Math.round((100 - u) * 14.4)
        }));
        if (c.status !== 'online') drops.unshift({ at: iso(c.status === 'error' ? 95 : 260), kind: 'lost', minutes: null });
        const algorithms = (c.algorithms ?? []).map(a => {
          if (!a.enabled) return { key: a.key, state: 'off' as const, lastCaptureAt: null };
          const silent = c.status !== 'online' || (h + a.key.length) % 5 === 0;
          return { key: a.key, state: silent ? 'silent' as const : 'receiving' as const, lastCaptureAt: iso(silent ? 120 + (h % 60) : 0.2) };
        });
        const sig = hash(JSON.stringify(c.connection));
        return {
          uptime, drops, algorithms,
          signal: { codec: sig % 4 === 0 ? 'H.265' : 'H.264', resolution: c.resolution || '1920 × 1080', fps: 25, bitrateKbps: 1800 + (sig % 900), latencyMs: 50 + (sig % 60), monthlyGb: Math.round((12 + (h % 140) / 10) * 10) / 10 },
          firewall: ['203.0.113.40', '203.0.113.41']
        };
      },
      async restartStream(cameraId) {
        const c = camera(cameraId);
        if (!myPermissions().includes('cameras.manage')) throw new ApiError('Você não tem permissão para reiniciar esta câmera.', 403);
        audit('camera.restart', c, 'Transmissão reiniciada.'); save();
      }
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async resetDemo() { state = initialState(); save(); },
    async exportDemo() { return JSON.stringify({ ...state.collections, settings: state.settings, profile: state.profile }, null, 2); } // sem as credenciais
  };
}
