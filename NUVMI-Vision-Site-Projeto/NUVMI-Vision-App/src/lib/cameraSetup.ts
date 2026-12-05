// Cadastro completo de câmera (Passo 1): valores iniciais, etapas, conferência de cada etapa,
// impacto no plano e escolha automática do servidor de vídeo. Sem React; testado em cameraSetup.test.ts.
// O servidor real deve aplicar as mesmas regras. Senhas e códigos NUNCA fazem parte do registro da câmera:
// vão à parte (CameraSecrets) só ao salvar, e o servidor devolve apenas `passwordSet`/`verificationSet`.
import type {
  AnalyticKey, Camera, CameraAction, CameraAlgorithm, CameraAlgorithmKey, CameraConnection, ConnectionType, Plan, TimeWindow
} from '../api/types';
import { billedAnalytics, billingRates, retentionTier } from '../pages/plataforma/commercial';

/* ---------- Catálogos ---------- */

export const STEPS = [
  { key: 'identificacao', label: 'Identificação', hint: 'Nome, local e tipo' },
  { key: 'conexao', label: 'Conexão', hint: 'Como o vídeo chega' },
  { key: 'gravacao', label: 'Gravação', hint: 'Dias guardados e agenda' },
  { key: 'inteligencia', label: 'Inteligência', hint: 'Placas, faces, objetos' },
  { key: 'localizacao', label: 'Localização', hint: 'Endereço, mapa, ponto' },
  { key: 'acesso', label: 'Acesso', hint: 'Grupos que veem' },
  { key: 'integracoes', label: 'Integrações', hint: 'Botões e órgãos públicos' },
  { key: 'revisao', label: 'Revisão', hint: 'Conferir e ativar' }
] as const;
export type StepKey = (typeof STEPS)[number]['key'];

export const connectionTypes: Record<ConnectionType, { label: string; description: string; icon: string }> = {
  rtsp: { label: 'Endereço direto', description: 'RTSP. A nuvem busca o vídeo; é preciso liberar a porta no roteador.', icon: 'link' },
  p2p: { label: 'Nuvem do fabricante', description: 'P2P (Hik-Connect, Intelbras Cloud…). Sem abrir porta.', icon: 'cloud' },
  onvif: { label: 'ONVIF', description: 'Padrão aberto: descobre canais e PTZ automaticamente.', icon: 'search' },
  push: { label: 'A câmera envia', description: 'RTMP ou FTP (só capturas de placa). A NUVMI gera o endereço e as credenciais.', icon: 'send' }
};
export const connectionTypeKeys = Object.keys(connectionTypes) as ConnectionType[];

export const manufacturers = ['Intelbras', 'Hikvision', 'Dahua', 'Axis', 'Uniview', 'TecVoz', 'Outro (ONVIF)'] as const;
export const p2pVendors = ['Hikvision', 'Intelbras', 'Dahua'] as const;

export const timezones = [
  { value: 'America/Sao_Paulo', label: 'Brasília (−03)' },
  { value: 'America/Manaus', label: 'Manaus (−04)' },
  { value: 'America/Cuiaba', label: 'Cuiabá (−04)' },
  { value: 'America/Rio_Branco', label: 'Rio Branco (−05)' },
  { value: 'America/Noronha', label: 'Fernando de Noronha (−02)' }
];

export const cameraModes: Record<Camera['mode'], { label: string; description: string }> = {
  video: { label: 'Vídeo contínuo', description: 'Ao vivo e gravação.' },
  captures: { label: 'Só capturas', description: 'A câmera só envia fotos de placa por FTP. Sem ao vivo.' },
  both: { label: 'Vídeo e capturas', description: 'Ao vivo, gravação e capturas de placa.' }
};

export const recordingModes: Record<Camera['recordingConfig']['mode'], { label: string; description: string }> = {
  continuous: { label: 'Contínua', description: 'Grava o tempo todo (ou nos horários da agenda).' },
  event: { label: 'Por evento', description: 'Grava só quando um algoritmo detecta algo. Ocupa menos espaço.' },
  off: { label: 'Desligada', description: 'Só ao vivo, sem gravação.' }
};

/** Algoritmos por câmera, com o analítico do plano que cada um usa. */
export const algorithmCatalog: Record<CameraAlgorithmKey, { label: string; analytic: AnalyticKey; icon: string; sources: CameraAlgorithm['source'][] }> = {
  plates: { label: 'Leitura de placas', analytic: 'plates', icon: 'plate', sources: ['camera', 'ftp', 'cloud'] },
  facial: { label: 'Reconhecimento facial', analytic: 'facial', icon: 'face', sources: ['camera', 'cloud'] },
  objects: { label: 'Objetos e veículos', analytic: 'objects', icon: 'box', sources: ['camera', 'cloud'] },
  perimeter: { label: 'Perímetro', analytic: 'perimeter', icon: 'route', sources: ['camera', 'cloud'] },
  loss: { label: 'Prevenção de perdas', analytic: 'loss', icon: 'shield', sources: ['cloud'] }
};
export const algorithmKeys = Object.keys(algorithmCatalog) as CameraAlgorithmKey[];
export const sourceLabels: Record<CameraAlgorithm['source'], string> = { camera: 'Na câmera', ftp: 'Recebido por FTP', cloud: 'Na nuvem NUVMI' };

/**
 * Sistemas públicos que podem receber imagens. Só aparecem na câmera se o parceiro tiver o convênio ativo
 * (Reseller.publicAgreements). As credenciais de cada órgão ficam no servidor; aqui só a chave liga/desliga.
 */
export const publicSystemCatalog = [
  // Dois convênios de exemplo (04/12). A lista definitiva vem dos convênios que a NUVMI e os parceiros assinarem.
  { id: 'cortex', label: 'Córtex', description: 'Ministério da Justiça e Segurança Pública: leituras de placas e alertas de veículos de interesse em todo o país.' },
  { id: 'detecta', label: 'Detecta', description: 'Secretaria da Segurança Pública de São Paulo: leituras de placas e imagens para o monitoramento estadual.' }
] as const;

/** Ids antigos dos dados de exemplo → convênio novo (dados salvos no navegador antes de 04/12). */
export const legacyPublicSystems: Record<string, string> = { mj: 'cortex', prf: 'cortex', 'ssp-estadual': 'detecta' };

export const HTTP_METHODS: CameraAction['method'][] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/* ---------- Valores iniciais ---------- */

export const allDay = (): TimeWindow[] => [{ days: [0, 1, 2, 3, 4, 5, 6], from: '00:00', to: '23:59' }];

export function blankAlgorithm(key: CameraAlgorithmKey): CameraAlgorithm {
  return { key, enabled: false, source: algorithmCatalog[key].sources.includes('cloud') ? 'cloud' : algorithmCatalog[key].sources[0], recordsDays: 30, imagesDays: 7, lane: '', health: { noCaptureMinutes: 0, schedule: allDay() } };
}

export function blankConnection(type: ConnectionType): CameraConnection {
  switch (type) {
    case 'rtsp': return { type, host: '', port: 554, channel: 1, username: '', passwordSet: false, mainPath: '', subPath: '' };
    case 'p2p': return { type, vendor: 'Hikvision', accountKeyId: '', serial: '', verificationSet: false };
    case 'onvif': return { type, host: '', port: 80, username: '', passwordSet: false };
    default: return { type: 'push', protocol: 'rtmp' };
  }
}

export type CameraDraft = Omit<Camera, 'id'> & { id?: string };

export function blankCamera(companyId: string | null = null, today = new Date().toISOString().slice(0, 10)): CameraDraft {
  return {
    name: '', unit: '', companyId, unitId: null, location: '', status: 'draft', scene: 0, ip: '', model: '', resolution: '',
    retention: 15, recording: true, lat: 0, lng: 0,
    mode: 'video', reference: '', serial: '', notes: '', manufacturer: 'Intelbras', timezone: 'America/Sao_Paulo',
    audio: false, ptz: false, alarm: false,
    connection: blankConnection('rtsp'), lan: { host: '', port: null, customUrl: '' }, liveQuality: 'sub', videoServer: null,
    recordingConfig: { mode: 'continuous', quality: 'main', schedule: allDay() },
    algorithms: algorithmKeys.map(blankAlgorithm),
    address: { cep: '', city: '', district: '', street: '', number: '', heading: null },
    region: '', point: '', defaultMosaic: true, actions: [], publicSystems: {}, createdAt: today,
    checksOff: [], referenceAt: null, retentionRequested: null
  };
}

/** Mantém os campos antigos (retention, recording, ip) em dia com os novos, para as telas que ainda os usam. */
export function syncLegacy<T extends CameraDraft>(draft: T): T {
  const c = draft.connection;
  const host = c.type === 'rtsp' || c.type === 'onvif' ? c.host : draft.ip;
  return { ...draft, recording: draft.recordingConfig.mode !== 'off', ip: host, model: draft.model || draft.manufacturer };
}

/* ---------- Conferência por etapa ---------- */

export interface StepProblem { step: StepKey; field: string; message: string }

const isHost = (v: string) => {
  const s = v.trim();
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return s.split('.').every(n => Number(n) <= 255);
  return /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i.test(s);
};
const isPort = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 65535;
const isTime = (v: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const isHttpUrl = (v: string) => { try { const u = new URL(v.trim()); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; } };
const isCep = (v: string) => !v.trim() || /^\d{5}-?\d{3}$/.test(v.trim());

export function scheduleProblem(schedule: TimeWindow[]): string | null {
  for (const w of schedule) {
    if (!w.days.length) return 'Escolha pelo menos um dia em cada faixa da agenda.';
    if (!isTime(w.from) || !isTime(w.to)) return 'Use horários no formato 00:00.';
    if (w.from >= w.to) return 'Em cada faixa, o início precisa ser antes do fim.';
  }
  return null;
}

/** Sobre a senha: na câmera nova ela precisa ser informada (a menos que já esteja guardada). */
export interface SecretState { password: boolean; verificationCode: boolean }

/** Problemas de uma etapa (vazio = etapa completa). `secrets` diz o que foi digitado agora. */
export function stepProblems(step: StepKey, d: CameraDraft, ctx: { secrets?: SecretState; plan?: Pick<Plan, 'retentionDays'> | null; companyHasUnits?: boolean } = {}): StepProblem[] {
  const out: StepProblem[] = [];
  const add = (field: string, message: string) => out.push({ step, field, message });
  switch (step) {
    case 'identificacao':
      if (!d.name.trim()) add('name', 'Dê um nome à câmera.');
      else if (d.name.trim().length > 80) add('name', 'O nome pode ter até 80 caracteres.');
      if (!d.companyId) add('companyId', 'Escolha a empresa.');
      if (ctx.companyHasUnits && !d.unitId) add('unitId', 'Escolha a unidade.');
      if (!d.location.trim()) add('location', 'Informe o local de instalação (ex.: portaria, garagem).');
      break;
    case 'conexao': {
      const c = d.connection;
      if (c.type === 'rtsp' || c.type === 'onvif') {
        if (!c.host.trim()) add('host', 'Informe o endereço (IP ou domínio).');
        else if (!isHost(c.host)) add('host', 'Endereço inválido. Use um IP (203.0.113.10) ou domínio (portaria.exemplo.test).');
        if (!isPort(c.port)) add('port', 'Porta de 1 a 65535.');
        if (!c.username.trim()) add('username', 'Informe o usuário da câmera.');
        if (!c.passwordSet && !ctx.secrets?.password) add('password', 'Informe a senha da câmera.');
        if (c.type === 'rtsp' && (!Number.isInteger(c.channel) || c.channel < 1 || c.channel > 256)) add('channel', 'Canal de 1 a 256.');
      }
      if (c.type === 'p2p') {
        if (!c.accountKeyId.trim()) add('accountKeyId', 'Informe a chave da conta do fabricante.');
        if (!/^[A-Z0-9-]{6,40}$/i.test(c.serial.trim())) add('serial', 'Número de série: de 6 a 40 letras ou números.');
        if (!c.verificationSet && !ctx.secrets?.verificationCode) add('verificationCode', 'Informe o código de verificação (fica na etiqueta da câmera).');
      }
      if (d.mode === 'captures' && !(c.type === 'push' && c.protocol === 'ftp')) add('mode', 'Câmera só de capturas precisa do caminho "A câmera envia" por FTP.');
      if (d.lan.host.trim() && !isHost(d.lan.host)) add('lanHost', 'Endereço na rede local inválido.');
      if (d.lan.port !== null && !isPort(d.lan.port)) add('lanPort', 'Porta local de 1 a 65535.');
      if (d.lan.customUrl.trim() && !/^(rtsp|rtsps|https?):\/\//i.test(d.lan.customUrl.trim())) add('customUrl', 'O link personalizado começa com rtsp://, rtsps:// ou https://.');
      if (/:\/\/[^/\s]*:[^/\s]*@/.test(d.lan.customUrl)) add('customUrl', 'Não coloque usuário e senha no link: use os campos próprios (eles ficam protegidos).');
      break;
    }
    case 'gravacao': {
      const r = d.recordingConfig;
      if (r.mode !== 'off') {
        if (!Number.isInteger(d.retention) || d.retention < 1 || d.retention > 366) add('retention', 'Dias guardados: de 1 a 366.');
        const p = scheduleProblem(r.schedule);
        if (!r.schedule.length) add('schedule', 'Inclua pelo menos uma faixa na agenda.');
        else if (p) add('schedule', p);
      }
      break;
    }
    case 'inteligencia':
      for (const a of d.algorithms.filter(x => x.enabled)) {
        const label = algorithmCatalog[a.key].label;
        if (!algorithmCatalog[a.key].sources.includes(a.source)) add(`alg-${a.key}`, `${label}: origem não disponível.`);
        if (!Number.isInteger(a.recordsDays) || a.recordsDays < 1 || a.recordsDays > 366) add(`alg-${a.key}`, `${label}: dias de registros de 1 a 366.`);
        if (!Number.isInteger(a.imagesDays) || a.imagesDays < 0 || a.imagesDays > a.recordsDays) add(`alg-${a.key}`, `${label}: dias de imagens de 0 até os dias de registros.`);
        if (a.health.noCaptureMinutes < 0 || a.health.noCaptureMinutes > 1440) add(`alg-${a.key}`, `${label}: aviso de saúde de 0 a 1440 minutos.`);
        if (a.health.noCaptureMinutes > 0) { const p = scheduleProblem(a.health.schedule); if (p) add(`alg-${a.key}`, `${label}: ${p}`); }
      }
      if (d.mode !== 'video' && !d.algorithms.some(a => a.key === 'plates' && a.enabled)) add('alg-plates', 'Câmera de capturas precisa da leitura de placas ligada.');
      break;
    case 'localizacao':
      if (!isCep(d.address.cep)) add('cep', 'CEP no formato 00000-000.');
      if (d.lat || d.lng) {
        if (!(d.lat >= -90 && d.lat <= 90)) add('lat', 'Latitude de −90 a 90.');
        if (!(d.lng >= -180 && d.lng <= 180)) add('lng', 'Longitude de −180 a 180.');
      }
      if (d.address.heading !== null && !(d.address.heading >= 0 && d.address.heading < 360)) add('heading', 'Direção de 0 a 359 graus.');
      break;
    case 'acesso':
      break;
    case 'integracoes':
      d.actions.forEach((a, i) => {
        if (!a.name.trim()) add(`action-${i}`, `Botão ${i + 1}: dê um nome.`);
        if (!isHttpUrl(a.url)) add(`action-${i}`, `Botão ${i + 1}: URL começando com https://.`);
        if (a.body.trim() && a.method !== 'GET') { try { JSON.parse(a.body); } catch { add(`action-${i}`, `Botão ${i + 1}: o corpo precisa ser JSON válido.`); } }
        if (a.method === 'GET' && a.body.trim()) add(`action-${i}`, `Botão ${i + 1}: GET não envia corpo.`);
      });
      break;
    case 'revisao':
      break;
  }
  return out;
}

/** Todos os problemas, etapa por etapa (para a Revisão e para "Ativar câmera"). */
export function allProblems(d: CameraDraft, ctx: Parameters<typeof stepProblems>[2] = {}) {
  return STEPS.flatMap(s => stepProblems(s.key, d, ctx));
}

/* ---------- Impacto no plano e cobrança ---------- */

// Preços e regra de cobrança vêm de Cobrança (uma tabela só): base + algoritmos ligados que o plano libera + faixa de gravação.
export { billedAnalytics };
const retentionPrice = (days: number) => retentionTier(days).price;

export interface PlanImpact {
  /** Câmeras ativas da empresa contando esta (rascunho não conta). */
  cameras: number;
  maxCameras: number | null;
  overCameras: boolean;
  retentionDays: number;
  planRetention: number | null;
  /** Dias acima do plano (custo adicional ou aprovação do parceiro). */
  overRetention: boolean;
  /** Algoritmos ligados que o plano não libera (não serão cobrados nem funcionarão até mudar o plano). */
  outOfPlan: CameraAlgorithmKey[];
  /** Valor estimado por mês desta câmera. */
  monthly: number;
  /** Parte do valor que vem de dias acima do plano. */
  extraRetention: number;
  /** Rascunho não conta no plano nem na cobrança. */
  draft: boolean;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function planImpact(draft: CameraDraft, plan: Pick<Plan, 'analytics' | 'maxCameras' | 'retentionDays'> | null | undefined, companyCameras: Array<Pick<Camera, 'id' | 'status'>>, opts: { activating?: boolean } = {}): PlanImpact {
  const counts = draft.status !== 'draft' || opts.activating;
  const others = companyCameras.filter(c => c.id !== draft.id && c.status !== 'draft').length;
  const cameras = others + (counts ? 1 : 0);
  const retentionDays = draft.recordingConfig.mode === 'off' ? 0 : draft.retention;
  const planRetention = plan?.retentionDays ?? null;
  const overRetention = planRetention !== null && retentionDays > planRetention;
  const outOfPlan = draft.algorithms.filter(a => a.enabled && !(plan?.analytics ?? []).includes(algorithmCatalog[a.key].analytic)).map(a => a.key);
  const analytics = billedAnalytics(draft, plan).reduce((t, k) => t + billingRates.analytics[k], 0);
  const retention = retentionPrice(retentionDays);
  const extraRetention = overRetention ? round2(retention - retentionPrice(planRetention ?? 0)) : 0;
  return {
    cameras, maxCameras: plan?.maxCameras ?? null, overCameras: !!plan && cameras > plan.maxCameras,
    retentionDays, planRetention, overRetention, outOfPlan,
    monthly: counts ? round2(billingRates.cameraBase + analytics + retention) : 0,
    extraRetention, draft: !counts
  };
}

/* ---------- Servidor de vídeo ---------- */

export interface VideoServer { id: string; name: string; region: string; used: number; capacity: number; online: boolean }

/** Escolhe o servidor: online, com vaga, da mesma região se houver, e o menos ocupado (proporcionalmente). */
export function pickVideoServer(servers: VideoServer[], region = ''): VideoServer | null {
  const free = servers.filter(s => s.online && s.used < s.capacity);
  const near = free.filter(s => region && s.region.toLowerCase() === region.toLowerCase());
  const pool = near.length ? near : free;
  return [...pool].sort((a, b) => a.used / a.capacity - b.used / b.capacity || a.name.localeCompare(b.name))[0] ?? null;
}

/* ---------- Exibição ---------- */

/** "rtsp://portaria.exemplo.test:554/canal 1" sem usuário nem senha (para mostrar e copiar com segurança). */
export function connectionSummary(c: CameraConnection): string {
  switch (c.type) {
    case 'rtsp': return `rtsp://${c.host || '—'}:${c.port}${c.mainPath ? '/' + c.mainPath.replace(/^\//, '') : ''} · canal ${c.channel}`;
    case 'onvif': return `ONVIF ${c.host || '—'}:${c.port}`;
    case 'p2p': return `${c.vendor} P2P · série ${c.serial || '—'}`;
    default: return c.protocol === 'ftp' ? 'A câmera envia por FTP' : 'A câmera envia por RTMP';
  }
}

/** Partes do registro que mudaram (para o histórico de alterações). Não inclui senhas, que nunca estão no registro. */
export function changedFields(before: Partial<Camera>, after: Partial<Camera>): string[] {
  const labels: Partial<Record<keyof Camera, string>> = {
    name: 'nome', location: 'local', unitId: 'unidade', mode: 'tipo', connection: 'conexão', lan: 'rede local', recordingConfig: 'gravação',
    retention: 'dias guardados', algorithms: 'inteligência', address: 'endereço', lat: 'coordenadas', lng: 'coordenadas', region: 'região',
    point: 'ponto', defaultMosaic: 'mosaico padrão', actions: 'botões de ação', publicSystems: 'sistemas públicos', status: 'estado',
    manufacturer: 'fabricante', model: 'modelo', timezone: 'fuso horário', audio: 'áudio', ptz: 'PTZ', alarm: 'alarme', liveQuality: 'qualidade do ao vivo'
  };
  const out = new Set<string>();
  for (const key of Object.keys(labels) as Array<keyof Camera>) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) out.add(labels[key]!);
  }
  return [...out];
}
