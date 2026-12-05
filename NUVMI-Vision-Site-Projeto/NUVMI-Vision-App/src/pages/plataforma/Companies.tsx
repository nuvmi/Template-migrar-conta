// Empresas clientes: lista com filtros no endereço, cadastro em seções (identificação, vínculo comercial,
// unidades, segurança padrão e marca) e ficha com abas.
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { Brand, Company, CompanyType, Reseller, SecurityPolicy, Unit } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, Icon, Loading, PageHeader, SelectField, Stat, Tabs, TextField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { filterRows, validateEmail } from '../../lib/core';
import { brDate, todayIso } from '../../lib/dates';
import { apartmentCount, housingSummary } from '../../lib/housing';
import { tiers } from '../../lib/permissions';
import {
  BackLink, CountLabel, Info, LinkedName, Missing, RowAction, StatBlock, StatusBadge, detailLink, saved, useValidation
} from '../administracao/shared';
import {
  AnalyticBadges, BrandFields, BrandPreview, Facts, FormActions, FormSection, PStatus, PlatformFilters, UsageBar, useTab
} from './shared';
import {
  brl, camerasOf, companyStatuses, companyTypeKeys, companyTypes, companyUsage, defaultBrand, defaultSecurity, documentTaken,
  effectiveBrand, installs, intWithin, isHexColor, kindLabel, lockOptions, newUnitId, number, planChoiceProblem, plansAllowed, sells,
  termsLabels, toggleSuspension, typeLabel, unitCameras, unitsProblem, usersOf, usesHousing
} from './rules';
import { CompanyHousing } from './CompanyHousing';
import {
  BusinessHoursFields, CompanyMonitoring, MonitoringFields, centralsForCompany, monitoringDraft, monitoringProblem, monitoringRecord, type MonitoringDraft
} from './Centrals';

const BASE = '/empresas';
const STATUSES = ['active', 'trial', 'suspended', 'inactive'];
/** Valor do filtro de revenda para clientes diretos. */
const DIRECT = 'nuvmi';
/** Valor do filtro de integrador para empresas sem integrador. */
const NO_INTEGRATOR = 'nenhum';

function useData() {
  const companies = useCollection('companies');
  const resellers = useCollection('resellers');
  const plans = useCollection('plans');
  const cameras = useCollection('cameras');
  const users = useCollection('users');
  const centrals = useCollection('centrals');
  return {
    companies: companies.data, resellers: resellers.data, plans: plans.data, cameras: cameras.data, users: users.data, centrals: centrals.data,
    isLoading: companies.isLoading || resellers.isLoading || plans.isLoading || cameras.isLoading || users.isLoading
  };
}

const resellerName = (id: string | null, resellers: Reseller[]) => (id ? resellers.find(r => r.id === id)?.name ?? 'Revenda removida' : 'Direta NUVMI');
const integratorName = (id: string | null | undefined, resellers: Reseller[]) => (id ? resellers.find(r => r.id === id)?.name ?? 'Integrador removido' : 'Nenhum');

export function CompanyList() {
  const mobile = useIsMobile();
  const setQuery = useSetQuery();
  const { companies, resellers, plans, cameras, users } = useData();
  const q = useQueryParam('q'), status = useQueryParam('status'), type = useQueryParam('tipo'), reseller = useQueryParam('revenda');
  const integrator = useQueryParam('integrador');
  const context = reseller && reseller !== DIRECT ? resellers.find(r => r.id === reseller) : null;
  const integratorContext = integrator && integrator !== NO_INTEGRATOR ? resellers.find(r => r.id === integrator) : null;
  const found = filterRows(companies, q, ['name', 'legalName', 'document', 'contact', 'email', 'city'])
    .filter(c => !STATUSES.includes(status) || c.status === status)
    .filter(c => !(type in companyTypes) || c.type === type)
    .filter(c => !reseller || (reseller === DIRECT ? !c.resellerId : c.resellerId === reseller))
    .filter(c => !integrator || (integrator === NO_INTEGRATOR ? !c.integratorId : c.integratorId === integrator));
  const usages = new Map(companies.map(c => [c.id, companyUsage(c, plans.find(p => p.id === c.planId), cameras, users)]));
  const over = companies.filter(c => { const u = usages.get(c.id)!; return u.cameras.over || u.users.over; }).length;
  const active = companies.filter(c => c.status === 'active').length;
  const stats = <>
    <Stat label="Empresas" value={number.format(companies.length)} meta={`${number.format(companies.filter(c => !c.resellerId).length)} clientes diretos NUVMI`} icon="building" />
    <Stat label="Empresas ativas" value={number.format(active)} icon="checkCircle" tone="success" />
    <Stat label="Em avaliação" value={number.format(companies.filter(c => c.status === 'trial').length)} meta="Período de teste" icon="clock" tone="info" />
    <Stat label="Acima do plano" value={number.format(over)} meta="Câmeras ou usuários além do limite" icon="alert" tone={over ? 'warning' : undefined} />
  </>;
  const filters = [
    { key: 'status', label: 'Status', all: 'Todos os status', options: STATUSES.map(v => ({ value: v, label: companyStatuses[v][0] })) },
    { key: 'tipo', label: 'Tipo', all: 'Todos os tipos', options: companyTypeKeys.map(v => ({ value: v, label: companyTypes[v].label })) },
    { key: 'revenda', label: 'Revenda', all: 'Todas as revendas', options: [{ value: DIRECT, label: 'Direta NUVMI' }, ...resellers.filter(r => sells(r.kind) || r.id === reseller).map(r => ({ value: r.id, label: r.name }))] },
    { key: 'integrador', label: 'Integrador', all: 'Todos os integradores', options: [{ value: NO_INTEGRATOR, label: 'Sem integrador' }, ...resellers.filter(r => installs(r.kind) || r.id === integrator).map(r => ({ value: r.id, label: r.name }))] }
  ];
  const create = <Button to={context ? `${BASE}/nova?revenda=${encodeURIComponent(context.id)}` : `${BASE}/nova`} icon="plus" variant="primary">Nova empresa</Button>;
  const rows = found.map(c => {
    const u = usages.get(c.id)!;
    const plan = plans.find(p => p.id === c.planId);
    const href = detailLink(BASE, c.id);
    return [
      <LinkedName name={c.name} to={href} subtitle={apartmentCount(c.housing) ? `${typeLabel(c.type)} · ${number.format(apartmentCount(c.housing))} apartamentos` : typeLabel(c.type)} icon={companyTypes[c.type as CompanyType]?.icon ?? 'building'} />,
      <span className="ad-list-text">
        {c.resellerId ? <Link className="link" to={detailLink('/parceiros', c.resellerId)}>{resellerName(c.resellerId, resellers)}</Link> : <span>Direta NUVMI</span>}
        <small>{c.integratorId ? `Integrador: ${integratorName(c.integratorId, resellers)}` : 'Sem integrador'}</small>
      </span>,
      plan ? <span className="ad-list-text"><strong>{plan.name}</strong><small>{brl.format(plan.monthlyPrice)}/mês</small></span> : <Badge tone="warning">Sem plano</Badge>,
      <UsageBar compact value={u.cameras} noun="câmeras" />,
      <span className={u.users.over ? 'pl-over' : undefined}>{number.format(u.users.used)}{u.users.limit ? ` / ${number.format(u.users.limit)}` : ''}</span>,
      <PStatus map={companyStatuses} status={c.status} />,
      <RowAction to={href} name={c.name} />
    ];
  });
  return (
    <div className="ad-page pl-page">
      <PageHeader title="Empresas" description="Clientes da plataforma: empresas, condomínios, grupos e residências, com plano, unidades e câmeras." actions={mobile ? <>{create}<Button to="/planos" icon="layers">Planos</Button></> : <><Button to="/planos" icon="layers">Planos</Button>{create}</>} />
      {(context || reseller === DIRECT) && (
        <div className="pl-context">
          <Icon name={context ? 'store' : 'cloud'} size={18} />
          <span>{context ? <>Carteira de <Link className="link" to={detailLink('/parceiros', context.id)}>{context.name}</Link></> : 'Clientes diretos da NUVMI'}</span>
          <button type="button" className="chip active" onClick={() => setQuery({ revenda: '' })} aria-label="Limpar filtro de revenda">Ver todas <Icon name="x" size={12} /></button>
        </div>
      )}
      {(integratorContext || integrator === NO_INTEGRATOR) && (
        <div className="pl-context">
          <Icon name="tool" size={18} />
          <span>{integratorContext ? <>Atendidas por <Link className="link" to={`${detailLink('/parceiros', integratorContext.id)}?aba=atendidas`}>{integratorContext.name}</Link></> : 'Empresas sem integrador responsável'}</span>
          <button type="button" className="chip active" onClick={() => setQuery({ integrador: '' })} aria-label="Limpar filtro de integrador">Ver todas <Icon name="x" size={12} /></button>
        </div>
      )}
      {mobile ? <StatBlock summary={`${number.format(companies.length)} empresas · ${number.format(active)} ativas`}>{stats}</StatBlock> : <div className="stats-grid ad-stats">{stats}</div>}
      <Card title="Lista de empresas" action={<CountLabel filtered={found.length} total={companies.length} />} className="ad-table-card">
        <PlatformFilters placeholder="Buscar empresa, documento, contato ou cidade" searchLabel="Buscar empresas" filters={filters} />
        <DataTable headers={['Empresa', 'Revenda · integrador', 'Plano', 'Câmeras / limite', 'Usuários', 'Status', '']} rows={rows} rowKeys={found.map(c => c.id)}
          className="ad-table pl-table" empty="Nenhuma empresa encontrada com estes filtros." />
      </Card>
    </div>
  );
}

interface Draft {
  type: CompanyType; name: string; legalName: string; document: string; contact: string; email: string; phone: string; city: string; address: string;
  resellerId: string; integratorId: string; planId: string; status: string; since: string;
  units: Unit[]; security: { mfa: SecurityPolicy['mfa']; maxSessions: string; lockAfter: string; idleMinutes: string };
  ownBrand: boolean; brand: Brand;
}

/** Integrador sugerido ao escolher a revenda: ela mesma, se também instala e está ativa. */
function suggestedIntegrator(resellerId: string, resellers: Reseller[]) {
  const r = resellers.find(x => x.id === resellerId);
  return r && installs(r.kind) && r.status === 'active' ? r.id : '';
}

function toDraft(c: Company | null, resellerId: string, resellers: Reseller[]): Draft {
  const sec = c?.security ?? defaultSecurity;
  const inherited = resellers.find(r => r.id === (c?.resellerId ?? resellerId))?.brand;
  return {
    type: (c?.type as CompanyType) ?? 'empresa', name: c?.name ?? '', legalName: c?.legalName ?? '', document: c?.document ?? '',
    contact: c?.contact ?? '', email: c?.email ?? '', phone: c?.phone ?? '', city: c?.city ?? '', address: c?.address ?? '',
    resellerId: c ? c.resellerId ?? '' : resellerId,
    integratorId: c ? c.integratorId ?? '' : suggestedIntegrator(resellerId, resellers), planId: c?.planId ?? '', status: c?.status ?? 'trial', since: c?.since ?? todayIso(),
    units: c?.units?.map(u => ({ ...u })) ?? [{ id: newUnitId([]), name: 'Sede' }],
    security: { mfa: sec.mfa, maxSessions: String(sec.maxSessions), lockAfter: String(sec.lockAfter), idleMinutes: String(sec.idleMinutes) },
    ownBrand: !!c?.brand, brand: c?.brand ? { ...defaultBrand(), ...c.brand } : { ...defaultBrand(inherited?.color), watermark: inherited?.watermark || '{nome} · {data}' }
  };
}

export function CompanyForm({ editing = false }: { editing?: boolean }) {
  const { id } = useParams();
  const data = useData();
  const prefill = useQueryParam('revenda');
  const item = editing ? data.companies.find(c => c.id === id) ?? null : null;
  if (data.isLoading) return <Loading />;
  if (editing && !item) return <Missing title="Empresa não encontrada" description="Confira o endereço ou volte à lista de empresas." base={BASE} label="Empresas" />;
  const resellerId = data.resellers.some(r => r.id === prefill) ? prefill : '';
  return <CompanyFormBody key={item?.id || `new-${resellerId}`} item={item} prefill={resellerId} data={data} />;
}

function CompanyFormBody({ item, prefill, data }: { item: Company | null; prefill: string; data: ReturnType<typeof useData> }) {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const fail = useValidation();
  const actions = useCollectionActions('companies');
  const [draft, setDraft] = useState<Draft>(() => toDraft(item, prefill, data.resellers));
  const [newUnit, setNewUnit] = useState('');
  const [monitoring, setMonitoring] = useState<MonitoringDraft>(() => monitoringDraft(item));
  const setMon = (patch: Partial<MonitoringDraft>) => setMonitoring(m => ({ ...m, ...patch, ...(patch.centralId === '' ? { account: '', partition: '' } : {}) }));
  const me = useMyPermissions();
  // Central e horário: administrador da empresa e equipe do parceiro (quem gerencia empresas).
  const canMonitor = me.can('companies.manage') || me.can('company.manage');
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const setSec = (patch: Partial<Draft['security']>) => setDraft(d => ({ ...d, security: { ...d.security, ...patch } }));
  const reseller = data.resellers.find(r => r.id === draft.resellerId) ?? null;
  const resellerId = reseller?.id ?? null;
  const allowed = plansAllowed(resellerId, data.plans, item?.planId);
  const plan = allowed.find(p => p.id === draft.planId) ?? null;
  const residential = draft.type === 'residencial';
  const cancel = item ? detailLink(BASE, item.id) : prefill ? detailLink('/parceiros', prefill) + '?aba=carteira' : BASE;
  const usedCameras = item ? camerasOf(item.id, data.cameras).length : 0;
  const usedUsers = item ? usersOf(item.id, data.users).length : 0;
  const inheritedBrand = reseller?.brand ?? null;
  const integrator = data.resellers.find(r => r.id === draft.integratorId) ?? null;
  const integratorOptions = data.resellers.filter(r => installs(r.kind) && (r.status === 'active' || r.id === item?.integratorId));
  const sellerOptions = data.resellers.filter(r => sells(r.kind) || r.id === item?.resellerId);
  const centralOptions = centralsForCompany({ resellerId: draft.resellerId || null, integratorId: draft.integratorId || null }, data.centrals, item?.monitoring?.centralId);
  const centralOwners = [reseller?.name, integrator && integrator.id !== reseller?.id ? integrator.name : null].filter(Boolean).join(' e ') || 'nenhum parceiro (cliente direto sem integrador)';

  function chooseReseller(value: string) {
    const next = data.resellers.find(r => r.id === value)?.id ?? null;
    const stillOk = plansAllowed(next, data.plans, item?.planId).some(p => p.id === draft.planId);
    // Revenda que também instala: sugere ela como integradora se ainda não há integrador escolhido.
    const suggestion = suggestedIntegrator(value, data.resellers);
    set({ resellerId: value, planId: stillOk ? draft.planId : '', ...(suggestion && !draft.integratorId ? { integratorId: suggestion } : {}) });
  }

  function addUnit() {
    const name = newUnit.trim();
    if (!name) { toast('Escreva o nome da unidade.', 'warning'); return; }
    if (draft.units.some(u => u.name.trim().toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) { toast('Já existe uma unidade com este nome.', 'warning'); return; }
    set({ units: [...draft.units, { id: newUnitId(draft.units), name }] });
    setNewUnit('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const docLabel = residential ? 'CPF ou CNPJ' : 'CNPJ';
    const required: Array<[keyof Draft, string]> = [['name', 'nome'], ['document', docLabel], ['contact', 'responsável'], ['email', 'e-mail']];
    for (const [key, label] of required) if (!String(draft[key] ?? '').trim()) return fail(`Preencha o campo ${label}.`, form, key);
    if (!validateEmail(draft.email)) return fail('Informe um e-mail válido.', form, 'email');
    if (documentTaken(draft.document, data.companies, item?.id)) return fail(`Já existe uma empresa com este ${docLabel}.`, form, 'document');
    if (draft.resellerId && !reseller) return fail('Escolha uma revenda da lista.', form, 'resellerId');
    if (draft.integratorId && !(integrator && installs(integrator.kind))) return fail('Escolha um integrador da lista.', form, 'integratorId');
    if (!plan) return fail(allowed.length ? 'Escolha o plano da empresa.' : 'Não há plano disponível para este vínculo. Crie um plano antes.', form, 'planId');
    const problem = planChoiceProblem(resellerId, plan);
    if (problem) return fail(problem, form, 'planId');
    if (!STATUSES.includes(draft.status)) return fail('Selecione um status válido.', form, 'status');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.since)) return fail('Informe a data de início.', form, 'since');
    if (!draft.units.length) return fail('Cadastre pelo menos uma unidade.', form, 'newUnit');
    const unitProblem = unitsProblem(draft.units);
    if (unitProblem) return fail(unitProblem, form, 'newUnit');
    const s = draft.security;
    if (!intWithin(s.maxSessions, 0, 50)) return fail('Sessões simultâneas: informe um número de 0 a 50 (0 = sem limite).', form, 'maxSessions');
    if (!intWithin(s.lockAfter, 0, 20)) return fail('Escolha após quantas tentativas bloquear.', form, 'lockAfter');
    if (!intWithin(s.idleMinutes, 1, 1440)) return fail('Tempo de inatividade: informe de 1 a 1440 minutos.', form, 'idleMinutes');
    if (draft.ownBrand) {
      if (!isHexColor(draft.brand.color)) return fail('Informe a cor no formato #RRGGBB.', form, 'brandColor');
      if (draft.brand.terms !== 'system' && !draft.brand.termsText.trim()) return fail('Escreva o texto do termo próprio.', form, 'termsText');
    }
    if (canMonitor) {
      const monProblem = monitoringProblem(monitoring, centralOptions);
      if (monProblem) {
        if (monProblem[0] === 'businessHours') document.getElementById('businessHours')?.focus();
        return fail(monProblem[1], form, monProblem[0]);
      }
    }
    const record: Omit<Company, 'id'> = {
      type: draft.type, name: draft.name.trim(), legalName: draft.legalName.trim(), document: draft.document.trim(), contact: draft.contact.trim(),
      email: draft.email.trim(), phone: draft.phone.trim(), city: draft.city.trim(), address: draft.address.trim(),
      resellerId, integratorId: integrator?.id ?? null, planId: plan.id, status: draft.status, since: draft.since,
      ...(canMonitor ? monitoringRecord(monitoring) : { monitoring: item?.monitoring ?? null, businessHours: item?.businessHours ?? [] }),
      units: draft.units.map(u => ({ id: u.id, name: u.name.trim() })),
      accessCode: item?.accessCode || accessCodeFrom(draft.name), supervision: item?.supervision ?? null,
      healthLimits: item?.healthLimits ?? null, healthReport: item?.healthReport ?? { monthly: false, emails: [] },
      security: { mfa: s.mfa, maxSessions: Number(s.maxSessions), lockAfter: Number(s.lockAfter), idleMinutes: Number(s.idleMinutes) },
      brand: draft.ownBrand ? { ...draft.brand, watermark: draft.brand.watermark.trim(), termsText: draft.brand.terms === 'system' ? '' : draft.brand.termsText.trim() } : null,
      // Blocos e apartamentos são editados na aba própria do condomínio; aqui só são mantidos.
      housing: item?.housing ?? null
    };
    try {
      let savedId: string;
      if (item) {
        await actions.update(item.id, item.status !== record.status ? { ...record, previousStatus: undefined } : record);
        savedId = item.id;
      } else savedId = (await actions.create(record)).id;
      navigate(detailLink(BASE, savedId));
      toast(item ? saved('Alterações salvas neste navegador.', 'Alterações salvas.') : saved('Empresa criada na demonstração.', 'Empresa criada.'), 'success');
    } catch {
      toast('Não foi possível salvar. Revise os dados e tente novamente.', 'danger');
    }
  }

  const planOptions = [{ value: '', label: allowed.length ? 'Escolha um plano' : 'Nenhum plano disponível' },
    ...allowed.map(p => ({ value: p.id, label: `${p.name} · ${brl.format(p.monthlyPrice)}/mês${p.active ? '' : ' (desativado)'}` }))];
  const newPlanLink = `/planos/novo${resellerId ? `?revenda=${encodeURIComponent(resellerId)}` : '?revenda=nuvmi'}`;

  return (
    <div className="ad-page pl-page">
      <BackLink to={cancel} label={item ? 'Voltar à empresa' : prefill ? 'Voltar ao parceiro' : 'Empresas'} />
      <PageHeader title={item ? 'Editar empresa' : 'Nova empresa'} description={item ? `Atualize o cadastro de ${item.name}.` : reseller ? `Novo cliente na carteira de ${reseller.name}.` : 'Cadastre um cliente, o plano contratado, as unidades e a política de acesso.'} />
      <form className="pl-form" onSubmit={submit} noValidate>
        <div className="pl-form-main">
          <FormSection title="Identificação" icon="building" description="Quem é o cliente e como falar com ele.">
            <div className="form-grid ad-form-grid">
              <SelectField label="Tipo" name="type" value={draft.type} onChange={e => set({ type: e.target.value as CompanyType })}
                options={companyTypeKeys.map(v => ({ value: v, label: companyTypes[v].label }))} />
              <TextField label={residential ? 'Nome da residência' : 'Nome'} name="name" required maxLength={100} value={draft.name} onChange={e => set({ name: e.target.value })}
                placeholder={residential ? 'Ex.: Casa Exemplo' : draft.type === 'condominio' ? 'Ex.: Condomínio Exemplo' : 'Ex.: Empresa Exemplo'} />
              <TextField label={residential ? 'Nome do titular' : 'Razão social'} name="legalName" maxLength={160} value={draft.legalName} onChange={e => set({ legalName: e.target.value })} />
              <TextField label={residential ? 'CPF ou CNPJ' : 'CNPJ'} name="document" required maxLength={20} inputMode="numeric" value={draft.document} onChange={e => set({ document: e.target.value })}
                placeholder={residential ? '000.000.000-00' : '00.000.000/0000-00'} />
              <TextField label={residential ? 'Responsável' : 'Responsável pela conta'} name="contact" required maxLength={100} value={draft.contact} onChange={e => set({ contact: e.target.value })} />
              <TextField label="E-mail" name="email" type="email" required maxLength={254} inputMode="email" autoCapitalize="none" spellCheck={false} value={draft.email} onChange={e => set({ email: e.target.value })} placeholder="contato@exemplo.test" />
              <TextField label="Telefone" name="phone" type="tel" maxLength={30} value={draft.phone} onChange={e => set({ phone: e.target.value })} placeholder="+55 (00) 0000-0000" />
              <TextField label="Cidade" name="city" maxLength={100} value={draft.city} onChange={e => set({ city: e.target.value })} placeholder="Cidade · UF" />
              <TextField full label="Endereço" name="address" maxLength={200} value={draft.address} onChange={e => set({ address: e.target.value })} placeholder="Rua, número, bairro" />
            </div>
          </FormSection>

          <FormSection title="Vínculo comercial" icon="store" description="Quem vende para este cliente, qual plano ele usa e quem cuida das câmeras. O plano só pode ser um dos planos de quem vende.">
            <div className="form-grid ad-form-grid">
              <SelectField label="Revenda" name="resellerId" value={draft.resellerId} onChange={e => chooseReseller(e.target.value)}
                options={[{ value: '', label: 'Cliente direto NUVMI' }, ...sellerOptions.map(r => ({ value: r.id, label: r.name + (r.status === 'active' ? '' : ' (fora de operação)') }))]} />
              <SelectField label="Plano" name="planId" required value={draft.planId} onChange={e => set({ planId: e.target.value })} options={planOptions}
                help={reseller ? `Planos criados por ${reseller.name}.` : 'Planos da NUVMI para clientes diretos.'} />
              <SelectField label="Status" name="status" value={draft.status} onChange={e => set({ status: e.target.value })} options={STATUSES.map(v => ({ value: v, label: companyStatuses[v][0] }))} />
              <TextField label="Cliente desde" name="since" type="date" value={draft.since} onChange={e => set({ since: e.target.value })} />
              <SelectField label="Integrador responsável" name="integratorId" value={draft.integratorId} onChange={e => set({ integratorId: e.target.value })}
                options={[{ value: '', label: 'Nenhum' }, ...integratorOptions.map(r => ({ value: r.id, label: r.name + (r.id === draft.resellerId ? ' (a própria revenda)' : '') + (r.status === 'active' ? '' : ' (fora de operação)') }))]}
                help={integrator ? `${integrator.name} instala e mantém as câmeras e recebe os avisos de câmera com problema.` : 'Quem instala e mantém as câmeras deste cliente. Só aparecem parceiros integradores ativos.'} />
            </div>
            {reseller && installs(reseller.kind) && reseller.status === 'active' && draft.integratorId !== reseller.id && (
              <p className="pl-suggest">
                <Icon name="info" size={15} /><span>{reseller.name} também é integradora.</span>
                <button type="button" className="chip" onClick={() => set({ integratorId: reseller.id })}>Usar {reseller.name} como integradora</button>
              </p>
            )}
            {!allowed.length && <Info tone="warning">{reseller ? `${reseller.name} ainda não tem planos ativos.` : 'Não há planos NUVMI ativos.'} <Link className="link" to={newPlanLink}>Criar um plano</Link></Info>}
            {plan && (
              <div className="pl-plan-summary">
                <div><strong>{plan.name}</strong><small>{number.format(plan.maxCameras)} câmeras · {number.format(plan.maxUsers)} usuários · {number.format(plan.retentionDays)} dias de gravação</small></div>
                <AnalyticBadges keys={plan.analytics} />
              </div>
            )}
            {plan && item && (usedCameras > plan.maxCameras || usedUsers > plan.maxUsers) && (
              <Info tone="warning">Com este plano a empresa fica acima do limite: {usedCameras > plan.maxCameras ? `${number.format(usedCameras)} câmeras para ${number.format(plan.maxCameras)}` : ''}{usedCameras > plan.maxCameras && usedUsers > plan.maxUsers ? ' e ' : ''}{usedUsers > plan.maxUsers ? `${number.format(usedUsers)} usuários para ${number.format(plan.maxUsers)}` : ''}.</Info>
            )}
          </FormSection>

          {canMonitor && (
            <FormSection title="Central de monitoramento" icon="server" description="Para qual central vão os disparos das regras de alarme desta empresa. Só aparecem centrais ativas de quem vende ou de quem instala.">
              <MonitoringFields value={monitoring} onChange={setMon} options={centralOptions} partnersNamed={centralOwners} />
            </FormSection>
          )}

          {canMonitor && (
            <FormSection title="Horário comercial" icon="clock" description="Usado pelas regras de alarme “fora do horário comercial”. Fim menor que o início atravessa a meia-noite.">
              <BusinessHoursFields value={monitoring.businessHours} onChange={businessHours => setMon({ businessHours })} />
            </FormSection>
          )}

          <FormSection title="Unidades" icon="map" description="Locais ou áreas do cliente. Câmeras e usuários são ligados a uma unidade.">
            <ul className="pl-units">
              {draft.units.map((u, i) => {
                const linked = unitCameras(item?.id, u.id, data.cameras).length;
                return (
                  <li key={u.id} className="pl-unit-row">
                    <label className="ad-visually-hidden" htmlFor={`unit-${u.id}`}>Nome da unidade {i + 1}</label>
                    <input id={`unit-${u.id}`} className="field-control" value={u.name} maxLength={80}
                      onChange={e => set({ units: draft.units.map(x => x.id === u.id ? { ...x, name: e.target.value } : x) })} />
                    <span className="pl-unit-count">{number.format(linked)} {linked === 1 ? 'câmera' : 'câmeras'}</span>
                    <button type="button" className="icon-button" disabled={linked > 0} aria-label={`Remover ${u.name || 'unidade'}`}
                      title={linked > 0 ? 'Mova ou exclua as câmeras desta unidade antes de removê-la.' : `Remover ${u.name}`}
                      onClick={() => set({ units: draft.units.filter(x => x.id !== u.id) })}><Icon name="trash" size={16} /></button>
                  </li>
                );
              })}
              {!draft.units.length && <li className="muted pl-empty">Nenhuma unidade.</li>}
            </ul>
            {draft.units.some(u => unitCameras(item?.id, u.id, data.cameras).length > 0) && (
              <p className="field-help">Unidades com câmeras não podem ser removidas: as câmeras perderiam o local. Mova ou exclua as câmeras antes.</p>
            )}
            <div className="pl-unit-add">
              <label className="ad-visually-hidden" htmlFor="new-unit">Nova unidade</label>
              <input id="new-unit" name="newUnit" className="field-control" value={newUnit} maxLength={80} placeholder="Nome da nova unidade (ex.: Portaria)"
                onChange={e => setNewUnit(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addUnit(); } }} />
              <Button icon="plus" onClick={addUnit}>Adicionar unidade</Button>
            </div>
          </FormSection>

          <FormSection title="Segurança padrão" icon="shield" description="Vale para todos os usuários da empresa. Cada usuário pode ter regras mais rígidas.">
            <div className="form-grid ad-form-grid">
              <SelectField label="Verificação em duas etapas" name="mfa" value={draft.security.mfa} onChange={e => setSec({ mfa: e.target.value as SecurityPolicy['mfa'] })}
                options={[{ value: 'required', label: 'Obrigatória para todos' }, { value: 'optional', label: 'Opcional' }]} />
              <TextField label="Sessões simultâneas por usuário" name="maxSessions" type="number" min={0} max={50} step={1} inputMode="numeric" value={draft.security.maxSessions}
                onChange={e => setSec({ maxSessions: e.target.value })} help="0 = sem limite." />
              <SelectField label="Bloquear após senhas erradas" name="lockAfter" value={draft.security.lockAfter} onChange={e => setSec({ lockAfter: e.target.value })}
                options={lockOptions(Number(item?.security?.lockAfter))} />
              <TextField label="Encerrar sessão sem uso (minutos)" name="idleMinutes" type="number" min={1} max={1440} step={1} inputMode="numeric" value={draft.security.idleMinutes}
                onChange={e => setSec({ idleMinutes: e.target.value })} />
            </div>
          </FormSection>

          <FormSection title="Marca" icon="layout" description="Logotipo, cor, marca d'água e termo de uso que os usuários desta empresa veem.">
            <div className="segmented pl-segmented" role="radiogroup" aria-label="Marca da empresa">
              <button type="button" role="radio" aria-checked={!draft.ownBrand} className={!draft.ownBrand ? 'active' : ''} onClick={() => set({ ownBrand: false })}>
                {reseller ? 'Usar marca da revenda' : 'Usar marca NUVMI'}</button>
              <button type="button" role="radio" aria-checked={draft.ownBrand} className={draft.ownBrand ? 'active' : ''} onClick={() => set({ ownBrand: true })}>Marca própria</button>
            </div>
            {draft.ownBrand
              ? <BrandFields value={draft.brand} owner={draft.name} onChange={brand => set({ brand })} />
              : <p className="pl-section-help">{reseller ? `Os usuários verão a marca de ${reseller.name}.` : 'Os usuários verão a marca NUVMI Vision.'}</p>}
          </FormSection>
          <FormActions cancel={cancel} submit={item ? 'Salvar alterações' : 'Criar empresa'} />
        </div>
        <aside className="pl-form-aside">
          <Card title="Prévia da marca">
            <BrandPreview brand={draft.ownBrand ? draft.brand : inheritedBrand} owner={draft.ownBrand ? draft.name || 'Nova empresa' : reseller?.name || 'NUVMI Vision'}
              scene={2} caption={draft.ownBrand ? 'Marca própria da empresa.' : reseller ? `Herdada de ${reseller.name}.` : 'Marca da plataforma.'} />
          </Card>
        </aside>
      </form>
    </div>
  );
}

const TABS = ['visao', 'unidades', 'blocos', 'cameras', 'usuarios', 'monitoramento', 'seguranca', 'marca'] as const;
const tabLabels: Record<(typeof TABS)[number], string> = { visao: 'Visão geral', unidades: 'Unidades', blocos: 'Blocos e apartamentos', cameras: 'Câmeras', usuarios: 'Usuários', monitoramento: 'Central e horário', seguranca: 'Segurança', marca: 'Marca' };
const cameraStatus: Record<string, [string, string]> = { online: ['Online', 'success'], offline: ['Offline', 'neutral'], error: ['Com erro', 'danger'] };

export function CompanyDetail() {
  const { id } = useParams();
  const mobile = useIsMobile();
  const { toast, confirm } = useFeedback();
  const data = useData();
  const actions = useCollectionActions('companies');
  const chosenTab = useTab(TABS, 'visao');
  const me = useMyPermissions();
  const unitFilter = useQueryParam('unidade');
  const item = data.companies.find(c => c.id === id);
  if (data.isLoading) return <Loading />;
  if (!item) return <Missing title="Empresa não encontrada" description="Confira o endereço ou volte à lista de empresas." base={BASE} label="Empresas" />;

  const path = detailLink(BASE, item.id);
  // Blocos e apartamentos só existem para quem tem moradores (condomínio e residencial).
  const housingOn = usesHousing(item.type);
  const tab = chosenTab === 'blocos' && !housingOn ? 'visao' : chosenTab;
  const shownTabs = TABS.filter(t => t !== 'blocos' || housingOn);
  const reseller = data.resellers.find(r => r.id === item.resellerId) ?? null;
  const integrator = data.resellers.find(r => r.id === item.integratorId) ?? null;
  const plan = data.plans.find(p => p.id === item.planId) ?? null;
  const u = companyUsage(item, plan, data.cameras, data.users);
  const cameras = camerasOf(item.id, data.cameras);
  const team = usersOf(item.id, data.users);
  const units = item.units ?? [];
  const unitName = (unitId: string | null | undefined) => units.find(x => x.id === unitId)?.name ?? 'Sem unidade';
  const shownCameras = unitFilter ? cameras.filter(c => c.unitId === unitFilter) : cameras;
  const brand = effectiveBrand(item, reseller);
  const sec = item.security ?? defaultSecurity;
  const paused = item.status === 'suspended';
  const stateLabel = paused ? 'Reativar empresa' : 'Suspender empresa';
  const changeState = () => confirm({
    title: `${stateLabel}?`,
    body: paused ? `Os usuários de ${item.name} voltam a entrar no sistema.` : `Os ${number.format(team.length)} usuários de ${item.name} deixam de entrar no sistema. As gravações continuam guardadas.`,
    label: stateLabel, danger: !paused,
    async onConfirm() {
      try { await actions.update(item.id, toggleSuspension(item, STATUSES)); toast(saved('Status atualizado na demonstração.', 'Status atualizado.'), 'success'); }
      catch { toast('Não foi possível atualizar o status. Tente novamente.', 'danger'); }
    }
  });
  const stateButton = <Button onClick={changeState} variant={paused ? 'secondary' : 'danger'} icon={paused ? 'checkCircle' : 'pause'}>{stateLabel}</Button>;
  const editButton = <Button to={`${path}/editar`} icon="edit" variant="primary">Editar empresa</Button>;
  const overrides = team.filter(x => x.access && (x.access.mfa !== null || x.access.maxSessions !== null || x.access.lockAfter !== null || x.access.idleMinutes !== null)).length;

  return (
    <div className="ad-page pl-page">
      <BackLink to={reseller ? `${BASE}?revenda=${encodeURIComponent(reseller.id)}` : BASE} label="Empresas" />
      <PageHeader title={item.name} eyebrow={typeLabel(item.type).toUpperCase()}
        description={<span className="pl-header-meta"><PStatus map={companyStatuses} status={item.status} /> {reseller ? <>Revenda <Link className="link" to={detailLink('/parceiros', reseller.id)}>{reseller.name}</Link></> : 'Cliente direto NUVMI'} · {plan ? `plano ${plan.name}` : 'sem plano'}</span>}
        actions={mobile ? <>{editButton}{stateButton}</> : <>{stateButton}{editButton}</>} />
      <Tabs items={shownTabs.map(t => ({ label: t === 'cameras' ? `Câmeras (${cameras.length})` : t === 'usuarios' ? `Usuários (${team.length})` : t === 'unidades' ? `Unidades (${units.length})` : t === 'blocos' && item.housing ? `Blocos (${item.housing.blocks.length})` : tabLabels[t], to: `${path}?aba=${t}`, active: tab === t }))} />

      {tab === 'visao' && (
        <div className="ad-split">
          <Card title="Dados do cliente">
            <Facts items={[
              ['Tipo', typeLabel(item.type)], [item.type === 'residencial' ? 'Titular' : 'Razão social', item.legalName],
              [item.type === 'residencial' ? 'CPF ou CNPJ' : 'CNPJ', item.document], ['Responsável', item.contact], ['E-mail', item.email], ['Telefone', item.phone],
              ...(housingOn ? [['Apartamentos', <Link className="link" to={`${path}?aba=blocos`}>{housingSummary(item.housing) || 'Ainda não gerados'}</Link>] as [string, ReactNode]] : []),
              ['Cidade', item.city], ['Endereço', item.address], ['Cliente desde', item.since ? brDate(item.since) : ''], ['Status', <PStatus map={companyStatuses} status={item.status} />],
              ['Revenda', reseller ? <Link className="link" to={detailLink('/parceiros', reseller.id)}>{reseller.name}</Link> : 'Cliente direto NUVMI'],
              ['Integrador responsável', integrator
                ? <span className="ad-list-text"><Link className="link" to={`${detailLink('/parceiros', integrator.id)}?aba=atendidas`}>{integrator.name}</Link><small>{kindLabel(integrator.kind)}{integrator.status === 'active' ? '' : ' · fora de operação'}</small></span>
                : item.integratorId ? 'Integrador removido' : 'Nenhum'],
              ['Central de monitoramento', <Link className="link" to={`${path}?aba=monitoramento`}>{item.monitoring
                ? `${data.centrals.find(c => c.id === item.monitoring!.centralId)?.name ?? 'Central removida'} · conta ${item.monitoring.account}`
                : 'Nenhuma'}</Link>]
            ]} />
          </Card>
          <Card title={plan ? `Plano ${plan.name}` : 'Plano'} className="ad-aside" action={plan ? <Link className="link" to={`/planos/${encodeURIComponent(plan.id)}/editar`}>Ver plano</Link> : undefined}>
            {plan ? <>
              <p className="pl-price"><strong>{brl.format(plan.monthlyPrice)}</strong><span>/mês · {reseller ? reseller.name : 'NUVMI'}</span></p>
              <UsageBar label="Câmeras" value={u.cameras} noun="câmeras do plano" />
              <UsageBar label="Usuários" value={u.users} noun="usuários do plano" />
              <UsageBar label="Gravação" value={u.retention} noun="dias (maior retenção configurada)" />
              <div><span className="field-label">Analíticos incluídos</span><AnalyticBadges keys={plan.analytics} /></div>
              {(u.cameras.over || u.users.over || u.retention.over) && <Info tone="warning">A empresa está acima do que o plano permite. Troque o plano ou ajuste o cadastro.</Info>}
            </> : <Info tone="warning">Empresa sem plano. Escolha um plano no cadastro.</Info>}
          </Card>
        </div>
      )}

      {tab === 'unidades' && (
        <Card title="Unidades" className="ad-table-card" action={<Button to={`${path}/editar`} icon="edit">Editar unidades</Button>}>
          <DataTable headers={['Unidade', 'Câmeras', 'Usuários', '']} rowKeys={units.map(x => x.id)} className="ad-table pl-table" empty="Nenhuma unidade cadastrada."
            rows={units.map(x => {
              const count = unitCameras(item.id, x.id, data.cameras).length;
              return [<span className="ad-list-text"><strong>{x.name}</strong></span>, number.format(count), number.format(team.filter(m => m.unitId === x.id).length),
                count ? <Button to={`${path}?aba=cameras&unidade=${encodeURIComponent(x.id)}`} variant="ghost" icon="camera">Ver câmeras</Button> : <span className="muted">Sem câmeras</span>];
            })} />
        </Card>
      )}

      {tab === 'blocos' && <CompanyHousing key={item.id} company={item} team={team} canEdit={me.can('companies.manage')} />}

      {tab === 'cameras' && (
        <Card title="Câmeras da empresa" className="ad-table-card" action={<UsageBar compact value={u.cameras} noun="câmeras do plano" />}>
          {unitFilter && (
            <div className="pl-context pl-context-inline">
              <Icon name="map" size={16} /><span>Unidade: <strong>{unitName(unitFilter)}</strong></span>
              <Link className="chip active" to={`${path}?aba=cameras`}>Todas as unidades <Icon name="x" size={12} /></Link>
            </div>
          )}
          <DataTable headers={['Câmera', 'Unidade', 'Local', 'Gravação', 'Status', '']} rowKeys={shownCameras.map(c => c.id)} className="ad-table pl-table" empty="Nenhuma câmera ligada a esta empresa."
            rows={shownCameras.map(c => {
              const href = detailLink('/cameras', c.id);
              return [<LinkedName name={c.name} to={href} subtitle={c.model} icon="camera" />, unitName(c.unitId), c.location || '—', `${number.format(c.retention)} dias`,
                <PStatus map={cameraStatus} status={c.status} />, <RowAction to={href} name={c.name} />];
            })} />
        </Card>
      )}

      {tab === 'usuarios' && (
        <Card title="Usuários da empresa" className="ad-table-card" action={<Button to={`/usuarios/novo?empresa=${encodeURIComponent(item.id)}`} icon="plus" variant="primary">Novo usuário</Button>}>
          {u.users.limit > 0 && <UsageBar value={u.users} noun="usuários do plano" />}
          <DataTable headers={['Usuário', 'Papel', 'Unidade', 'Status', '']} rowKeys={team.map(x => x.id)} className="ad-table pl-table" empty="Nenhum usuário nesta empresa."
            rows={team.map(x => {
              const href = detailLink('/usuarios', x.id);
              return [<LinkedName name={x.name} to={href} subtitle={x.email} />, tiers[x.tier as keyof typeof tiers]?.label ?? '—', x.unitId ? unitName(x.unitId) : 'Todas', <StatusBadge status={x.status} />, <RowAction to={href} name={x.name} />];
            })} />
        </Card>
      )}

      {tab === 'monitoramento' && (
        <CompanyMonitoring company={item} resellers={data.resellers} canEdit={me.can('companies.manage') || me.can('company.manage')} editTo={`${path}/editar`} />
      )}

      {tab === 'seguranca' && (
        <div className="ad-split">
          <Card title="Política padrão de acesso" action={<Button to={`${path}/editar`} icon="edit">Editar</Button>}>
            <Facts items={[
              ['Verificação em duas etapas', sec.mfa === 'required' ? 'Obrigatória para todos' : 'Opcional'],
              ['Sessões simultâneas', sec.maxSessions ? `Até ${number.format(sec.maxSessions)} por usuário` : 'Sem limite'],
              ['Bloqueio por senha errada', sec.lockAfter ? `Após ${number.format(sec.lockAfter)} tentativas` : 'Não bloqueia'],
              ['Sessão sem uso', `Encerra após ${number.format(sec.idleMinutes)} minutos`]
            ]} />
          </Card>
          <Card title="Exceções" className="ad-aside">
            <p className="ad-aside-copy">{overrides ? `${number.format(overrides)} ${overrides === 1 ? 'usuário tem' : 'usuários têm'} regras próprias, definidas na ficha de cada um.` : 'Todos os usuários seguem a política padrão.'}</p>
            {sec.mfa === 'required' && <p className="ad-aside-copy">{number.format(team.filter(x => !x.access?.mfaEnabled).length)} ainda não ativaram o autenticador.</p>}
          </Card>
        </div>
      )}

      {tab === 'marca' && (
        <div className="ad-split">
          <Card title="Como aparece numa captura">
            <BrandPreview brand={brand.brand} owner={brand.source === 'own' ? item.name : reseller?.name ?? 'NUVMI Vision'} scene={2} />
          </Card>
          <Card title="Origem da marca" className="ad-aside">
            <p className="ad-aside-copy">{brand.source === 'own' ? 'A empresa usa marca própria, no lugar da marca da revenda.' : brand.source === 'reseller' ? <>Herdada da revenda <Link className="link" to={`${detailLink('/parceiros', reseller!.id)}?aba=marca`}>{reseller!.name}</Link>.</> : 'Cliente direto: usa a marca NUVMI Vision.'}</p>
            {brand.brand && <Facts single items={[
              ['Cor principal', <span className="pl-swatch"><span style={{ background: brand.brand.color }} />{brand.brand.color}</span>],
              ['Marca d\'água', <code>{brand.brand.watermark || '—'}</code>],
              ['Termo de uso', termsLabels[brand.brand.terms]]
            ]} />}
            <Button to={`${path}/editar`} icon="edit">{brand.source === 'own' ? 'Editar marca' : 'Usar marca própria'}</Button>
          </Card>
        </div>
      )}
    </div>
  );
}

/** Código para pedir conta nova pela tela de login (a empresa pode trocar em "Minha empresa"). */
function accessCodeFrom(name: string) {
  const word = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(w => w.length > 2).at(-1) ?? 'EMPRESA';
  return `${word.slice(0, 10)}-${Math.floor(1000 + Math.random() * 9000)}`;
}
