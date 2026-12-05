// Fonte de dados "mock": tudo roda no navegador, com os dados de exemplo da demonstração.
// As alterações ficam salvas no localStorage deste navegador.
import { ApiError, type NuvmiApi } from './client';
import { DEMO_DATE, DEMO_NOW, seedCollections, seedProfile, seedSettings } from './seed';
import type { MapCamera, AccessRequest, AlertPrefs, AuditChange, AuditEntry, AuditObjectKind, Camera, CameraHealth, CameraProblem, CameraSecrets, Clip, CollectionName, Collections, HealthNotice, ItemOf, Maintenance, Profile, RealtimeMessage, SecurityAlert, SecurityAlertKind, Session, Settings, ShareLink, Ticket, Timelapse, User, VideoServerInfo, VmsEvent } from './types';
import type { ClipRequest, WatchInput } from './client';
import type { ConvoyQuery, ConvoyResult, FrequentQuery, FrequentRow, HeatmapResult, MovementResult, PlateCorrection, RegisteredVehicle, ReportFilter, ReportSchedule, ReportScale, SamePointsQuery, SamePointsResult, SearchReason } from './types';
import type { CloneSighting, PlateClone, PlateRead, Severity, WatchEntry, WatchHit, WatchMatch } from './types';
import {
  canClones, canEditEntry, canPeople, cloneCheck, daysLeft, DEFAULT_VALID_DAYS, dismissReasons, entryCameraIds, evaluateRead, groupTarget, hitTitle, isCompanyAdmin, maxDaysFor,
  nextWatchNumber, normalizePlate, plateFormat, REMIND_DAYS, targetText, trail, validUntilIn, visibleEntries, watchCategories, watchKindLabels, watchProblem, watchStatusNow,
  type WatchActor, type WatchDraft
} from '../lib/watchlists';
import { demoCities, seedUndo } from './seedAudit';
import { actionCategory, auditCsv, camerasLast10Min, changePhrase, demoHash, diffRecords, downloadsLastHour, filterAudit, objectNouns, sealEntry, securityAlertLabels, stableJson, supervisionOf, verifyChain, watchedText, type AuditFilter } from '../lib/audit';
import { accessUntilFrom, cameraRequestProblem, accountRequestProblem, canDecide, effectiveStatus, expiryFrom, grantAllows, grantState, agencyForEmail, modeLabels, nextRequestNumber, type Decider } from '../lib/requests';
import { canDownload, clipLimits, demoSha256, durationSeconds, estimateBytes, isExpired, nextProtocol, timelapseMath, validUntilFrom } from '../lib/clips';
import { completeMatrix, defaultPrefs, enforcePolicy } from '../lib/alertPrefs';
import { dispatchOnClassify, dispatchOnCreate, falseReasons } from '../lib/alarmRules';
import { legacyPublicSystems, publicSystemCatalog } from '../lib/cameraSetup';
import { allPermissions, effectivePermissions, rolePresets, tiers } from '../lib/permissions';
import { impersonationBlock, reasonProblem } from '../lib/impersonation';
import { scopeCameras } from '../lib/visibility';
import type { ApiKey, CameraPoint, CompanyWebhook, GeoAddress, HookDelivery, HookEvent, PointAddress, Region, WebhookInput } from './types';
import { addressLine, cepDigits, EMPTY_ADDRESS, foldText, formatCep, migrateFreeText, moveText, normalizeHeading, normalizeTag, pointProblem, senseLabels } from '../lib/organization';
import {
  apiKeyProblem, apiScopes, DELIVERY_DAYS, hookEventLabel, hookProblem, hookUrlProblem, IMAGE_LINK_HOURS, isSuccess, keyStatus, MAX_FAILURES, newApiKey, newHookSecret, nextRetry, nuvmiV1,
  randomToken, renderTemplate, sampleData, signBody, templateProblem, TIMEOUT_SECONDS
} from '../lib/integrations';
import { seedReadings } from './seedHealth';
import { addDays, generatedRegistry, scriptedFixReads, trafficForDay } from '../lib/plateTraffic';
import type { CountObject, DescriptionHit, DescriptionSearchInput, DescriptionSearchResult, FaceSearch, Likeness, PlateSearchQuery, PlateSearchResult, PlateSearchRow, SceneCountQuery, SceneCountResult, SceneHeatResult, SearchDescribeResult, SearchFeedback, SearchRecord, SearchTrail, SearchUpload } from './types';
import {
  boxProblem, camerasForPlace, colorFromVehicle, emptyUnderstanding, excludeGroupOf, FACE_DAYS, faceRequestEligible, faceSearchProblem, faceSimilarityText, inDayPart, isEmptyUnderstanding, isFullPlate,
  likenessRank, matchObject, matchTerm, normalizeTerm, objectInBox, PAGE_SIZE, parseDescription, plateKindOf, plateSearchProblem, senseOf, similarTo, SUV_MODELS, targetLabels, TRAIL_MINUTES, typeFromVehicle,
  typeInfo, understandingText, UPLOAD_HOURS, vehicleColorName, vehicleTypeKeys, vehicleTypeName, type TermMatch
} from '../lib/search';
import { crossesLine, daysBetween, faceMatches, HEAT_COLS, HEAT_ROWS, heatAvailable, heatCells, sceneCountSeries, sightingsForDay, vehicleSighting, type IndexCamera, type Sighting } from '../lib/sceneIndex';
import {
  autoScale, clampToRetention, convoyReport, convoyWindows, deliveryFor, deltaText, exportFooter, fixProblem, frequentReport, heatmapReport, isFullRead, movementReport,
  readsToFix as readsToFixList, reasonProblem as searchReasonProblem, reasonText, reportDay, reportInfo, samePointsProblem, samePointsReport, scheduleProblem, scheduleText,
  situationResolver, toCsv, type KnownPlates
} from '../lib/reports';
import {
  activeMaintenance, availabilityReport, checkCatalog, clockBr, dayBr, detectChecks, durationText, healthLimitsOf, isStale, lastDays, maintenanceProblem,
  maintenanceReasons, nextTicketNumber, noSignalSeverity, pickServer, recordedDays, resolveOutcome, sameProblem, serverCameraCount, siteGroupFor, ticketIsMine,
  ticketStatusLabels, cameraAvailability, healthCameras, type CameraReadings, type Detection
} from '../lib/health';

const serverRef = (s: { id: string; name: string; region: string } | null) => (s ? { id: s.id, name: s.name, region: s.region } : null);
type ReadingOverride = Partial<CameraReadings> & { fixable?: boolean };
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
  /** Saúde (Passo 5): leituras simuladas diferentes do normal, por câmera. */
  readings: Record<string, ReadingOverride>;
  /** Servidores que pararam de mandar dados. */
  silentServers: string[];
}

interface View { actorId: string; via: { id: string; name: string } | null; cameraId: string; mode: 'live' | 'recording'; startedAt: string; lastAt: string; watched: number; first: string | null; last: string | null; requestId: string | null }
interface UndoInfo { collection: CollectionName; id: string; before: Record<string, unknown>; after: Record<string, unknown> }
/** Quem aparece no registro: usuário, pessoa de fora (pedido) ou o próprio sistema. */
interface ActorLike { id: string; name: string; companyId: string | null; tier?: string; role?: string; label?: string; email?: string; phone?: string; publicSecurity?: boolean; access?: { logPages: boolean } }

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

function initialState(): MockState {
  return { collections: clone(seedCollections), settings: clone(seedSettings), profile: clone(seedProfile), loggedIn: true, impersonation: null, secrets: {}, vault: {}, jobs: {}, views: {}, undo: clone(seedUndo) as Record<string, UndoInfo>, undone: [], failed: {}, opened: {}, readings: clone(seedReadings), silentServers: ['srv-sp-01'] };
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
    // Saúde: quem já tinha a demonstração aberta recebe as leituras e os problemas de exemplo juntos.
    // Convênios públicos: a lista de exemplo virou Córtex e Detecta (04/12).
    const known = new Set<string>(publicSystemCatalog.map(s => s.id));
    const mapSystem = (id: string) => (known.has(id) ? id : legacyPublicSystems[id] ?? null);
    for (const r of base.collections.resellers) r.publicAgreements = [...new Set((r.publicAgreements ?? []).map(mapSystem).filter((x): x is string => !!x))];
    for (const c of base.collections.cameras) {
      const next: Record<string, boolean> = {};
      for (const [id, on] of Object.entries(c.publicSystems ?? {})) { const k = mapSystem(id); if (k) next[k] = next[k] || on; }
      c.publicSystems = next;
    }
    if (isRecord(saved.readings) && Array.isArray(collections.cameraProblems)) base.readings = saved.readings as Record<string, ReadingOverride>;
    else {
      base.collections.cameraProblems = clone(seedCollections.cameraProblems); base.readings = clone(seedReadings);
      // Passo 5: quem tinha lista própria de permissões de operador passa a ver a saúde das câmeras, como o perfil.
      for (const u of base.collections.users as Array<{ role: string; permissions: string[] | null }>) if (u.role === 'operator' && u.permissions && !u.permissions.includes('health.view')) u.permissions.push('health.view');
    }
    // Passo 6: quem já tinha a demonstração aberta recebe as ocorrências de exemplo das listas de alerta.
    if (!Array.isArray(collections.watchEntries)) {
      const have = new Set(base.collections.events.map(e => e.id));
      base.collections.events.unshift(...clone(seedCollections.events.filter(e => e.watchHitId && !have.has(e.id))));
    }
    // Passo 7: quem já tinha a demonstração aberta recebe o alerta ABC1D23 e as permissões novas dos relatórios.
    if (!Array.isArray(collections.reportSchedules)) {
      const wl10 = seedCollections.watchEntries.find(e => e.id === 'wl-10');
      if (wl10 && !base.collections.watchEntries.some(e => e.id === 'wl-10')) base.collections.watchEntries.unshift(clone(wl10));
      const extra: Record<string, string[]> = { operator: ['reads.fix'], coordinator: ['reports.view', 'reports.frequent', 'reads.fix', 'reports.schedule'], resident: ['reports.view'] };
      for (const u of base.collections.users as Array<{ role: string; permissions: string[] | null }>) {
        if (!u.permissions) continue;
        for (const id of extra[u.role] ?? []) if (!u.permissions.includes(id)) u.permissions.push(id);
      }
    }
    // Respostas do Passo 7: câmeras internas não leem placa e o Aurora ganha a Portaria · Visitantes (uma vez só).
    if (!localStorage.getItem('nuvmi-p7-cameras')) {
      localStorage.setItem('nuvmi-p7-cameras', '1');
      const cams = base.collections.cameras;
      for (const c of cams) if (['cam-03', 'cam-07', 'cam-12'].includes(c.id)) for (const a of c.algorithms ?? []) if (a.key === 'plates') a.enabled = false;
      const cam13 = seedCollections.cameras.find(c => c.id === 'cam-13');
      if (cam13 && !cams.some(c => c.id === 'cam-13')) {
        cams.push(clone(cam13));
        const g = base.collections.groups.find(x => x.id === 'grp-01');
        if (g && !g.cameraIds.includes('cam-13')) g.cameraIds.unshift('cam-13');
      }
    }
    // Passo 9: câmeras de exemplo ganham posição real; textos livres de ponto e região viram pontos e regiões
    // (mesma regra da passagem: textos iguais por unidade, sem acento e sem maiúscula); permissões novas nos perfis salvos.
    if (!Array.isArray(collections.points)) {
      const seedCams = new Map(seedCollections.cameras.map(c => [c.id, c]));
      const others: Camera[] = [];
      for (const c of base.collections.cameras) {
        const s = seedCams.get(c.id);
        if (s) Object.assign(c, { lat: s.lat, lng: s.lng, address: clone(s.address), region: s.region, point: s.point, sense: s.sense ?? null, tags: clone(s.tags ?? []), pointId: s.pointId ?? null, fineTune: !!s.fineTune });
        else others.push(c);
      }
      const r = migrateFreeText(others, base.collections.companies, { now: DEMO_NOW, byName: 'Passagem dos dados (Passo 9)', newId });
      const regions = base.collections.regions;
      const regionMap = new Map<string, string>();
      for (const rg of r.regions) {
        const same = regions.find(x => x.resellerId === rg.resellerId && foldText(x.name) === foldText(rg.name));
        if (same) { regionMap.set(rg.id, same.id); same.companyIds = [...new Set([...same.companyIds, ...rg.companyIds])]; } else regions.push(rg);
      }
      for (const pt of r.points) { if (pt.regionId && regionMap.has(pt.regionId)) pt.regionId = regionMap.get(pt.regionId)!; base.collections.points.push(pt); }
      for (const c of others) { const m = r.cameras[c.id]; c.pointId = m?.pointId ?? null; c.fineTune = m?.fineTune ?? false; c.tags = c.tags ?? []; }
      for (const rg of regions) rg.pointIds = base.collections.points.filter(p => p.regionId === rg.id).map(p => p.id);
      const extra: Record<string, string[]> = { operator: ['org.view'], coordinator: ['org.view'], technician: ['org.view', 'org.edit'], admin: ['org.view', 'org.edit', 'integrations.view', 'integrations.edit', 'integrations.faces'] };
      for (const u of base.collections.users as Array<{ role: string; permissions: string[] | null }>) {
        if (!u.permissions) continue;
        for (const id of extra[u.role] ?? []) if (!u.permissions.includes(id)) u.permissions.push(id);
      }
    }
    // Passo 8: permissões novas da busca nos perfis salvos e o documento no pedido aprovado (req-04), para a busca de rosto.
    if (!Array.isArray(collections.searches)) {
      const extra: Record<string, string[]> = { operator: ['search.description'], coordinator: ['search.description'], admin: ['search.description', 'search.faces', 'search.sensitive'] };
      for (const u of base.collections.users as Array<{ role: string; permissions: string[] | null }>) {
        if (!u.permissions) continue;
        for (const id of extra[u.role] ?? []) if (!u.permissions.includes(id)) u.permissions.push(id);
      }
      const req = base.collections.accessRequests.find(r => r.id === 'req-04');
      const seedReq = seedCollections.accessRequests.find(r => r.id === 'req-04');
      if (req && seedReq && !req.attachments.length) req.attachments = clone(seedReq.attachments);
    }
    if (Array.isArray(saved.silentServers)) base.silentServers = saved.silentServers as string[];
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
  clips: 'crt', timelapses: 'tlp', alertPrefs: 'apf', alertPolicies: 'apl', centrals: 'ctr', securityAlerts: 'sal', accessRequests: 'req',
  cameraProblems: 'hp', maintenances: 'mt', tickets: 'tk', healthNotices: 'hn', videoServers: 'srv',
  watchEntries: 'wl', watchHits: 'wh', plateClones: 'pc', plateReads: 'pr',
  registeredVehicles: 'veh', plateCorrections: 'cor', reportSchedules: 'rs',
  points: 'pt', regions: 'rg', companyWebhooks: 'wh', hookDeliveries: 'hd', apiKeys: 'ak', integrationNotices: 'in',
  searches: 'bs', faceSearches: 'fs', searchFeedback: 'fb'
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
/**
 * Quem pode gravar em cada coleção pelas ações genéricas (criar, alterar, apagar): basta uma das permissões.
 * As coleções fora desta lista têm ações próprias, que já conferem a permissão, ou são da própria pessoa (sessões).
 * O servidor real deve conferir o mesmo, e também se o registro é da empresa de quem pede.
 */
const WRITE_PERMISSION: Partial<Record<CollectionName, string[]>> = {
  cameras: ['cameras.manage'], perimeters: ['perimeters.manage'], mosaics: ['mosaics.manage'], events: ['events.handle'],
  users: ['users.manage', 'companies.manage'], groups: ['groups.manage', 'cameras.manage'], companies: ['companies.manage', 'company.manage'],
  plans: ['plans.manage'], resellers: ['resellers.manage', 'partner.settings'], centrals: ['centrals.manage'],
  opportunities: ['opportunities.create', 'opportunities.manage'], alertPolicies: ['alerts.policy'], models: ['models.manage'], calls: ['phone.manage']
};
/** Cadastros da Plataforma: além da permissão, só para a equipe NUVMI e os parceiros. */
const PLATFORM_COLLECTIONS: CollectionName[] = ['plans', 'resellers', 'centrals', 'opportunities'];
/** Coleções que só o servidor escreve (pelas ações próprias). */
const PROTECTED: CollectionName[] = ['audit', 'securityAlerts', 'accessRequests', 'cameraProblems', 'maintenances', 'tickets', 'healthNotices', 'videoServers', 'watchEntries', 'watchHits', 'plateClones', 'plateReads', 'registeredVehicles', 'plateCorrections', 'reportSchedules',
  'points', 'regions', 'companyWebhooks', 'hookDeliveries', 'apiKeys', 'integrationNotices', 'searches', 'faceSearches', 'searchFeedback'];
/** Uma sessão de vídeo termina depois de 2 minutos sem sinal da tela. */
const VIEW_GAP_MS = 120_000;
const SYSTEM: ActorLike = { id: 'system', name: 'Sistema NUVMI', companyId: null, label: 'Automático' };
/** De onde das ações automáticas: o servidor, sem IP e sem navegador. */
const SYSTEM_ORIGIN = { ip: '—', city: '', device: 'Servidor NUVMI', app: 'api' as const, sessionId: 'sistema' };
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
  /** Servidor para câmera nova: com dado recente e folga de câmeras e de disco (a mesma conta do painel de servidores). */
  const chooseServer = (companyId: string | null | undefined) => {
    const reseller = state.collections.companies.find(c => c.id === companyId)?.resellerId ?? null;
    return serverRef(pickServer(state.collections.videoServers.map(liveServer), state.collections.cameras, 'Centro-Oeste', demoNow(), reseller));
  };
  /** Ao ativar (sair do rascunho), escolhe o servidor de vídeo. */
  const withServer = (c: Camera): Camera => (c.status !== 'draft' && !c.videoServer ? { ...c, videoServer: chooseServer(c.companyId) } : c);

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
      if (next.status === 'ready' && item.status !== 'ready') {
        const cam = state.collections.cameras.find(c => c.id === ('cameraIds' in next ? next.cameraIds[0] : (next as Timelapse).cameraId));
        fireHooks('corte.pronto', { companyId: next.companyId, cameraIds: 'cameraIds' in next ? next.cameraIds : cam ? [cam.id] : [],
          data: { camera: cameraData(cam), corte: { id: next.id, protocolo: next.protocol, nome: next.name, tipo: 'cameraIds' in next ? 'corte' : 'timelapse' } } });
      }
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
  /** Gravação genérica: confere a permissão da coleção (ver WRITE_PERMISSION). */
  const needWrite = (name: CollectionName) => {
    const any = WRITE_PERMISSION[name];
    if (!any) return;
    const mine = myPermissions();
    if (!any.some(perm => mine.includes(perm)) || (PLATFORM_COLLECTIONS.includes(name) && !session().user.platformAccess)) {
      throw new ApiError('Seu perfil de acesso não permite esta alteração.', 403);
    }
  };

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
      case 'point': return c.points.find(x => x.id === id)?.companyId;
      case 'webhook': return c.companyWebhooks.find(x => x.id === id)?.companyId;
      case 'apikey': return c.apiKeys.find(x => x.id === id)?.companyId;
      case 'region': return null;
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
    if (key === 'regionId') return c.regions.find(x => x.id === id)?.name;
    if (key === 'pointIds' || key === 'pointId') return c.points.find(x => x.id === id)?.name;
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
      origin: { ...(actor.id === SYSTEM.id ? SYSTEM_ORIGIN : originOf(via ? ownerActor() : actor)), ...input.origin }, result: input.result ?? 'ok'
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
        if (r.kind === 'retention') { const cam = state.collections.cameras.find(c => c.id === r.cameraIds[0]); if (cam) cam.retentionRequested = null; }
        record({ action: 'request.expire', text: `O pedido ${r.number} expirou sem resposta`, target: { id: r.id, name: r.number, kind: 'request' }, actor: SYSTEM, via: null, companyId: r.companyId, at: r.expiresAt });
      }
    }
  };
  const decider = (): Decider => { const u = me(); return { id: u.id ?? OWNER_ID, tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, permissions: myPermissions() }; };
  const visibleRequests = (): AccessRequest[] => {
    const d = decider(), groups = state.collections.groups;
    const partner = d.resellerId ? new Set(state.collections.companies.filter(c => c.resellerId === d.resellerId || c.integratorId === d.resellerId).map(c => c.id)) : null;
    return state.collections.accessRequests.filter(r => r.requester.userId === d.id || canDecide(r, d, groups, state.collections.companies) || (partner?.has(r.companyId) ?? false)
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


  // ---------- Saúde das câmeras e servidores (Passo 5) ----------
  const HOUR_MS = 3_600_000;
  /** Leituras de agora: saudáveis, com as diferenças simuladas por cima. */
  /** Qualidade de leitura das câmeras de placa (definida junto do motor de relatórios, mais abaixo). */
  let plateQuality: (cam: Camera, nowIso: string) => { full: number | null; base: number | null } = () => ({ full: null, base: null });
  const readingFor = (cam: Camera, nowIso: string): CameraReadings => {
    const now = Date.parse(nowIso);
    const o = state.readings[cam.id] ?? {};
    const hour = new Date(now - 3 * HOUR_MS).getUTCHours();
    const night = hour >= 19 || hour < 6;
    const ai = (cam.algorithms ?? []).filter(a => a.enabled).map(a => {
      const own = o.ai?.find(x => x.key === a.key);
      return own ?? { key: a.key, lastResultAt: new Date(now - 90_000).toISOString(), busy: !night, queueDelayMin: 0 };
    });
    return {
      lastSeenAt: o.lastSeenAt !== undefined ? o.lastSeenAt : new Date(now - 5_000).toISOString(), dropsLastHour: o.dropsLastHour ?? 0,
      lastFileAt: o.lastFileAt !== undefined ? o.lastFileAt : new Date(now - 20_000).toISOString(), shortGapsLastHour: o.shortGapsLastHour ?? 0,
      darkPct: o.darkPct ?? 3, darkSince: o.darkSince ?? null, night: o.night ?? night, sceneDiffPct: o.sceneDiffPct ?? 4, sceneSince: o.sceneSince ?? null,
      sharpnessPct: o.sharpnessPct ?? 100, brightnessPct: o.brightnessPct ?? 100, lowImageSince: o.lowImageSince ?? null,
      fpsRatio: o.fpsRatio ?? 1, lowFpsSince: o.lowFpsSince ?? null, clockSkewSec: o.clockSkewSec ?? 0, ai,
      ...(() => { const q = plateQuality(cam, nowIso); return { plateFullPct: q.full, plateBaselinePct: q.base }; })()
    };
  };
  /** Servidor com o "último dado" de agora (os que não pararam mandam dado a cada poucos segundos). */
  const liveServer = (s: VideoServerInfo): VideoServerInfo =>
    state.silentServers.includes(s.id) ? s : { ...s, lastDataAt: new Date(Date.parse(demoNow()) - 15_000).toISOString() };
  const cameraName = (id: string) => state.collections.cameras.find(c => c.id === id)?.name ?? id;
  const companyName = (id: string | null | undefined) => state.collections.companies.find(c => c.id === id)?.name ?? '';
  /** Quem recebe avisos de saúde de uma câmera: pessoas da empresa que veem a câmera e têm "Saúde das câmeras" ligado. */
  const healthRecipients = (cameraIds: string[]): string[] => {
    const c = state.collections;
    const companyId = c.cameras.find(x => x.id === cameraIds[0])?.companyId;
    return c.users.filter(u => u.status !== 'disabled' && u.companyId === companyId).filter(u => {
      const prefs = c.alertPrefs.find(p => p.id === u.id) ?? defaultPrefs(u.id, u.role, policyFor(u.companyId));
      if (!Object.values(prefs.matrix.health ?? {}).some(Boolean)) return false;
      const seen = new Set(scopeCameras(u, c.cameras, c.groups, c.companies).map(x => x.id));
      return cameraIds.some(id => seen.has(id));
    }).map(u => u.id);
  };
  const notice = (n: Omit<HealthNotice, 'id' | 'recipients'> & { recipients?: string[] }) => {
    const full: HealthNotice = { ...n, id: newId('hn'), recipients: n.recipients ?? healthRecipients(n.cameraIds) };
    state.collections.healthNotices.unshift(full);
    return full;
  };
  /** Ocorrência de atenção aberta junto com "imagem tampada". */
  const coverEvent = (cam: Camera, d: Detection): string => {
    const nowIso = demoNow();
    const ev: VmsEvent = {
      id: newId('evt'), type: 'object', title: 'Câmera tampada', cameraId: cam.id, time: clockBr(d.since), date: dayBr(d.since), confidence: Math.round(Number(d.detail.match(/\d+/)?.[0] ?? 90)),
      severity: 'warning', status: 'new', area: cam.name,
      description: `${d.detail}, fora do horário noturno. Pode ser sabotagem: confira a câmera no local. Ocorrência aberta pela verificação de saúde às ${clockBr(nowIso)}.`
    };
    state.collections.events.unshift(ev);
    listeners.forEach(fn => fn({ type: 'event.created', event: clone(ev) }));
    return ev.id;
  };
  let lastCheck = 0;
  /**
   * Verificação automática: compara as leituras com os limites, abre e fecha problemas, junta quedas do mesmo
   * local, manda os avisos (críticos na hora, os outros no resumo) e fecha chamados quando a verificação passa.
   */
  const runChecks = (force = false) => {
    if (!force && Date.now() - lastCheck < 4_000) return;
    lastCheck = Date.now();
    const nowIso = demoNow(), c = state.collections;
    const opened: CameraProblem[] = [];
    const closed: CameraProblem[] = [];
    for (const cam of c.cameras) {
      if (cam.status === 'draft') continue;
      const company = c.companies.find(x => x.id === cam.companyId);
      const found = detectChecks(cam, readingFor(cam, nowIso), healthLimitsOf(company), nowIso);
      const open = c.cameraProblems.filter(p => p.cameraId === cam.id && !p.until);
      for (const p of open) {
        const d = found.find(x => sameProblem(p, cam.id, x));
        if (!d) { p.until = nowIso; closed.push(p); continue; }
        p.detail = d.detail;
        if (p.check === 'no_signal') p.severity = noSignalSeverity(p.since, nowIso);
      }
      for (const d of found) {
        if (open.some(p => sameProblem(p, cam.id, d))) continue;
        const p: CameraProblem = {
          id: newId('hp'), cameraId: cam.id, companyId: cam.companyId ?? null, unitId: cam.unitId ?? null, check: d.check, severity: d.severity, since: d.since, until: null,
          detail: d.detail, algorithm: d.algorithm, siteGroupId: null, ticketId: null, eventId: null
        };
        if (d.check === 'no_signal') {
          const g = siteGroupFor(cam.id, d.since, c.cameraProblems.concat(opened), c.cameras, () => newId('site'));
          if (g) { p.siteGroupId = g.groupId; for (const other of c.cameraProblems.concat(opened)) if (g.members.includes(other.id)) other.siteGroupId = g.groupId; }
        }
        if (d.check === 'covered') p.eventId = coverEvent(cam, d);
        c.cameraProblems.unshift(p);
        opened.push(p);
      }
      // Câmera sem sinal aparece como offline; quando volta, online.
      const down = c.cameraProblems.some(p => p.cameraId === cam.id && !p.until && p.check === 'no_signal');
      const status = down ? (cam.status === 'error' ? 'error' : 'offline') : 'online';
      if (status !== cam.status) {
        const wasDown = cam.status === 'offline' || cam.status === 'error';
        cam.status = status; listeners.forEach(fn => fn({ type: 'camera.status', cameraId: cam.id, status }));
        if (status === 'offline' && !wasDown) fireHooks('camera.offline', { companyId: cam.companyId, cameraIds: [cam.id], data: { camera: cameraData(cam), desde: nowIso, motivo: 'sem resposta' } });
        if (status === 'online' && wasDown) fireHooks('camera.online', { companyId: cam.companyId, cameraIds: [cam.id], data: { camera: cameraData(cam), voltouEm: nowIso } });
      }
    }
    // Avisos das quedas novas (pausados em manutenção). Quedas do mesmo local saem como UM aviso.
    const live = opened.filter(p => !activeMaintenance(c.maintenances, p.cameraId, nowIso));
    const sites = new Map<string, CameraProblem[]>();
    for (const p of live) if (p.siteGroupId) sites.set(p.siteGroupId, [...(sites.get(p.siteGroupId) ?? []), p]);
    for (const groupId of sites.keys()) {
      const all = c.cameraProblems.filter(p => p.siteGroupId === groupId && !p.until);
      const prev = c.healthNotices.find(n => n.kind === 'site_down' && n.problemIds.some(id => all.some(p => p.id === id)));
      const text = `${all.length} câmeras ${companyName(all[0].companyId) ? `do ${companyName(all[0].companyId)} ` : ''}sem sinal, provável rede do local`;
      if (prev) { prev.text = text; prev.cameraIds = [...new Set(all.map(p => p.cameraId))]; prev.problemIds = all.map(p => p.id); prev.recipients = healthRecipients(prev.cameraIds); }
      else notice({ at: nowIso, companyId: all[0].companyId, kind: 'site_down', severity: 'critical', text, cameraIds: [...new Set(all.map(p => p.cameraId))], problemIds: all.map(p => p.id), delivery: 'now' });
    }
    for (const p of live) {
      if (p.siteGroupId && (sites.get(p.siteGroupId)?.length ?? 0) + c.cameraProblems.filter(x => x.siteGroupId === p.siteGroupId && !x.until && !opened.includes(x)).length >= 2) continue;
      const rule = p.check === 'no_signal' || p.check === 'not_recording';
      const critical = p.severity === 'critical' || (rule && !!c.perimeters.find(r => r.cameraId === p.cameraId && r.priority === 'critical' && r.active));
      notice({ at: nowIso, companyId: p.companyId, kind: 'down', severity: critical ? 'critical' : p.severity, text: `${checkCatalog[p.check].short}: ${cameraName(p.cameraId)}${companyName(p.companyId) ? ` (${companyName(p.companyId)})` : ''}`,
        cameraIds: [p.cameraId], problemIds: [p.id], delivery: critical ? 'now' : 'digest' });
    }
    // "Voltou depois de X": só para quem recebeu o aviso da queda.
    const backDone = new Set<string>();
    for (const p of closed) {
      if (backDone.has(p.id)) continue;
      const sent = c.healthNotices.find(n => (n.kind === 'down' || n.kind === 'site_down') && n.problemIds.includes(p.id));
      if (!sent) continue;
      const together = sent.kind === 'site_down' ? closed.filter(x => sent.problemIds.includes(x.id)) : [p];
      together.forEach(x => backDone.add(x.id));
      const span = durationText(Date.parse(nowIso) - Date.parse(p.since));
      const text = together.length > 1 ? `${together.length} câmeras ${companyName(p.companyId) ? `do ${companyName(p.companyId)} ` : ''}voltaram depois de ${span}` : `${cameraName(p.cameraId)} voltou depois de ${span}`;
      notice({ at: nowIso, companyId: p.companyId, kind: 'back', severity: 'info', text, cameraIds: together.map(x => x.cameraId), problemIds: together.map(x => x.id), recipients: sent.recipients, delivery: 'now' });
    }
    // Manutenção vencida com a câmera ainda com problema: o aviso volta.
    for (const m of c.maintenances) {
      if (m.endedAt || m.overdueNotified || Date.parse(m.until) > Date.parse(nowIso)) continue;
      const still = c.cameraProblems.filter(p => p.cameraId === m.cameraId && !p.until);
      if (!still.length) continue;
      m.overdueNotified = true;
      notice({ at: nowIso, companyId: m.companyId, kind: 'maintenance_over', severity: 'critical', text: `Manutenção vencida: ${cameraName(m.cameraId)} continua com ${checkCatalog[still[0].check].short.toLowerCase()}`,
        cameraIds: [m.cameraId], problemIds: still.map(p => p.id), delivery: 'now' });
    }
    // Chamado "aguardando verificação" fecha quando a verificação passa.
    for (const t of c.tickets) {
      if (t.status !== 'verifying') continue;
      if (resolveOutcome(t, c.cameraProblems) === 'resolved') {
        t.status = 'resolved'; t.resolvedAt = nowIso;
        t.notes.push({ at: nowIso, byName: 'Sistema NUVMI', text: 'Verificação passou: o chamado foi fechado.', status: 'resolved' });
      }
    }
    if (opened.length || closed.length) notify('cameraProblems', 'healthNotices', 'tickets', 'cameras', 'events');
  };
  /** O que a pessoa vê da saúde: as câmeras do painel dela; o integrador, também os chamados que recebeu. */
  const healthCameraIds = () => {
    const u = me(), c = state.collections;
    return new Set(healthCameras({ id: u.id ?? OWNER_ID, tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, unitId: u.unitId ?? null }, c.cameras, c.groups, c.companies).map(x => x.id));
  };
  const visibleHealth = <K extends 'cameraProblems' | 'maintenances' | 'tickets' | 'healthNotices' | 'videoServers'>(name: K): Collections[K] => {
    const u = me(), c = state.collections;
    if (name === 'videoServers') {
      if (u.tier === 'plataforma') return c.videoServers.map(liveServer) as Collections[K];
      if (u.tier === 'revenda' && u.resellerId && myPermissions().includes('server.view')) return c.videoServers.filter(s => s.ownerResellerId === u.resellerId).map(liveServer) as Collections[K];
      return [] as unknown as Collections[K];
    }
    if (!myPermissions().includes('health.view') && name !== 'tickets') return [] as unknown as Collections[K];
    const ids = healthCameraIds();
    if (name === 'tickets') return c.tickets.filter(t => t.cameraIds.some(id => ids.has(id)) || ticketIsMine(t, u)) as Collections[K];
    if (name === 'healthNotices') return c.healthNotices.filter(n => n.cameraIds.some(id => ids.has(id))) as Collections[K];
    return (c[name] as Array<{ cameraId: string }>).filter(x => ids.has(x.cameraId)) as Collections[K];
  };
  const canMaintain = (cam: Camera) => {
    const u = me();
    if (u.tier === 'plataforma') return true;
    if (u.tier === 'revenda') return !!u.resellerId && state.collections.companies.find(c => c.id === cam.companyId)?.integratorId === u.resellerId;
    return myPermissions().includes('health.maintenance') && healthCameraIds().has(cam.id);
  };
  /** Pedido de dias acima do plano (quem é da empresa não aprova sozinho). */
  const retentionGate = (cam: Camera, before: Camera | null) => {
    const u = me();
    if (u.tier === 'plataforma' || u.tier === 'revenda') { cam.retentionRequested = null; return; }
    const planDays = companyPlan(cam.companyId ?? null)?.retentionDays ?? null;
    if (planDays === null || cam.recordingConfig?.mode === 'off' || cam.retention <= planDays) {
      if (before && before.retention !== cam.retention) cam.retentionRequested = null;
      return;
    }
    const wanted = cam.retention;
    if (before && wanted === before.retention) return; // não mudou (já aprovado antes)
    cam.retention = before ? before.retention : planDays;
    cam.retentionRequested = wanted;
    const { user } = actorNow(), now = demoNow();
    const pending = state.collections.accessRequests.find(r => r.kind === 'retention' && r.status === 'pending' && r.cameraIds[0] === cam.id);
    if (pending) { pending.retention = { days: wanted, planDays }; pending.createdAt = now; return; }
    const company = state.collections.companies.find(x => x.id === cam.companyId);
    const r: AccessRequest = {
      id: newId('req'), number: nextRequestNumber(Number(DEMO_DATE.slice(0, 4)), state.collections.accessRequests), kind: 'retention',
      requester: { userId: user.id, name: user.name, organization: company?.name ?? '', verified: false, email: user.email ?? '', phone: user.phone ?? '' },
      companyId: cam.companyId ?? '', cameraIds: [cam.id], wants: [], period: null, permission: null, account: null, retention: { days: wanted, planDays },
      reason: `Guardar ${wanted} dias de gravação da câmera ${cam.name} (o plano inclui ${planDays}).`, attachments: [], desiredHours: null,
      status: 'pending', createdAt: now, expiresAt: expiryFrom(now, 72), seenAt: null, decision: null, revoked: null
    };
    state.collections.accessRequests.unshift(r); requestHook(r);
    record({ action: 'retention.request', text: `Pediu ${wanted} dias de gravação para ${cam.name} (plano: ${planDays})`, target: { id: cam.id, name: cam.name, kind: 'camera' }, companyId: cam.companyId ?? null });
    notify('accessRequests');
  };

  // ---------- Listas de alerta de placas e faces (Passo 6) ----------
  const watchActor = (): WatchActor => { const u = me(); return { id: u.id ?? OWNER_ID, tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, permissions: myPermissions() }; };
  const myCameraIds = () => {
    const u = me();
    return new Set(scopeCameras({ id: u.id ?? '', tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, unitId: u.unitId ?? null }, state.collections.cameras, state.collections.groups, state.collections.companies).map(c => c.id));
  };
  const watchCams = (e: WatchEntry) => entryCameraIds(e, state.collections.cameras);
  let lastWatchRun = 0;
  /** Vencimentos: avisa o dono 7 dias antes e no dia; vencido sai da lista e para de avisar; pessoa vencida apaga as fotos. */
  const runWatch = (force = false) => {
    if (!force && Date.now() - lastWatchRun < 4000) return;
    lastWatchRun = Date.now();
    const nowIso = demoNow();
    for (const e of state.collections.watchEntries) {
      const status = watchStatusNow(e, nowIso);
      if (status === 'expired' && e.status !== 'expired') {
        e.status = 'expired'; e.updatedAt = nowIso;
        record({ action: 'watch.expire', text: `O alerta ${e.number} venceu e parou de avisar`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, actor: SYSTEM, via: null, at: nowIso });
      }
      if (e.status === 'expired' || e.status === 'closed') {
        if (e.person && !e.person.photosDeletedAt && e.person.photos.length) {
          const n = e.person.photos.length;
          e.person.photos = []; e.person.photosDeletedAt = nowIso;
          record({ action: 'watch.photos.delete', text: `Fotos apagadas por ${e.status === 'expired' ? 'vencimento' : 'encerramento'} (${e.person.reference}, ${n} ${n === 1 ? 'foto' : 'fotos'})`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, actor: SYSTEM, via: null, at: nowIso });
        }
        continue;
      }
      const left = daysLeft(e.validUntil, nowIso);
      const remind = (which: 'week' | 'day', text: string) => {
        e.reminders = { ...e.reminders, [which]: true };
        record({ action: 'watch.remind', text: `${text}: aviso enviado a ${e.createdByName}`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, actor: SYSTEM, via: null, at: nowIso });
      };
      if (left <= 0 && !e.reminders.day) remind('day', `O alerta ${e.number} vence hoje`);
      else if (left <= REMIND_DAYS && !e.reminders.week) remind('week', `O alerta ${e.number} vence em ${left} ${left === 1 ? 'dia' : 'dias'}`);
    }
  };
  /** O que a pessoa vê de cada coleção das listas. Fotos de pessoas nunca vêm na lista: só por watch.photos (registrado). */
  const visibleWatch = <K extends 'watchEntries' | 'watchHits' | 'plateClones' | 'plateReads'>(name: K): Collections[K] => {
    const u = watchActor(), c = state.collections;
    if (name === 'watchEntries') return visibleEntries(u, c.watchEntries, c.groups).map(e => (e.person ? { ...e, person: { ...e.person, photos: e.person.photos.map(p => ({ ...p, src: '' })) } } : e)) as Collections[K];
    const cams = myCameraIds();
    if (name === 'watchHits') return c.watchHits.filter(h => cams.has(h.cameraId) && (u.tier === 'plataforma' || u.permissions.includes('events.view'))) as Collections[K];
    if (name === 'plateClones') return (canClones(u) ? c.plateClones.filter(x => u.tier === 'plataforma' || x.companyId === u.companyId) : []) as Collections[K];
    return (u.tier === 'plataforma' || u.permissions.includes('plates.view') ? c.plateReads.filter(r => cams.has(r.cameraId)) : []) as Collections[K];
  };
  const watchEntry = (id: string) => {
    const e = state.collections.watchEntries.find(x => x.id === id);
    if (!e) throw new ApiError('Alerta de lista não encontrado.', 404);
    return e;
  };
  const watchCompany = (draft: WatchInput) => {
    const u = me();
    const id = u.tier === 'plataforma' || u.tier === 'revenda' ? draft.companyId ?? '' : u.companyId ?? '';
    const company = state.collections.companies.find(x => x.id === id);
    if (!company) throw new ApiError('Escolha a empresa do alerta.', 400);
    if (u.tier === 'revenda' && company.resellerId !== u.resellerId && company.integratorId !== u.resellerId) throw new ApiError('Esta empresa não é atendida pelo seu parceiro.', 403);
    return company;
  };
  const checkWatchDraft = (draft: WatchInput) => {
    const u = watchActor();
    if (draft.kind === 'person') { if (!canPeople(u)) throw new ApiError('Só o administrador ou quem tem a permissão "Cadastrar e ver pessoas de interesse" cadastra pessoas.', 403); }
    else if (u.tier !== 'plataforma' && !u.permissions.includes('plates.lists')) throw new ApiError('Você não tem permissão para criar alertas de placa.', 403);
    if (draft.share === 'partners' && !isCompanyAdmin(u)) throw new ApiError('Só o administrador compartilha alertas com parceiros.', 403);
    if (draft.share === 'partners' && draft.kind === 'person' && draft.category !== 'missing') throw new ApiError('Pessoas só podem ser compartilhadas com parceiros na categoria Desaparecido.', 400);
    const problem = watchProblem(draft as unknown as WatchDraft, demoNow());
    if (problem) throw new ApiError(problem[1], 400);
  };
  const cleanDraft = (draft: WatchInput, prev?: WatchEntry): Pick<WatchEntry, 'kind' | 'category' | 'categoryNote' | 'priority' | 'reason' | 'basis' | 'attachments' | 'plate' | 'features' | 'behavior' | 'person' | 'where' | 'notify' | 'share' | 'validUntil'> => ({
    kind: draft.kind, category: draft.category, categoryNote: draft.category === 'other' ? draft.categoryNote.trim() : '', priority: draft.priority,
    reason: draft.reason.trim(), basis: draft.basis.trim(), attachments: (draft.attachments ?? []).slice(0, 5),
    plate: draft.kind === 'plate' && draft.plate ? { text: normalizePlate(draft.plate.text), format: plateFormat(draft.plate.text) ?? 'mercosul', exactOnly: !!draft.plate.exactOnly } : null,
    features: draft.kind === 'features' && draft.features ? { fragment: draft.features.fragment.toUpperCase().replace(/[^A-Z0-9?]/g, ''), models: draft.features.models, colors: draft.features.colors, types: draft.features.types } : null,
    behavior: draft.kind === 'behavior' ? draft.behavior : null,
    person: draft.kind === 'person' && draft.person ? {
      reference: draft.person.reference.trim(), name: draft.person.name.trim(), photosDeletedAt: null,
      // Foto sem src (veio da lista, que não traz a imagem) = mantém a que já estava.
      photos: draft.person.photos.map((p, i) => ({ id: prev?.person?.photos[i]?.id ?? newId('ph'), src: p.src || prev?.person?.photos[i]?.src || '', quality: p.quality })).filter(p => p.src)
    } : null,
    where: { unitIds: [...draft.where.unitIds], cameraIds: [...draft.where.cameraIds], windows: draft.where.windows.map(w => ({ ...w, days: [...w.days] })) },
    notify: { ...draft.notify, groupIds: [...draft.notify.groupIds], userIds: [...draft.notify.userIds] }, share: draft.share, validUntil: draft.validUntil
  });
  /** Ocorrência + alerta de lista. Nada sai para fora (central, corte) antes de alguém confirmar. */
  const createHit = (e: WatchEntry, m: { match: WatchMatch; severity: Severity; diffs: number[]; listed: string; passes: PlateRead[] } | null, face: { cameraId: string; similarity: number } | null): WatchHit => {
    const nowIso = demoNow();
    const last = m ? m.passes[m.passes.length - 1] : null;
    const cameraId = last?.cameraId ?? face!.cameraId;
    const when = last?.at ?? nowIso;
    const match = m?.match ?? 'face';
    const hit: WatchHit = {
      id: newId('wh'), companyId: e.companyId, entryId: e.id, eventId: '', cameraId, at: when, match, severity: m?.severity ?? e.priority,
      read: last ? { text: last.plate, listed: m!.listed, confidence: last.confidence, diffs: m!.diffs } : null,
      similarity: face?.similarity ?? null, vehicle: last?.vehicle ?? null,
      passes: m ? m.passes.map(p => ({ cameraId: p.cameraId, at: p.at, plate: p.plate })) : [{ cameraId, at: when, plate: '' }],
      status: 'pending', answer: null, actions: null
    };
    const cam = state.collections.cameras.find(c => c.id === cameraId);
    const description = match === 'face'
      ? `Possível correspondência (${Math.round((face!.similarity) * 100)}%) com a pessoa de interesse ${e.person?.reference ?? ''}. Nada é enviado para fora antes da conferência.`
      : match === 'similar' ? `Leitura ${last!.plate} com um caractere diferente da placa da lista ${m!.listed}. Confira a imagem antes de agir.`
        : match === 'behavior' ? `${m!.passes.length} passagens da placa ${last!.plate} em ${e.behavior?.minutes} minutos (alerta ${e.number}).`
          : `Placa do alerta ${e.number} (${watchCategories[e.category].label}) passou por ${cam?.name ?? 'uma câmera'}.`;
    const ev: VmsEvent = {
      id: newId('evt'), type: match === 'face' ? 'face' : 'plate', title: hitTitle(e, match, last?.plate), cameraId, time: clockBr(when), date: dayBr(when),
      confidence: match === 'face' ? Math.round(face!.similarity * 100) : last!.confidence, severity: hit.severity, status: 'new', description,
      plate: last?.plate || undefined, area: cam?.name, watchHitId: hit.id
    };
    hit.eventId = ev.id;
    state.collections.events.unshift(ev);
    state.collections.watchHits.unshift(hit);
    listeners.forEach(fn => fn({ type: 'event.created', event: clone(ev) }));
    const listInfo = { id: e.id, numero: e.number, categoria: watchCategories[e.category].label, prioridade: hit.severity };
    if (match === 'face') fireHooks('lista.pessoa.detectada', { companyId: e.companyId, cameraIds: [cameraId], listId: e.id, category: e.category,
      data: { camera: cameraData(cam), pessoa: { referencia: e.person?.reference ?? '' }, lista: listInfo, imagem: imageLink(when) },
      faces: { pessoa: { referencia: e.person?.reference ?? '', semelhanca: Math.round((face?.similarity ?? 0) * 100) } } });
    else fireHooks('lista.placa.detectada', { companyId: e.companyId, cameraIds: [cameraId], listId: e.id, category: e.category,
      data: { camera: cameraData(cam), placa: { texto: last?.plate ?? '', confianca: last?.confidence ?? null, veiculo: last?.vehicle ?? null, listada: m?.listed ?? null }, lista: listInfo, imagem: imageLink(when) } });
    return hit;
  };
  /** Uma leitura nova: alertas (juntando passagens em até 10 min) e possível clone. */
  const processRead = (read: PlateRead, remoteOnly = false): { hits: WatchHit[]; clone: PlateClone | null } => {
    const c = state.collections, nowIso = demoNow();
    const out: WatchHit[] = [];
    if (!remoteOnly) {
      const recent = c.plateReads.filter(r => r.id !== read.id && Date.parse(r.at) >= Date.parse(read.at) - 24 * 3600_000);
      for (const m of evaluateRead(read, c.watchEntries, watchCams, recent, nowIso)) {
        const group = m.match === 'behavior'
          ? c.watchHits.find(h => h.entryId === m.entry.id && h.status === 'pending' && h.read?.text === read.plate && Date.parse(read.at) - Date.parse(h.at) <= m.entry.behavior!.minutes * 60_000)
          : groupTarget(c.watchHits, m.entry.id, read.plate, read.at);
        if (group) {
          if (!group.passes.some(p => p.at === read.at && p.cameraId === read.cameraId)) group.passes.push({ cameraId: read.cameraId, at: read.at, plate: read.plate });
          const ev = c.events.find(x => x.id === group.eventId);
          if (ev) {
            ev.history = [...(ev.history ?? []), { label: 'Nova passagem', date: nowIso, text: `${cameraName(read.cameraId)} às ${clockBr(read.at)}.` }];
            ev.description = `${group.passes.length} passagens da placa ${read.plate} desde ${clockBr(group.passes[0].at)} (alerta ${m.entry.number}).`;
            listeners.forEach(fn => fn({ type: 'event.updated', event: clone(ev) }));
          }
          out.push(group);
        } else out.push(createHit(m.entry, m, null));
      }
    }
    // Possível clone: a mesma placa lida longe demais para o tempo entre as passagens.
    let found: PlateClone | null = null;
    const here = sightingOf(read);
    if (here) {
      const before = [...c.plateReads, ...remoteReads].filter(r => r.id !== read.id && r.plate === read.plate && Math.abs(Date.parse(read.at) - Date.parse(r.at)) <= 6 * 3600_000);
      for (const r of before) {
        const there = sightingOf(r);
        if (!there) continue;
        const chk = cloneCheck({ ...there, at: r.at }, { ...here, at: read.at });
        if (!chk.suspicious) continue;
        const companyId = read.companyId || r.companyId;
        if (c.plateClones.some(x => x.plate === read.plate && x.status === 'pending' && x.companyId === companyId)) break;
        const [a, b] = Date.parse(r.at) <= Date.parse(read.at) ? [{ s: there, r }, { s: here, r: read }] : [{ s: here, r: read }, { s: there, r }];
        found = {
          id: newId('pc'), companyId, plate: read.plate, distanceKm: chk.distanceKm, minutes: chk.minutes, speedKmh: chk.speedKmh, status: 'pending', answer: null,
          a: { ...a.s, at: a.r.at, vehicle: a.r.vehicle }, b: { ...b.s, at: b.r.at, vehicle: b.r.vehicle }
        };
        c.plateClones.unshift(found);
        break;
      }
    }
    if (remoteOnly) remoteReads.push(read);
    return { hits: out, clone: found };
  };
  /** Leituras simuladas em redes parceiras (só na memória: servem para o possível clone). */
  const remoteReads: PlateRead[] = [];
  const remotePlaces = new Map<string, { place: string; city: string; lat: number; lng: number }>();
  const sightingOf = (r: PlateRead): Omit<CloneSighting, 'at' | 'vehicle'> | null => {
    const remote = remotePlaces.get(r.id);
    if (remote) return { cameraId: null, ...remote };
    const cam = state.collections.cameras.find(x => x.id === r.cameraId);
    return cam ? { cameraId: cam.id, place: cam.name, city: cam.address?.city ?? '', lat: cam.lat, lng: cam.lng } : null;
  };
  const canAnswerHit = (h: WatchHit) => {
    const u = watchActor();
    if (u.tier === 'plataforma') return true;
    return myCameraIds().has(h.cameraId) && u.permissions.includes('events.handle');
  };

  /* ---------- Relatórios de placas (Passo 7) ---------- */
  const reportCompanies = () => {
    const cams = myCameraIds();
    return state.collections.companies.filter(co => state.collections.cameras.some(c => c.companyId === co.id && cams.has(c.id)));
  };
  const reportCompany = (companyId?: string | null) => {
    const list = reportCompanies(), u = me();
    const id = companyId && list.some(c => c.id === companyId) ? companyId : u.companyId && list.some(c => c.id === u.companyId) ? u.companyId : list[0]?.id;
    const company = list.find(c => c.id === id);
    if (!company) throw new ApiError('Nenhuma câmera de placa disponível para relatórios.', 403);
    return company;
  };
  const isPlateCam = (c: Camera) => c.status !== 'draft' && (c.algorithms ?? []).some(a => a.key === 'plates' && a.enabled);
  /** Câmeras de placa da empresa (todas, para gerar o tráfego sempre igual) e as que a pessoa vê. */
  const companyPlateCams = (companyId: string) => state.collections.cameras.filter(c => c.companyId === companyId && isPlateCam(c));
  const visiblePlateCams = (companyId: string) => { const mine = myCameraIds(); return companyPlateCams(companyId).filter(c => mine.has(c.id)); };
  const registryCache = new Map<string, RegisteredVehicle[]>();
  const registryOf = (companyId: string) => {
    const co = state.collections.companies.find(c => c.id === companyId);
    if (!co) return [];
    let gen = registryCache.get(companyId);
    if (!gen) { gen = generatedRegistry(co.id, co.type, co.units); registryCache.set(companyId, gen); }
    return gen.concat(state.collections.registeredVehicles.filter(v => v.companyId === companyId));
  };
  // O tráfego usa só o cadastro gerado: cadastrar um veículo na portaria muda a situação, não as passagens.
  const trafficCtx = (companyId: string) => { registryOf(companyId); return { companyId, cameras: companyPlateCams(companyId).map(c => ({ id: c.id, companyId, name: c.name })), registry: registryCache.get(companyId) ?? [] }; };
  const correctionsMap = () => new Map(state.collections.plateCorrections.map(c => [c.readId, c]));
  /** Passagens da empresa entre `from` e `to` (cortadas no agora), nas câmeras pedidas, já com as correções. */
  const readsIn = (companyId: string, from: string, to: string, cameraIds: Set<string>) => {
    const nowIso = demoNow();
    const end = to < nowIso ? to : nowIso;
    if (end < from) return [] as PlateRead[];
    const ctx = trafficCtx(companyId);
    const fixes = correctionsMap();
    const out: PlateRead[] = [];
    const take = (r: PlateRead) => {
      if (r.at < from || r.at > end || !cameraIds.has(r.cameraId)) return;
      const fix = fixes.get(r.id);
      out.push(fix && fix.corrected !== 'illegible' ? { ...r, plate: fix.corrected, confidence: 99 } : r);
    };
    for (let day = reportDay(from); day <= reportDay(end); day = addDays(day, 1)) for (const r of trafficForDay(ctx, day)) take(r);
    if (companyId === 'emp-01') for (const r of scriptedFixReads(ctx.cameras)) take(r);
    for (const r of state.collections.plateReads) if (r.companyId === companyId) take(r);
    return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  };
  plateQuality = (cam, nowIso) => {
    if (!isPlateCam(cam) || !cam.companyId) return { full: null, base: null };
    const now = Date.parse(nowIso), ids = new Set([cam.id]);
    const pct = (rs: PlateRead[]) => (rs.length < 30 ? null : Math.round((rs.filter(isFullRead).length / rs.length) * 1000) / 10);
    const day = 86_400_000;
    return {
      full: pct(readsIn(cam.companyId, new Date(now - day).toISOString(), nowIso, ids)),
      base: pct(readsIn(cam.companyId, new Date(now - 8 * day).toISOString(), new Date(now - day).toISOString(), ids))
    };
  };
  const retentionOf = (companyId: string) => Math.max(1, ...companyPlateCams(companyId).map(c => c.algorithms.find(a => a.key === 'plates')?.recordsDays ?? 30));
  const residentLabelOf = (companyId: string) => { const t = state.collections.companies.find(c => c.id === companyId)?.type; return t === 'empresa' || t === 'grupo' ? 'Funcionários' : 'Moradores'; };
  const situationFor = (companyId: string) => situationResolver(registryOf(companyId), state.collections.watchEntries.filter(e => e.companyId === companyId).map(e => ({ ...e, status: watchStatusNow(e, demoNow()) })));
  /** Câmeras do filtro: as escolhidas (que a pessoa vê) ou as das unidades, ou todas as de placa que ela vê. */
  const filterCams = (companyId: string, f: { unitIds?: string[]; cameraIds?: string[] }) => {
    const vis = visiblePlateCams(companyId);
    if (f.cameraIds?.length) return vis.filter(c => f.cameraIds!.includes(c.id));
    if (f.unitIds?.length) return vis.filter(c => !!c.unitId && f.unitIds!.includes(c.unitId));
    return vis;
  };
  const periodOk = (from: string, to: string) => {
    if (!from || !to || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to)) || to < from) throw new ApiError('Período inválido.', 400);
    if (Date.parse(to) - Date.parse(from) > 400 * 86_400_000) throw new ApiError('Período longo demais (máximo de 1 ano).', 400);
  };
  const searchReasonText = (r: SearchReason) => reasonText(r, r.eventId ? state.collections.events.find(e => e.id === r.eventId)?.title : undefined);
  const periodText = (from: string, to: string) => `${brFull(from).slice(0, 17)} a ${brFull(to < demoNow() ? to : demoNow()).slice(0, 17)}`;
  const reportMovement = (f: ReportFilter): MovementResult => {
    need('reports.view', 'Você não tem permissão para ver relatórios.');
    periodOk(f.from, f.to);
    const co = reportCompany(f.companyId);
    const cams = filterCams(co.id, f);
    const ids = new Set(cams.map(c => c.id));
    let scale: ReportScale = f.scale && f.scale !== 'auto' ? f.scale : autoScale(f.from, f.to);
    if (scale === '15m' && Date.parse(f.to) - Date.parse(f.from) > 2 * 86_400_000) scale = autoScale(f.from, f.to);
    const compare = f.compare ?? 'weeks4';
    const result = movementReport({
      reads: readsIn(co.id, f.from, f.to, ids), from: f.from, to: f.to, scale, compare, nowIso: demoNow(), cameras: cams.map(c => ({ id: c.id, name: c.name })),
      situationOf: situationFor(co.id), countIn: (a, b) => readsIn(co.id, a, b, ids).length, residentLabel: residentLabelOf(co.id)
    });
    return { companyId: co.id, from: f.from, to: f.to, scale, compare, cameraIds: [...ids], generatedAt: demoNow(), ...result };
  };
  const reportFrequent = (q: FrequentQuery): FrequentRow[] => {
    need('reports.frequent', 'Você não tem permissão para ver veículos frequentes.');
    periodOk(q.from, q.to);
    const co = reportCompany(q.companyId);
    const { from } = clampToRetention(q.from, q.to, retentionOf(co.id), demoNow());
    const ids = new Set(filterCams(co.id, q).map(c => c.id));
    return frequentReport(readsIn(co.id, from, q.to, ids), situationFor(co.id), { onlyUnregistered: q.onlyUnregistered, minDays: q.minDays, nightOnly: q.nightOnly });
  };
  const reportConvoy = (q: ConvoyQuery, audit = true): ConvoyResult => {
    need('reports.investigate', 'Você não tem permissão para esta pesquisa.');
    const problem = searchReasonProblem(q.reason);
    if (problem) throw new ApiError(problem, 400);
    const plate = normalizePlate(q.plate);
    if (!plateFormat(plate)) throw new ApiError('Placa inválida. Use o formato antigo (ABC-1234) ou Mercosul (ABC1D23).', 400);
    if (!convoyWindows.includes(q.windowSec)) throw new ApiError('Diferença de tempo inválida.', 400);
    if (!Number.isInteger(q.minTimes) || q.minTimes < 2 || q.minTimes > 10) throw new ApiError('Vezes juntos: de 2 a 10.', 400);
    periodOk(q.from, q.to);
    const co = reportCompany(q.companyId);
    const clamp = clampToRetention(q.from, q.to, retentionOf(co.id), demoNow());
    const ids = new Set(filterCams(co.id, q).map(c => c.id));
    const reads = readsIn(co.id, clamp.from, q.to, ids);
    const sit = situationFor(co.id);
    const own = reads.filter(r => r.plate === plate);
    const searchId = newId('srch');
    if (audit) record({ action: 'report.search', text: `Pesquisou "Andaram juntos" com a placa ${plate} (${periodText(clamp.from, q.to)})`, target: { id: searchId, name: `Andaram juntos · ${plate}`, kind: 'report' }, companyId: co.id, reason: searchReasonText(q.reason) });
    return {
      searchId, plate, from: clamp.from, to: q.to, clamped: clamp.clamped, reason: q.reason,
      target: { vehicle: own[own.length - 1]?.vehicle ?? null, situationLabel: sit(plate).label, passages: own.length },
      rows: convoyReport(reads, plate, q.windowSec, q.minTimes, sit, !!q.hideResidents)
    };
  };
  const reportSamePoints = (q: SamePointsQuery, audit = true): SamePointsResult => {
    need('reports.investigate', 'Você não tem permissão para esta pesquisa.');
    const problem = searchReasonProblem(q.reason) ?? samePointsProblem(q.segments, q.minSegments);
    if (problem) throw new ApiError(problem, 400);
    const co = reportCompany(q.companyId);
    const minFrom = clampToRetention(q.segments[0].from, q.segments[0].to, retentionOf(co.id), demoNow()).from;
    const lists = q.segments.map(s => {
      const ids = new Set(filterCams(co.id, { cameraIds: s.cameraIds }).map(c => c.id));
      return s.from < minFrom ? [] : readsIn(co.id, s.from, s.to, ids);
    });
    const searchId = newId('srch');
    const desc = q.segments.map(s => `${s.cameraIds.map(id => cameraName(id)).join(' + ')} ${brFull(s.from).slice(0, 17)}–${clockBr(s.to)}`).join('; ');
    if (audit) record({ action: 'report.search', text: `Pesquisou "Passaram nos mesmos pontos" (${q.segments.length} trechos, pelo menos ${q.minSegments}): ${desc}`, target: { id: searchId, name: 'Passaram nos mesmos pontos', kind: 'report' }, companyId: co.id, reason: searchReasonText(q.reason) });
    return { searchId, segments: q.segments, minSegments: q.minSegments, rows: samePointsReport(lists, q.minSegments, situationFor(co.id)), reason: q.reason };
  };
  const reportHeatmap = (f: ReportFilter): HeatmapResult => {
    need('reports.view', 'Você não tem permissão para ver relatórios.');
    periodOk(f.from, f.to);
    const co = reportCompany(f.companyId);
    const cams = filterCams(co.id, f);
    const all = visiblePlateCams(co.id);
    const res = heatmapReport(readsIn(co.id, f.from, f.to, new Set(cams.map(c => c.id))), cams.map(c => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng })));
    return { companyId: co.id, ...res, eligible: heatmapReport([], all.map(c => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng }))).eligible };
  };
  const knownPlates = (companyId: string): KnownPlates => {
    const watch = new Map<string, string>();
    for (const e of state.collections.watchEntries) if (e.companyId === companyId && e.kind === 'plate' && e.plate && watchStatusNow(e, demoNow()) === 'active') watch.set(e.plate.text, `${watchCategories[e.category].label}${e.number ? ` · ${e.number}` : ''}`);
    const registry = new Map(registryOf(companyId).map(v => [v.plate, v.label]));
    const seen = new Map<string, number>();
    const nowIso = demoNow();
    for (const r of readsIn(companyId, new Date(Date.parse(nowIso) - 7 * 86_400_000).toISOString(), nowIso, new Set(companyPlateCams(companyId).map(c => c.id)))) if (isFullRead(r)) seen.set(r.plate, (seen.get(r.plate) ?? 0) + 1);
    return { watch, registry, seen };
  };
  /** Acha uma leitura pelo id (gerada, de exemplo ou simulada). */
  const findRead = (readId: string): PlateRead | null => {
    const saved = state.collections.plateReads.find(r => r.id === readId);
    if (saved) return saved;
    const fix = /^fix-(emp-\d+)-/.exec(readId);
    if (fix) return scriptedFixReads(trafficCtx(fix[1]).cameras).find(r => r.id === readId) ?? null;
    const m = /^syn-(emp-\d+)-(\d{4})(\d{2})(\d{2})-\d+$/.exec(readId);
    if (!m) return null;
    return trafficForDay(trafficCtx(m[1]), `${m[2]}-${m[3]}-${m[4]}`).find(r => r.id === readId) ?? null;
  };
  const visibleReports = <K extends 'registeredVehicles' | 'plateCorrections' | 'reportSchedules'>(name: K): Collections[K] => {
    const companies = new Set(reportCompanies().map(c => c.id));
    const u = me(), perms = myPermissions();
    if (name === 'registeredVehicles') return state.collections.registeredVehicles.filter(v => companies.has(v.companyId)) as Collections[K];
    if (name === 'plateCorrections') {
      const cams = myCameraIds();
      return (perms.includes('reads.fix') || perms.includes('plates.view') ? state.collections.plateCorrections.filter(c => cams.has(c.cameraId)) : []) as Collections[K];
    }
    const admin = isCompanyAdmin(watchActor());
    return state.collections.reportSchedules.filter(s => companies.has(s.companyId) && (admin || s.createdById === u.id || s.recipients.userIds.includes(u.id ?? ''))) as Collections[K];
  };
  const scheduleFor = (id: string) => {
    const s = (visibleReports('reportSchedules') as ReportSchedule[]).find(x => x.id === id);
    if (!s) throw new ApiError('Envio agendado não encontrado.', 404);
    if (s.createdById !== me().id && !isCompanyAdmin(watchActor())) throw new ApiError('Só quem criou ou o administrador altera este envio.', 403);
    return state.collections.reportSchedules.find(x => x.id === id)!;
  };
  /** Destinatários: usuários da empresa; e-mail de fora só aprovado (o administrador aprova ao incluir). */
  const checkRecipients = (companyId: string, r: ReportSchedule['recipients']) => {
    const co = state.collections.companies.find(c => c.id === companyId)!;
    const users = state.collections.users.filter(u => u.companyId === companyId);
    if (r.userIds.some(id => !users.some(u => u.id === id))) throw new ApiError('Só usuários da empresa podem receber pelo usuário.', 400);
    const approved = new Set((co.reportEmails ?? []).map(e => e.toLowerCase()));
    const outside = r.emails.map(e => e.trim().toLowerCase()).filter(e => !approved.has(e) && !users.some(u => u.email.toLowerCase() === e));
    if (outside.length) {
      if (!isCompanyAdmin(watchActor())) throw new ApiError(`E-mail de fora da empresa precisa ser aprovado pelo administrador: ${outside.join(', ')}.`, 403);
      co.reportEmails = [...(co.reportEmails ?? []), ...outside];
      record({ action: 'company.update', text: `Aprovou e-mail de fora para relatórios: ${outside.join(', ')}`, target: { id: co.id, name: co.name, kind: 'company' }, companyId: co.id });
    }
  };
  const reportPerm: Record<ReportSchedule['report'], string> = { movement: 'reports.view', heatmap: 'reports.view', availability: 'health.report', frequent: 'reports.frequent' };

  /* ---------- Organização das câmeras e Integrações (Passo 9) ---------- */
  /** Empresas que a pessoa administra: equipe NUVMI todas; parceiro as dele; os outros a própria. */
  const orgCompanyIds = (): Set<string> => {
    const u = me(), all = state.collections.companies;
    if ((u.tier ?? 'plataforma') === 'plataforma') return new Set(all.map(c => c.id));
    if (u.tier === 'revenda') return new Set(all.filter(c => c.resellerId === u.resellerId || c.integratorId === u.resellerId).map(c => c.id));
    return new Set(u.companyId ? [u.companyId] : []);
  };
  const orgCompanyOf = (companyId?: string | null) => {
    const ids = orgCompanyIds();
    const id = companyId ?? me().companyId ?? [...ids][0];
    if (!id || !ids.has(id)) throw new ApiError('Você não tem acesso a esta empresa.', 403);
    return state.collections.companies.find(c => c.id === id)!;
  };
  const visibleOrg = <K extends 'points' | 'regions' | 'companyWebhooks' | 'hookDeliveries' | 'apiKeys' | 'integrationNotices'>(name: K): Collections[K] => {
    const c = state.collections, perms = myPermissions(), companies = orgCompanyIds();
    if (name === 'points' || name === 'regions') {
      if (!perms.includes('org.view')) return [] as unknown as Collections[K];
      const cams = myCameraIds();
      const pts = perms.includes('org.edit') ? c.points.filter(p => companies.has(p.companyId))
        : c.points.filter(p => c.cameras.some(x => x.pointId === p.id && cams.has(x.id)));
      if (name === 'points') return pts as Collections[K];
      const ptIds = new Set(pts.map(p => p.id)), u = me();
      return c.regions.filter(r => (u.tier === 'plataforma') || (u.tier === 'revenda' && r.resellerId === u.resellerId) || r.pointIds.some(id => ptIds.has(id))) as Collections[K];
    }
    if (name === 'integrationNotices') return c.integrationNotices.filter(n => n.recipients.includes(me().id ?? '') || (companies.has(n.companyId) && perms.includes('integrations.edit'))) as Collections[K];
    if (!perms.includes('integrations.view')) return [] as unknown as Collections[K];
    if (name === 'hookDeliveries' || name === 'companyWebhooks') runHooks();
    return (c[name] as Array<{ companyId: string }>).filter(x => companies.has(x.companyId)) as Collections[K];
  };
  const pointById = (id: string) => {
    const p = state.collections.points.find(x => x.id === id);
    if (!p || !orgCompanyIds().has(p.companyId)) throw new ApiError('Ponto não encontrado.', 404);
    return p;
  };
  const pointName = (id: string | null | undefined) => (id ? state.collections.points.find(p => p.id === id)?.name ?? null : null);
  /** Câmera sem ajuste fino herda endereço e posição do ponto (a direção continua da câmera). */
  const syncFromPoint = (cam: Camera) => {
    const p = cam.pointId ? state.collections.points.find(x => x.id === cam.pointId) : null;
    if (!p || cam.fineTune) return;
    cam.address = { ...cam.address, cep: p.address.cep, street: p.address.street, number: p.address.number, district: p.address.district, city: p.address.city };
    if (p.lat != null && p.lng != null) { cam.lat = p.lat; cam.lng = p.lng; }
    cam.point = p.name;
    const region = p.regionId ? state.collections.regions.find(r => r.id === p.regionId) : null;
    if (region) cam.region = region.name;
  };
  /** Região guarda os pontos que apontam para ela e as empresas desses pontos. */
  const syncRegions = () => {
    for (const r of state.collections.regions) {
      const pts = state.collections.points.filter(p => p.regionId === r.id);
      r.pointIds = pts.map(p => p.id);
      r.companyIds = [...new Set([...r.companyIds, ...pts.map(p => p.companyId)])];
    }
  };
  const editableCamera = (id: string) => {
    const cam = camera(id);
    if (!myCameraIds().has(id) || !cam.companyId || !orgCompanyIds().has(cam.companyId)) throw new ApiError('Câmera não encontrada.', 404);
    return cam;
  };
  const cleanAddress = (a: Partial<PointAddress> | null | undefined): PointAddress => ({
    cep: formatCep(a?.cep ?? ''), street: (a?.street ?? '').trim(), number: (a?.number ?? '').trim(), district: (a?.district ?? '').trim(), city: (a?.city ?? '').trim(), uf: (a?.uf ?? '').trim().toUpperCase().slice(0, 2)
  });
  /** Endereços que a demonstração conhece (CEPs fictícios dos pontos e câmeras de exemplo). */
  const knownAddresses = (): GeoAddress[] => {
    const out: GeoAddress[] = [];
    for (const p of state.collections.points) if (p.address.cep) out.push({ address: { ...p.address, uf: p.address.uf || 'GO' }, lat: p.lat, lng: p.lng, approximate: false });
    for (const c of state.collections.cameras) if (c.address?.cep) out.push({ address: { cep: c.address.cep, street: c.address.street, number: c.address.number, district: c.address.district, city: c.address.city, uf: 'GO' }, lat: c.lat, lng: c.lng, approximate: false });
    return out;
  };
  const metersBetween = (aLat: number, aLng: number, bLat: number, bLng: number) => {
    const R = 6_371_000, rad = Math.PI / 180;
    const dLat = (bLat - aLat) * rad, dLng = (bLng - aLng) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  };

  /* Webhooks: os segredos ficam só na memória do "servidor" (nunca no armazenamento do navegador). */
  const hookSecrets = new Map<string, string>();
  const headerValues = new Map<string, string>();
  const secretOf = (h: CompanyWebhook) => {
    let s = hookSecrets.get(h.id);
    if (!s) { s = `whsec_${randomToken(28)}${h.secretEnd}`; hookSecrets.set(h.id, s); }
    return s;
  };
  /** Na demonstração, estes destinos estão fora do ar (e qualquer endereço com "falha", "erro" ou ".invalid"). */
  const DOWN_HOSTS = ['portaria.aurora.exemplo.test', 'erp.centro.exemplo.test'];
  const simulateResponse = (url: string, seed: string): { status: number | null; ms: number | null; response: string | null; error: string | null } => {
    let host = '';
    try { host = new URL(url).hostname.toLowerCase(); } catch { /* inválido */ }
    const ms = 120 + (hash(seed) % 520);
    if (/lento|timeout/.test(host)) return { status: null, ms: null, response: null, error: `Sem resposta em ${TIMEOUT_SECONDS} s` };
    if (DOWN_HOSTS.includes(host) || /falha|erro/.test(host) || host.endsWith('.invalid')) return { status: 503, ms, response: '{"erro":"serviço indisponível"}', error: 'HTTP 503' };
    return { status: 200, ms, response: '{"ok":true}', error: null };
  };
  const hookBody = (h: Pick<CompanyWebhook, 'format' | 'template' | 'companyId'>, event: HookEvent, eventId: string, at: string, data: Record<string, unknown>) =>
    h.format === 'template' && h.template ? renderTemplate(h.template, { evento: event, id: eventId, quando: at, ...data }) : nuvmiV1(event, eventId, at, data, h.companyId);
  const cameraData = (cam: Camera | undefined) => cam ? {
    id: cam.id, nome: cam.name, ponto: pointName(cam.pointId) ?? '', empresa: companyName(cam.companyId), lat: cam.lat, lng: cam.lng, direcao: cam.address?.heading ?? null,
    sentido: cam.sense ? senseLabels[cam.sense] : null
  } : null;
  const imageLink = (at: string) => ({ url: `https://midia.nuvmi.exemplo.test/t/${randomToken(12)}.jpg`, expiraEm: new Date(Date.parse(at) + IMAGE_LINK_HOURS * 3_600_000).toISOString() });
  /** Faz uma tentativa de envio (simulada) e guarda no histórico. */
  const deliver = (h: CompanyWebhook, input: { event: HookEvent; eventId: string; body: string; at: string; attempt: number; kind: HookDelivery['kind'] }, store = true): HookDelivery => {
    const r = simulateResponse(h.url, `${input.eventId}:${input.attempt}:${input.kind}`);
    const t = Math.floor(Date.parse(input.at) / 1000);
    const d: HookDelivery = {
      id: newId('hd'), webhookId: h.id, companyId: h.companyId, eventId: input.eventId, event: input.event, at: input.at, attempt: input.attempt, kind: input.kind,
      status: r.status, ms: r.ms, error: r.error, body: input.body, response: r.response, nextRetryAt: null, signature: `t=${t},v1=…`
    };
    if (!h.id || !store) return d;
    void signBody(secretOf(h), input.body, input.at).then(sig => { d.signature = sig; save(); notify('hookDeliveries'); }).catch(() => { /* sem crypto: fica o resumo */ });
    state.collections.hookDeliveries.unshift(d);
    if (input.kind === 'test') return d;
    h.lastDeliveryAt = input.at; h.lastStatus = r.status;
    if (isSuccess(r.status)) h.failures = 0;
    else {
      h.failures += 1;
      if (input.kind === 'event') d.nextRetryAt = nextRetry(input.attempt, input.at);
      if (h.failures >= MAX_FAILURES && !h.pausedByFailure) pauseHook(h, input.at);
    }
    return d;
  };
  const pauseHook = (h: CompanyWebhook, at: string) => {
    h.pausedByFailure = true; h.active = false;
    for (const d of state.collections.hookDeliveries) if (d.webhookId === h.id) d.nextRetryAt = null;
    const admins = state.collections.users.filter(u => u.companyId === h.companyId && u.status !== 'disabled' && (u.permissions ?? effectivePermissions(u)).includes('integrations.edit')).map(u => u.id);
    const text = `O webhook "${h.name}" falhou ${MAX_FAILURES} vezes seguidas e foi pausado. Confira o endereço e ligue de novo.`;
    state.collections.integrationNotices.unshift({ id: newId('in'), at, companyId: h.companyId, webhookId: h.id, text, recipients: admins, readBy: [], emailed: admins.length > 0 });
    record({ action: 'integration.webhook.paused', text: `Webhook "${h.name}" pausado sozinho depois de ${MAX_FAILURES} falhas seguidas (aviso no sino e por e-mail)`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId, actor: SYSTEM, via: null, at });
    notify('integrationNotices', 'audit');
  };
  /** Dispara um evento real para os webhooks ligados da empresa que pediram este evento (com os filtros). */
  const fireHooks = (event: HookEvent, ctx: { companyId: string | null | undefined; cameraIds?: string[]; listId?: string; category?: string; data: Record<string, unknown>; faces?: Record<string, unknown> }) => {
    if (!ctx.companyId) return;
    const hooks = state.collections.companyWebhooks.filter(h => h.companyId === ctx.companyId && h.active && !h.pausedByFailure && h.events.includes(event));
    if (!hooks.length) return;
    const at = demoNow(), eventId = `evt_${randomToken(16)}`;
    const cams = ctx.cameraIds ?? [];
    for (const h of hooks) {
      const f = h.filters;
      if (f.cameraIds.length && !cams.some(id => f.cameraIds.includes(id))) continue;
      if (f.pointIds.length && !cams.some(id => f.pointIds.includes(state.collections.cameras.find(c => c.id === id)?.pointId ?? ''))) continue;
      if (f.listIds.length && !(ctx.listId && f.listIds.includes(ctx.listId))) continue;
      if (f.categories.length && !(ctx.category && f.categories.includes(ctx.category))) continue;
      const data = { ...ctx.data, ...(h.includeFaces && ctx.faces ? ctx.faces : {}) };
      if (!h.imagesAsLinks) delete (data as Record<string, unknown>).imagem;
      deliver(h, { event, eventId, body: hookBody(h, event, eventId, at, data), at, attempt: 1, kind: 'event' });
    }
    save(); notify('companyWebhooks', 'hookDeliveries');
  };
  const requestHook = (r: AccessRequest) => fireHooks('solicitacao.criada', { companyId: r.companyId, cameraIds: r.cameraIds,
    data: { solicitacao: { id: r.id, numero: r.number, tipo: { camera: 'câmera', permission: 'permissão', account: 'conta', retention: 'gravação' }[r.kind] ?? r.kind, quem: r.requester.organization || 'Pedido externo', cameras: r.cameraIds.length } } });
  const eventHook = (ev: VmsEvent) => {
    const cam = state.collections.cameras.find(c => c.id === ev.cameraId);
    fireHooks('ocorrencia.confirmada', { companyId: cam?.companyId, cameraIds: cam ? [cam.id] : [], data: { camera: cameraData(cam), ocorrencia: { id: ev.id, titulo: ev.title, classificacao: 'confirmada', por: myName() } } });
  };
  /** Novas tentativas que já venceram (1 min, 5 min, 30 min, 2 h) e limpeza dos envios com mais de 30 dias. */
  const runHooks = () => {
    const nowIso = demoNow(), now = Date.parse(nowIso), c = state.collections;
    let changed = false;
    for (let guard = 0; guard < 50; guard++) {
      const due = c.hookDeliveries.filter(d => d.nextRetryAt && Date.parse(d.nextRetryAt) <= now);
      if (!due.length) break;
      for (const d of due) {
        const h = c.companyWebhooks.find(x => x.id === d.webhookId);
        const at = d.nextRetryAt!;
        d.nextRetryAt = null; changed = true;
        if (!h || !h.active || h.pausedByFailure) continue;
        deliver(h, { event: d.event, eventId: d.eventId, body: d.body, at, attempt: d.attempt + 1, kind: 'event' });
      }
    }
    const keep = now - DELIVERY_DAYS * 86_400_000;
    const before = c.hookDeliveries.length;
    c.hookDeliveries = c.hookDeliveries.filter(d => Date.parse(d.at) >= keep);
    if (changed || before !== c.hookDeliveries.length) { c.hookDeliveries.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)); save(); }
  };
  const hookById = (id: string) => {
    const h = state.collections.companyWebhooks.find(x => x.id === id);
    if (!h || !orgCompanyIds().has(h.companyId)) throw new ApiError('Webhook não encontrado.', 404);
    return h;
  };
  const checkHook = (input: WebhookInput, prev: CompanyWebhook | null) => {
    const problem = hookProblem({ name: input.name, events: input.events, url: input.url, method: input.method, format: input.format, template: input.template ?? '', includeFaces: input.includeFaces,
      headers: input.headers }, myPermissions().includes('integrations.faces') || (!!prev && prev.includeFaces && input.includeFaces));
    if (problem) throw new ApiError(problem[1], 400);
  };
  const storeHeaders = (id: string, headers: WebhookInput['headers'], prev: CompanyWebhook | null) => headers.filter(x => x.name.trim()).map(x => {
    const name = x.name.trim(), key = `${id}:${name.toLowerCase()}`;
    if (x.keep && prev) { const old = prev.headers.find(p => p.name.toLowerCase() === name.toLowerCase()); if (old) return { name, valueEnd: old.valueEnd }; }
    headerValues.set(key, x.value);
    return { name, valueEnd: x.value.slice(-4) };
  });
  const hookSummary = (events: HookEvent[]) => events.map(hookEventLabel).join(', ');
  const keyById = (id: string) => {
    const k = state.collections.apiKeys.find(x => x.id === id);
    if (!k || !orgCompanyIds().has(k.companyId)) throw new ApiError('Chave não encontrada.', 404);
    return k;
  };
  const expiryIn = (days: number | null) => (days == null ? null : new Date(Date.parse(demoNow()) + days * 86_400_000).toISOString());

  /* ---------- Busca avançada e IA (Passo 8) ---------- */
  /** Quem já deu o motivo da busca de pessoas nesta sessão (recarregar a página pede de novo). */
  const personReason = new Map<string, string>();
  /** Fotos enviadas para buscar (só na memória; o servidor real apaga em 24 h). */
  const uploads = new Map<string, { name: string; userId: string; companyId: string; expiresAt: string }>();
  const myUid = () => me().id ?? OWNER_ID;
  const searchCompanies = () => {
    const cams = myCameraIds();
    return state.collections.companies.filter(co => state.collections.cameras.some(c => c.companyId === co.id && c.status !== 'draft' && cams.has(c.id)));
  };
  const searchCompany = (companyId?: string | null) => {
    const list = searchCompanies(), u = me();
    const id = companyId && list.some(c => c.id === companyId) ? companyId : u.companyId && list.some(c => c.id === u.companyId) ? u.companyId : list[0]?.id;
    const company = list.find(c => c.id === id);
    if (!company) throw new ApiError('Nenhuma câmera disponível para buscar.', 403);
    return company;
  };
  const searchCams = (companyId: string) => { const mine = myCameraIds(); return state.collections.cameras.filter(c => c.companyId === companyId && c.status !== 'draft' && mine.has(c.id)); };
  const indexCam = (c: Camera): IndexCamera => ({ id: c.id, companyId: c.companyId ?? '', name: c.name, scene: c.scene });
  const recordingDays = (companyId: string) => Math.max(1, ...searchCams(companyId).map(c => c.retention ?? 7));
  /** Tudo o que a IA viu nas câmeras entre `from` e `to` (cortado no agora): veículos das leituras de placa, pessoas, animais e cenas. */
  const sightingsIn = (companyId: string, from: string, to: string, cams: Camera[]): Sighting[] => {
    const nowIso = demoNow();
    const end = to < nowIso ? to : nowIso;
    if (end < from || !cams.length) return [];
    const byId = new Map(cams.map(c => [c.id, c]));
    const plateIds = new Set(cams.filter(isPlateCam).map(c => c.id));
    const out: Sighting[] = [];
    if (plateIds.size) for (const r of readsIn(companyId, from, end, plateIds)) out.push(vehicleSighting(r, indexCam(byId.get(r.cameraId)!)));
    for (const day of daysBetween(from, end)) for (const c of cams) for (const s of sightingsForDay(indexCam(c), day)) if (s.at >= from && s.at <= end) out.push(s);
    return out;
  };
  /** Acha um resultado pelo id (sempre igual: veículo pela leitura; pessoa e cena pela câmera e o dia). */
  const findSighting = (rawId: string): Sighting | null => {
    const id = rawId.split('#')[0];
    if (id.startsWith('v-')) {
      const read = findRead(id.slice(2));
      const cam = read && state.collections.cameras.find(c => c.id === read.cameraId);
      return read && cam ? vehicleSighting(read, indexCam(cam)) : null;
    }
    for (const c of state.collections.cameras) {
      const head = `${id.slice(0, 2)}${c.id}-`;
      if (!id.startsWith(head)) continue;
      const rest = id.slice(head.length);
      const day = /^\d{8}-/.test(rest) ? `${rest.slice(0, 4)}-${rest.slice(4, 6)}-${rest.slice(6, 8)}` : rest.slice(-10);
      const s = sightingsForDay(indexCam(c), day).find(x => x.id === id);
      if (s) return s;
    }
    return null;
  };
  const visibleSighting = (id: string) => {
    const s = findSighting(id);
    if (!s || !myCameraIds().has(s.cameraId)) throw new ApiError('Resultado não encontrado. Refaça a busca.', 404);
    return s;
  };
  const myRatings = () => {
    const uid = myUid(), map = new Map<string, SearchFeedback>();
    for (const f of state.collections.searchFeedback) if (f.byId === uid && !map.has(f.hitId)) map.set(f.hitId, f);
    return map;
  };
  const toHits = (s: Sighting, m: { likeness: Likeness; reasons: string[]; caveat: string | null }, sit: ReturnType<typeof situationFor> | null, group: boolean, ratings: Map<string, SearchFeedback>): DescriptionHit[] => {
    const full = !!s.plate && isFullPlate(s.plate);
    const si = full && sit ? sit(s.plate!) : null;
    const base: DescriptionHit = {
      id: s.id, groupId: s.id, cameraId: s.cameraId, cameraName: cameraName(s.cameraId), at: s.at, start: s.start, end: s.end, photos: s.photos, scene: s.scene, box: s.box,
      target: s.target, type: s.type, color: s.color, bottomColor: s.bottomColor, details: s.details, likeness: m.likeness, reasons: m.reasons, caveat: m.caveat,
      plate: s.plate ? { text: s.plate, full, situation: si?.situation ?? null, label: si?.label ?? 'Leitura incompleta' } : null, rating: null
    };
    const rate = (id: string) => { const f = ratings.get(id); return f ? { useful: f.useful, reason: f.reason } : null; };
    if (group || s.photos <= 1) return [{ ...base, rating: rate(s.id) }];
    return Array.from({ length: s.photos }, (_, k) => {
      const at = new Date(Date.parse(s.start) + k * 2000).toISOString(), id = `${s.id}#${k + 1}`;
      return { ...base, id, at, start: at, end: at, photos: 1, rating: rate(id) };
    });
  };
  /** Guarda a busca nas recentes da pessoa (as 20 últimas que não foram salvas). */
  const rememberSearch = (rec: SearchRecord) => {
    state.collections.searches.unshift(rec);
    const uid = rec.userId;
    let kept = 0;
    state.collections.searches = state.collections.searches.filter(x => x.userId !== uid || x.saved || ++kept <= 20);
  };
  /** O que a foto enviada "mostra" na demonstração (o servidor real analisa a imagem). */
  const DEMO_UPLOAD_OBJECT = { target: 'vehicle' as const, type: 'carro', color: 'vermelho', bottomColor: null, details: [] as string[] };
  const pointInArea = (lat: number, lng: number, area: Array<[number, number]>) => {
    let inside = false;
    for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
      const [yi, xi] = area[i], [yj, xj] = area[j];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi) inside = !inside;
    }
    return inside;
  };
  const describeText = (text: string, companyId: string): SearchDescribeResult => {
    const p = parseDescription(text);
    const cams = searchCams(companyId).map(c => ({ id: c.id, name: c.name, unit: c.unit, point: state.collections.points.find(x => x.id === c.pointId)?.name ?? '' }));
    return { text, understood: p.understood, place: p.place ? { word: p.place, cameraIds: camerasForPlace(p.place, cams) } : null, preset: p.preset, dayPart: p.dayPart, empty: isEmptyUnderstanding(p.understood) };
  };
  const runDescription = (input: DescriptionSearchInput): DescriptionSearchResult => {
    need('search.description', 'Você não tem permissão para buscar nas gravações.');
    periodOk(input.from, input.to);
    const co = searchCompany(input.companyId);
    const uid = myUid();
    let cams = searchCams(co.id);
    if (input.cameraIds?.length) cams = cams.filter(c => input.cameraIds.includes(c.id));
    else if (input.unitIds?.length) cams = cams.filter(c => !!c.unitId && input.unitIds.includes(c.unitId));
    if (input.area && input.area.length >= 3) cams = cams.filter(c => c.lat != null && c.lng != null && pointInArea(c.lat, c.lng, input.area!));
    const retentionDays = recordingDays(co.id);
    const { from, clamped } = clampToRetention(input.from, input.to, retentionDays, demoNow());
    const to = input.to;
    // Busca por foto: o que está na caixa vira o "entendido" (rosto nunca: pessoa = aparência).
    let understood = input.understood;
    let photo: DescriptionSearchResult['photo'] = null;
    let source: (Pick<Sighting, 'target' | 'type' | 'color' | 'bottomColor' | 'details'> & { id?: string }) | null = null;
    let photoLabel = '';
    if (input.photo) {
      const p = input.photo;
      let note: string | null = null;
      if (p.source === 'result') {
        const s = visibleSighting(p.hitId ?? '');
        source = { id: s.id, target: s.target, type: s.type, color: s.color, bottomColor: s.bottomColor, details: s.details };
        photoLabel = `Mais como este (${cameraName(s.cameraId)}, ${brShort(s.at)})`;
      } else if (p.source === 'crop') {
        const bp = boxProblem(p.box);
        if (bp) throw new ApiError(bp, 400);
        const cam = camera(p.cameraId ?? '');
        if (!myCameraIds().has(cam.id)) throw new ApiError('Câmera não encontrada.', 404);
        const o = objectInBox(cam.scene, p.box);
        if (!o) throw new ApiError('Não achamos um veículo, uma pessoa ou um objeto dentro da caixa. Marque o objeto mais de perto.', 422);
        source = o;
        photoLabel = `Recorte de ${cam.name}`;
      } else {
        const up = uploads.get(p.uploadId ?? '');
        if (!up || up.userId !== uid) throw new ApiError('Foto não encontrada. Envie de novo.', 404);
        if (up.expiresAt < demoNow()) throw new ApiError('A foto enviada já foi apagada (guardamos só 24 h). Envie de novo.', 410);
        const bp = boxProblem(p.box);
        if (bp) throw new ApiError(bp, 400);
        source = DEMO_UPLOAD_OBJECT;
        note = 'Na demonstração, a foto enviada é lida sempre como um carro vermelho.';
        photoLabel = `Foto enviada (${up.name})`;
      }
      if (source.target === 'person') note = 'Pessoa: a busca é pela aparência (roupa, mochila, boné), nunca pelo rosto.';
      understood = { ...emptyUnderstanding(), target: source.target, types: p.sameType && source.type ? [source.type] : [], colors: p.keepColor && source.color ? [source.color] : [] };
      photo = { target: source.target, type: source.type, color: source.color, details: source.details, note };
    }
    // Pessoa (pela roupa): motivo na primeira busca da sessão.
    let reason = '';
    if (understood.target === 'person') {
      reason = personReason.get(uid) ?? '';
      if (!reason) {
        const given = (input.reason ?? '').trim();
        if (given.length < 5) throw new ApiError('Busca de pessoas: diga o motivo. Ele vale para esta sessão e vai para o registro de atividades.', 428);
        personReason.set(uid, given);
        reason = given;
      }
    }
    let notice: string | null = null;
    const matches: Array<{ s: Sighting; m: { likeness: Likeness; reasons: string[]; caveat: string | null } }> = [];
    if (!source && isEmptyUnderstanding(understood)) notice = 'Na demonstração, experimente uma das sugestões.';
    else if (!source && understood.sensitive && !co.search?.sensitive) notice = 'Termos sensíveis (arma, faca, briga) estão desligados nesta empresa. O administrador pode ligar em Minha empresa.';
    else if (!source && understood.sensitive) notice = 'Termo sensível: o resultado é sempre "Talvez" e serve para alguém conferir no vídeo. Nunca é prova sozinho. Na demonstração não há imagens com esse tipo de cena.';
    else {
      for (const s of sightingsIn(co.id, from, to, cams)) {
        if (!inDayPart(s.at, input.dayPart)) continue;
        if (input.onlyWithPlate && !(s.plate && isFullPlate(s.plate))) continue;
        if (source?.id && s.id === source.id) continue;
        const m = source ? similarTo(source, s, { keepColor: !!input.photo?.keepColor, sameType: !!input.photo?.sameType }) : matchObject(s, understood);
        if (m) matches.push({ s, m });
      }
    }
    if (input.order === 'recent') matches.sort((a, b) => Date.parse(b.s.at) - Date.parse(a.s.at));
    else matches.sort((a, b) => likenessRank(a.m.likeness) - likenessRank(b.m.likeness) || Date.parse(b.s.at) - Date.parse(a.s.at));
    const sit = situationFor(co.id), ratings = myRatings();
    const all = matches.flatMap(({ s, m }) => toHits(s, m, sit, input.group, ratings));
    const cursor = Math.max(0, input.cursor ?? 0);
    const page = all.slice(cursor, cursor + PAGE_SIZE);
    const searchId = cursor > 0 && input.searchId ? input.searchId : newId('bs');
    const result: DescriptionSearchResult = {
      searchId, understood, photo, from, to, clamped, retentionDays, total: matches.length, images: matches.reduce((n, x) => n + x.s.photos, 0),
      cameras: new Set(matches.map(x => x.s.cameraId)).size, hits: page, nextCursor: cursor + PAGE_SIZE < all.length ? cursor + PAGE_SIZE : null, notice
    };
    if (cursor === 0 || !input.searchId) {
      const label = input.photo ? `Foto: ${understandingText(understood) || targetLabels[understood.target ?? 'object']}` : input.text.trim();
      record({ action: input.photo ? 'search.photo' : 'search.description', text: input.photo ? `Buscou por foto nas gravações: ${photoLabel} · ${matches.length} resultados` : `Buscou nas gravações: "${input.text.trim()}" (${understandingText(understood) || 'nada entendido'}) · ${matches.length} resultados`,
        target: { id: searchId, name: label, kind: 'search' }, companyId: co.id, reason: reason || undefined, rows: matches.length });
      const { cursor: _c, searchId: _s, reason: _r, photo: ph, ...params } = input;
      rememberSearch({ id: searchId, userId: uid, companyId: co.id, kind: input.photo ? 'photo' : 'description', label, params: JSON.stringify({ ...params, photo: ph ? { ...ph, uploadId: undefined } : undefined }), at: demoNow(), saved: false, name: '', watchEntryId: null });
      save(); notify('audit', 'searches');
    }
    return result;
  };
  /** Busca de placas: as passagens que combinam, já com por que apareceram (sem paginação). */
  const plateMatches = (q: PlateSearchQuery) => {
    need('plates.view', 'Você não tem permissão para buscar placas.');
    const problem = plateSearchProblem(q);
    if (problem) throw new ApiError(problem[1], 400);
    const co = reportCompany(q.companyId);
    const cams = filterCams(co.id, q);
    const retentionDays = retentionOf(co.id);
    const { from, clamped } = clampToRetention(q.from, q.to, retentionDays, demoNow());
    const terms = q.plates.map(normalizeTerm).filter(Boolean);
    const out = q.exclude.plates.map(normalizeTerm).filter(Boolean);
    const sit = situationFor(co.id);
    const groupOf = new Map(registryOf(co.id).map(v => [v.plate, excludeGroupOf(v)]));
    const senseById = new Map(cams.map(c => [c.id, senseOf(c.sense)]));
    const fold = (t: string) => foldText(t);
    const rows: PlateSearchRow[] = [];
    let excluded = 0;
    for (const r of readsIn(co.id, from, q.to, new Set(cams.map(c => c.id)))) {
      let m: (TermMatch & { term: string }) | null = null;
      if (terms.length) {
        for (const t of terms) { const x = matchTerm(t, r.plate, q.similar); if (x) { m = { ...x, term: t }; break; } }
        if (!m) continue;
      } else m = { matched: [], changed: [], why: 'Características do veículo', whyNote: null, term: '' };
      const full = isFullPlate(r.plate);
      if (q.onlyFull && !full) continue;
      const v = q.vehicle, type = typeFromVehicle(r.vehicle.model, r.vehicle.type);
      if (v.types.length && !v.types.includes(type) && !(v.types.includes('carro') && type === 'suv')) continue;
      if (v.colors.length && !v.colors.includes(colorFromVehicle(r.vehicle.color) ?? '')) continue;
      if (v.model.trim() && !fold(r.vehicle.model).includes(fold(v.model.trim()))) continue;
      if (v.plateKinds.length && !v.plateKinds.includes(plateKindOf(r.plate))) continue;
      const sense = senseById.get(r.cameraId) ?? null;
      if (q.sense !== 'all' && sense !== q.sense) continue;
      if (out.some(t => matchTerm(t, r.plate, false))) { excluded++; continue; }
      const g = full ? groupOf.get(r.plate) : null;
      // Placa pedida inteira não sai por grupo (quem digitou a placa quer vê-la); placas e pedaços em "Deixar de fora" saem sempre.
      if (g && q.exclude.groups.includes(g) && m.why !== 'Placa pedida') { excluded++; continue; }
      const s = full ? sit(r.plate) : { situation: 'unregistered' as const, label: 'Leitura incompleta' };
      rows.push({ id: r.id, cameraId: r.cameraId, cameraName: cameraName(r.cameraId), at: r.at, plate: r.plate, matched: m.matched, changed: m.changed, why: m.why, whyNote: m.whyNote, term: m.term,
        sense, vehicle: r.vehicle, confidence: r.confidence, weak: !isFullRead(r), situation: s.situation, situationLabel: s.label });
    }
    rows.reverse();
    return { co, from, clamped, retentionDays, rows, excluded, terms, senseAvailable: cams.some(c => !!senseOf(c.sense)) };
  };
  const PLATE_PAGE = 50;
  /** Fotos enviadas na busca de rosto: apagadas 24 h depois (o registro de atividades guarda que foram apagadas). */
  const expireFacePhotos = () => {
    const nowIso = demoNow();
    let changed = false;
    for (const f of state.collections.faceSearches) {
      if (f.photoExpiresAt && !f.photoDeletedAt && f.photoExpiresAt <= nowIso) {
        f.photoDeletedAt = nowIso; changed = true;
        record({ action: 'search.photo.delete', text: `Foto da busca de rosto apagada (24 h): ${f.origin.label}`, target: { id: f.id, name: f.origin.label, kind: 'search' }, companyId: f.companyId, actor: SYSTEM, via: null, at: nowIso });
      }
    }
    if (changed) { save(); notify('faceSearches', 'audit'); }
  };
  const visibleFaceSearches = () => {
    expireFacePhotos();
    if (!myPermissions().includes('search.faces')) return [];
    const companies = new Set(searchCompanies().map(c => c.id));
    return state.collections.faceSearches.filter(f => companies.has(f.companyId));
  };
  const visibleSearchCollection = <K extends 'searches' | 'faceSearches' | 'searchFeedback'>(name: K): Collections[K] => {
    if (name === 'searches') return state.collections.searches.filter(s => s.userId === myUid()) as Collections[K];
    if (name === 'faceSearches') return visibleFaceSearches() as Collections[K];
    return (me().tier === 'plataforma' ? state.collections.searchFeedback : []) as Collections[K];
  };
  /** Objetos de uma câmera num intervalo, para a contagem e o mapa de calor (veículos pelas leituras de placa). */
  const sceneObjects = (cam: Camera, object: CountObject | 'person' | 'vehicle', from: string, to: string) =>
    sightingsIn(cam.companyId ?? '', from, to, [cam]).filter(s => object === 'bicycle' ? s.details.includes('bicicleta') || s.type === 'bicicleta' : s.target === object);
  const sceneCam = (cameraId: string) => {
    const cam = camera(cameraId);
    if (!myCameraIds().has(cam.id) || cam.status === 'draft') throw new ApiError('Câmera não encontrada.', 404);
    return cam;
  };
  const cameraLines = (cameraId: string) => state.collections.perimeters.filter(p => p.cameraId === cameraId && p.shape?.kind === 'line').map(p => ({ id: p.id, name: p.name }));
  const runSceneCount = (q: SceneCountQuery): SceneCountResult => {
    periodOk(q.from, q.to);
    const cam = sceneCam(q.cameraId);
    const lines = cameraLines(cam.id);
    const line = q.lineId ? lines.find(l => l.id === q.lineId) : null;
    if (q.lineId && !line) throw new ApiError('Linha não encontrada nesta câmera.', 400);
    const scale = q.scale && q.scale !== 'auto' ? q.scale : autoScale(q.from, q.to);
    const compare = q.compare ?? 'weeks4';
    const countIn = (a: string, b: string) => {
      let count = 0, entered = 0, exited = 0;
      for (const s of sceneObjects(cam, q.object, a, b)) {
        const cross = crossesLine(s.id, line?.id ?? null);
        if (!cross) continue;
        count++;
        if (cross === 'in') entered++; else exited++;
      }
      return { count, entered, exited };
    };
    const r = sceneCountSeries({ from: q.from, to: q.to, scale, compare, nowIso: demoNow(), countIn, withLine: !!line });
    return { cameraId: cam.id, cameraName: cam.name, object: q.object, lineId: line?.id ?? null, lineName: line?.name ?? null, from: q.from, to: q.to, scale, compare, ...r, lines, generatedAt: demoNow() };
  };

  /** Arquivo exportado: PDF (na demo, página pronta para imprimir) ou planilha (CSV), com o rodapé de quem exportou. */
  const exportFile = (title: string, subtitle: string, header: string[], rows: unknown[][], footer: string, format: 'pdf' | 'csv', nowIso: string) => {
    const slug = title.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
    if (format === 'pdf') {
      const esc = (t: unknown) => String(t ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
      const body = rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
      const content = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:12px system-ui,sans-serif;margin:24px;color:#1d2b28}h1{font-size:18px;margin:0}p{color:#5b6b66}table{border-collapse:collapse;width:100%;margin-top:12px}td,th{border-bottom:1px solid #d5ddd9;padding:5px;text-align:left}footer{margin-top:16px;font-size:11px;color:#5b6b66}</style></head><body><h1>${esc(title)}</h1><p>${esc(subtitle)} · gerado em ${esc(brFull(nowIso))}</p><table><thead><tr>${header.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table><footer>${esc(footer)}<br>Demonstração: o servidor real entrega o PDF com a marca da empresa.</footer></body></html>`;
      return { filename: `${slug}-${reportDay(nowIso)}.html`, mime: 'text/html;charset=utf-8', content };
    }
    return { filename: `${slug}-${reportDay(nowIso)}.csv`, mime: 'text/csv;charset=utf-8', content: toCsv([[title], [subtitle], [], header, ...rows, [], [footer]]) };
  };

  const api: NuvmiApi = {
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
      if (name === 'cameraProblems' || name === 'maintenances' || name === 'tickets' || name === 'healthNotices' || name === 'videoServers') { runChecks(); save(); return done(visibleHealth(name)) as never; }
      if (name === 'watchEntries' || name === 'watchHits' || name === 'plateClones' || name === 'plateReads') { runWatch(); save(); return done(visibleWatch(name)) as never; }
      if (name === 'registeredVehicles' || name === 'plateCorrections' || name === 'reportSchedules') return done(visibleReports(name)) as never;
      if (name === 'points' || name === 'regions' || name === 'companyWebhooks' || name === 'hookDeliveries' || name === 'apiKeys' || name === 'integrationNotices') return done(visibleOrg(name)) as never;
      if (name === 'searches' || name === 'faceSearches' || name === 'searchFeedback') return done(visibleSearchCollection(name)) as never;
      if (name === 'cameras' || name === 'events') { runChecks(); runWatch(); save(); }
      return done(state.collections[name]);
    },
    get: (name, id) => {
      if (name === 'clips' || name === 'timelapses') { settle(name); return done(visibleFiles(state.collections[name] as Array<Clip | Timelapse>).find(x => x.id === id) ?? null) as never; }
      if (name === 'audit') return done(visibleAudit().find(x => x.id === id) ?? null) as never;
      if (name === 'securityAlerts') return done(visibleAlerts().find(x => x.id === id) ?? null) as never;
      if (name === 'accessRequests') { expireRequests(); return done(visibleRequests().find(x => x.id === id) ?? null) as never; }
      if (name === 'cameraProblems' || name === 'maintenances' || name === 'tickets' || name === 'healthNotices' || name === 'videoServers') { runChecks(); return done((visibleHealth(name) as Array<{ id: string }>).find(x => x.id === id) ?? null) as never; }
      if (name === 'watchEntries' || name === 'watchHits' || name === 'plateClones' || name === 'plateReads') { runWatch(); return done((visibleWatch(name) as Array<{ id: string }>).find(x => x.id === id) ?? null) as never; }
      if (name === 'registeredVehicles' || name === 'plateCorrections' || name === 'reportSchedules') return done((visibleReports(name) as Array<{ id: string }>).find(x => x.id === id) ?? null) as never;
      if (name === 'points' || name === 'regions' || name === 'companyWebhooks' || name === 'hookDeliveries' || name === 'apiKeys' || name === 'integrationNotices') return done((visibleOrg(name) as Array<{ id: string }>).find(x => x.id === id) ?? null) as never;
      if (name === 'searches' || name === 'faceSearches' || name === 'searchFeedback') return done((visibleSearchCollection(name) as Array<{ id: string }>).find(x => x.id === id) ?? null) as never;
      return done(list(name).find(x => x.id === id) ?? null);
    },
    async create(name, item) {
      if (PROTECTED.includes(name)) denyProtected(name, 'criar');
      needWrite(name);
      let rec = { ...item, id: item.id || newId(PREFIX[name]) } as ItemOf<typeof name>;
      if (name === 'cameras') {
        const cam = withServer({ ...({ checksOff: [], referenceAt: null, retentionRequested: null } as Partial<Camera>), ...(rec as unknown as Camera) } as Camera);
        if (cam.status !== 'draft' && !cam.referenceAt) cam.referenceAt = demoNow();
        retentionGate(cam, null);
        syncFromPoint(cam);
        rec = cam as unknown as ItemOf<typeof name>;
      }
      list(name).push(rec);
      recordChange(name, 'create', null, rec as unknown as Record<string, unknown>);
      save();
      if (name === 'events') listeners.forEach(fn => fn({ type: 'event.created', event: clone(rec) as never }));
      return clone(rec);
    },
    async update(name, id, patch) {
      if (PROTECTED.includes(name)) denyProtected(name, 'alterar');
      needWrite(name);
      const items = list(name), index = items.findIndex(x => x.id === id);
      const code = (patch as { accessCode?: string }).accessCode;
      if (name === 'companies' && code && state.collections.companies.some(c => c.id !== id && c.accessCode.toUpperCase() === code.toUpperCase())) {
        throw new ApiError('Este código já é usado por outra empresa. Escolha outro.', 409);
      }
      if (index < 0) throw new ApiError('Registro não encontrado.', 404);
      // Termos sensíveis da busca só mudam por search.setSensitive (com permissão e registro).
      if (name === 'companies' && 'search' in (patch as object)) delete (patch as { search?: unknown }).search;
      const before = items[index];
      items[index] = { ...items[index], ...patch, id };
      if (name === 'cameras') {
        const cam = withServer(items[index] as unknown as Camera);
        // A foto de referência é tirada quando a câmera é ativada.
        if ((before as unknown as Camera).status === 'draft' && cam.status !== 'draft' && !cam.referenceAt) cam.referenceAt = demoNow();
        retentionGate(cam, before as unknown as Camera);
        // Passo 9: câmera sem ajuste fino segue o endereço e a posição do ponto.
        if (cam.pointId && !state.collections.points.some(p => p.id === cam.pointId)) cam.pointId = null;
        syncFromPoint(cam);
        items[index] = cam as unknown as ItemOf<typeof name>;
      }
      recordChange(name, 'update', before as unknown as Record<string, unknown>, items[index] as unknown as Record<string, unknown>);
      save();
      return clone(items[index]);
    },
    async remove(name, id) {
      if (PROTECTED.includes(name)) denyProtected(name, 'apagar');
      needWrite(name);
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
      async update(patch) {
        if ('billingRates' in patch) {
          // Tabela de preços: só a equipe NUVMI muda, e a troca fica no registro de atividades.
          if ((session().user.tier ?? 'plataforma') !== 'plataforma') throw new ApiError('Só a equipe NUVMI muda a tabela de preços.', 403);
          record({ action: 'billing.rates', text: patch.billingRates ? 'Alterou a tabela de preços da cobrança' : 'Voltou a tabela de preços para a de exemplo', target: { id: 'billing-rates', name: 'Tabela de preços', kind: 'other' } });
        }
        state.settings = { ...state.settings, ...patch }; save(); return clone(state.settings);
      }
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
        if (conn.type === 'push') return { ok: true, message: 'Aguardando a câmera enviar. Configure nela o endereço e a chave abaixo.', server: chooseServer(c.companyId) ?? undefined };
        const h = hash(JSON.stringify(conn));
        const resolution = ['1920 × 1080', '2560 × 1440', '1280 × 720'][h % 3];
        return {
          ok: true, message: 'Conectada.', codec: h % 4 === 0 ? 'H.265' : 'H.264', resolution, fps: [25, 30, 15][h % 3],
          bitrateKbps: 1200 + (h % 2400), latencyMs: 40 + (h % 90), server: chooseServer(c.companyId) ?? undefined
        };
      },
      async health(cameraId): Promise<CameraHealth> {
        runChecks();
        const c = camera(cameraId);
        const nowIso = demoNow();
        // Disponibilidade e quedas vêm dos mesmos problemas do painel de saúde (manutenção não conta como falha).
        const problems = state.collections.cameraProblems.filter(p => p.cameraId === c.id);
        const uptime = lastDays(dayBr(nowIso), 30).map(day => {
          const from = new Date(`${day}T00:00:00-03:00`).toISOString();
          const end = Math.min(Date.parse(from) + 86_400_000, Date.parse(nowIso));
          return cameraAvailability(c.id, problems, state.collections.maintenances, from, new Date(end).toISOString(), { recording: false }).upPct;
        });
        const drops: CameraHealth['drops'] = problems.filter(p => p.check === 'no_signal').sort((x, y) => Date.parse(y.since) - Date.parse(x.since)).slice(0, 6)
          .map(p => ({ at: p.since, kind: 'lost' as const, minutes: p.until ? Math.round((Date.parse(p.until) - Date.parse(p.since)) / 60_000) : null }));
        const r = readingFor(c, nowIso);
        const algorithms = (c.algorithms ?? []).map(a => {
          if (!a.enabled) return { key: a.key, state: 'off' as const, lastCaptureAt: null };
          const ai = r.ai.find(x => x.key === a.key);
          const silent = c.status !== 'online' || !ai?.lastResultAt || Date.parse(nowIso) - Date.parse(ai.lastResultAt) > 30 * 60_000;
          return { key: a.key, state: silent ? 'silent' as const : 'receiving' as const, lastCaptureAt: ai?.lastResultAt ?? null };
        });
        const h = hash(c.id), sig = hash(JSON.stringify(c.connection));
        return {
          uptime, drops, algorithms,
          signal: { codec: sig % 4 === 0 ? 'H.265' : 'H.264', resolution: c.resolution || '1920 × 1080', fps: Math.round(25 * r.fpsRatio), bitrateKbps: 1800 + (sig % 900), latencyMs: 50 + (sig % 60), monthlyGb: Math.round((12 + (h % 140) / 10) * 10) / 10 },
          firewall: ['203.0.113.40', '203.0.113.41']
        };
      },
      async restartStream(cameraId) {
        const c = camera(cameraId);
        if (!myPermissions().includes('cameras.manage')) throw new ApiError('Você não tem permissão para reiniciar esta câmera.', 403);
        record({ action: 'camera.restart', text: `Reiniciou a transmissão da câmera ${c.name}`, target: { id: c.id, name: c.name, kind: 'camera' } });
        // Demonstração: queda simulada que "o reinício resolve" volta; a rede do local caída não.
        const o = state.readings[c.id];
        if (o && o.lastSeenAt !== undefined && o.fixable !== false) { delete o.lastSeenAt; delete o.dropsLastHour; runChecks(true); }
        save();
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
        if (classification === 'confirmed') eventHook(ev);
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
        if (rule) { const cam = state.collections.cameras.find(c => c.id === cameraId); fireHooks('regra.disparada', { companyId, cameraIds: [cameraId], data: { camera: cameraData(cam), regra: { id: rule.id, nome: rule.name, prioridade: severity }, ocorrenciaId: ev.id, imagem: imageLink(now) } }); }
        return clone(ev);
      }
    },
    map: {
      async cameras(bounds) {
        need('map.view', 'Você não tem permissão para ver o mapa.');
        const mine = myCameraIds();
        const nowIso = demoNow();
        const inside = (lat: number, lng: number) => lat <= bounds.north && lat >= bounds.south
          && (bounds.west <= bounds.east ? lng >= bounds.west && lng <= bounds.east : lng >= bounds.west || lng <= bounds.east);
        const valid = (c: Camera) => Number.isFinite(c.lat) && Number.isFinite(c.lng) && !(c.lat === 0 && c.lng === 0);
        return state.collections.cameras
          .filter(c => mine.has(c.id) && c.status !== 'draft' && valid(c) && inside(c.lat, c.lng))
          .map((c): MapCamera => {
            const point = c.pointId ? state.collections.points.find(p => p.id === c.pointId) : undefined;
            return {
              id: c.id, name: c.name, site: c.unit, address: addressLine(point?.address ?? c.address) || undefined,
              latitude: c.lat, longitude: c.lng,
              status: c.status === 'online' ? 'online' : c.status === 'error' ? 'degraded' : 'offline',
              lastHeartbeatAt: readingFor(c, nowIso).lastSeenAt, record: !!c.recording, retentionDays: c.retention,
              thumbnailPath: `scene:${c.scene}`, pontoId: c.pointId ?? null, pontoNome: point?.name ?? null, direcaoGraus: c.address?.heading ?? null
            };
          });
      }
    },
    organization: {
      async savePoint(input, id) {
        need('org.edit', 'Você não tem permissão para editar pontos.');
        const prev = id ? pointById(id) : null;
        const co = orgCompanyOf(prev?.companyId ?? input.companyId);
        const others = state.collections.points.filter(p => p.companyId === co.id);
        const address = cleanAddress(input.address);
        const problem = pointProblem({ name: input.name, address, lat: input.lat, lng: input.lng }, others, prev?.id, input.unitId ?? undefined);
        if (problem) throw new ApiError(problem[1], 400);
        if (input.unitId && !co.units.some(u => u.id === input.unitId)) throw new ApiError('Unidade não encontrada nesta empresa.', 400);
        if (input.regionId && !visibleOrg('regions').some(r => r.id === input.regionId)) throw new ApiError('Região não encontrada.', 400);
        const nowIso = demoNow();
        const fields = { unitId: input.unitId ?? null, name: input.name.trim(), address, lat: input.lat, lng: input.lng, photoUrl: input.photoUrl ?? null, note: (input.note ?? '').trim(),
          regionId: input.regionId ?? null, tags: [...new Set((input.tags ?? []).map(normalizeTag).filter(Boolean))] };
        let p: CameraPoint;
        if (prev) {
          const before = { ...prev, address: { ...prev.address } };
          Object.assign(prev, fields);
          p = prev;
          const changes = diffRecords('point', before, p, resolve);
          record({ action: 'org.point.update', text: `Alterou o ponto ${p.name}`, target: { id: p.id, name: p.name, kind: 'point' }, companyId: p.companyId, changes });
        } else {
          p = { id: newId('pt'), companyId: co.id, ...fields, createdAt: nowIso, createdByName: myName() };
          state.collections.points.push(p);
          record({ action: 'org.point.create', text: `Criou o ponto ${p.name}${p.address.street ? ` (${addressLine(p.address)})` : ''}`, target: { id: p.id, name: p.name, kind: 'point' }, companyId: p.companyId });
        }
        for (const cam of state.collections.cameras) if (cam.pointId === p.id) syncFromPoint(cam);
        syncRegions();
        save(); notify('points', 'regions', 'cameras', 'audit');
        return clone(p);
      },
      async removePoint(id) {
        need('org.edit', 'Você não tem permissão para editar pontos.');
        const p = pointById(id);
        if (state.collections.cameras.some(c => c.pointId === id)) throw new ApiError('Este ponto ainda tem câmeras. Mova as câmeras antes de apagar.', 409);
        state.collections.points = state.collections.points.filter(x => x.id !== id);
        syncRegions();
        record({ action: 'org.point.delete', text: `Apagou o ponto ${p.name}`, target: { id: p.id, name: p.name, kind: 'point' }, companyId: p.companyId });
        save(); notify('points', 'regions', 'audit');
      },
      async moveCameras(cameraIds, pointId) {
        need('org.edit', 'Você não tem permissão para mover câmeras.');
        if (!cameraIds.length) throw new ApiError('Escolha pelo menos uma câmera.', 400);
        const target = pointId ? pointById(pointId) : null;
        const cams = cameraIds.map(editableCamera);
        if (target && cams.some(c => c.companyId !== target.companyId)) throw new ApiError('A câmera e o ponto precisam ser da mesma empresa.', 400);
        const moved: Camera[] = [];
        for (const cam of cams) {
          if ((cam.pointId ?? null) === (target?.id ?? null)) continue;
          const from = pointName(cam.pointId);
          cam.pointId = target?.id ?? null;
          cam.fineTune = false;
          if (target) syncFromPoint(cam); else cam.point = '';
          record({ action: 'org.camera.move', text: moveText(cam.name, from, target?.name ?? null), target: { id: cam.id, name: cam.name, kind: 'camera' }, companyId: cam.companyId ?? null,
            changes: [{ field: 'Ponto', before: from ?? 'sem ponto', after: target?.name ?? 'sem ponto' }] });
          moved.push(cam);
        }
        save(); notify('cameras', 'points', 'audit');
        return clone(moved);
      },
      async tagCameras(cameraIds, add, remove) {
        need('org.edit', 'Você não tem permissão para mudar etiquetas.');
        const plus = [...new Set(add.map(normalizeTag).filter(Boolean))], minus = new Set(remove.map(normalizeTag));
        if (!plus.length && !minus.size) throw new ApiError('Escolha a etiqueta.', 400);
        const cams = cameraIds.map(editableCamera);
        for (const cam of cams) cam.tags = [...new Set([...(cam.tags ?? []).filter(t => !minus.has(t)), ...plus])];
        const what = [plus.length ? `+ ${plus.join(', ')}` : '', minus.size ? `− ${[...minus].join(', ')}` : ''].filter(Boolean).join(' · ');
        record({ action: 'org.tags', text: `Etiquetas em ${cams.length} ${cams.length === 1 ? 'câmera' : 'câmeras'} (${what})`, target: cams.length === 1 ? { id: cams[0].id, name: cams[0].name, kind: 'camera' } : undefined,
          companyId: cams[0]?.companyId ?? null });
        save(); notify('cameras', 'audit');
        return clone(cams);
      },
      async placeCamera(cameraId, placement) {
        if (!myPermissions().includes('org.edit') && !myPermissions().includes('cameras.manage')) throw new ApiError('Você não tem permissão para mudar a posição da câmera.', 403);
        const cam = editableCamera(cameraId);
        const before = { fineTune: !!cam.fineTune, lat: cam.lat, lng: cam.lng, heading: cam.address?.heading ?? null, sense: cam.sense ?? null };
        if (placement.heading != null && !(placement.heading >= 0 && placement.heading < 360)) throw new ApiError('A direção vai de 0 a 359 graus.', 400);
        cam.fineTune = placement.fineTune && !!cam.pointId;
        if (placement.fineTune || !cam.pointId) {
          if (placement.lat == null || placement.lng == null || !Number.isFinite(placement.lat) || !Number.isFinite(placement.lng)) throw new ApiError('Informe a posição da câmera.', 400);
          cam.lat = placement.lat; cam.lng = placement.lng;
        }
        cam.address = { ...cam.address, heading: placement.heading == null ? null : normalizeHeading(placement.heading) };
        cam.sense = placement.sense ?? null;
        syncFromPoint(cam);
        const changes: AuditChange[] = [];
        if (before.fineTune !== !!cam.fineTune) changes.push({ field: 'Ajuste fino', before: before.fineTune ? 'sim' : 'não', after: cam.fineTune ? 'sim' : 'não' });
        if (before.lat !== cam.lat || before.lng !== cam.lng) changes.push({ field: 'Posição', before: `${before.lat.toFixed(5)}, ${before.lng.toFixed(5)}`, after: `${cam.lat.toFixed(5)}, ${cam.lng.toFixed(5)}` });
        if (before.heading !== (cam.address.heading ?? null)) changes.push({ field: 'Direção', before: before.heading == null ? '—' : `${before.heading}°`, after: cam.address.heading == null ? '—' : `${cam.address.heading}°` });
        if (before.sense !== cam.sense) changes.push({ field: 'Sentido', before: before.sense ? senseLabels[before.sense] : '—', after: cam.sense ? senseLabels[cam.sense] : '—' });
        if (changes.length) record({ action: 'org.camera.place', text: `Ajustou a posição de ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, companyId: cam.companyId ?? null, changes });
        save(); notify('cameras', 'audit');
        return clone(cam);
      },
      async saveRegion(input, id) {
        need('regions.edit', 'Só o parceiro cria e muda regiões.');
        const u = me();
        if (u.tier !== 'plataforma' && u.tier !== 'revenda') throw new ApiError('Só o parceiro cria e muda regiões.', 403);
        const name = input.name.trim();
        if (name.length < 2) throw new ApiError('Dê um nome à região (ex.: Goiânia · Sul).', 400);
        const companies = orgCompanyIds();
        if (input.companyIds.some(c => !companies.has(c))) throw new ApiError('Empresa fora da sua carteira.', 403);
        const pts = input.pointIds.map(pointById);
        const prev = id ? state.collections.regions.find(r => r.id === id) : null;
        if (id && !prev) throw new ApiError('Região não encontrada.', 404);
        const resellerId = prev?.resellerId ?? (u.tier === 'revenda' ? u.resellerId ?? null : state.collections.companies.find(c => c.id === (input.companyIds[0] ?? pts[0]?.companyId))?.resellerId ?? null);
        if (state.collections.regions.some(r => r.id !== id && r.resellerId === resellerId && foldText(r.name) === foldText(name))) throw new ApiError('Já existe uma região com este nome.', 409);
        const r: Region = prev ?? { id: newId('rg'), resellerId, name, companyIds: [], pointIds: [], createdAt: demoNow() };
        r.name = name;
        r.companyIds = [...new Set([...input.companyIds, ...pts.map(p => p.companyId)])];
        for (const p of state.collections.points) if (p.regionId === r.id && !input.pointIds.includes(p.id)) p.regionId = null;
        for (const p of pts) p.regionId = r.id;
        if (!prev) state.collections.regions.push(r);
        syncRegions();
        for (const cam of state.collections.cameras) if (cam.pointId && input.pointIds.includes(cam.pointId)) syncFromPoint(cam);
        record({ action: prev ? 'org.region.update' : 'org.region.create', text: `${prev ? 'Alterou' : 'Criou'} a região ${r.name} (${r.pointIds.length} ${r.pointIds.length === 1 ? 'ponto' : 'pontos'})`, target: { id: r.id, name: r.name, kind: 'region' }, companyId: null });
        save(); notify('regions', 'points', 'cameras', 'audit');
        return clone(r);
      },
      async removeRegion(id) {
        need('regions.edit', 'Só o parceiro cria e muda regiões.');
        const r = visibleOrg('regions').find(x => x.id === id);
        if (!r) throw new ApiError('Região não encontrada.', 404);
        for (const p of state.collections.points) if (p.regionId === id) p.regionId = null;
        state.collections.regions = state.collections.regions.filter(x => x.id !== id);
        record({ action: 'org.region.delete', text: `Apagou a região ${r.name}`, target: { id: r.id, name: r.name, kind: 'region' }, companyId: null });
        save(); notify('regions', 'points', 'audit');
      },
      async lookupCep(cep) {
        const digits = cepDigits(cep);
        if (digits.length !== 8) throw new ApiError('O CEP tem 8 números.', 400);
        const found = knownAddresses().find(a => cepDigits(a.address.cep) === digits);
        // Na demonstração só os CEPs fictícios de exemplo respondem; o servidor real consulta o ViaCEP.
        return found ? clone({ ...found, address: { ...found.address, number: '' } }) : null;
      },
      async reverseGeocode(lat, lng) {
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new ApiError('Posição inválida.', 400);
        let best: GeoAddress | null = null, dist = Infinity;
        for (const a of knownAddresses()) {
          if (a.lat == null || a.lng == null) continue;
          const d = metersBetween(lat, lng, a.lat, a.lng);
          if (d < dist) { dist = d; best = a; }
        }
        if (best && dist <= 400) return clone({ address: { ...best.address }, lat, lng, approximate: dist > 40 });
        const city = lat < -16.76 ? 'Aparecida de Goiânia' : 'Goiânia';
        return { address: { ...EMPTY_ADDRESS, city, uf: 'GO' }, lat, lng, approximate: true };
      }
    },
    integrations: {
      async createWebhook(input) {
        need('integrations.edit', 'Você não tem permissão para criar webhooks.');
        const co = orgCompanyOf(input.companyId);
        checkHook(input, null);
        const nowIso = demoNow(), u = me(), id = newId('wh');
        const secret = newHookSecret();
        hookSecrets.set(id, secret);
        const h: CompanyWebhook = {
          id, companyId: co.id, name: input.name.trim(), active: true, pausedByFailure: false, events: [...input.events],
          filters: { pointIds: [...(input.filters?.pointIds ?? [])], cameraIds: [...(input.filters?.cameraIds ?? [])], listIds: [...(input.filters?.listIds ?? [])], categories: [...(input.filters?.categories ?? [])] },
          method: input.method, url: input.url.trim(), headers: storeHeaders(id, input.headers, null), format: input.format, template: input.format === 'template' ? input.template : null,
          preset: input.preset ?? null, secretEnd: secret.slice(-4), imagesAsLinks: input.imagesAsLinks !== false, includeFaces: !!input.includeFaces, failures: 0,
          lastDeliveryAt: null, lastStatus: null, createdById: u.id ?? OWNER_ID, createdByName: u.name, createdAt: nowIso, updatedAt: nowIso
        };
        state.collections.companyWebhooks.unshift(h);
        record({ action: 'integration.webhook.create', text: `Criou o webhook "${h.name}" (${hookSummary(h.events)})${h.includeFaces ? ' com dados de rosto' : ''}`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId });
        save(); notify('companyWebhooks', 'audit');
        return { webhook: clone(h), secret };
      },
      async updateWebhook(id, input) {
        need('integrations.edit', 'Você não tem permissão para mudar webhooks.');
        const h = hookById(id);
        const before = clone(h);
        const merged: WebhookInput = {
          name: input.name ?? h.name, events: input.events ?? h.events, filters: input.filters ?? h.filters, method: input.method ?? h.method, url: input.url ?? h.url,
          headers: input.headers ?? h.headers.map(x => ({ name: x.name, value: '', keep: true })), format: input.format ?? h.format, template: input.template !== undefined ? input.template : h.template,
          preset: input.preset !== undefined ? input.preset : h.preset, imagesAsLinks: input.imagesAsLinks ?? h.imagesAsLinks, includeFaces: input.includeFaces ?? h.includeFaces
        };
        checkHook(merged, h);
        Object.assign(h, { name: merged.name.trim(), events: [...merged.events], filters: clone(merged.filters), method: merged.method, url: merged.url.trim(),
          headers: storeHeaders(h.id, merged.headers, h), format: merged.format, template: merged.format === 'template' ? merged.template : null, preset: merged.preset,
          imagesAsLinks: merged.imagesAsLinks, includeFaces: merged.includeFaces, updatedAt: demoNow() });
        if (input.active === true && (!h.active || h.pausedByFailure)) { h.active = true; h.pausedByFailure = false; h.failures = 0; h.lastStatus = null; }
        if (input.active === false) h.active = false;
        const changes = diffRecords('webhook', { ...before, headers: before.headers.map(x => x.name) }, { ...h, headers: h.headers.map(x => x.name) }, resolve);
        const toggled = before.active !== h.active || before.pausedByFailure !== h.pausedByFailure;
        record({ action: 'integration.webhook.update', text: toggled ? `${h.active ? 'Ligou' : 'Desligou'} o webhook "${h.name}"` : `Alterou o webhook "${h.name}"`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId, changes });
        save(); notify('companyWebhooks', 'audit');
        return clone(h);
      },
      async removeWebhook(id) {
        need('integrations.edit', 'Você não tem permissão para apagar webhooks.');
        const h = hookById(id);
        state.collections.companyWebhooks = state.collections.companyWebhooks.filter(x => x.id !== id);
        state.collections.hookDeliveries = state.collections.hookDeliveries.filter(d => d.webhookId !== id);
        hookSecrets.delete(id);
        record({ action: 'integration.webhook.delete', text: `Apagou o webhook "${h.name}"`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId });
        save(); notify('companyWebhooks', 'hookDeliveries', 'audit');
      },
      async newSecret(id) {
        need('integrations.edit', 'Você não tem permissão para mudar webhooks.');
        const h = hookById(id);
        const secret = newHookSecret();
        hookSecrets.set(id, secret);
        h.secretEnd = secret.slice(-4); h.updatedAt = demoNow();
        record({ action: 'integration.webhook.secret', text: `Gerou novo segredo para o webhook "${h.name}" (o anterior deixou de valer)`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId });
        save(); notify('companyWebhooks', 'audit');
        return { webhook: clone(h), secret };
      },
      async sendSample({ webhookId, draft, event }) {
        need('integrations.edit', 'Você não tem permissão para testar webhooks.');
        const saved = webhookId ? hookById(webhookId) : null;
        let h: CompanyWebhook;
        if (saved) h = saved;
        else {
          if (!draft) throw new ApiError('Informe o webhook.', 400);
          const co = orgCompanyOf(draft.companyId);
          const url = hookUrlProblem(draft.url);
          if (url) throw new ApiError(url, 400);
          if (draft.format === 'template') { const t = templateProblem(draft.template); if (t) throw new ApiError(t, 400); }
          h = { id: '', companyId: co.id, name: draft.name, format: draft.format, template: draft.template, url: draft.url.trim(), includeFaces: !!draft.includeFaces, imagesAsLinks: draft.imagesAsLinks !== false } as CompanyWebhook;
        }
        const at = demoNow(), eventId = `evt_teste_${randomToken(10)}`;
        const data = sampleData(event, at, h.includeFaces && myPermissions().includes('integrations.faces'));
        if (!h.imagesAsLinks) delete data.imagem;
        const d = deliver(h, { event, eventId, body: hookBody(h, event, eventId, at, data), at, attempt: 1, kind: 'test' }, !!saved);
        if (!saved) d.signature = await signBody(newHookSecret(), d.body, at);
        record({ action: 'integration.webhook.test', text: `Enviou exemplo "${hookEventLabel(event)}" para ${saved ? `o webhook "${h.name}"` : 'um webhook ainda não salvo'} · resposta ${d.status ?? 'sem resposta'}`,
          target: saved ? { id: h.id, name: h.name, kind: 'webhook' } : undefined, companyId: h.companyId });
        save(); notify('hookDeliveries', 'audit');
        return clone(d);
      },
      async resend(deliveryId) {
        need('integrations.edit', 'Você não tem permissão para reenviar.');
        const old = state.collections.hookDeliveries.find(d => d.id === deliveryId);
        if (!old) throw new ApiError('Envio não encontrado.', 404);
        const h = hookById(old.webhookId);
        const tries = state.collections.hookDeliveries.filter(x => x.webhookId === h.id && x.eventId === old.eventId).reduce((m, x) => Math.max(m, x.attempt), 0);
        const d = deliver(h, { event: old.event, eventId: old.eventId, body: old.body, at: demoNow(), attempt: tries + 1, kind: 'resend' });
        old.nextRetryAt = null;
        record({ action: 'integration.webhook.resend', text: `Reenviou "${hookEventLabel(old.event)}" pelo webhook "${h.name}" · resposta ${d.status ?? 'sem resposta'}`, target: { id: h.id, name: h.name, kind: 'webhook' }, companyId: h.companyId });
        save(); notify('hookDeliveries', 'companyWebhooks', 'audit');
        return clone(d);
      },
      async createKey(input) {
        need('integrations.edit', 'Você não tem permissão para criar chaves.');
        const co = orgCompanyOf(input.companyId);
        const problem = apiKeyProblem(input);
        if (problem) throw new ApiError(problem[1], 400);
        if (input.days != null && ![30, 90, 365].includes(input.days)) throw new ApiError('Validade: 30, 90 ou 365 dias, ou sem validade.', 400);
        const token = newApiKey(), nowIso = demoNow();
        const key: ApiKey = { id: newId('ak'), companyId: co.id, name: input.name.trim(), prefix: token.slice(0, 13), end: token.slice(-4), scopes: [...new Set(input.scopes)],
          expiresAt: expiryIn(input.days), lastUse: null, revokedAt: null, createdAt: nowIso, createdByName: myName() };
        state.collections.apiKeys.unshift(key);
        record({ action: 'integration.key.create', text: `Criou a chave de API "${key.name}" (${key.scopes.map(s => apiScopes[s].label.toLowerCase()).join(', ')}; ${input.days ? `${input.days} dias` : 'sem validade'})`,
          target: { id: key.id, name: key.name, kind: 'apikey' }, companyId: key.companyId });
        save(); notify('apiKeys', 'audit');
        return { key: clone(key), token };
      },
      async revokeKey(id) {
        need('integrations.edit', 'Você não tem permissão para revogar chaves.');
        const k = keyById(id);
        if (k.revokedAt) throw new ApiError('Esta chave já foi revogada.', 409);
        k.revokedAt = demoNow();
        record({ action: 'integration.key.revoke', text: `Revogou a chave de API "${k.name}"`, target: { id: k.id, name: k.name, kind: 'apikey' }, companyId: k.companyId });
        save(); notify('apiKeys', 'audit');
        return clone(k);
      },
      async renewKey(id, days) {
        need('integrations.edit', 'Você não tem permissão para renovar chaves.');
        const k = keyById(id);
        if (days != null && ![30, 90, 365].includes(days)) throw new ApiError('Validade: 30, 90 ou 365 dias, ou sem validade.', 400);
        const token = newApiKey();
        Object.assign(k, { prefix: token.slice(0, 13), end: token.slice(-4), expiresAt: expiryIn(days), revokedAt: null, lastUse: null });
        record({ action: 'integration.key.renew', text: `Renovou a chave de API "${k.name}" (a anterior deixou de valer; ${days ? `${days} dias` : 'sem validade'})`, target: { id: k.id, name: k.name, kind: 'apikey' }, companyId: k.companyId });
        save(); notify('apiKeys', 'audit');
        return { key: clone(k), token };
      },
      async readNotice(id) {
        const n = visibleOrg('integrationNotices').find(x => x.id === id);
        if (!n) throw new ApiError('Aviso não encontrado.', 404);
        const real = state.collections.integrationNotices.find(x => x.id === id)!;
        if (!real.readBy.includes(me().id ?? '')) real.readBy.push(me().id ?? '');
        save(); notify('integrationNotices');
      },
      async simulateEvents(webhookId, count) {
        need('integrations.edit', 'Você não tem permissão para testar webhooks.');
        const h = hookById(webhookId);
        if (h.pausedByFailure || !h.active) throw new ApiError('O webhook está desligado.', 409);
        const out: HookDelivery[] = [];
        const event = h.events[0];
        for (let i = 0; i < Math.max(1, Math.min(count, 25)) && h.active; i++) {
          const at = demoNow(), eventId = `evt_${randomToken(16)}`;
          out.push(deliver(h, { event, eventId, body: hookBody(h, event, eventId, at, sampleData(event, at, h.includeFaces)), at, attempt: 1, kind: 'event' }));
        }
        save(); notify('companyWebhooks', 'hookDeliveries', 'integrationNotices');
        return clone(out);
      },
      async simulateKeyCall(keyId) {
        const k = keyById(keyId);
        const nowIso = demoNow();
        if (keyStatus(k, nowIso) !== 'active') throw new ApiError('Chave revogada ou vencida: a chamada foi recusada (401).', 401);
        k.lastUse = { at: nowIso, ip: '198.51.100.' + (20 + (hash(k.id) % 60)) };
        const integ: ActorLike = { id: `apikey:${k.id}`, name: `Integração: ${k.name}`, companyId: k.companyId, label: 'Chave de API' };
        record({ action: 'integration.call', text: `Consultou ${k.scopes.includes('cameras.read') ? 'a lista de câmeras' : k.scopes.includes('plates.read') ? 'leituras de placa' : k.scopes.includes('events.read') ? 'ocorrências' : 'a API'} (GET, 200)`,
          target: { id: k.id, name: k.name, kind: 'apikey' }, companyId: k.companyId, actor: integ, via: null, at: nowIso, origin: { ip: k.lastUse.ip, city: 'Goiânia', device: 'Integração (API)', app: 'web', sessionId: `key-${k.id}` } });
        save(); notify('apiKeys', 'audit');
        return clone(k);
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
          requester: { userId: user.id, name: user.name, organization: org, verified: !!user.publicSecurity || !!agencyForEmail(user.email), email: user.email ?? '', phone: user.phone ?? '' },
          companyId: company.id, cameraIds: [...draft.cameraIds], wants: [...draft.wants], period: draft.wants.some(w => w !== 'live') ? draft.period : null,
          permission: null, account: null, retention: null, reason: draft.reason.trim(), attachments: (draft.attachments ?? []).slice(0, 5), desiredHours: draft.desiredHours,
          status: 'pending', createdAt: now, expiresAt: expiryFrom(now, limitsFor(company.id).requestHours), seenAt: null, decision: null, revoked: null
        };
        state.collections.accessRequests.unshift(r); requestHook(r);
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
          companyId: user.companyId, cameraIds: [], wants: [], period: null, permission, account: null, retention: null, reason: reason.trim(), attachments: [], desiredHours: null,
          status: 'pending', createdAt: now, expiresAt: expiryFrom(now, limitsFor(user.companyId).requestHours), seenAt: null, decision: null, revoked: null
        };
        state.collections.accessRequests.unshift(r); requestHook(r);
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
          requester: { userId: null, name: draft.name.trim(), organization: company.name, verified: !!agencyForEmail(draft.email), email: draft.email.trim(), phone: draft.phone.trim() },
          companyId: company.id, cameraIds: [], wants: [], period: null, permission: null, account: { unitId: null, role: draft.role.trim() }, retention: null, reason: draft.reason.trim(),
          attachments: [], desiredHours: null, status: 'pending', createdAt: now, expiresAt: expiryFrom(now, Math.max(24, limitsFor(company.id).requestHours)), seenAt: null, decision: null, revoked: null
        };
        state.collections.accessRequests.unshift(r); requestHook(r);
        record({ action: 'request.create', text: `Pediu uma conta (${r.account!.role})`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: company.id,
          actor: { id: 'pub-' + r.id, name: r.requester.name, companyId: null, label: 'Pedido de conta' }, via: null, origin: { ip: '192.0.2.61', city: 'Goiânia', device: 'Navegador', app: 'web', sessionId: 'publico' } });
        save(); notify('accessRequests');
        return { number: r.number };
      },
      async markSeen(id) {
        const r = requestById(id);
        if (r.seenAt || !canDecide(r, decider(), state.collections.groups, state.collections.companies)) return;
        r.seenAt = demoNow();
        record({ action: 'request.seen', text: `Abriu o pedido ${r.number}`, target: { id: r.id, name: r.number, kind: 'request' }, companyId: r.companyId });
        save();
      },
      async decide(id, d) {
        const r = requestById(id);
        if (r.status !== 'pending') throw new ApiError('Este pedido não está mais aguardando resposta.', 409);
        if (!canDecide(r, decider(), state.collections.groups, state.collections.companies)) throw new ApiError('Você não pode decidir este pedido.', 403);
        const { user } = actorNow(), now = demoNow();
        const base = { byId: user.id, byName: user.name, at: now, note: d.note.trim(), granted: [] as AccessRequest['wants'], accessUntil: null as string | null, clipId: null as string | null, role: null as string | null, groupId: null as string | null };
        const target = { id: r.id, name: r.number, kind: 'request' as const };
        if (d.outcome === 'reject') {
          if (d.note.trim().length < 5) throw new ApiError('Escreva o motivo da recusa: quem pediu vai ver.', 400);
          r.status = 'rejected'; r.decision = { ...base, outcome: 'reject' };
          if (r.kind === 'retention') { const cam = state.collections.cameras.find(c => c.id === r.cameraIds[0]); if (cam) cam.retentionRequested = null; notify('cameras'); }
          record({ action: 'request.reject', text: `Recusou o pedido de ${requesterName(r)}`, target, companyId: r.companyId, reason: d.note.trim() });
        } else if (r.kind === 'retention') {
          const cam = state.collections.cameras.find(c => c.id === r.cameraIds[0]);
          if (!cam || !r.retention) throw new ApiError('Câmera não encontrada.', 404);
          const before = clone(cam);
          cam.retention = r.retention.days; cam.retentionRequested = null;
          r.status = 'approved'; r.decision = { ...base, outcome: 'access' };
          record({ action: 'request.approve', text: `Aprovou ${r.retention.days} dias de gravação para ${cam.name}`, target, companyId: r.companyId,
            reason: `O plano inclui ${r.retention.planDays} dias; o excedente entra na cobrança do parceiro.${d.note.trim() ? ` ${d.note.trim()}` : ''}`, changes: diffRecords('camera', before, cam, resolve) });
          notify('cameras');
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
        if (!canDecide(r, decider(), state.collections.groups, state.collections.companies)) throw new ApiError('Você não pode revogar este acesso.', 403);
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
    health: {
      async setMaintenance(cameraId, draft) {
        const cam = camera(cameraId), nowIso = demoNow();
        if (!canMaintain(cam)) throw new ApiError('Você não pode pôr esta câmera em manutenção.', 403);
        const problem = maintenanceProblem(draft, nowIso);
        if (problem) throw new ApiError(problem[1], 400);
        const { user } = actorNow();
        for (const m of state.collections.maintenances) if (m.cameraId === cam.id && !m.endedAt && Date.parse(m.until) > Date.parse(nowIso)) m.endedAt = nowIso;
        const m: Maintenance = { id: newId('mt'), cameraId: cam.id, companyId: cam.companyId ?? null, reason: draft.reason, note: draft.note.trim(), start: nowIso, until: draft.until, byId: user.id, byName: user.name, endedAt: null, overdueNotified: false };
        state.collections.maintenances.unshift(m);
        record({ action: 'health.maintenance.start', text: `Pôs a câmera ${cam.name} em manutenção até ${brShort(draft.until)}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, reason: `${maintenanceReasons[draft.reason]}${m.note ? ` · ${m.note}` : ''}` });
        save(); notify('maintenances', 'cameraProblems');
        return clone(m);
      },
      async endMaintenance(id) {
        const m = state.collections.maintenances.find(x => x.id === id);
        if (!m) throw new ApiError('Manutenção não encontrada.', 404);
        const cam = camera(m.cameraId);
        if (!canMaintain(cam)) throw new ApiError('Você não pode tirar esta câmera da manutenção.', 403);
        if (m.endedAt) return;
        m.endedAt = demoNow();
        record({ action: 'health.maintenance.end', text: `Tirou a câmera ${cam.name} da manutenção`, target: { id: cam.id, name: cam.name, kind: 'camera' } });
        runChecks(true); save(); notify('maintenances', 'cameraProblems');
      },
      async openTicket(draft) {
        const u = me(), nowIso = demoNow();
        const cams = draft.cameraIds.map(camera);
        if (!cams.length) throw new ApiError('Escolha a câmera.', 400);
        if (!(u.tier === 'plataforma' || (myPermissions().includes('health.tickets') && cams.every(c => healthCameraIds().has(c.id))) || cams.every(canMaintain))) throw new ApiError('Você não pode abrir chamado para esta câmera.', 403);
        const company = state.collections.companies.find(c => c.id === cams[0].companyId);
        let assignee: Ticket['assignee'] | null = null;
        if (draft.assignee.kind === 'partner') { const r = state.collections.resellers.find(x => x.id === draft.assignee.id); if (r) assignee = { kind: 'partner', id: r.id, name: r.name }; }
        else { const t = state.collections.users.find(x => x.id === draft.assignee.id); if (t) assignee = { kind: 'tech', id: t.id, name: t.name }; }
        if (!assignee) throw new ApiError('Escolha para quem vai o chamado.', 400);
        const problems = state.collections.cameraProblems.filter(p => draft.problemIds.includes(p.id));
        const first = problems.reduce<CameraProblem | null>((a, p) => (!a || Date.parse(p.since) < Date.parse(a.since) ? p : a), null);
        const { user } = actorNow();
        const title = cams.length > 1 ? `${first?.check === 'no_signal' ? 'Rede do local caiu' : checkCatalog[first?.check ?? 'no_signal'].short} · ${company?.name ?? ''}`
          : `${first ? checkCatalog[first.check].short : 'Manutenção'} · ${cams[0].name}`;
        const t: Ticket = {
          id: newId('tk'), number: nextTicketNumber(state.collections.tickets), companyId: cams[0].companyId ?? null, cameraIds: cams.map(c => c.id), problemIds: problems.map(p => p.id), title, assignee,
          status: 'open', lastGoodAt: first ? new Date(Date.parse(first.since) - 60_000).toISOString() : null, openedAt: nowIso, openedById: user.id, openedByName: user.name, resolvedAt: null,
          notes: [{ at: nowIso, byName: user.name, text: draft.note.trim() || `${first ? `${checkCatalog[first.check].label} desde ${brShort(first.since)}. ${first.detail}.` : 'Chamado aberto.'}`, status: 'open' }]
        };
        for (const p of problems) p.ticketId = t.id;
        state.collections.tickets.unshift(t);
        record({ action: 'health.ticket.open', text: `Abriu o chamado #${t.number} para ${assignee.name}`, target: { id: t.id, name: `#${t.number}`, kind: 'ticket' }, companyId: t.companyId, reason: title });
        save(); notify('tickets', 'cameraProblems');
        return clone(t);
      },
      async updateTicket(id, patch) {
        const t = state.collections.tickets.find(x => x.id === id);
        if (!t) throw new ApiError('Chamado não encontrado.', 404);
        const u = me(), nowIso = demoNow();
        const allowed = u.tier === 'plataforma' || ticketIsMine(t, u) || (myPermissions().includes('health.tickets') && t.cameraIds.some(cid => healthCameraIds().has(cid)));
        if (!allowed) throw new ApiError('Você não pode atualizar este chamado.', 403);
        if (t.status === 'resolved') throw new ApiError('Este chamado já foi resolvido.', 409);
        const { user } = actorNow();
        let status = patch.status ?? null;
        let text = (patch.note ?? '').trim();
        if (status === 'resolved') {
          status = resolveOutcome(t, state.collections.cameraProblems);
          if (status === 'verifying') text = `${text ? text + ' ' : ''}A verificação ainda não passou: o chamado fecha sozinho quando a câmera voltar ao normal.`;
        }
        if (!status && !text) throw new ApiError('Escreva uma observação ou mude a situação.', 400);
        if (status) { t.status = status; if (status === 'resolved') t.resolvedAt = nowIso; }
        t.notes.push({ at: nowIso, byName: user.name, text: text || ticketStatusLabels[t.status], status });
        record({ action: 'health.ticket.update', text: `Atualizou o chamado #${t.number}: ${ticketStatusLabels[t.status].toLowerCase()}`, target: { id: t.id, name: `#${t.number}`, kind: 'ticket' }, companyId: t.companyId, reason: text });
        save(); notify('tickets');
        return clone(t);
      },
      async setCheck(cameraId, check, enabled, reason) {
        const cam = camera(cameraId), u = me();
        if (!(u.tier === 'plataforma' || (myPermissions().includes('health.checks') && u.role === 'admin' && healthCameraIds().has(cam.id)))) throw new ApiError('Só o administrador pode desligar verificações.', 403);
        const { user } = actorNow();
        const label = checkCatalog[check].label;
        if (!enabled) {
          if (reason.trim().length < 5) throw new ApiError('Explique por que desligar (fica no registro de atividades).', 400);
          cam.checksOff = [...(cam.checksOff ?? []).filter(x => x.check !== check), { check, reason: reason.trim(), byId: user.id, byName: user.name, at: demoNow() }];
          record({ action: 'health.check.off', text: `Desligou a verificação "${label}" da câmera ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, reason: reason.trim() });
        } else {
          cam.checksOff = (cam.checksOff ?? []).filter(x => x.check !== check);
          record({ action: 'health.check.on', text: `Religou a verificação "${label}" da câmera ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, reason: reason.trim() });
        }
        runChecks(true); save(); notify('cameras', 'cameraProblems');
      },
      async useAsReference(cameraId) {
        const cam = camera(cameraId);
        if (!(myPermissions().includes('cameras.manage') || canMaintain(cam))) throw new ApiError('Você não pode trocar a foto de referência.', 403);
        cam.referenceAt = demoNow();
        const o = state.readings[cam.id] ?? (state.readings[cam.id] = {});
        o.sceneDiffPct = 0; o.sceneSince = null;
        record({ action: 'health.reference', text: `Usou a cena atual como referência da câmera ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' } });
        runChecks(true); save(); notify('cameras', 'cameraProblems');
      },
      async restartCamera(cameraId) {
        const cam = camera(cameraId);
        if (!(myPermissions().includes('cameras.manage') || canMaintain(cam))) throw new ApiError('Você não pode reiniciar esta câmera.', 403);
        if (cam.connection.type !== 'onvif') throw new ApiError('Esta câmera não aceita reinício remoto. Use "Reiniciar stream" ou peça ao técnico.', 400);
        record({ action: 'health.camera.restart', text: `Reiniciou a câmera ${cam.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' } });
        const o = state.readings[cam.id];
        if (o && o.fixable !== false) { delete o.lastSeenAt; delete o.dropsLastHour; delete o.clockSkewSec; delete o.fpsRatio; delete o.lowFpsSince; runChecks(true); }
        save();
      },
      async report(month, unitKeys) {
        need('health.report', 'Você não tem permissão para gerar o relatório de disponibilidade.');
        if (!/^\d{4}-\d\d$/.test(month)) throw new ApiError('Escolha o mês.', 400);
        if (!unitKeys.length) throw new ApiError('Escolha pelo menos uma unidade.', 400);
        runChecks();
        const ids = healthCameraIds();
        const keys = new Set(unitKeys);
        const cams = state.collections.cameras.filter(c => ids.has(c.id) && keys.has(`${c.companyId ?? ''}|${c.unitId ?? ''}`));
        const nowIso = demoNow();
        const data = availabilityReport(month, cams, state.collections.companies, state.collections.cameraProblems, state.collections.maintenances, nowIso);
        const { user } = actorNow();
        const [y, m] = month.split('-');
        record({ action: 'health.report', text: `Gerou o relatório de disponibilidade de ${m}/${y} (${data.units.length} ${data.units.length === 1 ? 'unidade' : 'unidades'})`, rows: cams.length,
          companyId: cams[0]?.companyId ?? null, reason: data.units.map(u => `${u.companyName} · ${u.unit}`).join('; ') });
        save();
        return clone({ month, from: data.from, to: data.to, generatedAt: nowIso, generatedBy: user.name, units: data.units });
      },
      async serverCameras(serverId) {
        const server = (visibleHealth('videoServers') as VideoServerInfo[]).find(s => s.id === serverId);
        if (!server) throw new ApiError('Servidor não encontrado.', 404);
        runChecks();
        const nowIso = demoNow();
        return state.collections.cameras.filter(c => c.videoServer?.id === serverId && c.status !== 'draft').map(c => {
          const open = state.collections.cameraProblems.filter(p => p.cameraId === c.id && !p.until).sort((a, b) => ({ critical: 0, warning: 1, info: 2 })[a.severity] - ({ critical: 0, warning: 1, info: 2 })[b.severity]);
          const days = recordedDays(c, state.collections.cameraProblems, c.id, nowIso);
          const recording = c.recordingConfig?.mode !== 'off' && !open.some(p => p.check === 'no_signal' || p.check === 'not_recording');
          return {
            cameraId: c.id, name: c.name, companyName: companyName(c.companyId), status: c.status, problem: open[0] ? checkCatalog[open[0].check].short : '',
            retention: c.retention, recordedDays: days, oldestAt: days ? new Date(Date.parse(nowIso) - days * 86_400_000).toISOString() : null,
            gbDay: recording ? Math.round((server.medianGbDay * (0.8 + (hash(c.id) % 40) / 100)) * 10) / 10 : 0
          };
        });
      },
      async moveCamera(cameraId, serverId) {
        if (me().tier !== 'plataforma') throw new ApiError('Só a equipe NUVMI muda câmeras de servidor.', 403);
        const cam = camera(cameraId);
        const target = state.collections.videoServers.find(s => s.id === serverId);
        if (!target) throw new ApiError('Servidor não encontrado.', 404);
        if (cam.videoServer?.id === serverId) return;
        if (isStale(liveServer(target), demoNow())) throw new ApiError(`${target.name} está sem dados. Escolha outro servidor.`, 409);
        if (serverCameraCount(target, state.collections.cameras) >= target.cameraLimit) throw new ApiError(`${target.name} está no limite de câmeras.`, 409);
        const from = cam.videoServer?.name ?? 'nenhum';
        cam.videoServer = serverRef(target);
        record({ action: 'server.move', text: `Moveu a câmera ${cam.name} de ${from} para ${target.name}`, target: { id: cam.id, name: cam.name, kind: 'camera' }, reason: 'A gravação antiga continua disponível no servidor anterior até vencer.' });
        save(); notify('cameras', 'videoServers');
      },
      async simulate(kind, targetId) {
        const nowIso = demoNow(), now = Date.parse(nowIso);
        const ago = (min: number) => new Date(now - min * 60_000).toISOString();
        if (kind === 'server_silent' || kind === 'server_back') {
          const srv = state.collections.videoServers.find(s => s.id === targetId);
          if (!srv) throw new ApiError('Servidor não encontrado.', 404);
          if (kind === 'server_silent') { srv.lastDataAt = ago(3); if (!state.silentServers.includes(srv.id)) state.silentServers.push(srv.id); }
          else state.silentServers = state.silentServers.filter(id => id !== srv.id);
          save(); notify('videoServers');
          return;
        }
        const cam = camera(targetId);
        const o = state.readings[cam.id] ?? (state.readings[cam.id] = {});
        switch (kind) {
          case 'cover': o.darkPct = 95; o.darkSince = nowIso; o.night = false; break;
          case 'rotate': o.sceneDiffPct = 40; o.sceneSince = nowIso; break;
          case 'stop_recording': o.lastFileAt = ago(3); break;
          case 'no_signal': o.lastSeenAt = ago(2); o.fixable = true; break;
          case 'site_down':
            for (const c of state.collections.cameras.filter(x => x.companyId === cam.companyId && x.status !== 'draft')) {
              const r = state.readings[c.id] ?? (state.readings[c.id] = {});
              r.lastSeenAt = ago(2); r.fixable = false;
            }
            break;
          case 'recover': {
            const same = o.fixable === false && state.collections.cameras.filter(x => x.companyId === cam.companyId).filter(x => state.readings[x.id]?.fixable === false);
            for (const c of same || [cam]) delete state.readings[c.id];
            break;
          }
        }
        runChecks(true); save();
      }
    },
    watch: {
      async create(draft) {
        checkWatchDraft(draft);
        const company = watchCompany(draft);
        const u = me(), nowIso = demoNow();
        const e: WatchEntry = {
          id: newId('wl'), companyId: company.id, number: nextWatchNumber(Number(DEMO_DATE.slice(0, 4)), state.collections.watchEntries, company.id),
          ...cleanDraft(draft), origin: null, status: 'active', createdById: u.id ?? OWNER_ID, createdByName: u.name, createdAt: nowIso, updatedAt: nowIso,
          reminders: { week: false, day: false }, closedAt: null, closedReason: ''
        };
        state.collections.watchEntries.unshift(e);
        record({ action: e.kind === 'person' ? 'watch.person.create' : 'watch.create', text: `Criou o alerta ${e.number} (${watchKindLabels[e.kind].toLowerCase()}: ${e.kind === 'person' ? e.person?.reference : targetText(e)})`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, reason: e.reason });
        runWatch(true); save(); notify('watchEntries');
        return clone(visibleWatch('watchEntries').find(x => x.id === e.id) ?? e);
      },
      async update(id, draft) {
        const e = watchEntry(id);
        if (!canEditEntry(watchActor(), e, state.collections.groups)) throw new ApiError(e.origin ? `Este alerta foi enviado por ${e.origin.name}: só quem enviou edita.` : 'Você não pode editar este alerta.', 403);
        if (e.status === 'expired' || e.status === 'closed') throw new ApiError('Alerta vencido ou encerrado: renove ou crie outro.', 409);
        checkWatchDraft({ ...draft, kind: e.kind });
        const before = JSON.stringify({ ...e, person: e.person ? { ...e.person, photos: e.person.photos.length } : null });
        Object.assign(e, cleanDraft({ ...draft, kind: e.kind }, e), { updatedAt: demoNow(), reminders: { week: false, day: false } });
        record({ action: e.kind === 'person' ? 'watch.person.update' : 'watch.update', text: `Alterou o alerta ${e.number}`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, reason: e.reason,
          changes: before === JSON.stringify(e) ? [] : [{ field: 'Cadastro', key: 'entry', before: 'versão anterior', after: 'versão nova' }] });
        runWatch(true); save(); notify('watchEntries');
        return clone(visibleWatch('watchEntries').find(x => x.id === e.id) ?? e);
      },
      async renew(id, validUntil, reason) {
        const e = watchEntry(id);
        if (!canEditEntry(watchActor(), e, state.collections.groups)) throw new ApiError('Você não pode renovar este alerta.', 403);
        if (e.status === 'closed') throw new ApiError('Alerta encerrado não pode ser renovado.', 409);
        if (e.kind === 'person' && e.person?.photosDeletedAt) throw new ApiError('As fotos desta pessoa já foram apagadas. Cadastre de novo.', 409);
        if (reason.trim().length < 5) throw new ApiError('Para renovar, escreva o motivo de novo.', 400);
        const nowIso = demoNow();
        if (Date.parse(validUntil) <= Date.parse(nowIso)) throw new ApiError('A validade precisa ser no futuro.', 400);
        if (daysLeft(validUntil, nowIso) > maxDaysFor(e.kind) + 1) throw new ApiError(e.kind === 'person' ? 'Pessoa: no máximo 90 dias.' : 'No máximo 1 ano.', 400);
        const old = e.validUntil;
        Object.assign(e, { validUntil, reason: reason.trim(), status: 'active', updatedAt: nowIso, reminders: { week: false, day: false } });
        record({ action: 'watch.renew', text: `Renovou o alerta ${e.number} até ${brShort(validUntil).slice(0, 5)}`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, reason: e.reason,
          changes: [{ field: 'Validade', key: 'validUntil', before: brShort(old), after: brShort(validUntil) }] });
        save(); notify('watchEntries');
        return clone(visibleWatch('watchEntries').find(x => x.id === e.id) ?? e);
      },
      async setStatus(id, status, reason) {
        const e = watchEntry(id);
        if (!canEditEntry(watchActor(), e, state.collections.groups)) throw new ApiError('Você não pode mudar este alerta.', 403);
        const nowIso = demoNow();
        if (watchStatusNow(e, nowIso) === 'expired' && status !== 'closed') throw new ApiError('Alerta vencido: use "Renovar".', 409);
        if (e.status === 'closed') throw new ApiError('Este alerta já foi encerrado.', 409);
        if (status === 'closed' && reason.trim().length < 3) throw new ApiError('Diga por que o alerta foi encerrado.', 400);
        e.status = status; e.updatedAt = nowIso;
        if (status === 'closed') { e.closedAt = nowIso; e.closedReason = reason.trim(); }
        record({ action: status === 'closed' ? 'watch.close' : status === 'paused' ? 'watch.pause' : 'watch.resume', text: `${status === 'closed' ? 'Encerrou' : status === 'paused' ? 'Pausou' : 'Reativou'} o alerta ${e.number}`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, reason });
        runWatch(true); save(); notify('watchEntries');
        return clone(visibleWatch('watchEntries').find(x => x.id === e.id) ?? e);
      },
      async importPlates(rows) {
        const u = watchActor();
        if (!isCompanyAdmin(u)) throw new ApiError('Só o administrador importa planilha.', 403);
        const company = state.collections.companies.find(c => c.id === (u.tier === 'plataforma' ? me().companyId ?? state.collections.companies[0].id : u.companyId));
        if (!company) throw new ApiError('Empresa não encontrada.', 400);
        const nowIso = demoNow(), numbers: string[] = [];
        for (const r of rows) {
          const draft: WatchInput = { kind: 'plate', category: r.category, categoryNote: '', priority: r.priority, reason: r.reason, basis: '', attachments: [], plate: { text: r.plate, format: plateFormat(r.plate) ?? 'mercosul', exactOnly: false },
            features: null, behavior: null, person: null, where: { unitIds: [], cameraIds: [], windows: [] }, notify: { groupIds: [], userIds: [], central: false, clip: true }, share: 'company', validUntil: r.validUntil };
          const problem = watchProblem(draft as unknown as WatchDraft, nowIso);
          if (problem) throw new ApiError(`Placa ${r.plate}: ${problem[1]}`, 400);
          const e: WatchEntry = { id: newId('wl'), companyId: company.id, number: nextWatchNumber(Number(DEMO_DATE.slice(0, 4)), state.collections.watchEntries, company.id), ...cleanDraft(draft), origin: null, status: 'active',
            createdById: me().id ?? OWNER_ID, createdByName: me().name, createdAt: nowIso, updatedAt: nowIso, reminders: { week: false, day: false }, closedAt: null, closedReason: '' };
          state.collections.watchEntries.unshift(e); numbers.push(e.number);
        }
        record({ action: 'watch.import', text: `Importou ${numbers.length} ${numbers.length === 1 ? 'alerta' : 'alertas'} de placa pela planilha`, target: { id: company.id, name: company.name, kind: 'company' }, companyId: company.id, rows: numbers.length });
        runWatch(true); save(); notify('watchEntries');
        return { created: numbers.length, numbers };
      },
      async checkPhoto(src) {
        await new Promise(r => setTimeout(r, 300));
        // Demonstração: as figuras "face:ruim" e "face:lado" simulam foto tremida e rosto de lado. O servidor real usa o detector de rostos.
        return { face: !src.includes('vazio'), frontal: !src.includes('lado'), sharp: !src.includes('ruim') };
      },
      async photos(id) {
        const e = watchEntry(id);
        const u = watchActor();
        if (!canPeople(u) || !visibleEntries(u, [e], state.collections.groups).length) throw new ApiError('Você não tem permissão para ver as fotos de pessoas de interesse.', 403);
        if (!e.person) return [];
        record({ action: 'watch.photos.view', text: `Viu as fotos de ${e.person.reference} (${e.number})`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId });
        save();
        return clone(e.person.photos);
      },
      async hitView(hitId) {
        runWatch();
        const hit = (visibleWatch('watchHits') as WatchHit[]).find(h => h.id === hitId);
        if (!hit) throw new ApiError('Alerta não encontrado ou sem acesso.', 404);
        const e = watchEntry(hit.entryId);
        const cams = myCameraIds();
        const plate = hit.read?.text ?? '';
        return clone({
          hit,
          entry: { id: e.id, number: e.number, kind: e.kind, category: e.category, categoryNote: e.categoryNote, priority: e.priority, reason: e.reason, basis: e.basis, validUntil: e.validUntil,
            status: watchStatusNow(e, demoNow()), plate: e.plate, features: e.features, behavior: e.behavior, origin: e.origin, notify: e.notify, share: e.share, createdByName: e.createdByName,
            target: e.kind === 'person' ? e.person?.reference ?? '' : targetText(e), person: e.person ? { reference: e.person.reference, name: e.person.name } : null },
          // Só para a comparação lado a lado; a galeria continua fechada para quem não tem a permissão.
          photo: hit.match === 'face' ? e.person?.photos[0]?.src ?? null : null,
          trail: plate ? trail(state.collections.plateReads, plate, cams, demoNow()) : [],
          canAnswer: canAnswerHit(hit) && hit.status !== 'confirmed' && hit.status !== 'dismissed',
          canEdit: canEditEntry(watchActor(), e, state.collections.groups)
        });
      },
      async answerHit(hitId, answer) {
        const hit = state.collections.watchHits.find(h => h.id === hitId);
        if (!hit) throw new ApiError('Alerta não encontrado.', 404);
        if (!canAnswerHit(hit)) throw new ApiError('Você não pode conferir este alerta.', 403);
        if (hit.status === 'confirmed' || hit.status === 'dismissed') throw new ApiError('Este alerta já foi conferido.', 409);
        if (answer.status === 'dismissed' && !answer.reason) throw new ApiError('Diga por que não é.', 400);
        const e = watchEntry(hit.entryId);
        const ev = state.collections.events.find(x => x.id === hit.eventId);
        const nowIso = demoNow(), u = me();
        hit.status = answer.status;
        hit.answer = { byId: u.id ?? OWNER_ID, byName: u.name, at: nowIso, reason: answer.reason ?? null, note: (answer.note ?? '').trim() };
        const person = e.kind === 'person';
        let label = '';
        if (answer.status === 'confirmed') {
          // Faz o que o alerta pediu: central, corte (30 s antes e depois) e aviso aos grupos.
          const notified = state.collections.groups.filter(g => e.notify.groupIds.includes(g.id)).map(g => g.name)
            .concat(state.collections.users.filter(x => e.notify.userIds.includes(x.id)).map(x => x.name));
          let clipId: string | null = null;
          if (e.notify.clip) {
            try {
              const limits = clipLimits(companyPlan(e.companyId));
              const clip = makeClip({ cameraIds: [hit.cameraId], name: `${e.number} · ${person ? e.person?.reference : hit.read?.text ?? ''}`, start: new Date(Date.parse(hit.at) - 30_000).toISOString(), end: new Date(Date.parse(hit.at) + 30_000).toISOString(),
                speed: 'normal', eventId: hit.eventId, options: { timestamp: true, watermark: true }, validityDays: limits.validities[0] ?? null });
              clipId = clip.id;
            } catch { clipId = null; }
          }
          const link = state.collections.companies.find(c => c.id === e.companyId)?.monitoring;
          const central = e.notify.central && !!link;
          if (ev && central && link) ev.dispatch = { ...dispatchOnCreate(link.centralId, false, nowIso) };
          hit.actions = { central, clipId, notified };
          if (ev) { ev.status = 'resolved'; ev.classification = 'confirmed'; eventHook(ev); }
          label = person ? 'É a pessoa' : 'É o veículo';
        } else if (answer.status === 'dismissed') {
          if (ev) { ev.status = 'resolved'; ev.classification = 'false_positive'; ev.falseReason = 'Outro'; }
          label = `Não é (${dismissReasons[answer.reason!]})`;
        } else {
          if (ev) ev.status = 'reviewing';
          label = 'Não sei';
        }
        if (ev) {
          if (hit.answer.note) ev.note = hit.answer.note;
          ev.history = [...(ev.history ?? []), { label: 'Conferido', date: nowIso, text: `${label} — ${u.name}.` }];
          listeners.forEach(fn => fn({ type: 'event.updated', event: clone(ev) }));
        }
        record({ action: 'watch.hit.answer', text: `Conferiu o alerta ${e.number}: ${label}`, target: { id: hit.eventId, name: ev?.title ?? e.number, kind: 'event' }, companyId: e.companyId, reason: hit.answer.note });
        const suggestClose = (answer.status === 'dismissed' && answer.reason === 'recovered') || (person && answer.status === 'confirmed' && e.category === 'missing');
        if (answer.closeEntry && suggestClose && canEditEntry(watchActor(), e, state.collections.groups) && e.status !== 'closed') {
          e.status = 'closed'; e.closedAt = nowIso; e.closedReason = person ? 'Pessoa localizada' : 'Veículo já recuperado'; e.updatedAt = nowIso;
          record({ action: 'watch.close', text: `Encerrou o alerta ${e.number} (${e.closedReason})`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, reason: e.closedReason });
          runWatch(true);
        }
        save(); notify('watchHits', 'watchEntries', 'events', 'clips');
        return { hit: clone(hit), suggestClose: suggestClose && e.status !== 'closed' };
      },
      async answerClone(cloneId, answer) {
        const u = watchActor();
        if (!canClones(u)) throw new ApiError('Você não pode avaliar possíveis clones.', 403);
        const pc = state.collections.plateClones.find(x => x.id === cloneId && (u.tier === 'plataforma' || x.companyId === u.companyId));
        if (!pc) throw new ApiError('Possível clone não encontrado.', 404);
        if (pc.status === 'clone' || pc.status === 'not') throw new ApiError('Este par já foi avaliado.', 409);
        if (answer.status === 'not' && answer.note.trim().length < 3) throw new ApiError('Diga por que não é clone (ex.: erro de leitura).', 400);
        const nowIso = demoNow(), entryIds: string[] = [];
        if (answer.status === 'clone') {
          const e: WatchEntry = {
            id: newId('wl'), companyId: pc.companyId, number: nextWatchNumber(Number(DEMO_DATE.slice(0, 4)), state.collections.watchEntries, pc.companyId), kind: 'plate', category: 'cloned', categoryNote: '', priority: 'critical',
            reason: `Possível clone confirmado: ${pc.a.place} (${clockBr(pc.a.at)}) × ${pc.b.place} (${clockBr(pc.b.at)}), ${pc.distanceKm} km em ${pc.minutes} min.${answer.note.trim() ? ' ' + answer.note.trim() : ''}`,
            basis: '', attachments: [], plate: { text: pc.plate, format: plateFormat(pc.plate) ?? 'mercosul', exactOnly: false }, features: null, behavior: null, person: null,
            where: { unitIds: [], cameraIds: [], windows: [] }, notify: { groupIds: [], userIds: [], central: false, clip: true }, share: 'company', origin: null,
            validUntil: validUntilIn(DEFAULT_VALID_DAYS, nowIso), status: 'active', createdById: me().id ?? OWNER_ID, createdByName: me().name, createdAt: nowIso, updatedAt: nowIso,
            reminders: { week: false, day: false }, closedAt: null, closedReason: ''
          };
          state.collections.watchEntries.unshift(e); entryIds.push(e.id);
          record({ action: 'watch.create', text: `Criou o alerta ${e.number} (clonado ou adulterado: ${pc.plate})`, target: { id: e.id, name: e.number, kind: 'watch' }, companyId: e.companyId, reason: e.reason });
        }
        pc.status = answer.status;
        pc.answer = { byId: u.id, byName: me().name, at: nowIso, note: answer.note.trim(), entryIds };
        record({ action: 'watch.clone.answer', text: `Avaliou o possível clone ${pc.plate}: ${answer.status === 'clone' ? 'é clone' : answer.status === 'not' ? 'não é' : 'não sei'}`, target: { id: pc.id, name: pc.plate, kind: 'other' }, companyId: pc.companyId, reason: answer.note });
        save(); notify('plateClones', 'watchEntries');
        return clone(pc);
      },
      async simulateRead(input) {
        const plate = normalizePlate(input.plate);
        if (!plateFormat(plate)) throw new ApiError('Placa inválida.', 400);
        const nowIso = demoNow();
        const when = input.at ?? nowIso;
        const vehicle = input.vehicle ?? { model: 'Onix', color: 'Prata', type: 'Carro' };
        if (!input.cameraId) {
          if (!input.remote) throw new ApiError('Escolha a câmera.', 400);
          const read: PlateRead = { id: newId('pr'), cameraId: '', companyId: '', at: when, plate, confidence: 95, vehicle };
          remotePlaces.set(read.id, input.remote);
          // A leitura remota vale para as empresas que já viram esta placa.
          const seenBy = state.collections.plateReads.find(r => r.plate === plate);
          read.companyId = seenBy?.companyId ?? me().companyId ?? '';
          const { clone: pc } = processRead(read, true);
          save(); notify('plateClones');
          return clone({ hits: [], clone: pc, read });
        }
        const cam = camera(input.cameraId);
        const read: PlateRead = { id: newId('pr'), cameraId: cam.id, companyId: cam.companyId ?? '', at: when, plate, confidence: 96, vehicle };
        state.collections.plateReads.unshift(read);
        runWatch(true);
        const { hits, clone: pc } = processRead(read);
        save(); notify('watchHits', 'plateReads', 'plateClones', 'events');
        return clone({ hits, clone: pc, read });
      },
      async simulateFace(entryId, cameraId, similarity = 0.87) {
        const e = watchEntry(entryId);
        if (e.kind !== 'person' || watchStatusNow(e, demoNow()) !== 'active') throw new ApiError('Escolha uma pessoa de interesse ativa.', 400);
        const cam = camera(cameraId);
        if (cam.companyId !== e.companyId) throw new ApiError('A câmera precisa ser da mesma empresa do alerta.', 400);
        const hit = createHit(e, null, { cameraId, similarity });
        save(); notify('watchHits', 'events');
        return clone(hit);
      }
    },
    reports: {
      async context(companyId) {
        const co = reportCompany(companyId);
        const u = me();
        const cams = visiblePlateCams(co.id);
        const unitIds = u.unitId && co.units.some(x => x.id === u.unitId) ? [u.unitId] : [];
        const all = cams.map(c => ({ id: c.id, name: c.name, lat: c.lat, lng: c.lng }));
        return clone({
          companies: reportCompanies().map(c => ({ id: c.id, name: c.name })), companyId: co.id, unitIds,
          units: co.units.filter(x => cams.some(c => c.unitId === x.id)),
          cameras: cams.map(c => ({ id: c.id, name: c.name, unitId: c.unitId ?? null, lat: c.lat ?? null, lng: c.lng ?? null })),
          retentionDays: retentionOf(co.id), heatmapEligible: heatmapReport([], all).eligible, hasRegistry: registryOf(co.id).length > 0,
          residentLabel: residentLabelOf(co.id), approvedEmails: co.reportEmails ?? []
        });
      },
      async movement(filter) { const r = reportMovement(filter); return clone(r); },
      async frequent(query) { return clone(reportFrequent(query)); },
      async convoy(query) { const r = reportConvoy(query); save(); notify('audit'); return clone(r); },
      async samePoints(query) { const r = reportSamePoints(query); save(); notify('audit'); return clone(r); },
      async heatmap(filter) { return clone(reportHeatmap(filter)); },
      async passages(query) {
        need('plates.view', 'Você não tem permissão para ver leitura de placas.');
        periodOk(query.from, query.to);
        const co = reportCompany(query.companyId);
        const ids = new Set(filterCams(co.id, { cameraIds: query.cameraIds }).map(c => c.id));
        const fixes = correctionsMap();
        const plate = query.plate ? normalizePlate(query.plate) : '';
        const sit = situationFor(co.id);
        return clone(readsIn(co.id, query.from, query.to, ids).filter(r => !plate || r.plate.includes(plate)).reverse().slice(0, 500).map(r => {
          const fix = fixes.get(r.id);
          const s = isFullRead(r) ? sit(r.plate) : { situation: 'unregistered' as const, label: 'Leitura incompleta' };
          return { id: r.id, cameraId: r.cameraId, companyId: r.companyId, at: r.at, plate: r.plate, original: fix ? fix.original : null, confidence: r.confidence, vehicle: r.vehicle, situation: s.situation, situationLabel: s.label };
        }));
      },
      async quality(companyId) {
        const perms = myPermissions();
        if (!perms.includes('reads.fix') && !perms.includes('reports.view')) throw new ApiError('Você não tem permissão para ver a qualidade das leituras.', 403);
        const co = reportCompany(companyId);
        const nowIso = demoNow();
        return visiblePlateCams(co.id).map(c => {
          const q = plateQuality(c, nowIso);
          const low = q.full != null && q.base != null && q.base - q.full >= 10 && q.full < 90;
          return { cameraId: c.id, name: c.name, fullPct: q.full, baselinePct: q.base, low };
        });
      },
      async readsToFix(filter) {
        need('reads.fix', 'Você não tem permissão para corrigir leituras.');
        periodOk(filter.from, filter.to);
        const co = reportCompany(filter.companyId);
        const ids = new Set(filterCams(co.id, filter).map(c => c.id));
        const done = new Set(state.collections.plateCorrections.map(c => c.readId));
        // Só as que ainda não foram corrigidas: a leitura original (sem a correção aplicada).
        const raw = readsIn(co.id, filter.from, filter.to, ids).filter(r => !done.has(r.id));
        return clone(readsToFixList(raw, knownPlates(co.id), done).slice(0, 300));
      },
      async correctRead(readId, value) {
        need('reads.fix', 'Você não tem permissão para corrigir leituras.');
        const read = findRead(readId);
        if (!read || !myCameraIds().has(read.cameraId)) throw new ApiError('Leitura não encontrada.', 404);
        if (state.collections.plateCorrections.some(c => c.readId === readId)) throw new ApiError('Esta leitura já foi corrigida.', 409);
        const corrected = value === 'illegible' ? 'illegible' : normalizePlate(value);
        const problem = fixProblem(corrected);
        if (problem) throw new ApiError(problem, 400);
        const nowIso = demoNow(), u = me();
        const known = knownPlates(read.companyId);
        const suggestion = readsToFixList([read], known, new Set()).at(0)?.suggestion ?? null;
        const correction: PlateCorrection = {
          id: newId('cor'), readId, companyId: read.companyId, cameraId: read.cameraId, readAt: read.at, original: read.plate, corrected, suggestion,
          byId: u.id ?? OWNER_ID, byName: u.name, at: nowIso, lateHitId: null
        };
        state.collections.plateCorrections.unshift(correction);
        let lateHit: WatchHit | null = null;
        if (corrected !== 'illegible') {
          // Se a placa certa estiver numa lista de alerta, gera o alerta tardio.
          const fixed: PlateRead = { ...read, id: newId('pr'), plate: corrected, confidence: 99 };
          const { hits } = processRead(fixed);
          const hit = hits.find(h => h.read?.text === corrected && h.match === 'exact') ?? hits[0] ?? null;
          if (hit) {
            hit.late = { original: read.plate, readAt: read.at, correctedAt: nowIso, byName: u.name };
            correction.lateHitId = hit.id;
            const ev = state.collections.events.find(e => e.id === hit.eventId);
            if (ev) {
              ev.title = `${ev.title} · alerta tardio`;
              ev.description = `Lida errado às ${clockBr(read.at)} (${read.plate}), corrigida às ${clockBr(nowIso)} por ${u.name}. ${ev.description}`;
              listeners.forEach(fn => fn({ type: 'event.updated', event: clone(ev) }));
            }
            lateHit = hit;
          }
        }
        record({ action: 'report.read.fix', text: corrected === 'illegible' ? `Marcou como ilegível a leitura ${read.plate} (${cameraName(read.cameraId)}, ${clockBr(read.at)})` : `Corrigiu a leitura ${read.plate} para ${corrected} (${cameraName(read.cameraId)}, ${clockBr(read.at)})${lateHit ? ' · gerou alerta tardio' : ''}`,
          target: { id: read.cameraId, name: cameraName(read.cameraId), kind: 'camera' }, companyId: read.companyId, changes: [{ field: 'Placa', key: 'plate', before: read.plate, after: corrected === 'illegible' ? 'ilegível' : corrected }] });
        save(); notify('plateCorrections', 'watchHits', 'events', 'audit');
        return clone({ correction, lateHit });
      },
      async registerVehicle(input) {
        need('reports.frequent', 'Você não tem permissão para cadastrar veículos.');
        const co = reportCompany(input.companyId);
        const plate = normalizePlate(input.plate);
        if (!plateFormat(plate)) throw new ApiError('Placa inválida.', 400);
        if (!['resident', 'provider', 'visitor'].includes(input.kind)) throw new ApiError('Escolha o tipo de cadastro.', 400);
        if (registryOf(co.id).some(v => v.plate === plate)) throw new ApiError('Esta placa já está cadastrada na portaria.', 409);
        const label = input.label.trim() || ({ resident: residentLabelOf(co.id).replace(/s$/, ''), provider: 'Prestador', visitor: 'Visitante frequente' } as const)[input.kind];
        const v: RegisteredVehicle = { id: newId('veh'), companyId: co.id, plate, kind: input.kind, label, vehicle: input.vehicle, unitId: null, createdAt: demoNow(), createdByName: me().name };
        state.collections.registeredVehicles.unshift(v);
        record({ action: 'report.vehicle.register', text: `Cadastrou na portaria a placa ${plate} (${label})`, target: { id: v.id, name: plate, kind: 'other' }, companyId: co.id });
        save(); notify('registeredVehicles', 'audit');
        return clone(v);
      },
      async exportReport(input) {
        const info = reportInfo(input.kind);
        if (input.kind === 'availability') throw new ApiError('Use a exportação do relatório de disponibilidade.', 400);
        need(info.permission, 'Você não tem permissão para este relatório.');
        const nowIso = demoNow(), u = me();
        const params = input.params as never;
        let header: string[] = [], rows: unknown[][] = [], reason = '', chart = '', companyId = '';
        if (input.kind === 'movement') {
          const r = reportMovement(params); companyId = r.companyId;
          header = ['Início', 'Fim', 'Passagens', 'Dia normal'];
          rows = r.series.filter(p => p.passages !== null).map(p => [brFull(p.start), brFull(p.end), p.passages, p.normal ?? '']);
          rows.push([], ['Passagens', r.passages], ['Veículos diferentes', r.distinct], ['Não cadastrados', `${r.unregistered} (${r.unregisteredPct}%)`], ['Placas lidas inteiras', `${r.fullReadPct}%`]);
          const pts = r.series.map(p => p.passages);
          const max = Math.max(1, ...pts.map(n => n ?? 0), ...r.series.map(p => p.normal ?? 0));
          const line = (vals: Array<number | null>) => vals.map((v, i) => (v === null ? '' : `${(i / Math.max(1, vals.length - 1)) * 600},${160 - (v / max) * 150}`)).filter(Boolean).join(' ');
          chart = `<svg viewBox="0 0 600 170" width="600" height="170"><polyline fill="none" stroke="#9aa5a1" stroke-width="2" points="${line(r.series.map(p => p.normal))}"/><polyline fill="none" stroke="#0f6b5c" stroke-width="2.5" points="${line(pts)}"/></svg>`;
        } else if (input.kind === 'frequent') {
          const q = params as FrequentQuery; companyId = reportCompany(q.companyId).id;
          header = ['Placa', 'Veículo', 'Passagens', 'Dias', 'Primeira vez', 'Última vez', 'Horário típico', 'Situação'];
          rows = reportFrequent(q).map(x => [x.plate, `${x.vehicle.model} ${x.vehicle.color}`, x.passages, x.days, brFull(x.firstAt), brFull(x.lastAt), x.typical, x.situationLabel]);
        } else if (input.kind === 'convoy') {
          const q = params as ConvoyQuery; const r = reportConvoy(q, false); companyId = reportCompany(q.companyId).id; reason = searchReasonText(q.reason);
          header = ['Placa', 'Veículo', 'Vezes juntos', 'Dias', 'Costuma passar', 'Última vez', 'Situação'];
          rows = r.rows.map(x => [x.plate, `${x.vehicle.model} ${x.vehicle.color}`, x.times, x.days, deltaText(x.avgDeltaSec), brFull(x.lastAt), x.situationLabel]);
        } else if (input.kind === 'same_points') {
          const q = params as SamePointsQuery; const r = reportSamePoints(q, false); companyId = reportCompany(q.companyId).id; reason = searchReasonText(q.reason);
          header = ['Placa', 'Trechos', ...q.segments.map((_s, i) => `Trecho ${i + 1}`), 'Situação'];
          rows = r.rows.map(x => [x.plate, `${x.count} de ${q.segments.length}`, ...x.hits.map(h => (h ? `${cameraName(h.cameraId)} ${clockBr(h.at)}` : '—')), x.situationLabel]);
        } else if (input.kind === 'heatmap') {
          const r = reportHeatmap(params); companyId = r.companyId;
          header = ['Câmera', 'Passagens', ...Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}h`)];
          rows = r.cameras.map(c => [c.name, c.passages, ...c.byHour]);
        } else if (input.kind === 'scene_count') {
          const q = params as SceneCountQuery; const r = runSceneCount(q); companyId = camera(q.cameraId).companyId ?? '';
          const what = ({ person: 'Pessoas', vehicle: 'Veículos', bicycle: 'Bicicletas' } as const)[r.object];
          header = ['Início', 'Fim', what, 'Dia normal', ...(r.lineId ? ['Entraram', 'Saíram'] : [])];
          rows = r.series.filter(p => p.count !== null).map(p => [brFull(p.start), brFull(p.end), p.count, p.normal ?? '', ...(r.lineId ? [p.entered ?? '', p.exited ?? ''] : [])]);
          rows.push([], ['Câmera', r.cameraName], ['Linha', r.lineName ?? 'câmera inteira'], ['Total', r.total], ...(r.lineId ? [['Entraram', r.entered ?? 0], ['Saíram', r.exited ?? 0]] : []));
        } else {
          const f = params as ReportFilter; companyId = reportCompany(f.companyId).id;
          header = ['Câmera', 'Quando', 'Lido', 'Confiança', 'Sugestão'];
          rows = readsToFixList(readsIn(companyId, f.from, f.to, new Set(filterCams(companyId, f).map(c => c.id))), knownPlates(companyId), new Set(state.collections.plateCorrections.map(c => c.readId)))
            .map(x => [cameraName(x.cameraId), brFull(x.at), x.plate, `${x.confidence}%`, x.suggestion ?? '']);
        }
        const company = state.collections.companies.find(c => c.id === companyId);
        const footer = info.plates ? exportFooter(u.name, brFull(nowIso), reason || undefined) : `Gerado por ${u.name} em ${brFull(nowIso)}`;
        const slug = input.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        let content: string, mime: string, filename: string;
        if (input.format === 'pdf') {
          const esc = (t: unknown) => String(t ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
          const body = rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
          content = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(input.title)}</title><style>body{font:12px system-ui,sans-serif;margin:24px;color:#1d2b28}h1{font-size:18px;margin:0}p{color:#5b6b66}table{border-collapse:collapse;width:100%;margin-top:12px}td,th{border-bottom:1px solid #d5ddd9;padding:5px;text-align:left}footer{margin-top:16px;font-size:11px;color:#5b6b66}</style></head><body><h1>${esc(input.title)} · ${esc(company?.name ?? '')}</h1><p>${esc(input.filtersText)} · gerado em ${esc(brFull(nowIso))}</p>${chart}<table><thead><tr>${header.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table><footer>${esc(footer)}<br>Demonstração: o servidor real entrega o PDF com a marca da empresa.</footer></body></html>`;
          mime = 'text/html;charset=utf-8'; filename = `${slug}-${reportDay(nowIso)}.html`;
        } else {
          content = toCsv([[input.title, company?.name ?? ''], [input.filtersText], [], header, ...rows, [], [footer]]);
          mime = 'text/csv;charset=utf-8'; filename = `${slug}-${reportDay(nowIso)}.csv`;
        }
        record({ action: 'report.export', text: `Exportou o relatório "${input.title}" (${input.format === 'pdf' ? 'PDF' : 'planilha'}, ${rows.length} linhas)`, target: { id: input.kind, name: input.title, kind: 'report' }, companyId: companyId || null, rows: rows.length, reason: reason || undefined });
        save(); notify('audit');
        return { filename, mime, content, footer };
      },
      async createSchedule(input) {
        need('reports.schedule', 'Você não tem permissão para agendar envios.');
        need(reportPerm[input.report] ?? 'reports.view', 'Você não tem permissão para este relatório.');
        const problem = scheduleProblem({ ...input });
        if (problem) throw new ApiError(problem[1], 400);
        const co = reportCompany(input.companyId);
        checkRecipients(co.id, input.recipients);
        const nowIso = demoNow(), u = me();
        const s: ReportSchedule = {
          id: newId('rs'), companyId: co.id, report: input.report, name: input.name.trim(), filter: input.filter, frequency: input.frequency, day: input.frequency === 'daily' ? null : input.day, time: input.time,
          recipients: { userIds: input.recipients.userIds, emails: input.recipients.emails.map(e => e.trim().toLowerCase()) },
          format: deliveryFor(input.report) === 'link' ? 'link' : input.format === 'link' ? 'pdf' : input.format, active: true,
          createdById: u.id ?? OWNER_ID, createdByName: u.name, createdAt: nowIso, history: []
        };
        state.collections.reportSchedules.unshift(s);
        record({ action: 'report.schedule.create', text: `Agendou o envio "${s.name}" (${scheduleText(s)})`, target: { id: s.id, name: s.name, kind: 'report' }, companyId: co.id });
        save(); notify('reportSchedules', 'audit', 'companies');
        return clone(s);
      },
      async updateSchedule(id, input) {
        const s = scheduleFor(id);
        const next = { ...s, ...input, filter: input.filter ?? s.filter, recipients: input.recipients ?? s.recipients };
        const problem = scheduleProblem({ ...next });
        if (problem) throw new ApiError(problem[1], 400);
        if (input.recipients) checkRecipients(s.companyId, input.recipients);
        const was = s.active;
        Object.assign(s, { name: next.name.trim(), filter: next.filter, frequency: next.frequency, day: next.frequency === 'daily' ? null : next.day, time: next.time,
          recipients: next.recipients, active: next.active, format: deliveryFor(next.report) === 'link' ? 'link' : next.format === 'link' ? 'pdf' : next.format });
        record({ action: 'report.schedule.update', text: was !== s.active ? `${s.active ? 'Retomou' : 'Pausou'} o envio "${s.name}"` : `Alterou o envio "${s.name}"`, target: { id: s.id, name: s.name, kind: 'report' }, companyId: s.companyId });
        save(); notify('reportSchedules', 'audit', 'companies');
        return clone(s);
      },
      async removeSchedule(id) {
        const s = scheduleFor(id);
        state.collections.reportSchedules = state.collections.reportSchedules.filter(x => x.id !== id);
        record({ action: 'report.schedule.delete', text: `Excluiu o envio "${s.name}"`, target: { id: s.id, name: s.name, kind: 'report' }, companyId: s.companyId });
        save(); notify('reportSchedules', 'audit');
      },
      async sendNow(id) {
        const s = scheduleFor(id);
        const delivery = deliveryFor(s.report);
        const to = s.recipients.userIds.length + s.recipients.emails.length;
        s.history.unshift({ at: demoNow(), to, ok: true, delivery });
        s.history = s.history.slice(0, 20);
        record({ action: 'report.schedule.send', text: `Enviou "${s.name}" para ${to} ${to === 1 ? 'pessoa' : 'pessoas'} (${delivery === 'link' ? 'link que pede login' : 'anexo'})`, target: { id: s.id, name: s.name, kind: 'report' }, companyId: s.companyId });
        save(); notify('reportSchedules', 'audit');
        return clone({ delivery, to, schedule: s });
      }
    },
    search: {
      async context(companyId) {
        const co = searchCompany(companyId);
        const u = me(), cams = searchCams(co.id);
        const unitIds = u.unitId && co.units.some(x => x.id === u.unitId) ? [u.unitId] : [];
        const plateDays = companyPlateCams(co.id).length ? retentionOf(co.id) : 0;
        return clone({
          companies: searchCompanies().map(c => ({ id: c.id, name: c.name })), companyId: co.id, companyType: co.type,
          cameras: cams.map(c => ({ id: c.id, name: c.name, unitId: c.unitId ?? null, unit: c.unit, scene: c.scene, sense: c.sense ?? null, plates: isPlateCam(c), lat: c.lat ?? null, lng: c.lng ?? null })),
          units: co.units.filter(x => cams.some(c => c.unitId === x.id)), unitIds,
          retentionDays: recordingDays(co.id), plateRetentionDays: plateDays,
          sensitive: co.search ? { on: co.search.sensitive, changedByName: co.search.changedByName, changedAt: co.search.changedAt } : null,
          personReasonGiven: personReason.has(myUid()), residentLabel: residentLabelOf(co.id)
        });
      },
      async describe(text, companyId) {
        need('search.description', 'Você não tem permissão para buscar nas gravações.');
        return clone(describeText(String(text ?? ''), searchCompany(companyId).id));
      },
      async description(input) { return clone(runDescription(input)); },
      async uploadPhoto(file, companyId) {
        need('search.description', 'Você não tem permissão para buscar nas gravações.');
        const co = searchCompany(companyId);
        if (!/\.(jpe?g|png|webp)$/i.test(file.name ?? '')) throw new ApiError('Envie uma foto JPG, PNG ou WebP.', 400);
        if (!(file.bytes > 0) || file.bytes > 10 * 1024 * 1024) throw new ApiError('A foto precisa ter até 10 MB.', 400);
        const nowIso = demoNow();
        const up: SearchUpload = { uploadId: newId('up'), name: file.name, expiresAt: new Date(Date.parse(nowIso) + UPLOAD_HOURS * 3600_000).toISOString() };
        uploads.set(up.uploadId, { name: up.name, userId: myUid(), companyId: co.id, expiresAt: up.expiresAt });
        record({ action: 'search.upload', text: `Enviou a foto "${file.name}" para buscar nas gravações (apagada em ${UPLOAD_HOURS} h)`, target: { id: up.uploadId, name: file.name, kind: 'search' }, companyId: co.id });
        save(); notify('audit');
        return clone(up);
      },
      async trail(_searchId, hitId) {
        need('search.description', 'Você não tem permissão para buscar nas gravações.');
        const s = visibleSighting(hitId);
        if (s.plate && isFullPlate(s.plate) && myPermissions().includes('plates.view')) return { kind: 'plate', plate: s.plate } as SearchTrail;
        const around = TRAIL_MINUTES * 60_000;
        const from = new Date(Date.parse(s.at) - around).toISOString(), to = new Date(Date.parse(s.at) + around).toISOString();
        const cams = searchCams(s.companyId).filter(c => c.id !== s.cameraId);
        const sit = situationFor(s.companyId), ratings = myRatings();
        const hits = sightingsIn(s.companyId, from, to, cams)
          .map(x => ({ x, m: similarTo(s, x, { keepColor: true, sameType: true }) }))
          .filter((y): y is { x: Sighting; m: NonNullable<ReturnType<typeof similarTo>> } => !!y.m && y.m.likeness !== 'low')
          .sort((a, b) => Date.parse(a.x.at) - Date.parse(b.x.at))
          .slice(0, 30)
          .flatMap(({ x, m }) => toHits(x, m, sit, true, ratings));
        return clone({ kind: 'nearby', hits, minutes: TRAIL_MINUTES } as SearchTrail);
      },
      async rate(searchId, hitId, useful, reason) {
        need('search.description', 'Você não tem permissão para avaliar a busca.');
        if (!useful && !reason) throw new ApiError('Diga o que está errado: outra cor, outro tipo ou não tem nada.', 400);
        const s = visibleSighting(hitId);
        const uid = myUid();
        const query = state.collections.searches.find(x => x.id === searchId)?.label ?? '';
        const hitText = [targetLabels[s.target], s.type ? typeInfo[s.type]?.label ?? s.type : null, s.color].filter(Boolean).join(' · ');
        state.collections.searchFeedback = state.collections.searchFeedback.filter(f => !(f.byId === uid && f.hitId === hitId));
        const fb: SearchFeedback = { id: newId('fb'), searchId, hitId, companyId: s.companyId, useful, reason: useful ? null : reason ?? null, query, hitText, byId: uid, at: demoNow() };
        state.collections.searchFeedback.unshift(fb);
        save(); notify('searchFeedback');
        return clone(fb);
      },
      async history() { return clone(visibleSearchCollection('searches').slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at))); },
      async save(input) {
        need(input.kind === 'plates' ? 'plates.view' : 'search.description', 'Você não tem permissão para salvar esta busca.');
        const name = input.name.trim();
        if (name.length < 2) throw new ApiError('Dê um nome para a busca salva.', 400);
        const co = input.kind === 'plates' ? reportCompany(input.companyId) : searchCompany(input.companyId);
        const uid = myUid(), nowIso = demoNow();
        const rec: SearchRecord = { id: newId('bs'), userId: uid, companyId: co.id, kind: input.kind, label: input.label.trim() || name, params: input.params, at: nowIso, saved: true, name, watchEntryId: null };
        let number = '';
        if (input.notify) {
          const n = input.notify;
          if (!n.types.length && !n.colors.length) throw new ApiError('"Avisar quando aparecer" vale para veículos: escolha o tipo ou a cor.', 400);
          if (n.types.some(t => !vehicleTypeKeys.includes(t))) throw new ApiError('"Avisar quando aparecer" vale só para veículos.', 400);
          const types = [...new Set(n.types.map(vehicleTypeName).filter((t): t is string => !!t))];
          const colors = [...new Set(n.colors.map(vehicleColorName))];
          const models = n.types.length === 1 && n.types[0] === 'suv' ? SUV_MODELS : [];
          const draft: WatchInput = {
            kind: 'features', category: n.category, categoryNote: '', priority: watchCategories[n.category]?.priority ?? 'warning', reason: n.reason, basis: `Busca salva: ${rec.label}`, attachments: [], plate: null,
            features: { fragment: '', models, colors, types }, behavior: null, person: null, where: { unitIds: [], cameraIds: [], windows: [] },
            notify: { groupIds: [], userIds: [uid], central: false, clip: true }, share: 'company', validUntil: n.validUntil, companyId: co.id
          };
          const entry = await api.watch.create(draft);
          rec.watchEntryId = entry.id; number = entry.number;
        }
        state.collections.searches.unshift(rec);
        record({ action: 'search.save', text: `Salvou a busca "${name}"${number ? ` e criou o alerta ${number} (avisar quando aparecer)` : ''}`, target: { id: rec.id, name, kind: 'search' }, companyId: co.id });
        save(); notify('searches', 'audit');
        return clone(rec);
      },
      async removeSaved(id) {
        const rec = state.collections.searches.find(x => x.id === id && x.userId === myUid());
        if (!rec) throw new ApiError('Busca não encontrada.', 404);
        state.collections.searches = state.collections.searches.filter(x => x.id !== id);
        save(); notify('searches');
      },
      async plates(query) {
        const r = plateMatches(query);
        const cursor = Math.max(0, query.cursor ?? 0);
        const searchId = cursor > 0 && query.searchId ? query.searchId : newId('bs');
        if (cursor === 0 || !query.searchId) {
          const label = r.terms.join(', ') || 'Só características do veículo';
          record({ action: 'search.plates', text: `Buscou placas: ${label}${query.exclude.plates.length || query.exclude.groups.length ? ' (com itens deixados de fora)' : ''} · ${r.rows.length} passagens`, target: { id: searchId, name: label, kind: 'search' }, companyId: r.co.id, rows: r.rows.length });
          const { cursor: _c, searchId: _s, ...params } = query;
          rememberSearch({ id: searchId, userId: myUid(), companyId: r.co.id, kind: 'plates', label, params: JSON.stringify(params), at: demoNow(), saved: false, name: '', watchEntryId: null });
          save(); notify('audit', 'searches');
        }
        return clone({
          searchId, from: r.from, to: query.to, clamped: r.clamped, retentionDays: r.retentionDays, total: r.rows.length, plates: new Set(r.rows.map(x => x.plate)).size,
          rows: r.rows.slice(cursor, cursor + PLATE_PAGE), nextCursor: cursor + PLATE_PAGE < r.rows.length ? cursor + PLATE_PAGE : null, excluded: r.excluded, senseAvailable: r.senseAvailable
        } as PlateSearchResult);
      },
      async exportPlates(query, format) {
        const r = plateMatches(query);
        const u = me(), nowIso = demoNow();
        const footer = exportFooter(u.name, brFull(nowIso));
        const header = ['Placa', 'Por que apareceu', 'Câmera', 'Quando', 'Sentido', 'Veículo', 'Confiança', 'Situação'];
        const senseText = (s: 'in' | 'out' | null) => (s === 'in' ? 'Entrando' : s === 'out' ? 'Saindo' : '');
        const rows = r.rows.slice(0, 5000).map(x => [x.plate, [x.why, x.whyNote].filter(Boolean).join(' · '), x.cameraName, brFull(x.at), senseText(x.sense), `${x.vehicle.model} ${x.vehicle.color}`, `${x.confidence}%`, x.situationLabel]);
        const title = `Busca de placas: ${r.terms.join(', ') || 'características do veículo'}`;
        const file = exportFile(title, `${r.co.name} · ${periodText(r.from, query.to)}`, header, rows, footer, format, nowIso);
        record({ action: 'report.export', text: `Exportou a busca de placas "${r.terms.join(', ') || 'características'}" (${format === 'pdf' ? 'PDF' : 'planilha'}, ${rows.length} linhas)`, target: { id: 'plate_search', name: title, kind: 'search' }, companyId: r.co.id, rows: rows.length });
        save(); notify('audit');
        return { ...file, footer };
      },
      async faces(input) {
        need('search.faces', 'Busca de rosto: só o Administrador ou quem recebeu a permissão "Buscar pessoa por foto".');
        const o = input.origin;
        const problem = faceSearchProblem({ reason: input.reason ?? '', needsPhoto: o.kind === 'request', hasPhoto: o.kind === 'request' && !!o.upload?.name });
        if (problem) throw new ApiError(problem[1], 400);
        let companyId: string, origin: FaceSearch['origin'];
        if (o.kind === 'watch') {
          const e = (visibleWatch('watchEntries') as WatchEntry[]).find(x => x.id === o.entryId);
          if (!e || e.kind !== 'person') throw new ApiError('Busca de rosto só a partir de uma pessoa da lista de alerta.', 403);
          if (!e.person?.photos.length || e.person.photosDeletedAt) throw new ApiError('As fotos desta pessoa já foram apagadas.', 409);
          companyId = e.companyId; origin = { kind: 'watch', entryId: e.id, label: `${e.number} · ${e.person.reference}` };
        } else {
          const r = visibleRequests().find(x => x.id === o.requestId);
          if (!r || !faceRequestEligible(r)) throw new ApiError('Busca de rosto só a partir de um pedido de autoridade aprovado, com o documento anexado.', 403);
          if (!/\.(jpe?g|png|webp)$/i.test(o.upload.name) || !(o.upload.bytes > 0) || o.upload.bytes > 10 * 1024 * 1024) throw new ApiError('Envie uma foto JPG, PNG ou WebP de até 10 MB.', 400);
          companyId = r.companyId; origin = { kind: 'request', requestId: r.id, label: `Pedido ${r.number} · ${r.requester.organization}` };
        }
        const nowIso = demoNow(), u = me();
        const from = new Date(Date.parse(nowIso) - FACE_DAYS * 86_400_000).toISOString();
        const cams = searchCams(companyId);
        const results = faceMatches(o.kind === 'watch' ? o.entryId : o.requestId, cams.map(indexCam), from, nowIso).map(x => ({ ...x, cameraName: cameraName(x.cameraId) }));
        const fs: FaceSearch = {
          id: newId('fs'), companyId, origin, reason: input.reason.trim(), photoExpiresAt: o.kind === 'request' ? new Date(Date.parse(nowIso) + UPLOAD_HOURS * 3600_000).toISOString() : null, photoDeletedAt: null,
          from, to: nowIso, results, byId: myUid(), byName: u.name, at: nowIso
        };
        state.collections.faceSearches.unshift(fs);
        record({ action: 'search.face', text: `Buscou pessoa por foto (rosto): ${origin.label} · ${results.length} possíveis correspondências em ${FACE_DAYS} dias`, target: { id: fs.id, name: origin.label, kind: 'search' }, companyId, reason: fs.reason, rows: results.length });
        save(); notify('faceSearches', 'audit');
        return clone(fs);
      },
      async exportFaces(id) {
        need('search.faces', 'Busca de rosto: só o Administrador ou quem recebeu a permissão.');
        const fs = visibleFaceSearches().find(x => x.id === id);
        if (!fs) throw new ApiError('Busca não encontrada.', 404);
        const u = me(), nowIso = demoNow();
        const footer = exportFooter(u.name, brFull(nowIso), fs.reason);
        const rows = fs.results.map(x => [x.cameraName, brFull(x.at), faceSimilarityText(x.similarity)]);
        const file = exportFile(`Possíveis correspondências · ${fs.origin.label}`, `Busca feita por ${fs.byName} em ${brFull(fs.at)} · últimos ${FACE_DAYS} dias · sem nome, CPF ou endereço`, ['Câmera', 'Quando', 'Semelhança'], rows, footer, 'pdf', nowIso);
        record({ action: 'report.export', text: `Exportou o resultado da busca de rosto (${fs.origin.label}, ${rows.length} linhas)`, target: { id: fs.id, name: fs.origin.label, kind: 'search' }, companyId: fs.companyId, rows: rows.length, reason: fs.reason });
        save(); notify('audit');
        return { ...file, footer };
      },
      async setSensitive(companyId, on) {
        need('search.sensitive', 'Só o administrador da empresa liga termos sensíveis.');
        const co = state.collections.companies.find(c => c.id === companyId);
        const u = me();
        if (!co || (u.tier !== 'plataforma' && u.tier !== 'revenda' && u.companyId !== co.id)) throw new ApiError('Empresa não encontrada.', 404);
        const before = !!co.search?.sensitive;
        co.search = { sensitive: on, changedByName: u.name, changedAt: demoNow() };
        record({ action: 'search.sensitive', text: `${on ? 'Ligou' : 'Desligou'} os termos sensíveis (arma, faca, briga) na busca`, target: { id: co.id, name: co.name, kind: 'company' }, companyId: co.id,
          changes: [{ field: 'Termos sensíveis na busca', key: 'search.sensitive', before: before ? 'ligados' : 'desligados', after: on ? 'ligados' : 'desligados' }] });
        save(); notify('companies', 'audit');
        return clone(co);
      },
      async sceneCount(query) { return clone(runSceneCount(query)); },
      async sceneHeat(query) {
        periodOk(query.from, query.to);
        const cam = sceneCam(query.cameraId);
        const objs = heatAvailable(cam.scene, query.object) ? sceneObjects(cam, query.object, query.from, query.to) : [];
        const total = query.mode === 'dwell' ? objs.filter(s => s.states.includes('parado')).length * 4 + Math.round(objs.length * 0.3) : objs.length;
        return clone({ cameraId: cam.id, scene: ((cam.scene % 4) + 4) % 4, object: query.object, mode: query.mode, from: query.from, to: query.to, cols: HEAT_COLS, rows: HEAT_ROWS,
          cells: heatCells(cam.id, cam.scene, query.object, query.mode, total), total, generatedAt: demoNow() } as SceneHeatResult);
      }
    },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async resetDemo() { state = initialState(); save(); },
    async exportDemo() { return JSON.stringify({ ...state.collections, settings: state.settings, profile: state.profile }, null, 2); } // sem credenciais, tokens e senhas de links
  };
  return api;
}
