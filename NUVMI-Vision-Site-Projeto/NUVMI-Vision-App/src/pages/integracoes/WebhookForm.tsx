// Novo webhook (/integracoes/webhooks/novo) e o formulário reaproveitado no detalhe para editar.
// À esquerda o que e para onde enviar; à direita (embaixo no celular) "O que será enviado" e "Enviar exemplo".
// Segredo e valores de cabeçalho são só escrita: o segredo aparece uma vez ao criar; cabeçalhos guardados mostram os 4 últimos.
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useCollection, useIntegrationActions } from '../../api/hooks';
import type { Company, CompanyWebhook, HookDelivery, HookEvent, WebhookInput } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, SelectField, TextField } from '../../components/ui';
import { WherePicker } from '../../components/WherePicker';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { cx } from '../../lib/core';
import { nowIso } from '../../lib/dates';
import {
  IMAGE_LINK_HOURS, MAX_FAILURES, RETRY_MINUTES, TIMEOUT_SECONDS, hookEventInfo, hookEvents, hookPresets, hookProblem, hookUrlProblem, isSuccess,
  nuvmiV1, renderTemplate, sampleData, templateProblem, templateVariables, DEFAULT_TEMPLATE, type HookDraft
} from '../../lib/integrations';
import { targetText, watchCategories, watchCategoryKeys } from '../../lib/watchlists';
import { BackLink } from '../administracao/shared';
import { IntegrationsNoAccess, useIntegrationCompany, useShowOnce } from './Central';
import { StatusCode } from './Webhooks';

type Preset = 'n8n' | 'generic' | null;
interface HeaderRow { name: string; value: string; keep?: boolean; end?: string }
interface FormState {
  preset: Preset; name: string; nameTouched: boolean; events: HookEvent[];
  pointIds: string[]; cameraIds: string[]; listIds: string[]; categories: string[];
  method: 'POST' | 'PUT'; url: string; urlTouched: boolean; headers: HeaderRow[];
  format: 'nuvmi_v1' | 'template'; template: string; imagesAsLinks: boolean; includeFaces: boolean;
}

const n8nUrls = new Set(hookEvents.map(e => hookPresets.n8n.url(e.event)));
const retryText = RETRY_MINUTES.map(m => (m < 60 ? `${m} min` : `${m / 60} h`)).join(', ');

const stateOf = (h: CompanyWebhook | null): FormState => h ? {
  preset: h.preset, name: h.name, nameTouched: true, events: [...h.events], pointIds: [...h.filters.pointIds], cameraIds: [...h.filters.cameraIds],
  listIds: [...h.filters.listIds], categories: [...h.filters.categories], method: h.method, url: h.url, urlTouched: true,
  headers: h.headers.map(x => ({ name: x.name, value: '', keep: true, end: x.valueEnd })), format: h.format, template: h.template ?? DEFAULT_TEMPLATE,
  imagesAsLinks: h.imagesAsLinks, includeFaces: h.includeFaces
} : {
  preset: 'generic', name: '', nameTouched: false, events: [], pointIds: [], cameraIds: [], listIds: [], categories: [], method: 'POST', url: '', urlTouched: false,
  headers: [], format: 'nuvmi_v1', template: DEFAULT_TEMPLATE, imagesAsLinks: true, includeFaces: false
};

const toInput = (f: FormState, companyId: string): WebhookInput => ({
  companyId, name: f.name.trim(), events: f.events, filters: { pointIds: f.pointIds, cameraIds: f.cameraIds, listIds: f.listIds, categories: f.categories },
  method: f.method, url: f.url.trim(), headers: f.headers.filter(h => h.name.trim()).map(h => ({ name: h.name.trim(), value: h.keep ? '' : h.value, keep: h.keep || undefined })),
  format: f.format, template: f.format === 'template' ? f.template : null, preset: f.preset, imagesAsLinks: f.imagesAsLinks, includeFaces: f.includeFaces
});
const toDraft = (f: FormState): HookDraft => ({
  name: f.name, events: f.events, url: f.url, method: f.method, format: f.format, template: f.template, includeFaces: f.includeFaces,
  headers: f.headers.map(h => ({ name: h.name, value: h.value, keep: h.keep }))
});

/* ---------- Página "Novo webhook" ---------- */

export function WebhookFormPage() {
  const { can } = useMyPermissions();
  const scope = useIntegrationCompany();
  const navigate = useNavigate();
  if (!can('integrations.view')) return <IntegrationsNoAccess title="Novo webhook" />;
  if (scope.loading) return <Loading />;
  const back = `/integracoes/webhooks${scope.qs}`;
  if (!can('integrations.edit')) return (
    <div className="section-stack ig-page">
      <BackLink to={back} label="Webhooks" />
      <PageHeader title="Novo webhook" />
      <Card><EmptyState title="Sem permissão" description="Só quem pode configurar integrações cria webhooks." /></Card>
    </div>
  );
  return (
    <div className="section-stack ig-page">
      <BackLink to={back} label="Webhooks" />
      <PageHeader title="Novo webhook" description="Avisa outro sistema (n8n, ERP, central) quando algo acontece no NUVMI." />
      {scope.picker}
      {scope.company
        ? <WebhookEditor key={scope.company.id} company={scope.company} onCancel={() => navigate(back)}
          onSaved={h => navigate(`/integracoes/webhooks/${encodeURIComponent(h.id)}`)} />
        : <Card><EmptyState title="Nenhuma empresa" description="Sua conta não está ligada a uma empresa." /></Card>}
    </div>
  );
}

/* ---------- Formulário (criar e editar) ---------- */

/**
 * Formulário do webhook. Sem `initial` cria (e mostra o segredo uma vez antes de seguir para `onSaved`);
 * com `initial` altera o webhook salvo.
 */
export function WebhookEditor({ company, initial = null, onSaved, onCancel }: {
  company: Company; initial?: CompanyWebhook | null; onSaved: (hook: CompanyWebhook) => void; onCancel: () => void;
}) {
  const { can } = useMyPermissions();
  const { toast } = useFeedback();
  const showOnce = useShowOnce();
  const actions = useIntegrationActions();
  const cameras = useVisibleCameras().data.filter(c => c.companyId === company.id);
  const entries = useCollection('watchEntries').data.filter(e => e.companyId === company.id && e.status !== 'closed');
  const [f, setF] = useState<FormState>(() => stateOf(initial));
  const [at] = useState(() => nowIso());
  const [previewEvent, setPreviewEvent] = useState<HookEvent | ''>('');
  const [sample, setSample] = useState<HookDelivery | null>(null);
  const [sending, setSending] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canFaces = can('integrations.faces') || (!!initial?.includeFaces && f.includeFaces);
  const dirty = JSON.stringify(f) !== JSON.stringify(stateOf(initial));

  const set = (patch: Partial<FormState>) => { setF(s => ({ ...s, ...patch })); setError(null); };

  /** Com o modelo n8n, a URL segue o caminho do primeiro evento (enquanto ninguém digitou outra). */
  const n8nAuto = (s: FormState) => !s.urlTouched || !s.url.trim() || n8nUrls.has(s.url.trim());
  const withPreset = (s: FormState): FormState => {
    if (s.preset !== 'n8n') return s;
    const first = s.events[0];
    const next = { ...s };
    if (first && n8nAuto(s)) next.url = hookPresets.n8n.url(first);
    if (!s.nameTouched && first) next.name = `n8n da NUVMI · ${hookEventInfo(first).label.toLowerCase()}`;
    return next;
  };
  const choosePreset = (preset: 'n8n' | 'generic') => {
    setError(null);
    setF(s => {
      if (preset === 'n8n') {
        const events = s.events.length ? s.events : ['lista.placa.detectada' as HookEvent];
        return withPreset({ ...s, preset, events, format: 'nuvmi_v1', urlTouched: n8nAuto(s) ? false : s.urlTouched });
      }
      return { ...s, preset, url: n8nUrls.has(s.url.trim()) ? '' : s.url, urlTouched: n8nUrls.has(s.url.trim()) ? false : s.urlTouched, name: s.nameTouched ? s.name : '' };
    });
  };
  const toggleEvent = (e: HookEvent) => {
    setError(null);
    setF(s => withPreset({ ...s, events: s.events.includes(e) ? s.events.filter(x => x !== e) : hookEvents.map(x => x.event).filter(x => x === e || s.events.includes(x)) }));
  };

  const urlProblem = f.url.trim() || f.urlTouched ? hookUrlProblem(f.url) : null;
  const tplProblem = f.format === 'template' ? templateProblem(f.template) : null;
  const n8nPaths = [...new Set(f.events.map(e => hookEventInfo(e).n8nPath))];

  // Prévia: o mesmo corpo que o servidor monta (Padrão NUVMI v1 ou modelo próprio com valores escapados).
  const ev: HookEvent = previewEvent && (f.events.includes(previewEvent) || !f.events.length) ? previewEvent : f.events[0] ?? 'lista.placa.detectada';
  const preview = useMemo(() => {
    const data = sampleData(ev, at, f.includeFaces && canFaces);
    if (!f.imagesAsLinks) delete data.imagem;
    if (f.format === 'nuvmi_v1') return { body: nuvmiV1(ev, 'evt_exemplo', at, data, company.id), problem: null };
    if (tplProblem) return { body: null, problem: tplProblem };
    const raw = renderTemplate(f.template, { evento: ev, id: 'evt_exemplo', quando: at, ...data });
    try { return { body: JSON.stringify(JSON.parse(raw), null, 2), problem: null }; } catch { return { body: raw, problem: null }; }
  }, [ev, at, f.includeFaces, f.imagesAsLinks, f.format, f.template, canFaces, tplProblem, company.id]);

  const focus = (id: string) => { const el = document.getElementById(id); el?.focus(); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  const fail = (id: string, message: string) => { setError(message); toast(message, 'warning'); focus(id); };

  const sendSample = async () => {
    if (hookUrlProblem(f.url)) { set({ urlTouched: true }); fail('wh-url', hookUrlProblem(f.url)!); return; }
    if (tplProblem) { fail('wh-template', tplProblem); return; }
    setSending(true); setSample(null);
    try {
      const d = initial && !dirty
        ? await actions.sendSample({ webhookId: initial.id, event: ev })
        : await actions.sendSample({ draft: toInput(f, company.id), event: ev });
      setSample(d);
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível enviar o exemplo.', 'danger'); }
    finally { setSending(false); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = hookProblem(toDraft(f), canFaces);
    if (problem) { if (problem[0] === 'wh-url') set({ urlTouched: true }); fail(problem[0], problem[1]); return; }
    setSaving(true);
    try {
      const input = toInput(f, company.id);
      if (initial) {
        const { companyId: _ignored, ...patch } = input;
        void _ignored;
        const h = await actions.updateWebhook(initial.id, patch);
        toast(`Webhook “${h.name}” salvo.`, 'success');
        onSaved(h);
      } else {
        const { webhook, secret } = await actions.createWebhook(input);
        toast(`Webhook “${webhook.name}” criado e ligado.`, 'success');
        showOnce({
          title: 'Webhook criado', label: 'Segredo da assinatura', value: secret, onClosed: () => onSaved(webhook),
          help: <>Coloque este segredo no outro sistema para conferir o cabeçalho <span className="ig-mono">X-Nuvmi-Signature</span>. Perdeu? No webhook, use “Gerar novo segredo”.</>
        });
      }
    } catch (err) { const m = err instanceof Error ? err.message : 'Não foi possível salvar.'; setError(m); toast(m, 'danger'); }
    finally { setSaving(false); }
  };

  const insertVariable = (v: string) => {
    const el = document.getElementById('wh-template') as HTMLTextAreaElement | null;
    const token = `{{${v}}}`;
    const start = el?.selectionStart ?? f.template.length, end = el?.selectionEnd ?? start;
    const next = f.template.slice(0, start) + token + f.template.slice(end);
    set({ template: next });
    requestAnimationFrame(() => { if (el) { el.focus(); el.setSelectionRange(start + token.length, start + token.length); } });
  };

  const setHeader = (i: number, patch: Partial<HeaderRow>) => set({ headers: f.headers.map((h, j) => (j === i ? { ...h, ...patch } : h)) });
  const toggleList = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter(x => x !== item) : [...list, item]);
  const listEvents = f.events.some(e => e === 'lista.placa.detectada' || e === 'lista.pessoa.detectada');
  const sampleEvents = f.events.length ? f.events : hookEvents.map(x => x.event);

  return (
    <div className="ig-form-layout">
      <form className="ig-form section-stack" onSubmit={submit} noValidate>
        <Section title="Modelo pronto e nome" help="O modelo já preenche o endereço e o formato. Dá para mudar qualquer campo depois.">
          <div className="ig-presets" role="radiogroup" aria-label="Modelo pronto">
            {(['n8n', 'generic'] as const).map(p => (
              <button key={p} type="button" role="radio" aria-checked={f.preset === p} className={cx('ig-preset', f.preset === p && 'is-on')} onClick={() => choosePreset(p)}>
                <Icon name={p === 'n8n' ? 'layers' : 'file'} size={18} />
                <span><strong>{hookPresets[p].label}</strong><small>{hookPresets[p].description}</small></span>
              </button>
            ))}
          </div>
          <TextField id="wh-name" label="Nome do webhook" value={f.name} maxLength={80} placeholder="Ex.: n8n · alertas de placa"
            onChange={e => set({ name: e.target.value, nameTouched: true })} />
        </Section>

        <Section title="Quando enviar" help="Escolha um ou mais eventos.">
          <div id="wh-events" tabIndex={-1} className="ig-events-grid" role="group" aria-label="Eventos">
            {hookEvents.map(x => (
              <label key={x.event} className={cx('ig-check', f.events.includes(x.event) && 'is-on')}>
                <input type="checkbox" checked={f.events.includes(x.event)} onChange={() => toggleEvent(x.event)} />
                <span><strong>{x.label}</strong><small>{x.when}</small><code className="ig-mono">{x.event}</code></span>
              </label>
            ))}
          </div>
        </Section>

        <Section title="Só quando" help="Vazio = qualquer câmera, lista e categoria da empresa.">
          <div className="ig-filters">
            <div className="field">
              <span className="field-label">Câmeras ou pontos</span>
              <WherePicker cameras={cameras} value={f.cameraIds} onChange={ids => set({ cameraIds: ids })} allLabel="Todas as câmeras da empresa" />
              {f.pointIds.length > 0 && <p className="field-help">Também filtra {f.pointIds.length} {f.pointIds.length === 1 ? 'ponto' : 'pontos'} escolhidos antes.</p>}
            </div>
            <div className="field">
              <SelectField label="Lista de alerta" value="" disabled={!entries.length}
                onChange={e => { if (e.target.value) set({ listIds: toggleList(f.listIds, e.target.value) }); }}
                options={[{ value: '', label: entries.length ? 'Adicionar uma lista…' : 'Nenhuma lista nesta empresa' },
                  ...entries.filter(x => !f.listIds.includes(x.id)).map(x => ({ value: x.id, label: `${x.number} · ${targetText(x)}` }))]} />
              {f.listIds.length > 0 && <div className="chips ig-chips">
                {f.listIds.map(id => {
                  const x = entries.find(e => e.id === id);
                  return <button key={id} type="button" className="chip active" onClick={() => set({ listIds: f.listIds.filter(y => y !== id) })} aria-label={`Tirar ${x?.number ?? id}`}>
                    {x ? `${x.number} · ${targetText(x)}` : id}<Icon name="x" size={12} />
                  </button>;
                })}
              </div>}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Categoria da lista</span>
            <div className="chips" role="group" aria-label="Categoria da lista">
              {watchCategoryKeys.map(k => (
                <button key={k} type="button" className={cx('chip', f.categories.includes(k) && 'active')} aria-pressed={f.categories.includes(k)}
                  onClick={() => set({ categories: toggleList(f.categories, k) })}>{watchCategories[k].label}</button>
              ))}
            </div>
            {(f.listIds.length > 0 || f.categories.length > 0) && !listEvents && <p className="field-help ig-warn-text">Lista e categoria só valem para “Placa de lista apareceu” e “Pessoa de lista apareceu”.</p>}
          </div>
        </Section>

        <Section title="Para onde">
          <div className="ig-url-row">
            <div className="field ig-method-field">
              <span className="field-label" id="wh-method-label">Método</span>
              <div className="segmented" role="radiogroup" aria-labelledby="wh-method-label">
                {(['POST', 'PUT'] as const).map(m => <button key={m} type="button" role="radio" aria-checked={f.method === m} className={f.method === m ? 'active' : ''} onClick={() => set({ method: m })}>{m}</button>)}
              </div>
            </div>
            <TextField id="wh-url" label="Endereço (https)" value={f.url} inputMode="url" spellCheck={false} autoComplete="off" placeholder="https://sistema.exemplo.test/webhook"
              onChange={e => set({ url: e.target.value, urlTouched: true })} onBlur={() => set({ urlTouched: true })}
              aria-invalid={!!urlProblem} className={urlProblem ? 'ig-invalid' : undefined}
              help={urlProblem ? <span className="ig-error-text">{urlProblem}</span> : 'Só https. Endereços de rede interna (localhost, 10.x, 192.168.x) não são aceitos.'} />
          </div>
          {f.preset === 'n8n' && f.events.length > 0 && (
            <div className={cx('callout', n8nPaths.length > 1 ? 'callout-warning' : 'callout-info', 'ig-callout-plain')}>
              <Icon name={n8nPaths.length > 1 ? 'alert' : 'info'} size={18} />
              <div>
                <p><strong>No n8n da NUVMI cada evento vai para o seu próprio caminho.</strong> Assim um aviso de placa não cai no fluxo de rosto.</p>
                <ul className="ig-paths">
                  {f.events.map(e => <li key={e}><span>{hookEventInfo(e).label}</span><code className="ig-mono">{hookEventInfo(e).n8nPath}</code></li>)}
                </ul>
                {n8nPaths.length > 1 && <p>Estes eventos usam caminhos diferentes, mas um webhook tem um endereço só. Deixe um evento por webhook (ou eventos do mesmo caminho) e crie outro para os demais.</p>}
              </div>
            </div>
          )}
          <div className="field" id="wh-headers" tabIndex={-1}>
            <span className="field-label">Cabeçalhos extras</span>
            {f.headers.length > 0 && <ul className="ig-headers">
              {f.headers.map((h, i) => (
                <li key={i}>
                  <input className="field-control ig-mono" aria-label={`Nome do cabeçalho ${i + 1}`} value={h.name} readOnly={h.keep} placeholder="Ex.: Authorization"
                    onChange={e => setHeader(i, { name: e.target.value })} spellCheck={false} />
                  {h.keep
                    ? <span className="field-control ig-kept ig-mono" aria-label={`Valor guardado, termina em ${h.end}`}>•••• {h.end}</span>
                    : <input className="field-control" type="password" autoComplete="new-password" aria-label={`Valor do cabeçalho ${i + 1}`} value={h.value}
                      placeholder="Valor (só escrita)" onChange={e => setHeader(i, { value: e.target.value })} />}
                  {h.end != null && <label className="ig-keep"><input type="checkbox" checked={!!h.keep} onChange={e => setHeader(i, { keep: e.target.checked, value: '' })} />Manter</label>}
                  <button type="button" className="icon-button" aria-label={`Remover cabeçalho ${h.name || i + 1}`} onClick={() => set({ headers: f.headers.filter((_, j) => j !== i) })}><Icon name="trash" size={16} /></button>
                </li>
              ))}
            </ul>}
            <div><Button icon="plus" className="btn-sm" onClick={() => set({ headers: [...f.headers, { name: '', value: '' }] })}>Cabeçalho</Button></div>
            <p className="field-help">O valor é só escrita: depois de salvo, aparece só com os 4 últimos caracteres.</p>
          </div>
        </Section>

        <Section title="Formato">
          <div className="segmented ig-format" role="radiogroup" aria-label="Formato">
            <button type="button" role="radio" aria-checked={f.format === 'nuvmi_v1'} className={f.format === 'nuvmi_v1' ? 'active' : ''} onClick={() => set({ format: 'nuvmi_v1' })}>Padrão NUVMI (v1)</button>
            <button type="button" role="radio" aria-checked={f.format === 'template'} className={f.format === 'template' ? 'active' : ''} onClick={() => set({ format: 'template' })}>Modelo próprio</button>
          </div>
          {f.format === 'nuvmi_v1'
            ? <p className="field-help">O mesmo JSON para todos os eventos, com versão (<span className="ig-mono">nuvmi.v1</span>). Veja ao lado.</p>
            : <>
              <div className="field">
                <label className="field-label" htmlFor="wh-template">Modelo (JSON)</label>
                <textarea id="wh-template" className={cx('field-control ig-mono ig-template', tplProblem && 'ig-invalid')} rows={9} spellCheck={false} value={f.template}
                  aria-invalid={!!tplProblem} onChange={e => set({ template: e.target.value })} />
                {tplProblem ? <p className="field-help ig-error-text">{tplProblem}</p> : <p className="field-help ig-ok-text"><Icon name="check" size={14} />JSON válido.</p>}
              </div>
              <div className="field">
                <span className="field-label">Variáveis (clique para inserir)</span>
                <div className="chips ig-vars">{templateVariables.map(v => <button key={v} type="button" className="chip ig-mono" onClick={() => insertVariable(v)}>{`{{${v}}}`}</button>)}</div>
                <p className="field-help">O NUVMI escapa cada valor para o JSON não quebrar. HTML (como &lt;b&gt;) não é aceito.</p>
              </div>
            </>}
        </Section>

        <Section title="Dados enviados">
          <label className="ig-toggle">
            <input type="checkbox" className="switch" checked={f.imagesAsLinks} onChange={e => set({ imagesAsLinks: e.target.checked })} />
            <span><strong>Imagens por link temporário ({IMAGE_LINK_HOURS} h)</strong><small>A foto nunca vai dentro do corpo. Desligado, o aviso vai sem imagem.</small></span>
          </label>
          <label className="ig-toggle">
            <input id="wh-faces" type="checkbox" className="switch" checked={f.includeFaces} disabled={!canFaces && !f.includeFaces} onChange={e => set({ includeFaces: e.target.checked })} />
            <span><strong>Incluir dados de rosto</strong><small>{canFaces ? 'Manda nome e semelhança das pessoas de lista. Nunca manda CPF.' : 'Só quem tem a permissão “Enviar dados de rosto por webhook” liga esta opção.'}</small></span>
          </label>
          {f.includeFaces && <div className="callout callout-warning ig-callout-plain"><Icon name="shield" size={18} /><p><strong>Dado biométrico (LGPD).</strong> Ligue só se o outro sistema precisar e tiver base legal para receber. CPF nunca é enviado.</p></div>}
        </Section>

        <Section title="Segurança e entrega">
          <ul className="ig-rules">
            <li><Icon name="lock" size={16} /><span>Cada envio leva <code className="ig-mono">X-Nuvmi-Signature: t=…,v1=…</code> (HMAC-SHA256 com o segredo do webhook) e <code className="ig-mono">X-Nuvmi-Event-Id</code> para o outro lado ignorar repetidos.</span></li>
            <li><Icon name="key" size={16} /><span>{initial ? <>Segredo atual termina em <span className="ig-mono">{initial.secretEnd}</span>. Para trocar, use “Gerar novo segredo” no webhook.</> : 'O segredo é criado ao salvar e aparece uma vez só.'}</span></li>
            <li><Icon name="clock" size={16} /><span>Espera até {TIMEOUT_SECONDS} s. Resposta 2xx é sucesso. Se falhar, tenta de novo em {retryText}.</span></li>
            <li><Icon name="pause" size={16} /><span>Depois de {MAX_FAILURES} falhas seguidas, pausa sozinho e avisa o administrador (sino e e-mail).</span></li>
          </ul>
        </Section>

        {error && <div className="callout callout-warning ig-callout-plain" role="alert"><Icon name="alert" size={18} /><p>{error}</p></div>}
        <div className="pl-form-actions ig-actions">
          <Button onClick={onCancel} disabled={saving}>Cancelar</Button>
          <Button type="submit" variant="primary" icon="save" disabled={saving || (!!initial && !dirty)}>{saving ? 'Salvando…' : initial ? 'Salvar alterações' : 'Salvar e ligar'}</Button>
        </div>
      </form>

      <aside className="ig-aside">
        <section className="card ig-preview">
          <div className="card-header ig-preview-head">
            <div><h2 className="card-title">O que será enviado</h2><small className="muted">Exemplo com dados de demonstração</small></div>
          </div>
          <div className="card-body">
            <div className="ig-preview-bar">
              <SelectField id="wh-sample-event" label="Evento do exemplo" value={ev} onChange={e => { setPreviewEvent(e.target.value as HookEvent); setSample(null); }}
                options={sampleEvents.map(e => ({ value: e, label: hookEventInfo(e).label }))} />
              <Button variant="primary" icon="send" onClick={sendSample} disabled={sending}>{sending ? 'Enviando…' : 'Enviar exemplo'}</Button>
            </div>
            <p className="ig-preview-line ig-mono"><b>{f.method}</b> {f.url.trim() || 'https://…'}</p>
            <ul className="ig-preview-headers ig-mono">
              <li>Content-Type: application/json</li>
              <li>X-Nuvmi-Signature: t=…,v1=…</li>
              <li>X-Nuvmi-Event-Id: evt_exemplo</li>
              {f.headers.filter(h => h.name.trim()).map((h, i) => <li key={i}>{h.name.trim()}: ••••{h.keep ? ` ${h.end}` : ''}</li>)}
            </ul>
            {preview.body
              ? <pre className="ig-code" aria-label="Corpo do exemplo">{preview.body}</pre>
              : <div className="callout callout-warning ig-callout-plain"><Icon name="alert" size={18} /><p>{preview.problem}</p></div>}
            {sample && <SampleResult d={sample} />}
            {!sample && <p className="field-help">“Enviar exemplo” manda este evento de demonstração {initial && !dirty ? 'para o webhook salvo' : 'com o que está no formulário, antes de salvar'} e mostra a resposta.</p>}
          </div>
        </section>
      </aside>
    </div>
  );
}

function Section({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <section className="card ig-section">
      <div className="card-body">
        <h2 className="ig-section-title">{title}</h2>
        {help && <p className="ig-section-help">{help}</p>}
        {children}
      </div>
    </section>
  );
}

/** Resultado do "Enviar exemplo": código, tempo e corpo da resposta. */
export function SampleResult({ d }: { d: HookDelivery }) {
  const ok = isSuccess(d.status);
  return (
    <div className={cx('ig-result', ok ? 'is-ok' : 'is-fail')} role="status">
      <div className="ig-result-head">
        <Icon name={ok ? 'checkCircle' : 'alert'} size={18} />
        <strong>{ok ? 'Recebido' : d.status == null ? 'Sem resposta' : 'Recusado'}</strong>
        <StatusCode status={d.status} />
        {d.ms != null && <Badge>{d.ms} ms</Badge>}
      </div>
      {d.error && <p className="ig-result-error">{d.error}{!ok ? ' · o outro sistema não confirmou o recebimento.' : ''}</p>}
      <span className="field-label">Corpo da resposta</span>
      <pre className="ig-code ig-code-sm">{d.response ?? '(vazio)'}</pre>
    </div>
  );
}
