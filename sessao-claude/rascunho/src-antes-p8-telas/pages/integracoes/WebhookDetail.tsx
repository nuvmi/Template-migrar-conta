// Detalhe do webhook (/integracoes/webhooks/:id): resumo, editar, novo segredo, apagar, ligar/desligar/retomar
// e "Últimos envios" (30 dias) com corpo enviado, assinatura, resposta e "Reenviar".
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { useCollection, useIntegrationActions } from '../../api/hooks';
import type { CompanyWebhook, HookDelivery, HookEvent, WatchCategory } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, SelectField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { brClock, brDateTime } from '../../lib/dates';
import { DELIVERY_DAYS, MAX_FAILURES, hookEventLabel, hookPresets, isSuccess } from '../../lib/integrations';
import { watchCategories } from '../../lib/watchlists';
import { BackLink, isDemo } from '../administracao/shared';
import { IntegrationsNoAccess, useShowOnce } from './Central';
import { HookStatusBadge, StatusCode } from './Webhooks';
import { SampleResult, WebhookEditor } from './WebhookForm';

const kindLabels: Record<HookDelivery['kind'], string> = { event: 'Evento', test: 'Exemplo', resend: 'Reenvio' };

export function WebhookDetailPage() {
  const { id = '' } = useParams();
  const { can } = useMyPermissions();
  const { data: hooks, isLoading } = useCollection('companyWebhooks');
  const { data: companies } = useCollection('companies');
  if (!can('integrations.view')) return <IntegrationsNoAccess title="Webhook" />;
  if (isLoading) return <Loading />;
  const hook = hooks.find(h => h.id === id);
  if (!hook) return (
    <div className="section-stack ig-page">
      <BackLink to="/integracoes/webhooks" label="Webhooks" />
      <PageHeader title="Webhook não encontrado" />
      <Card><EmptyState title="Webhook não encontrado" description="Ele pode ter sido apagado, ou é de uma empresa que você não acessa." /></Card>
    </div>
  );
  const company = companies.find(c => c.id === hook.companyId) ?? null;
  return <Detail key={hook.id} hook={hook} companyName={company?.name ?? ''} />;
}

function Detail({ hook, companyName }: { hook: CompanyWebhook; companyName: string }) {
  const { can, tier } = useMyPermissions();
  const { toast, confirm, openModal, closeModal } = useFeedback();
  const showOnce = useShowOnce();
  const navigate = useNavigate();
  const actions = useIntegrationActions();
  const editing = useQueryParam('editar') === '1';
  const setQuery = useSetQuery();
  const { data: companies } = useCollection('companies');
  const deliveries = useCollection('hookDeliveries').data.filter(d => d.webhookId === hook.id);
  const entries = useCollection('watchEntries').data;
  const cameras = useVisibleCameras().data;
  const [busy, setBusy] = useState(false);
  const [sampleEvent, setSampleEvent] = useState<HookEvent>(hook.events[0]);
  const [sample, setSample] = useState<HookDelivery | null>(null);
  const [sending, setSending] = useState(false);
  const sendSample = async () => {
    setSending(true); setSample(null);
    try { setSample(await actions.sendSample({ webhookId: hook.id, event: hook.events.includes(sampleEvent) ? sampleEvent : hook.events[0] })); }
    catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível enviar o exemplo.', 'danger'); }
    finally { setSending(false); }
  };
  const edit = can('integrations.edit');
  const company = companies.find(c => c.id === hook.companyId) ?? null;
  const qs = tier === 'plataforma' || tier === 'revenda' ? `?empresa=${encodeURIComponent(hook.companyId)}` : '';
  const list = `/integracoes/webhooks${qs}`;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast(ok, 'success'); }
    catch (err) { toast(err instanceof Error ? err.message : 'Não deu certo. Tente de novo.', 'danger'); }
    finally { setBusy(false); }
  };

  const toggle = (active: boolean) => run(() => actions.updateWebhook(hook.id, { active }),
    active ? (hook.pausedByFailure ? 'Webhook retomado. A contagem de falhas voltou a zero.' : 'Webhook ligado.') : 'Webhook desligado.');

  const newSecret = () => confirm({
    title: 'Gerar novo segredo?', label: 'Gerar novo segredo',
    body: 'O segredo atual deixa de valer agora. O outro sistema precisa receber o novo para conferir a assinatura.',
    onConfirm: async () => {
      try {
        const { secret } = await actions.newSecret(hook.id);
        showOnce({ title: 'Novo segredo', label: 'Segredo da assinatura', value: secret, help: 'Troque o segredo no outro sistema agora: a assinatura antiga deixou de valer.' });
      } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível gerar o segredo.', 'danger'); }
    }
  });

  const remove = () => confirm({
    title: 'Apagar webhook?', label: 'Apagar', danger: true,
    body: `“${hook.name}” para de avisar o outro sistema e o histórico de envios é apagado. Isso entra no Registro de atividades.`,
    onConfirm: async () => {
      try { await actions.removeWebhook(hook.id); toast(`Webhook “${hook.name}” apagado.`, 'success'); navigate(list); }
      catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível apagar.', 'danger'); }
    }
  });

  const resend = async (d: HookDelivery) => {
    try {
      const r = await actions.resend(d.id);
      toast(isSuccess(r.status) ? `Reenviado: resposta ${r.status}.` : `Reenviado, mas o destino respondeu ${r.status ?? 'nada'}.`, isSuccess(r.status) ? 'success' : 'warning');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível reenviar.', 'danger'); }
  };

  const openDelivery = (d: HookDelivery) => openModal({
    title: `${hookEventLabel(d.event)} · tentativa ${d.attempt}`, wide: true,
    body: <DeliveryView d={d} />,
    footer: <>
      <Button onClick={closeModal}>Fechar</Button>
      {edit && d.kind !== 'test' && <Button variant="primary" icon="refresh" onClick={() => { closeModal(); void resend(d); }}>Reenviar</Button>}
    </>
  });

  const simulate = (n: number) => actions.simulateEvents && run(() => actions.simulateEvents!(hook.id, n),
    n === 1 ? 'Evento simulado enviado.' : `${n} eventos simulados enviados.`);

  if (editing && edit && company) return (
    <div className="section-stack ig-page">
      <BackLink to={`/integracoes/webhooks/${encodeURIComponent(hook.id)}`} label={hook.name} />
      <PageHeader title="Editar webhook" description={`${hook.name} · ${companyName}`} />
      <WebhookEditor company={company} initial={hook} onCancel={() => setQuery({ editar: null })} onSaved={() => setQuery({ editar: null })} />
    </div>
  );

  const f = hook.filters;
  const filterText = [
    f.cameraIds.length ? `${f.cameraIds.length} ${f.cameraIds.length === 1 ? 'câmera' : 'câmeras'} (${f.cameraIds.map(id => cameras.find(c => c.id === id)?.name ?? id).slice(0, 3).join(', ')}${f.cameraIds.length > 3 ? '…' : ''})` : null,
    f.pointIds.length ? `${f.pointIds.length} ${f.pointIds.length === 1 ? 'ponto' : 'pontos'}` : null,
    f.listIds.length ? `Listas: ${f.listIds.map(id => entries.find(e => e.id === id)?.number ?? id).join(', ')}` : null,
    f.categories.length ? `Categoria: ${f.categories.map(c => watchCategories[c as WatchCategory]?.label ?? c).join(', ')}` : null
  ].filter(Boolean).join(' · ') || 'Qualquer câmera, lista e categoria';

  // "Reenviar" só no envio mais novo de cada evento (as tentativas anteriores ficam só para consulta).
  const latest = new Set<string>();
  const seen = new Set<string>();
  for (const d of deliveries) if (!seen.has(d.eventId)) { seen.add(d.eventId); latest.add(d.id); }
  const failed = deliveries.filter(d => d.kind !== 'test' && !isSuccess(d.status)).length;

  return (
    <div className="section-stack ig-page">
      <BackLink to={list} label="Webhooks" />
      <PageHeader title={hook.name} description={`${companyName} · criado por ${hook.createdByName} em ${brDateTime(hook.createdAt)}`}
        actions={edit ? <>
          {hook.pausedByFailure
            ? <Button variant="primary" icon="play" disabled={busy} onClick={() => toggle(true)}>Retomar</Button>
            : <Button icon={hook.active ? 'pause' : 'play'} disabled={busy} onClick={() => toggle(!hook.active)}>{hook.active ? 'Desligar' : 'Ligar'}</Button>}
          <Button icon="edit" onClick={() => setQuery({ editar: '1' })}>Editar</Button>
          <Button variant="danger" icon="trash" onClick={remove}>Apagar</Button>
        </> : undefined} />

      {hook.pausedByFailure && (
        <div className="callout callout-warning ig-callout" role="alert">
          <Icon name="pause" size={18} />
          <p><strong>Pausado por falhas.</strong> O destino falhou {MAX_FAILURES} vezes seguidas{hook.lastDeliveryAt ? ` (último envio em ${brDateTime(hook.lastDeliveryAt)})` : ''}. O administrador foi avisado no sino e por e-mail. Os eventos deste período não foram enviados. Confira o endereço e clique em “Retomar”.</p>
          {edit && <Button variant="primary" icon="play" disabled={busy} onClick={() => toggle(true)}>Retomar</Button>}
        </div>
      )}

      <div className="ig-detail-grid">
        <Card title="Resumo" action={<HookStatusBadge hook={hook} />}>
          <dl className="ig-facts">
            <div><dt>Eventos</dt><dd className="ig-events">{hook.events.map(e => <Badge key={e} tone="info">{hookEventLabel(e)}</Badge>)}</dd></div>
            <div><dt>Destino</dt><dd><span className="ig-method">{hook.method}</span> <span className="ig-mono ig-break">{hook.url}</span></dd></div>
            <div><dt>Só quando</dt><dd>{filterText}</dd></div>
            <div><dt>Formato</dt><dd>{hook.format === 'template' ? 'Modelo próprio' : 'Padrão NUVMI (v1)'}{hook.preset ? ` · modelo pronto ${hookPresets[hook.preset].label}` : ''}</dd></div>
            <div><dt>Imagens</dt><dd>{hook.imagesAsLinks ? 'Link temporário (24 h)' : 'Não envia imagem'}</dd></div>
            <div><dt>Dados de rosto</dt><dd>{hook.includeFaces ? <Badge tone="warning">Incluídos (LGPD)</Badge> : 'Não envia'}</dd></div>
            <div><dt>Cabeçalhos extras</dt><dd>{hook.headers.length ? hook.headers.map(h => <span key={h.name} className="ig-mono ig-header-chip">{h.name}: •••• {h.valueEnd}</span>) : 'Nenhum'}</dd></div>
            <div><dt>Segredo</dt><dd><span className="ig-mono">whsec_•••• {hook.secretEnd}</span>{edit && <Button className="btn-sm ig-inline-btn" icon="key" onClick={newSecret}>Gerar novo segredo</Button>}</dd></div>
          </dl>
        </Card>
        <Card title="Entrega" className="ig-delivery-card">
          <dl className="ig-facts ig-facts-tight">
            <div><dt>Último envio</dt><dd>{hook.lastDeliveryAt ? <>{brDateTime(hook.lastDeliveryAt)} <StatusCode status={hook.lastStatus} /></> : 'Nunca enviou'}</dd></div>
            <div><dt>Falhas seguidas</dt><dd>{hook.failures} de {MAX_FAILURES}</dd></div>
            <div><dt>Envios com erro</dt><dd>{failed} nos últimos {DELIVERY_DAYS} dias</dd></div>
          </dl>
          <p className="muted small">Espera até 10 s; 2xx é sucesso. Se falhar, tenta de novo em 1 min, 5 min, 30 min e 2 h. Com {MAX_FAILURES} falhas seguidas, pausa sozinho.</p>
          {edit && <div className="ig-quick-sample">
            <SelectField id="wh-detail-sample" label="Evento do exemplo" value={sampleEvent} onChange={e => { setSampleEvent(e.target.value as HookEvent); setSample(null); }}
              options={hook.events.map(e => ({ value: e, label: hookEventLabel(e) }))} />
            <Button variant="primary" icon="send" disabled={sending} onClick={sendSample}>{sending ? 'Enviando…' : 'Enviar exemplo'}</Button>
          </div>}
          {sample && <SampleResult d={sample} />}
        </Card>
      </div>

      <Card title="Últimos envios" className="ad-table-card ig-table-card" action={<small className="muted">Guardados por {DELIVERY_DAYS} dias</small>}>
        <DataTable className="ig-deliveries" empty="Nenhum envio ainda. Use “Enviar exemplo” no editar para testar."
          headers={['Quando', 'Evento', 'Tentativa', 'Tipo', 'Resposta', 'Tempo', 'Próxima tentativa', '']} rowKeys={deliveries.map(d => d.id)}
          rows={deliveries.map(d => [
            <button type="button" className="ig-link-btn" onClick={() => openDelivery(d)}>{brDateTime(d.at)}</button>,
            hookEventLabel(d.event),
            `${d.attempt}ª`,
            <Badge tone={d.kind === 'event' ? 'neutral' : 'info'}>{kindLabels[d.kind]}</Badge>,
            <StatusCode status={d.status} />,
            d.ms != null ? `${d.ms} ms` : '—',
            d.nextRetryAt ? brClock(d.nextRetryAt) : '—',
            <span className="ig-row-actions">
              <Button className="btn-sm" variant="ghost" icon="eye" onClick={() => openDelivery(d)}>Ver</Button>
              {edit && !isSuccess(d.status) && d.kind !== 'test' && latest.has(d.id) && <Button className="btn-sm" icon="refresh" onClick={() => { void resend(d); }}>Reenviar</Button>}
            </span>
          ])} />
        {isDemo() && edit && actions.simulateEvents && (
          <div className="ig-demo">
            <span><Icon name="info" size={14} />Demonstração:</span>
            <Button className="btn-sm" variant="ghost" disabled={busy || !hook.active} onClick={() => simulate(1)}>Simular evento</Button>
            <Button className="btn-sm" variant="ghost" disabled={busy || !hook.active} onClick={() => simulate(MAX_FAILURES)}>Simular {MAX_FAILURES} falhas</Button>
            <small className="muted">Só falha se o destino estiver fora do ar (na demonstração: endereço com “falha” ou “erro”).</small>
          </div>
        )}
      </Card>
    </div>
  );
}

/** Um envio aberto: corpo enviado, assinatura e resposta. */
function DeliveryView({ d }: { d: HookDelivery }) {
  return (
    <div className="ig-delivery section-stack">
      <dl className="ig-facts ig-facts-tight">
        <div><dt>Quando</dt><dd>{brDateTime(d.at)}</dd></div>
        <div><dt>Tipo</dt><dd>{kindLabels[d.kind]} · {d.attempt}ª tentativa</dd></div>
        <div><dt>Resposta</dt><dd><StatusCode status={d.status} />{d.ms != null ? ` em ${d.ms} ms` : ''}{d.error ? ` · ${d.error}` : ''}</dd></div>
        <div><dt>Próxima tentativa</dt><dd>{d.nextRetryAt ? brDateTime(d.nextRetryAt) : 'Não tenta mais'}</dd></div>
        <div><dt>X-Nuvmi-Event-Id</dt><dd className="ig-mono ig-break">{d.eventId}</dd></div>
        <div><dt>X-Nuvmi-Signature</dt><dd className="ig-mono ig-break">{d.signature}</dd></div>
      </dl>
      <div><span className="field-label">Corpo enviado</span><pre className="ig-code">{d.body}</pre></div>
      <div><span className="field-label">Corpo da resposta</span><pre className="ig-code ig-code-sm">{d.response ?? '(sem resposta)'}</pre></div>
    </div>
  );
}
