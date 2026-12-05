// /auditoria — Registro de atividades: quem fez o quê, quando e de onde. Só leitura: nada se edita nem se apaga.
// Filtros no endereço (?q, ?periodo, ?de, ?ate, ?empresa, ?cat, ?pessoa, ?objeto, ?sessao, ?ip, ?registro).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCollection, useSession } from '../../api/hooks';
import type { AuditExportFilter } from '../../api/client';
import { Button, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useIsMobile, useSetQuery } from '../../hooks/useQueryParams';
import { useMyPermissions } from '../../hooks/usePermissions';
import { auditCategories, filterAudit, summarizeDay } from '../../lib/audit';
import { cx } from '../../lib/core';
import { todayIso } from '../../lib/dates';
import { AlertsPanel } from './audit/AlertsPanel';
import { EntryCards, EntryTable } from './audit/EntryList';
import { EntryDetail } from './audit/EntryDetail';
import { ExportMenu } from './audit/ExportMenu';
import { FilterBar, type FilterChip } from './audit/FilterBar';
import { SummaryCards } from './audit/SummaryCards';
import { byIp, clearFilters, hasFilters, toAuditFilter, useAuditUrl } from './audit/filters';

const PAGE = 50;

export function AuditPage() {
  const mobile = useIsMobile();
  const { data: session } = useSession();
  const { can } = useMyPermissions();
  const audit = useCollection('audit');
  const { data: companies } = useCollection('companies');
  const { data: plans } = useCollection('plans');
  const { data: cameras } = useCollection('cameras');
  const { data: users } = useCollection('users');
  const { data: alerts } = useCollection('securityAlerts');
  const state = useAuditUrl();
  const setQuery = useSetQuery();
  const entries = audit.data;
  const today = todayIso();
  const supervisor = can('logs.view');

  const filtered = useMemo(() => byIp(filterAudit(entries, toAuditFilter(state)), state.ip), [entries, state]);
  const filterKey = JSON.stringify({ ...state, entry: '' });
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { setLimit(PAGE); }, [filterKey]);
  const shown = filtered.slice(0, limit);

  const selected = state.entry ? entries.find(e => e.id === state.entry) ?? null : null;
  const openAlerts = alerts.filter(a => a.status === 'open').length;
  const summary = summarizeDay(entries, today, openAlerts);
  const categories = auditCategories.filter(c => c.id !== 'navigation' || entries.some(e => e.category === 'navigation'));

  const [alertsOpen, setAlertsOpen] = useState<boolean | null>(null);
  const alertsRef = useRef<HTMLDetailsElement>(null);
  const goAlerts = () => { setAlertsOpen(true); requestAnimationFrame(() => alertsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })); };

  const user = session?.user;
  const ownCompany = user?.companyId || '';
  const companyName = (id: string | null) => (id ? companies.find(c => c.id === id)?.name ?? id : 'Plataforma NUVMI');
  const footCompany = state.company || ownCompany;
  const planDays = footCompany ? plans.find(p => p.id === companies.find(c => c.id === footCompany)?.planId)?.auditDays : undefined;

  // Nomes dos filtros vindos do endereço ou das sugestões ("chips" removíveis).
  const chips: FilterChip[] = [];
  if (state.person) chips.push({ key: 'pessoa', icon: 'user', label: entries.find(e => e.actorId === state.person)?.actorName ?? users.find(u => u.id === state.person)?.name ?? state.person });
  if (state.object) chips.push({ key: 'objeto', icon: 'box', label: entries.find(e => e.targetId === state.object)?.targetName || cameras.find(c => c.id === state.object)?.name || state.object });
  if (state.ip) chips.push({ key: 'ip', icon: 'wifi', label: `IP ${state.ip}` });
  if (state.session) chips.push({ key: 'sessao', icon: 'link', label: `Sessão ${state.session}` });

  const select = (id: string) => setQuery({ registro: id });

  // Aberto por link (/auditoria?registro=aud-33): leva a tela até o detalhe uma vez, quando a lista chega.
  const scrolled = useRef(false);
  useEffect(() => {
    if (scrolled.current || audit.isLoading) return;
    scrolled.current = true;
    if (!state.entry) return;
    requestAnimationFrame(() => document.querySelector('.sv-detail')?.scrollIntoView({ block: 'start' }));
  }, [audit.isLoading, state.entry]);
  const detail = selected && (
    <EntryDetail key={selected.id} entry={selected} entries={entries} companyName={companyName} mobile={mobile}
      onClose={() => setQuery({ registro: '' })} onSelect={select}
      onSession={sessionId => setQuery({ ...clearFilters, sessao: sessionId, periodo: '30d' })} />
  );

  const exportFilter: AuditExportFilter & { sessionId?: string | null } = {
    q: [state.q, state.ip].filter(Boolean).join(' '), from: state.from, to: state.to, companyId: state.company || null,
    categories: state.categories, actorId: state.person || null, targetId: state.object || null, sessionId: state.session || null
  };
  const singleCat = state.categories.length === 1 && state.period === 'today' ? state.categories[0] : null;

  return (
    <div className="sv-page">
      <PageHeader title="Registro de atividades" description="Quem fez o quê, quando e de onde. Os registros não podem ser alterados nem apagados."
        actions={can('logs.export') ? <ExportMenu filter={exportFilter} count={filtered.length} /> : undefined} />

      {user?.role === 'coordinator' && supervisor && (
        <div className="callout callout-info sv-note"><Icon name="users" size={17} /><p>Você vê o que envolve os seus grupos.</p></div>
      )}
      {!supervisor && (
        <div className="callout callout-info sv-note"><Icon name="info" size={17} /><p>Você vê a sua própria atividade.</p></div>
      )}

      <SummaryCards summary={summary} active={singleCat} showAlerts={supervisor}
        onCategory={cat => setQuery({ cat: singleCat === cat ? '' : cat, periodo: singleCat === cat ? '' : 'today', de: '', ate: '' })} onAlerts={goAlerts} />

      {supervisor && <AlertsPanel ref={alertsRef} open={alertsOpen ?? false} onToggle={setAlertsOpen} onPerson={id => setQuery({ pessoa: id, registro: '' })} />}

      <div className={cx('sv-main', selected && !mobile && 'sv-with-detail')}>
        <section className="card sv-list-card" aria-labelledby="sv-list-title">
          <div className="card-header">
            <h2 className="card-title" id="sv-list-title">Atividades</h2>
            {!audit.isLoading && <span className="count">{filtered.length === entries.length ? filtered.length : `${filtered.length} de ${entries.length}`}</span>}
          </div>
          <div className="card-body">
            <FilterBar state={state} entries={entries} chips={chips} companies={companies} showCompany={!ownCompany && companies.length > 1} categories={categories} />
            {audit.isLoading ? <Loading label="Carregando o registro…" />
              : audit.error ? <EmptyState title="Não deu para carregar o registro" description="Tente de novo em instantes." action={<Button icon="refresh" onClick={() => void audit.refetch()}>Tentar de novo</Button>} />
              : !filtered.length ? (
                <>
                  {mobile && detail}
                  <EmptyState title="Nenhum registro com estes filtros" description="Tente outro período ou tire alguns filtros."
                    action={hasFilters(state) ? <Button icon="x" onClick={() => setQuery(clearFilters)}>Limpar filtros</Button> : undefined} />
                </>
              ) : mobile ? (
                <>
                  {selected && !shown.some(e => e.id === selected.id) && detail}
                  <EntryCards entries={shown} selectedId={state.entry} onSelect={select} detail={detail} />
                </>
              ) : <EntryTable entries={shown} selectedId={state.entry} onSelect={select} />}
            {filtered.length > limit && (
              <div className="sv-more">
                <span className="sv-muted">Mostrando {shown.length} de {filtered.length}</span>
                <Button icon="chevron" onClick={() => setLimit(l => l + PAGE)}>Mostrar mais</Button>
              </div>
            )}
          </div>
        </section>
        {selected && !mobile && <aside className="sv-aside" aria-label="Detalhe do registro">{detail}</aside>}
        {state.entry && !selected && !audit.isLoading && (
          <div className="callout callout-warning sv-note"><Icon name="alert" size={17} /><p>O registro pedido não existe ou está fora do que você pode ver.</p></div>
        )}
      </div>

      <p className="sv-foot">
        <Icon name="lock" size={14} />
        <span>
          Guardado {planDays ? `por ${planDays} dias pelo plano` : 'pelo prazo do plano'}; depois vai para o arquivo frio, que também pode ser exportado.
          {' '}IP e localização são dados pessoais (LGPD): cada pessoa vê a própria atividade em Meu perfil.
        </span>
      </p>
    </div>
  );
}
