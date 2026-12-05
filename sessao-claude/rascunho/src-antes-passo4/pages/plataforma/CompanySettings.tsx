// Configurações da empresa (/minha-empresa): o administrador da empresa liga a central de monitoramento
// e define o horário comercial sem precisar do cadastro de empresas do parceiro.
// Equipe NUVMI e do parceiro (sem empresa própria) escolhem a empresa num seletor.
import { useState } from 'react';
import { useCollection, useCollectionActions, useSession } from '../../api/hooks';
import type { Company } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Loading, PageHeader, SelectField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { BusinessHoursFields, MonitoringFields, centralsForCompany, monitoringDraft, monitoringProblem, monitoringRecord, type MonitoringDraft } from './Centrals';
import { FormSection } from './shared';
import { typeLabel } from './rules';

export function CompanySettingsPage() {
  const { data: session } = useSession();
  const { data: companies, isLoading } = useCollection('companies');
  const chosen = useQueryParam('empresa');
  const setQuery = useSetQuery();
  const u = session?.user;
  if (isLoading || !u) return <Loading />;
  // Empresas que a pessoa pode configurar: a própria; o parceiro, as que vende ou atende; a NUVMI, todas.
  const options = u.companyId ? companies.filter(c => c.id === u.companyId)
    : u.tier === 'plataforma' ? companies
      : companies.filter(c => c.resellerId === u.resellerId || c.integratorId === u.resellerId);
  const company = options.find(c => c.id === chosen) ?? options[0] ?? null;
  const picker = !u.companyId && options.length > 1 ? (
    <div className="pl-company-picker">
      <SelectField label="Empresa" value={company?.id ?? ''} onChange={e => setQuery({ empresa: e.target.value })}
        options={options.map(c => ({ value: c.id, label: c.name }))} />
    </div>
  ) : null;
  return (
    <div className="section-stack">
      <PageHeader title="Configurações da empresa" description="Central de monitoramento e horário comercial usados pelas regras de alarme." />
      {picker}
      {company ? <SettingsBody key={company.id} company={company} /> : <EmptyState title="Nenhuma empresa" description="Sua conta não está ligada a uma empresa." />}
    </div>
  );
}

function SettingsBody({ company }: { company: Company }) {
  const { toast } = useFeedback();
  const { can } = useMyPermissions();
  const { data: centrals } = useCollection('centrals');
  const { data: resellers } = useCollection('resellers');
  const { data: plans } = useCollection('plans');
  const { update, isSaving } = useCollectionActions('companies');
  const [draft, setDraft] = useState<MonitoringDraft>(() => monitoringDraft(company));
  const editable = can('company.manage') || can('companies.manage');
  const options = centralsForCompany(company, centrals, company.monitoring?.centralId);
  const reseller = resellers.find(r => r.id === company.resellerId);
  const integrator = resellers.find(r => r.id === company.integratorId);
  const owners = [reseller?.name, integrator && integrator.id !== reseller?.id ? integrator.name : null].filter(Boolean).join(' e ') || 'nenhum parceiro';
  const plan = plans.find(p => p.id === company.planId);
  const dirty = JSON.stringify(draft) !== JSON.stringify(monitoringDraft(company));

  const save = async () => {
    const problem = monitoringProblem(draft, options);
    if (problem) { toast(problem[1], 'warning'); document.getElementById(problem[0])?.focus(); return; }
    try {
      await update(company.id, monitoringRecord(draft));
      toast('Configurações da empresa salvas.', 'success');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível salvar.', 'danger'); }
  };

  return <>
    <Card title={company.name} action={<Badge>{typeLabel(company.type)}</Badge>}>
      <dl className="pl-facts">
        <div><dt>Plano</dt><dd>{plan?.name ?? '—'}</dd></div>
        <div><dt>Parceiro</dt><dd>{owners}</dd></div>
        <div><dt>Unidades</dt><dd>{company.units.length}</dd></div>
      </dl>
      <p className="muted">Nome, plano e unidades são alterados pelo parceiro ({owners}).</p>
    </Card>
    <fieldset disabled={!editable} className="pl-plain-fieldset section-stack">
      <FormSection title="Central de monitoramento" icon="server" description="Para qual central vão os disparos das regras de alarme. Só aparecem centrais ativas de quem vende ou de quem instala.">
        <MonitoringFields value={draft} onChange={patch => setDraft(d => ({ ...d, ...patch }))} options={options} partnersNamed={owners} />
      </FormSection>
      <FormSection title="Horário comercial" icon="clock" description="Usado pelas regras “fora do horário comercial”. Fim menor que o início atravessa a meia-noite.">
        <BusinessHoursFields value={draft.businessHours} onChange={businessHours => setDraft(d => ({ ...d, businessHours }))} />
      </FormSection>
    </fieldset>
    {editable
      ? <div className="pl-form-actions">
        <Button variant="secondary" disabled={!dirty || isSaving} onClick={() => setDraft(monitoringDraft(company))}>Descartar</Button>
        <Button variant="primary" icon="save" disabled={!dirty || isSaving} onClick={save}>{isSaving ? 'Salvando…' : 'Salvar'}</Button>
      </div>
      : <p className="muted">Só o administrador da empresa e a equipe do parceiro alteram estas configurações.</p>}
  </>;
}
