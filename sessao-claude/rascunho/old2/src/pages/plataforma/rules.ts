// Regras puras das telas de Plataforma (revendas, empresas e planos): contagens calculadas,
// uso x limite, planos permitidos, marca herdada e marca d'água. Sem React, para testar com Vitest.
import type { Brand, Camera, Company, CompanyType, Plan, Reseller, SecurityPolicy, Unit, User } from '../../api/types';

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

/** Status: [rótulo, tom do badge]. */
export const companyStatuses: Record<string, [string, string]> = {
  active: ['Ativa', 'success'], trial: ['Em avaliação', 'info'], suspended: ['Suspensa', 'warning'], inactive: ['Inativa', 'neutral']
};
export const resellerStatuses: Record<string, [string, string]> = {
  active: ['Ativa', 'success'], suspended: ['Suspensa', 'warning'], inactive: ['Inativa', 'neutral']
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

/** Carteira e câmeras em uso da revenda (soma das câmeras das empresas dela) diante do contratado. */
export function resellerUsage(reseller: Reseller, companies: Company[], cameras: Camera[]) {
  const portfolio = companiesOf(reseller.id, companies);
  const ids = new Set(portfolio.map(c => c.id));
  const used = cameras.filter(c => c.companyId && ids.has(c.companyId)).length;
  return { companies: portfolio.length, active: portfolio.filter(c => c.status === 'active').length, cameras: usage(used, reseller.limits?.cameras) };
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
