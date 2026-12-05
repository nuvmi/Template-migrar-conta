// /usuarios — lista com indicadores e filtros no endereço (?busca, ?status, ?papel, ?empresa).
import { Badge, Button, Card, DataTable, Icon, PageHeader, Stat } from '../../../components/ui';
import { useDebouncedQuery, useIsMobile, useQueryParam, useSetQuery } from '../../../hooks/useQueryParams';
import { filterRows } from '../../../lib/core';
import { tierOptions } from '../../../lib/permissions';
import { CountLabel, LinkedName, RowAction, StatBlock, StatusBadge, detailLink, number, statuses } from '../shared';
import { Affiliation, MfaBadge, roleLabel, tierLabel, useUserContext } from './common';

const userStatuses = ['active', 'invited', 'disabled'];

function Filters({ companies }: { companies: Array<{ id: string; name: string }> }) {
  const mobile = useIsMobile();
  const [q, setQ] = useDebouncedQuery('busca');
  const status = useQueryParam('status'), tier = useQueryParam('papel'), company = useQueryParam('empresa');
  const setQuery = useSetQuery();
  const active = [status && statuses[status]?.[0], tier && tierLabel(tier), company && companies.find(c => c.id === company)?.name].filter(Boolean);
  const selects = <>
    <label className="ad-filter"><Icon name="filter" size={16} /><span className="ad-visually-hidden">Status</span>
      <select className="field-control" value={status} onChange={e => setQuery({ status: e.target.value })}>
        <option value="">Todos os status</option>
        {userStatuses.map(s => <option key={s} value={s}>{statuses[s][0]}</option>)}
      </select>
    </label>
    <label className="ad-filter"><Icon name="users" size={16} /><span className="ad-visually-hidden">Papel</span>
      <select className="field-control" value={tier} onChange={e => setQuery({ papel: e.target.value })}>
        <option value="">Todos os papéis</option>
        {tierOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
    <label className="ad-filter"><Icon name="building" size={16} /><span className="ad-visually-hidden">Empresa</span>
      <select className="field-control" value={company} onChange={e => setQuery({ empresa: e.target.value })}>
        <option value="">Todas as empresas</option>
        {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
    </label>
  </>;
  return (
    <div className="ad-list-controls us-list-controls">
      <label className="search-field ad-search"><Icon name="search" size={18} /><span className="ad-visually-hidden">Buscar usuários</span>
        <input type="search" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nome, e-mail ou telefone" enterKeyHint={mobile ? 'search' : undefined} />
      </label>
      {mobile ? (
        <details className="ad-disclosure ad-filter-options" open={active.length ? true : undefined}>
          <summary><span><Icon name="filter" size={18} /><span>Filtros{active.length ? ` · ${active.join(', ')}` : ''}</span></span><Icon name="chevron" size={18} /></summary>
          <div className="us-filter-stack">{selects}</div>
        </details>
      ) : selects}
      {active.length > 0 && <Button variant="ghost" icon="x" onClick={() => setQuery({ status: '', papel: '', empresa: '', busca: '' })}>Limpar filtros</Button>}
    </div>
  );
}

export function UserList() {
  const mobile = useIsMobile();
  const ctx = useUserContext();
  const q = useQueryParam('busca'), status = useQueryParam('status'), tier = useQueryParam('papel'), company = useQueryParam('empresa');
  const all = ctx.users;
  const scoped = company ? all.filter(u => u.companyId === company) : all;
  const rows = filterRows(scoped, q, ['name', 'email', 'phone'])
    .filter(u => !userStatuses.includes(status) || u.status === status)
    .filter(u => !tier || u.tier === tier);
  const companyName = ctx.company(company || null)?.name;
  const count = (fn: (u: typeof all[number]) => boolean) => number.format(scoped.filter(fn).length);
  const stats = <>
    <Stat label="Total de usuários" value={number.format(scoped.length)} icon="users" meta={companyName ? `Em ${companyName}` : 'Todas as empresas'} />
    <Stat label="Ativos" value={count(u => u.status === 'active')} icon="checkCircle" tone="success" meta="Podem entrar agora" />
    <Stat label="Convites pendentes" value={count(u => u.status === 'invited')} icon="clock" tone="info" meta="Ainda não fizeram o primeiro acesso" />
    <Stat label="Com autenticador ativo" value={count(u => u.access.mfaEnabled)} icon="key" meta="Verificação em duas etapas" />
  </>;
  const create = <Button to={company ? `/usuarios/novo?empresa=${encodeURIComponent(company)}` : '/usuarios/novo'} icon="plus" variant="primary">Novo usuário</Button>;
  const profiles = <Button to="/usuarios/perfis" icon="shield">Perfis de acesso</Button>;
  return (
    <div className="ad-page">
      <PageHeader title="Usuários" description={companyName ? `Pessoas com acesso à empresa ${companyName}.` : 'Pessoas com acesso ao NUVMI Vision: papel na hierarquia, perfil de acesso e segurança da conta.'}
        actions={mobile ? <>{create}{profiles}</> : <>{profiles}{create}</>} />
      {mobile ? <StatBlock summary={`${number.format(scoped.length)} usuários · ${count(u => u.status === 'active')} ativos`}>{stats}</StatBlock> : <div className="stats-grid ad-stats">{stats}</div>}
      <Card title="Lista de usuários" action={<CountLabel filtered={rows.length} total={scoped.length} />} className="ad-table-card">
        <Filters companies={ctx.companies} />
        <DataTable className="ad-table us-user-table" rowKeys={rows.map(u => u.id)} empty="Nenhum usuário encontrado com estes filtros."
          headers={['Usuário', 'Papel', 'Empresa / unidade', 'Perfil', 'Autenticador', 'Último acesso', 'Status', '']}
          rows={rows.map(u => {
            const href = detailLink('/usuarios', u.id);
            return [
              <LinkedName name={u.name} to={href} subtitle={u.email} />,
              tierLabel(u.tier),
              <Affiliation user={u} ctx={ctx} />,
              <span className="us-role-cell">{roleLabel(u.role)}{u.permissions !== null && <Badge tone="warning">+ personalizado</Badge>}</span>,
              <MfaBadge enabled={u.access.mfaEnabled} />,
              u.lastAccess || '—',
              <StatusBadge status={u.status} />,
              <RowAction to={href} name={u.name} />
            ];
          })} />
      </Card>
    </div>
  );
}
