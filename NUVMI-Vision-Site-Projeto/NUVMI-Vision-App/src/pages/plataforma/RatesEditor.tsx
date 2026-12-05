// Tabela de preços da cobrança: começa com valores de exemplo e a equipe NUVMI troca pelos reais.
import { useState } from 'react';
import { useSettings } from '../../api/hooks';
import type { AnalyticKey, BillingRates } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Icon } from '../../components/ui';
import { analyticLabels } from '../../lib/permissions';
import { DEFAULT_BILLING_RATES, analyticOrder, billingRates, billingRatesProblem, formatBRL } from './commercial';

/** Aviso no topo da Cobrança, com o botão de editar para a equipe NUVMI. */
export function RatesNotice({ canEdit, demo }: { canEdit: boolean; demo: boolean }) {
  const { data: settings } = useSettings();
  const { openModal } = useFeedback();
  const custom = !!settings?.billingRates;
  return (
    <p className="cm-notice"><Icon name="info" size={16} /><span>
      {custom ? 'Tabela de preços definida pela NUVMI.' : 'Tabela de preços de exemplo, até a NUVMI colocar os valores reais.'}
      {demo && ' Demonstração: os valores são calculados com os cadastros de exemplo.'}
      {canEdit && <> <button type="button" className="link" onClick={() => openModal({ title: 'Tabela de preços', body: <RatesForm />, wide: true })}>Editar tabela de preços</button></>}
    </span></p>
  );
}

const num = (v: string) => (v.trim() === '' ? NaN : Number(v.replace(',', '.')));
const show = (v: number) => String(v).replace('.', ',');

function RatesForm() {
  const { data: settings, update } = useSettings();
  const { toast, closeModal, confirm } = useFeedback();
  const start = settings?.billingRates ?? billingRates;
  const [camera, setCamera] = useState(show(start.cameraBase));
  const [company, setCompany] = useState(show(start.company));
  const [analytics, setAnalytics] = useState<Record<AnalyticKey, string>>(() => Object.fromEntries(analyticOrder.map(k => [k, show(start.analytics[k])])) as Record<AnalyticKey, string>);
  const [tiers, setTiers] = useState(() => start.retention.map(t => ({ days: t.days, price: show(t.price) })));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const rates: BillingRates = {
      cameraBase: num(camera), company: num(company),
      analytics: Object.fromEntries(analyticOrder.map(k => [k, num(analytics[k])])) as Record<AnalyticKey, number>,
      retention: tiers.map(t => ({ days: t.days, price: num(t.price) }))
    };
    const problem = billingRatesProblem(rates);
    if (problem) { toast(problem[1], 'warning'); document.getElementById(problem[0])?.focus(); return; }
    setBusy(true);
    try { await update({ billingRates: rates }); toast('Tabela de preços salva. As estimativas já usam os valores novos.', 'success'); closeModal(); }
    catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível salvar.', 'danger'); }
    finally { setBusy(false); }
  };
  const reset = () => confirm({
    title: 'Voltar para a tabela de exemplo?', body: 'As estimativas voltam a usar os valores de exemplo. Faturas já emitidas não mudam.', label: 'Voltar ao exemplo',
    async onConfirm() { await update({ billingRates: null }); toast('Tabela de exemplo de volta.', 'success'); closeModal(); }
  });

  const field = (id: string, label: string, value: string, set: (v: string) => void, hint?: string) => (
    <label className="cm-rate" htmlFor={id}>
      <span>{label}{hint && <small className="muted"> {hint}</small>}</span>
      <span className="cm-rate-input"><small>R$</small><input id={id} inputMode="decimal" value={value} onChange={e => set(e.target.value)} /></span>
    </label>
  );

  return (
    <div className="section-stack">
      <p className="muted">Valores em reais por mês. Valem para as estimativas a partir de agora; faturas já emitidas não mudam. A troca fica no registro de atividades.</p>
      <div className="cm-rate-grid">
        <section>
          <h3 className="cm-rate-title">Base</h3>
          {field('rate-camera', 'Por câmera', camera, setCamera, '(online, offline ou com erro)')}
          {field('rate-company', 'Por empresa', company, setCompany, '(ativa ou em avaliação)')}
          <h3 className="cm-rate-title">Analíticos (por câmera)</h3>
          {analyticOrder.map(k => field(`rate-an-${k}`, analyticLabels[k] ?? k, analytics[k], v => setAnalytics(a => ({ ...a, [k]: v }))))}
        </section>
        <section>
          <h3 className="cm-rate-title">Dias de gravação (por câmera)</h3>
          {tiers.map((t, i) => field(`rate-ret-${i}`, t.days ? `Até ${t.days} dias` : 'Sem gravação', t.price, v => setTiers(list => list.map((x, j) => (j === i ? { ...x, price: v } : x)))))}
          <p className="muted small">Vale a menor faixa que cobre os dias da câmera. Exemplo atual: {formatBRL(DEFAULT_BILLING_RATES.cameraBase)} por câmera.</p>
        </section>
      </div>
      <div className="pl-form-actions">
        {settings?.billingRates && <Button onClick={reset}>Voltar ao exemplo</Button>}
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="primary" icon="save" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar tabela'}</Button>
      </div>
    </div>
  );
}
