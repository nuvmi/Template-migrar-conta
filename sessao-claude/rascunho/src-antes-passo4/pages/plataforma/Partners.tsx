// Parceiros (revendas e integradores, um cadastro só): lista com tipo e uso calculado, cadastro em seções
// (dados e tipo, marca e endereço, limites, canais de aviso e webhooks) e ficha com abas.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { PartnerChannel, PartnerKind, Reseller, Webhook, WebhookEvent } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, Icon, Loading, PageHeader, SelectField, Stat, Tabs, TextField } from '../../components/ui';
import { filterRows, validateEmail, cx } from '../../lib/core';
import { brDate, todayIso } from '../../lib/dates';
import { tiers } from '../../lib/permissions';
import { publicSystemCatalog } from '../../lib/cameraSetup';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile, useQueryParam } from '../../hooks/useQueryParams';
import {
  BackLink, CountLabel, Info, LinkedName, Missing, RowAction, StatBlock, StatusBadge, detailLink, isDemo, saved, useValidation
} from '../administracao/shared';
import {
  AnalyticBadges, BrandFields, BrandPreview, Empty, Facts, FormActions, FormSection, PStatus, PlatformFilters, UsageBar, useTab
} from './shared';
import {
  blankChannel, brl, camerasOf, channelKeys, channelLabels, companiesOf, companyStatuses, companyUsage, decimal, defaultBrand,
  documentTaken, generateToken, installs, intWithin, isHexColor, isHostname, isHttpsUrl, kindMatches, kindOf, maintenanceQueue, number,
  partnerKindKeys, partnerKinds, planCompanies, plansOf, problemAlertLabel, problemAlertOptions, resellerStatuses, resellerUsage, sells,
  servedBy, termsLabels, toggleSuspension, tokenHint, typeLabel, webhookEventKeys, webhookEvents, webhookProblem, type ChannelKey
} from './rules';
import { PartnerCentrals } from './Centrals';

const BASE = '/parceiros';
const STATUSES = ['active', 'suspended', 'inactive'];
const statusFilter = { key: 'status', label: 'Status', all: 'Todos os status', options: STATUSES.map(v => ({ value: v, label: resellerStatuses[v][0] })) };
const kindFilter = { key: 'tipo', label: 'Tipo', all: 'Todos os tipos', options: [{ value: 'revenda', label: 'Revendas' }, { value: 'integrador', label: 'Integradores' }] };

function useData() {
  const resellers = useCollection('resellers');
  const companies = useCollection('companies');
  const cameras = useCollection('cameras');
  const plans = useCollection('plans');
  const users = useCollection('users');
  const centrals = useCollection('centrals');
  return {
    resellers: resellers.data, companies: companies.data, cameras: cameras.data, plans: plans.data, users: users.data, centrals: centrals.data,
    isLoading: resellers.isLoading || companies.isLoading || cameras.isLoading || plans.isLoading || users.isLoading
  };
}

/** Selo do tipo do parceiro, com ícone. */
export function KindBadge({ kind }: { kind: string | null | undefined }) {
  const k = kindOf(kind);
  return <span className={`badge pl-kind-badge pl-kind-${k}`}><Icon name={partnerKinds[k].icon} size={13} />{partnerKinds[k].label}</span>;
}

export function PartnerList() {
  const mobile = useIsMobile();
  const { resellers, companies, cameras } = useData();
  const q = useQueryParam('q'), status = useQueryParam('status'), kind = useQueryParam('tipo');
  const found = filterRows(resellers, q, ['name', 'legalName', 'document', 'contact', 'email', 'city'])
    .filter(r => !STATUSES.includes(status) || r.status === status)
    .filter(r => kindMatches(r.kind, kind));
  const usages = new Map(resellers.map(r => [r.id, resellerUsage(r, companies, cameras)]));
  const active = resellers.filter(r => r.status === 'active').length;
  const sellers = resellers.filter(r => sells(r.kind));
  const installers = resellers.filter(r => installs(r.kind));
  const served = companies.filter(c => c.integratorId && installers.some(r => r.id === c.integratorId)).length;
  const used = [...usages.values()].reduce((t, u) => t + u.cameras.used, 0);
  const contracted = sellers.reduce((t, r) => t + (Number(r.limits?.cameras) || 0), 0);
  const stats = <>
    <Stat label="Parceiros" value={number.format(resellers.length)} meta={`${number.format(active)} ativos · ${number.format(resellers.length - active)} fora de operação`} icon="handshake" />
    <Stat label="Revendas" value={number.format(sellers.length)} meta="Vendem com marca própria" icon="store" />
    <Stat label="Integradores" value={number.format(installers.length)} meta={`${number.format(served)} empresas atendidas`} icon="tool" />
    <Stat label="Câmeras em uso" value={<>{number.format(used)}<small className="pl-stat-of"> / {number.format(contracted)}</small></>} meta="Carteiras das revendas · em uso / contratadas" icon="camera" />
  </>;
  const plansButton = <Button to="/planos" icon="layers">Planos</Button>;
  const create = <Button to={`${BASE}/novo`} icon="plus" variant="primary">Novo parceiro</Button>;
  const actions = mobile ? <>{create}{plansButton}</> : <>{plansButton}{create}</>;
  const rows = found.map(r => {
    const u = usages.get(r.id)!;
    const href = detailLink(BASE, r.id);
    const parts = [sells(r.kind) && `${number.format(u.companies)} na carteira`, installs(r.kind) && `${number.format(u.served)} ${u.served === 1 ? 'atendida' : 'atendidas'}`].filter(Boolean);
    return [
      <LinkedName name={r.name} to={href} subtitle={r.city || r.document || undefined} icon={partnerKinds[kindOf(r.kind)].icon} />,
      <KindBadge kind={r.kind} />,
      <span className="ad-list-text"><strong>{r.contact || '—'}</strong><small>{r.email}</small></span>,
      <span className="pl-nowrap">{parts.join(' · ')}</span>,
      sells(r.kind) ? <UsageBar compact value={u.cameras} noun="câmeras" /> : <span className="muted" title="Integrador não tem limite contratado">Sem limite</span>,
      <PStatus map={resellerStatuses} status={r.status} />,
      <RowAction to={href} name={r.name} />
    ];
  });
  return (
    <div className="ad-page pl-page">
      <PageHeader title="Parceiros" description="Revendas vendem a NUVMI Vision com marca própria, têm carteira de empresas e criam planos. Integradores instalam e mantêm as câmeras das empresas que atendem. Um parceiro pode fazer os dois."
        actions={actions} />
      {mobile ? <StatBlock summary={`${number.format(resellers.length)} parceiros · ${number.format(active)} ativos`}>{stats}</StatBlock> : <div className="stats-grid ad-stats">{stats}</div>}
      <Card title="Lista de parceiros" action={<CountLabel filtered={found.length} total={resellers.length} />} className="ad-table-card">
        <PlatformFilters placeholder="Buscar parceiro, CNPJ, contato ou cidade" searchLabel="Buscar parceiros" filters={[kindFilter, statusFilter]} />
        <DataTable headers={['Parceiro', 'Tipo', 'Contato', 'Empresas', 'Câmeras usadas / limite', 'Status', '']} rows={rows} rowKeys={found.map(r => r.id)}
          className="ad-table pl-table" empty="Nenhum parceiro encontrado com estes filtros." />
      </Card>
    </div>
  );
}

type Draft = Omit<Reseller, 'id' | 'limits'> & { limitCameras: string; limitStorage: string };

const blank = (): Draft => ({
  kind: 'revenda', name: '', legalName: '', document: '', contact: '', email: '', phone: '', city: '', status: 'active', since: todayIso(),
  brand: defaultBrand(), limitCameras: '50', limitStorage: '5', domain: '', apps: { ios: '', android: '' },
  channels: { sms: blankChannel(), whatsapp: blankChannel(), telegram: blankChannel() },
  problemAlertMinutes: 60, webhooks: [], apiTokenHint: '', publicAgreements: []
});

function toDraft(r: Reseller): Draft {
  const { id: _id, limits, ...rest } = r;
  const base = blank();
  return {
    ...base, ...rest, kind: kindOf(r.kind), brand: { ...defaultBrand(), ...r.brand },
    apps: { ...base.apps, ...r.apps },
    channels: { sms: { ...blankChannel(), ...r.channels?.sms }, whatsapp: { ...blankChannel(), ...r.channels?.whatsapp }, telegram: { ...blankChannel(), ...r.channels?.telegram } },
    webhooks: (r.webhooks ?? []).map(w => ({ ...w, events: [...w.events] })),
    publicAgreements: [...(r.publicAgreements ?? [])],
    problemAlertMinutes: Number(r.problemAlertMinutes) || 60,
    limitCameras: String(limits?.cameras || 50), limitStorage: String(limits?.storageTb || 5).replace('.', ',')
  };
}

const newWebhookId = (hooks: Webhook[]) => {
  let id = '';
  do { id = `wh-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`; } while (hooks.some(h => h.id === id));
  return id;
};

export function PartnerForm({ editing = false }: { editing?: boolean }) {
  const { id } = useParams();
  const data = useData();
  const item = editing ? data.resellers.find(r => r.id === id) ?? null : null;
  if (editing && data.isLoading) return <Loading />;
  if (editing && !item) return <Missing title="Parceiro não encontrado" description="Confira o endereço ou volte à lista de parceiros." base={BASE} label="Parceiros" />;
  return <PartnerFormBody key={item?.id || 'new'} item={item} data={data} />;
}

function PartnerFormBody({ item, data }: { item: Reseller | null; data: ReturnType<typeof useData> }) {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const fail = useValidation();
  const actions = useCollectionActions('resellers');
  // Convênios com órgãos públicos: só a equipe da plataforma marca ou desmarca.
  const canAgreements = useMyPermissions().tier === 'plataforma';
  const [draft, setDraft] = useState<Draft>(() => (item ? toDraft(item) : blank()));
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const setChannel = (key: ChannelKey, patch: Partial<PartnerChannel>) => setDraft(d => ({ ...d, channels: { ...d.channels, [key]: { ...d.channels[key], ...patch } } }));
  const setHook = (hookId: string, patch: Partial<Webhook>) => setDraft(d => ({ ...d, webhooks: d.webhooks.map(h => (h.id === hookId ? { ...h, ...patch } : h)) }));
  const cancel = item ? detailLink(BASE, item.id) : BASE;
  const selling = sells(draft.kind), installing = installs(draft.kind);
  const inUse = item ? resellerUsage({ ...item, kind: 'revenda' }, data.companies, data.cameras).cameras.used : 0;
  const portfolio = item ? companiesOf(item.id, data.companies) : [];
  const ownPlans = item ? plansOf(item.id, data.plans) : [];
  const served = item ? servedBy(item.id, data.companies) : [];
  const storage = Number(draft.limitStorage.replace(',', '.'));
  const limitBelowUse = selling && intWithin(draft.limitCameras, 0, 1_000_000) && Number(draft.limitCameras) < inUse;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!partnerKindKeys.includes(draft.kind)) return fail('Escolha o tipo do parceiro.', form, 'kind');
    const required: Array<[keyof Draft, string]> = [['name', 'nome fantasia'], ['legalName', 'razão social'], ['document', 'CNPJ'], ['contact', 'responsável'], ['email', 'e-mail']];
    for (const [key, label] of required) if (!String(draft[key] ?? '').trim()) return fail(`Preencha o campo ${label}.`, form, key);
    if (!validateEmail(draft.email)) return fail('Informe um e-mail válido.', form, 'email');
    if (documentTaken(draft.document, data.resellers, item?.id)) return fail('Já existe um parceiro com este CNPJ.', form, 'document');
    if (!STATUSES.includes(draft.status)) return fail('Selecione um status válido.', form, 'status');
    if (!selling && (portfolio.length || ownPlans.length)) {
      return fail(`Este parceiro tem ${number.format(portfolio.length)} empresas na carteira e ${number.format(ownPlans.length)} planos. Para deixar de vender, mova as empresas e os planos antes.`, form, 'kind');
    }
    if (!installing && served.length) {
      return fail(`Este parceiro atende ${number.format(served.length)} ${served.length === 1 ? 'empresa' : 'empresas'} como integrador. Escolha outro integrador nelas antes.`, form, 'kind');
    }
    if (!isHexColor(draft.brand.color)) return fail('Informe a cor no formato #RRGGBB.', form, 'brandColor');
    if (draft.brand.terms !== 'system' && !draft.brand.termsText.trim()) return fail('Escreva o texto do termo próprio.', form, 'termsText');
    if (!isHostname(draft.domain)) return fail('Domínio próprio: use só o endereço, como monitoramento.parceiro.test (sem https:// e sem barra).', form, 'domain');
    if (!isHttpsUrl(draft.apps.ios, true)) return fail('O link do aplicativo para iPhone precisa começar com https://.', form, 'appIos');
    if (!isHttpsUrl(draft.apps.android, true)) return fail('O link do aplicativo para Android precisa começar com https://.', form, 'appAndroid');
    if (selling) {
      if (!intWithin(draft.limitCameras, 1, 1_000_000)) return fail('Informe um limite de câmeras inteiro, a partir de 1.', form, 'limitCameras');
      if (!Number.isFinite(storage) || storage <= 0 || storage > 100_000) return fail('Informe o armazenamento em TB (maior que zero).', form, 'limitStorage');
    }
    for (const key of channelKeys) {
      if (draft.channels[key].enabled && !draft.channels[key].sender.trim()) return fail(`Informe o ${channelLabels[key].sender.toLowerCase()} do ${channelLabels[key].label}.`, form, `sender-${key}`);
    }
    if (!problemAlertOptions.some(o => o.value === draft.problemAlertMinutes)) return fail('Escolha de quanto em quanto tempo avisar.', form, 'problemAlertMinutes');
    for (const hook of draft.webhooks) {
      const problem = webhookProblem(hook);
      if (problem) return fail(problem, form, !hook.name.trim() ? `hook-name-${hook.id}` : !isHttpsUrl(hook.url) ? `hook-url-${hook.id}` : `hook-events-${hook.id}`);
    }
    const { limitCameras, limitStorage: _s, ...rest } = draft;
    const record: Omit<Reseller, 'id'> = {
      ...rest, name: rest.name.trim(), legalName: rest.legalName.trim(), document: rest.document.trim(), contact: rest.contact.trim(),
      email: rest.email.trim(), phone: rest.phone.trim(), city: rest.city.trim(),
      brand: { ...rest.brand, watermark: rest.brand.watermark.trim(), termsText: rest.brand.terms === 'system' ? '' : rest.brand.termsText.trim() },
      limits: selling ? { cameras: Number(limitCameras), storageTb: storage } : { cameras: 0, storageTb: 0 },
      domain: rest.domain.trim().toLowerCase(),
      apps: { ios: rest.apps.ios.trim(), android: rest.apps.android.trim() },
      channels: {
        sms: { ...rest.channels.sms, sender: rest.channels.sms.sender.trim() },
        whatsapp: { ...rest.channels.whatsapp, sender: rest.channels.whatsapp.sender.trim() },
        telegram: { ...rest.channels.telegram, sender: rest.channels.telegram.sender.trim() }
      },
      webhooks: rest.webhooks.map(h => ({ ...h, name: h.name.trim(), url: h.url.trim(), events: webhookEventKeys.filter(k => h.events.includes(k)) })),
      // O token só muda pela ficha (Gerar novo token).
      apiTokenHint: item?.apiTokenHint ?? '',
      // Fora da equipe da plataforma, os convênios ficam como estavam.
      publicAgreements: canAgreements
        ? publicSystemCatalog.map(s => s.id).filter(sid => rest.publicAgreements.includes(sid))
        : [...(item?.publicAgreements ?? [])]
    };
    try {
      let savedId: string;
      if (item) {
        await actions.update(item.id, item.status !== record.status ? { ...record, previousStatus: undefined } : record);
        savedId = item.id;
      } else savedId = (await actions.create(record)).id;
      navigate(detailLink(BASE, savedId));
      toast(item ? saved('Alterações salvas neste navegador.', 'Alterações salvas.') : saved('Parceiro criado na demonstração.', 'Parceiro criado.'), 'success');
    } catch {
      toast('Não foi possível salvar. Revise os dados e tente novamente.', 'danger');
    }
  }

  return (
    <div className="ad-page pl-page">
      <BackLink to={cancel} label={item ? 'Voltar ao parceiro' : 'Parceiros'} />
      <PageHeader title={item ? 'Editar parceiro' : 'Novo parceiro'}
        description={item ? `Atualize os dados, a marca, os limites e os avisos de ${item.name}.` : 'Cadastre a revenda ou o integrador, a marca que os clientes vão ver e como os avisos são enviados.'} />
      <form className="pl-form" onSubmit={submit} noValidate>
        <div className="pl-form-main">
          <FormSection title="Dados do parceiro" icon="handshake" description="Identificação, contato e o que o parceiro faz.">
            <fieldset className="pl-kind-options">
              <legend className="field-label">Tipo <span className="required">*</span></legend>
              {partnerKindKeys.map(k => (
                <label key={k} className={cx('pl-kind-option', draft.kind === k && 'is-on')}>
                  <input type="radio" name="kind" value={k} checked={draft.kind === k} onChange={() => set({ kind: k as PartnerKind })} />
                  <span className="pl-kind-icon" aria-hidden="true"><Icon name={partnerKinds[k].icon} size={18} /></span>
                  <span className="pl-kind-text"><strong>{partnerKinds[k].label}</strong><small>{partnerKinds[k].description}</small></span>
                </label>
              ))}
            </fieldset>
            {item && !selling && (portfolio.length > 0 || ownPlans.length > 0) && (
              <Info tone="warning">{item.name} tem {number.format(portfolio.length)} empresas na carteira e {number.format(ownPlans.length)} planos. Para deixar de vender, mova as empresas e os planos antes.</Info>
            )}
            {item && !installing && served.length > 0 && (
              <Info tone="warning">{item.name} atende {number.format(served.length)} {served.length === 1 ? 'empresa' : 'empresas'} como integrador. Escolha outro integrador nelas antes de mudar o tipo.</Info>
            )}
            <div className="form-grid ad-form-grid pl-kind-after">
              <TextField label="Nome fantasia" name="name" required maxLength={100} value={draft.name} onChange={e => set({ name: e.target.value })} placeholder="Ex.: Parceiro Exemplo" />
              <TextField label="Razão social" name="legalName" required maxLength={160} value={draft.legalName} onChange={e => set({ legalName: e.target.value })} placeholder="Parceiro Exemplo Tecnologia Ltda." />
              <TextField label="CNPJ" name="document" required maxLength={20} inputMode="numeric" value={draft.document} onChange={e => set({ document: e.target.value })} placeholder="00.000.000/0000-00" />
              <TextField label="Responsável" name="contact" required maxLength={100} value={draft.contact} onChange={e => set({ contact: e.target.value })} placeholder="Nome de quem responde pelo parceiro" />
              <TextField label="E-mail" name="email" type="email" required maxLength={254} inputMode="email" autoCapitalize="none" spellCheck={false} value={draft.email} onChange={e => set({ email: e.target.value })} placeholder="contato@exemplo.test" />
              <TextField label="Telefone" name="phone" type="tel" maxLength={30} value={draft.phone} onChange={e => set({ phone: e.target.value })} placeholder="+55 (00) 0000-0000" />
              <TextField label="Cidade" name="city" maxLength={100} value={draft.city} onChange={e => set({ city: e.target.value })} placeholder="Cidade · UF" />
              <SelectField label="Status" name="status" value={draft.status} onChange={e => set({ status: e.target.value })} options={STATUSES.map(v => ({ value: v, label: resellerStatuses[v][0] }))}
                help={draft.status === 'suspended' ? 'As empresas continuam no ar; a equipe do parceiro perde o acesso ao painel.' : undefined} />
            </div>
          </FormSection>

          <FormSection title="Marca e endereço" icon="layout" description={selling
            ? "O que as empresas da carteira veem: logotipo no login, cor, marca d'água nas capturas, termo de uso, endereço e aplicativos. Cada empresa pode ter marca própria."
            : "Logotipo, cor e termo que a equipe do parceiro vê. As empresas atendidas usam a marca de quem vende para elas."}>
            <BrandFields value={draft.brand} owner={draft.name} onChange={brand => set({ brand })} />
            <div className="form-grid ad-form-grid pl-subgrid">
              <TextField full label="Domínio próprio" name="domain" maxLength={253} inputMode="url" autoCapitalize="none" spellCheck={false} value={draft.domain}
                onChange={e => set({ domain: e.target.value })} placeholder="monitoramento.parceiro.test"
                help="Opcional. Só o endereço, sem https:// e sem barra. Vazio = endereço da NUVMI. O apontamento no DNS é combinado com a equipe NUVMI." />
              <TextField label="Aplicativo para iPhone (App Store)" name="appIos" type="url" maxLength={500} inputMode="url" autoCapitalize="none" spellCheck={false} value={draft.apps.ios}
                onChange={e => set({ apps: { ...draft.apps, ios: e.target.value } })} placeholder="https://apps.exemplo.test/ios" help="Opcional. Vazio = aplicativo da NUVMI." />
              <TextField label="Aplicativo para Android (Google Play)" name="appAndroid" type="url" maxLength={500} inputMode="url" autoCapitalize="none" spellCheck={false} value={draft.apps.android}
                onChange={e => set({ apps: { ...draft.apps, android: e.target.value } })} placeholder="https://apps.exemplo.test/android" help="Opcional. Deve começar com https://." />
            </div>
          </FormSection>

          {selling && (
            <FormSection title="Limites contratados da NUVMI" icon="sliders" description="O teto do parceiro. Os planos que ele cria não podem passar destes valores.">
              <div className="form-grid ad-form-grid">
                <TextField label="Câmeras" name="limitCameras" required type="number" min={1} step={1} inputMode="numeric" value={draft.limitCameras} onChange={e => set({ limitCameras: e.target.value })}
                  help={item ? `Hoje a carteira usa ${number.format(inUse)} câmeras.` : 'Total de câmeras somando todas as empresas da carteira.'} />
                <TextField label="Armazenamento (TB)" name="limitStorage" required inputMode="decimal" value={draft.limitStorage} onChange={e => set({ limitStorage: e.target.value })} placeholder="10" />
              </div>
              {limitBelowUse && <Info tone="warning">O limite ficou abaixo do que a carteira já usa ({number.format(inUse)} câmeras). Novas câmeras não poderão ser adicionadas até liberar espaço.</Info>}
            </FormSection>
          )}

          <FormSection title="Canais de aviso" icon="bell" description="Avisos por SMS, WhatsApp e Telegram com as contas do próprio parceiro. Desligado, o canal usa as contas da NUVMI.">
            <div className="pl-channels">
              {channelKeys.map(key => {
                const ch = draft.channels[key];
                const meta = channelLabels[key];
                return (
                  <div key={key} className={cx('pl-channel', ch.enabled && 'is-on')}>
                    <label className="ad-setting-switch pl-switch pl-channel-switch">
                      <span><strong>{meta.label} com conta própria</strong><small>{ch.enabled ? 'Avisos saem pela conta do parceiro.' : 'Desligado: usa a conta da NUVMI.'}</small></span>
                      <input type="checkbox" className="switch" name={`channel-${key}`} checked={ch.enabled} onChange={e => setChannel(key, { enabled: e.target.checked })} />
                    </label>
                    {ch.enabled && (
                      <div className="pl-channel-body">
                        <TextField label={meta.sender} name={`sender-${key}`} id={`sender-${key}`} required maxLength={60} value={ch.sender} placeholder={meta.placeholder}
                          onChange={e => setChannel(key, { sender: e.target.value })} />
                        <KeyStatus configured={ch.keyConfigured} />
                        {!ch.keyConfigured && <p className="field-help">Enquanto a chave não for cadastrada, os avisos de {meta.label} continuam saindo pela conta da NUVMI.</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="pl-section-help pl-key-note"><Icon name="lock" size={14} /> A chave (token) de cada conta é cadastrada direto no servidor pela equipe NUVMI. Ela nunca é digitada nem aparece nesta tela.</p>
            <div className="form-grid ad-form-grid pl-subgrid">
              <SelectField label="Aviso de câmera com problema" name="problemAlertMinutes" value={String(draft.problemAlertMinutes)}
                onChange={e => set({ problemAlertMinutes: Number(e.target.value) })} options={problemAlertOptions.map(o => ({ value: String(o.value), label: o.label }))}
                help="Enquanto uma câmera continuar offline ou com erro, o parceiro é avisado de novo neste intervalo." />
            </div>
          </FormSection>

          <FormSection title="Webhooks" icon="link" description="O servidor do parceiro recebe um aviso (POST em JSON) quando os eventos escolhidos acontecem."
            action={<Button icon="plus" onClick={() => set({ webhooks: [...draft.webhooks, { id: newWebhookId(draft.webhooks), name: '', url: 'https://', events: ['event.created'], active: true }] })}>Adicionar webhook</Button>}>
            {draft.webhooks.length ? (
              <ul className="pl-webhooks">
                {draft.webhooks.map((hook, i) => (
                  <li key={hook.id} className="pl-webhook">
                    <div className="pl-webhook-head">
                      <strong>Webhook {i + 1}</strong>
                      <label className="pl-inline-switch">
                        <input type="checkbox" className="switch" checked={hook.active} onChange={e => setHook(hook.id, { active: e.target.checked })} />
                        <span>{hook.active ? 'Ativo' : 'Pausado'}</span>
                      </label>
                      <button type="button" className="icon-button" aria-label={`Remover webhook ${hook.name || i + 1}`} title="Remover webhook"
                        onClick={() => set({ webhooks: draft.webhooks.filter(h => h.id !== hook.id) })}><Icon name="trash" size={16} /></button>
                    </div>
                    <div className="form-grid ad-form-grid">
                      <TextField label="Nome" name={`hook-name-${hook.id}`} id={`hook-name-${hook.id}`} required maxLength={60} value={hook.name} placeholder="Ex.: Central de monitoramento"
                        onChange={e => setHook(hook.id, { name: e.target.value })} />
                      <TextField label="Endereço (URL)" name={`hook-url-${hook.id}`} id={`hook-url-${hook.id}`} required type="url" maxLength={500} inputMode="url" autoCapitalize="none" spellCheck={false}
                        value={hook.url} placeholder="https://central.exemplo.test/avisos" onChange={e => setHook(hook.id, { url: e.target.value })} help="Precisa começar com https://." />
                    </div>
                    <fieldset className="pl-checks pl-hook-events">
                      <legend className="field-label">Eventos</legend>
                      {webhookEventKeys.map((ev, j) => (
                        <label key={ev} className={cx('pl-check', hook.events.includes(ev) && 'is-on')}>
                          <input type="checkbox" name={j === 0 ? `hook-events-${hook.id}` : undefined} checked={hook.events.includes(ev)}
                            onChange={() => setHook(hook.id, { events: hook.events.includes(ev) ? hook.events.filter(x => x !== ev) : [...hook.events, ev] as WebhookEvent[] })} />
                          <span>{webhookEvents[ev]}</span>
                        </label>
                      ))}
                    </fieldset>
                  </li>
                ))}
              </ul>
            ) : <Empty>Nenhum webhook. Use “Adicionar webhook” para enviar avisos ao sistema do parceiro.</Empty>}
          </FormSection>
          <FormSection title="Convênios com sistemas públicos" icon="shield" description={AGREEMENTS_HELP}>
            <fieldset className="pl-checks pl-agreements" disabled={!canAgreements} aria-describedby={canAgreements ? undefined : 'agreements-lock'}>
              <legend className="sr-only">Sistemas públicos conveniados</legend>
              {publicSystemCatalog.map(sys => {
                const on = draft.publicAgreements.includes(sys.id);
                return (
                  <label key={sys.id} className={cx('pl-check pl-agreement', on && 'is-on', !canAgreements && 'is-locked')}>
                    <input type="checkbox" name={`agreement-${sys.id}`} checked={on}
                      onChange={() => set({ publicAgreements: on ? draft.publicAgreements.filter(x => x !== sys.id) : [...draft.publicAgreements, sys.id] })} />
                    <span><strong>{sys.label}</strong><small>{sys.description}</small></span>
                  </label>
                );
              })}
            </fieldset>
            {!canAgreements && <p id="agreements-lock" className="pl-section-help pl-key-note"><Icon name="lock" size={14} /> Só a equipe da plataforma NUVMI altera os convênios.</p>}
          </FormSection>
          <FormActions cancel={cancel} submit={item ? 'Salvar alterações' : 'Criar parceiro'} />
        </div>
        <aside className="pl-form-aside">
          <Card title="Prévia da marca">
            <BrandPreview brand={draft.brand} owner={draft.name || 'Novo parceiro'} caption={selling ? 'Assim a captura de uma câmera aparece para as empresas da carteira.' : 'Marca do parceiro.'} />
          </Card>
          <Card title="O que muda com o tipo">
            <ul className="pl-kind-summary">
              <li className={selling ? 'is-on' : ''}><Icon name={selling ? 'checkCircle' : 'x'} size={16} />Carteira, planos e limites {selling ? 'liberados' : 'não se aplicam'}</li>
              <li className={installing ? 'is-on' : ''}><Icon name={installing ? 'checkCircle' : 'x'} size={16} />Empresas atendidas e fila de manutenção {installing ? 'liberadas' : 'não se aplicam'}</li>
            </ul>
            <p className="ad-aside-copy">Este cadastro é de {draft.kind === 'revenda' ? 'uma revenda' : draft.kind === 'integrador' ? 'um integrador' : 'um parceiro que vende e instala'}.</p>
          </Card>
        </aside>
      </form>
    </div>
  );
}

const AGREEMENTS_HELP = 'As câmeras das empresas deste parceiro só podem enviar imagens aos sistemas marcados aqui. As credenciais de cada órgão ficam no servidor.';

/** Convênios ativos do parceiro (só leitura). */
function PublicAgreements({ ids }: { ids: string[] }) {
  const active = publicSystemCatalog.filter(sys => ids.includes(sys.id));
  return <>
    {active.length ? (
      <ul className="pl-agreement-list">
        {active.map(sys => <li key={sys.id}><Icon name="checkCircle" size={16} /><span><strong>{sys.label}</strong><small>{sys.description}</small></span></li>)}
      </ul>
    ) : <Empty>Nenhum convênio ativo. As câmeras das empresas deste parceiro não enviam imagens a sistemas públicos.</Empty>}
    <p className="pl-section-help pl-key-note"><Icon name="lock" size={14} /> {AGREEMENTS_HELP}</p>
  </>;
}

function KeyStatus({ configured }: { configured: boolean }) {
  return configured
    ? <span className="pl-key-status is-ok"><Icon name="checkCircle" size={15} />Chave cadastrada no servidor</span>
    : <span className="pl-key-status is-missing"><Icon name="alert" size={15} />Falta cadastrar a chave no servidor</span>;
}

/** Token mostrado uma única vez, com botão de copiar. */
function TokenReveal({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(token); setCopied(true); } catch { setCopied(false); }
  }
  return (
    <div className="pl-modal-copy">
      <p>Copie e guarde o token agora. <strong>Ele não será mostrado de novo</strong>: só os 4 últimos caracteres ficam guardados.</p>
      <code className="pl-token">{token}</code>
      <div><Button icon={copied ? 'check' : 'copy'} onClick={copy}>{copied ? 'Copiado' : 'Copiar token'}</Button></div>
      <p className="muted">O token anterior deixou de funcionar.</p>
    </div>
  );
}

const TABS = ['visao', 'carteira', 'atendidas', 'planos', 'marca', 'avisos', 'centrais', 'equipe'] as const;
type Tab = (typeof TABS)[number];
const tabLabels: Record<Tab, string> = { visao: 'Visão geral', carteira: 'Carteira', atendidas: 'Atendidas', planos: 'Planos', marca: 'Marca', avisos: 'Avisos e integrações', centrais: 'Centrais de monitoramento', equipe: 'Equipe' };
const cameraStatus: Record<string, [string, string]> = { online: ['Online', 'success'], offline: ['Offline', 'neutral'], error: ['Com erro', 'danger'] };

export function PartnerDetail() {
  const { id } = useParams();
  const data = useData();
  const item = data.resellers.find(r => r.id === id);
  if (data.isLoading) return <Loading />;
  if (!item) return <Missing title="Parceiro não encontrado" description="Confira o endereço ou volte à lista de parceiros." base={BASE} label="Parceiros" />;
  return <PartnerDetailBody item={item} data={data} />;
}

function PartnerDetailBody({ item, data }: { item: Reseller; data: ReturnType<typeof useData> }) {
  const { toast, confirm, openModal, closeModal } = useFeedback();
  const mobile = useIsMobile();
  const actions = useCollectionActions('resellers');
  const myTier = useMyPermissions().tier;
  const selling = sells(item.kind), installing = installs(item.kind);
  const available = TABS.filter(t => (t !== 'carteira' && t !== 'planos' || selling) && (t !== 'atendidas' || installing));
  const tab = useTab(available, 'visao');

  const path = detailLink(BASE, item.id);
  const u = resellerUsage(item, data.companies, data.cameras);
  const portfolio = selling ? companiesOf(item.id, data.companies) : [];
  const served = installing ? servedBy(item.id, data.companies) : [];
  const queue = installing ? maintenanceQueue(item.id, data.companies, data.cameras).sort((a, b) => (a.status === 'error' ? 0 : 1) - (b.status === 'error' ? 0 : 1)) : [];
  const plans = selling ? plansOf(item.id, data.plans) : [];
  const team = data.users.filter(x => x.resellerId === item.id);
  const centralsHere = data.centrals.filter(c => c.partnerId === item.id).length;
  const paused = item.status === 'suspended';
  const stateLabel = paused ? 'Reativar parceiro' : 'Suspender parceiro';
  const companyName = (cid: string | null | undefined) => data.companies.find(c => c.id === cid)?.name ?? '—';
  const partnerName = (pid: string | null | undefined) => (pid ? data.resellers.find(r => r.id === pid)?.name ?? 'Parceiro removido' : 'Direta NUVMI');
  const changeState = () => confirm({
    title: `${stateLabel}?`,
    body: paused
      ? `${item.name} volta a acessar o painel do parceiro.`
      : `${item.name} perde o acesso ao painel do parceiro. ${selling ? `As ${number.format(u.companies)} empresas da carteira continuam funcionando.` : 'As empresas atendidas continuam funcionando.'}`,
    label: stateLabel, danger: !paused,
    async onConfirm() {
      try { await actions.update(item.id, toggleSuspension(item, STATUSES)); toast(saved('Status atualizado na demonstração.', 'Status atualizado.'), 'success'); }
      catch { toast('Não foi possível atualizar o status. Tente novamente.', 'danger'); }
    }
  });

  const newToken = () => confirm({
    title: 'Gerar novo token da API?',
    body: item.apiTokenHint
      ? `O token atual (terminando em ${item.apiTokenHint}) deixa de funcionar na hora. Os sistemas que usam a API de ${item.name} precisarão do novo token.`
      : `Um token dá acesso à API em nome de ${item.name}. Ele será mostrado uma única vez.`,
    label: 'Gerar token',
    async onConfirm() {
      const token = generateToken();
      try {
        await actions.update(item.id, { apiTokenHint: tokenHint(token) });
        openModal({ title: 'Novo token da API', body: <TokenReveal token={token} />, footer: <Button variant="primary" onClick={closeModal}>Já guardei o token</Button> });
      } catch { toast('Não foi possível gerar o token. Tente novamente.', 'danger'); }
    }
  });

  const stateButton = <Button onClick={changeState} variant={paused ? 'secondary' : 'danger'} icon={paused ? 'checkCircle' : 'pause'}>{stateLabel}</Button>;
  const editButton = <Button to={`${path}/editar`} icon="edit" variant="primary">Editar parceiro</Button>;
  const headerActions = mobile ? <>{editButton}{stateButton}</> : <>{stateButton}{editButton}</>;
  const tabLabel = (t: Tab) => t === 'carteira' ? `${tabLabels[t]} (${portfolio.length})` : t === 'atendidas' ? `${tabLabels[t]} (${served.length})` : t === 'equipe' ? `${tabLabels[t]} (${team.length})` : t === 'centrais' ? `${tabLabels[t]} (${centralsHere})` : tabLabels[t];

  return (
    <div className="ad-page pl-page">
      <BackLink to={BASE} label="Parceiros" />
      <PageHeader title={item.name} eyebrow={kindOf(item.kind) === 'revenda-integrador' ? 'REVENDA E INTEGRADOR' : partnerKinds[kindOf(item.kind)].label.toUpperCase()}
        description={<span className="pl-header-meta"><PStatus map={resellerStatuses} status={item.status} /> {item.city || 'Cidade não informada'} · parceiro desde {item.since ? brDate(item.since) : '—'}</span>}
        actions={headerActions} />
      <Tabs items={available.map(t => ({ label: tabLabel(t), to: `${path}?aba=${t}`, active: tab === t }))} />

      {tab === 'visao' && (
        <div className="ad-split">
          <Card title="Dados do parceiro">
            <Facts items={[
              ['Tipo', <KindBadge kind={item.kind} />], ['Nome fantasia', item.name], ['Razão social', item.legalName], ['CNPJ', item.document],
              ['Responsável', item.contact], ['E-mail', item.email], ['Telefone', item.phone], ['Cidade', item.city],
              ['Domínio próprio', item.domain ? <span className="mono pl-break">{item.domain}</span> : 'Endereço da NUVMI'],
              ['Status', <PStatus map={resellerStatuses} status={item.status} />]
            ]} />
            <p className="pl-kind-explain"><Icon name={partnerKinds[kindOf(item.kind)].icon} size={16} />{partnerKinds[kindOf(item.kind)].description}</p>
          </Card>
          <div className="pl-aside-stack">
            {selling && (
              <Card title="Uso dos limites" className="ad-aside">
                <UsageBar label="Câmeras" value={u.cameras} noun="câmeras contratadas" />
                <Facts single items={[
                  ['Armazenamento contratado', `${decimal.format(item.limits?.storageTb ?? 0)} TB`],
                  ['Empresas na carteira', `${number.format(u.companies)} (${number.format(u.active)} ativas)`],
                  ['Planos criados', number.format(plans.length)]
                ]} />
                {u.cameras.over && <Info tone="warning">A carteira passou do limite de câmeras contratado. Revise o contrato com a NUVMI.</Info>}
                <div className="pl-shortcuts">
                  <Button to={`/oportunidades?parceiro=${encodeURIComponent(item.id)}`} icon="target">Oportunidades</Button>
                  <Button to={`/cobranca?parceiro=${encodeURIComponent(item.id)}`} icon="receipt">Cobrança</Button>
                </div>
              </Card>
            )}
            <Card title="Convênios com sistemas públicos" className="ad-aside" action={myTier === 'plataforma' ? <Button to={`${path}/editar`} icon="edit" variant="ghost">Editar</Button> : undefined}>
              <PublicAgreements ids={item.publicAgreements ?? []} />
            </Card>
            {installing && (
              <Card title="Manutenção" className="ad-aside">
                <Facts single items={[
                  ['Empresas atendidas', number.format(served.length)],
                  ['Câmeras com problema', queue.length ? <span className="pl-over">{number.format(queue.length)}</span> : 'Nenhuma'],
                  ['Aviso de câmera com problema', problemAlertLabel(item.problemAlertMinutes)]
                ]} />
                {served.length > 0 && <Button to={`${path}?aba=atendidas`} icon="tool">Ver fila de manutenção</Button>}
              </Card>
            )}
          </div>
        </div>
      )}

      {tab === 'carteira' && (
        <Card title="Empresas da carteira" className="ad-table-card" action={<Button to={`/empresas/nova?revenda=${encodeURIComponent(item.id)}`} icon="plus" variant="primary">Nova empresa</Button>}>
          <DataTable headers={['Empresa', 'Plano', 'Câmeras', 'Integrador', 'Status', '']} rowKeys={portfolio.map(c => c.id)} className="ad-table pl-table"
            empty="Nenhuma empresa na carteira ainda."
            rows={portfolio.map(c => {
              const plan = data.plans.find(p => p.id === c.planId);
              const cu = companyUsage(c, plan, data.cameras, data.users);
              const href = detailLink('/empresas', c.id);
              return [<LinkedName name={c.name} to={href} subtitle={typeLabel(c.type)} icon="building" />, plan?.name ?? <span className="muted">Sem plano</span>,
                <UsageBar compact value={cu.cameras} noun="câmeras" />,
                c.integratorId ? (c.integratorId === item.id ? 'O próprio parceiro' : <Link className="link" to={detailLink(BASE, c.integratorId)}>{partnerName(c.integratorId)}</Link>) : <span className="muted">Nenhum</span>,
                <PStatus map={companyStatuses} status={c.status} />, <RowAction to={href} name={c.name} />];
            })} />
          {portfolio.length > 0 && <div className="pl-card-foot"><Button to={`/empresas?revenda=${encodeURIComponent(item.id)}`} variant="ghost" icon="chevronRight">Abrir na lista de empresas</Button></div>}
        </Card>
      )}

      {tab === 'atendidas' && (
        <div className="pl-stack">
          <Card title="Fila de manutenção" className="ad-table-card" action={<Badge tone={queue.length ? 'danger' : 'success'}>{queue.length ? `${number.format(queue.length)} ${queue.length === 1 ? 'câmera com problema' : 'câmeras com problema'}` : 'Tudo funcionando'}</Badge>}>
            <p className="pl-section-help pl-queue-help">Câmeras offline ou com erro nas empresas atendidas. O parceiro é avisado {problemAlertLabel(item.problemAlertMinutes).toLowerCase()} enquanto o problema continuar.</p>
            <DataTable headers={['Câmera', 'Empresa', 'Local', 'Status', '']} rowKeys={queue.map(c => c.id)} className="ad-table pl-table pl-queue"
              empty="Nenhuma câmera com problema nas empresas atendidas."
              rows={queue.map(c => {
                const href = detailLink('/cameras', c.id);
                return [<LinkedName name={c.name} to={href} subtitle={c.model} icon="camera" />,
                  c.companyId ? <Link className="link" to={detailLink('/empresas', c.companyId)}>{companyName(c.companyId)}</Link> : '—',
                  c.location || c.unit || '—', <PStatus map={cameraStatus} status={c.status} />, <RowAction to={href} name={c.name} />];
              })} />
          </Card>
          <Card title="Empresas atendidas" className="ad-table-card" action={served.length ? <Button to={`/empresas?integrador=${encodeURIComponent(item.id)}`} variant="ghost" icon="chevronRight">Ver na lista de empresas</Button> : undefined}>
            <DataTable headers={['Empresa', 'Quem vende', 'Câmeras', 'Com problema', 'Status', '']} rowKeys={served.map(c => c.id)} className="ad-table pl-table"
              empty="Nenhuma empresa tem este parceiro como integrador responsável."
              rows={served.map(c => {
                const own = camerasOf(c.id, data.cameras);
                const bad = own.filter(x => x.status === 'offline' || x.status === 'error').length;
                const href = detailLink('/empresas', c.id);
                return [<LinkedName name={c.name} to={href} subtitle={typeLabel(c.type)} icon="building" />,
                  c.resellerId ? (c.resellerId === item.id ? 'O próprio parceiro' : <Link className="link" to={detailLink(BASE, c.resellerId)}>{partnerName(c.resellerId)}</Link>) : <span className="muted">Direta NUVMI</span>,
                  `${number.format(own.length - bad)} de ${number.format(own.length)} online`,
                  bad ? <Badge tone="danger">{number.format(bad)}</Badge> : <span className="muted">Nenhuma</span>,
                  <PStatus map={companyStatuses} status={c.status} />, <RowAction to={href} name={c.name} />];
              })} />
          </Card>
        </div>
      )}

      {tab === 'planos' && (
        <Card title="Planos do parceiro" className="ad-table-card" action={<Button to={`/planos/novo?revenda=${encodeURIComponent(item.id)}&de=revenda`} icon="plus" variant="primary">Novo plano</Button>}>
          <DataTable headers={['Plano', 'Preço mensal', 'Limites', 'Analíticos', 'Empresas', 'Status', '']} rowKeys={plans.map(p => p.id)} className="ad-table pl-table"
            empty="Este parceiro ainda não criou planos."
            rows={plans.map(p => [
              <span className="ad-list-text"><strong>{p.name}</strong><small>{p.description}</small></span>,
              brl.format(p.monthlyPrice),
              <span className="ad-list-text"><strong>{number.format(p.maxCameras)} câmeras</strong><small>{number.format(p.maxUsers)} usuários · {number.format(p.retentionDays)} dias · cortes até {number.format(p.clips?.maxHours ?? 2)} h, {p.clips?.maxDays === null ? 'podem ser mantidos' : `${number.format(p.clips?.maxDays ?? 7)} dias`}</small></span>,
              <AnalyticBadges keys={p.analytics} />,
              number.format(planCompanies(p.id, data.companies).length),
              p.active ? <Badge tone="success">Ativo</Badge> : <Badge>Desativado</Badge>,
              <Button to={`/planos/${encodeURIComponent(p.id)}/editar?revenda=${encodeURIComponent(item.id)}&de=revenda`} icon="edit" variant="ghost" aria-label={`Editar plano ${p.name}`}>{mobile ? 'Editar plano' : ''}</Button>
            ])} />
          <div className="pl-card-foot"><Button to={`/planos?revenda=${encodeURIComponent(item.id)}`} variant="ghost" icon="chevronRight">Ver na tela de planos</Button></div>
        </Card>
      )}

      {tab === 'marca' && (
        <div className="ad-split">
          <Card title="Como aparece numa captura">
            <BrandPreview brand={item.brand} owner={item.name} caption={selling ? 'Empresas da carteira sem marca própria usam esta.' : 'Marca do parceiro.'} />
          </Card>
          <Card title="Configuração da marca" className="ad-aside">
            <Facts single items={[
              ['Cor principal', <span className="pl-swatch"><span style={{ background: item.brand?.color }} />{item.brand?.color || '—'}</span>],
              ['Logotipo', item.brand?.logo ? 'Enviado' : 'Sem imagem (usa a inicial na cor principal)'],
              ['Marca d\'água', <code>{item.brand?.watermark || '—'}</code>],
              ['Termo de uso', termsLabels[item.brand?.terms ?? 'system']],
              ['Domínio próprio', item.domain ? <span className="mono pl-break">{item.domain}</span> : 'Endereço da NUVMI'],
              ['Aplicativo iPhone', item.apps?.ios ? <a className="link pl-break" href={item.apps.ios} target="_blank" rel="noreferrer">{item.apps.ios}</a> : 'Aplicativo da NUVMI'],
              ['Aplicativo Android', item.apps?.android ? <a className="link pl-break" href={item.apps.android} target="_blank" rel="noreferrer">{item.apps.android}</a> : 'Aplicativo da NUVMI'],
              ...(selling ? [['Empresas com marca própria', number.format(portfolio.filter(c => c.brand).length)] as [string, string]] : [])
            ]} />
            <Button to={`${path}/editar`} icon="edit">Editar marca</Button>
          </Card>
        </div>
      )}

      {tab === 'avisos' && (
        <div className="ad-split">
          <div className="pl-stack">
            <Card title="Canais de aviso" action={<Button to={`${path}/editar`} icon="edit" variant="ghost">Editar</Button>}>
              <ul className="pl-channel-list">
                {channelKeys.map(key => {
                  const ch: PartnerChannel = item.channels?.[key] ?? blankChannel();
                  return (
                    <li key={key}>
                      <span className="pl-channel-name"><Icon name={channelLabels[key].icon} size={16} /><strong>{channelLabels[key].label}</strong></span>
                      <span className="pl-channel-state">
                        {ch.enabled ? <Badge tone="success">Conta própria</Badge> : <Badge>Usa a conta da NUVMI</Badge>}
                        {ch.enabled && ch.sender && <small className="mono pl-break">{ch.sender}</small>}
                      </span>
                      {ch.enabled && <KeyStatus configured={ch.keyConfigured} />}
                    </li>
                  );
                })}
              </ul>
              <p className="pl-section-help pl-key-note"><Icon name="lock" size={14} /> As chaves ficam só no servidor e nunca aparecem nesta tela.</p>
              <Facts single items={[['Aviso de câmera com problema', problemAlertLabel(item.problemAlertMinutes)]]} />
            </Card>
            <Card title="Webhooks" className="ad-table-card" action={<Button to={`${path}/editar`} icon="edit" variant="ghost">Editar</Button>}>
              <DataTable headers={['Nome', 'Endereço', 'Eventos', 'Status']} rowKeys={(item.webhooks ?? []).map(h => h.id)} className="ad-table pl-table"
                empty="Nenhum webhook cadastrado."
                rows={(item.webhooks ?? []).map(h => [
                  <strong>{h.name}</strong>, <span className="mono pl-break pl-url">{h.url}</span>,
                  <span className="pl-badges">{h.events.map(ev => <Badge key={ev} tone="info">{webhookEvents[ev] ?? ev}</Badge>)}</span>,
                  h.active ? <Badge tone="success">Ativo</Badge> : <Badge>Pausado</Badge>
                ])} />
            </Card>
          </div>
          <Card title="API" className="ad-aside">
            <Facts single items={[['Token', item.apiTokenHint ? <span className="mono">Token terminando em ••••{item.apiTokenHint}</span> : 'Sem token']]} />
            <p className="ad-aside-copy">O token permite que o sistema do parceiro consulte câmeras e ocorrências pela API. Ao gerar um novo, o anterior para de funcionar.</p>
            {isDemo()
              ? <Button icon="key" onClick={newToken}>Gerar novo token</Button>
              : <>
                <Button icon="key" disabled aria-describedby="token-help">Gerar novo token</Button>
                <p id="token-help" className="field-help">Disponível quando o servidor tiver o endereço do token.</p>
              </>}
          </Card>
        </div>
      )}

      {tab === 'centrais' && <PartnerCentrals partner={item} companies={data.companies} />}

      {tab === 'equipe' && (
        <Card title="Equipe do parceiro" className="ad-table-card" action={<Button to={`/usuarios/novo?parceiro=${encodeURIComponent(item.id)}`} icon="plus">Novo usuário</Button>}>
          <DataTable headers={['Usuário', 'Papel', 'Status', 'Último acesso', '']} rowKeys={team.map(x => x.id)} className="ad-table pl-table"
            empty="Nenhum usuário ligado a este parceiro."
            rows={team.map(x => {
              const href = detailLink('/usuarios', x.id);
              return [<LinkedName name={x.name} to={href} subtitle={x.email} />, tiers[x.tier as keyof typeof tiers]?.label ?? '—', <StatusBadge status={x.status} />, x.lastAccess || '—', <RowAction to={href} name={x.name} />];
            })} />
        </Card>
      )}
    </div>
  );
}
