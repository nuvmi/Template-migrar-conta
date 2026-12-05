// /usuarios/:id — ficha do usuário: Visão geral, Sessões, Autenticador e Permissões (?aba=).
import { Link, useParams } from 'react-router';
import { useCollection, useCollectionActions, useSecurityActions } from '../../../api/hooks';
import { groupsOfUser } from '../groups/rules';
import type { User } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, Loading, PageHeader, Tabs } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useQueryParam } from '../../../hooks/useQueryParams';
import { apartmentLabel } from '../../../lib/housing';
import { effectivePermissions } from '../../../lib/permissions';
import { BackLink, Missing, StatusBadge, detailLink, initials, isDemo } from '../shared';
import { Affiliation, Fact, Hint, MfaBadge, roleLabel, tierLabel, useUserContext, type UserContext } from './common';
import { MfaPanel } from './MfaPanel';
import { brDate, describeSchedule, diffLabel, effectiveSecurity, idleLabel, lockLabel, mfaLabel, sessionsLabel, tierLinks } from './model';
import { PermissionView } from './PermissionEditor';
import { SessionsTable } from './SessionsTable';
import { ImpersonateButton, SupportHistory } from './Impersonation';

const tabs = { visao: 'Visão geral', sessoes: 'Sessões', autenticador: 'Autenticador', permissoes: 'Permissões', suporte: 'Suporte' } as const;
type TabKey = keyof typeof tabs;

const inherited = (yes: boolean, source: string) => (yes ? <small className="muted"> · padrão {source}</small> : <small className="muted"> · definido para o usuário</small>);

function Overview({ user, ctx }: { user: User; ctx: UserContext }) {
  const links = tierLinks(user.tier);
  const { policy, source } = ctx.policy(user.companyId);
  const sec = effectiveSecurity(user.access, policy);
  const n = user.notifications;
  const { data: groups } = useCollection('groups');
  const mine = groupsOfUser(user.id, groups);
  const channels = [n.email && 'E-mail', n.sms && 'SMS', n.whatsapp && 'WhatsApp', n.telegram && 'Telegram'].filter(Boolean).join(', ') || 'Nenhuma';
  return (
    <div className="ad-split us-overview">
      <Card title="Dados">
        <dl className="ad-facts">
          <Fact label="E-mail">{user.email}</Fact>
          <Fact label="Telefone">{user.phone || '—'}</Fact>
          <Fact label="Papel na hierarquia">{tierLabel(user.tier)}</Fact>
          <Fact label="Perfil de acesso">{roleLabel(user.role)}{user.permissions !== null && <> <Badge tone="warning">+ personalizado</Badge></>}</Fact>
          {user.publicSecurity && <Fact label="Segurança pública"><Badge tone="info">Sim</Badge> <small className="muted">libera as permissões restritas</small></Fact>}
          <Fact label={links.reseller ? 'Parceiro' : 'Empresa'}><Affiliation user={user} ctx={ctx} compact /></Fact>
          {links.company && <Fact label="Unidade">{ctx.unitName(user.companyId, user.unitId) ?? 'Todas as unidades'}</Fact>}
          {user.tier === 'residencial' && <Fact label="Apartamento">{apartmentLabel(ctx.company(user.companyId)?.housing, user.apartment)}</Fact>}
          {links.coordinator && <Fact label="Coordenador">{ctx.user(user.coordinatorId)?.name ?? '—'}</Fact>}
          {links.manager && <Fact label="Gerente">{ctx.user(user.managerId)?.name ?? '—'}</Fact>}
          {links.company && <Fact label="Grupos">{mine.length ? mine.map((g, i) => <span key={g.id}>{i > 0 && ', '}<Link className="link" to={`/grupos/${encodeURIComponent(g.id)}`}>{g.name}</Link>{g.visibility === 'private' ? ' (privado)' : ''}</span>) : 'Nenhum'}</Fact>}
          <Fact label="Notificações">{channels}</Fact>
          <Fact label="Último acesso">{user.lastAccess || '—'}</Fact>
        </dl>
      </Card>
      <Card title="Resumo de acesso" className="ad-aside">
        <dl className="ad-facts ad-facts-single us-facts-tight">
          <Fact label="Autenticador"><MfaBadge enabled={user.access.mfaEnabled} /> {mfaLabel(sec.mfa)}{inherited(sec.inherited.mfa, source)}</Fact>
          <Fact label="Sessões simultâneas">{sessionsLabel(sec.maxSessions)}{inherited(sec.inherited.maxSessions, source)}</Fact>
          <Fact label="Senha errada">{lockLabel(sec.lockAfter)}{inherited(sec.inherited.lockAfter, source)}</Fact>
          <Fact label="Inatividade">{idleLabel(sec.idleMinutes)}{inherited(sec.inherited.idleMinutes, source)}</Fact>
          <Fact label="Horários">{describeSchedule(user.access.schedule)}</Fact>
          <Fact label="IPs permitidos">{user.access.ipAllow.length ? user.access.ipAllow.join(', ') : 'Qualquer endereço'}</Fact>
          <Fact label="Validade">{user.access.validUntil ? `Até ${brDate(user.access.validUntil)}` : 'Sem data final'}</Fact>
          <Fact label="Aplicativo">{user.access.appAccess ? 'Pode entrar pelo celular' : 'Só pelo computador'}</Fact>
          <Fact label="Histórico">{user.access.logs ? 'Ações registradas' : 'Ações não registradas'}</Fact>
        </dl>
      </Card>
    </div>
  );
}

export function UserDetail() {
  const { id } = useParams();
  const ctx = useUserContext();
  const me = useMyPermissions();
  const actions = useCollectionActions('users');
  const security = useSecurityActions();
  const { confirm, toast } = useFeedback();
  const raw = useQueryParam('aba');
  const showSupport = me.can('users.impersonate') || me.can('logs.view');
  const tab: TabKey = Object.hasOwn(tabs, raw) && (raw !== 'suporte' || showSupport) ? (raw as TabKey) : 'visao';
  if (ctx.isLoading) return <Loading />;
  const user = ctx.user(id ?? null);
  if (!user) return <Missing title="Usuário não encontrado" description="Confira o endereço ou volte à lista para escolher outro usuário." base="/usuarios" label="Usuários" />;

  const href = detailLink('/usuarios', user.id);
  const paused = user.status === 'disabled';
  const planAnalytics = ctx.planAnalytics(user.companyId);
  const permissions = effectivePermissions(user);
  const isSelf = me.userId === user.id;

  const toggleStatus = () => confirm({
    title: paused ? 'Reativar acesso?' : 'Suspender acesso?', danger: !paused, label: paused ? 'Reativar' : 'Suspender',
    body: paused ? `${user.name} volta a poder entrar com o status que tinha antes.` : `${user.name} não poderá entrar até ser reativado. As sessões abertas deixam de valer.`,
    async onConfirm() {
      const patch = paused
        ? { status: user.previousStatus && user.previousStatus !== 'disabled' ? user.previousStatus : 'active', previousStatus: undefined }
        : { status: 'disabled', previousStatus: user.status };
      try { await actions.update(user.id, patch); toast(paused ? 'Acesso reativado.' : 'Acesso suspenso.', 'success'); }
      catch { toast('Não foi possível alterar o status. Tente novamente.', 'danger'); }
    }
  });

  const sendPassword = () => confirm({
    title: 'Enviar nova senha?', label: 'Enviar',
    body: `Uma senha nova será gerada e enviada para ${user.email}. A senha atual deixa de valer.`,
    async onConfirm() {
      try { await security.sendNewPassword(user.id); toast(`Nova senha enviada para ${user.email}${isDemo() ? ' (nos dados de exemplo nenhum e-mail é enviado)' : ''}.`, 'success'); }
      catch { toast('Não foi possível enviar a nova senha.', 'danger'); }
    }
  });

  return (
    <div className="ad-page">
      <BackLink to={user.companyId ? `/usuarios?empresa=${encodeURIComponent(user.companyId)}` : '/usuarios'} label="Usuários" />
      <div className="us-detail-head">
        <span className="avatar ad-avatar us-avatar" aria-hidden="true">{initials(user.name)}</span>
        <PageHeader title={user.name}
          description={<span className="us-head-meta">
            <span>{tierLabel(user.tier)}</span><span>Perfil {roleLabel(user.role)}{user.permissions !== null ? ' (personalizado)' : ''}</span>
            <span><Affiliation user={user} ctx={ctx} compact /></span><StatusBadge status={user.status} />
          </span>}
          actions={<>
            <Button to={`${href}/editar`} icon="edit" variant="primary">Editar</Button>
            <Button icon="send" onClick={sendPassword}>Enviar nova senha</Button>
            <ImpersonateButton user={user} />
            {!isSelf && <Button icon={paused ? 'checkCircle' : 'pause'} variant={paused ? 'secondary' : 'danger'} onClick={toggleStatus}>{paused ? 'Reativar' : 'Suspender'}</Button>}
          </>} />
      </div>
      {paused && <Hint icon="lock" tone="warning">Acesso suspenso: {user.name} não consegue entrar. Use “Reativar” para devolver o acesso.</Hint>}
      <Tabs items={(Object.keys(tabs) as TabKey[]).filter(k => k !== 'suporte' || showSupport).map(k => ({ label: tabs[k], to: k === 'visao' ? href : `${href}?aba=${k}`, active: tab === k }))} />
      {tab === 'visao' && <Overview user={user} ctx={ctx} />}
      {tab === 'sessoes' && <Card title="Sessões abertas"><SessionsTable userId={user.id} userName={user.name} canManage={me.can('users.sessions')} /></Card>}
      {tab === 'autenticador' && <Card title="Verificação em duas etapas"><MfaPanel user={user} policy={ctx.policy(user.companyId)} self={isSelf} /></Card>}
      {tab === 'suporte' && (
        <Card title="Histórico de suporte">
          <Hint>Cada vez que alguém do suporte entra como {user.name} (ou volta para a própria conta) fica registrado aqui, com o motivo.</Hint>
          <SupportHistory user={user} />
        </Card>
      )}
      {tab === 'permissoes' && (
        <Card title="Permissões que valem" action={<Button to={`${href}/editar`} icon="edit" variant="ghost">Alterar</Button>}>
          <p className="us-diff">
            {user.permissions === null
              ? <>Usa as permissões do perfil <strong>{roleLabel(user.role)}</strong> ({permissions.length}).</>
              : <><strong>Personalizado:</strong>&nbsp;{permissions.length} permissões · {diffLabel(permissions, user.role)}.</>}
          </p>
          {planAnalytics && <Hint icon="layers">Plano da empresa: <strong>{ctx.planName(user.companyId) ?? 'sem plano'}</strong>. Permissões de analíticos fora do plano aparecem marcadas.</Hint>}
          <PermissionView permissions={permissions} planAnalytics={planAnalytics} showLocks />
        </Card>
      )}
    </div>
  );
}
