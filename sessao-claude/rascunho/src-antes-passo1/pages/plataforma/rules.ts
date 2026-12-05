// Regras puras das telas de Plataforma (parceiros, empresas e planos): tipo do parceiro, contagens calculadas,
// uso x limite, planos permitidos, marca herdada, marca d'água, canais e webhooks. Sem React, para testar com Vitest.
import type {
  Brand, Camera, Company, CompanyType, PartnerChannel, PartnerKind, Plan, Reseller, SecurityPolicy, Unit, User, Webhook, WebhookEvent
} from '../../api/types';

export const number = new Intl.NumberFormat('pt-BR');
export const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Tamanho máximo do logotipo enviado (em bytes). */
export const MAX_LOGO_BYTES = 300 * 1024;

export const companyTypes: Record<CompanyType, { label: string; icon: string }> = {
  empresa: { label: 'Empresa', icon: 'building' },
  condominio: { label: 'Condomínio', icon: 'home' },
  grupo: { label: 'Grupo empresarial', icon: 'layers' },
  residencial: { label: 'Residencial', icon: 'user' }
};
export const companyTypeKeys = Object.keys(companyTypes) as CompanyType[];
export const typeLabel = (type: string) => companyTypes[type as CompanyType]?.label ?? 'Empresa';
/** Tipos com moradores: só eles têm blocos e apartamentos. */
export const usesHousing = (type: string) => type === 'condominio' || type === 'residencial';

/** Status: [rótulo, tom do badge]. */
export const companyStatuses: Record<string, [string, string]> = {
  active: ['Ativa', 'success'], trial: ['Em avaliação', 'info'], suspended: ['Suspensa', 'warning'], inactive: ['Inativa', 'neutral']
};
/** Status do parceiro (masculino: "o parceiro"). */
export const resellerStatuses: Record<string, [string, string]> = {
  active: ['Ativo', 'success'], suspended: ['Suspenso', 'warning'], inactive: ['Inativo', 'neutral']
};
export const statusLabel = (map: Record<string, [string, string]>, status: string) => map[status]?.[0] ?? 'Indefinido';

export const termsLabels: Record<Brand['terms'], string> = {
  system: 'Só o termo da NUVMI', own: 'Só o termo próprio', both: 'Os dois termos'
};

export const defaultSecurity: SecurityPolicy = { mfa: 'optional', maxSessions: 3, lockAfter: 5, idleMinutes: 30 };
export const defaultBrand = (color = '#00776B'): Brand => ({ logo: '', color, watermark: '{nome} · {data}', terms: 'system', termsText: '' });

/** Opções de bloqueio por tentativas, sem repetir o valor atual quando ele já está na lista. */
export function lockOptions(current?: number) {
  const values = [0, 3, 5, 10];
  if (current !== undefined && Number.isInteger(current) && current > 0 && !values.includes(current)) values.push(current);
  return [...new Set(values)].sort((a, b) => a - b).map(value => ({
    value: String(value), label: value === 0 ? 'Não bloquear' : `Após ${value} tentativas`
  }));
}

/** Tipos de parceiro: o que cada um faz. */
export const partnerKinds: Record<PartnerKind, { label: string; description: string; icon: string }> = {
  revenda: { label: 'Revenda', description: 'Vende a plataforma com marca própria, tem carteira de empresas, cria planos e tem limites contratados da NUVMI.', icon: 'store' },
  integrador: { label: 'Integrador', description: 'Instala e mantém as câmeras das empresas que atende. Não vende nem cria planos.', icon: 'tool' },
  'revenda-integrador': { label: 'Revenda e integrador', description: 'Faz os dois: vende para a carteira e cuida da instalação e manutenção das câmeras.', icon: 'handshake' }
};
export const partnerKindKeys = Object.keys(partnerKinds) as PartnerKind[];
/** Tipo válido do parceiro (cadastros antigos sem tipo eram revendas). */
export const kindOf = (kind: string | null | undefined): PartnerKind => (kind && kind in partnerKinds ? kind as PartnerKind : 'revenda');
export const kindLabel = (kind: string | null | undefined) => partnerKinds[kindOf(kind)].label;
/** Vende a plataforma (carteira, planos, limites). */
export const sells = (kind: string | null | undefined) => kindOf(kind) !== 'integrador';
/** Instala e mantém câmeras. */
export const installs = (kind: string | null | undefined) => kindOf(kind) !== 'revenda';
/** Filtro de tipo da lista: revenda-integrador entra nos dois. Filtro vazio ou desconhecido = todos. */
export function kindMatches(kind: string | null | undefined, filter: string) {
  if (filter === 'revenda') return sells(kind);
  if (filter === 'integrador') return installs(kind);
  return true;
}
/** Empresas atendidas (instalação e manutenção) pelo parceiro. */
export const servedBy = (partnerId: string, companies: Company[]) => companies.filter(c => c.integratorId === partnerId);

/** Câmeras com problema (offline ou com erro) nas empresas atendidas: fila de manutenção. */
export function maintenanceQueue(partnerId: string, companies: Company[], cameras: Camera[]) {
  const ids = new Set(servedBy(partnerId, companies).map(c => c.id));
  return cameras.filter(c => c.companyId && ids.has(c.companyId) && (c.status === 'offline' || c.status === 'error'));
}

export const channelKeys = ['sms', 'whatsapp', 'telegram'] as const;
export type ChannelKey = (typeof channelKeys)[number];
export const channelLabels: Record<ChannelKey, { label: string; icon: string; sender: string; placeholder: string }> = {
  sms: { label: 'SMS', icon: 'phone', sender: 'Remetente', placeholder: 'Ex.: Parceiro Exemplo' },
  whatsapp: { label: 'WhatsApp', icon: 'send', sender: 'Número remetente', placeholder: '+55 (00) 0000-0000' },
  telegram: { label: 'Telegram', icon: 'send', sender: 'Nome do bot', placeholder: '@exemplo_bot' }
};
export const blankChannel = (): PartnerChannel => ({ enabled: false, sender: '', keyConfigured: false });

/** Intervalos do aviso de câmera com problema (minutos). */
export const problemAlertOptions = [
  { value: 30, label: 'A cada 30 minutos' }, { value: 60, label: 'A cada 1 hora' }, { value: 120, label: 'A cada 2 horas' },
  { value: 360, label: 'A cada 6 horas' }, { value: 720, label: 'A cada 12 horas' }, { value: 1440, label: 'A cada 24 horas' }
];
export function problemAlertLabel(minutes: number) {
  const known = problemAlertOptions.find(o => o.value === minutes);
  if (known) return known.label;
  return minutes >= 60 && minutes % 60 === 0 ? `A cada ${minutes / 60} h` : `A cada ${minutes} minutos`;
}

export const webhookEvents: Record<WebhookEvent, string> = {
  'event.created': 'Ocorrência nova', 'event.updated': 'Ocorrência atualizada', 'camera.offline': 'Câmera ficou offline', 'camera.online': 'Câmera voltou'
};
export const webhookEventKeys = Object.keys(webhookEvents) as WebhookEvent[];

/** Endereço próprio: nome de domínio (sem http, caminho ou porta). Vazio é aceito. */
export function isHostname(value: string) {
  const v = String(value ?? '').trim().toLowerCase();
  if (!v) return true;
  if (v.length > 253 || !v.includes('.')) return false;
  return v.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) && /[a-z]/.test(v.split('.').pop()!);
}

/** Endereço https:// válido. `optional` aceita vazio. */
export function isHttpsUrl(value: string, optional = false) {
  const v = String(value ?? '').trim();
  if (!v) return optional;
  if (!/^https:\/\//i.test(v)) return false;
  try { const url = new URL(v); return url.protocol === 'https:' && isHostname(url.hostname) && url.hostname.length > 0; } catch { return false; }
}

/** Problema de um webhook (ou null): nome, URL https e pelo menos um evento. */
export function webhookProblem(hook: Pick<Webhook, 'name' | 'url' | 'events'>) {
  if (!hook.name.trim()) return 'Dê um nome ao webhook.';
  if (!isHttpsUrl(hook.url)) return 'O endereço do webhook precisa começar com https:// e ser válido.';
  if (!hook.events.length) return 'Escolha pelo menos um evento para o webhook.';
  return null;
}

/** Token aleatório da API (hexadecimal). `bytes` = aleatoriedade, para testar. */
export function generateToken(bytes?: Uint8Array) {
  const data = bytes ?? crypto.getRandomValues(new Uint8Array(24));
  return 'nvm_' + Array.from(data, b => b.toString(16).padStart(2, '0')).join('');
}
/** Só os 4 últimos caracteres ficam guardados. */
export const tokenHint = (token: string) => String(token ?? '').slice(-4);

/** Uso diante de um limite. `limit` 0 ou ausente = sem limite definido. */
export interface Usage { used: number; limit: number; percent: number; over: boolean; near: boolean }

export function usage(used: number, limit: number | null | undefined): Usage {
  const max = Math.max(0, Number(limit) || 0);
  const percent = max ? Math.round((used / max) * 100) : 0;
  return { used, limit: max, percent, over: max > 0 && used > max, near: max > 0 && used <= max && percent >= 85 };
}

export const usageTone = (u: Usage) => (u.over ? 'danger' : u.near ? 'warning' : 'success');

export const camerasOf = (companyId: string, cameras: Camera[]) => cameras.filter(c => c.companyId === companyId);
export const usersOf = (companyId: string, users: User[]) => users.filter(u => u.companyId === companyId);
export const companiesOf = (resellerId: string | null, companies: Company[]) => companies.filter(c => (c.resellerId ?? null) === resellerId);
export const plansOf = (resellerId: string | null, plans: Plan[]) => plans.filter(p => (p.resellerId ?? null) === resellerId);

/** Câmeras e usuários da empresa diante do plano. */
export function companyUsage(company: Company, plan: Plan | null | undefined, cameras: Camera[], users: User[]) {
  const own = camerasOf(company.id, cameras);
  const retention = own.reduce((max, c) => Math.max(max, Number(c.retention) || 0), 0);
  return {
    cameras: usage(own.length, plan?.maxCameras),
    users: usage(usersOf(company.id, users).length, plan?.maxUsers),
    retention: usage(retention, plan?.retentionDays)
  };
}

/**
 * Carteira e câmeras em uso do parceiro (soma das câmeras das empresas da carteira) diante do contratado,
 * mais as empresas que ele atende como integrador. Quem só instala não tem carteira nem limite.
 */
export function resellerUsage(reseller: Reseller, companies: Company[], cameras: Camera[]) {
  const selling = sells(reseller.kind);
  const portfolio = selling ? companiesOf(reseller.id, companies) : [];
  const ids = new Set(portfolio.map(c => c.id));
  const used = cameras.filter(c => c.companyId && ids.has(c.companyId)).length;
  return {
    companies: portfolio.length, active: portfolio.filter(c => c.status === 'active').length,
    served: installs(reseller.kind) ? servedBy(reseller.id, companies).length : 0,
    cameras: usage(used, selling ? reseller.limits?.cameras : 0)
  };
}

/** Quantas empresas usam o plano. */
export const planCompanies = (planId: string, companies: Company[]) => companies.filter(c => c.planId === planId);

/**
 * Planos que a empresa pode escolher: só os da revenda dela (ou os da NUVMI, se for cliente direto),
 * ativos, mais o plano atual mesmo que tenha sido desativado.
 */
export function plansAllowed(resellerId: string | null, plans: Plan[], currentPlanId?: string | null) {
  return plansOf(resellerId, plans).filter(p => p.active || p.id === currentPlanId);
}

/** Pode mudar o plano para este? Devolve o motivo do bloqueio ou null. */
export function planChoiceProblem(resellerId: string | null, plan: Plan | null | undefined) {
  if (!plan) return null;
  if ((plan.resellerId ?? null) !== resellerId) return resellerId ? 'Este plano não pertence à revenda escolhida.' : 'Clientes diretos só podem usar planos da NUVMI.';
  return null;
}

/** Remove pontuação e espaços para comparar CPF/CNPJ. */
export const normalizeDocument = (value: unknown) => String(value ?? '').replace(/[.\s/-]/g, '').toLowerCase();

export function documentTaken(document: string, rows: Array<{ id: string; document: string }>, exceptId?: string) {
  const normalized = normalizeDocument(document);
  return !!normalized && rows.some(row => row.id !== exceptId && normalizeDocument(row.document) === normalized);
}

/** Câmeras ligadas à unidade (a unidade não pode ser removida enquanto houver alguma). */
export const unitCameras = (companyId: string | undefined, unitId: string, cameras: Camera[]) =>
  cameras.filter(c => c.unitId === unitId && (!companyId || c.companyId === companyId));

/** Lista de unidades válida: nomes preenchidos e sem repetição. Devolve o problema ou null. */
export function unitsProblem(units: Unit[]) {
  const names = units.map(u => u.name.trim());
  if (names.some(n => !n)) return 'Dê um nome para cada unidade.';
  const seen = new Set<string>();
  for (const n of names) {
    const key = n.toLocaleLowerCase('pt-BR');
    if (seen.has(key)) return `Há duas unidades chamadas "${n}".`;
    seen.add(key);
  }
  return null;
}

/** Marca que vale para a empresa: a própria, a da revenda ou nenhuma (cliente direto sem marca = NUVMI). */
export function effectiveBrand(company: Pick<Company, 'brand'>, reseller: Reseller | null | undefined): { brand: Brand | null; source: 'own' | 'reseller' | 'platform' } {
  if (company.brand) return { brand: company.brand, source: 'own' };
  if (reseller?.brand) return { brand: reseller.brand, source: 'reseller' };
  return { brand: null, source: 'platform' };
}

export interface WatermarkValues { id: string; nome: string; email: string; data: string }

/** Troca {id}, {nome}, {email} e {data} pelos valores. Variáveis desconhecidas ficam como estão. */
export function renderWatermark(template: string, values: WatermarkValues) {
  return String(template ?? '').replace(/\{(id|nome|email|data)\}/g, (_, key: keyof WatermarkValues) => values[key]);
}

/** Variáveis desconhecidas usadas na marca d'água (ex.: {cpf}). */
export const unknownVariables = (template: string) =>
  [...String(template ?? '').matchAll(/\{([^}]*)\}/g)].map(m => m[1]).filter(v => !['id', 'nome', 'email', 'data'].includes(v));

/** Bytes de um data URL (base64). */
export function dataUrlBytes(url: string) {
  const comma = url.indexOf(',');
  if (!url.startsWith('data:') || comma < 0) return 0;
  const body = url.slice(comma + 1);
  if (!/;base64$/.test(url.slice(0, comma))) return decodeURIComponent(body).length;
  const padding = body.endsWith('==') ? 2 : body.endsWith('=') ? 1 : 0;
  return Math.floor((body.length * 3) / 4) - padding;
}

export const isHexColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

/** Volta ao status anterior ao reativar (padrão das telas antigas). */
export function toggleSuspension<T extends { status: string; previousStatus?: string }>(item: T, valid: string[]) {
  if (item.status === 'suspended') {
    const back = item.previousStatus && item.previousStatus !== 'suspended' && valid.includes(item.previousStatus) ? item.previousStatus : 'active';
    return { status: back, previousStatus: undefined };
  }
  return { status: 'suspended', previousStatus: item.status };
}

/** Novo id de unidade que não colide com os existentes. */
export function newUnitId(units: Unit[]) {
  let id = '';
  do { id = `un-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; } while (units.some(u => u.id === id));
  return id;
}

/** Inteiro dentro do intervalo (texto vazio = inválido). */
export function intWithin(value: unknown, min: number, max: number) {
  const text = String(value ?? '').trim();
  const n = Number(text);
  return !!text && Number.isInteger(n) && n >= min && n <= max;
}

/** Preço em texto pt-BR ("199,90" ou "1.490,00") para número. */
export function parsePrice(value: string) {
  const text = String(value ?? '').trim().replace(/^R\$\s*/, '');
  if (!text) return NaN;
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  return /^\d+(\.\d{1,2})?$/.test(normalized) ? Number(normalized) : NaN;
}

export const priceInput = (value: number) => (Number.isFinite(value) ? value.toFixed(2).replace('.', ',') : '');
