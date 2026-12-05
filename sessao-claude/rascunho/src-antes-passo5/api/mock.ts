// Fonte de dados "mock": tudo roda no navegador, com os dados de exemplo da demonstração.
// As alterações ficam salvas no localStorage deste navegador.
import { ApiError, type NuvmiApi } from './client';
import { DEMO_DATE, DEMO_NOW, seedCollections, seedProfile, seedSettings } from './seed';
import type { AccessRequest, AlertPrefs, AuditChange, AuditEntry, AuditObjectKind, Camera, CameraHealth, CameraSecrets, Clip, CollectionName, Collections, ItemOf, Profile, RealtimeMessage, SecurityAlert, SecurityAlertKind, Session, Settings, ShareLink, Timelapse, User, VmsEvent } from './types';
import type { ClipRequest } from './client';
import { demoCities, seedUndo } from './seedAudit';
import { actionCategory, auditCsv, camerasLast10Min, changePhrase, demoHash, diffRecords, downloadsLastHour, filterAudit, objectNouns, sealEntry, securityAlertLabels, stableJson, supervisionOf, verifyChain, watchedText, type AuditFilter } from '../lib/audit';
import { accessUntilFrom, cameraRequestProblem, accountRequestProblem, canDecide, effectiveStatus, expiryFrom, grantAllows, grantState, modeLabels, nextRequestNumber, type Decider } from '../lib/requests';
import { canDownload, clipLimits, demoSha256, durationSeconds, estimateBytes, isExpired, nextProtocol, timelapseMath, validUntilFrom } from '../lib/clips';
import { completeMatrix, defaultPrefs, enforcePolicy } from '../lib/alertPrefs';
import { dispatchOnClassify, dispatchOnCreate, falseReasons } from '../lib/alarmRules';
import { allPermissions, effectivePermissions, rolePresets, tiers } from '../lib/permissions';
import { impersonationBlock, reasonProblem } from '../lib/impersonation';
import { scopeCameras } from '../lib/visibility';
import { pickVideoServer, type VideoServer } from '../lib/cameraSetup';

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
  /** Sessões de vídeo abertas (viram UM registro quando terminam). */
  views: Record<string, View>;
  /** Como desfazer cada alteração registrada (fica só no servidor). */
  undo: Record<string, UndoInfo>;
  /** Registros já desfeitos. */
  undone: string[];
  /** Senhas erradas seguidas por usuário. */
  failed: Record<string, number>;
  /** Último "abriu o registro" de cada pessoa (para não registrar cliques repetidos). */
  opened: Record<string, string>;
}

interface View { actorId: string; via: { id: string; name: string } | null; cameraId: string; mode: 'live' | 'recording'; startedAt: string; lastAt: string; watched: number; first: string | null; last: string | null; requestId: string | null }
interface UndoInfo { collection: CollectionName; id: string; before: Record<string, unknown>; after: Record<string, unknown> }
/** Quem aparece no registro: usuário, pessoa de fora (pedido) ou o próprio sistema. */
interface ActorLike { id: string; name: string; companyId: string | null; tier?: string; role?: string; label?: string; email?: string; phone?: string; publicSecurity?: boolean; access?: { logPages: boolean } }

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function initialState(): MockState {
  return { collections: clone(seedCollections), settings: clone(seedSettings), profile: clone(seedProfile), loggedIn: true, impersonation: null, secrets: {}, vault: {}, jobs: {}, views: {}, undo: clone(seedUndo) as Record<string, UndoInfo>, undone: [], failed: {}, opened: {} };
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
    // Registro salvo no formato antigo (sem número e sem corrente): volta ao de exemplo, que confere.
    const savedAudit = collections.audit;
    if (!Array.isArray(savedAudit) || savedAudit.some(e => !isRecord(e) || typeof e.hash !== 'string' || !e.hash)) base.collections.audit = clone(seedCollections.audit);
    else {
      if (isRecord(saved.undo)) base.undo = saved.undo as Record<string, UndoInfo>;
      if (Array.isArray(saved.undone)) base.undone = saved.undone as string[];
    }
    if (isRecord(saved.views)) base.views = saved.views as Record<string, View>;
    if (isRecord(saved.failed)) base.failed = saved.failed as Record<string, number>;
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
  clips: 'crt', timelapses: 'tlp', alertPrefs: 'apf', alertPolicies: 'apl', centrals: 'ctr', securityAlerts: 'sal', accessRequests: 'req'
};

/** Coleções cuja alteração entra no registro, e o tipo de objeto de cada uma. */
const AUDITED: Partial<Record<CollectionName, AuditObjectKind>> = {
  cameras: 'camera', perimeters: 'rule', users: 'user', groups: 'group', companies: 'company', plans: 'plan', resellers: 'partner',
  centrals: 'central', mosaics: 'mosaic', alertPolicies: 'policy', events: 'event'
};
/** Permissão para editar cada coleção (para "Desfazer alteração"). */
const EDIT_PERMISSION: Partial<Record<CollectionName, string[]>> = {
  cameras: ['cameras.manage'], perimeters: ['perimeters.manage'], users: ['users.manage'], groups: ['groups.manage'], companies: ['companies.manage', 'company.manage'],
  plans: ['plans.manage'], resellers: ['resellers.manage'], centrals: ['centrals.manage'], mosaics: ['mosaics.manage'], alertPolicies: ['alerts.policy'], events: ['events.handle']
};
/** Coleções que só o servidor escreve (pelas ações próprias). */
const PROTECTED: CollectionName[] = ['audit', 'securityAlerts', 'accessRequests'];
/** Uma sessão de vídeo termina depois de 2 minutos sem sinal da tela. */
const VIEW_GAP_MS = 120_000;
const SYSTEM: ActorLike = { id: 'system', name: 'Sistema NUVMI', companyId: null, label: 'Automático' };
/** "30/11 18:00" no horário de Brasília. */
const brShort = (iso: string) => { const d = new Date(Date.parse(iso) - 3 * 3600_000).toISOString(); return `${d.slice(8, 10)}/${d.slice(5, 7)} ${d.slice(11, 16)}`; };
const brFull = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });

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
    permissions: effectivePermissions(u), companyId: u.companyId, resellerId: u.resellerId, unitId: u.unitId, publicSecurity: u.publicSecurity, logPages: u.access.logPages
  });
  const session = (): Session => {
    const imp = state.impersonation;
    const target = imp && state.collections.users.find(u => u.id === imp.userId);
    if (imp && target) return { user: sessionOf(target), impersonator: { id: OWNER_ID, name: state.profile.name, reason: imp.reason, startedAt: imp.startedAt } };
    // Dono da demonstração: nome e e-mail do perfil; sempre equipe NUVMI com todas as permissões do perfil.
    return { user: { id: OWNER_ID, name: state.profile.name, email: state.profile.email, role: 'admin', tier: 'plataforma', platformAccess: true, companyId: null, resellerId: null, unitId: null, publicSecurity: owner()?.publicSecurity ?? false, logPages: owner()?.access.logPages ?? false } };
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
    else prefs.matrix = completeMatrix(prefs.matrix, u.role); // tipos de aviso novos (Passo 4) entram com o padrão do perfil
    return enforcePolicy(prefs, policyFor(u.companyId), u.role);
  };
  const need = (perm: string, message: string) => { if (!myPermissions().includes(perm)) throw new ApiError(message, 403); };

  /** Monta e põe na fila um corte (usado pela tela de gravações e pelo "Enviar só um corte" dos pedidos). */
  const makeClip = (draft: ClipRequest): Clip => {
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
    record({ action: 'clip.create', text: `Gerou o corte ${clip.protocol}${draft.cameraIds.length > 1 ? ` (${draft.cameraIds.length} câmeras)` : ''}`, target: { id: clip.id, name: clip.protocol, kind: 'clip' }, companyId: clip.companyId, reason: clip.name });
    return clip;
  };

  // ---------- Registro de atividades (Passo 4) ----------
  const notify = (...names: CollectionName[]) => names.forEach(collection => listeners.forEach(fn => fn({ type: 'invalidate', collection })));
  const ownerActor = (): ActorLike => { const o = owner(); return { ...(o ?? { id: OWNER_ID, companyId: null, tier: 'plataforma' }), id: OWNER_ID, name: state.profile.name, companyId: null, tier: 'plataforma' }; };
  /** Quem está agindo agora: a pessoa logada; no "entrar como", a pessoa vista, com o suporte anotado. */
  const actorNow = (): { user: ActorLike; via: { id: string; name: string } | null } => {
    const imp = state.impersonation, target = imp && state.collections.users.find(u => u.id === imp.userId);
    if (target) return { user: target, via: { id: OWNER_ID, name: state.profile.name } };
    return { user: ownerActor(), via: null };
  };
  const roleLabelOf = (a: ActorLike) => a.label ?? (a.tier === 'plataforma' ? 'Equipe NUVMI' : a.tier === 'revenda' ? 'Parceiro' : (tiers as Record<string, { label: string }>)[a.tier ?? '']?.label ?? rolePresets[a.role as keyof typeof rolePresets]?.label ?? '');
  const originOf = (a: ActorLike): AuditEntry['origin'] => {
    const all = state.collections.sessions.filter(x => x.userId === a.id);
    const ses = all.find(x => x.kind === 'web') ?? all[0];
    const ip = ses?.ip ?? '203.0.113.' + (10 + (hash(a.id) % 80));
    return { ip, city: demoCities[ip] ?? 'Goiânia', device: ses?.device ?? 'Chrome · Windows', app: ses?.kind === 'app' ? (/ios/i.test(ses.device) ? 'ios' : 'android') : 'web', sessionId: ses?.id ?? 'ses-' + a.id };
  };
  const cameraCompany = (id: string | undefined) => state.collections.cameras.find(c => c.id === id)?.companyId ?? null;
  const companyOfTarget = (kind: AuditObjectKind, id: string): string | null | undefined => {
    const c = state.collections;
    switch (kind) {
      case 'camera': return cameraCompany(id);
      case 'rule': { const r = c.perimeters.find(x => x.id === id); return r ? r.companyId ?? cameraCompany(r.cameraId) : undefined; }
      case 'user': return c.users.find(x => x.id === id)?.companyId;
      case 'group': return c.groups.find(x => x.id === id)?.companyId;
      case 'company': case 'policy': return id;
      case 'clip': return c.clips.find(x => x.id === id)?.companyId;
      case 'timelapse': return c.timelapses.find(x => x.id === id)?.companyId;
      case 'request': return c.accessRequests.find(x => x.id === id)?.companyId;
      case 'event': return cameraCompany(c.events.find(x => x.id === id)?.cameraId);
      default: return undefined;
    }
  };
  /** Troca ids por nomes no "antes e depois". */
  const resolve = (key: string, id: string): string | undefined => {
    const c = state.collections;
    if (key === 'permission') return allPermissions.find(p => p.id === id)?.label;
    if (key === 'cameraId' || key === 'cameraIds' || key === 'cameras') return c.cameras.find(x => x.id === id)?.name;
    if (key === 'userIds' || key === 'coordinatorId' || key === 'managerId') return c.users.find(x => x.id === id)?.name;
    if (key === 'groupIds') return c.groups.find(x => x.id === id)?.name;
    if (key === 'companyId') return c.companies.find(x => x.id === id)?.name;
    if (key === 'planId') return c.plans.find(x => x.id === id)?.name;
    if (key === 'resellerId' || key === 'integratorId') return c.resellers.find(x => x.id === id)?.name;
    if (key === 'unitId') return c.companies.flatMap(x => x.units).find(x => x.id === id)?.name;
    if (key === 'centralId') return c.centrals.find(x => x.id === id)?.name;
    if (key === 'role') return rolePresets[id as keyof typeof rolePresets]?.label;
    if (key === 'tier') return (tiers as Record<string, { label: string }>)[id]?.label;
    return undefined;
  };
  interface RecordInput {
    action: string; text: string; target?: { id: string; name: string; kind: AuditObjectKind | null }; companyId?: string | null; reason?: string;
    changes?: AuditChange[]; snapshot?: string | null; video?: AuditEntry['video']; rows?: number | null; result?: AuditEntry['result'];
    actor?: ActorLike; via?: { id: string; name: string } | null; at?: string; origin?: Partial<AuditEntry['origin']>;
  }
  /** Acrescenta um registro (nunca edita): número na sequência da empresa e resumo do anterior. */
  const record = (input: RecordInput): AuditEntry => {
    const support = input.action.startsWith('impersonation.');
    const now = actorNow();
    const actor = input.actor ?? (support ? ownerActor() : now.user);
    const via = input.via !== undefined ? input.via : input.actor || support ? null : now.via;
    let companyId: string | null;
    if (input.companyId !== undefined) companyId = input.companyId;
    else {
      const fromTarget = input.target?.kind ? companyOfTarget(input.target.kind, input.target.id) : undefined;
      companyId = fromTarget !== undefined ? fromTarget : actor.companyId ?? null;
    }
    const entry = sealEntry(state.collections.audit, {
      id: newId('aud'), at: input.at ?? demoNow(), actorId: actor.id, actorName: actor.name, actorRole: roleLabelOf(actor), actorCompanyId: actor.companyId ?? null,
      viaSupport: via, action: input.action, category: actionCategory(input.action), text: input.text,
      targetId: input.target?.id ?? '', targetName: input.target?.name ?? '', targetKind: input.target?.kind ?? null, companyId,
      reason: input.reason ?? '', changes: input.changes ?? [], snapshot: input.snapshot ?? null, video: input.video ?? null, rows: input.rows ?? null,
      origin: { ...originOf(via ? ownerActor() : actor), ...input.origin }, result: input.result ?? 'ok'
    });
    state.collections.audit.unshift(entry);
    afterRecord(entry);
    return entry;
  };
  const limitsFor = (companyId: string | null) => supervisionOf(state.collections.companies.find(c => c.id === companyId)?.supervision);
  /** Aviso de acesso fora do padrão para o administrador. */
  const raise = (kind: SecurityAlertKind, userId: string, userName: string, companyId: string | null, text: string, entryIds: string[]) => {
    const alert: SecurityAlert = { id: newId('sal'), userId, userName, companyId, at: demoNow(), kind, text, entryIds, status: 'open', resolvedBy: null, resolvedAt: null, note: '' };
    state.collections.securityAlerts.unshift(alert);
    notify('securityAlerts');
    return alert;
  };
  const afterRecord = (e: AuditEntry) => {
    if (e.result === 'ok' && ['clip.create', 'clip.download', 'timelapse.create', 'timelapse.download'].includes(e.action)) {
      const limit = limitsFor(e.actorCompanyId).downloadsPerHour;
      if (downloadsLastHour(state.collections.audit, e.actorId, e.at) === limit + 1) raise('many_downloads', e.actorId, e.actorName, e.actorCompanyId, `${limit + 1} cortes e downloads em menos de 1 hora (limite: ${limit})`, [e.id]);
    }
  };
  /** Alteração comum: frase, antes e depois, e como desfazer. */
  const recordChange = (name: CollectionName, verb: 'create' | 'update' | 'delete', before: Record<string, unknown> | null, after: Record<string, unknown> | null) => {
    const kind = AUDITED[name];
    if (!kind) return;
    const rec = (after ?? before)!;
    const id = String(rec.id);
    let label = String(rec.name ?? rec.title ?? id);
    if (name === 'alertPolicies') label = state.collections.companies.find(c => c.id === id)?.name ?? id;
    const changes = verb === 'update' && before && after ? diffRecords(kind, before, after, resolve) : [];
    if (verb === 'update' && !changes.length) return;
    let action = `${kind === 'partner' ? 'partner' : kind}.${verb}`;
    let text = changePhrase(verb, kind, label);
    if (name === 'cameras' && verb === 'update' && before?.status === 'draft' && after?.status !== 'draft') { action = 'camera.activate'; text = `Ativou a câmera ${label}`; }
    if (name === 'events') { if (verb !== 'update') return; action = 'event.update'; text = `Tratou a ocorrência ${label}`; }
    if (name === 'alertPolicies') { action = 'policy.update'; text = `Alterou os padrões de aviso de ${label}`; }
    const snapshot = verb === 'delete' ? JSON.stringify(before, (_k, v) => (typeof v === 'string' && v.startsWith('data:') ? '(imagem)' : v)).slice(0, 4000) : null;
    const companyId = name === 'companies' || name === 'alertPolicies' ? id : (rec.companyId as string | null | undefined) ?? (name === 'events' ? cameraCompany(rec.cameraId as string) : undefined);
    const entry = record({ action, text, target: { id, name: label, kind }, changes, snapshot, ...(companyId !== undefined ? { companyId } : {}) });
    if (verb === 'update' && before && after) {
      const keys = [...new Set(changes.map(c => c.key).filter((k): k is string => !!k))];
      state.undo[entry.id] = { collection: name, id, before: Object.fromEntries(keys.map(k => [k, clone(before[k] ?? null)])), after: Object.fromEntries(keys.map(k => [k, clone(after[k] ?? null)])) };
    }
  };
  const denyProtected = (name: CollectionName, verb: string) => {
    const what = name === 'audit' ? 'o registro de atividades' : name === 'securityAlerts' ? 'os avisos de segurança' : 'os pedidos de acesso';
    record({ action: 'audit.denied', text: `Tentou ${verb} ${what} pela API`, result: 'denied' }); save();
    throw new ApiError(name === 'audit' ? 'O registro de atividades não pode ser alterado nem apagado.' : 'Use as ações próprias desta tela.', 403);
  };

  /** O que a pessoa pode ver do registro (o servidor real filtra do mesmo jeito). */
  const visibleAudit = (): AuditEntry[] => {
    const u = me(), all = state.collections.audit, id = u.id ?? OWNER_ID;
    if (u.tier === 'plataforma') return all;
    const own = (e: AuditEntry) => e.actorId === id;
    if (!myPermissions().includes('logs.view')) return all.filter(own);
    if (u.resellerId) {
      const mine = new Set(state.collections.companies.filter(c => c.resellerId === u.resellerId || c.integratorId === u.resellerId).map(c => c.id));
      return all.filter(e => own(e) || (e.companyId && mine.has(e.companyId)) || (e.actorCompanyId && mine.has(e.actorCompanyId)));
    }
    if (u.role === 'admin') return all.filter(e => own(e) || e.companyId === u.companyId || e.actorCompanyId === u.companyId);
    // Coordenador: o que envolve as câmeras e as pessoas dos grupos dele.
    const groups = state.collections.groups.filter(g => g.coordinatorId === id);
    const cams = new Set(groups.flatMap(g => g.cameraIds)), people = new Set(groups.flatMap(g => g.userIds));
    return all.filter(e => own(e) || cams.has(e.targetId) || (e.video && cams.has(e.video.cameraId)) || people.has(e.actorId) || groups.some(g => g.id === e.targetId));
  };
  const visibleAlerts = (): SecurityAlert[] => {
    const u = me(), all = state.collections.securityAlerts;
    if (u.tier === 'plataforma') return all;
    if (!myPermissions().includes('logs.view')) return [];
    if (u.resellerId) { const mine = new Set(state.collections.companies.filter(c => c.resellerId === u.resellerId || c.integratorId === u.resellerId).map(c => c.id)); return all.filter(a => a.companyId && mine.has(a.companyId)); }
    if (u.role === 'admin') return all.filter(a => a.companyId === u.companyId);
    const people = new Set(state.collections.groups.filter(g => g.coordinatorId === u.id).flatMap(g => g.userIds));
    return all.filter(a => people.has(a.userId));
  };

  // Sessões de vídeo: o começo abre, o "continua" estende, o fim (ou 2 min sem sinal) grava UM registro.
  const flushView = (key: string) => {
    const v = state.views[key];
    if (!v) return;
    delete state.views[key];
    const cam = state.collections.cameras.find(c => c.id === v.cameraId);
    const actor: ActorLike | undefined = v.actorId === OWNER_ID ? ownerActor() : state.collections.users.find(u => u.id === v.actorId);
    if (!cam || !actor) return;
    const start = v.mode === 'recording' && v.first ? v.first : v.startedAt;
    const end = v.mode === 'recording' && v.last ? v.last : v.lastAt;
    const watchedSeconds = Math.max(1, Math.round(v.watched));
    const text = v.mode === 'live'
      ? `Assistiu ao vivo a câmera ${cam.name}`
      : `Assistiu gravação da câmera ${cam.name} (${brShort(start)}–${brShort(end).slice(6)})`;
    record({ action: v.mode === 'live' ? 'video.live' : 'video.recording', text, target: { id: cam.id, name: cam.name, kind: 'camera' }, actor, via: v.via, at: v.startedAt,
      video: { cameraId: cam.id, mode: v.mode, start, end, watchedSeconds }, reason: v.requestId ? `Pelo acesso liberado do pedido ${state.collections.accessRequests.find(r => r.id === v.requestId)?.number ?? ''} · ${watchedText(watchedSeconds)}` : watchedText(watchedSeconds) });
  };
  const flushStale = (all = false) => {
    const now = Date.parse(demoNow());
    for (const [key, v] of Object.entries(state.views)) if (all || now - Date.parse(v.lastAt) > VIEW_GAP_MS) flushView(key);
  };

  /** Pedidos sem resposta depois do prazo passam a "expirado" (e o solicitante é avisado). */
  const expireRequests = () => {
    const now = demoNow();
    for (const r of state.collections.accessRequests) {
      if (r.status === 'pending' && effectiveStatus(r, now) === 'expired') {
        r.status = 'expired';
        record({ action: 'request.expire', text: `O pedido ${r.number} expirou sem resposta`, target: { id: r.id, name: r.number, kind: 'request' }, actor: SYSTEM, via: null, companyId: r.companyId, at: r.expiresAt, origin: { ip: '—', city: '', device: 'Servidor', app: 'api', sessionId: 'sistema' } });
      }
    }
  };
  const decider = (): Decider => { const u = me(); return { id: u.id ?? OWNER_ID, tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, permissions: myPermissions() }; };
  const visibleRequests = (): AccessRequest[] => {
    const d = decider(), groups = state.collections.groups;
    const partner = d.resellerId ? new Set(state.collections.companies.filter(c => c.resellerId === d.resellerId || c.integratorId === d.resellerId).map(c => c.id)) : null;
    return state.collections.accessRequests.filter(r => r.requester.userId === d.id || canDecide(r, d, groups) || (partner?.has(r.companyId) ?? false)
      || (d.companyId === r.companyId && d.role === 'admin' && (d.permissions.includes('requests.decide') || d.permissions.includes('users.manage'))));
  };
  const requestById = (id: string) => {
    expireRequests();
    const r = visibleRequests().find(x => x.id === id);
    if (!r) throw new ApiError('Pedido não encontrado.', 404);
    return r;
  };
  const requesterName = (r: AccessRequest) => r.requester.organization && r.requester.organization !== r.requester.name ? r.requester.organization : r.requester.name;
  const cameraNames = (ids: string[]) => { const names = ids.map(id => state.collections.cameras.find(c => c.id === id)?.name ?? id); return names.length > 2 ? `${names.length} câmeras` : names.length === 2 ? `as câmeras ${names.join(' e ')}` : `a câmera ${names[0] ?? ''}`; };

  return {
    mode: 'mock',
    auth: {
      session: () => done(state.loggedIn ? session() : null),
      async login(email, password) {
        if (!email || !password) throw new ApiError('Informe e-mail e senha.', 400);
        const user = state.collections.users.find(u => u.email.toLowerCase() === email.trim().toLowerCase());
        const now = demoNow();
        const target = user ? { id: user.id, name: user.name, kind: 'user' as const } : undefined;
        // Conta travada (a conta dona da demonstração nunca fica travada, para a demonstração não parar).
        if (user && user.id !== OWNER_ID && user.lockedUntil && user.lockedUntil > now) {
          record({ action: 'auth.denied', text: 'Tentou entrar com a conta travada', actor: user, via: null, target, result: 'denied' }); save();
          throw new ApiError('Conta travada por senhas erradas. Tente mais tarde ou fale com o administrador.', 423);
        }
        // Demonstração: a senha "errada" simula uma senha errada.
        if (password === 'errada') {
          if (user) {
            const n = (state.failed[user.id] ?? 0) + 1;
            state.failed[user.id] = n;
            record({ action: 'auth.failed', text: `Senha errada (${n}ª tentativa)`, actor: user, via: null, target, result: 'failed' });
            const company = state.collections.companies.find(c => c.id === user.companyId);
            const limit = user.access.lockAfter ?? company?.security.lockAfter ?? 5;
            if (limit > 0 && n >= limit) {
              state.failed[user.id] = 0;
              if (user.id !== OWNER_ID) user.lockedUntil = new Date(Date.parse(now) + 30 * 60_000).toISOString();
              const e = record({ action: 'auth.locked', text: `${n} senhas erradas: conta travada por 30 minutos`, actor: user, via: null, target, result: 'denied' });
              raise('failed_logins', user.id, user.name, user.companyId, `${n} senhas erradas seguidas: conta travada por 30 minutos`, [e.id]);
              save();
              throw new ApiError('Muitas senhas erradas: a conta ficou travada por 30 minutos. Fale com o administrador.', 423);
            }
          }
          save();
          throw new ApiError('E-mail ou senha incorretos.', 401);
        }
        state.loggedIn = true;
        if (user) state.failed[user.id] = 0;
        record({ action: 'auth.login', text: 'Entrou', actor: ownerActor(), via: null, target: { id: OWNER_ID, name: state.profile.name, kind: 'user' } });
        save();
        return session();
      },
      async logout() {
        flushStale(true);
        const imp = state.impersonation, target = imp && state.collections.users.find(u => u.id === imp.userId);
        if (imp && target) record({ action: 'impersonation.end', text: 'Voltou para a própria conta', target: { id: target.id, name: target.name, kind: 'user' }, companyId: target.companyId, reason: imp.reason });
        record({ action: 'auth.logout', text: 'Saiu', actor: ownerActor(), via: null, target: { id: OWNER_ID, name: state.profile.name, kind: 'user' } });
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
        flushStale(true);
        state.impersonation = { userId, reason: reason.trim(), startedAt: new Date().toISOString() };
        record({ action: 'impersonation.start', text: `Entrou como ${target.name}`, target: { id: target.id, name: target.name, kind: 'user' }, companyId: target.companyId, reason: reason.trim() }); save();
        return session();
      },
      async stopImpersonation() {
        flushStale(true);
        const imp = state.impersonation, target = imp && state.collections.users.find(u => u.id === imp.userId);
        if (imp && target) record({ action: 'impersonation.end', text: 'Voltou para a própria conta', target: { id: target.id, name: target.name, kind: 'user' }, companyId: target.companyId, reason: imp.reason });
        state.impersonation = null; save();
        return session();
      },
      async requestPasswordReset() { /* na demonstração nenhum e-mail é enviado */ },
      async resetPassword() { /* na demonstração nenhuma senha é alterada */ }
    },
    list: name => {
      if (name === 'clips' || name === 'timelapses') { settle(name); save(); return done(visibleFiles(state.collections[name] as Array<Clip | Timelapse>)) as never; }
      if (name === 'alertPrefs') { const mine = myPrefs(); save(); return done([mine]) as never; }
      if (name === 'audit') { flushStale(); expireRequests(); save(); return done(visibleAudit()) as never; }
      if (name === 'securityAlerts') return done(visibleAlerts()) as never;
      if (name === 'accessRequests') { expireRequests(); save(); return done(visibleRequests()) as never; }
      return done(state.collections[name]);
    },
    get: (name, id) => {
      if (name === 'clips' || name === 'timelapses') { settle(name); return done(visibleFiles(state.collections[name] as Array<Clip | Timelapse>).find(x => x.id === id) ?? null) as never; }
      if (name === 'audit') return done(visibleAudit().find(x => x.id === id) ?? null) as never;
      if (name === 'securityAlerts') return done(visibleAlerts().find(x => x.id === id) ?? null) as never;
      if (name === 'accessRequests') { expireRequests(); return done(visibleRequests().find(x => x.id === id) ?? null) as never; }
      return done(list(name).find(x => x.id === id) ?? null);
    },
    async create(name, item) {
      if (PROTECTED.includes(name)) denyProtected(name, 'criar');
      let rec = { ...item, id: item.id || newId(PREFIX[name]) } as ItemOf<typeof name>;
      if (name === 'cameras') rec = withServer(rec as unknown as Camera) as unknown as ItemOf<typeof name>;
      list(name).push(rec);
      recordChange(name, 'create', null, rec as unknown as Record<string, unknown>);
      save();
      if (name === 'events') listeners.forEach(fn => fn({ type: 'event.created', event: clone(rec) as never }));
      return clone(rec);
    },
    async update(name, id, patch) {
      if (PROTECTED.includes(name)) denyProtected(name, 'alterar');
      const items = list(name), index = items.findIndex(x => x.id === id);
      const code = (patch as { accessCode?: string }).accessCode;
      if (name === 'companies' && code && state.collections.companies.some(c => c.id !== id && c.accessCode.toUpperCase() === code.toUpperCase())) {
        throw new ApiError('Este código já é usado por outra empresa. Escolha outro.', 409);
      }
      if (index < 0) throw new ApiError('Registro não encontrado.', 404);
      const before = items[index];
      items[index] = { ...items[index], ...patch, id };
      if (name === 'cameras') items[index] = withServer(items[index] as unknown as Camera) as unknown as ItemOf<typeof name>;
      recordChange(name, 'update', before as unknown as Record<string, unknown>, items[index] as unknown as Record<string, unknown>);
      save();
      return clone(items[index]);
    },
    async remove(name, id) {
      if (PROTECTED.includes(name)) denyProtected(name, 'apagar');
      const items = list(name), index = items.findIndex(x => x.id === id);
      const removed = index >= 0 ? items[index] : null;
      if (removed && name === 'sessions') {
        const ses = removed as unknown as { userId: string; device: string };
        const who = state.collections.users.find(u => u.id === ses.userId);
        record({ action: 'session.end', text: `Encerrou a sessão de ${who?.name ?? 'usuário'} (${ses.device})`, target: { id: ses.userId, name: who?.name ?? ses.userId, kind: 'user' } });
      }
      if (removed && (name === 'clips' || name === 'timelapses')) {
        const f = removed as unknown as Clip | Timelapse;
        record({ action: name === 'clips' ? 'clip.delete' : 'timelapse.delete', text: `Excluiu ${name === 'clips' ? 'o corte' : 'o timelapse'} ${f.protocol}`, target: { id, name: f.protocol, kind: name === 'clips' ? 'clip' : 'timelapse' }, companyId: f.companyId, reason: f.name });
      }
      if (removed) recordChange(name, 'delete', removed as unknown as Record<string, unknown>, null);
      if (index >= 0) items.splice(index, 1);
      if (name === 'cameras') delete state.secrets[id];
      if (name === 'clips' || name === 'timelapses') delete state.jobs[id];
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
        user.access = { ...user.access, mfaEnabled: true };
        record({ action: 'mfa.enable', text: `Ativou o autenticador de ${user.name}`, target: { id: user.id, name: user.name, kind: 'user' } }); save();
      },
      async mfaReset(userId) {
        const user = state.collections.users.find(u => u.id === userId);
        if (user) { user.access = { ...user.access, mfaEnabled: false }; record({ action: 'mfa.reset', text: `Desativou o autenticador de ${user.name}`, target: { id: user.id, name: user.name, kind: 'user' } }); save(); }
      },
      async sendNewPassword(userId) {
        // Na demonstração nenhum e-mail é enviado. A senha nunca entra no registro.
        const user = state.collections.users.find(u => u.id === userId);
        if (user) { record({ action: 'password.send', text: `Enviou uma senha nova para ${user.name}`, target: { id: user.id, name: user.name, kind: 'user' } }); save(); }
      },
      async unlock(userId, reason) {
        need('users.manage', 'Você não tem permissão para destravar contas.');
        const user = state.collections.users.find(u => u.id === userId);
        if (!user) throw new ApiError('Usuário não encontrado.', 404);
        user.lockedUntil = null; state.failed[userId] = 0;
        const e = record({ action: 'auth.unlock', text: `Desbloqueou a conta de ${user.name}`, target: { id: user.id, name: user.name, kind: 'user' }, reason: reason.trim() });
        for (const a of state.collections.securityAlerts) if (a.userId === userId && a.kind === 'failed_logins' && a.status !== 'resolved') {
          a.status = 'resolved'; a.resolvedBy = e.actorName; a.resolvedAt = e.at; a.note = reason.trim() || 'Conta destravada.';
        }
        save(); notify('securityAlerts');
      }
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
        if (secrets.password || secrets.verificationCode) record({ action: 'camera.credentials.update', text: `Trocou as credenciais da câmera ${c.name}`, target: { id: c.id, name: c.name, kind: 'camera' } });
        save();
      },
      async revealSecrets(cameraId) {
        const c = camera(cameraId);
        if (!myPermissions().includes('cameras.credentials')) throw new ApiError('Você não tem permissão para ver as credenciais desta câmera.', 403);
        const stored = state.secrets[cameraId] ?? {};
        const conn = c.connection;
        const has = (conn.type === 'rtsp' || conn.type === 'onvif') ? conn.passwordSet : false;
        record({ action: 'camera.credentials.view', text: `Viu as credenciais da câmera ${c.name}`, target: { id: c.id, name: c.name, kind: 'camera' }, reason: 'Acesso técnico' }); save();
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
        record({ action: 'camera.restart', text: `Reiniciou a transmissão da câmera ${c.name}`, target: { id: c.id, name: c.name, kind: 'camera' } }); save();
      }
    },
    clips: {
      async create(draft) {
        need('recordings.export', 'Você não tem permissão para baixar trechos de vídeo.');
        const clip = makeClip(draft);
        save();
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
        record({ action: 'timelapse.create', text: `Gerou o timelapse ${item.protocol}`, target: { id: item.id, name: item.protocol, kind: 'timelapse' }, companyId: item.companyId, reason: item.name }); save();
        return clone(item);
      },
      async download(kind, id, cameraId) {
        need('recordings.export', 'Você não tem permissão para baixar trechos de vídeo.');
        const item = file(kind, id);
        if (!canDownload(item, DEMO_DATE)) throw new ApiError(item.status === 'expired' ? 'Este arquivo venceu e não pode mais ser baixado.' : 'O arquivo ainda não está pronto.', 409);
        item.accessLog.unshift({ at: demoNow(), who: myName(), ip: myIp(), kind: 'download' });
        record({ action: kind === 'clips' ? 'clip.download' : 'timelapse.download', text: `Baixou ${kind === 'clips' ? 'o corte' : 'o timelapse'} ${item.protocol}`, target: { id, name: item.protocol, kind: kind === 'clips' ? 'clip' : 'timelapse' }, companyId: item.companyId, reason: cameraId ? `Arquivo da câmera ${state.collections.cameras.find(c => c.id === cameraId)?.name ?? cameraId}` : item.name }); save();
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
        record({ action: 'file.link', text: `Criou link de ${options.hours >= 48 ? `${Math.round(options.hours / 24)} dias` : `${options.hours} h`} ${kind === 'clips' ? 'do corte' : 'do timelapse'} ${item.protocol}`, target: { id, name: item.protocol, kind: kind === 'clips' ? 'clip' : 'timelapse' }, companyId: item.companyId, reason: `Válido até ${brShort(link.expiresAt)}${options.password ? ', com senha' : ''}.` }); save();
        return { ...clone(link), url: `https://videos.exemplo.test/l/${link.id}` };
      },
      async revokeLink(kind, id, linkId) {
        need('recordings.share', 'Você não tem permissão para compartilhar vídeo com link externo.');
        const item = file(kind, id);
        const link = item.links.find(l => l.id === linkId);
        if (link) {
          link.revoked = true; delete state.vault['link:' + linkId]; item.accessLog.unshift({ at: demoNow(), who: myName(), ip: myIp(), kind: 'link-revoked' });
          record({ action: 'file.link.revoke', text: `Cancelou um link ${kind === 'clips' ? 'do corte' : 'do timelapse'} ${item.protocol}`, target: { id, name: item.protocol, kind: kind === 'clips' ? 'clip' : 'timelapse' }, companyId: item.companyId });
          save();
        }
      },
      async extend(kind, id, validUntil) {
        const item = file(kind, id);
        const limits = clipLimits(companyPlan(item.companyId));
        if (validUntil === null ? limits.maxDays !== null : limits.maxDays !== null && validUntil > (validUntilFrom(DEMO_DATE, limits.maxDays) ?? '')) throw new ApiError('Validade acima do limite do plano.', 400);
        if (item.status === 'expired') throw new ApiError('Arquivo expirado não pode ser prorrogado: a gravação original pode já ter sido apagada.', 409);
        const was = item.validUntil;
        item.validUntil = validUntil;
        item.accessLog.unshift({ at: demoNow(), who: myName(), ip: myIp(), kind: 'extended' });
        record({ action: 'file.extend', text: `Prorrogou a validade ${kind === 'clips' ? 'do corte' : 'do timelapse'} ${item.protocol}`, target: { id, name: item.protocol, kind: kind === 'clips' ? 'clip' : 'timelapse' }, companyId: item.companyId, changes: [{ field: 'Validade', before: was ?? 'Manter', after: validUntil ?? 'Manter' }] });
        save();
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
        record({ action: 'event.update', text: `Classificou a ocorrência ${ev.title} como ${label}`, target: { id: ev.id, name: ev.title, kind: 'event' }, reason: note ?? '' });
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
        record({ action: 'central.token', text: `${token ? 'Trocou' : 'Apagou'} o token da central ${ctr.name}`, target: { id, name: ctr.name, kind: 'central' }, companyId: null }); save();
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
    audit: {
      async trackVideo(hit) {
        flushStale();
        const { user, via } = actorNow();
        const cam = camera(hit.cameraId);
        const now = demoNow();
        if (hit.requestId) {
          const r = state.collections.accessRequests.find(x => x.id === hit.requestId);
          const check = r ? grantAllows(r, cam.id, hit.mode, now, hit.position) : { ok: false, reason: 'Pedido não encontrado.' };
          if (!check.ok) throw new ApiError(check.reason, 403);
        }
        const key = `${user.id}|${cam.id}|${hit.mode}`;
        let v = state.views[key];
        if (!v) {
          if (hit.phase === 'stop') return;
          v = state.views[key] = { actorId: user.id, via, cameraId: cam.id, mode: hit.mode, startedAt: now, lastAt: now, watched: 0, first: hit.position ?? null, last: hit.position ?? null, requestId: hit.requestId ?? null };
          // Muitas câmeras diferentes em 10 minutos: aviso ao administrador.
          const limit = limitsFor(user.companyId).camerasPer10Min;
          const open = Object.values(state.views).filter(x => x.actorId === user.id).map(x => x.cameraId);
          const distinct = new Set([...open, ...state.collections.audit.filter(e => e.video && e.actorId === user.id && Date.parse(e.video.end) >= Date.parse(now) - 600_000).map(e => e.video!.cameraId)]);
          if (distinct.size === limit + 1 || (distinct.size > limit && camerasLast10Min(state.collections.audit, user.id, now) === limit)) {
            raise('many_cameras', user.id, user.name, user.companyId, `${distinct.size} câmeras diferentes abertas em 10 minutos (limite: ${limit})`, []);
          }
        } else {
          v.watched += Math.min(90, Math.max(0, (Date.parse(now) - Date.parse(v.lastAt)) / 1000));
          v.lastAt = now;
          if (hit.position) {
            if (!v.first || hit.position < v.first) v.first = hit.position;
            if (!v.last || hit.position > v.last) v.last = hit.position;
          }
        }
        if (hit.phase === 'stop') flushView(key);
        save();
      },
      async trackPage(path, title) {
        const { user } = actorNow();
        if (!user.access?.logPages) return;
        record({ action: 'page.view', text: `Abriu a página ${title}`, reason: path }); save();
      },
      async sensitive(action, targetId) {
        const c = camera(targetId);
        record({ action, text: `Mostrou o endereço RTSP da câmera ${c.name}`, target: { id: c.id, name: c.name, kind: 'camera' } }); save();
      },
      async open(entryId) {
        const e = visibleAudit().find(x => x.id === entryId);
        if (!e) throw new ApiError('Registro não encontrado.', 404);
        const { user } = actorNow(), key = `${user.id}|${entryId}`, now = demoNow();
        if (state.opened[key] && Date.parse(now) - Date.parse(state.opened[key]) < 10 * 60_000) return;
        state.opened[key] = now;
        if (e.action === 'audit.open') return; // abrir o registro de "abriu" não gera outro
        record({ action: 'audit.open', text: `Abriu o registro nº ${e.seq}`, target: { id: e.id, name: `nº ${e.seq}`, kind: 'audit' }, companyId: e.companyId }); save();
      },
      async verify(companyId) {
        const u = me();
        if (u.tier !== 'plataforma') {
          const allowed = u.companyId ? [u.companyId] : state.collections.companies.filter(c => c.resellerId === u.resellerId || c.integratorId === u.resellerId).map(c => c.id);
          if (!companyId || !allowed.includes(companyId)) throw new ApiError('Você não pode conferir o registro desta empresa.', 403);
        }
        return verifyChain(state.collections.audit, companyId);
      },
      async exportFile(format, filter) {
        need('logs.export', 'Você não tem permissão para exportar o registro de atividades.');
        flushStale();
        const rows = filterAudit(visibleAudit(), { ...filter, categories: filter.categories as AuditFilter['categories'] });
        const csv = auditCsv(rows, brFull);
        const stamp = demoNow();
        let content: string, mime: string, filename: string;
        if (format === 'csv') { content = csv; mime = 'text/csv;charset=utf-8'; filename = `registro-de-atividades-${DEMO_DATE}.csv`; }
        else {
          // Demonstração: página pronta para imprimir como PDF. O servidor real gera o PDF assinado.
          const esc = (t: string) => t.replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
          const body = rows.map(e => `<tr><td>${e.seq}</td><td>${esc(brFull(e.at))}</td><td>${esc(e.actorName)}<br><small>${esc(e.actorRole)}</small></td><td>${esc(e.text)}${e.changes.map(c => `<br><small>${esc(c.field)}: ${esc(c.before ?? '—')} → ${esc(c.after ?? '—')}</small>`).join('')}</td><td>${esc(e.origin.ip)}<br><small>${esc(e.origin.city)} · ${esc(e.origin.device)}</small></td></tr>`).join('');
          content = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Registro de atividades</title><style>body{font:12px system-ui,sans-serif;margin:24px;color:#1d2b28}h1{font-size:18px}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #d5ddd9;padding:6px;text-align:left;vertical-align:top}small{color:#5b6b66}footer{margin-top:16px;font-size:11px;color:#5b6b66;word-break:break-all}</style></head><body><h1>Registro de atividades · NUVMI Vision</h1><p>${rows.length} registros · gerado em ${esc(brFull(stamp))} por ${esc(actorNow().user.name)}</p><table><thead><tr><th>Nº</th><th>Quando</th><th>Quem</th><th>O quê</th><th>De onde</th></tr></thead><tbody>${body}</tbody></table><footer>Resumo do conteúdo (CSV equivalente): ${demoHash(csv)}<br>Demonstração: o servidor real entrega o PDF assinado.</footer></body></html>`;
          mime = 'text/html;charset=utf-8'; filename = `registro-de-atividades-${DEMO_DATE}.html`;
        }
        const hashOut = demoHash(content);
        record({ action: 'audit.export', text: `Exportou o registro de atividades (${rows.length} ${rows.length === 1 ? 'linha' : 'linhas'}, ${format.toUpperCase()})`, rows: rows.length, reason: `Resumo ${hashOut.slice(0, 16)}…` });
        save();
        return { filename, mime, content, rows: rows.length, hash: hashOut };
      },
      async undo(entryId) {
        const e = visibleAudit().find(x => x.id === entryId);
        if (!e) throw new ApiError('Registro não encontrado.', 404);
        const info = state.undo[entryId];
        if (!info) throw new ApiError('Esta ação não pode ser desfeita.', 409);
        if (state.undone.includes(entryId)) throw new ApiError('Esta alteração já foi desfeita.', 409);
        const perms = EDIT_PERMISSION[info.collection] ?? [];
        if (!perms.some(p => myPermissions().includes(p))) throw new ApiError('Você não tem permissão para editar este item.', 403);
        const items = list(info.collection) as unknown as Array<Record<string, unknown>>;
        const index = items.findIndex(x => x.id === info.id);
        if (index < 0) throw new ApiError('Este item não existe mais.', 404);
        const current = items[index];
        if (Object.keys(info.after).some(k => stableJson(current[k] ?? null) !== stableJson(info.after[k] ?? null))) {
          throw new ApiError('Este item mudou depois desta alteração. Desfaça antes as alterações mais novas.', 409);
        }
        const before = clone(current);
        items[index] = { ...current, ...clone(info.before) };
        const kind = AUDITED[info.collection] ?? 'other';
        const changes = diffRecords(kind, before, items[index], resolve);
        state.undone.push(entryId);
        const { noun, article } = objectNouns[kind];
        const out = record({ action: 'change.undo', text: `Desfez a alteração ${article === 'a' ? 'da' : 'do'} ${noun} ${e.targetName}`, target: { id: info.id, name: e.targetName, kind }, companyId: e.companyId, changes, reason: `Registro nº ${e.seq}` });
        state.undo[out.id] = { collection: info.collection, id: info.id, before: clone(info.after), after: clone(info.before) };
        save(); notify(info.collection);
        return clone(out);
      },
      async setAlert(alertId, status, note) {
        need('logs.view', 'Você não tem permissão para tratar avisos de segurança.');
        const a = visibleAlerts().find(x => x.id === alertId);
        if (!a) throw new ApiError('Aviso não encontrado.', 404);
        if (status === 'resolved') {
          const e = record({ action: 'alert.resolve', text: `Resolveu o aviso "${securityAlertLabels[a.kind]}" de ${a.userName}`, target: { id: a.userId, name: a.userName, kind: 'user' }, companyId: a.companyId, reason: note?.trim() ?? '' });
          a.status = 'resolved'; a.resolvedBy = e.actorName; a.resolvedAt = e.at; a.note = note?.trim() ?? '';
        } else if (a.status === 'open') a.status = 'seen';
        save();
        return clone(a);
      },
      async simulate(kind) {
        const users = state.collections.users;
        const byId = (id: string) => users.find(u => u.id === id)!;
        if (kind === 'new_location') {
          const u = byId('usr-10');
          const e = record({ action: 'auth.login', text: 'Login de local novo (Fortaleza)', actor: u, via: null, target: { id: u.id, name: u.name, kind: 'user' }, origin: { ip: '198.51.100.91', city: 'Fortaleza', device: 'Chrome · Android', app: 'android', sessionId: newId('ses') } });
          raise('new_location', u.id, u.name, u.companyId, 'Login de um endereço novo: 198.51.100.91 (Fortaleza, aprox.) · Chrome · Android', [e.id]);
        } else if (kind === 'failed_logins') {
          const u = byId('usr-03');
          const ids: string[] = [];
          for (let n = 1; n <= 5; n++) ids.push(record({ action: 'auth.failed', text: `Senha errada (${n}ª tentativa)`, actor: u, via: null, target: { id: u.id, name: u.name, kind: 'user' }, result: 'failed' }).id);
          u.lockedUntil = new Date(Date.parse(demoNow()) + 30 * 60_000).toISOString();
          ids.push(record({ action: 'auth.locked', text: '5 senhas erradas: conta travada por 30 minutos', actor: u, via: null, target: { id: u.id, name: u.name, kind: 'user' }, result: 'denied' }).id);
          raise('failed_logins', u.id, u.name, u.companyId, '5 senhas erradas seguidas: conta travada por 30 minutos', ids);
        } else if (kind === 'off_hours') {
          const u = byId('usr-02');
          const e = record({ action: 'auth.denied', text: 'Tentou entrar fora do horário permitido (seg. a sex., 07:00–19:00)', actor: u, via: null, target: { id: u.id, name: u.name, kind: 'user' }, result: 'denied' });
          raise('off_hours', u.id, u.name, u.companyId, 'Tentou entrar fora do horário permitido (07:00–19:00)', [e.id]);
        } else {
          const u = byId('usr-02');
          const limit = limitsFor(u.companyId).downloadsPerHour;
          for (let n = 0; n <= limit; n++) record({ action: 'clip.download', text: 'Baixou o corte CRT-2026-000131', actor: u, via: null, target: { id: 'crt-04', name: 'CRT-2026-000131', kind: 'clip' }, companyId: u.companyId });
        }
        save(); notify('audit', 'securityAlerts', 'users');
      }
    },
    requests: {
      async directory() {
        const u = me();
        const visible = new Set(scopeCameras({ id: u.id ?? '', tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, unitId: u.unitId ?? null }, state.collections.cameras, state.collections.groups, state.collections.companies).map(c => c.id));
        // Equipe NUVMI vê tudo; na demonstração, ela pode pedir para qualquer empresa (para mostrar o fluxo).
        // Câmeras da própria empresa não entram: dentro da empresa o caminho é o grupo ou a permissão.
        const cams = state.collections.cameras.filter(c => c.companyId && c.status !== 'draft' && (u.tier === 'plataforma' || (!visible.has(c.id) && c.companyId !== u.companyId)));
        return state.collections.companies.filter(co => co.status === 'active' || co.status === 'trial').map(co => ({
          companyId: co.id, companyName: co.name, cameras: cams.filter(c => c.companyId === co.id).map(c => ({ id: c.id, name: c.name, location: c.location }))
        })).filter(x => x.cameras.length);
      },
      async createCamera(draft) {
        const problem = cameraRequestProblem(draft, state.collections.cameras);
        if (problem) throw new ApiError(problem[1], 400);
        const company = state.collections.companies.find(c => c.id === draft.companyId)!;
        const { user } = actorNow(), now = demoNow();
        const org = user.companyId ? state.collections.companies.find(c => c.id === user.companyId)?.name ?? '' : user.tier === 'plataforma' ? 'Equipe NUVMI' : state.collections.resellers.find(r => r.id === (user as User).resellerId)?.name ?? '';
        const r: AccessRequest = {
          id: newId('req'), number: nextRequestNumber(Number(DEMO_DATE.slice(0, 4)), state.collections.accessRequests), kind: 'camera',
          requester: { userId: user.id, name: user.name, organization: org, verified: !!user.publicSecurity, email: user.email ?? '', phone: user.phone ?? '' },
          companyId: company.id, cameraIds: [...draft.cameraIds], wants: [...draft.wants], period: draft.wants.some(w => w !== 'live') ? draft.period : null,
          permission: null, account: null, reason: draft.reason.trim(), attachments: draft.attachments.slice(0, 5), desiredHours: draft.desiredHours,
          status: 'pending', createdAt: now, expiresAt: expiryFrom(now, limitsFor(company.id).requestHours), seenAt: null, decision: null, revoked: null
        };
        state.collections.accessRequests.unshift(r);
        const wants = r.wants.map(w => modeLabels[w].toLowerCase()).join(', ');
        record({ action: 'request.create', text: `Pediu ${wants} de ${cameraNames(r.cameraIds)} (${company.name})`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: company.id, reason: r.reason });
        save(); notify('accessRequests');
        return clone(r);
      },
      async createPermission(permission, reason) {
        const perm = allPermissions.find(p => p.id === permission);
        if (!perm) throw new ApiError('Permissão desconhecida.', 400);
        if (myPermissions().includes(permission)) throw new ApiError('Você já tem esta permissão.', 409);
        if (reason.trim().length < 5) throw new ApiError('Explique em poucas palavras para que você precisa.', 400);
        const { user } = actorNow(), now = demoNow();
        if (!user.companyId) throw new ApiError('Peça à equipe do seu parceiro ou da NUVMI.', 400);
        if (state.collections.accessRequests.some(r => r.kind === 'permission' && r.status === 'pending' && r.requester.userId === user.id && r.permission === permission && effectiveStatus(r, now) === 'pending')) {
          throw new ApiError('Você já pediu esta permissão. Aguarde a resposta.', 409);
        }
        const company = state.collections.companies.find(c => c.id === user.companyId);
        const r: AccessRequest = {
          id: newId('req'), number: nextRequestNumber(Number(DEMO_DATE.slice(0, 4)), state.collections.accessRequests), kind: 'permission',
          requester: { userId: user.id, name: user.name, organization: company?.name ?? '', verified: false, email: user.email ?? '', phone: user.phone ?? '' },
          companyId: user.companyId, cameraIds: [], wants: [], period: null, permission, account: null, reason: reason.trim(), attachments: [], desiredHours: null,
          status: 'pending', createdAt: now, expiresAt: expiryFrom(now, limitsFor(user.companyId).requestHours), seenAt: null, decision: null, revoked: null
        };
        state.collections.accessRequests.unshift(r);
        record({ action: 'request.create', text: `Pediu a permissão "${perm.label}"`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: user.companyId, reason: r.reason });
        save(); notify('accessRequests');
        return clone(r);
      },
      async requestAccount(draft) {
        const problem = accountRequestProblem({ ...draft, unitId: null });
        if (problem) throw new ApiError(problem[1], 400);
        const company = state.collections.companies.find(c => c.accessCode && c.accessCode.toUpperCase() === draft.accessCode.trim().toUpperCase());
        if (!company) throw new ApiError('Código não encontrado. Confira com a administração do condomínio ou da empresa.', 404);
        const now = demoNow();
        const r: AccessRequest = {
          id: newId('req'), number: nextRequestNumber(Number(DEMO_DATE.slice(0, 4)), state.collections.accessRequests), kind: 'account',
          requester: { userId: null, name: draft.name.trim(), organization: company.name, verified: false, email: draft.email.trim(), phone: draft.phone.trim() },
          companyId: company.id, cameraIds: [], wants: [], period: null, permission: null, account: { unitId: null, role: draft.role.trim() }, reason: draft.reason.trim(),
          attachments: [], desiredHours: null, status: 'pending', createdAt: now, expiresAt: expiryFrom(now, Math.max(24, limitsFor(company.id).requestHours)), seenAt: null, decision: null, revoked: null
        };
        state.collections.accessRequests.unshift(r);
        record({ action: 'request.create', text: `Pediu uma conta (${r.account!.role})`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: company.id,
          actor: { id: 'pub-' + r.id, name: r.requester.name, companyId: null, label: 'Pedido de conta' }, via: null, origin: { ip: '192.0.2.61', city: 'Goiânia', device: 'Navegador', app: 'web', sessionId: 'publico' } });
        save(); notify('accessRequests');
        return { number: r.number };
      },
      async markSeen(id) {
        const r = requestById(id);
        if (r.seenAt || !canDecide(r, decider(), state.collections.groups)) return;
        r.seenAt = demoNow();
        record({ action: 'request.seen', text: `Abriu o pedido ${r.number}`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: r.companyId });
        save();
      },
      async decide(id, d) {
        const r = requestById(id);
        if (r.status !== 'pending') throw new ApiError('Este pedido não está mais aguardando resposta.', 409);
        if (!canDecide(r, decider(), state.collections.groups)) throw new ApiError('Você não pode decidir este pedido.', 403);
        const { user } = actorNow(), now = demoNow();
        const base = { byId: user.id, byName: user.name, at: now, note: d.note.trim(), granted: [] as AccessRequest['wants'], accessUntil: null as string | null, clipId: null as string | null, role: null as string | null, groupId: null as string | null };
        const target = { id: r.id, name: r.number, kind: 'request' as const };
        if (d.outcome === 'reject') {
          if (d.note.trim().length < 5) throw new ApiError('Escreva o motivo da recusa: quem pediu vai ver.', 400);
          r.status = 'rejected'; r.decision = { ...base, outcome: 'reject' };
          record({ action: 'request.reject', text: `Recusou o pedido de ${requesterName(r)}`, target, companyId: r.companyId, reason: d.note.trim() });
        } else if (r.kind === 'camera' && d.outcome === 'clip') {
          if (!r.period) throw new ApiError('O pedido não tem período de gravação para gerar o corte.', 400);
          const limits = clipLimits(companyPlan(r.companyId));
          const clip = makeClip({ cameraIds: r.cameraIds, name: `Pedido ${r.number} · ${requesterName(r)}`, start: r.period.start, end: r.period.end, speed: 'normal', eventId: null,
            options: { timestamp: true, watermark: true }, validityDays: limits.validities.includes(7) ? 7 : limits.validities[0] });
          r.status = 'approved'; r.decision = { ...base, outcome: 'clip', clipId: clip.id };
          record({ action: 'request.clip', text: `Enviou só um corte (${clip.protocol}) para ${requesterName(r)}`, target, companyId: r.companyId, reason: d.note.trim() || 'Sem acesso às câmeras.' });
        } else if (r.kind === 'camera') {
          const granted = (['live', 'recording', 'download'] as const).filter(m => d.granted.includes(m));
          if (!granted.length) throw new ApiError('Escolha o que liberar.', 400);
          if (granted.some(m => m !== 'live') && !r.period) throw new ApiError('O pedido não tem período de gravação.', 400);
          r.status = 'approved'; r.decision = { ...base, outcome: 'access', granted: [...granted], accessUntil: accessUntilFrom(now, d.hours) };
          const how = granted.map(m => modeLabels[m].toLowerCase()).join(', ');
          record({ action: 'request.approve', text: `Liberou ${cameraNames(r.cameraIds)} para ${requesterName(r)}`, target, companyId: r.companyId,
            reason: `${how} · ${d.hours === null ? 'até revogar' : d.hours >= 48 ? `${Math.round(d.hours / 24)} dias` : `${d.hours} h`}${d.note.trim() ? ` · ${d.note.trim()}` : ''}` });
        } else if (r.kind === 'permission') {
          const u = state.collections.users.find(x => x.id === r.requester.userId);
          if (!u || !r.permission) throw new ApiError('Usuário não encontrado.', 404);
          if (!myPermissions().includes(r.permission) && me().tier !== 'plataforma') throw new ApiError('Você não tem esta permissão, então não pode liberá-la.', 403);
          const before = clone(u);
          u.permissions = [...new Set([...effectivePermissions(u), r.permission])];
          r.status = 'approved'; r.decision = { ...base, outcome: 'access' };
          const label = allPermissions.find(p => p.id === r.permission)?.label ?? r.permission;
          record({ action: 'request.approve', text: `Liberou a permissão "${label}" para ${u.name}`, target, companyId: r.companyId, changes: diffRecords('user', before, u, resolve) });
        } else {
          if (!myPermissions().includes('users.manage')) throw new ApiError('Você não tem permissão para cadastrar usuários.', 403);
          const role = d.role && d.role in rolePresets ? d.role : 'resident';
          const tier = role === 'resident' ? 'residencial' : role === 'coordinator' ? 'coordenador' : role === 'admin' ? 'gerente' : 'operador';
          const nu: User = {
            id: newId('usr'), name: r.requester.name, email: r.requester.email, phone: r.requester.phone, tier, role, companyId: r.companyId, resellerId: null, unitId: r.account?.unitId ?? null,
            coordinatorId: null, managerId: null, status: 'invited', lastAccess: '', notifications: { email: true, sms: false, whatsapp: false, telegram: false }, permissions: null,
            access: { mfa: null, mfaEnabled: false, maxSessions: null, lockAfter: null, idleMinutes: null, ipAllow: [], validUntil: null, appAccess: true, logPages: false, schedule: [] },
            unit: '', publicSecurity: false, apartment: null, lockedUntil: null
          };
          state.collections.users.push(nu);
          const group = d.groupId ? state.collections.groups.find(g => g.id === d.groupId && g.companyId === r.companyId) : undefined;
          if (group && !group.userIds.includes(nu.id)) group.userIds.push(nu.id);
          r.status = 'approved'; r.decision = { ...base, outcome: 'access', role, groupId: group?.id ?? null };
          record({ action: 'request.approve', text: `Aprovou a conta de ${nu.name} (${rolePresets[role as keyof typeof rolePresets].label})`, target, companyId: r.companyId,
            reason: `Convite enviado para ${nu.email}${group ? ` · grupo ${group.name}` : ''}` });
          notify('users', 'groups');
        }
        save(); notify('accessRequests', 'audit');
        return clone(r);
      },
      async revoke(id) {
        const r = requestById(id);
        if (grantState(r, demoNow()) !== 'active') throw new ApiError('Este acesso já não está ativo.', 409);
        if (!canDecide(r, decider(), state.collections.groups)) throw new ApiError('Você não pode revogar este acesso.', 403);
        const { user } = actorNow();
        r.status = 'revoked'; r.revoked = { byId: user.id, byName: user.name, at: demoNow() };
        // Quem estava assistindo pelo acesso liberado perde na hora.
        for (const [key, v] of Object.entries(state.views)) if (v.requestId === r.id) flushView(key);
        record({ action: 'request.revoke', text: `Revogou o acesso de ${requesterName(r)}`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: r.companyId });
        save(); notify('accessRequests');
        return clone(r);
      },
      async cancel(id) {
        const r = requestById(id);
        const { user } = actorNow();
        if (r.requester.userId !== user.id) throw new ApiError('Só quem pediu pode cancelar.', 403);
        if (r.status !== 'pending') throw new ApiError('Este pedido não está mais aguardando.', 409);
        r.status = 'rejected';
        r.decision = { byId: user.id, byName: user.name, at: demoNow(), note: 'Cancelado por quem pediu.', outcome: 'reject', granted: [], accessUntil: null, clipId: null, role: null, groupId: null };
        record({ action: 'request.cancel', text: `Cancelou o pedido ${r.number}`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: r.companyId });
        save(); notify('accessRequests');
      },
      async grant(id) {
        const r = requestById(id);
        const { user } = actorNow();
        if (r.requester.userId !== user.id && me().tier !== 'plataforma') throw new ApiError('Este acesso foi liberado para outra pessoa.', 403);
        const key = `${user.id}|grant|${r.id}`, now = demoNow();
        if (!state.opened[key] || Date.parse(now) - Date.parse(state.opened[key]) > 10 * 60_000) {
          state.opened[key] = now;
          record({ action: 'grant.open', text: `Abriu o acesso liberado do pedido ${r.number}`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: r.companyId,
            result: grantState(r, now) === 'active' ? 'ok' : 'denied' });
          save();
        }
        const cameras = r.cameraIds.map(cid => state.collections.cameras.find(c => c.id === cid)).filter((c): c is Camera => !!c).map(c => ({ id: c.id, name: c.name, location: c.location }));
        return { request: clone(r), cameras };
      }
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async resetDemo() { state = initialState(); save(); },
    async exportDemo() { return JSON.stringify({ ...state.collections, settings: state.settings, profile: state.profile }, null, 2); } // sem credenciais, tokens e senhas de links
  };
}
