import { describe, expect, it } from 'vitest';
import { DEMO_DATE, seedCollections } from '../../api/seed';
import type { Company, Opportunity } from '../../api/types';
import { analyticLabels } from '../../lib/permissions';
import {
  addDays, approve, billingRates, cameraCharge, documentKind, estimateCsv, expiresWithin, formatBRL, invoiceCsv, invoiceStatus,
  monthLabel, normalizeDocument, opportunityConflict, opportunityStatus, partnerEstimate, retentionTier, sells
} from './commercial';

const { companies, cameras, plans, opportunities, invoices, resellers } = seedCollections;
const today = DEMO_DATE; // 2026-12-01
const plan = (id: string) => plans.find(p => p.id === id)!;
const camera = (id: string) => cameras.find(c => c.id === id)!;
const opp = (id: string) => opportunities.find(o => o.id === id)!;
const norm = (text: string) => text.replace(/\s/g, ' ');

describe('tabela de preços', () => {
  it('tem preço para cada analítico e faixas de gravação crescentes', () => {
    expect(Object.keys(billingRates.analytics).sort()).toEqual(Object.keys(analyticLabels).sort());
    const days = billingRates.retention.map(t => t.days);
    expect(days).toEqual([0, 7, 15, 30, 60, 90, 180, 366]);
  });

  it('usa a menor faixa que cobre os dias de gravação', () => {
    expect(retentionTier(0).days).toBe(0);
    expect(retentionTier(1).days).toBe(7);
    expect(retentionTier(30).days).toBe(30);
    expect(retentionTier(31).days).toBe(60);
    expect(retentionTier(366).days).toBe(366);
    expect(retentionTier(1000).days).toBe(366);
  });
});

describe('cobrança por câmera', () => {
  it('soma base, analíticos do plano e gravação', () => {
    const c = cameraCharge(camera('cam-01'), plan('pl-02'));
    expect(c).toMatchObject({ base: 12, analytics: 35, retention: 7, total: 54, retentionDays: 30, billed: true });
    expect(c.analyticKeys).toEqual(['perimeter', 'facial', 'plates', 'objects']);
  });

  it('câmera sem plano paga só a base e a gravação', () => {
    expect(cameraCharge(camera('cam-01'), null).total).toBe(19);
  });

  it('câmera com erro continua cobrada; sem gravação não paga a faixa', () => {
    const c = cameraCharge(camera('cam-12'), plan('pl-02'), companies.find(x => x.id === 'emp-01'));
    expect(c).toMatchObject({ billed: true, retention: 0, total: 37 });
  });

  it('câmera de empresa suspensa ou inativa não é cobrada', () => {
    for (const status of ['suspended', 'inactive']) {
      const c = cameraCharge(camera('cam-01'), plan('pl-02'), { status });
      expect(c).toMatchObject({ billed: false, total: 0 });
    }
    expect(cameraCharge(camera('cam-01'), plan('pl-02'), { status: 'trial' }).billed).toBe(true);
  });
});

describe('estimativa do parceiro', () => {
  it('calcula a estimativa do rev-01 com os dados de exemplo', () => {
    const e = partnerEstimate('rev-01', companies, cameras, plans);
    expect(e.counts).toMatchObject({ registered: 10, billed: 10, recording: 9, companies: 2 });
    expect(e.counts.byAnalytic).toMatchObject({ perimeter: 10, facial: 10, loss: 4, phone: 4 });
    expect(e.companiesTotal).toBe(19.8);
    expect(e.camerasTotal).toBe(307 + 276);
    expect(e.total).toBe(602.8);
    expect(e.companies.map(c => c.company.id)).toEqual(['emp-01', 'emp-02']);
  });

  it('empresa em avaliação é cobrada (rev-02)', () => {
    const e = partnerEstimate('rev-02', companies, cameras, plans);
    expect(e.counts).toMatchObject({ registered: 3, billed: 3, recording: 2, companies: 1 });
    expect(e.total).toBe(101.9);
  });

  it('empresa suspensa sai da cobrança, mas as câmeras continuam listadas', () => {
    const changed: Company[] = companies.map(c => (c.id === 'emp-02' ? { ...c, status: 'suspended' } : c));
    const e = partnerEstimate('rev-01', changed, cameras, plans);
    expect(e.counts).toMatchObject({ registered: 10, billed: 6, companies: 1 });
    expect(e.total).toBe(307 + 9.9);
  });

  it('integrador não tem empresas para cobrar', () => {
    expect(sells(resellers.find(r => r.id === 'rev-03'))).toBe(false);
    expect(sells(resellers.find(r => r.id === 'rev-01'))).toBe(true);
    expect(partnerEstimate('rev-03', companies, cameras, plans).total).toBe(0);
  });
});

describe('oportunidades', () => {
  it('normaliza o documento ignorando pontuação', () => {
    expect(normalizeDocument('00.000.000/0201-00')).toBe('00000000020100');
    expect(normalizeDocument(' 000.000.000-00 ')).toBe('00000000000');
    expect(documentKind('00.000.000/0201-00')).toBe('cnpj');
    expect(documentKind('000.000.000-00')).toBe('cpf');
    expect(documentKind('123')).toBeNull();
  });

  it('aprovada com a reserva vencida aparece como vencida', () => {
    expect(opportunityStatus(opp('opo-02'), today)).toBe('approved');
    expect(opportunityStatus(opp('opo-02'), '2027-02-01')).toBe('expired');
    expect(opportunityStatus(opp('opo-03'), today)).toBe('won');
  });

  it('aprova com validade de 90 dias', () => {
    const a = approve(opp('opo-01'), today);
    expect(a).toMatchObject({ status: 'approved', validUntil: '2027-03-01' });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('acusa CNPJ que já é cliente', () => {
    expect(opportunityConflict('00000000000100', 'rev-02', opportunities, companies, today)).toMatch(/já é cliente/);
  });

  it('acusa reserva aberta de outro parceiro', () => {
    expect(opportunityConflict('00.000.000/0201-00', 'rev-02', opportunities, companies, today)).toMatch(/aguardando aprovação/);
    expect(opportunityConflict('00.000.000/0202-00', 'rev-01', opportunities, companies, today)).toMatch(/aprovada.*31\/01\/2027/);
  });

  it('acusa registro aberto do mesmo parceiro e ignora o próprio registro', () => {
    expect(opportunityConflict('00.000.000/0201-00', 'rev-01', opportunities, companies, today)).toMatch(/já tem um registro aberto/);
    expect(opportunityConflict('00.000.000/0201-00', 'rev-01', opportunities, companies, today, 'opo-01')).toBeNull();
  });

  it('reservas vencidas, recusadas e fechadas não bloqueiam', () => {
    expect(opportunityConflict('00.000.000/0202-00', 'rev-01', opportunities, companies, '2027-02-01')).toBeNull();
    expect(opportunityConflict('00.000.000/0203-00', 'rev-02', opportunities, companies, today)).toBeNull();
    const rejectedOnly: Opportunity[] = opportunities.filter(o => o.id === 'opo-04');
    expect(opportunityConflict('00.000.000/0201-00', 'rev-01', rejectedOnly, companies, today)).toBeNull();
    expect(opportunityConflict('', 'rev-01', opportunities, companies, today)).toBeNull();
  });

  it('identifica reservas que vencem em breve', () => {
    expect(expiresWithin(opp('opo-02'), today, 15)).toBe(false);
    expect(expiresWithin(opp('opo-02'), '2027-01-20', 15)).toBe(true);
  });
});

describe('faturas e formatação', () => {
  it('formata mês, moeda e status', () => {
    expect(monthLabel('2026-11')).toBe('nov/2026');
    expect(norm(formatBRL(1234.5))).toBe('R$ 1.234,50');
    const open = invoices.find(i => i.id === 'fat-12')!;
    expect(invoiceStatus(open, today)).toBe('open');
    expect(invoiceStatus(open, '2026-12-11')).toBe('overdue');
  });

  it('gera CSV da fatura e da estimativa', () => {
    const csv = invoiceCsv(invoices.find(i => i.id === 'fat-06')!, 'Parceiro Centro-Oeste', today);
    expect(csv).toContain('Mês de referência;nov/2026');
    expect(csv).toContain('Valor (R$);578,80');
    const est = estimateCsv(partnerEstimate('rev-01', companies, cameras, plans), 'Parceiro Centro-Oeste', '2026-12', analyticLabels);
    expect(est).toContain('Total do mês (R$);602,80');
  });
});
