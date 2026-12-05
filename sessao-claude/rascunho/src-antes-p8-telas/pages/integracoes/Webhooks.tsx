// Webhooks da empresa (/integracoes/webhooks): avisam outro sistema quando algo acontece no NUVMI.
// Lista com eventos, destino, estado e último envio; ligar e desligar; aviso dos pausados por falhas.
import { useState } from 'react';
import { Link } from 'react-router';
import { useCollection, useIntegrationActions } from '../../api/hooks';
import type { Company, CompanyWebhook } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { brDateTime } from '../../lib/dates';
import { MAX_FAILURES, hookEventLabel, hookPresets, hookStatus, hookStatusLabels, isSuccess } from '../../lib/integrations';
import { IntegrationTabs, IntegrationsNoAccess, useIntegrationCompany } from './Central';

export const hookStatusTone = { on: 'success', error: 'danger', paused: 'warning', off: 'neutral' } as const;
export function HookStatusBadge({ hook }: { hook: Pick<CompanyWebhook, 'active' | 'pausedByFailure' | 'failures' | 'lastStatus'> }) {
  const s = hookStatus(hook);
  return <Badge tone={hookStatusTone[s]}>{hookStatusLabels[s]}</Badge>;
}

/** "erp.exemplo.test" a partir do endereço. */
export const hostOf = (url: string) => { try { return new URL(url).host; } catch { return url; } };

/** Código da resposta: "200", "503" ou "sem resposta". */
export function StatusCode({ status }: { status: number | null }) {
  if (status == null) return <Badge tone="danger">sem resposta</Badge>;
  return <Badge tone={isSuccess(status) ? 'success' : 'danger'}>{status}</Badge>;
}

export function WebhooksPage() {
  const { can } = useMyPermissions();
  const scope = useIntegrationCompany();
  if (!can('integrations.view')) return <IntegrationsNoAccess title="Webhooks" />;
  if (scope.loading) return <Loading />;
  const add = can('integrations.edit') && scope.company
    ? <Button variant="primary" icon="plus" to={`/integracoes/webhooks/novo${scope.qs}`}>Novo webhook</Button> : undefined;
  return (
    <div className="section-stack ig-page">
      <PageHeader title="Webhooks" description="Avisam outro sistema (n8n, ERP, portaria) quando algo acontece no NUVMI." actions={add} />
      <div className="ig-bar"><IntegrationTabs active="webhooks" qs={scope.qs} />{scope.picker}</div>
      {scope.company ? <List company={scope.company} />
        : <Card><EmptyState title="Nenhuma empresa" description="Sua conta não está ligada a uma empresa." /></Card>}
    </div>
  );
}

function List({ company }: { company: Company }) {
  const { can } = useMyPermissions();
  const { toast } = useFeedback();
  const actions = useIntegrationActions();
  const { data, isLoading } = useCollection('companyWebhooks');
  const [busy, setBusy] = useState<string | null>(null);
  const hooks = data.filter(h => h.companyId === company.id);
  const edit = can('integrations.edit');
  if (isLoading) return <Loading />;

  const toggle = async (h: CompanyWebhook, active: boolean) => {
    setBusy(h.id);
    try {
      await actions.updateWebhook(h.id, { active });
      toast(active ? (h.pausedByFailure ? `Webhook “${h.name}” retomado. A contagem de falhas voltou a zero.` : `Webhook “${h.name}” ligado.`) : `Webhook “${h.name}” desligado.`, 'success');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível mudar o webhook.', 'danger'); }
    finally { setBusy(null); }
  };

  const paused = hooks.filter(h => h.pausedByFailure);
  const detail = (h: CompanyWebhook) => `/integracoes/webhooks/${encodeURIComponent(h.id)}`;

  if (!hooks.length) return (
    <Card>
      <EmptyState title="Nenhum webhook" description={`${company.name} ainda não avisa nenhum sistema. Comece pelo modelo “n8n da NUVMI” ou “Genérico (JSON)”.`}
        action={edit ? <Button variant="primary" icon="plus" to={`/integracoes/webhooks/novo${company ? `?empresa=${encodeURIComponent(company.id)}` : ''}`}>Novo webhook</Button> : undefined} />
    </Card>
  );

  return <>
    {paused.map(h => (
      <div key={h.id} className="callout callout-warning ig-callout">
        <Icon name="pause" size={18} />
        <p><strong>“{h.name}” está pausado.</strong> Falhou {MAX_FAILURES} vezes seguidas{h.lastDeliveryAt ? ` (último envio em ${brDateTime(h.lastDeliveryAt)})` : ''}. Os eventos deste período não foram enviados. Confira o endereço e retome.</p>
        <Button to={detail(h)}>Ver envios</Button>
      </div>
    ))}
    <Card className="ad-table-card ig-table-card" title={`${hooks.length} ${hooks.length === 1 ? 'webhook' : 'webhooks'}`}>
      <DataTable className="ig-hooks-table" headers={['Nome', 'Eventos', 'Destino', 'Estado', 'Último envio', 'Ligado']} rowKeys={hooks.map(h => h.id)}
        rows={hooks.map(h => [
          <Link className="ig-name" to={detail(h)}><strong>{h.name}</strong><small>{h.preset ? hookPresets[h.preset].label : 'Sem modelo pronto'} · {h.format === 'template' ? 'modelo próprio' : 'Padrão NUVMI (v1)'}</small></Link>,
          <span className="ig-events">{h.events.map(e => <Badge key={e} tone="info">{hookEventLabel(e)}</Badge>)}</span>,
          <span className="ig-dest"><span className="ig-method">{h.method}</span><span className="ig-mono">{hostOf(h.url)}</span></span>,
          <HookStatusBadge hook={h} />,
          h.lastDeliveryAt ? <span className="ig-last"><span>{brDateTime(h.lastDeliveryAt)}</span><StatusCode status={h.lastStatus} /></span> : <span className="muted">Nunca enviou</span>,
          h.pausedByFailure
            ? (edit ? <Button className="btn-sm" icon="play" disabled={busy === h.id} onClick={() => toggle(h, true)}>Retomar</Button> : <span className="muted">Pausado</span>)
            : <label className="ig-switch"><input type="checkbox" className="switch" checked={h.active} disabled={!edit || busy === h.id}
              aria-label={`${h.active ? 'Desligar' : 'Ligar'} ${h.name}`} onChange={e => toggle(h, e.target.checked)} /><span>{h.active ? 'Sim' : 'Não'}</span></label>
        ])} />
    </Card>
    <p className="muted small ig-foot">Cada envio leva a assinatura X-Nuvmi-Signature. Envios ficam guardados por 30 dias em cada webhook.</p>
  </>;
}
