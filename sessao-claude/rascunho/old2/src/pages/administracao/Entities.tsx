// Empresas, revendas e integradores: lista, cadastro, edição e detalhes (mesmas telas para as coleções,
// como o laço `for (const collection of Object.keys(entity))` da demonstração).
// Usuários têm telas próprias em ./users (papel, perfil, acesso, sessões, autenticador e permissões).
import type { FormEvent, ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Button, Card, DataTable, Icon, Loading, PageHeader, SelectField, Stat, TextField } from '../../components/ui';
import { useIsMobile } from '../../hooks/useQueryParams';
import { validateEmail } from '../../lib/core';
import {
  BackLink, CountLabel, LinkedName, ListFilters, Missing, RowAction, StatBlock, StatusBadge,
  detailLink, formValues, isDemo, number, saved, statuses, useSubset, useValidation
} from './shared';

export type EntityName = 'companies' | 'resellers' | 'integrators';

interface Spec {
  base: string; create: string; title: string; singular: string; newTitle: string; description: string;
  icon: string; filters: string[]; initial: string; paused: string; activeMetric: string;
  fields: string[]; search: string[]; placeholder: string; table: string[];
  overview: string; context: string; formContext: string;
}

const entity: Record<EntityName, Spec> = {
  companies: {
    base: '/empresas', create: 'nova', title: 'Empresas', singular: 'empresa', newTitle: 'Nova empresa',
    description: 'Consulte as empresas cadastradas, seus contatos e o parque de câmeras atribuído a cada operação.',
    icon: 'building', filters: ['active', 'trial', 'inactive'], initial: 'trial', paused: 'inactive',
    activeMetric: 'Empresas ativas',
    fields: ['name', 'document', 'contact', 'email', 'city', 'cameras', 'status'],
    search: ['name', 'document', 'contact', 'city'], placeholder: 'Buscar empresa, documento ou cidade',
    table: ['Empresa', 'Contato', 'Cidade', 'Câmeras', 'Status', ''],
    overview: 'Cadastro da empresa', context: 'O total de câmeras é um dado cadastral deste ambiente de demonstração.',
    formContext: 'Use um documento fictício e um e-mail de exemplo para identificar a empresa no ambiente de demonstração.'
  },
  resellers: {
    base: '/revendas', create: 'nova', title: 'Revendas', singular: 'revenda', newTitle: 'Nova revenda',
    description: 'Acompanhe a rede de parceiros e consulte o contato cadastrado de cada revenda.',
    icon: 'store', filters: ['active', 'inactive'], initial: 'active', paused: 'inactive',
    activeMetric: 'Revendas ativas',
    fields: ['name', 'contact', 'email', 'city', 'companies', 'status'],
    search: ['name', 'contact', 'email', 'city'], placeholder: 'Buscar revenda, contato ou cidade',
    table: ['Revenda', 'Contato', 'Cidade', 'Empresas', 'Status', ''],
    overview: 'Cadastro da revenda', context: 'A carteira é apresentada como total cadastrado de empresas atendidas.',
    formContext: 'Cadastre o ponto de contato e o total de empresas atendidas por esta revenda.'
  },
  integrators: {
    base: '/integradores', create: 'novo', title: 'Integradores', singular: 'integrador', newTitle: 'Novo integrador',
    description: 'Acompanhe os integradores que instalam e mantêm os sistemas de câmeras dos clientes.',
    icon: 'tool', filters: ['active', 'inactive'], initial: 'active', paused: 'inactive',
    activeMetric: 'Integradores ativos',
    fields: ['name', 'contact', 'email', 'city', 'companies', 'status'],
    search: ['name', 'contact', 'email', 'city'], placeholder: 'Buscar integrador, contato ou cidade',
    table: ['Integrador', 'Contato', 'Cidade', 'Empresas', 'Status', ''],
    overview: 'Cadastro do integrador', context: 'A carteira é apresentada como total cadastrado de empresas atendidas.',
    formContext: 'Cadastre o ponto de contato e o total de empresas atendidas por este integrador.'
  }
};

/** Textos que só valem para os dados de exemplo ganham uma versão neutra com o servidor real. */
const realCopy: Record<EntityName, { context: string; formContext: string }> = {
  companies: { context: 'O total de câmeras é um dado cadastral da empresa.', formContext: 'Informe o documento e um e-mail de contato para identificar a empresa.' },
  resellers: { context: entity.resellers.context, formContext: entity.resellers.formContext },
  integrators: { context: entity.integrators.context, formContext: entity.integrators.formContext }
};

type Row = { id: string; name: string; status: string; previousStatus?: string } & Record<string, unknown>;

function useRows(collection: EntityName) {
  const query = useCollection(collection);
  return { ...query, data: query.data as unknown as Row[] };
}

function useRowActions(collection: EntityName) {
  return useCollectionActions(collection) as unknown as {
    create(item: Record<string, unknown>): Promise<Row>;
    update(id: string, patch: Record<string, unknown>): Promise<Row>;
    isSaving: boolean;
  };
}

const text = (value: unknown) => String(value ?? '');

function statLine(rows: Row[], spec: Spec) {
  const active = rows.filter(row => row.status === 'active').length;
  const middle = spec.filters[1];
  const third = spec.filters[2] || 'inactive';
  const count = (status: string) => number.format(rows.filter(row => row.status === status).length);
  const related = rows.reduce((total, row) => total + (Number(row.companies) || 0), 0);
  const partner = spec.base === '/revendas' || spec.base === '/integradores';
  const thirdStat = partner
    ? <Stat label="Empresas na carteira" value={number.format(related)} meta={`Total cadastrado ${spec.base === '/revendas' ? 'nas revendas' : 'nos integradores'}`} icon="building" />
    : <Stat label={spec.base === '/usuarios' ? 'Convites pendentes' : 'Em avaliação'} value={count(middle)} meta="Aguardando ativação" icon="clock" tone="info" />;
  const fourthStat = spec.base === '/usuarios'
    ? <Stat label="Contas suspensas" value={count(third)} meta={isDemo() ? 'Acesso suspenso na demonstração' : 'Acesso suspenso'} icon="lock" />
    : <Stat label={partner ? `${spec.title} inativ${spec.base === '/revendas' ? 'as' : 'os'}` : 'Empresas inativas'} value={count(third)} icon="pause" />;
  const stats = <>
    <Stat label="Total de registros" value={number.format(rows.length)} icon={spec.icon} />
    <Stat label={spec.activeMetric} value={number.format(active)} icon="checkCircle" tone="success" />
    {thirdStat}{fourthStat}
  </>;
  const totalLabel = rows.length === 1 ? spec.singular : spec.title.toLocaleLowerCase('pt-BR');
  const activeLabel = `ativ${spec.base === '/usuarios' || spec.base === '/integradores' ? 'o' : 'a'}${active === 1 ? '' : 's'}`;
  return { stats, summary: `${number.format(rows.length)} ${totalLabel} · ${number.format(active)} ${activeLabel}` };
}

function entityRow(collection: EntityName, row: Row, spec: Spec): ReactNode[] {
  const href = detailLink(spec.base, row.id);
  const action = <RowAction to={href} name={row.name} />;
  const state = <StatusBadge status={row.status} />;
  const contact = <span className="ad-list-text"><strong>{text(row.contact) || '—'}</strong><small>{text(row.email)}</small></span>;
  const amount = row[collection === 'companies' ? 'cameras' : 'companies'];
  return [<LinkedName name={row.name} to={href} subtitle={text(row.document) || undefined} icon={spec.icon} />, contact, text(row.city) || '—', number.format(Number(amount) || 0), state, action];
}

export function EntityList({ collection }: { collection: EntityName }) {
  const spec = entity[collection];
  const mobile = useIsMobile();
  const { data: rows } = useRows(collection);
  const found = useSubset(rows, spec.search as Array<keyof Row>, spec.filters);
  const create = <Button to={`${spec.base}/${spec.create}`} icon="plus" variant="primary">{spec.newTitle}</Button>;
  const { stats, summary } = statLine(rows, spec);
  return (
    <div className="ad-page">
      <PageHeader title={spec.title} description={spec.description} actions={create} />
      {mobile ? <StatBlock summary={summary}>{stats}</StatBlock> : <div className="stats-grid ad-stats">{stats}</div>}
      <Card title={`Lista de ${spec.title.toLowerCase()}`} action={<CountLabel filtered={found.length} total={rows.length} />} className="ad-table-card">
        <ListFilters placeholder={spec.placeholder} validStatuses={spec.filters} queryLabel={`Buscar ${spec.title.toLowerCase()}`} />
        <DataTable headers={spec.table} rows={found.map(row => entityRow(collection, row, spec))} rowKeys={found.map(row => row.id)}
          className="ad-table" empty="Nenhum registro encontrado com estes filtros." />
      </Card>
    </div>
  );
}

const label: Record<string, string> = {
  name: 'Nome', email: 'E-mail', role: 'Perfil de acesso', unit: 'Unidade', status: 'Status',
  document: 'Documento', contact: 'Responsável', city: 'Cidade', cameras: 'Câmeras cadastradas',
  companies: 'Empresas atendidas', lastAccess: 'Último acesso'
};
const requiredTextFields = new Set(['name', 'email', 'unit', 'document', 'contact']);

function FieldFor({ name, value, spec }: { name: string; value: unknown; spec: Spec }) {
  const common = { label: label[name], name, defaultValue: text(value) };
  switch (name) {
    case 'name': return <TextField {...common} required maxLength={100} placeholder="Nome completo" />;
    case 'email': return <TextField {...common} type="email" required maxLength={254} placeholder="contato@exemplo.test" inputMode="email" autoCapitalize="none" spellCheck={false} />;
    case 'unit': return <TextField {...common} required maxLength={100} placeholder="Unidade ou equipe" />;
    case 'status': return <SelectField {...common} required options={spec.filters.map(value => ({ value, label: statuses[value][0] }))} />;
    case 'document': return <TextField {...common} required maxLength={40} placeholder="CNPJ ou identificador cadastral" />;
    case 'contact': return <TextField {...common} required maxLength={100} placeholder="Nome do responsável" />;
    case 'city': return <TextField {...common} maxLength={100} placeholder="Cidade, UF" />;
    default: return <TextField {...common} type="number" required min={0} max={1000000} step={1} inputMode="numeric" />;
  }
}

function FormActions({ cancel, submit }: { cancel: string; submit: string }) {
  const mobile = useIsMobile();
  const cancelButton = <Button to={cancel}>Cancelar</Button>;
  const submitButton = <Button icon="save" type="submit" variant="primary">{submit}</Button>;
  return <div className="form-actions ad-form-actions">{mobile ? <>{submitButton}{cancelButton}</> : <>{cancelButton}{submitButton}</>}</div>;
}

export function EntityForm({ collection, editing = false }: { collection: EntityName; editing?: boolean }) {
  const spec = entity[collection];
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const fail = useValidation();
  const { data: rows, isLoading } = useRows(collection);
  const actions = useRowActions(collection);
  const item = editing ? rows.find(row => row.id === id) ?? null : null;

  if (editing && isLoading) return <Loading />;
  if (editing && !item) return <Missing title="Cadastro não encontrado" description="Confira o endereço ou volte à lista para escolher outro cadastro." base={spec.base} label={spec.title} />;

  const title = editing ? `Editar ${spec.singular}` : spec.newTitle;
  const cancel = item ? detailLink(spec.base, item.id) : spec.base;
  const values: Record<string, unknown> = item || { status: spec.initial, role: 'viewer', cameras: 0, companies: 0 };
  const description = item ? `Atualize as informações de ${item.name}.` : `Preencha os dados para criar o cadastro de ${spec.singular}.`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = formValues(form);
    const draft: Record<string, unknown> = {};
    for (const key of spec.fields) {
      const value = String(values[key] ?? '').trim();
      if (requiredTextFields.has(key) && !value) return fail(`Preencha o campo ${label[key].toLowerCase()}.`, form, key);
      if (key === 'cameras' || key === 'companies') {
        const amount = Number(value);
        if (!value || !Number.isInteger(amount) || amount < 0 || amount > 1000000) return fail('Informe um total inteiro entre 0 e 1.000.000.', form, key);
        draft[key] = amount;
      } else draft[key] = value;
    }
    const email = text(draft.email), status = text(draft.status);
    if (!validateEmail(email)) return fail('Informe um e-mail válido.', form, 'email');
    if (!spec.filters.includes(status)) return fail('Selecione um status válido.', form, 'status');
    if (collection === 'companies') {
      const normalizeDocument = (value: unknown) => text(value).replace(/[.\s/-]/g, '').toLowerCase();
      const normalized = normalizeDocument(draft.document);
      if (!normalized) return fail('Informe um identificador válido.', form, 'document');
      if (rows.some(row => row.id !== item?.id && normalizeDocument(row.document) === normalized)) return fail('Já existe uma empresa com este documento.', form, 'document');
    }
    try {
      let savedId: string;
      if (item) {
        await actions.update(item.id, item.status !== status ? { ...draft, previousStatus: undefined } : draft);
        savedId = item.id;
      } else {
        const created = await actions.create(draft);
        savedId = created.id;
      }
      navigate(detailLink(spec.base, savedId));
      toast(item ? saved('Alterações salvas neste navegador.', 'Alterações salvas.') : saved('Cadastro criado na demonstração.', 'Cadastro criado.'), 'success');
    } catch {
      toast('Revise os dados e tente novamente.', 'danger');
    }
  }

  return (
    <div className="ad-page">
      <BackLink to={cancel} label={item ? 'Voltar ao cadastro' : spec.title} />
      <PageHeader title={title} description={description} />
      <div className="ad-split">
        <Card title="Dados do cadastro">
          <form onSubmit={submit} key={item?.id || 'new'}>
            <div className="form-grid ad-form-grid">{spec.fields.map(key => <FieldFor key={key} name={key} value={values[key]} spec={spec} />)}</div>
            <FormActions cancel={cancel} submit={item ? 'Salvar alterações' : 'Criar cadastro'} />
          </form>
        </Card>
        <Card title={isDemo() ? 'Ambiente de demonstração' : 'Sobre o cadastro'} className="ad-aside">
          <div className="ad-aside-icon"><Icon name={spec.icon} size={21} /></div>
          <p className="ad-aside-copy">{isDemo() ? spec.formContext : realCopy[collection].formContext}</p>
        </Card>
      </div>
    </div>
  );
}

function DetailData({ item, spec }: { item: Row; spec: Spec }) {
  const fields = spec.fields;
  return (
    <dl className="ad-facts">
      {fields.map(key => {
        const raw = item[key];
        let value: ReactNode = (raw ?? '') === '' ? '—' : text(raw);
        if (key === 'status') value = <StatusBadge status={text(raw)} />;
        if (key === 'cameras' || key === 'companies') value = number.format(Number(raw) || 0);
        return <div key={key}><dt>{label[key]}</dt><dd>{value}</dd></div>;
      })}
    </dl>
  );
}

export function EntityDetail({ collection }: { collection: EntityName }) {
  const spec = entity[collection];
  const { id } = useParams();
  const { toast, confirm } = useFeedback();
  const { data: rows, isLoading } = useRows(collection);
  const actions = useRowActions(collection);
  const item = rows.find(row => row.id === id);

  if (isLoading) return <Loading />;
  if (!item) return <Missing title="Cadastro não encontrado" description="Confira o endereço ou volte à lista para escolher outro cadastro." base={spec.base} label={spec.title} />;

  const itemPath = detailLink(spec.base, item.id);
  const isPaused = item.status === spec.paused;
  const stateAction = isPaused ? 'Reativar cadastro' : 'Desativar cadastro';
  const summary = text(item.city) || spec.overview;

  const changeState = () => confirm({
    title: `${stateAction}?`,
    body: isDemo() ? `O status de ${item.name} será alterado neste navegador.` : `O status de ${item.name} será alterado.`,
    label: stateAction,
    danger: !isPaused,
    async onConfirm() {
      const patch = isPaused
        ? { status: spec.filters.includes(text(item.previousStatus)) && item.previousStatus !== spec.paused ? item.previousStatus : 'active', previousStatus: undefined }
        : { previousStatus: item.status, status: spec.paused };
      try {
        await actions.update(item.id, patch);
        toast(saved('Status atualizado na demonstração.', 'Status atualizado.'), 'success');
      } catch {
        toast('Não foi possível atualizar o status. Tente novamente.', 'danger');
      }
    }
  });

  return (
    <div className="ad-page">
      <BackLink to={spec.base} label={spec.title} />
      <PageHeader title={item.name} description={summary} actions={<Button to={`${itemPath}/editar`} icon="edit" variant="primary">Editar cadastro</Button>} />
      <div className="ad-split">
        <Card title={spec.overview}><DetailData item={item} spec={spec} /></Card>
        <Card title="Situação cadastral" className="ad-aside">
          <div className="ad-aside-icon"><Icon name={spec.icon} size={21} /></div>
          <p className="ad-aside-copy">{isDemo() ? spec.context : realCopy[collection].context}</p>
          <Button onClick={changeState} variant={isPaused ? 'secondary' : 'danger'} icon={isPaused ? 'checkCircle' : 'pause'}>{stateAction}</Button>
        </Card>
      </div>
    </div>
  );
}
