// Regras puras de Oportunidades e Cobrança (Plataforma). Sem React, para poder testar com o seed.
// A tabela de preços começa DE EXEMPLO e pode ser editada pela equipe NUVMI (Settings.billingRates).
import type { AnalyticKey, BillingRates, Camera, Company, Invoice, Opportunity, Plan, Reseller } from '../../api/types';

/** Tabela de preços de exemplo (R$ por mês). A equipe NUVMI troca pelos valores reais em Cobrança › Tabela de preços. */
export const DEFAULT_BILLING_RATES: BillingRates = {
  /** Por câmera cobrada (de empresa ativa ou em avaliação), esteja ela online, offline ou com erro. */
  cameraBase: 12,
  /** Adicional por câmera, para cada analítico liberado pelo plano da empresa. */
  analytics: { perimeter: 4, facial: 15, plates: 10, objects: 6, loss: 12, phone: 8 },
  /** Adicional por câmera conforme os dias de gravação: vale a menor faixa que cobre a retenção. */
  retention: [
    { days: 0, price: 0 },
    { days: 7, price: 2 },
    { days: 15, price: 4 },
    { days: 30, price: 7 },
    { days: 60, price: 12 },
    { days: 90, price: 16 },
    { days: 180, price: 28 },
    { days: 366, price: 50 }
  ],
  /** Por empresa cobrada (ativa ou em avaliação). */
  company: 9.9
};

const copyRates = (r: BillingRates): BillingRates => ({ cameraBase: r.cameraBase, analytics: { ...r.analytics }, retention: r.retention.map(t => ({ ...t })), company: r.company });

/** Tabela em uso. As contas leem daqui; applyBillingRates troca os valores quando chega a tabela salva. */
export const billingRates: BillingRates = copyRates(DEFAULT_BILLING_RATES);

/** Usa a tabela salva (ou volta para a de exemplo). Completa o que faltar com a de exemplo. */
export function applyBillingRates(saved: BillingRates | null | undefined) {
  const next = copyRates(DEFAULT_BILLING_RATES);
  if (saved) {
    if (Number.isFinite(saved.cameraBase)) next.cameraBase = saved.cameraBase;
    if (Number.isFinite(saved.company)) next.company = saved.company;
    for (const k of Object.keys(next.analytics) as AnalyticKey[]) if (Number.isFinite(saved.analytics?.[k])) next.analytics[k] = saved.analytics[k];
    if (Array.isArray(saved.retention) && saved.retention.length) next.retention = [...saved.retention].map(t => ({ days: t.days, price: t.price })).sort((a, b) => a.days - b.days);
  }
  Object.assign(billingRates, next);
}

/** A tabela é a de exemplo? */
export const isDefaultRates = (saved: BillingRates | null | undefined) => !saved;

/** Problema na tabela digitada: [campo, mensagem] ou null. */
export function billingRatesProblem(r: BillingRates): [string, string] | null {
  const bad = (v: number) => !Number.isFinite(v) || v < 0 || v > 100000;
  if (bad(r.cameraBase)) return ['rate-camera', 'Valor por câmera inválido.'];
  if (bad(r.company)) return ['rate-company', 'Valor por empresa inválido.'];
  for (const k of Object.keys(r.analytics) as AnalyticKey[]) if (bad(r.analytics[k])) return [`rate-an-${k}`, 'Valor de analítico inválido.'];
  for (let i = 0; i < r.retention.length; i++) {
    const t = r.retention[i];
    if (bad(t.price)) return [`rate-ret-${i}`, 'Valor da faixa de gravação inválido.'];
    if (i > 0 && t.price < r.retention[i - 1].price) return [`rate-ret-${i}`, 'Faixas com mais dias não podem custar menos.'];
  }
  return null;
}

export const analyticOrder = Object.keys(billingRates.analytics) as AnalyticKey[];

/** Status de empresa que gera cobrança. Suspensa e inativa não são cobradas. */
export const BILLABLE_COMPANY = ['active', 'trial'];
export const isBillableCompany = (company: Pick<Company, 'status'> | null | undefined) => !!company && BILLABLE_COMPANY.includes(company.status);

const round2 = (value: number) => Math.round(value * 100) / 100;

export const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
/** "R$ 1.234,50" */
export const formatBRL = (value: number) => brl.format(Number.isFinite(value) ? value : 0);

/** CNPJ/CPF sem pontuação nem espaços, em maiúsculas (aceita o CNPJ alfanumérico). */
export const normalizeDocument = (value: unknown) => String(value ?? '').replace(/[^0-9a-z]/gi, '').toUpperCase();

/** CPF (11) ou CNPJ (14) pelo tamanho, sem verificar dígitos. */
export function documentKind(value: string): 'cpf' | 'cnpj' | null {
  const key = normalizeDocument(value);
  if (key.length === 11 && /^\d+$/.test(key)) return 'cpf';
  if (key.length === 14) return 'cnpj';
  return null;
}

/** Faixa de gravação: a menor faixa ≥ retenção (acima da maior, usa a maior). */
export function retentionTier(days: number) {
  const value = Math.max(0, Number(days) || 0);
  const tiers = billingRates.retention;
  return tiers.find(t => t.days >= value) ?? tiers[tiers.length - 1];
}

/**
 * Analíticos cobrados numa câmera: os algoritmos ligados nela que o plano libera, mais o atendente IA
 * (que vale para a empresa toda). Registro antigo, sem a lista de algoritmos: todos os do plano.
 * As chaves dos algoritmos da câmera são as mesmas dos analíticos do plano.
 */
export function billedAnalytics(camera: { algorithms?: Array<{ key: string; enabled: boolean }> }, plan: Pick<Plan, 'analytics'> | null | undefined): AnalyticKey[] {
  const allowed = analyticOrder.filter(k => plan?.analytics?.includes(k));
  if (!Array.isArray(camera.algorithms)) return allowed;
  const on = new Set(camera.algorithms.filter(a => a.enabled).map(a => a.key));
  return allowed.filter(k => on.has(k) || k === 'phone');
}

export interface CameraCharge { base: number; analytics: number; retention: number; total: number; analyticKeys: AnalyticKey[]; retentionDays: number; billed: boolean }

/**
 * Valor do mês de uma câmera: base + analíticos liberados pelo plano + faixa de gravação.
 * Câmera offline ou com erro continua cobrada. Com `company` suspensa/inativa, não é cobrada.
 * Câmera sem gravação ligada não paga a faixa de gravação. Só os algoritmos ligados na câmera são cobrados.
 */
export function cameraCharge(camera: Pick<Camera, 'retention' | 'recording'> & { status?: string; algorithms?: Camera['algorithms'] }, plan: Pick<Plan, 'analytics'> | null | undefined, company?: Pick<Company, 'status'> | null): CameraCharge {
  const analyticKeys = billedAnalytics(camera, plan);
  const retentionDays = camera.recording === false ? 0 : Math.max(0, Number(camera.retention) || 0);
  // Rascunho não conta no plano nem na cobrança até ser ativado.
  if ((company !== undefined && !isBillableCompany(company)) || camera.status === 'draft') {
    return { base: 0, analytics: 0, retention: 0, total: 0, analyticKeys, retentionDays, billed: false };
  }
  const base = billingRates.cameraBase;
  const analytics = round2(analyticKeys.reduce((t, k) => t + billingRates.analytics[k], 0));
  const retention = retentionTier(retentionDays).price;
  return { base, analytics, retention, total: round2(base + analytics + retention), analyticKeys, retentionDays, billed: true };
}

export interface CameraLine { camera: Camera; company: Company; plan: Plan | null; charge: CameraCharge }
export interface CompanyLine { company: Company; plan: Plan | null; cameras: number; camerasTotal: number; fee: number; total: number; billed: boolean }
export interface PartnerEstimate {
  total: number;
  camerasTotal: number;
  companiesTotal: number;
  cameras: CameraLine[];
  companies: CompanyLine[];
  counts: {
    /** Câmeras cadastradas nas empresas do parceiro. */
    registered: number;
    /** Câmeras que entram na cobrança. */
    billed: number;
    /** Câmeras cobradas com gravação ligada. */
    recording: number;
    /** Câmeras cobradas com cada analítico. */
    byAnalytic: Record<AnalyticKey, number>;
    /** Empresas cobradas (ativas ou em avaliação). */
    companies: number;
  };
}

/** Estimativa do mês de um parceiro que vende: empresas em que ele é a revenda (Company.resellerId). */
export function partnerEstimate(partnerId: string, companies: Company[], cameras: Camera[], plans: Plan[]): PartnerEstimate {
  const own = companies.filter(c => c.resellerId === partnerId);
  const byAnalytic = Object.fromEntries(analyticOrder.map(k => [k, 0])) as Record<AnalyticKey, number>;
  const cameraLines: CameraLine[] = [];
  const companyLines: CompanyLine[] = own.map(company => {
    const plan = plans.find(p => p.id === company.planId) ?? null;
    const list = cameras.filter(c => c.companyId === company.id);
    let camerasTotal = 0;
    for (const camera of list) {
      const charge = cameraCharge(camera, plan, company);
      cameraLines.push({ camera, company, plan, charge });
      camerasTotal += charge.total;
    }
    const billed = isBillableCompany(company);
    const fee = billed ? billingRates.company : 0;
    return { company, plan, cameras: list.length, camerasTotal: round2(camerasTotal), fee, total: round2(camerasTotal + fee), billed };
  });
  const billedLines = cameraLines.filter(l => l.charge.billed);
  for (const line of billedLines) for (const k of line.charge.analyticKeys) byAnalytic[k] += 1;
  const camerasTotal = round2(cameraLines.reduce((t, l) => t + l.charge.total, 0));
  const companiesTotal = round2(companyLines.reduce((t, l) => t + l.fee, 0));
  return {
    total: round2(camerasTotal + companiesTotal),
    camerasTotal,
    companiesTotal,
    cameras: cameraLines,
    companies: companyLines,
    counts: {
      registered: cameraLines.length,
      billed: billedLines.length,
      recording: billedLines.filter(l => l.charge.retentionDays > 0).length,
      byAnalytic,
      companies: companyLines.filter(l => l.billed).length
    }
  };
}

/** O parceiro vende (revenda ou revenda e integrador). Só quem vende é cobrado aqui. */
export const sells = (partner: Pick<Reseller, 'kind'> | null | undefined) => partner?.kind === 'revenda' || partner?.kind === 'revenda-integrador';

/* ------------------------------------------------------------------ datas */

/** Soma dias a uma data AAAA-MM-DD (sem fuso). */
export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "2026-11" → "nov/2026" */
export function monthLabel(month: string) {
  const [y, m] = month.split('-');
  const name = MONTHS[Number(m) - 1];
  return name && y ? `${name}/${y}` : month;
}

/** "01/12/2026" */
export const brDate = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

/* ------------------------------------------------------------ oportunidades */

export const RESERVATION_DAYS = 90;
export type OpportunityStatus = 'pending' | 'approved' | 'rejected' | 'won' | 'expired';

/** Status efetivo: aprovada com a reserva vencida (validUntil < hoje) vira 'expired'. */
export function opportunityStatus(o: Pick<Opportunity, 'status' | 'validUntil'>, today: string): OpportunityStatus | string {
  if (o.status === 'approved' && o.validUntil && o.validUntil < today) return 'expired';
  return o.status;
}

/** Pendente ou aprovada e dentro da validade: bloqueia o mesmo cliente para outros parceiros. */
export const isOpenOpportunity = (o: Pick<Opportunity, 'status' | 'validUntil'>, today: string) => {
  const s = opportunityStatus(o, today);
  return s === 'pending' || s === 'approved';
};

/**
 * Motivo para não registrar/aprovar a oportunidade, ou null.
 * - o CNPJ/CPF já é cliente (empresa cadastrada);
 * - outro parceiro tem reserva pendente ou aprovada e válida para o mesmo documento;
 * - o mesmo parceiro já tem um registro aberto para o documento.
 */
export function opportunityConflict(document: string, partnerId: string, opportunities: Opportunity[], companies: Company[], today: string, exceptId?: string): string | null {
  const key = normalizeDocument(document);
  if (!key) return null;
  const client = companies.find(c => normalizeDocument(c.document) === key);
  if (client) return `Este CNPJ/CPF já é cliente da plataforma (${client.name}). Não é possível reservá-lo.`;
  const open = opportunities.filter(o => o.id !== exceptId && normalizeDocument(o.document) === key && isOpenOpportunity(o, today));
  const other = open.find(o => o.partnerId !== partnerId);
  if (other) {
    const s = opportunityStatus(other, today);
    return s === 'approved'
      ? `Outro parceiro já tem uma reserva aprovada para este CNPJ/CPF, válida até ${brDate(other.validUntil)}.`
      : 'Outro parceiro já registrou este CNPJ/CPF e o pedido está aguardando aprovação da NUVMI.';
  }
  if (open.length) return 'Este parceiro já tem um registro aberto para este CNPJ/CPF. Acompanhe o registro existente.';
  return null;
}

/** Aprova: a reserva vale por 90 dias a partir de hoje. */
export function approve<T extends Opportunity>(o: T, today: string): T {
  return { ...o, status: 'approved', validUntil: addDays(today, RESERVATION_DAYS), decisionNote: undefined };
}

/** Reserva aprovada e válida que vence em até `days` dias. */
export const expiresWithin = (o: Opportunity, today: string, days: number) =>
  opportunityStatus(o, today) === 'approved' && !!o.validUntil && daysBetween(today, o.validUntil) <= days;

/* ------------------------------------------------------------------ faturas */

/** Status efetivo: em aberto com vencimento passado = atrasada. */
export function invoiceStatus(invoice: Pick<Invoice, 'status' | 'dueDate'>, today: string) {
  if (invoice.status === 'open' && invoice.dueDate < today) return 'overdue';
  return invoice.status;
}

const csvCell = (value: string | number) => {
  const text = typeof value === 'number' ? value.toFixed(2).replace('.', ',') : String(value);
  return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
/** CSV com ";" e vírgula decimal (abre direto em planilhas em português). */
export const toCsv = (rows: Array<Array<string | number>>) => `﻿${rows.map(r => r.map(csvCell).join(';')).join('\n')}\n`;

const invoiceStatusText: Record<string, string> = { paid: 'Paga', open: 'Em aberto', overdue: 'Atrasada' };

export function invoiceCsv(invoice: Invoice, partnerName: string, today: string) {
  return toCsv([
    ['Fatura', invoice.id],
    ['Parceiro', partnerName],
    ['Mês de referência', monthLabel(invoice.month)],
    ['Vencimento', brDate(invoice.dueDate)],
    ['Câmeras cobradas', String(invoice.cameras)],
    ['Valor (R$)', invoice.amount],
    ['Status', invoiceStatusText[invoiceStatus(invoice, today)] ?? 'Indefinido']
  ]);
}

export function estimateCsv(estimate: PartnerEstimate, partnerName: string, month: string, labels: Record<AnalyticKey, string>) {
  const rows: Array<Array<string | number>> = [
    ['Estimativa', `${partnerName} · ${monthLabel(month)}`],
    ['Tabela de preços de exemplo'],
    [],
    ['Câmera', 'Empresa', 'Analíticos', 'Dias de gravação', 'Base (R$)', 'Analíticos (R$)', 'Gravação (R$)', 'Total (R$)']
  ];
  for (const l of estimate.cameras) {
    rows.push([l.camera.name, l.company.name, l.charge.analyticKeys.map(k => labels[k] ?? k).join(', '), String(l.charge.retentionDays),
      l.charge.base, l.charge.analytics, l.charge.retention, l.charge.total]);
  }
  rows.push([], ['Empresa', 'Plano', 'Câmeras', 'Câmeras (R$)', 'Empresa (R$)', 'Total (R$)']);
  for (const l of estimate.companies) rows.push([l.company.name, l.plan?.name ?? 'Sem plano', String(l.cameras), l.camerasTotal, l.fee, l.total]);
  rows.push([], ['Total do mês (R$)', estimate.total]);
  return toCsv(rows);
}
