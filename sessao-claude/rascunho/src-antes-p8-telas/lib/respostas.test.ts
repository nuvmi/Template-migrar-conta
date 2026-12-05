// Respostas do dono depois do Passo 5: preços editáveis, dois convênios de exemplo e órgãos verificados.
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_BILLING_RATES, applyBillingRates, billingRates, billingRatesProblem, retentionTier } from '../pages/plataforma/commercial';
import { publicSystemCatalog } from './cameraSetup';
import { agencyForEmail } from './requests';
import { seedCollections } from '../api/seed';

describe('tabela de preços editável', () => {
  afterEach(() => applyBillingRates(null));
  it('começa com a de exemplo e troca pela salva', () => {
    expect(billingRates.cameraBase).toBe(DEFAULT_BILLING_RATES.cameraBase);
    applyBillingRates({ ...DEFAULT_BILLING_RATES, cameraBase: 20, analytics: { ...DEFAULT_BILLING_RATES.analytics, facial: 30 }, retention: [{ days: 0, price: 0 }, { days: 30, price: 9 }] });
    expect(billingRates.cameraBase).toBe(20);
    expect(billingRates.analytics.facial).toBe(30);
    expect(retentionTier(20).price).toBe(9);
    applyBillingRates(null);
    expect(billingRates.cameraBase).toBe(12);
    expect(retentionTier(20).days).toBe(30);
  });
  it('recusa valor negativo e faixa maior mais barata', () => {
    expect(billingRatesProblem(DEFAULT_BILLING_RATES)).toBeNull();
    expect(billingRatesProblem({ ...DEFAULT_BILLING_RATES, cameraBase: -1 })?.[0]).toBe('rate-camera');
    expect(billingRatesProblem({ ...DEFAULT_BILLING_RATES, retention: [{ days: 7, price: 5 }, { days: 30, price: 3 }] })?.[0]).toBe('rate-ret-1');
  });
});

describe('convênios e órgãos verificados', () => {
  it('dois convênios de exemplo: Córtex e Detecta', () => {
    expect(publicSystemCatalog.map(s => s.label)).toEqual(['Córtex', 'Detecta']);
    const ids = new Set<string>(publicSystemCatalog.map(s => s.id));
    for (const r of seedCollections.resellers) for (const a of r.publicAgreements ?? []) expect(ids.has(a)).toBe(true);
  });
  it('e-mail oficial do órgão é verificado; outros não', () => {
    expect(agencyForEmail('r.lima@pm.exemplo.test')?.name).toBe('Polícia Militar');
    expect(agencyForEmail('x@sede.gcm.exemplo.test')?.id).toBe('gcm');
    expect(agencyForEmail('contato@prime.exemplo.test')).toBeNull();
    expect(agencyForEmail('fake@pm.exemplo.test.golpe.test')).toBeNull();
  });
});
