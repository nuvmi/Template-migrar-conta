// Configurações da empresa (/minha-empresa): o administrador da empresa define o horário comercial, a supervisão
// e os limites dos avisos sem precisar do cadastro de empresas do parceiro.
// A central de monitoramento mudou para Integrações (/integracoes/centrais); aqui ficou só um link.
// Equipe NUVMI e do parceiro (sem empresa própria) escolhem a empresa num seletor.
import { useState } from 'react';
import { useCollection, useCollectionActions, useSearchActions, useSession } from '../../api/hooks';
import type { Company, HealthLimits, SupervisionLimits } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, SelectField, TextField } from '../../components/ui';
import { DEFAULT_SUPERVISION, supervisionOf } from '../../lib/audit';
import { brDateTime } from '../../lib/dates';
import { DEFAULT_HEALTH_LIMITS, healthLimitRanges, healthLimitsOf, healthLimitsProblem } from '../../lib/health';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { BusinessHoursFields, monitoringDraft, monitoringProblem, monitoringRecord, type MonitoringDraft } from './Centrals';
import { FormSection } from './shared';
import { typeLabel } from './rules';

/** Supervisão (Passo 4): código para pedir acesso e limites de acesso fora do padrão (null = padrão da NUVMI). */
interface SupervisionDraft { accessCode: string; custom: boolean; downloadsPerHour: string; camerasPer10Min: string; requestHours: string }
const supervisionDraft = (c: Company): SupervisionDraft => {
  const l = supervisionOf(c.supervision);
  return { accessCode: c.accessCode ?? '', custom: !!c.supervision, downloadsPerHour: String(l.downloadsPerHour), camerasPer10Min: String(l.camerasPer10Min), requestHours: String(l.requestHours) };
};
const intIn = (v: string, min: number, max: number) => /^\d+$/.test(v.trim()) && Number(v) >= min && Number(v) <= max;
const supervisionFields: Array<{ key: keyof SupervisionLimits; id: string; label: string; help: string; max: number }> = [
  { key: 'downloadsPerHour', id: 'sv-downloads', label: 'Cortes e downloads por pessoa em 1 hora', help: 'Acima disso, o administrador recebe um aviso.', max: 500 },
  { key: 'camerasPer10Min', id: 'sv-cameras', label: 'Câmeras diferentes em 10 minutos', help: 'Uma pessoa abrindo muitas câmeras seguidas gera aviso.', max: 500 },
  { key: 'requestHours', id: 'sv-hours', label: 'Horas até um pedido sem resposta expirar', help: 'Pedidos de acesso que ninguém decidiu nesse prazo expiram.', max: 72 }
];
function supervisionProblem(d: SupervisionDraft, companies: Company[], companyId: string): [string, string] | null {
  const code = d.accessCode.trim();
  if (code && !/^[A-Z0-9-]{4,20}$/.test(code)) return ['sv-code', 'Código para pedir acesso: de 4 a 20 letras, números ou hífen.'];
  if (code && companies.some(c => c.id !== companyId && (c.accessCode ?? '').toUpperCase() === code)) return ['sv-code', 'Este código já é usado por outra empresa. Escolha outro.'];
  if (d.custom) for (const f of supervisionFields) {
    if (!intIn(d[f.key], 1, f.max)) return [f.id, `${f.label}: informe um número inteiro de 1 a ${f.max}.`];
  }
  return null;
}
const supervisionRecord = (d: SupervisionDraft): Pick<Company, 'accessCode' | 'supervision'> => ({
  accessCode: d.accessCode.trim(),
  supervision: d.custom ? { downloadsPerHour: Number(d.downloadsPerHour), camerasPer10Min: Number(d.camerasPer10Min), requestHours: Number(d.requestHours) } : null
});

/** Saúde das câmeras (Passo 5): limites das verificações automáticas (null = padrão da NUVMI). */
type HealthKey = keyof HealthLimits;
const healthKeys = Object.keys(healthLimitRanges) as HealthKey[];
interface HealthDraft { custom: boolean; values: Record<HealthKey, string> }
const healthDraft = (c: Company): HealthDraft => {
  const l = healthLimitsOf(c);
  return { custom: !!c.healthLimits, values: Object.fromEntries(healthKeys.map(k => [k, String(l[k])])) as Record<HealthKey, string> };
};
const healthDefaults = (): Record<HealthKey, string> => Object.fromEntries(healthKeys.map(k => [k, String(DEFAULT_HEALTH_LIMITS[k])])) as Record<HealthKey, string>;
const healthId = (k: HealthKey) => `hc-limit-${k}`;
const healthNumbers = (d: HealthDraft): HealthLimits => Object.fromEntries(healthKeys.map(k => [k, d.values[k].trim() === '' ? NaN : Number(d.values[k])])) as unknown as HealthLimits;
function healthProblem(d: HealthDraft): [string, string] | null {
  if (!d.custom) return null;
  const p = healthLimitsProblem(healthNumbers(d));
  return p ? [healthId(p[0]), p[1]] : null;
}
const healthRecord = (d: HealthDraft): Pick<Company, 'healthLimits'> => ({ healthLimits: d.custom ? healthNumbers(d) : null });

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
      <PageHeader title="Configurações da empresa" description="Horário comercial, supervisão dos acessos e limites dos avisos de saúde." />
      {picker}
      {company ? <SettingsBody key={company.id} company={company} qs={!u.companyId ? `?empresa=${encodeURIComponent(company.id)}` : ''} /> : <EmptyState title="Nenhuma empresa" description="Sua conta não está ligada a uma empresa." />}
    </div>
  );
}

function SettingsBody({ company, qs }: { company: Company; qs: string }) {
  const { toast } = useFeedback();
  const { can } = useMyPermissions();
  const { data: resellers } = useCollection('resellers');
  const { data: plans } = useCollection('plans');
  const { update, isSaving } = useCollectionActions('companies');
  const [draft, setDraft] = useState<MonitoringDraft>(() => monitoringDraft(company));
  const [sup, setSup] = useState<SupervisionDraft>(() => supervisionDraft(company));
  const [hl, setHl] = useState<HealthDraft>(() => healthDraft(company));
  const { data: allCompanies } = useCollection('companies');
  const editable = can('company.manage') || can('companies.manage');
  const reseller = resellers.find(r => r.id === company.resellerId);
  const integrator = resellers.find(r => r.id === company.integratorId);
  const owners = [reseller?.name, integrator && integrator.id !== reseller?.id ? integrator.name : null].filter(Boolean).join(' e ') || 'nenhum parceiro';
  const plan = plans.find(p => p.id === company.planId);
  const dirty = JSON.stringify(draft) !== JSON.stringify(monitoringDraft(company)) || JSON.stringify(sup) !== JSON.stringify(supervisionDraft(company))
    || JSON.stringify(hl) !== JSON.stringify(healthDraft(company));
  const D = DEFAULT_SUPERVISION;

  const save = async () => {
    // Só o horário comercial: a central é salva em Integrações.
    const problem = monitoringProblem({ ...draft, centralId: '' }, []);
    if (problem) { toast(problem[1], 'warning'); document.getElementById(problem[0])?.focus(); return; }
    const supProblem = supervisionProblem(sup, allCompanies, company.id);
    if (supProblem) { toast(supProblem[1], 'warning'); document.getElementById(supProblem[0])?.focus(); return; }
    const hlProblem = healthProblem(hl);
    if (hlProblem) { toast(hlProblem[1], 'warning'); document.getElementById(hlProblem[0])?.focus(); return; }
    try {
      await update(company.id, { businessHours: monitoringRecord(draft).businessHours, ...supervisionRecord(sup), ...healthRecord(hl) });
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
    <div className="callout callout-info ig-moved">
      <Icon name="server" size={18} />
      <p><strong>A central de monitoramento agora fica em Integrações.</strong> Lá você escolhe a central, a conta e a partição.</p>
      <Button to={`/integracoes/centrais${qs}`} icon="arrowUpRight">Abrir</Button>
    </div>
    {can('search.sensitive') && <SensitiveSearchCard company={company} />}
    <fieldset disabled={!editable} className="pl-plain-fieldset section-stack">
      <FormSection title="Horário comercial" icon="clock" description="Usado pelas regras “fora do horário comercial”. Fim menor que o início atravessa a meia-noite.">
        <BusinessHoursFields value={draft.businessHours} onChange={businessHours => setDraft(d => ({ ...d, businessHours }))} />
      </FormSection>
      <FormSection title="Supervisão" icon="shield" description="Código para moradores e equipe pedirem conta, e quando um acesso é considerado fora do padrão."
        action={sup.custom ? <Badge tone="info">Personalizado</Badge> : <Badge>Padrão da NUVMI</Badge>}>
        <div className="form-grid ad-form-grid">
          <TextField id="sv-code" label="Código para pedir acesso" value={sup.accessCode} maxLength={20} autoCapitalize="characters" spellCheck={false}
            onChange={e => setSup(s => ({ ...s, accessCode: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') }))} placeholder="Ex.: AURORA-2026"
            help="Passe este código a quem vai pedir conta: na tela de login, em “Pedir acesso”. De 4 a 20 letras, números ou hífen. Vazio, ninguém pede conta pela tela de login." />
        </div>
        <h3 className="at-sub">Acesso fora do padrão</h3>
        <p className="pl-section-help">Padrão da NUVMI: {D.downloadsPerHour} cortes e downloads por hora / {D.camerasPer10Min} câmeras em 10 minutos / pedidos expiram em {D.requestHours} h.</p>
        <div className="form-grid ad-form-grid pl-grid-3">
          {supervisionFields.map(f => (
            <TextField key={f.key} id={f.id} label={f.label} type="number" min={1} max={f.max} step={1} inputMode="numeric" value={sup[f.key]}
              onChange={e => setSup(s => ({ ...s, custom: true, [f.key]: e.target.value }))} help={`${f.help} De 1 a ${f.max}.`} />
          ))}
        </div>
        {sup.custom && <div className="at-sub-actions">
          <Button variant="ghost" icon="refresh" onClick={() => setSup(s => ({ ...s, custom: false, downloadsPerHour: String(D.downloadsPerHour), camerasPer10Min: String(D.camerasPer10Min), requestHours: String(D.requestHours) }))}>Usar o padrão da NUVMI</Button>
        </div>}
      </FormSection>
      <FormSection title="Limites dos avisos de saúde" icon="activity" description="Quando as verificações automáticas das câmeras avisam. A NUVMI sugere os valores padrão; ajuste só se a sua operação pedir."
        action={hl.custom ? <Badge tone="info">Personalizado</Badge> : <Badge>Padrão da NUVMI</Badge>}>
        <div className="form-grid ad-form-grid pl-grid-3 hc-limits">
          {healthKeys.map(k => {
            const r = healthLimitRanges[k];
            const changed = hl.custom && hl.values[k] !== String(DEFAULT_HEALTH_LIMITS[k]);
            return (
              <TextField key={k} id={healthId(k)} label={`${r.label} (${r.unit})`} type="number" min={r.min} max={r.max} step={1} inputMode="numeric" value={hl.values[k]}
                onChange={e => setHl(h => ({ custom: true, values: { ...h.values, [k]: e.target.value } }))}
                help={`De ${r.min} a ${r.max}. Padrão: ${DEFAULT_HEALTH_LIMITS[k]}.${changed ? ' Alterado.' : ''}`} />
            );
          })}
        </div>
        <p className="muted small">Numa câmera específica dá para desligar uma verificação (com motivo) na aba Inteligência da câmera.</p>
        {hl.custom && <div className="at-sub-actions">
          <Button variant="ghost" icon="refresh" onClick={() => setHl({ custom: false, values: healthDefaults() })}>Voltar ao padrão da NUVMI</Button>
        </div>}
      </FormSection>
    </fieldset>
    {editable
      ? <div className="pl-form-actions">
        <Button variant="secondary" disabled={!dirty || isSaving} onClick={() => { setDraft(monitoringDraft(company)); setSup(supervisionDraft(company)); setHl(healthDraft(company)); }}>Descartar</Button>
        <Button variant="primary" icon="save" disabled={!dirty || isSaving} onClick={save}>{isSaving ? 'Salvando…' : 'Salvar'}</Button>
      </div>
      : <p className="muted">Só o administrador da empresa e a equipe do parceiro alteram estas configurações.</p>}
  </>;
}

/** Passo 8: termos sensíveis na busca (arma, faca, briga). Liga e desliga na hora, com confirmação e registro. */
function SensitiveSearchCard({ company }: { company: Company }) {
  const { setSensitive } = useSearchActions();
  const { confirm, toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const on = !!company.search?.sensitive;
  const apply = async (next: boolean) => {
    setBusy(true);
    try {
      await setSensitive(company.id, next);
      toast(next ? 'Termos sensíveis ligados na busca. Ficou no registro de atividades.' : 'Termos sensíveis desligados na busca.', 'success');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível alterar.', 'danger'); }
    finally { setBusy(false); }
  };
  const toggle = (next: boolean) => confirm(next ? {
    title: 'Permitir termos sensíveis na busca?', label: 'Permitir',
    body: 'A equipe poderá buscar por arma, faca ou briga nas gravações. O resultado é sempre “possível”: serve para alguém conferir no vídeo e nunca é prova sozinho. A mudança fica no registro de atividades, com o seu nome.',
    onConfirm: () => apply(true)
  } : {
    title: 'Desligar termos sensíveis?', label: 'Desligar',
    body: 'Buscas por arma, faca ou briga deixam de funcionar para toda a equipe. A mudança fica no registro de atividades.',
    onConfirm: () => apply(false)
  });
  return (
    <FormSection title="Busca nas gravações" icon="search" description="O que a equipe pode procurar na busca por descrição."
      action={on ? <Badge tone="warning">Termos sensíveis ligados</Badge> : <Badge>Padrão</Badge>}>
      <label className="br-sensitive-row">
        <input type="checkbox" className="switch" checked={on} disabled={busy} onChange={e => toggle(e.target.checked)} />
        <span>
          <strong>Permitir termos sensíveis (arma, faca, briga)</strong>
          <small>Desligado, a busca não entende esses termos e eles nunca aparecem nas sugestões. Ligado, o resultado é sempre “possível” e precisa ser conferido no vídeo.</small>
        </span>
      </label>
      <p className="muted small br-sensitive-who">
        {company.search ? <>{company.search.sensitive ? 'Ligado' : 'Desligado'} por {company.search.changedByName} em {brDateTime(company.search.changedAt)}.</> : 'Nunca alterado: vale o padrão (desligado).'}
        {' '}Vale na hora, sem precisar salvar.
      </p>
    </FormSection>
  );
}
