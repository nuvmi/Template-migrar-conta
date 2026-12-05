// Fonte de dados "mock": tudo roda no navegador, com os dados de exemplo da demonstração.
// As alterações ficam salvas no localStorage deste navegador.
import { ApiError, type NuvmiApi } from './client';
import { seedCollections, seedProfile, seedSettings } from './seed';
import type { CollectionName, Collections, ItemOf, Profile, RealtimeMessage, Session, Settings } from './types';

// v2: empresas, revendas e usuários ganharam novos campos (hierarquia, planos, segurança).
const STORAGE_KEY = 'nuvmi-vision-app-v3';

interface MockState { collections: Collections; settings: Settings; profile: Profile; loggedIn: boolean }

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function initialState(): MockState {
  return { collections: clone(seedCollections), settings: clone(seedSettings), profile: clone(seedProfile), loggedIn: true };
}

function load(): MockState {
  const base = initialState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<MockState>;
    for (const key of Object.keys(base.collections) as CollectionName[]) {
      const value = saved.collections?.[key];
      if (Array.isArray(value) && value.every(x => x && typeof x === 'object' && typeof (x as { id?: unknown }).id === 'string')) {
        (base.collections as unknown as Record<string, unknown>)[key] = value;
      }
    }
    if (saved.settings && typeof saved.settings === 'object') base.settings = { ...base.settings, ...saved.settings };
    if (saved.profile && typeof saved.profile === 'object') base.profile = { ...base.profile, ...saved.profile };
    if (typeof saved.loggedIn === 'boolean') base.loggedIn = saved.loggedIn;
  } catch { /* dados salvos inválidos: começa do zero */ }
  return base;
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const PREFIX: Record<CollectionName, string> = {
  cameras: 'cam', events: 'evt', facialPeople: 'reference', mosaics: 'mos', perimeters: 'per',
  users: 'usr', companies: 'emp', resellers: 'rev', groups: 'grp', opportunities: 'opo', invoices: 'fat', plans: 'pl', sessions: 'ses', calls: 'call', models: 'mod'
};

export function createMockApi(): NuvmiApi {
  let state = load();
  const listeners = new Set<(m: RealtimeMessage) => void>();
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* sem armazenamento: vale só nesta sessão */ } };
  const done = <T,>(value: T) => Promise.resolve(clone(value));
  const list = <K extends CollectionName>(name: K) => state.collections[name] as unknown as Array<ItemOf<K>>;
  const session = (): Session => ({ user: { id: 'usr-01', name: state.profile.name, email: state.profile.email, role: 'admin', tier: 'plataforma', platformAccess: true } });

  return {
    mode: 'mock',
    auth: {
      session: () => done(state.loggedIn ? session() : null),
      async login(email, password) {
        if (!email || !password) throw new ApiError('Informe e-mail e senha.', 400);
        state.loggedIn = true; save();
        return session();
      },
      async logout() { state.loggedIn = false; save(); },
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
      const events = state.collections.events;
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
