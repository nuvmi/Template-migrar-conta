// Padrões de aviso (/avisos/padroes): o administrador da empresa define o padrão de cada perfil de acesso
// e pode travar as críticas (operação 24 h). Cada pessoa ajusta o próprio, menos o que estiver travado.
import { useEffect, useState } from 'react';
import { useCollection, useCollectionActions, useSession } from '../../../api/hooks';
import type { AlertPolicy, Role } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, SelectField } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useIsMobile } from '../../../hooks/useQueryParams';
import { LOCKED_CHANNELS, roleDefaultMatrix } from '../../../lib/alertPrefs';
import { cx } from '../../../lib/core';
import { roleOptions, rolePresets } from '../../../lib/permissions';
import { Info, Missing, isDemo } from '../shared';
import { AlertMatrix, cleanMatrix, sameMatrix, setCell, useChannelsFor, type Matrix } from './common';

type RoleDraft = { matrix: Matrix; lockCritical: boolean };
type Draft = Record<Role, RoleDraft>;

const roles = roleOptions.map(r => r.value as Role);

function toDraft(policy: AlertPolicy | null | undefined): Draft {
  return Object.fromEntries(roles.map(r => {
    const saved = policy?.roles[r];
    return [r, { matrix: cleanMatrix(saved?.matrix ?? roleDefaultMatrix(r)), lockCritical: !!saved?.lockCritical }];
  })) as Draft;
}

/** Só guarda os perfis que fogem do padrão do sistema. */
function toRoles(draft: Draft): AlertPolicy['roles'] {
  const out: AlertPolicy['roles'] = {};
  for (const r of roles) {
    const d = draft[r];
    if (d.lockCritical || !sameMatrix(d.matrix, roleDefaultMatrix(r))) out[r] = { matrix: cleanMatrix(d.matrix), lockCritical: d.lockCritical };
  }
  return out;
}

const sameDraft = (a: Draft, b: Draft) => roles.every(r => a[r].lockCritical === b[r].lockCritical && sameMatrix(a[r].matrix, b[r].matrix));

export function AlertPolicyPage() {
  const { can } = useMyPermissions();
  const { data: session } = useSession();
  const { data: companies, isLoading } = useCollection('companies');
  const { data: policies, isLoading: loadingPolicies } = useCollection('alertPolicies');
  const own = session?.user.companyId ?? null;
  const [picked, setPicked] = useState('');
  const companyId = own ?? picked;

  if (!can('alerts.policy')) return <Missing title="Sem permissão para esta tela" description="Só o administrador da empresa define os padrões de aviso." base="/preferencias/avisos" label="Meus avisos" />;
  if (isLoading || loadingPolicies) return <Loading />;

  const company = companies.find(c => c.id === companyId) ?? null;
  const policy = policies.find(p => p.id === companyId) ?? null;

  return (
    <div className="ad-page av-page">
      <PageHeader title="Padrões de aviso" description="O que cada perfil de acesso recebe ao entrar, e o que ninguém pode desligar."
        actions={<Button to="/preferencias/avisos" icon="bell">Meus avisos</Button>} />
      <Info>Cada usuário ajusta o próprio em <strong>Minha conta › Avisos e alertas</strong>, menos o que estiver bloqueado aqui. Mudar o padrão vale para quem ainda não personalizou; o bloqueio vale para todos do perfil.</Info>
      {!own && (
        <Card className="av-card">
          <div className="form-grid ad-form-grid av-company">
            <SelectField label="Empresa" name="companyId" value={picked} onChange={e => setPicked(e.target.value)}
              options={[{ value: '', label: 'Escolha a empresa' }, ...companies.map(c => ({ value: c.id, label: c.name }))]}
              help="Você atende várias empresas. Os padrões valem para os usuários da empresa escolhida." />
          </div>
        </Card>
      )}
      {company
        ? <PolicyEditor key={company.id} companyId={company.id} companyName={company.name} policy={policy} />
        : <Card className="av-card"><EmptyState title="Escolha uma empresa" description="Os padrões de aviso são definidos por empresa." /></Card>}
    </div>
  );
}

function PolicyEditor({ companyId, companyName, policy }: { companyId: string; companyName: string; policy: AlertPolicy | null }) {
  const mobile = useIsMobile();
  const { toast, confirm } = useFeedback();
  const actions = useCollectionActions('alertPolicies');
  const { data: companies } = useCollection('companies');
  const channels = useChannelsFor(companies.find(c => c.id === companyId));
  const [saved, setSaved] = useState<Draft>(() => toDraft(policy));
  const [draft, setDraft] = useState<Draft>(saved);
  const [role, setRole] = useState<Role>('operator');
  const dirty = !sameDraft(draft, saved);
  const current = draft[role];
  const isDefault = !current.lockCritical && sameMatrix(current.matrix, roleDefaultMatrix(role));

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const setRoleDraft = (patch: Partial<RoleDraft>) => setDraft(d => ({ ...d, [role]: { ...d[role], ...patch } }));

  async function submit() {
    const next = toRoles(draft);
    try {
      if (policy) await actions.update(companyId, { roles: next });
      else await actions.create({ id: companyId, roles: next });
      setSaved(draft);
      toast(`Padrões de aviso de ${companyName} salvos.`, 'success');
    } catch {
      toast('Não foi possível salvar. Tente novamente.', 'danger');
    }
  }

  const resetRole = () => confirm({
    title: `Voltar ${rolePresets[role].label} ao padrão do sistema?`,
    body: 'A matriz volta ao padrão sugerido pela NUVMI e o bloqueio das críticas é desligado. Nada muda até você salvar.',
    label: 'Voltar ao padrão',
    onConfirm: () => setRoleDraft({ matrix: cleanMatrix(roleDefaultMatrix(role)), lockCritical: false })
  });

  const roleBadge = (r: Role) => draft[r].lockCritical
    ? <Badge tone="warning">Críticas bloqueadas</Badge>
    : sameMatrix(draft[r].matrix, roleDefaultMatrix(r)) ? <Badge>Padrão do sistema</Badge> : <Badge tone="info">Personalizado</Badge>;

  return <>
    <div className="av-policy">
      {mobile ? (
        <Card className="av-card">
          <SelectField label="Perfil de acesso" name="role" value={role} onChange={e => setRole(e.target.value as Role)} options={roleOptions} />
        </Card>
      ) : (
        <nav className="av-roles" aria-label="Perfis de acesso">
          {roles.map(r => (
            <button key={r} type="button" className={cx('av-role', r === role && 'active')} aria-current={r === role ? 'true' : undefined} onClick={() => setRole(r)}>
              <span className="av-role-icon"><Icon name={rolePresets[r].icon} size={17} /></span>
              <span className="av-role-text"><strong>{rolePresets[r].label}</strong>{roleBadge(r)}</span>
            </button>
          ))}
        </nav>
      )}

      <Card className="av-card av-policy-card" title={`${rolePresets[role].label} · ${companyName}`}
        action={<Button variant="ghost" icon="refresh" onClick={resetRole} disabled={isDefault}>Voltar ao padrão</Button>}>
        <p className="av-text">{rolePresets[role].description}</p>
        <label className={cx('av-switch', 'av-lock-switch', current.lockCritical && 'is-on')}>
          <span><strong><Icon name="lock" size={15} />Bloquear: não deixar desligar as críticas (operação 24 h)</strong>
            <small>Ocorrências críticas na tela e com som ficam sempre ligadas para quem tem este perfil, mesmo com o "Não perturbe".</small></span>
          <input type="checkbox" role="switch" className="switch" checked={current.lockCritical} onChange={e => setRoleDraft({ lockCritical: e.target.checked })} />
        </label>
        <AlertMatrix value={current.matrix} channels={channels} mobile={mobile} caption={`Padrão de aviso do perfil ${rolePresets[role].label}`}
          locked={(k, c) => current.lockCritical && k === 'critical' && LOCKED_CHANNELS.includes(c)}
          lockText="Travado pelo bloqueio das críticas"
          onChange={(k, c, on) => setRoleDraft({ matrix: setCell(current.matrix, k, c, on) })} />
      </Card>
    </div>

    <div className={cx('av-savebar', dirty && 'is-dirty')} role="region" aria-label="Salvar padrões">
      <span className="av-savebar-text" aria-live="polite">
        {dirty ? <><Icon name="alert" size={15} />Você tem alterações não salvas.</> : <><Icon name="checkCircle" size={15} />Tudo salvo.{isDemo() ? ' Nesta demonstração, fica neste navegador.' : ''}</>}
      </span>
      <span className="av-savebar-actions">
        {dirty && <Button variant="ghost" onClick={() => setDraft(saved)}>Descartar</Button>}
        <Button variant="primary" icon="save" disabled={!dirty || actions.isSaving} onClick={submit}>{actions.isSaving ? 'Salvando…' : 'Salvar padrões'}</Button>
      </span>
    </div>
  </>;
}
