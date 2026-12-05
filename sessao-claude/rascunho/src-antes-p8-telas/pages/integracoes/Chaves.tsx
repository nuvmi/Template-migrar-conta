// Chaves de API (/integracoes/chaves): deixam outro sistema consultar o NUVMI.
// A chave inteira aparece uma vez (ao criar ou renovar); depois só o começo e o fim. Revogar e renovar com confirmação.
import { useState, type FormEvent, type ReactNode } from 'react';
import { useCollection, useIntegrationActions } from '../../api/hooks';
import type { ApiKey, ApiScope, Company } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, SelectField, TextField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { cx } from '../../lib/core';
import { brDateTime, nowIso } from '../../lib/dates';
import { apiKeyProblem, apiScopeKeys, apiScopes, keyStatus, keyStatusLabels, keyText, keyValidityOptions } from '../../lib/integrations';
import { isDemo } from '../administracao/shared';
import { IntegrationTabs, IntegrationsNoAccess, keyExpiresSoon, useIntegrationCompany, useShowOnce } from './Central';

const statusTone = { active: 'success', expired: 'warning', revoked: 'neutral' } as const;
const daysOf = (v: string) => (v === 'never' ? null : Number(v));

export function ApiKeysPage() {
  const { can } = useMyPermissions();
  const scope = useIntegrationCompany();
  if (!can('integrations.view')) return <IntegrationsNoAccess title="Chaves de API" />;
  if (scope.loading) return <Loading />;
  if (!scope.company) return (
    <div className="section-stack ig-page">
      <PageHeader title="Chaves de API" description="Deixam outro sistema consultar o NUVMI." />
      <Card><EmptyState title="Nenhuma empresa" description="Sua conta não está ligada a uma empresa." /></Card>
    </div>
  );
  return <Keys key={scope.company.id} company={scope.company} bar={<div className="ig-bar"><IntegrationTabs active="chaves" qs={scope.qs} />{scope.picker}</div>} />;
}

function Keys({ company, bar }: { company: Company; bar: ReactNode }) {
  const { can } = useMyPermissions();
  const { toast, confirm, openModal, closeModal } = useFeedback();
  const showOnce = useShowOnce();
  const actions = useIntegrationActions();
  const { data, isLoading } = useCollection('apiKeys');
  const keys = data.filter(k => k.companyId === company.id);
  const edit = can('integrations.edit');
  const now = nowIso();

  const showToken = (key: ApiKey, token: string, renewed: boolean) => showOnce({
    title: renewed ? 'Chave renovada' : 'Chave criada', label: `Chave “${key.name}”`, value: token,
    help: renewed ? 'A chave anterior deixou de valer agora. Troque no outro sistema.' : 'Use no cabeçalho Authorization: Bearer <chave>.'
  });

  const openNew = () => openModal({
    title: 'Nova chave de API',
    body: <NewKeyForm onCancel={closeModal} onSubmit={async input => {
      const { key, token } = await actions.createKey({ companyId: company.id, ...input });
      toast(`Chave “${key.name}” criada.`, 'success');
      showToken(key, token, false);
    }} />
  });

  const revoke = (k: ApiKey) => confirm({
    title: 'Revogar chave?', label: 'Revogar', danger: true,
    body: `O sistema que usa “${k.name}” deixa de conseguir consultar o NUVMI na hora. Não dá para desfazer; para voltar, crie ou renove a chave.`,
    onConfirm: async () => {
      try { await actions.revokeKey(k.id); toast(`Chave “${k.name}” revogada.`, 'success'); }
      catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível revogar.', 'danger'); }
    }
  });

  const renew = (k: ApiKey) => openModal({
    title: `Renovar “${k.name}”`,
    body: <RenewForm keyItem={k} onCancel={closeModal} onSubmit={async days => {
      const { key, token } = await actions.renewKey(k.id, days);
      toast(`Chave “${key.name}” renovada.`, 'success');
      showToken(key, token, true);
    }} />
  });

  const simulate = async (k: ApiKey) => {
    try { await actions.simulateKeyCall!(k.id); toast(`Chamada simulada registrada como “Integração: ${k.name}”.`, 'success'); }
    catch (err) { toast(err instanceof Error ? err.message : 'Chamada recusada.', 'warning'); }
  };

  return <div className="section-stack ig-page">
    <PageHeader title="Chaves de API" description="Deixam outro sistema consultar o NUVMI. A chave aparece inteira uma vez só."
      actions={edit ? <Button variant="primary" icon="plus" onClick={openNew}>Nova chave</Button> : undefined} />
    {bar}
    {isLoading ? <Loading /> : <>
    <div className="callout callout-info ig-callout-plain"><Icon name="activity" size={18} />
      <p>Toda chamada com a chave entra no Registro de atividades como <strong>Integração: &lt;nome da chave&gt;</strong>. Dê nomes que digam quem usa.</p>
    </div>
    {keys.length ? (
      <Card className="ad-table-card ig-table-card" title={`${keys.length} ${keys.length === 1 ? 'chave' : 'chaves'}`}>
        <DataTable className="ig-keys-table" headers={['Nome', 'Chave', 'O que pode', 'Estado e validade', 'Último uso', '']} rowKeys={keys.map(k => k.id)}
          rows={keys.map(k => {
            const st = keyStatus(k, now), soon = keyExpiresSoon(k, now);
            return [
              <span className="ig-name"><strong>{k.name}</strong><small>Criada por {k.createdByName} em {brDateTime(k.createdAt).slice(0, 10)}</small></span>,
              <span className="ig-mono ig-break">{keyText(k)}</span>,
              <span className="ig-events">{k.scopes.map(s => <Badge key={s} tone="info">{apiScopes[s].label}</Badge>)}</span>,
              <span className="ig-name">
                <span><Badge tone={soon ? 'warning' : statusTone[st]}>{soon ? 'Vencendo' : keyStatusLabels[st]}</Badge></span>
                {k.revokedAt ? <small>Revogada em {brDateTime(k.revokedAt).slice(0, 10)}</small>
                  : k.expiresAt ? <small className={cx(soon && 'ig-warn-text')}>{st === 'expired' ? 'Venceu' : 'Vence'} em {brDateTime(k.expiresAt).slice(0, 10)}</small>
                    : <small className="ig-warn-text">Sem validade</small>}
              </span>,
              k.lastUse ? <span className="ig-name"><span>{brDateTime(k.lastUse.at)}</span><small className="ig-mono">IP {k.lastUse.ip}</small></span> : <span className="muted">Nunca usada</span>,
              <span className="ig-row-actions ig-row-actions-wrap">
                {edit && <Button className="btn-sm" icon="refresh" onClick={() => renew(k)}>Renovar</Button>}
                {edit && st === 'active' && <Button className="btn-sm" variant="danger" onClick={() => revoke(k)}>Revogar</Button>}
                {isDemo() && edit && st === 'active' && actions.simulateKeyCall && <Button className="btn-sm" variant="ghost" onClick={() => { void simulate(k); }}>Simular chamada</Button>}
              </span>
            ];
          })} />
      </Card>
    ) : (
      <Card>
        <EmptyState title="Nenhuma chave" description={`${company.name} ainda não deixa nenhum sistema consultar o NUVMI.`}
          action={edit ? <Button variant="primary" icon="plus" onClick={openNew}>Nova chave</Button> : undefined} />
      </Card>
    )}
    {!edit && <p className="muted small">Só quem pode configurar integrações cria, renova ou revoga chaves.</p>}
    </>}
  </div>;
}

function ValidityField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return <>
    <SelectField id={id} label="Validade" value={value} onChange={e => onChange(e.target.value)} options={keyValidityOptions} />
    {value === 'never' && <div className="callout callout-warning ig-callout-plain"><Icon name="alert" size={18} /><p>Chave sem validade fica valendo até alguém revogar. Prefira 90 dias ou 1 ano e renove antes de vencer.</p></div>}
  </>;
}

function NewKeyForm({ onSubmit, onCancel }: { onSubmit: (input: { name: string; scopes: ApiScope[]; days: number | null }) => Promise<void>; onCancel: () => void }) {
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<ApiScope[]>([]);
  const [validity, setValidity] = useState('90');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = apiKeyProblem({ name, scopes });
    if (problem) { setError(problem[1]); document.getElementById(problem[0])?.focus(); return; }
    setBusy(true);
    try { await onSubmit({ name: name.trim(), scopes, days: daysOf(validity) }); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível criar a chave.'); setBusy(false); }
  };
  return (
    <form className="ig-modal-form section-stack" onSubmit={submit} noValidate>
      <TextField id="ak-name" label="Nome" value={name} maxLength={60} placeholder="Ex.: Portaria remota" onChange={e => { setName(e.target.value); setError(null); }}
        help="Aparece no Registro de atividades como “Integração: nome”." />
      <div className="field" id="ak-scopes" tabIndex={-1}>
        <span className="field-label">O que a chave pode fazer</span>
        <div className="ig-scope-list">
          {apiScopeKeys.map(s => (
            <label key={s} className={cx('ig-check', scopes.includes(s) && 'is-on')}>
              <input type="checkbox" checked={scopes.includes(s)} onChange={() => { setScopes(l => (l.includes(s) ? l.filter(x => x !== s) : [...l, s])); setError(null); }} />
              <span><strong>{apiScopes[s].label}</strong><small>{apiScopes[s].help}</small></span>
            </label>
          ))}
        </div>
      </div>
      <ValidityField id="ak-days" value={validity} onChange={setValidity} />
      {error && <div className="callout callout-warning ig-callout-plain" role="alert"><Icon name="alert" size={18} /><p>{error}</p></div>}
      <div className="ig-modal-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" icon="key" disabled={busy}>{busy ? 'Criando…' : 'Criar chave'}</Button>
      </div>
    </form>
  );
}

function RenewForm({ keyItem, onSubmit, onCancel }: { keyItem: ApiKey; onSubmit: (days: number | null) => Promise<void>; onCancel: () => void }) {
  const [validity, setValidity] = useState('90');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await onSubmit(daysOf(validity)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível renovar.'); setBusy(false); }
  };
  return (
    <form className="ig-modal-form section-stack" onSubmit={submit} noValidate>
      <p>Uma chave nova substitui <span className="ig-mono">{keyText(keyItem)}</span>. A atual deixa de valer na hora: troque no outro sistema logo depois.</p>
      <ValidityField id="ak-renew-days" value={validity} onChange={setValidity} />
      {error && <div className="callout callout-warning ig-callout-plain" role="alert"><Icon name="alert" size={18} /><p>{error}</p></div>}
      <div className="ig-modal-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" icon="refresh" disabled={busy}>{busy ? 'Renovando…' : 'Renovar chave'}</Button>
      </div>
    </form>
  );
}
