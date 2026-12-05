// Revendas: lista com uso calculado, cadastro (dados, marca e limites contratados) e ficha com abas
// (visão geral, carteira, planos, marca e usuários).
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { Reseller } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Card, DataTable, Loading, PageHeader, SelectField, Stat, Tabs, TextField } from '../../components/ui';
import { filterRows, validateEmail } from '../../lib/core';
import { brDate, todayIso } from '../../lib/dates';
import { tiers } from '../../lib/permissions';
import { useIsMobile, useQueryParam } from '../../hooks/useQueryParams';
import {
  BackLink, CountLabel, Info, LinkedName, Missing, RowAction, StatBlock, StatusBadge, detailLink, saved, useValidation
} from '../administracao/shared';
import {
  AnalyticBadges, BrandFields, BrandPreview, Facts, FormActions, FormSection, PStatus, PlatformFilters, UsageBar, useTab
} from './shared';
import {
  brl, companiesOf, companyStatuses, companyUsage, decimal, defaultBrand, documentTaken, intWithin, isHexColor, number,
  planCompanies, plansOf, resellerStatuses, resellerUsage, termsLabels, toggleSuspension, typeLabel
} from './rules';

const BASE = '/revendas';
const STATUSES = ['active', 'suspended', 'inactive'];
const statusFilter = { key: 'status', label: 'Status', all: 'Todos os status', options: STATUSES.map(v => ({ value: v, label: resellerStatuses[v][0] })) };

function useData() {
  const resellers = useCollection('resellers');
  const companies = useCollection('companies');
  const cameras = useCollection('cameras');
  const plans = useCollection('plans');
  const users = useCollection('users');
  return {
    resellers: resellers.data, companies: companies.data, cameras: cameras.data, plans: plans.data, users: users.data,
    isLoading: resellers.isLoading || companies.isLoading || cameras.isLoading || plans.isLoading || users.isLoading
  };
}

export function ResellerList() {
  const mobile = useIsMobile();
  const { resellers, companies, cameras } = useData();
  const q = useQueryParam('q'), status = useQueryParam('status');
  const found = filterRows(resellers, q, ['name', 'legalName', 'document', 'contact', 'email', 'city'])
    .filter(r => !STATUSES.includes(status) || r.status === status);
  const usages = new Map(resellers.map(r => [r.id, resellerUsage(r, companies, cameras)]));
  const active = resellers.filter(r => r.status === 'active').length;
  const portfolio = companies.filter(c => c.resellerId && resellers.some(r => r.id === c.resellerId)).length;
  const used = [...usages.values()].reduce((t, u) => t + u.cameras.used, 0);
  const contracted = resellers.reduce((t, r) => t + (Number(r.limits?.cameras) || 0), 0);
  const stats = <>
    <Stat label="Revendas" value={number.format(resellers.length)} meta={`${number.format(resellers.length - active)} fora de operação`} icon="store" />
    <Stat label="Revendas ativas" value={number.format(active)} icon="checkCircle" tone="success" />
    <Stat label="Empresas na carteira" value={number.format(portfolio)} meta={`${number.format(companies.length - portfolio)} clientes diretos NUVMI`} icon="building" />
    <Stat label="Câmeras em uso" value={<>{number.format(used)}<small className="pl-stat-of"> / {number.format(contracted)}</small></>} meta="Em uso / contratadas" icon="camera" />
  </>;
  const plansButton = <Button to="/planos" icon="layers">Planos</Button>;
  const create = <Button to={`${BASE}/nova`} icon="plus" variant="primary">Nova revenda</Button>;
  const actions = mobile ? <>{create}{plansButton}</> : <>{plansButton}{create}</>;
  const rows = found.map(r => {
    const u = usages.get(r.id)!;
    const href = detailLink(BASE, r.id);
    return [
      <LinkedName name={r.name} to={href} subtitle={r.document || undefined} icon="store" />,
      <span className="ad-list-text"><strong>{r.contact || '—'}</strong><small>{r.email}</small></span>,
      r.city || '—',
      number.format(u.companies),
      <UsageBar compact value={u.cameras} noun="câmeras" />,
      <PStatus map={resellerStatuses} status={r.status} />,
      <RowAction to={href} name={r.name} />
    ];
  });
  return (
    <div className="ad-page pl-page">
      <PageHeader title="Revendas" description="Parceiros que vendem a NUVMI Vision com marca própria, têm carteira de empresas e criam os próprios planos." actions={actions} />
      {mobile ? <StatBlock summary={`${number.format(resellers.length)} revendas · ${number.format(active)} ativas`}>{stats}</StatBlock> : <div className="stats-grid ad-stats">{stats}</div>}
      <Card title="Lista de revendas" action={<CountLabel filtered={found.length} total={resellers.length} />} className="ad-table-card">
        <PlatformFilters placeholder="Buscar revenda, CNPJ, contato ou cidade" searchLabel="Buscar revendas" filters={[statusFilter]} />
        <DataTable headers={['Revenda', 'Contato', 'Cidade', 'Empresas', 'Câmeras usadas / limite', 'Status', '']} rows={rows} rowKeys={found.map(r => r.id)}
          className="ad-table pl-table" empty="Nenhuma revenda encontrada com estes filtros." />
      </Card>
    </div>
  );
}

type Draft = Omit<Reseller, 'id' | 'limits'> & { id?: string; limitCameras: string; limitStorage: string };

const blank = (): Draft => ({
  name: '', legalName: '', document: '', contact: '', email: '', phone: '', city: '', status: 'active', since: todayIso(),
  brand: defaultBrand(), limitCameras: '50', limitStorage: '5'
});

function toDraft(r: Reseller): Draft {
  return { ...r, brand: { ...defaultBrand(), ...r.brand }, limitCameras: String(r.limits?.cameras ?? ''), limitStorage: String(r.limits?.storageTb ?? '').replace('.', ',') };
}

export function ResellerForm({ editing = false }: { editing?: boolean }) {
  const { id } = useParams();
  const { resellers, companies, cameras, isLoading } = useData();
  const item = editing ? resellers.find(r => r.id === id) ?? null : null;
  if (editing && isLoading) return <Loading />;
  if (editing && !item) return <Missing title="Revenda não encontrada" description="Confira o endereço ou volte à lista de revendas." base={BASE} label="Revendas" />;
  return <ResellerFormBody key={item?.id || 'new'} item={item} resellers={resellers} inUse={item ? resellerUsage(item, companies, cameras).cameras.used : 0} />;
}

function ResellerFormBody({ item, resellers, inUse }: { item: Reseller | null; resellers: Reseller[]; inUse: number }) {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const fail = useValidation();
  const actions = useCollectionActions('resellers');
  const [draft, setDraft] = useState<Draft>(() => (item ? toDraft(item) : blank()));
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const cancel = item ? detailLink(BASE, item.id) : BASE;
  const storage = Number(draft.limitStorage.replace(',', '.'));
  const limitBelowUse = intWithin(draft.limitCameras, 0, 1_000_000) && Number(draft.limitCameras) < inUse;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const required: Array<[keyof Draft, string]> = [['name', 'nome fantasia'], ['legalName', 'razão social'], ['document', 'CNPJ'], ['contact', 'responsável'], ['email', 'e-mail']];
    for (const [key, label] of required) if (!String(draft[key] ?? '').trim()) return fail(`Preencha o campo ${label}.`, form, key);
    if (!validateEmail(draft.email)) return fail('Informe um e-mail válido.', form, 'email');
    if (documentTaken(draft.document, resellers, item?.id)) return fail('Já existe uma revenda com este CNPJ.', form, 'document');
    if (!STATUSES.includes(draft.status)) return fail('Selecione um status válido.', form, 'status');
    if (!isHexColor(draft.brand.color)) return fail('Informe a cor no formato #RRGGBB.', form, 'brandColor');
    if (draft.brand.terms !== 'system' && !draft.brand.termsText.trim()) return fail('Escreva o texto do termo próprio.', form, 'termsText');
    if (!intWithin(draft.limitCameras, 1, 1_000_000)) return fail('Informe um limite de câmeras inteiro, a partir de 1.', form, 'limitCameras');
    if (!Number.isFinite(storage) || storage <= 0 || storage > 100_000) return fail('Informe o armazenamento em TB (maior que zero).', form, 'limitStorage');
    const { limitCameras, limitStorage: _s, id: _id, ...rest } = draft;
    const record = {
      ...rest, name: rest.name.trim(), legalName: rest.legalName.trim(), document: rest.document.trim(), contact: rest.contact.trim(),
      email: rest.email.trim(), phone: rest.phone.trim(), city: rest.city.trim(),
      brand: { ...rest.brand, watermark: rest.brand.watermark.trim(), termsText: rest.brand.terms === 'system' ? '' : rest.brand.termsText.trim() },
      limits: { cameras: Number(limitCameras), storageTb: storage }
    };
    try {
      let savedId: string;
      if (item) {
        await actions.update(item.id, item.status !== record.status ? { ...record, previousStatus: undefined } : record);
        savedId = item.id;
      } else savedId = (await actions.create(record)).id;
      navigate(detailLink(BASE, savedId));
      toast(item ? saved('Alterações salvas neste navegador.', 'Alterações salvas.') : saved('Revenda criada na demonstração.', 'Revenda criada.'), 'success');
    } catch {
      toast('Não foi possível salvar. Revise os dados e tente novamente.', 'danger');
    }
  }

  return (
    <div className="ad-page pl-page">
      <BackLink to={cancel} label={item ? 'Voltar à revenda' : 'Revendas'} />
      <PageHeader title={item ? 'Editar revenda' : 'Nova revenda'} description={item ? `Atualize os dados, a marca e os limites de ${item.name}.` : 'Cadastre o parceiro, a marca que os clientes dele vão ver e o que ele contratou da NUVMI.'} />
      <form className="pl-form" onSubmit={submit} noValidate>
        <div className="pl-form-main">
          <FormSection title="Dados da revenda" icon="store" description="Identificação e contato do parceiro.">
            <div className="form-grid ad-form-grid">
              <TextField label="Nome fantasia" name="name" required maxLength={100} value={draft.name} onChange={e => set({ name: e.target.value })} placeholder="Ex.: Parceiro Exemplo" />
              <TextField label="Razão social" name="legalName" required maxLength={160} value={draft.legalName} onChange={e => set({ legalName: e.target.value })} placeholder="Parceiro Exemplo Tecnologia Ltda." />
              <TextField label="CNPJ" name="document" required maxLength={20} inputMode="numeric" value={draft.document} onChange={e => set({ document: e.target.value })} placeholder="00.000.000/0000-00" />
              <TextField label="Responsável" name="contact" required maxLength={100} value={draft.contact} onChange={e => set({ contact: e.target.value })} placeholder="Nome de quem responde pela revenda" />
              <TextField label="E-mail" name="email" type="email" required maxLength={254} inputMode="email" autoCapitalize="none" spellCheck={false} value={draft.email} onChange={e => set({ email: e.target.value })} placeholder="contato@exemplo.test" />
              <TextField label="Telefone" name="phone" type="tel" maxLength={30} value={draft.phone} onChange={e => set({ phone: e.target.value })} placeholder="+55 (00) 0000-0000" />
              <TextField label="Cidade" name="city" maxLength={100} value={draft.city} onChange={e => set({ city: e.target.value })} placeholder="Cidade · UF" />
              <SelectField label="Status" name="status" value={draft.status} onChange={e => set({ status: e.target.value })} options={STATUSES.map(v => ({ value: v, label: resellerStatuses[v][0] }))}
                help={draft.status === 'suspended' ? 'Empresas da carteira continuam no ar; a revenda perde o acesso ao painel.' : undefined} />
            </div>
          </FormSection>
          <FormSection title="Marca" icon="layout" description="O que as empresas da carteira veem: logotipo no login, cor, marca d'água nas capturas e termo de uso. Cada empresa pode ter marca própria.">
            <BrandFields value={draft.brand} owner={draft.name} onChange={brand => set({ brand })} />
          </FormSection>
          <FormSection title="Limites contratados da NUVMI" icon="sliders" description="O teto da revenda. Os planos que ela cria não podem passar destes valores.">
            <div className="form-grid ad-form-grid">
              <TextField label="Câmeras" name="limitCameras" required type="number" min={1} step={1} inputMode="numeric" value={draft.limitCameras} onChange={e => set({ limitCameras: e.target.value })}
                help={item ? `Hoje a carteira usa ${number.format(inUse)} câmeras.` : 'Total de câmeras somando todas as empresas da carteira.'} />
              <TextField label="Armazenamento (TB)" name="limitStorage" required inputMode="decimal" value={draft.limitStorage} onChange={e => set({ limitStorage: e.target.value })} placeholder="10" />
            </div>
            {limitBelowUse && <Info tone="warning">O limite ficou abaixo do que a carteira já usa ({number.format(inUse)} câmeras). Novas câmeras não poderão ser adicionadas até liberar espaço.</Info>}
          </FormSection>
          <FormActions cancel={cancel} submit={item ? 'Salvar alterações' : 'Criar revenda'} />
        </div>
        <aside className="pl-form-aside">
          <Card title="Prévia da marca">
            <BrandPreview brand={draft.brand} owner={draft.name || 'Nova revenda'} caption="Assim a captura de uma câmera aparece para as empresas da carteira." />
          </Card>
        </aside>
      </form>
    </div>
  );
}

const TABS = ['visao', 'carteira', 'planos', 'marca', 'usuarios'] as const;
const tabLabels: Record<(typeof TABS)[number], string> = { visao: 'Visão geral', carteira: 'Carteira', planos: 'Planos', marca: 'Marca', usuarios: 'Usuários' };

export function ResellerDetail() {
  const { id } = useParams();
  const { toast, confirm } = useFeedback();
  const mobile = useIsMobile();
  const data = useData();
  const actions = useCollectionActions('resellers');
  const tab = useTab(TABS, 'visao');
  const item = data.resellers.find(r => r.id === id);
  if (data.isLoading) return <Loading />;
  if (!item) return <Missing title="Revenda não encontrada" description="Confira o endereço ou volte à lista de revendas." base={BASE} label="Revendas" />;

  const path = detailLink(BASE, item.id);
  const u = resellerUsage(item, data.companies, data.cameras);
  const portfolio = companiesOf(item.id, data.companies);
  const plans = plansOf(item.id, data.plans);
  const team = data.users.filter(x => x.resellerId === item.id);
  const paused = item.status === 'suspended';
  const stateLabel = paused ? 'Reativar revenda' : 'Suspender revenda';
  const changeState = () => confirm({
    title: `${stateLabel}?`,
    body: paused
      ? `${item.name} volta a acessar o painel da revenda.`
      : `${item.name} perde o acesso ao painel da revenda. As ${number.format(u.companies)} empresas da carteira continuam funcionando.`,
    label: stateLabel, danger: !paused,
    async onConfirm() {
      try { await actions.update(item.id, toggleSuspension(item, STATUSES)); toast(saved('Status atualizado na demonstração.', 'Status atualizado.'), 'success'); }
      catch { toast('Não foi possível atualizar o status. Tente novamente.', 'danger'); }
    }
  });

  const stateButton = <Button onClick={changeState} variant={paused ? 'secondary' : 'danger'} icon={paused ? 'checkCircle' : 'pause'}>{stateLabel}</Button>;
  const editButton = <Button to={`${path}/editar`} icon="edit" variant="primary">Editar revenda</Button>;
  const headerActions = mobile ? <>{editButton}{stateButton}</> : <>{stateButton}{editButton}</>;

  return (
    <div className="ad-page pl-page">
      <BackLink to={BASE} label="Revendas" />
      <PageHeader title={item.name} eyebrow="REVENDA" description={<span className="pl-header-meta"><PStatus map={resellerStatuses} status={item.status} /> {item.city || 'Cidade não informada'} · parceira desde {item.since ? brDate(item.since) : '—'}</span>}
        actions={headerActions} />
      <Tabs items={TABS.map(t => ({ label: t === 'carteira' ? `${tabLabels[t]} (${portfolio.length})` : t === 'usuarios' ? `${tabLabels[t]} (${team.length})` : tabLabels[t], to: `${path}?aba=${t}`, active: tab === t }))} />

      {tab === 'visao' && (
        <div className="ad-split">
          <Card title="Dados da revenda">
            <Facts items={[
              ['Nome fantasia', item.name], ['Razão social', item.legalName], ['CNPJ', item.document], ['Responsável', item.contact],
              ['E-mail', item.email], ['Telefone', item.phone], ['Cidade', item.city], ['Status', <PStatus map={resellerStatuses} status={item.status} />]
            ]} />
          </Card>
          <Card title="Uso dos limites" className="ad-aside">
            <UsageBar label="Câmeras" value={u.cameras} noun="câmeras contratadas" />
            <Facts single items={[
              ['Armazenamento contratado', `${decimal.format(item.limits?.storageTb ?? 0)} TB`],
              ['Empresas na carteira', `${number.format(u.companies)} (${number.format(u.active)} ativas)`],
              ['Planos criados', number.format(plans.length)]
            ]} />
            {u.cameras.over && <Info tone="warning">A carteira passou do limite de câmeras contratado. Revise o contrato com a NUVMI.</Info>}
          </Card>
        </div>
      )}

      {tab === 'carteira' && (
        <Card title="Empresas da carteira" className="ad-table-card" action={<Button to={`/empresas/nova?revenda=${encodeURIComponent(item.id)}`} icon="plus" variant="primary">Nova empresa</Button>}>
          <DataTable headers={['Empresa', 'Plano', 'Câmeras', 'Status', '']} rowKeys={portfolio.map(c => c.id)} className="ad-table pl-table"
            empty="Nenhuma empresa na carteira ainda."
            rows={portfolio.map(c => {
              const plan = data.plans.find(p => p.id === c.planId);
              const cu = companyUsage(c, plan, data.cameras, data.users);
              const href = detailLink('/empresas', c.id);
              return [<LinkedName name={c.name} to={href} subtitle={typeLabel(c.type)} icon="building" />, plan?.name ?? <span className="muted">Sem plano</span>,
                <UsageBar compact value={cu.cameras} noun="câmeras" />, <PStatus map={companyStatuses} status={c.status} />, <RowAction to={href} name={c.name} />];
            })} />
          {portfolio.length > 0 && <div className="pl-card-foot"><Button to={`/empresas?revenda=${encodeURIComponent(item.id)}`} variant="ghost" icon="chevronRight">Abrir na lista de empresas</Button></div>}
        </Card>
      )}

      {tab === 'planos' && (
        <Card title="Planos da revenda" className="ad-table-card" action={<Button to={`/planos/novo?revenda=${encodeURIComponent(item.id)}&de=revenda`} icon="plus" variant="primary">Novo plano</Button>}>
          <DataTable headers={['Plano', 'Preço mensal', 'Limites', 'Analíticos', 'Empresas', 'Status', '']} rowKeys={plans.map(p => p.id)} className="ad-table pl-table"
            empty="Esta revenda ainda não criou planos."
            rows={plans.map(p => [
              <span className="ad-list-text"><strong>{p.name}</strong><small>{p.description}</small></span>,
              brl.format(p.monthlyPrice),
              <span className="ad-list-text"><strong>{number.format(p.maxCameras)} câmeras</strong><small>{number.format(p.maxUsers)} usuários · {number.format(p.retentionDays)} dias</small></span>,
              <AnalyticBadges keys={p.analytics} />,
              number.format(planCompanies(p.id, data.companies).length),
              p.active ? <PStatus map={resellerStatuses} status="active" /> : <PStatus map={resellerStatuses} status="inactive" />,
              <Button to={`/planos/${encodeURIComponent(p.id)}/editar?revenda=${encodeURIComponent(item.id)}&de=revenda`} icon="edit" variant="ghost" aria-label={`Editar plano ${p.name}`}>{mobile ? 'Editar plano' : ''}</Button>
            ])} />
          <div className="pl-card-foot"><Button to={`/planos?revenda=${encodeURIComponent(item.id)}`} variant="ghost" icon="chevronRight">Ver na tela de planos</Button></div>
        </Card>
      )}

      {tab === 'marca' && (
        <div className="ad-split">
          <Card title="Como aparece numa captura">
            <BrandPreview brand={item.brand} owner={item.name} caption="Empresas da carteira sem marca própria usam esta." />
          </Card>
          <Card title="Configuração da marca" className="ad-aside">
            <Facts single items={[
              ['Cor principal', <span className="pl-swatch"><span style={{ background: item.brand?.color }} />{item.brand?.color || '—'}</span>],
              ['Logotipo', item.brand?.logo ? 'Enviado' : 'Sem imagem (usa a inicial na cor principal)'],
              ['Marca d\'água', <code>{item.brand?.watermark || '—'}</code>],
              ['Termo de uso', termsLabels[item.brand?.terms ?? 'system']],
              ['Empresas com marca própria', number.format(portfolio.filter(c => c.brand).length)]
            ]} />
            <Button to={`${path}/editar`} icon="edit">Editar marca</Button>
          </Card>
        </div>
      )}

      {tab === 'usuarios' && (
        <Card title="Equipe da revenda" className="ad-table-card">
          <DataTable headers={['Usuário', 'Papel', 'Status', 'Último acesso', '']} rowKeys={team.map(x => x.id)} className="ad-table pl-table"
            empty="Nenhum usuário ligado a esta revenda."
            rows={team.map(x => {
              const href = detailLink('/usuarios', x.id);
              return [<LinkedName name={x.name} to={href} subtitle={x.email} />, tiers[x.tier as keyof typeof tiers]?.label ?? '—', <StatusBadge status={x.status} />, x.lastAccess || '—', <RowAction to={href} name={x.name} />];
            })} />
        </Card>
      )}
    </div>
  );
}
