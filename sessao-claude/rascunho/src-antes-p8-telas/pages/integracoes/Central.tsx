// Central de Integrações (Passo 9): tudo que liga o NUVMI a outro sistema, em cartões com estado.
// Centrais de monitoramento, webhooks, chaves de API e (só a contagem) os botões e órgãos públicos das câmeras.
// Este arquivo também guarda as peças comuns das telas de /integracoes (empresa escolhida, abas, "mostrar uma vez").
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { useCollection, useSession } from '../../api/hooks';
import type { Company } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, SelectField, Tabs } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { brDateTime, nowIso } from '../../lib/dates';
import { hookStatus, keyStatus } from '../../lib/integrations';
import { centralKindLabel } from '../plataforma/Centrals';

/* ---------- Peças comuns ---------- */

export type IgState = 'on' | 'error' | 'paused' | 'off';
export const igStateText: Record<IgState, [string, string]> = {
  on: ['Ligado', 'success'], error: ['Com erro', 'danger'], paused: ['Pausado', 'warning'], off: ['Desligado', 'neutral']
};
export function IgStateBadge({ state, label }: { state: IgState; label?: string }) {
  return <Badge tone={igStateText[state][1]}>{label ?? igStateText[state][0]}</Badge>;
}

/** Chave "vencendo": ativa e vence nos próximos 30 dias. */
export const KEY_SOON_DAYS = 30;
export const keyExpiresSoon = (k: { revokedAt: string | null; expiresAt: string | null }, now: string) =>
  keyStatus(k, now) === 'active' && !!k.expiresAt && Date.parse(k.expiresAt) - Date.parse(now) < KEY_SOON_DAYS * 86_400_000;

/**
 * Empresa das telas de integração. Quem é de uma empresa fica nela; a equipe NUVMI e o parceiro escolhem (?empresa=).
 * `qs` repete a escolha nos links entre as telas.
 */
export function useIntegrationCompany() {
  const { data: session } = useSession();
  const { data: companies, isLoading } = useCollection('companies');
  const chosen = useQueryParam('empresa');
  const setQuery = useSetQuery();
  const u = session?.user;
  const options = useMemo<Company[]>(() => {
    if (!u) return [];
    if (u.companyId) return companies.filter(c => c.id === u.companyId);
    if (!u.tier || u.tier === 'plataforma') return companies;
    return companies.filter(c => c.resellerId === u.resellerId || c.integratorId === u.resellerId);
  }, [u, companies]);
  const company = options.find(c => c.id === chosen) ?? options[0] ?? null;
  const fixed = !!u?.companyId;
  const qs = !fixed && company ? `?empresa=${encodeURIComponent(company.id)}` : '';
  const picker = !fixed && options.length > 1 ? (
    <div className="ig-company">
      <SelectField label="Empresa" value={company?.id ?? ''} onChange={e => setQuery({ empresa: e.target.value })}
        options={options.map(c => ({ value: c.id, label: c.name }))} />
    </div>
  ) : null;
  return { loading: isLoading || !u, company, options, picker, qs };
}

export type IgTab = 'home' | 'centrais' | 'webhooks' | 'chaves';
/** Abas entre as telas de Integrações (mantém a empresa escolhida). */
export function IntegrationTabs({ active, qs }: { active: IgTab; qs: string }) {
  return (
    <div className="ig-tabs">
      <Tabs items={[
        { label: 'Visão geral', to: `/integracoes${qs}`, active: active === 'home' },
        { label: 'Centrais', to: `/integracoes/centrais${qs}`, active: active === 'centrais' },
        { label: 'Webhooks', to: `/integracoes/webhooks${qs}`, active: active === 'webhooks' },
        { label: 'Chaves de API', to: `/integracoes/chaves${qs}`, active: active === 'chaves' }
      ]} />
    </div>
  );
}

/** Tela sem a permissão "Ver integrações". */
export function IntegrationsNoAccess({ title }: { title: string }) {
  return (
    <div className="section-stack ig-page">
      <PageHeader title={title} description="Centrais de monitoramento, webhooks e chaves de API." />
      <Card><EmptyState title="Sem acesso às integrações" description="Peça ao administrador da empresa a permissão “Ver integrações”." /></Card>
    </div>
  );
}

/** Conteúdo da janela "mostrar uma vez": o valor só vive aqui, nunca no navegador depois de fechar. */
function OnceBody({ label, value, help, onClosed }: { label: string; value: string; help?: ReactNode; onClosed?: () => void }) {
  const { toast } = useFeedback();
  const [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);
  const closedRef = useRef(onClosed);
  closedRef.current = onClosed;
  // Ao fechar a janela (de qualquer jeito), segue para onde a tela pediu.
  useEffect(() => {
    mounted.current = true;
    const hash = window.location.hash;
    return () => {
      mounted.current = false;
      window.setTimeout(() => { if (!mounted.current && window.location.hash === hash) closedRef.current?.(); }, 0);
    };
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast('Copiado. Guarde em lugar seguro.', 'success');
    } catch {
      input.current?.select();
      toast('Não deu para copiar sozinho. O texto ficou selecionado: use Ctrl+C.', 'warning');
    }
  };
  return (
    <div className="ig-once">
      <label className="field-label" htmlFor="ig-once-value">{label}</label>
      <div className="ig-once-row">
        <input id="ig-once-value" ref={input} className="field-control ig-mono" readOnly value={value} onFocus={e => e.currentTarget.select()} spellCheck={false} />
        <Button variant="primary" icon={copied ? 'check' : 'copy'} onClick={copy}>{copied ? 'Copiado' : 'Copiar'}</Button>
      </div>
      <div className="callout callout-warning ig-once-warn"><Icon name="lock" size={18} /><p><strong>Não aparece de novo.</strong> Depois de fechar esta janela, o NUVMI mostra só o começo ou os 4 últimos caracteres.</p></div>
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

/** Abre a janela que mostra um segredo ou chave uma única vez. */
export function useShowOnce() {
  const { openModal, closeModal } = useFeedback();
  return (o: { title: string; label: string; value: string; help?: ReactNode; onClosed?: () => void }) => openModal({
    title: o.title,
    body: <OnceBody label={o.label} value={o.value} help={o.help} onClosed={o.onClosed} />,
    footer: <Button variant="primary" icon="check" onClick={closeModal}>Já guardei</Button>
  });
}

/* ---------- Tela ---------- */

export function IntegrationsHome() {
  const { can } = useMyPermissions();
  const scope = useIntegrationCompany();
  if (!can('integrations.view')) return <IntegrationsNoAccess title="Integrações" />;
  if (scope.loading) return <Loading />;
  return (
    <div className="section-stack ig-page">
      <PageHeader title="Integrações" description="Tudo que liga o NUVMI a outros sistemas: centrais, webhooks e chaves de API." />
      <div className="ig-bar"><IntegrationTabs active="home" qs={scope.qs} />{scope.picker}</div>
      {scope.company ? <HomeBody company={scope.company} qs={scope.qs} />
        : <Card><EmptyState title="Nenhuma empresa" description="Sua conta não está ligada a uma empresa." /></Card>}
    </div>
  );
}

function HubCard({ icon, title, state, stateLabel, children, action }: { icon: string; title: string; state: IgState; stateLabel?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className={`card ig-hub-card ig-hub-${state}`}>
      <div className="ig-hub-head">
        <span className="ig-hub-icon"><Icon name={icon} size={20} /></span>
        <h2 className="card-title">{title}</h2>
        <IgStateBadge state={state} label={stateLabel} />
      </div>
      <div className="ig-hub-body">{children}</div>
      {action && <div className="ig-hub-foot">{action}</div>}
    </section>
  );
}

function HomeBody({ company, qs }: { company: Company; qs: string }) {
  const navigate = useNavigate();
  const { data: centrals } = useCollection('centrals');
  const hooks = useCollection('companyWebhooks').data.filter(h => h.companyId === company.id);
  const keys = useCollection('apiKeys').data.filter(k => k.companyId === company.id);
  const cameras = useVisibleCameras().data.filter(c => c.companyId === company.id);
  const now = nowIso();

  // Central
  const mon = company.monitoring;
  const central = mon ? centrals.find(c => c.id === mon.centralId) ?? null : null;
  const centralState: IgState = !mon ? 'off' : central?.active ? 'on' : 'error';

  // Webhooks
  const states = hooks.map(h => hookStatus(h));
  const paused = hooks.filter((_, i) => states[i] === 'paused');
  const errors = states.filter(s => s === 'error').length;
  const on = states.filter(s => s === 'on').length;
  const hookState: IgState = paused.length ? 'paused' : errors ? 'error' : on ? 'on' : 'off';

  // Chaves
  const active = keys.filter(k => keyStatus(k, now) === 'active');
  const soon = keys.filter(k => keyExpiresSoon(k, now));
  const keyState: IgState = active.length ? 'on' : 'off';

  // Botões de ação e sistemas públicos (continuam por câmera)
  const withButtons = cameras.filter(c => (c.actions?.length ?? 0) > 0).length;
  const withPublic = cameras.filter(c => Object.values(c.publicSystems ?? {}).some(Boolean)).length;
  const usingAny = cameras.filter(c => (c.actions?.length ?? 0) > 0 || Object.values(c.publicSystems ?? {}).some(Boolean)).length;

  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  return <>
    {paused.map(h => (
      <div key={h.id} className="callout callout-warning ig-callout">
        <Icon name="alert" size={18} />
        <p><strong>O webhook “{h.name}” foi pausado</strong> depois de várias falhas seguidas. Confira o endereço e retome.</p>
        <Button variant="secondary" onClick={() => navigate(`/integracoes/webhooks/${encodeURIComponent(h.id)}`)}>Ver webhook</Button>
      </div>
    ))}
    <div className="ig-hub-grid">
      <HubCard icon="server" title="Centrais de monitoramento" state={centralState}
        action={<Button to={`/integracoes/centrais${qs}`} icon="chevronRight">{mon ? 'Ver central' : 'Escolher central'}</Button>}>
        {mon ? <>
          <p className="ig-hub-main">{central ? central.name : 'Central não encontrada'}</p>
          <p className="ig-hub-meta">{central ? `${centralKindLabel(central.kind)} · conta ${mon.account || '—'}${mon.partition ? ` · partição ${mon.partition}` : ''}` : 'A central escolhida foi removida pelo parceiro.'}</p>
          {central && !central.active && <p className="ig-hub-warn">A central está desativada: os disparos não saem.</p>}
        </> : <>
          <p className="ig-hub-main">Nenhuma central</p>
          <p className="ig-hub-meta">Os disparos das regras de alarme não vão para nenhuma central (SigmaWeb e outras).</p>
        </>}
      </HubCard>

      <HubCard icon="send" title="Webhooks" state={hookState}
        action={<Button to={`/integracoes/webhooks${qs}`} icon="chevronRight">{hooks.length ? 'Ver webhooks' : 'Criar webhook'}</Button>}>
        <p className="ig-hub-main">{hooks.length ? plural(hooks.length, 'webhook', 'webhooks') : 'Nenhum webhook'}</p>
        <p className="ig-hub-meta">{hooks.length
          ? [plural(on, 'ligado', 'ligados'), errors ? plural(errors, 'com erro', 'com erro') : null, paused.length ? plural(paused.length, 'pausado', 'pausados') : null].filter(Boolean).join(' · ')
          : 'Avisa outro sistema (n8n, ERP, portaria) quando algo acontece no NUVMI.'}</p>
      </HubCard>

      <HubCard icon="key" title="Chaves de API" state={keyState}
        action={<Button to={`/integracoes/chaves${qs}`} icon="chevronRight">{keys.length ? 'Ver chaves' : 'Criar chave'}</Button>}>
        <p className="ig-hub-main">{active.length ? plural(active.length, 'chave ativa', 'chaves ativas') : 'Nenhuma chave ativa'}</p>
        <p className="ig-hub-meta">{soon.length
          ? `${plural(soon.length, 'vence', 'vencem')} nos próximos ${KEY_SOON_DAYS} dias.`
          : 'Deixa outro sistema consultar o NUVMI.'}</p>
        {soon.length > 0 && <p className="ig-hub-warn">Renove antes de vencer: {soon.map(k => `${k.name} (${brDateTime(k.expiresAt!).slice(0, 10)})`).join(', ')}.</p>}
      </HubCard>

      <HubCard icon="phone" title="Botões e órgãos públicos" state={usingAny ? 'on' : 'off'} stateLabel={usingAny ? 'Em uso' : 'Sem uso'}>
        <p className="ig-hub-main">{usingAny ? plural(usingAny, 'câmera usa', 'câmeras usam') : 'Nenhuma câmera usa'}</p>
        <p className="ig-hub-meta">{plural(withButtons, 'câmera', 'câmeras')} com botões de ação · {plural(withPublic, 'câmera', 'câmeras')} com sistemas públicos.</p>
        <p className="ig-hub-note"><Icon name="info" size={15} />Continuam por câmera, na etapa 7 do cadastro da câmera.</p>
      </HubCard>
    </div>
  </>;
}
