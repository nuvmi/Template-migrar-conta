// Grupos: cada grupo pertence a uma empresa e junta usuários e câmeras dela.
// Grupo privado restringe quem vê as câmeras; grupo público só organiza e avisa. Regras em ./rules.ts.
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions, useSession } from '../../../api/hooks';
import type { Camera, Company, Group, User } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { TransferList, type TransferItem } from '../../../components/TransferList';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, SelectField, Stat, Tabs, TextAreaField, TextField } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useIsMobile, useQueryParam } from '../../../hooks/useQueryParams';
import { cx, filterRows } from '../../../lib/core';
import { tiers } from '../../../lib/permissions';
import { Facts, FormActions, FormSection, PlatformFilters, useTab } from '../../plataforma/shared';
import {
  BackLink, CountLabel, Info, LinkedName, Missing, RowAction, StatBlock, StatusBadge, detailLink, number, saved, useValidation
} from '../shared';
import {
  DESCRIPTION_MAX, NAME_MAX, companiesInScope, coordinatorCandidates, groupImpact, groupProblem, groupsOfCamera,
  privateCameraIds, visibilityLabels, type GroupDraft, type GroupField
} from './rules';

const BASE = '/grupos';
const VISIBILITIES = ['private', 'public'] as const;
const cameraStatus: Record<string, [string, string]> = { online: ['Online', 'success'], offline: ['Offline', 'neutral'], error: ['Com erro', 'danger'] };
const RULE = 'Câmera fora de grupos privados: todos os usuários da empresa veem. Câmera em grupo privado: só os membros, além de gerentes e administradores da empresa, da equipe do parceiro e da NUVMI. Grupo público só organiza e avisa.';

const plural = (n: number, one: string, many: string) => `${number.format(n)} ${n === 1 ? one : many}`;
const tierLabel = (tier: string) => tiers[tier as keyof typeof tiers]?.label ?? '—';

function useData() {
  const groups = useCollection('groups');
  const companies = useCollection('companies');
  const users = useCollection('users');
  const cameras = useCollection('cameras');
  const session = useSession();
  const me = users.data.find(u => u.id === session.data?.user.id) ?? null;
  const scoped = companiesInScope(me, companies.data);
  const scopedIds = new Set(scoped.map(c => c.id));
  return {
    groups: groups.data.filter(g => scopedIds.has(g.companyId)), allGroups: groups.data,
    companies: scoped, users: users.data, cameras: cameras.data,
    platform: !!session.data?.user.platformAccess,
    isLoading: groups.isLoading || companies.isLoading || users.isLoading || cameras.isLoading
  };
}
type Data = ReturnType<typeof useData>;

function VisibilityBadge({ value }: { value: string }) {
  const v = visibilityLabels[value as Group['visibility']];
  return v ? <Badge tone={v.tone}><Icon name={v.icon} size={12} />{v.label}</Badge> : <Badge>Indefinido</Badge>;
}

function CompanyName({ company, platform }: { company: Company | undefined; platform: boolean }) {
  if (!company) return <span className="muted">Empresa removida</span>;
  return platform ? <Link className="link" to={detailLink('/empresas', company.id)}>{company.name}</Link> : <span>{company.name}</span>;
}

const unitName = (company: Company | undefined, unitId: string | null | undefined, fallback = 'Sem unidade') =>
  company?.units?.find(u => u.id === unitId)?.name ?? fallback;

// ─── Lista ────────────────────────────────────────────────────────────────────

export function GroupList() {
  const mobile = useIsMobile();
  const { can } = useMyPermissions();
  const data = useData();
  const q = useQueryParam('q'), company = useQueryParam('empresa'), visibility = useQueryParam('visibilidade');
  if (data.isLoading) return <Loading />;

  const { groups, companies, users } = data;
  const found = filterRows(groups, q, ['name', 'description'])
    .filter(g => !companies.some(c => c.id === company) || g.companyId === company)
    .filter(g => !(VISIBILITIES as readonly string[]).includes(visibility) || g.visibility === visibility);
  const privateCount = groups.filter(g => g.visibility === 'private').length;
  const usersInGroups = new Set(groups.flatMap(g => g.userIds)).size;
  const privateCameras = privateCameraIds(groups).size;
  const stats = <>
    <Stat label="Grupos" value={number.format(groups.length)} meta={plural(companies.length, 'empresa', 'empresas')} icon="layers" />
    <Stat label="Privados" value={number.format(privateCount)} meta="Restringem quem vê as câmeras" icon="lock" />
    <Stat label="Usuários em grupos" value={number.format(usersInGroups)} meta="Em pelo menos um grupo" icon="users" />
    <Stat label="Câmeras em grupos privados" value={number.format(privateCameras)} meta="Visíveis só para os membros" icon="camera" />
  </>;
  const filters = [
    { key: 'empresa', label: 'Empresa', all: 'Todas as empresas', options: companies.map(c => ({ value: c.id, label: c.name })) },
    { key: 'visibilidade', label: 'Visibilidade', all: 'Privados e públicos', options: VISIBILITIES.map(v => ({ value: v, label: visibilityLabels[v].label })) }
  ];
  const selectedCompany = companies.find(c => c.id === company);
  const create = can('groups.manage')
    ? <Button to={selectedCompany ? `${BASE}/novo?empresa=${encodeURIComponent(selectedCompany.id)}` : `${BASE}/novo`} icon="plus" variant="primary">Novo grupo</Button>
    : undefined;
  const rows = found.map(g => {
    const href = detailLink(BASE, g.id);
    const coordinator = users.find(u => u.id === g.coordinatorId);
    return [
      <LinkedName name={g.name} to={href} subtitle={g.description} icon={g.visibility === 'private' ? 'lock' : 'layers'} />,
      <CompanyName company={data.companies.find(c => c.id === g.companyId)} platform={data.platform} />,
      <VisibilityBadge value={g.visibility} />,
      number.format(g.userIds.length),
      number.format(g.cameraIds.length),
      coordinator ? <Link className="link" to={detailLink('/usuarios', coordinator.id)}>{coordinator.name}</Link> : <span className="muted">Nenhum</span>,
      <RowAction to={href} name={g.name} />
    ];
  });

  return (
    <div className="ad-page gr-page">
      <PageHeader title="Grupos" description="Juntam usuários e câmeras de uma empresa. Grupo privado limita quem vê as câmeras; grupo público só organiza e avisa." actions={create} />
      {mobile
        ? <StatBlock summary={`${plural(groups.length, 'grupo', 'grupos')} · ${number.format(privateCount)} privados`}>{stats}</StatBlock>
        : <div className="stats-grid ad-stats">{stats}</div>}
      {groups.length ? (
        <Card title="Lista de grupos" action={<CountLabel filtered={found.length} total={groups.length} />} className="ad-table-card">
          <PlatformFilters placeholder="Buscar grupo ou descrição" searchLabel="Buscar grupos" filters={filters} />
          <DataTable headers={['Grupo', 'Empresa', 'Visibilidade', 'Usuários', 'Câmeras', 'Coordenador', '']} rows={rows} rowKeys={found.map(g => g.id)}
            className="ad-table gr-table" empty="Nenhum grupo encontrado com estes filtros." />
        </Card>
      ) : (
        <Card>
          <EmptyState title="Nenhum grupo ainda" description="Crie um grupo para juntar usuários e câmeras de uma empresa, enviar alertas ou restringir quem vê certas câmeras." action={create} />
        </Card>
      )}
      <Info>{RULE}</Info>
    </div>
  );
}

// ─── Formulário ───────────────────────────────────────────────────────────────

interface Draft extends GroupDraft { description: string; alerts: boolean }

const toDraft = (g: Group | null, companyId: string): Draft => ({
  id: g?.id, companyId: g?.companyId ?? companyId, name: g?.name ?? '', description: g?.description ?? '',
  visibility: g?.visibility ?? 'private', alerts: g?.alerts ?? true, coordinatorId: g?.coordinatorId ?? null,
  userIds: [...(g?.userIds ?? [])], cameraIds: [...(g?.cameraIds ?? [])]
});

/** Nome do campo que recebe o foco em cada problema. */
const fieldName: Record<GroupField, string> = {
  companyId: 'companyId', name: 'name', description: 'description', coordinatorId: 'coordinatorId', userIds: 'userIds-busca', cameraIds: 'cameraIds-busca'
};

export function GroupForm({ editing = false }: { editing?: boolean }) {
  const { id } = useParams();
  const { can } = useMyPermissions();
  const data = useData();
  const prefill = useQueryParam('empresa');
  const item = editing ? data.groups.find(g => g.id === id) ?? null : null;
  if (data.isLoading) return <Loading />;
  if (editing && !item) return <Missing title="Grupo não encontrado" description="Confira o endereço ou volte à lista de grupos." base={BASE} label="Grupos" />;
  if (!can('groups.manage')) {
    return <Missing title="Sem permissão para editar grupos" description="Seu perfil de acesso não permite criar ou alterar grupos. Peça a um administrador da empresa." base={item ? detailLink(BASE, item.id) : BASE} label={item ? 'Voltar ao grupo' : 'Grupos'} />;
  }
  const companyId = data.companies.some(c => c.id === prefill) ? prefill : data.companies.length === 1 ? data.companies[0].id : '';
  return <GroupFormBody key={item?.id || `novo-${companyId}`} item={item} prefill={companyId} data={data} />;
}

function GroupFormBody({ item, prefill, data }: { item: Group | null; prefill: string; data: Data }) {
  const mobile = useIsMobile();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const fail = useValidation();
  const actions = useCollectionActions('groups');
  const [draft, setDraft] = useState<Draft>(() => toDraft(item, prefill));
  const set = (patch: Partial<Draft>) => setDraft(d => ({ ...d, ...patch }));
  const company = data.companies.find(c => c.id === draft.companyId);
  const companyUsers = data.users.filter(u => !!draft.companyId && u.companyId === draft.companyId);
  const companyCameras = data.cameras.filter(c => !!draft.companyId && c.companyId === draft.companyId);
  const candidates = coordinatorCandidates(draft.companyId, data.users);
  const cancel = item ? detailLink(BASE, item.id) : BASE;

  function chooseCompany(value: string) {
    const had = draft.userIds.length + draft.cameraIds.length > 0 || !!draft.coordinatorId;
    set({ companyId: value, userIds: [], cameraIds: [], coordinatorId: null });
    if (had) toast('Empresa trocada: membros, câmeras e coordenador foram limpos, porque precisam ser da mesma empresa.', 'info');
  }

  function chooseCoordinator(value: string) {
    const coordinatorId = value || null;
    // O coordenador entra como membro, para ver as câmeras de um grupo privado.
    const userIds = coordinatorId && !draft.userIds.includes(coordinatorId) ? [...draft.userIds, coordinatorId] : draft.userIds;
    set({ coordinatorId, userIds });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const problem = groupProblem(draft, data.allGroups, data.users, data.cameras);
    if (problem) return fail(problem.message, form, fieldName[problem.field]);
    const record: Omit<Group, 'id'> = {
      companyId: draft.companyId, name: draft.name.trim(), description: draft.description.trim(), visibility: draft.visibility,
      alerts: draft.alerts, coordinatorId: draft.coordinatorId, userIds: draft.userIds, cameraIds: draft.cameraIds
    };
    try {
      let savedId: string;
      if (item) { await actions.update(item.id, record); savedId = item.id; }
      else savedId = (await actions.create(record)).id;
      navigate(detailLink(BASE, savedId));
      toast(item ? saved('Alterações salvas neste navegador.', 'Alterações salvas.') : saved('Grupo criado na demonstração.', 'Grupo criado.'), 'success');
    } catch {
      toast('Não foi possível salvar. Revise os dados e tente novamente.', 'danger');
    }
  }

  const userItems: TransferItem[] = companyUsers.map(u => ({
    id: u.id, title: u.name,
    subtitle: [u.email, tierLabel(u.tier), u.unitId ? unitName(company, u.unitId) : 'Todas as unidades'].join(' · '),
    badge: u.id === draft.coordinatorId ? <Badge tone="success">Coordenador</Badge> : u.status !== 'active' ? <StatusBadge status={u.status} /> : undefined
  }));
  const cameraItems: TransferItem[] = companyCameras.map(c => ({
    id: c.id, title: c.name,
    subtitle: `${unitName(company, c.unitId, c.unit || 'Sem unidade')} · ${cameraStatus[c.status]?.[0] ?? 'Status indefinido'}`,
    keywords: `${c.location} ${c.model}`
  }));

  // No celular o resumo fica logo acima dos botões, para ser lido antes de salvar.
  const summary = <Card title="Resumo antes de salvar"><ImpactSummary draft={draft} data={data} /></Card>;

  return (
    <div className="ad-page gr-page">
      <BackLink to={cancel} label={item ? 'Voltar ao grupo' : 'Grupos'} />
      <PageHeader title={item ? 'Editar grupo' : 'Novo grupo'} description={item ? `Atualize membros, câmeras e regras de ${item.name}.` : 'Junte usuários e câmeras de uma empresa e escolha se o grupo restringe quem vê as câmeras.'} />
      <form className="pl-form gr-form" onSubmit={submit} noValidate>
        <div className="pl-form-main">
          <FormSection title="Identificação" icon="layers" description="Cada grupo pertence a uma empresa. Membros e câmeras precisam ser dela.">
            <div className="form-grid ad-form-grid">
              <TextField label="Nome do grupo" name="name" required maxLength={NAME_MAX} value={draft.name} onChange={e => set({ name: e.target.value })} placeholder="Ex.: Portaria e garagem" />
              <SelectField label="Empresa" name="companyId" required value={draft.companyId} onChange={e => chooseCompany(e.target.value)}
                options={[{ value: '', label: 'Escolha a empresa' }, ...data.companies.map(c => ({ value: c.id, label: c.name }))]}
                help={item ? 'Ao trocar de empresa, membros, câmeras e coordenador são limpos.' : undefined} />
              <TextAreaField full label="Descrição" name="description" maxLength={DESCRIPTION_MAX} rows={3} value={draft.description} onChange={e => set({ description: e.target.value })}
                placeholder="Para que serve o grupo e quem participa." />
            </div>
          </FormSection>

          <FormSection title="Visibilidade e alertas" icon="eye" description="Defina se o grupo limita quem vê as câmeras e quem recebe os avisos.">
            <fieldset className="gr-choice">
              <legend className="field-label">Visibilidade</legend>
              <div className="gr-choice-grid">
                {VISIBILITIES.map(v => (
                  <label key={v} className={cx('gr-choice-card', draft.visibility === v && 'active')}>
                    <input type="radio" name="visibility" value={v} checked={draft.visibility === v} onChange={() => set({ visibility: v })} />
                    <span className="gr-choice-icon"><Icon name={visibilityLabels[v].icon} size={18} /></span>
                    <span className="gr-choice-text"><strong>{visibilityLabels[v].label}</strong><small>{visibilityLabels[v].help}</small></span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="ad-setting-switch gr-switch">
              <span><strong>Membros recebem os alertas das câmeras do grupo</strong><small>Ocorrências dessas câmeras são avisadas a cada membro pelos canais escolhidos na ficha do usuário.</small></span>
              <input type="checkbox" role="switch" className="switch" name="alerts" checked={draft.alerts} onChange={e => set({ alerts: e.target.checked })} />
            </label>
            <SelectField label="Coordenador" name="coordinatorId" value={draft.coordinatorId ?? ''} onChange={e => chooseCoordinator(e.target.value)}
              disabled={!draft.companyId}
              options={[{ value: '', label: 'Nenhum' }, ...candidates.map(u => ({ value: u.id, label: `${u.name} · ${tierLabel(u.tier)}` }))]}
              help={draft.companyId ? (candidates.length ? 'Coordenadores e gerentes da empresa. Quem for escolhido entra como membro.' : 'A empresa não tem coordenadores nem gerentes cadastrados.') : 'Escolha a empresa primeiro.'} />
          </FormSection>

          <FormSection title="Membros" icon="users" description={company ? `Usuários de ${company.name}.` : 'Escolha a empresa para listar os usuários.'}>
            {draft.companyId
              ? <TransferList noun="usuários" name="userIds-busca" items={userItems} selected={draft.userIds} onChange={userIds => set({ userIds })}
                  emptyAvailable={companyUsers.length ? 'Todos os usuários já estão no grupo.' : 'A empresa não tem usuários.'} emptySelected="Nenhum membro ainda." />
              : <p className="pl-empty muted">Escolha a empresa para ver os usuários.</p>}
          </FormSection>

          <FormSection title="Câmeras" icon="camera" description={company ? `Câmeras de ${company.name}.` : 'Escolha a empresa para listar as câmeras.'}>
            {draft.companyId
              ? <TransferList noun="câmeras" name="cameraIds-busca" items={cameraItems} selected={draft.cameraIds} onChange={cameraIds => set({ cameraIds })}
                  emptyAvailable={companyCameras.length ? 'Todas as câmeras já estão no grupo.' : 'A empresa não tem câmeras.'} emptySelected="Nenhuma câmera ainda." />
              : <p className="pl-empty muted">Escolha a empresa para ver as câmeras.</p>}
          </FormSection>
          {mobile && summary}
          <FormActions cancel={cancel} submit={item ? 'Salvar alterações' : 'Criar grupo'} disabled={actions.isSaving} />
        </div>
        {!mobile && <aside className="pl-form-aside">{summary}</aside>}
      </form>
    </div>
  );
}

/** "X usuários verão Y câmeras privadas" e o que isso muda para o restante da empresa. */
function ImpactSummary({ draft, data }: { draft: Draft; data: Data }) {
  if (!draft.companyId) return <p className="gr-impact-note muted">Escolha a empresa para ver o efeito do grupo.</p>;
  const all = data.companies;
  const impact = groupImpact(draft, data.users, data.allGroups, all);
  const companyUsers = data.users.filter(u => u.companyId === draft.companyId).length;
  let headline: ReactNode;
  let notes: string[];
  if (impact.private) {
    headline = <><strong>{plural(impact.members, 'usuário verá', 'usuários verão')}</strong> {plural(impact.cameras, 'câmera privada', 'câmeras privadas')}.</>;
    notes = [
      impact.wholeCompany
        ? `${plural(impact.wholeCompany, 'gerente ou administrador da empresa também vê', 'gerentes ou administradores da empresa também veem')}, além da equipe do parceiro e da NUVMI.`
        : 'Além dos membros, só a equipe do parceiro e da NUVMI veem.',
      impact.losing ? `${plural(impact.losing, 'usuário da empresa deixa', 'usuários da empresa deixam')} de ver estas câmeras.` : 'Nenhum outro usuário da empresa perde acesso.',
      ...(impact.cameras && !impact.members ? ['Grupo privado sem membros: só gerentes e administradores verão as câmeras.'] : [])
    ];
  } else {
    headline = <><strong>Grupo público:</strong> {plural(impact.cameras, 'câmera continua visível', 'câmeras continuam visíveis')} para todos os {plural(companyUsers, 'usuário', 'usuários')} da empresa.</>;
    notes = ['Não restringe nada: só organiza e, se ligado, avisa os membros.'];
  }
  return (
    <div className="gr-impact" aria-live="polite">
      <p className="gr-impact-headline"><Icon name={impact.private ? 'lock' : 'eye'} size={18} /><span>{headline}</span></p>
      <ul className="gr-impact-notes">
        {notes.map(n => <li key={n}>{n}</li>)}
        <li>{draft.alerts ? `${plural(impact.members, 'membro recebe', 'membros recebem')} os alertas destas câmeras.` : 'Alertas desligados para este grupo.'}</li>
      </ul>
    </div>
  );
}

// ─── Ficha ────────────────────────────────────────────────────────────────────

const TABS = ['visao', 'usuarios', 'cameras'] as const;

export function GroupDetail() {
  const { id } = useParams();
  const mobile = useIsMobile();
  const navigate = useNavigate();
  const { toast, confirm } = useFeedback();
  const { can } = useMyPermissions();
  const data = useData();
  const actions = useCollectionActions('groups');
  const tab = useTab(TABS, 'visao');
  const item = data.groups.find(g => g.id === id);
  if (data.isLoading) return <Loading />;
  if (!item) return <Missing title="Grupo não encontrado" description="Confira o endereço ou volte à lista de grupos." base={BASE} label="Grupos" />;

  const path = detailLink(BASE, item.id);
  const company = data.companies.find(c => c.id === item.companyId);
  const members = item.userIds.map(uid => data.users.find(u => u.id === uid)).filter((u): u is User => !!u);
  const cameras = item.cameraIds.map(cid => data.cameras.find(c => c.id === cid)).filter((c): c is Camera => !!c);
  const coordinator = data.users.find(u => u.id === item.coordinatorId);
  const impact = groupImpact(item, data.users, data.allGroups, data.companies);
  const manage = can('groups.manage');

  const remove = () => confirm({
    title: 'Excluir grupo?',
    body: item.visibility === 'private'
      ? `As ${plural(cameras.length, 'câmera', 'câmeras')} de ${item.name} voltam a ser vistas por todos os usuários da empresa, a menos que estejam em outro grupo privado. Usuários e câmeras não são apagados.`
      : `${item.name} deixa de existir. Usuários e câmeras não são apagados.`,
    label: 'Excluir grupo', danger: true,
    async onConfirm() {
      try {
        await actions.remove(item.id);
        navigate(BASE);
        toast(saved('Grupo excluído na demonstração.', 'Grupo excluído.'), 'success');
      } catch { toast('Não foi possível excluir o grupo. Tente novamente.', 'danger'); }
    }
  });
  const editButton = manage ? <Button to={`${path}/editar`} icon="edit" variant="primary">Editar grupo</Button> : null;
  const deleteButton = manage ? <Button onClick={remove} icon="trash" variant="danger">Excluir</Button> : null;
  const tabLabel = (t: (typeof TABS)[number]) => t === 'visao' ? 'Visão geral' : t === 'usuarios' ? `Usuários (${members.length})` : `Câmeras (${cameras.length})`;

  return (
    <div className="ad-page gr-page">
      <BackLink to={BASE} label="Grupos" />
      <PageHeader title={item.name} eyebrow="GRUPO"
        description={<span className="pl-header-meta"><VisibilityBadge value={item.visibility} /> <CompanyName company={company} platform={data.platform} />{item.alerts && <> · <Badge tone="success"><Icon name="bell" size={12} />Alertas ligados</Badge></>}</span>}
        actions={manage ? (mobile ? <>{editButton}{deleteButton}</> : <>{deleteButton}{editButton}</>) : undefined} />
      <Tabs items={TABS.map(t => ({ label: tabLabel(t), to: `${path}?aba=${t}`, active: tab === t }))} />

      {tab === 'visao' && (
        <div className="ad-split">
          <Card title="Dados do grupo">
            <Facts items={[
              ['Empresa', <CompanyName company={company} platform={data.platform} />],
              ['Visibilidade', <VisibilityBadge value={item.visibility} />],
              ['Alertas', item.alerts ? 'Membros recebem os alertas das câmeras do grupo' : 'Desligados'],
              ['Coordenador', coordinator ? <Link className="link" to={detailLink('/usuarios', coordinator.id)}>{coordinator.name}</Link> : 'Nenhum'],
              ['Usuários', plural(members.length, 'membro', 'membros')],
              ['Câmeras', plural(cameras.length, 'câmera', 'câmeras')],
              ['Descrição', item.description]
            ]} />
          </Card>
          <Card title="Quem vê as câmeras" className="ad-aside">
            <p className="ad-aside-copy">{visibilityLabels[item.visibility]?.help}</p>
            {item.visibility === 'private' && <>
              <p className="ad-aside-copy"><strong>{plural(impact.members, 'membro vê', 'membros veem')} {plural(impact.cameras, 'câmera privada', 'câmeras privadas')}.</strong></p>
              <p className="ad-aside-copy">{impact.losing ? `${plural(impact.losing, 'usuário da empresa não vê', 'usuários da empresa não veem')} estas câmeras.` : 'Todos os usuários da empresa veem estas câmeras.'}</p>
            </>}
          </Card>
        </div>
      )}

      {tab === 'usuarios' && (
        <Card title="Membros" className="ad-table-card" action={manage ? <Button to={`${path}/editar`} icon="edit">Editar membros</Button> : undefined}>
          <DataTable headers={['Usuário', 'Papel', 'Unidade', 'Status', '']} rowKeys={members.map(u => u.id)} className="ad-table gr-table" empty="Nenhum membro neste grupo."
            rows={members.map(u => {
              const href = detailLink('/usuarios', u.id);
              return [
                <span className="gr-cell-name"><LinkedName name={u.name} to={href} subtitle={u.email} />{u.id === item.coordinatorId && <Badge tone="success">Coordenador</Badge>}</span>,
                tierLabel(u.tier), u.unitId ? unitName(company, u.unitId) : 'Todas', <StatusBadge status={u.status} />, <RowAction to={href} name={u.name} />
              ];
            })} />
        </Card>
      )}

      {tab === 'cameras' && (
        <Card title="Câmeras do grupo" className="ad-table-card" action={manage ? <Button to={`${path}/editar`} icon="edit">Editar câmeras</Button> : undefined}>
          <DataTable headers={['Câmera', 'Unidade', 'Local', 'Status', 'Outros grupos', '']} rowKeys={cameras.map(c => c.id)} className="ad-table gr-table" empty="Nenhuma câmera neste grupo."
            rows={cameras.map(c => {
              const href = detailLink('/cameras', c.id);
              const others = groupsOfCamera(c.id, data.groups).filter(g => g.id !== item.id);
              return [
                <LinkedName name={c.name} to={href} subtitle={c.model} icon="camera" />, unitName(company, c.unitId, c.unit || 'Sem unidade'), c.location || '—',
                <Badge tone={cameraStatus[c.status]?.[1] ?? 'neutral'}>{cameraStatus[c.status]?.[0] ?? 'Indefinido'}</Badge>,
                others.length ? <span className="gr-links">{others.map(g => <Link key={g.id} className="link" to={detailLink(BASE, g.id)}>{g.name}</Link>)}</span> : <span className="muted">Nenhum</span>,
                <RowAction to={href} name={c.name} />
              ];
            })} />
        </Card>
      )}
    </div>
  );
}
