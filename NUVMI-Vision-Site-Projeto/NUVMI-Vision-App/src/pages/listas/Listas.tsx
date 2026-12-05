// /listas-alerta — Listas de alerta (Passo 6): abas Placas, Características, Comportamento, Pessoas e Possíveis clones.
// Cada alerta mostra o alvo, a categoria e o motivo, a prioridade, onde vale, quem é avisado, a validade e os últimos 30 dias.
// Vencidos e encerrados saem da lista principal (aparecem pelo filtro Situação). Aba e filtros ficam no endereço.
import { useMemo, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { api } from '../../api';
import { useCollection } from '../../api/hooks';
import type { WatchEntry, WatchKind, WatchStatus } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Card, EmptyState, Icon, Loading, PageHeader, Tabs } from '../../components/ui';
import { useDebouncedQuery, useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { normalize } from '../../lib/core';
import {
  canClones, canEditEntry, canPeople, canViewLists, categoriesFor, convertPlate, expiresSoon, isCompanyAdmin, normalizePlate, sortEntries,
  validityText, watchCategories, watchStatusNow
} from '../../lib/watchlists';
import { ClonesList } from './Clones';
import { CategoryBadge, OriginBadge } from './shared';
import { ImportPlates } from './lista/ImportPlates';
import { useEntryActions } from './lista/EntryActions';
import { Last30, NoAccess, PriorityBadge, StatusBadge, TargetView, brDayText, notifyText, useNow, useWatchActor, whereText, windowsText } from './lista/common';

type TabId = 'placas' | 'caracteristicas' | 'comportamento' | 'pessoas' | 'clones';
const tabKind: Record<Exclude<TabId, 'clones'>, WatchKind> = { placas: 'plate', caracteristicas: 'features', comportamento: 'behavior', pessoas: 'person' };
const tabLabels: Record<TabId, string> = { placas: 'Placas', caracteristicas: 'Características', comportamento: 'Comportamento', pessoas: 'Pessoas', clones: 'Possíveis clones' };
const situations: Array<{ value: string; label: string }> = [
  { value: '', label: 'Em vigor' }, { value: 'active', label: 'Só válidos' }, { value: 'paused', label: 'Pausados' },
  { value: 'expired', label: 'Vencidos' }, { value: 'closed', label: 'Encerrados' }
];
const emptyText: Record<WatchKind, [string, string]> = {
  plate: ['Nenhum alerta de placa', 'Cadastre a placa de um veículo furtado, suspeito ou proibido de entrar para ser avisado quando ele passar.'],
  features: ['Nenhuma busca por características', 'Use quando só se sabe parte da placa, o modelo ou a cor (ex.: "Hilux branca, placa começa com NUV").'],
  behavior: ['Nenhum alerta de comportamento', 'Avisa quando qualquer veículo passa muitas vezes em pouco tempo, como quem fica rondando.'],
  person: ['Nenhuma pessoa de interesse', 'Pessoas desaparecidas, proibidas de entrar ou suspeitas. Dado sensível: só com motivo, base e validade de até 90 dias.']
};

export function WatchListPage() {
  const actor = useWatchActor();
  const now = useNow();
  const mobile = useIsMobile();
  const navigate = useNavigate();
  const { openModal } = useFeedback();
  const actions = useEntryActions(now);
  const setQuery = useSetQuery();
  const { data: entries, isLoading } = useCollection('watchEntries');
  const { data: hits } = useCollection('watchHits');
  const { data: clones } = useCollection('plateClones');
  const { data: companies } = useCollection('companies');
  const { data: groups } = useCollection('groups');
  const { data: users } = useCollection('users');
  const { data: cameras } = useVisibleCameras();
  const [text, setText] = useDebouncedQuery('q');
  const tabParam = useQueryParam('aba') as TabId;
  const category = useQueryParam('categoria');
  const unit = useQueryParam('unidade');
  const situation = useQueryParam('situacao');
  const soon = useQueryParam('vence') === '1';
  const company = useQueryParam('empresa');

  const lists = !!actor && canViewLists(actor);
  const people = !!actor && canPeople(actor);
  const clonesOk = !!actor && canClones(actor);
  const platform = actor?.tier === 'plataforma';
  const tabsAllowed: TabId[] = [...(lists ? ['placas', 'caracteristicas', 'comportamento'] as TabId[] : []), ...(people ? ['pessoas'] as TabId[] : []), ...(clonesOk ? ['clones'] as TabId[] : [])];
  const tab: TabId = tabsAllowed.includes(tabParam) ? tabParam : tabsAllowed[0] ?? 'placas';
  const kind = tab === 'clones' ? null : tabKind[tab];

  const withStatus = useMemo(() => entries.map(e => ({ e, status: watchStatusNow(e, now) })), [entries, now]);
  const mainOf = (k: WatchKind) => withStatus.filter(x => x.e.kind === k && (x.status === 'active' || x.status === 'paused'));
  const soonAll = withStatus.filter(x => expiresSoon(x.e, now) && (x.e.kind === 'person' ? people : lists));
  const pendingClones = clones.filter(c => c.status === 'pending').length;

  const unitOptions = useMemo(() => {
    const cs = companies.filter(c => (platform ? true : c.id === actor?.companyId) && (!company || c.id === company));
    return cs.flatMap(c => c.units.map(u => ({ value: u.id, label: platform ? `${c.name} · ${u.name}` : u.name, companyId: c.id })));
  }, [companies, platform, actor?.companyId, company]);
  const companyOptions = useMemo(() => companies.filter(c => entries.some(e => e.companyId === c.id)), [companies, entries]);

  const rows = useMemo(() => {
    if (!kind) return [];
    const q = normalize(text);
    const qPlate = normalizePlate(text);
    const unitInfo = unitOptions.find(u => u.value === unit);
    const list = withStatus.filter(({ e, status }) => {
      if (e.kind !== kind) return false;
      if (situation ? status !== situation : !(status === 'active' || status === 'paused')) return false;
      if (soon && !expiresSoon(e, now)) return false;
      if (category && e.category !== category) return false;
      if (company && e.companyId !== company) return false;
      if (unitInfo) {
        if (e.companyId !== unitInfo.companyId) return false;
        const empty = !e.where.unitIds.length && !e.where.cameraIds.length;
        const camInUnit = e.where.cameraIds.some(id => cameras.find(c => c.id === id)?.unitId === unit);
        if (!empty && !e.where.unitIds.includes(unit) && !camInUnit) return false;
      }
      if (q) {
        const plates = [e.plate?.text, e.plate ? convertPlate(e.plate.text) : null, e.features?.fragment].filter(Boolean).map(p => normalizePlate(p!));
        const hay = normalize([e.number, e.reason, e.createdByName, e.categoryNote, e.person?.reference, e.person?.name, e.origin?.name, watchCategories[e.category].label].join(' '));
        if (!hay.includes(q) && !(qPlate.length >= 2 && plates.some(p => p.includes(qPlate)))) return false;
      }
      return true;
    });
    return sortEntries(list.map(x => x.e), now).map(e => ({ e, status: list.find(x => x.e.id === e.id)!.status }));
  }, [kind, text, unitOptions, unit, withStatus, situation, soon, now, category, company, cameras]);

  if (!actor || isLoading) return <div className="section-stack"><PageHeader title="Listas de alerta" /><Loading /></div>;
  if (!tabsAllowed.length) return <div className="section-stack"><PageHeader title="Listas de alerta" /><NoAccess /></div>;

  const canCreate = platform || actor.permissions.includes('plates.lists') || people;
  const admin = isCompanyAdmin(actor);
  const importCompany = platform ? companies[0] : companies.find(c => c.id === actor.companyId);
  const openImport = () => openModal({
    title: 'Importar planilha de placas', wide: true,
    body: <ImportPlates now={now} companyName={platform ? importCompany?.name : undefined}
      existingPlates={entries.filter(e => e.companyId === importCompany?.id && e.plate && watchStatusNow(e, now) !== 'closed').map(e => e.plate!.text)} />
  });
  const newPath = kind ? `/listas-alerta/novo?tipo=${kind}` : '/listas-alerta/novo';
  const filtered = !!(text || category || unit || situation || soon || company);
  const toSoon = () => {
    const first = soonAll[0]?.e.kind;
    const target = kind && soonAll.some(x => x.e.kind === kind) ? tab : (Object.keys(tabKind) as Array<keyof typeof tabKind>).find(t => tabKind[t] === first) ?? tab;
    setQuery({ aba: target, vence: '1', situacao: '', categoria: '' });
  };

  const tabCount = (t: TabId) => (t === 'clones' ? pendingClones : mainOf(tabKind[t]).length);

  return (
    <div className="section-stack wl-page">
      <PageHeader title="Listas de alerta"
        description="Placas, veículos e pessoas que você quer saber quando aparecem nas câmeras. Todo alerta tem motivo, validade e quem é avisado."
        actions={<>
          {admin && <Button icon="file" onClick={openImport}>Importar planilha</Button>}
          {canCreate && <Button variant="primary" icon="plus" to={newPath}>Novo alerta</Button>}
        </>} />

      <div className="wl-tabs-row">
        <Tabs items={tabsAllowed.map(t => ({ label: `${tabLabels[t]} · ${tabCount(t)}`, to: `?aba=${t}`, active: t === tab }))} />
        {soonAll.length > 0 && tab !== 'clones' && (
          <button type="button" className={`wl-soon${soon ? ' active' : ''}`} onClick={soon ? () => setQuery({ vence: '' }) : toSoon} aria-pressed={soon}>
            <Icon name="clock" size={15} />
            {soonAll.length} {soonAll.length === 1 ? 'vence' : 'vencem'} nesta semana
            {soon && <Icon name="x" size={13} />}
          </button>
        )}
      </div>

      {tab === 'clones' ? <ClonesList /> : (
        <Card className="wl-list-card">
          <div className="wl-filters">
            <label className="search-field wl-search">
              <Icon name="search" size={16} />
              <input type="search" value={text} onChange={e => setText(e.target.value)} aria-label="Buscar"
                placeholder={kind === 'person' ? 'Referência, motivo ou quem cadastrou' : 'Placa, motivo ou quem cadastrou'} />
            </label>
            <select className="field-control" aria-label="Categoria" value={category} onChange={e => setQuery({ categoria: e.target.value })}>
              <option value="">Categoria: todas</option>
              {categoriesFor(kind!).map(k => <option key={k} value={k}>{watchCategories[k].label}</option>)}
            </select>
            {platform && companyOptions.length > 1 && (
              <select className="field-control" aria-label="Empresa" value={company} onChange={e => setQuery({ empresa: e.target.value, unidade: '' })}>
                <option value="">Empresa: todas</option>
                {companyOptions.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            {unitOptions.length > 0 && (
              <select className="field-control" aria-label="Unidade" value={unit} onChange={e => setQuery({ unidade: e.target.value })}>
                <option value="">Unidade: todas</option>
                {unitOptions.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
              </select>
            )}
            <select className="field-control" aria-label="Situação" value={situation} onChange={e => setQuery({ situacao: e.target.value })}>
              {situations.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            {filtered && <button type="button" className="link wl-clear" onClick={() => { setText(''); setQuery({ q: '', categoria: '', unidade: '', situacao: '', vence: '', empresa: '' }); }}>Limpar filtros</button>}
          </div>
          {kind === 'person' && (
            <p className="wl-lgpd"><Icon name="lock" size={14} />Dado sensível (LGPD). As fotos só abrem no cadastro, e cada abertura fica no registro de atividades.</p>
          )}

          {!rows.length ? (
            filtered
              ? <EmptyState title="Nada encontrado" description="Nenhum alerta com estes filtros. Vencidos e encerrados aparecem pelo filtro Situação." />
              : <EmptyState title={emptyText[kind!][0]} description={emptyText[kind!][1]} action={canCreate && (kind !== 'person' || people) ? <Button variant="primary" icon="plus" to={newPath}>Novo alerta</Button> : undefined} />
          ) : mobile ? (
            <ul className="wl-cards">
              {rows.map(({ e, status }) => entryCard(e, status))}
            </ul>
          ) : (
            <div className="wl-table-wrap">
              <table className="data-table wl-table">
                <thead><tr>
                  <th scope="col">Alvo</th><th scope="col">Categoria e motivo</th><th scope="col">Prioridade</th><th scope="col">Onde vale</th>
                  <th scope="col">Quem é avisado</th><th scope="col">Validade</th><th scope="col">Últimos 30 dias</th>
                </tr></thead>
                <tbody>{rows.map(({ e, status }) => entryRow(e, status))}</tbody>
              </table>
            </div>
          )}
          <p className="wl-foot"><Icon name="info" size={14} />
            <span>Os alertas são da sua empresa. Alertas compartilhados por parceiros e órgãos públicos aparecem com o selo de quem enviou, e só quem enviou pode editar. Vencidos e encerrados saem desta lista.</span></p>
        </Card>
      )}
      {api.mode === 'mock' && tab !== 'clones' && <p className="wl-demo">Demonstração: placas, pessoas e números de B.O. são fictícios. As pessoas aparecem como figuras, nunca com foto real.</p>}
    </div>
  );

  // ---- linha e cartão (usam o estado da página) ----
  function parts(e: WatchEntry, status: WatchStatus) {
    const editable = canEditEntry(actor!, e, groups);
    const s = expiresSoon(e, now);
    const where = whereText(e, companies, cameras);
    const win = windowsText(e);
    const validity: ReactNode = status === 'closed'
      ? <span className="wl-stack"><StatusBadge status="closed" /><small>{e.closedAt ? `em ${brDayText(e.closedAt)}` : ''}</small></span>
      : status === 'expired'
        ? <span className="wl-stack wl-danger"><strong>{validityText(e.validUntil, now)}</strong><small>não avisa mais</small></span>
        : s
          ? <span className="wl-stack wl-soon-text"><strong>{validityText(e.validUntil, now)}</strong>{editable ? <button type="button" className="link" onClick={() => actions.renew(e)}>Renovar</button> : <small>avise quem cadastrou</small>}</span>
          : <span className="wl-stack"><span>até {brDayText(e.validUntil)}</span>{status === 'paused' ? <StatusBadge status="paused" /> : <small>{validityText(e.validUntil, now)}</small>}</span>;
    const notify = (
      <span className="wl-stack">
        <span>{notifyText(e, groups, users)}</span>
        {(e.notify.central || e.notify.clip) && <small>{[e.notify.central && '+ Central', e.notify.clip && 'corte automático'].filter(Boolean).join(' · ')}</small>}
      </span>
    );
    const reason = (
      <span className="wl-stack wl-reason">
        <span className="wl-cat"><CategoryBadge category={e.category} note={e.categoryNote} />{e.origin && <OriginBadge origin={e.origin} />}</span>
        <small title={e.reason}>{e.reason}</small>
        {platform && <small className="wl-company">{companies.find(c => c.id === e.companyId)?.name}</small>}
      </span>
    );
    return { editable, s, where: <span className="wl-stack"><span>{where}</span>{win && <small>{win}</small>}</span>, validity, notify, reason };
  }

  function entryRow(e: WatchEntry, status: WatchStatus) {
    const p = parts(e, status);
    return (
      <tr key={e.id} className={status === 'paused' ? 'wl-row-paused' : undefined}
        onClick={ev => { if (!(ev.target as HTMLElement).closest('a,button')) navigate(`/listas-alerta/${e.id}`); }}>
        <td><Link to={`/listas-alerta/${e.id}`} className="wl-target-link" aria-label={`Abrir ${e.number}`}><TargetView e={e} /></Link></td>
        <td>{p.reason}</td>
        <td><PriorityBadge value={e.priority} /></td>
        <td>{p.where}</td>
        <td>{p.notify}</td>
        <td>{p.validity}</td>
        <td><Last30 hits={hits} entryId={e.id} now={now} /></td>
      </tr>
    );
  }

  function entryCard(e: WatchEntry, status: WatchStatus) {
    const p = parts(e, status);
    return (
      <li key={e.id} className={`wl-card${status === 'paused' ? ' wl-row-paused' : ''}`}>
        <div className="wl-card-top">
          <Link to={`/listas-alerta/${e.id}`} className="wl-target-link"><TargetView e={e} /></Link>
          <PriorityBadge value={e.priority} />
        </div>
        {p.reason}
        <dl className="wl-card-meta">
          <div><dt>Onde vale</dt><dd>{p.where}</dd></div>
          <div><dt>Quem é avisado</dt><dd>{p.notify}</dd></div>
          <div><dt>Validade</dt><dd>{p.validity}</dd></div>
          <div><dt>Últimos 30 dias</dt><dd><Last30 hits={hits} entryId={e.id} now={now} /></dd></div>
        </dl>
        <Button to={`/listas-alerta/${e.id}`} className="wl-card-open" icon="chevronRight">Abrir alerta</Button>
      </li>
    );
  }
}

/** Endereço antigo "/facial/pessoas": agora é a aba Pessoas. */
export function LegacyPeopleRedirect() { return <Navigate to="/listas-alerta?aba=pessoas" replace />; }

