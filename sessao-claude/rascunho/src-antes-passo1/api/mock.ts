// Fonte de dados "mock": tudo roda no navegador, com os dados de exemplo da demonstração.
// As alterações ficam salvas no localStorage deste navegador.
import { ApiError, type NuvmiApi } from './client';
import { seedCollections, seedProfile, seedSettings } from './seed';
import type { AuditEntry, CollectionName, Collections, ItemOf, Profile, RealtimeMessage, Session, Settings, User } from './types';
import { effectivePermissions } from '../lib/permissions';
import { impersonationBlock, reasonProblem } from '../lib/impersonation';
import { scopeCameras } from '../lib/visibility';

// Os dados salvos são migrados ao abrir (normalizeRecords): quem já usava a demonstração não perde o que fez
// quando os registros ganham campos novos.
const STORAGE_KEY = 'nuvmi-vision-app-v3';
const OLD_KEYS = ['nuvmi-vision-app-v2'];
/** Usuário "dono" da demonstração (perfil Carlos Mendes, equipe NUVMI). */
const OWNER_ID = 'usr-01';

interface Impersonation { userId: string; reason: string; startedAt: string }
interface MockState { collections: Collections; settings: Settings; profile: Profile; loggedIn: boolean; impersonation: Impersonation | null }

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function initialState(): MockState {
  return { collections: clone(seedCollections), settings: clone(seedSettings), profile: clone(seedProfile), loggedIn: true, impersonation: null };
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
  const audit = (action: AuditEntry['action'], target: User, reason: string) => {
    state.collections.audit.unshift({ id: newId('aud'), at: new Date().toISOString(), actorId: OWNER_ID, actorName: state.profile.name, action, targetId: target.id, targetName: target.name, reason });
  };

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
      const record = { ...item, id: item.id || newId(PREFIX[name]) } as ItemOf<typeof name>;
      list(name).push(record); save();
      if (name === 'events') listeners.forEach(fn => fn({ type: 'event.created', event: clone(record) as never }));
      return clone(record);
    },
    async update(name, id, patch) {
      const items = list(name), index = items.findIndex(x => x.id === id);
      if (index < 0) throw new ApiError('Registro não encontrado.', 404);
      items[index] = { ...items[index], ...patch, id }; save();
      return clone(items[index]);
    },
    async remove(name, id) {
      const items = list(name), index = items.findIndex(x => x.id === id);
      if (index >= 0) items.splice(index, 1);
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
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async resetDemo() { state = initialState(); save(); },
    async exportDemo() { return JSON.stringify({ ...state.collections, settings: state.settings, profile: state.profile }, null, 2); }
  };
}
