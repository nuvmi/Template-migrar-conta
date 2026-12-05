// Fonte de dados "mock": tudo roda no navegador, com os dados de exemplo da demonstração.
// As alterações ficam salvas no localStorage deste navegador.
import { ApiError, type NuvmiApi } from './client';
import { DEMO_DATE, DEMO_NOW, seedCollections, seedProfile, seedSettings } from './seed';
import type { AlertPrefs, AuditEntry, Camera, CameraHealth, CameraSecrets, Clip, CollectionName, Collections, ItemOf, Profile, RealtimeMessage, Session, Settings, ShareLink, Timelapse, User, VmsEvent } from './types';
import { canDownload, clipLimits, demoSha256, durationSeconds, estimateBytes, isExpired, nextProtocol, timelapseMath, validUntilFrom } from '../lib/clips';
import { defaultPrefs, enforcePolicy } from '../lib/alertPrefs';
import { dispatchOnClassify, dispatchOnCreate, falseReasons } from '../lib/alarmRules';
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
  /** Tokens das centrais e senhas dos links (só escrita, como as credenciais). */
  vault: Record<string, string>;
  /** Cortes e timelapses gerando: quando começaram (relógio real), para simular o progresso. */
  jobs: Record<string, number>;
}

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function initialState(): MockState {
  return { collections: clone(seedCollections), settings: clone(seedSettings), profile: clone(seedProfile), loggedIn: true, impersonation: null, secrets: {}, vault: {}, jobs: {} };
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
    if (isRecord(saved.vault)) base.vault = saved.vault as Record<string, string>;
    if (isRecord(saved.jobs)) base.jobs = saved.jobs as Record<string, number>;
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
  users: 'usr', companies: 'emp', resellers: 'rev', groups: 'grp', opportunities: 'opo', invoices: 'fat', plans: 'pl', sessions: 'ses', calls: 'call', models: 'mod', audit: 'aud',
  clips: 'crt', timelapses: 'tlp', alertPrefs: 'apf', alertPolicies: 'apl', centrals: 'ctr'
};

const OPENED_AT = Date.now();
/** "Agora" da demonstração: 01/12/2026 15:45 + o tempo desde que a página abriu. */
const demoNow = () => new Date(Date.parse(DEMO_NOW) + (Date.now() - OPENED_AT)).toISOString();
/** Segundos para um corte sair da fila e ficar pronto (simulação). */
const QUEUE_MS = 2500, PROCESS_MS = 9000;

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

  const me = () => session().user;
  const myName = () => me().name;
  const myIp = () => '203.0.113.' + (10 + (hash(me().id ?? '') % 80));
  /** Andamento simulado (fila → processando → pronto) e validade vencida. */
  const advance = <T extends Clip | Timelapse>(item: T): T => {
    const out = { ...item };
    // Exemplo já "processando" sem trabalho registrado: continua de onde parou.
    if (state.jobs[item.id] === undefined && (out.status === 'processing' || out.status === 'generating')) state.jobs[item.id] = Date.now() - QUEUE_MS - (out.progress / 100) * PROCESS_MS;
    const started = state.jobs[item.id];
    if (started !== undefined && (out.status === 'queued' || out.status === 'processing' || out.status === 'generating')) {
      const elapsed = Date.now() - started;
      if (elapsed < QUEUE_MS) { out.status = ('cameraIds' in out ? 'queued' : 'generating') as T['status']; out.progress = 0; }
      else if (elapsed < QUEUE_MS + PROCESS_MS) { out.status = ('cameraIds' in out ? 'processing' : 'generating') as T['status']; out.progress = Math.round(100 * (elapsed - QUEUE_MS) / PROCESS_MS); }
      else {
        out.status = 'ready' as T['status']; out.progress = 100;
        if ('cameraIds' in out) {
          const c = out as Clip;
          c.files = c.cameraIds.map(id => ({ cameraId: id, bytes: estimateBytes(durationSeconds(c.start, c.end), c.speed), sha256: demoSha256(c.id + id) }));
        } else (out as Timelapse).file = { bytes: Math.round((out as Timelapse).durationSeconds * 1_400_000), sha256: demoSha256(out.id) };
      }
    }
    if (out.status !== 'failed' && isExpired(out.validUntil, DEMO_DATE)) out.status = 'expired' as T['status'];
    return out;
  };
  /** Grava o andamento no registro (para o que já terminou deixar de depender do relógio). */
  const settle = (kind: 'clips' | 'timelapses') => {
    const items = state.collections[kind] as Array<Clip | Timelapse>;
    items.forEach((item, i) => {
      const next = advance(item);
      items[i] = next;
      if (next.status === 'ready' && state.jobs[item.id] !== undefined) delete state.jobs[item.id];
    });
  };
  /** Cortes e timelapses que a pessoa vê: os próprios; com "recordings.team", os das empresas que ela vê. */
  const visibleFiles = <T extends Clip | Timelapse>(items: T[]) => {
    const u = me();
    if (u.tier === 'plataforma') return items;
    const perms = myPermissions();
    if (!perms.includes('recordings.team')) return items.filter(x => x.createdBy === u.id);
    if (u.companyId) return items.filter(x => x.companyId === u.companyId);
    if (u.resellerId) { const mine = new Set(state.collections.companies.filter(c => c.resellerId === u.resellerId || c.integratorId === u.resellerId).map(c => c.id)); return items.filter(x => x.companyId && mine.has(x.companyId)); }
    return items.filter(x => x.createdBy === u.id);
  };
  const file = (kind: 'clips' | 'timelapses', id: string) => {
    settle(kind);
    const item = visibleFiles(state.collections[kind] as Array<Clip | Timelapse>).find(x => x.id === id);
    if (!item) throw new ApiError('Arquivo não encontrado.', 404);
    return item;
  };
  const companyPlan = (companyId: string | null) => {
    const co = state.collections.companies.find(c => c.id === companyId);
    return state.collections.plans.find(p => p.id === co?.planId) ?? null;
  };
  const policyFor = (companyId: string | null | undefined) => state.collections.alertPolicies.find(p => p.id === companyId) ?? null;
  const myPrefs = (): AlertPrefs => {
    const u = me(), id = u.id ?? OWNER_ID;
    let prefs = state.collections.alertPrefs.find(p => p.id === id);
    if (!prefs) { prefs = defaultPrefs(id, u.role, policyFor(u.companyId)); state.collections.alertPrefs.push(prefs); }
    return enforcePolicy(prefs, policyFor(u.companyId), u.role);
  };
  const need = (perm: string, message: string) => { if (!myPermissions().includes(perm)) throw new ApiError(message, 403); };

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
    list: name => {
      if (name === 'clips' || name === 'timelapses') { settle(name); save(); return done(visibleFiles(state.collections[name] as Array<Clip | Timelapse>)) as never; }
      if (name === 'alertPrefs') { const mine = myPrefs(); save(); return done([mine]) as never; }
      return done(state.collections[name]);
    },
    get: (name, id) => {
      if (name === 'clips' || name === 'timelapses') { settle(name); return done(visibleFiles(state.collections[name] as Array<Clip | Timelapse>).find(x => x.id === id) ?? null) as never; }
      return done(list(name).find(x => x.id === id) ?? null);
    },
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
      if (name === 'clips' || name === 'timelapses') { delete state.jobs[id]; audit(name === 'clips' ? 'clip.delete' : 'timelapse.delete', { id, name: id }, 'Excluído.'); }
      if (name === 'centrals') delete state.vault['central:' + id];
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
    clips: {
      async create(draft) {
        need('recordings.export', 'Você não tem permissão para baixar trechos de vídeo.');
        const cam = camera(draft.cameraIds[0] ?? '');
        const limits = clipLimits(companyPlan(cam.companyId ?? null));
        const seconds = durationSeconds(draft.start, draft.end);
        if (seconds < 5) throw new ApiError('O corte precisa ter pelo menos 5 segundos.', 400);
        if (seconds > limits.maxSeconds) throw new ApiError(`O plano permite cortes de até ${limits.maxHours} h.`, 400);
        if (!limits.validities.includes(draft.validityDays)) throw new ApiError('Esta validade não está disponível no plano.', 400);
        const u = me();
        const clip: Clip = {
          id: newId('crt'), protocol: nextProtocol('CRT', Number(DEMO_DATE.slice(0, 4)), state.collections.clips, cam.companyId ?? null),
          companyId: cam.companyId ?? null, cameraIds: draft.cameraIds, name: draft.name.trim(), start: draft.start, end: draft.end, speed: draft.speed,
          eventId: draft.eventId, options: draft.options, status: 'queued', progress: 0, failReason: null, gaps: 0, files: [],
          validUntil: validUntilFrom(DEMO_DATE, draft.validityDays), createdBy: u.id ?? OWNER_ID, createdByName: u.name, createdAt: demoNow(), links: [], accessLog: []
        };
        // Câmera sem gravação: o corte falha (como no servidor real).
        if (!cam.recording) { clip.status = 'failed'; clip.failReason = 'A câmera estava sem gravação neste horário.'; }
        else state.jobs[clip.id] = Date.now();
        state.collections.clips.unshift(clip);
        if (draft.eventId) { const ev = state.collections.events.find(e => e.id === draft.eventId); if (ev) ev.clipId = clip.id; }
        audit('clip.create', { id: clip.id, name: clip.protocol }, `Corte "${clip.name}" (${draft.cameraIds.length} câmera(s)).`); save();
        return clone(clip);
      },
      async createTimelapse(draft) {
        need('recordings.export', 'Você não tem permissão para baixar trechos de vídeo.');
        if (draft.origin === 'scheduled') need('recordings.schedule', 'Só administrador e coordenador agendam timelapse.');
        const cam = camera(draft.cameraId);
        const math = timelapseMath(draft.start, draft.end, draft.dailyWindow, draft.durationSeconds);
        const u = me();
        const item: Timelapse = {
          id: newId('tlp'), protocol: nextProtocol('TLP', Number(DEMO_DATE.slice(0, 4)), state.collections.timelapses, cam.companyId ?? null),
          companyId: cam.companyId ?? null, cameraId: draft.cameraId, name: draft.name.trim(), origin: draft.origin, start: draft.start, end: draft.end,
          dailyWindow: draft.dailyWindow, durationSeconds: draft.durationSeconds, fps: 30, intervalSeconds: math.intervalSeconds, photos: math.photos,
          appearance: draft.appearance, status: draft.origin === 'scheduled' ? 'scheduled' : 'generating', progress: 0, failReason: null, file: null,
          validUntil: validUntilFrom(DEMO_DATE, draft.validityDays), createdBy: u.id ?? OWNER_ID, createdByName: u.name, createdAt: demoNow(), links: [], accessLog: []
        };
        if (draft.origin === 'recorded') state.jobs[item.id] = Date.now();
        state.collections.timelapses.unshift(item);
        audit('timelapse.create', { id: item.id, name: item.protocol }, `Timelapse "${item.name}".`); save();
        return clone(item);
      },
      async download(kind, id, cameraId) {
        need('recordings.export', 'Você não tem permissão para baixar trechos de vídeo.');
        const item = file(kind, id);
        if (!canDownload(item, DEMO_DATE)) throw new ApiError(item.status === 'expired' ? 'Este arquivo venceu e não pode mais ser baixado.' : 'O arquivo ainda não está pronto.', 409);
        item.accessLog.unshift({ at: demoNow(), who: myName(), ip: myIp(), kind: 'download' });
        audit(kind === 'clips' ? 'clip.download' : 'timelapse.download', { id, name: item.protocol }, cameraId ? `Câmera ${cameraId}.` : 'Download.'); save();
        // Demonstração: não há vídeo de verdade; a tela baixa um arquivo de texto com os dados do corte.
        return { url: '', filename: `${item.protocol}${cameraId ? '-' + cameraId : ''}.mp4` };
      },
      async createLink(kind, id, options) {
        need('recordings.share', 'Você não tem permissão para compartilhar vídeo com link externo.');
        const item = file(kind, id);
        if (!canDownload(item, DEMO_DATE)) throw new ApiError('Só dá para compartilhar um arquivo pronto e dentro da validade.', 409);
        const now = demoNow();
        const link: ShareLink = { id: newId('lnk'), createdAt: now, expiresAt: new Date(Date.parse(now) + options.hours * 3600_000).toISOString(), hasPassword: !!options.password, opens: 0, revoked: false };
        if (options.password) state.vault['link:' + link.id] = options.password;
        item.links.unshift(link);
        item.accessLog.unshift({ at: now, who: myName(), ip: myIp(), kind: 'link-created' });
        audit('file.link', { id, name: item.protocol }, `Link de ${options.hours} h${options.password ? ' com senha' : ''}.`); save();
        return { ...clone(link), url: `https://videos.exemplo.test/l/${link.id}` };
      },
      async revokeLink(kind, id, linkId) {
        need('recordings.share', 'Você não tem permissão para compartilhar vídeo com link externo.');
        const item = file(kind, id);
        const link = item.links.find(l => l.id === linkId);
        if (link) { link.revoked = true; delete state.vault['link:' + linkId]; item.accessLog.unshift({ at: demoNow(), who: myName(), ip: myIp(), kind: 'link-revoked' }); save(); }
      },
      async extend(kind, id, validUntil) {
        const item = file(kind, id);
        const limits = clipLimits(companyPlan(item.companyId));
        if (validUntil === null ? limits.maxDays !== null : limits.maxDays !== null && validUntil > (validUntilFrom(DEMO_DATE, limits.maxDays) ?? '')) throw new ApiError('Validade acima do limite do plano.', 400);
        if (item.status === 'expired') throw new ApiError('Arquivo expirado não pode ser prorrogado: a gravação original pode já ter sido apagada.', 409);
        item.validUntil = validUntil;
        item.accessLog.unshift({ at: demoNow(), who: myName(), ip: myIp(), kind: 'extended' }); save();
      },
      async retry(kind, id) {
        const item = file(kind, id);
        if (item.status !== 'failed') return;
        const cam = state.collections.cameras.find(c => c.id === ('cameraIds' in item ? item.cameraIds[0] : item.cameraId));
        if (!cam?.recording) throw new ApiError('A câmera continua sem gravação neste horário.', 409);
        item.status = kind === 'clips' ? 'queued' : 'generating'; item.failReason = null; item.progress = 0; state.jobs[item.id] = Date.now(); save();
      }
    },
    alerts: {
      async myPrefs() { const p = myPrefs(); save(); return clone(p); },
      async savePrefs(patch) {
        const u = me(), current = myPrefs();
        const next = enforcePolicy({ ...current, ...patch, id: current.id }, policyFor(u.companyId), u.role);
        const items = state.collections.alertPrefs, i = items.findIndex(p => p.id === current.id);
        items[i] = next; save();
        return clone(next);
      },
      async classify(eventId, classification, reason, note) {
        need('events.handle', 'Você não tem permissão para tratar ocorrências.');
        const ev = state.collections.events.find(e => e.id === eventId);
        if (!ev) throw new ApiError('Ocorrência não encontrada.', 404);
        if (classification === 'false_positive' && !(reason && falseReasons.includes(reason))) throw new ApiError('Escolha o motivo do falso positivo.', 400);
        const now = demoNow();
        ev.classification = classification; ev.falseReason = classification === 'false_positive' ? reason : undefined; ev.status = 'resolved';
        if (note) ev.note = note;
        if (ev.dispatch) ev.dispatch = dispatchOnClassify(ev.dispatch, classification, now);
        const label = { confirmed: 'Confirmado', false_positive: `Falso positivo (${reason})`, test: 'Teste' }[classification];
        ev.history = [...(ev.history ?? []), { label: 'Classificada', date: now, text: `${label} por ${myName()}.` }];
        save();
        listeners.forEach(fn => fn({ type: 'event.updated', event: clone(ev) }));
        return clone(ev);
      },
      async resendDispatch(eventId) {
        const ev = state.collections.events.find(e => e.id === eventId);
        if (!ev?.dispatch) throw new ApiError('Esta ocorrência não tem envio à central.', 404);
        const now = demoNow();
        ev.dispatch = { ...ev.dispatch, status: 'sent', history: [...ev.dispatch.history, { at: now, status: 'sent', text: `Reenviado por ${myName()}.` }] };
        save();
        return clone(ev);
      },
      async simulate(ruleId) {
        const rule = ruleId ? state.collections.perimeters.find(r => r.id === ruleId) : undefined;
        const visible = scopeCameras({ id: me().id ?? '', tier: me().tier ?? 'plataforma', role: me().role, companyId: me().companyId ?? null, resellerId: me().resellerId ?? null, unitId: me().unitId ?? null }, state.collections.cameras, state.collections.groups, state.collections.companies);
        const cameraId = rule?.cameraId || (rule?.companyId ? visible.find(c => c.companyId === rule.companyId && c.status === 'online')?.id : undefined) || visible.find(c => c.status === 'online')?.id || state.collections.cameras[0].id;
        const now = demoNow();
        const hhmm = new Date(Date.parse(now) - 3 * 3600_000).toISOString().slice(11, 16);
        const panic = rule?.kind === 'panic';
        const severity = panic ? 'critical' : rule?.priority ?? 'critical';
        const ev: VmsEvent = {
          id: newId('evt'), type: rule?.type === 'vehicle' ? 'vehicle' : rule?.type === 'object' ? 'object' : 'person',
          title: panic ? 'Botão de pânico acionado' : rule ? `Teste · ${rule.name}` : 'Teste · ocorrência crítica', cameraId, time: hhmm, date: now.slice(0, 10) === DEMO_DATE ? DEMO_DATE : now.slice(0, 10),
          confidence: 93, severity, status: 'new', description: 'Ocorrência de teste gerada pela simulação. Não é um evento real.', area: rule?.name ?? '', perimeterId: rule?.id
        };
        const central = rule?.responses.central;
        const companyId = rule?.companyId ?? state.collections.cameras.find(c => c.id === cameraId)?.companyId;
        const link = state.collections.companies.find(c => c.id === companyId)?.monitoring;
        if (central && link) ev.dispatch = dispatchOnCreate(link.centralId, central.onlyAfterConfirm, now);
        state.collections.events.unshift(ev); save();
        listeners.forEach(fn => fn({ type: 'event.created', event: clone(ev) }));
        return clone(ev);
      }
    },
    centrals: {
      async saveToken(id, token) {
        need('centrals.manage', 'Você não tem permissão para cadastrar centrais.');
        const ctr = state.collections.centrals.find(c => c.id === id);
        if (!ctr) throw new ApiError('Central não encontrada.', 404);
        if (token) state.vault['central:' + id] = token; else delete state.vault['central:' + id];
        ctr.tokenSet = !!token;
        audit('central.token', { id, name: ctr.name }, token ? 'Token alterado.' : 'Token apagado.'); save();
      },
      async testSend(id) {
        await new Promise(r => setTimeout(r, 400));
        const ctr = state.collections.centrals.find(c => c.id === id);
        if (!ctr) return { ok: false, message: 'Central não encontrada.' };
        if (!ctr.host.trim()) return { ok: false, message: 'Informe o endereço da central.' };
        if (!ctr.tokenSet && ctr.kind !== 'contactid') return { ok: false, message: 'Informe o token ou a senha da central.' };
        if (/falha|offline/i.test(ctr.host)) return { ok: false, message: `Sem resposta de ${ctr.host}. Confira o endereço e a porta.` };
        return { ok: true, message: `Evento de teste recebido pela central (${ctr.host}${ctr.port ? ':' + ctr.port : ''}).` };
      }
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async resetDemo() { state = initialState(); save(); },
    async exportDemo() { return JSON.stringify({ ...state.collections, settings: state.settings, profile: state.profile }, null, 2); } // sem credenciais, tokens e senhas de links
  };
}
