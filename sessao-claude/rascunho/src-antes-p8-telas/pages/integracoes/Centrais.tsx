// Centrais de monitoramento da empresa (/integracoes/centrais). Antes ficava em Minha empresa; lá ficou só um link.
// Usa as mesmas peças e a mesma gravação (companies.monitoring + Registro de atividades) da tela da empresa.
import { useState } from 'react';
import { Link } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { Company } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Card, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { MonitoringFields, centralKindLabel, centralsForCompany, monitoringDraft, monitoringProblem, monitoringRecord, type MonitoringDraft } from '../plataforma/Centrals';
import { FormSection } from '../plataforma/shared';
import { IgStateBadge, IntegrationTabs, IntegrationsNoAccess, useIntegrationCompany, type IgState } from './Central';

export function CentralsPage() {
  const { can } = useMyPermissions();
  const scope = useIntegrationCompany();
  if (!can('integrations.view')) return <IntegrationsNoAccess title="Centrais de monitoramento" />;
  if (scope.loading) return <Loading />;
  return (
    <div className="section-stack ig-page">
      <PageHeader title="Centrais de monitoramento" description="Para qual central (SigmaWeb e outras) vão os disparos das regras de alarme desta empresa." />
      <div className="ig-bar"><IntegrationTabs active="centrais" qs={scope.qs} />{scope.picker}</div>
      {scope.company ? <CentralBody key={scope.company.id} company={scope.company} qs={scope.qs} />
        : <Card><EmptyState title="Nenhuma empresa" description="Sua conta não está ligada a uma empresa." /></Card>}
    </div>
  );
}

function CentralBody({ company, qs }: { company: Company; qs: string }) {
  const { toast } = useFeedback();
  const { can } = useMyPermissions();
  const { data: centrals } = useCollection('centrals');
  const { data: resellers } = useCollection('resellers');
  const { update, isSaving } = useCollectionActions('companies');
  const [draft, setDraft] = useState<MonitoringDraft>(() => monitoringDraft(company));
  const editable = can('integrations.edit') && (can('company.manage') || can('companies.manage'));
  const options = centralsForCompany(company, centrals, company.monitoring?.centralId);
  const reseller = resellers.find(r => r.id === company.resellerId);
  const integrator = resellers.find(r => r.id === company.integratorId);
  const owners = [reseller?.name, integrator && integrator.id !== reseller?.id ? integrator.name : null].filter(Boolean).join(' e ') || 'nenhum parceiro';
  const initial = monitoringDraft(company);
  const dirty = draft.centralId !== initial.centralId || draft.account !== initial.account || draft.partition !== initial.partition;

  const mon = company.monitoring;
  const central = mon ? centrals.find(c => c.id === mon.centralId) ?? null : null;
  const state: IgState = !mon ? 'off' : central?.active ? 'on' : 'error';

  const save = async () => {
    // O horário comercial continua em Minha empresa: aqui só a central.
    const problem = monitoringProblem({ ...draft, businessHours: [] }, options);
    if (problem) {
      toast(problem[1], 'warning');
      document.querySelector<HTMLElement>(`[name="${problem[0]}"]`)?.focus();
      return;
    }
    try {
      await update(company.id, { monitoring: monitoringRecord(draft).monitoring });
      toast(draft.centralId ? 'Central de monitoramento salva.' : 'A empresa ficou sem central de monitoramento.', 'success');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível salvar.', 'danger'); }
  };

  return <>
    <Card title="Situação" action={<IgStateBadge state={state} />}>
      {mon ? (
        <div className="ig-central-now">
          <span className="ig-hub-icon"><Icon name="server" size={20} /></span>
          <div>
            <p className="ig-hub-main">{central ? central.name : 'Central não encontrada'}</p>
            <p className="ig-hub-meta">{central ? `${centralKindLabel(central.kind)} · conta ${mon.account || '—'}${mon.partition ? ` · partição ${mon.partition}` : ''}` : 'A central escolhida foi removida. Escolha outra abaixo.'}</p>
            {central && !central.active && <p className="ig-hub-warn">A central está desativada pelo parceiro: os disparos não saem até reativá-la.</p>}
          </div>
        </div>
      ) : <p className="ig-hub-meta">Nenhuma central escolhida. Os disparos das regras de alarme ficam só no NUVMI.</p>}
    </Card>
    <fieldset disabled={!editable} className="pl-plain-fieldset section-stack">
      <FormSection title="Central de monitoramento" icon="server" description={`Só aparecem centrais ativas de quem vende ou de quem instala (${owners}).`}>
        <MonitoringFields value={draft} onChange={patch => setDraft(d => ({ ...d, ...patch }))} options={options} partnersNamed={owners} />
        <p className="muted small ig-gap">O horário comercial, usado pelas regras “fora do horário comercial”, continua em <Link className="link" to={`/minha-empresa${qs}`}>Minha empresa</Link>.</p>
      </FormSection>
    </fieldset>
    {editable
      ? <div className="pl-form-actions">
        <Button variant="secondary" disabled={!dirty || isSaving} onClick={() => setDraft(monitoringDraft(company))}>Descartar</Button>
        <Button variant="primary" icon="save" disabled={!dirty || isSaving} onClick={save}>{isSaving ? 'Salvando…' : 'Salvar'}</Button>
      </div>
      : <p className="muted">Só o administrador da empresa e a equipe do parceiro alteram a central.</p>}
  </>;
}
