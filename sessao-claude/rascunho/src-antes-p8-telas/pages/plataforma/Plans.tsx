// Planos: catálogo por parceiro que vende (revenda) ou NUVMI, para clientes diretos; cadastro com limites e analíticos,
// e exclusão só quando nenhuma empresa usa o plano. Integradores puros não têm planos.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { AnalyticKey, Plan } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, SelectField, Stat, TextAreaField, TextField } from '../../components/ui';
import { useIsMobile, useQueryParam } from '../../hooks/useQueryParams';
import { filterRows } from '../../lib/core';
import { analyticLabels } from '../../lib/permissions';
import { BackLink, CountLabel, Info, Missing, StatBlock, detailLink, saved, useValidation } from '../administracao/shared';
import { AnalyticBadges, FormActions, FormSection, PlatformFilters } from './shared';
import { brl, intWithin, number, parsePrice, planCompanies, priceInput, sells } from './rules';
import { VALIDITY_OPTIONS, validityLabel } from '../../lib/clips';

const BASE = '/planos';
const NUVMI = 'nuvmi';
const analyticKeys = Object.keys(analyticLabels) as AnalyticKey[];

/** Durações prontas para o corte (horas); qualquer número de 1 a 24 também vale. */
const CLIP_HOURS = [2, 12];
const KEEP = 'manter';
const OTHER = 'outro';
/** Por quanto tempo o registro de atividades fica guardado (dias). */
const AUDIT_DAYS = [{ value: '90', label: '90 dias' }, { value: '365', label: '1 ano' }, { value: '1825', label: '5 anos' }];
const auditDaysLabel = (d: number | undefined) => AUDIT_DAYS.find(o => o.value === String(d ?? 365))?.label ?? `${number.format(d ?? 365)} dias`;
const hoursLabel = (h: number) => `${number.format(h)} ${h === 1 ? 'hora' : 'horas'}`;
/** "Cortes de até 2 horas · guardados por até 7 dias" (ou "podem ser mantidos"). */
function clipsSummary(clips: Plan['clips'] | undefined) {
  const c = clips ?? { maxHours: 2, maxDays: 7 };
  return { hours: `Cortes de até ${hoursLabel(c.maxHours)}`, days: c.maxDays === null ? 'Cortes podem ser mantidos' : `Cortes guardados até ${number.format(c.maxDays)} dias` };
}

function useData() {
  const plans = useCollection('plans');
  const resellers = useCollection('resellers');
  const companies = useCollection('companies');
  const cameras = useCollection('cameras');
  const users = useCollection('users');
  return {
    plans: plans.data, resellers: resellers.data, companies: companies.data, cameras: cameras.data, users: users.data,
    isLoading: plans.isLoading || resellers.isLoading || companies.isLoading
  };
}

export function PlanList() {
  const mobile = useIsMobile();
  const { plans, resellers, companies } = useData();
  const q = useQueryParam('q'), owner = useQueryParam('revenda'), status = useQueryParam('status');
  const context = owner && owner !== NUVMI ? resellers.find(r => r.id === owner) : null;
  const found = filterRows(plans, q, ['name', 'description'])
    .filter(p => !owner || (owner === NUVMI ? !p.resellerId : p.resellerId === owner))
    .filter(p => status !== 'active' || p.active).filter(p => status !== 'inactive' || !p.active);
  const ownerName = (p: Plan) => (p.resellerId ? resellers.find(r => r.id === p.resellerId)?.name ?? 'Parceiro removido' : 'NUVMI');
  const withPlan = companies.filter(c => plans.some(p => p.id === c.planId)).length;
  const revenue = companies.filter(c => c.status === 'active').reduce((t, c) => t + (plans.find(p => p.id === c.planId)?.monthlyPrice ?? 0), 0);
  const stats = <>
    <Stat label="Planos" value={number.format(plans.length)} meta={`${number.format(plans.filter(p => !p.resellerId).length)} da NUVMI`} icon="layers" />
    <Stat label="Planos ativos" value={number.format(plans.filter(p => p.active).length)} icon="checkCircle" tone="success" />
    <Stat label="Empresas com plano" value={number.format(withPlan)} meta={`de ${number.format(companies.length)} empresas`} icon="building" />
    <Stat label="Receita mensal" value={brl.format(revenue)} meta="Soma dos planos das empresas ativas" icon="chart" />
  </>;
  const filters = [
    { key: 'revenda', label: 'Revenda', all: 'Todas as revendas', options: [{ value: NUVMI, label: 'NUVMI (clientes diretos)' }, ...resellers.filter(r => sells(r.kind) || plans.some(p => p.resellerId === r.id)).map(r => ({ value: r.id, label: r.name }))] },
    { key: 'status', label: 'Status', all: 'Ativos e desativados', options: [{ value: 'active', label: 'Ativos' }, { value: 'inactive', label: 'Desativados' }] }
  ];
  const createLink = `${BASE}/novo${owner && (owner === NUVMI || (context && sells(context.kind))) ? `?revenda=${encodeURIComponent(owner)}` : ''}`;
  return (
    <div className="ad-page pl-page">
      {context ? <BackLink to={`${detailLink('/parceiros', context.id)}?aba=planos`} label={context.name} /> : <BackLink to="/parceiros" label="Parceiros" />}
      <PageHeader title="Planos" description="Cada parceiro que vende (revenda) cria os próprios planos para a carteira; a NUVMI tem os planos dos clientes diretos. Integradores não têm planos. Um plano define limites e analíticos liberados."
        actions={<Button to={createLink} icon="plus" variant="primary">Novo plano</Button>} />
      {mobile ? <StatBlock summary={`${number.format(plans.length)} planos · ${number.format(withPlan)} empresas`}>{stats}</StatBlock> : <div className="stats-grid ad-stats">{stats}</div>}
      <Card title="Catálogo de planos" action={<CountLabel filtered={found.length} total={plans.length} />} className="ad-table-card">
        <PlatformFilters placeholder="Buscar plano" searchLabel="Buscar planos" filters={filters} />
        {found.length ? (
          <div className="pl-plan-grid">
            {found.map(p => {
              const using = planCompanies(p.id, companies).length;
              return (
                <article key={p.id} className="pl-plan-card">
                  <header>
                    <div><h3>{p.name}</h3><small>{ownerName(p)}</small></div>
                    {p.active ? <Badge tone="success">Ativo</Badge> : <Badge>Desativado</Badge>}
                  </header>
                  <p className="pl-price"><strong>{brl.format(p.monthlyPrice)}</strong><span>/mês</span></p>
                  {p.description && <p className="pl-plan-desc">{p.description}</p>}
                  <ul className="pl-plan-limits">
                    <li><Icon name="camera" size={15} />{number.format(p.maxCameras)} câmeras</li>
                    <li><Icon name="users" size={15} />{number.format(p.maxUsers)} usuários</li>
                    <li><Icon name="harddrive" size={15} />{number.format(p.retentionDays)} dias de gravação</li>
                    <li><Icon name="film" size={15} />{clipsSummary(p.clips).hours}</li>
                    <li><Icon name="clock" size={15} />{clipsSummary(p.clips).days}</li>
                    <li><Icon name="activity" size={15} />Registro de atividades: {auditDaysLabel(p.auditDays)}</li>
                  </ul>
                  <AnalyticBadges keys={p.analytics} />
                  <footer>
                    <span className="muted">{using ? `${number.format(using)} ${using === 1 ? 'empresa usando' : 'empresas usando'}` : 'Nenhuma empresa usando'}</span>
                    <Button to={`${BASE}/${encodeURIComponent(p.id)}/editar`} icon="edit" variant="secondary" aria-label={`Editar plano ${p.name}`}>Editar</Button>
                  </footer>
                </article>
              );
            })}
          </div>
        ) : <EmptyState title="Nenhum plano encontrado" description="Mude os filtros ou crie um plano." action={<Button to={createLink} icon="plus">Novo plano</Button>} />}
      </Card>
    </div>
  );
}

interface Draft { owner: string; name: string; description: string; price: string; maxCameras: string; maxUsers: string; retentionDays: string; analytics: AnalyticKey[]; active: boolean; clipHours: string; clipHoursOther: string; clipDays: string; auditDays: string }

export function PlanForm({ editing = false }: { editing?: boolean }) {
  const { id } = useParams();
  const data = useData();
  const prefill = useQueryParam('revenda');
  const from = useQueryParam('de');
  const item = editing ? data.plans.find(p => p.id === id) ?? null : null;
  if (data.isLoading) return <Loading />;
  if (editing && !item) return <Missing title="Plano não encontrado" description="Confira o endereço ou volte à lista de planos." base={BASE} label="Planos" />;
  const owner = item ? item.resellerId ?? NUVMI : data.resellers.some(r => r.id === prefill && sells(r.kind)) ? prefill : NUVMI;
  return <PlanFormBody key={item?.id || `new-${owner}`} item={item} owner={owner} fromReseller={from === 'revenda' && owner !== NUVMI && owner === prefill} data={data} />;
}

function PlanFormBody({ item, owner, fromReseller, data }: { item: Plan | null; owner: string; fromReseller: boolean; data: ReturnType<typeof useData> }) {
  const navigate = useNavigate();
  const { toast, confirm, openModal, closeModal } = useFeedback();
  const fail = useValidation();
  const actions = useCollectionActions('plans');
  const [draft, setDraft] = useState<Draft>(() => ({
    owner, name: item?.name ?? '', description: item?.description ?? '', price: item ? priceInput(item.monthlyPrice) : '',
    maxCameras: String(item?.maxCameras ?? 8), maxUsers: String(item?.maxUsers ?? 10), retentionDays: String(item?.retentionDays ?? 15),
    analytics: item?.analytics ? [...item.analytics] : ['perimeter'], active: item?.active ?? true,
    clipHours: CLIP_HOURS.includes(item?.clips?.maxHours ?? 2) ? String(item?.clips?.maxHours ?? 2) : OTHER,
    clipHoursOther: String(item?.clips?.maxHours ?? 4),
    clipDays: item?.clips ? (item.clips.maxDays === null ? KEEP : String(item.clips.maxDays)) : '7',
    auditDays: String(item?.auditDays ?? 365)
  }));
  // Prazo antigo fora das opções continua aparecendo para não ser trocado sem querer.
  const auditOptions = AUDIT_DAYS.some(o => o.value === draft.auditDays) ? AUDIT_DAYS : [...AUDIT_DAYS, { value: draft.auditDays, label: `${number.format(Number(draft.auditDays))} dias` }];
  // Validade que não está entre as opções (cadastro antigo) continua aparecendo para não ser trocada sem querer.
  const dayOptions = [...VALIDITY_OPTIONS.map(d => (d === null ? KEEP : String(d))), ...(item?.clips && item.clips.maxDays !== null && !VALIDITY_OPTIONS.includes(item.clips.maxDays) ? [String(item.clips.maxDays)] : [])];
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const using = item ? planCompanies(item.id, data.companies) : [];
  const reseller = data.resellers.find(r => r.id === draft.owner) ?? null;
  const cancel = fromReseller ? `${detailLink('/parceiros', owner)}?aba=planos` : `${BASE}${draft.owner && draft.owner !== NUVMI && !item ? `?revenda=${encodeURIComponent(draft.owner)}` : ''}`;
  const camerasOver = using.filter(c => data.cameras.filter(x => x.companyId === c.id).length > Number(draft.maxCameras));
  const usersOver = using.filter(c => data.users.filter(x => x.companyId === c.id).length > Number(draft.maxUsers));

  const toggle = (key: AnalyticKey) => set({ analytics: draft.analytics.includes(key) ? draft.analytics.filter(k => k !== key) : analyticKeys.filter(k => k === key || draft.analytics.includes(k)) });

  async function save(record: Omit<Plan, 'id'>) {
    try {
      if (item) await actions.update(item.id, record); else await actions.create(record);
      navigate(fromReseller ? `${detailLink('/parceiros', owner)}?aba=planos` : `${BASE}${record.resellerId ? `?revenda=${encodeURIComponent(record.resellerId)}` : `?revenda=${NUVMI}`}`);
      toast(item ? saved('Plano salvo neste navegador.', 'Plano salvo.') : saved('Plano criado na demonstração.', 'Plano criado.'), 'success');
    } catch {
      toast('Não foi possível salvar o plano. Tente novamente.', 'danger');
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!draft.name.trim()) return fail('Dê um nome ao plano.', form, 'name');
    if (draft.owner !== NUVMI && !reseller) return fail('Escolha de quem é o plano.', form, 'owner');
    if (reseller && !sells(reseller.kind) && reseller.id !== item?.resellerId) return fail('Só parceiros que vendem (revendas) podem ter planos.', form, 'owner');
    const ownerId = reseller?.id ?? null;
    if (data.plans.some(p => p.id !== item?.id && (p.resellerId ?? null) === ownerId && p.name.trim().toLocaleLowerCase('pt-BR') === draft.name.trim().toLocaleLowerCase('pt-BR'))) {
      return fail('Já existe um plano com este nome para o mesmo dono.', form, 'name');
    }
    const price = parsePrice(draft.price);
    if (!Number.isFinite(price) || price < 0 || price > 1_000_000) return fail('Informe o preço mensal, por exemplo 199,90.', form, 'price');
    if (!intWithin(draft.maxCameras, 1, 100_000)) return fail('Câmeras: informe um número inteiro a partir de 1.', form, 'maxCameras');
    if (reseller && Number(draft.maxCameras) > (reseller.limits?.cameras ?? 0)) {
      return fail(`O plano não pode passar do limite contratado pelo parceiro (${number.format(reseller.limits?.cameras ?? 0)} câmeras).`, form, 'maxCameras');
    }
    if (!intWithin(draft.maxUsers, 1, 100_000)) return fail('Usuários: informe um número inteiro a partir de 1.', form, 'maxUsers');
    if (!intWithin(draft.retentionDays, 1, 3650)) return fail('Dias de gravação: informe de 1 a 3650.', form, 'retentionDays');
    const clipHours = draft.clipHours === OTHER ? draft.clipHoursOther : draft.clipHours;
    if (!intWithin(clipHours, 1, 24)) return fail('Duração máxima do corte: informe de 1 a 24 horas.', form, draft.clipHours === OTHER ? 'clipHoursOther' : 'clipHours');
    if (!dayOptions.includes(draft.clipDays)) return fail('Escolha a maior validade dos cortes.', form, 'clipDays');
    const record: Omit<Plan, 'id'> = {
      resellerId: ownerId, name: draft.name.trim(), description: draft.description.trim(), monthlyPrice: Math.round(price * 100) / 100,
      maxCameras: Number(draft.maxCameras), maxUsers: Number(draft.maxUsers), retentionDays: Number(draft.retentionDays),
      analytics: analyticKeys.filter(k => draft.analytics.includes(k)), active: draft.active,
      clips: { maxHours: Number(clipHours), maxDays: draft.clipDays === KEEP ? null : Number(draft.clipDays) },
      auditDays: Number(draft.auditDays) || 365
    };
    if (item && item.active && !record.active && using.length) {
      confirm({
        title: 'Desativar plano em uso?',
        body: `${number.format(using.length)} ${using.length === 1 ? 'empresa continua' : 'empresas continuam'} com este plano. Ele deixa de aparecer para novas empresas e para troca de plano.`,
        label: 'Desativar e salvar', danger: true, onConfirm: () => save(record)
      });
      return;
    }
    void save(record);
  }

  function remove() {
    if (!item) return;
    if (using.length) {
      openModal({
        title: 'Este plano está em uso',
        body: <div className="pl-modal-copy">
          <p>Não é possível excluir um plano que alguma empresa usa. Troque o plano destas empresas antes, ou apenas desative o plano:</p>
          <ul>{using.map(c => <li key={c.id}><Link className="link" to={detailLink('/empresas', c.id)} onClick={closeModal}>{c.name}</Link></li>)}</ul>
        </div>,
        footer: <Button variant="primary" onClick={closeModal}>Entendi</Button>
      });
      return;
    }
    confirm({
      title: `Excluir o plano ${item.name}?`, body: 'Nenhuma empresa usa este plano. A exclusão não pode ser desfeita.', label: 'Excluir plano', danger: true,
      async onConfirm() {
        try { await actions.remove(item.id); navigate(BASE); toast(saved('Plano excluído na demonstração.', 'Plano excluído.'), 'success'); }
        catch { toast('Não foi possível excluir o plano.', 'danger'); }
      }
    });
  }

  return (
    <div className="ad-page pl-page">
      <BackLink to={cancel} label={fromReseller && reseller ? `Voltar a ${reseller.name}` : 'Planos'} />
      <PageHeader title={item ? `Editar plano ${item.name}` : 'Novo plano'} description={reseller ? `Plano vendido por ${reseller.name} para a carteira.` : 'Plano da NUVMI para clientes diretos.'}
        actions={item ? <Button variant="danger" icon="trash" onClick={remove}>Excluir plano</Button> : undefined} />
      <form className="pl-form" onSubmit={submit} noValidate>
        <div className="pl-form-main">
          <FormSection title="Plano" icon="layers" description="Nome e preço que aparecem na escolha do plano da empresa.">
            <div className="form-grid ad-form-grid">
              <SelectField label="Dono do plano" name="owner" value={draft.owner} disabled={using.length > 0} onChange={e => set({ owner: e.target.value })}
                options={[{ value: NUVMI, label: 'NUVMI (clientes diretos)' }, ...data.resellers.filter(r => sells(r.kind) || r.id === item?.resellerId).map(r => ({ value: r.id, label: r.name }))]}
                help={using.length ? 'Não dá para mudar o dono de um plano em uso.' : 'Só empresas deste dono podem usar o plano. Integradores não aparecem: eles não vendem.'} />
              <TextField label="Nome" name="name" required maxLength={60} value={draft.name} onChange={e => set({ name: e.target.value })} placeholder="Ex.: Essencial" />
              <TextField label="Preço mensal (R$)" name="price" required inputMode="decimal" value={draft.price} onChange={e => set({ price: e.target.value })} placeholder="199,90"
                help={Number.isFinite(parsePrice(draft.price)) ? brl.format(parsePrice(draft.price)) : 'Use vírgula para os centavos.'} />
              <label className="ad-setting-switch pl-switch">
                <span><strong>Plano ativo</strong><small>Desativado, não aparece para novas empresas.</small></span>
                <input type="checkbox" className="switch" checked={draft.active} onChange={e => set({ active: e.target.checked })} />
              </label>
              <TextAreaField full label="Descrição" name="description" rows={2} maxLength={240} value={draft.description} onChange={e => set({ description: e.target.value })} placeholder="Para quem é este plano." />
            </div>
          </FormSection>
          <FormSection title="Limites" icon="sliders" description={reseller ? `Ninguém dá mais do que tem: o limite de câmeras não passa do contratado pelo parceiro (${number.format(reseller.limits?.cameras ?? 0)}).` : 'Limites por empresa.'}>
            <div className="form-grid ad-form-grid pl-grid-3">
              <TextField label="Câmeras" name="maxCameras" required type="number" min={1} max={reseller?.limits?.cameras} step={1} inputMode="numeric" value={draft.maxCameras} onChange={e => set({ maxCameras: e.target.value })} />
              <TextField label="Usuários" name="maxUsers" required type="number" min={1} step={1} inputMode="numeric" value={draft.maxUsers} onChange={e => set({ maxUsers: e.target.value })} />
              <TextField label="Dias de gravação" name="retentionDays" required type="number" min={1} max={3650} step={1} inputMode="numeric" value={draft.retentionDays} onChange={e => set({ retentionDays: e.target.value })} />
            </div>
            {(camerasOver.length > 0 || usersOver.length > 0) && (
              <Info tone="warning">Com estes limites, {[...new Set([...camerasOver, ...usersOver])].map(c => c.name).join(', ')} {camerasOver.length + usersOver.length > 1 ? 'ficam' : 'fica'} acima do plano.</Info>
            )}
          </FormSection>
          <FormSection title="Cortes e timelapses" icon="film" description="Quanto tempo cabe num corte de vídeo e por quanto tempo ele pode ficar guardado. Acima da duração, o sistema sugere um timelapse.">
            <div className="form-grid ad-form-grid">
              <SelectField label="Duração máxima de um corte" name="clipHours" value={draft.clipHours} onChange={e => set({ clipHours: e.target.value })}
                options={[...CLIP_HOURS.map(h => ({ value: String(h), label: hoursLabel(h) })), { value: OTHER, label: 'Outro valor' }]}
                help="Sugestão: 2 horas no plano básico e 12 horas nos maiores." />
              <SelectField label="Maior validade de um corte" name="clipDays" value={draft.clipDays} onChange={e => set({ clipDays: e.target.value })}
                options={dayOptions.map(v => ({ value: v, label: v === KEEP ? 'Manter (sem prazo)' : validityLabel(Number(v)) }))}
                help={draft.clipDays === KEEP ? 'Quem cria o corte pode guardá-lo sem prazo. O espaço usado aparece em Armazenamento.' : 'Depois disso o corte expira e sai do armazenamento.'} />
              {draft.clipHours === OTHER
                && <TextField label="Horas por corte" name="clipHoursOther" required type="number" min={1} max={24} step={1} inputMode="numeric" value={draft.clipHoursOther}
                  onChange={e => set({ clipHoursOther: e.target.value })} help="De 1 a 24 horas." />}
            </div>
          </FormSection>
          <FormSection title="Registro de atividades" icon="activity" description="Por quanto tempo fica guardado quem fez o quê, quando e de onde. Depois do prazo, os registros mais antigos saem.">
            <div className="form-grid ad-form-grid">
              <SelectField label="Guardar o registro por" name="auditDays" value={draft.auditDays} onChange={e => set({ auditDays: e.target.value })}
                options={auditOptions} help="Sugestão: 1 ano. Condomínios e empresas com exigência legal podem precisar de 5 anos." />
            </div>
          </FormSection>
          <FormSection title="Analíticos liberados" icon="brain" description="As permissões de analítico só valem para usuários de empresas cujo plano inclui o analítico.">
            <fieldset className="pl-checks">
              <legend className="ad-visually-hidden">Analíticos do plano</legend>
              {analyticKeys.map(k => (
                <label key={k} className={`pl-check ${draft.analytics.includes(k) ? 'is-on' : ''}`}>
                  <input type="checkbox" name="analytics" value={k} checked={draft.analytics.includes(k)} onChange={() => toggle(k)} />
                  <span>{analyticLabels[k]}</span>
                </label>
              ))}
            </fieldset>
          </FormSection>
          <FormActions cancel={cancel} submit={item ? 'Salvar plano' : 'Criar plano'} />
        </div>
        <aside className="pl-form-aside">
          <Card title="Empresas usando">
            {item ? (using.length ? (
              <ul className="pl-using">{using.map(c => <li key={c.id}><Link className="link" to={detailLink('/empresas', c.id)}>{c.name}</Link></li>)}</ul>
            ) : <p className="ad-aside-copy">Nenhuma empresa usa este plano. Ele pode ser excluído.</p>)
              : <p className="ad-aside-copy">Depois de criado, o plano aparece na escolha de plano das empresas {reseller ? `de ${reseller.name}` : 'diretas da NUVMI'}.</p>}
          </Card>
        </aside>
      </form>
    </div>
  );
}
