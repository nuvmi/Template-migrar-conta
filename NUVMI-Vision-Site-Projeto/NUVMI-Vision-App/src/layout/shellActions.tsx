// Ações do topo e do menu: notificações, unidade, busca global, ajuda, exportar e restaurar dados de exemplo.
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { keys, useSearchHistory } from '../api/hooks';
import type { CollectionName, Collections, Session } from '../api/types';
import { useFeedback } from '../components/feedback';
import { Badge, Button, EmptyState, Icon } from '../components/ui';
import { useMyPermissions } from '../hooks/usePermissions';
import { useVisibleCameras } from '../hooks/useVisibleCameras';
import { withoutHidden } from '../hooks/useVisibleEvents';
import { downloadText, filterRows } from '../lib/core';
import { brClock, brDateTime, brDay, nowIso } from '../lib/dates';
import { globalIntent, RECENT_SEARCHES } from '../lib/search';
import { scopeCameras } from '../lib/visibility';
import { appRoutes } from '../routes';

export function useShellActions() {
  const { openModal, closeModal, toast, confirm } = useFeedback();
  const client = useQueryClient();
  const navigate = useNavigate();

  return useMemo(() => {
    // Busca só quando o usuário abre a janela (e usa o cache se a tela já carregou a lista).
    const load = <K extends CollectionName>(name: K) =>
      client.fetchQuery({ queryKey: keys.collection(name), queryFn: () => api.list(name) }) as Promise<Collections[K]>;
    // Só as câmeras que quem está logado pode ver (mesma regra de useVisibleCameras), e os ids das escondidas.
    const loadCameras = async () => {
      const all = await load('cameras');
      const u = (client.getQueryData(keys.session) as Session | null | undefined)?.user;
      if (api.mode !== 'mock' || !u) return { cameras: all, hidden: new Set<string>() };
      const [groups, companies] = await Promise.all([load('groups'), load('companies')]);
      const user = { id: u.id ?? '', tier: u.tier ?? 'plataforma', role: u.role, companyId: u.companyId ?? null, resellerId: u.resellerId ?? null, unitId: u.unitId ?? null };
      const cameras = scopeCameras(user, all, groups, companies).filter(c => c.status !== 'draft');
      const ids = new Set(cameras.map(c => c.id));
      return { cameras, hidden: new Set(all.filter(c => !ids.has(c.id)).map(c => c.id)) };
    };
    const exportDemo = async () => {
      if (!api.exportDemo) return;
      downloadText('nuvmi-vision-dados-demonstrativos.json', await api.exportDemo(), 'application/json');
      toast('Dados demonstrativos exportados.', 'success');
    };
    const resetDemo = () => confirm({
      title: 'Restaurar os dados de exemplo?',
      body: 'As alterações feitas nesta demonstração serão removidas deste navegador. O sistema real da NUVMI não é afetado.',
      label: 'Restaurar demonstração', danger: true,
      async onConfirm() {
        await api.resetDemo?.();
        await client.invalidateQueries();
        navigate('/inicio');
        toast('Dados de demonstração restaurados.', 'success');
      }
    });

    return {
      async openNotifications() {
        const [events, { cameras, hidden }, notices] = await Promise.all([load('events'), loadCameras(), load('integrationNotices').catch(() => [] as Collections['integrationNotices'])]);
        const open = withoutHidden(events, hidden).filter(x => x.status !== 'resolved');
        const me = (client.getQueryData(keys.session) as Session | null | undefined)?.user.id ?? '';
        // Avisos do sistema (Passo 9): webhook pausado por falhas. Some do sino quando a pessoa abre.
        const unread = notices.filter(n => !n.readBy.includes(me));
        const readNotice = (id: string) => { void api.integrations.readNotice(id).then(() => client.invalidateQueries({ queryKey: keys.collection('integrationNotices') })).catch(() => undefined); closeModal(); };
        const system = unread.length ? (
          <div className="notification-list notification-system">
            {unread.map(n => (
              <Link key={n.id} to={n.webhookId ? `/integracoes/webhooks/${n.webhookId}` : '/integracoes'} onClick={() => readNotice(n.id)}>
                <div className="justify-between"><h3>Integração pausada</h3><Badge tone="warning">Aviso do sistema</Badge></div>
                <p>{n.text}{n.emailed ? ' Também enviado por e-mail.' : ''}</p>
              </Link>
            ))}
          </div>
        ) : null;
        openModal({
          title: 'Sua atenção faz a diferença',
          body: open.length ? (<>
            {system}
            <div className="notification-list">
              {open.map(x => (
                <Link key={x.id} to={`/alertas/${x.id}`}>
                  <div className="justify-between"><h3>{x.title}</h3><Badge tone={x.severity === 'critical' ? 'danger' : 'warning'}>{x.severity === 'critical' ? 'Prioritário' : 'Atenção'}</Badge></div>
                  <p>{x.time} · {cameras.find(c => c.id === x.cameraId)?.name || 'Câmera'}{api.mode === 'mock' ? ' · Evento demonstrativo' : ''}</p>
                </Link>
              ))}
            </div>
          </>) : system ?? <EmptyState title="Tudo em dia" description="Nenhum alerta aberto." />,
          footer: <Button to="/alertas" variant="primary">Ver central de alertas</Button>
        });
      },
      async selectUnit() {
        const [{ cameras }, companies] = await Promise.all([loadCameras(), load('companies')]);
        const units = [...new Set([...companies.map(x => x.name), ...cameras.map(x => x.unit)].filter(Boolean))];
        openModal({
          title: 'Explorar uma unidade',
          body: <>
            <p style={{ marginBottom: 15 }}>Selecione uma unidade para consultar suas câmeras.</p>
            <div className="command-results">
              <Link className="command-result" to="/cameras"><Icon name="grid" size={18} /><span>Todas as unidades</span><Badge>{cameras.length} câmeras</Badge></Link>
              {units.map(unit => (
                <Link key={unit} className="command-result" to={`/cameras?unit=${encodeURIComponent(unit)}`}>
                  <Icon name="building" size={18} /><span>{unit}</span><Badge>{cameras.filter(c => c.unit === unit).length} câmeras</Badge>
                </Link>
              ))}
            </div>
          </>
        });
      },
      openSearch() { openModal({ title: 'Encontre o que precisa', body: <GlobalSearch /> }); },
      openHelp(mobile = false) {
        openModal({
          title: 'Conheça seu projeto',
          body: (
            <div className="stack">
              <p>{mobile ? 'Explore os módulos pela barra inferior e pela página Mais' : 'Explore os módulos pelo menu'}, busque câmeras e eventos, personalize mosaicos e teste os formulários.{api.mode === 'mock' ? ' As alterações ficam neste navegador.' : ''}</p>
              {api.mode === 'mock' && <div className="callout callout-info"><Icon name="info" /><span>Todos os registros e imagens são demonstrativos. Câmeras, e-mail, telefonia, biometria e infraestrutura reais não estão conectados.</span></div>}
              <div className="grid-2">
                <Button to="/mapa-de-telas" icon="layout">Mapa de todas as telas</Button>
                <Button to="/design-system" icon="sliders">Sistema de design</Button>
                <Button to="/login" icon="lock">Ver tela de login</Button>
                {api.mode === 'mock' && <Button icon="download" onClick={exportDemo}>Exportar dados locais</Button>}
              </div>
            </div>
          ),
          footer: <>
            {api.mode === 'mock' && <Button variant="ghost" onClick={resetDemo}>Restaurar demonstração</Button>}
            <Button variant="primary" onClick={closeModal}>Continuar explorando</Button>
          </>
        });
      },
      exportDemo,
      resetDemo
    };
  }, [openModal, closeModal, toast, confirm, client, navigate]);
}

/** Lupa do topo: telas e câmeras; placa ("Buscar placa ABC1D23") ou descrição ("Buscar nas imagens: …") em primeiro; vazia, as últimas buscas. */
function GlobalSearch() {
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const navigate = useNavigate();
  const { closeModal } = useFeedback();
  const { can } = useMyPermissions();
  const { data: history } = useSearchHistory();
  const { data: cameras } = useVisibleCameras();
  const pages = appRoutes.filter(p => !p.path.includes(':') && p.path !== '/404');
  const text = q.trim();
  const intent = globalIntent(text);
  const lead: GlobalOption[] = [];
  if (intent?.kind === 'plate' && can('plates.view')) lead.push({ key: 'intent', to: `/ocr-lpr/busca?placa=${encodeURIComponent(intent.plate)}`, icon: 'plate', label: <>Buscar placa <b className="mono">{intent.plate}</b></>, hint: 'Busca de placas' });
  if (intent?.kind === 'description' && can('search.description')) lead.push({ key: 'intent', to: `/busca?q=${encodeURIComponent(intent.text)}`, icon: 'search', label: <>Buscar nas imagens: <b>{intent.text}</b></>, hint: 'Buscar nas gravações' });
  const recent: GlobalOption[] = text ? [] : (history ?? [])
    .filter(r => (r.kind === 'plates' ? can('plates.view') : can('search.description')))
    .slice(0, RECENT_SEARCHES)
    .map(r => ({
      key: `recent-${r.id}`, to: r.kind === 'plates' ? `/ocr-lpr/busca?busca=${encodeURIComponent(r.id)}` : `/busca?busca=${encodeURIComponent(r.id)}`,
      icon: r.kind === 'plates' ? 'plate' : r.kind === 'photo' ? 'camera' : 'search', label: r.saved && r.name ? r.name : r.label,
      hint: `${r.saved ? 'Salva · ' : ''}${brDay(r.at) === brDay(nowIso()) ? `hoje ${brClock(r.at)}` : brDateTime(r.at)}`
    }));
  const screens: GlobalOption[] = filterRows(pages, text, ['title', 'section', 'path']).slice(0, text ? 14 : 8)
    .map(p => ({ key: `page-${p.path}`, to: p.path, icon: 'layout', label: p.title, hint: p.section }));
  const cams: GlobalOption[] = text ? filterRows(cameras, text, ['name', 'unit']).slice(0, 4).map(c => ({ key: `cam-${c.id}`, to: `/cameras/${c.id}`, icon: 'camera', label: c.name, hint: c.unit })) : [];
  const sections: Array<[string, GlobalOption[]]> = [['', lead], ['Buscas recentes', recent], [text ? 'Telas' : 'Telas e módulos', screens], ['Câmeras', cams]];
  const options = sections.flatMap(([, list]) => list);
  const current = Math.min(active, Math.max(0, options.length - 1));
  const go = (o: GlobalOption) => { closeModal(); navigate(o.to); };
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!options.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = (current + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
      setActive(next);
      document.getElementById(`gs-opt-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); go(options[current]); }
  };
  let index = -1;
  return <>
    <label htmlFor="global-query" className="sr-only">Pesquisar telas, câmeras, placas e imagens</label>
    <input id="global-query" className="command-search" placeholder="Telas, câmeras, uma placa ou “carro vermelho”…" autoComplete="off" value={q}
      onChange={e => { setQ(e.target.value); setActive(0); }} onKeyDown={onKey} autoFocus role="combobox" aria-expanded={options.length > 0}
      aria-controls="command-results" aria-autocomplete="list" aria-activedescendant={options.length ? `gs-opt-${current}` : undefined} />
    <div id="command-results" className="command-results" role="listbox" aria-label="Resultados">
      {options.length ? sections.map(([title, list]) => list.length ? (
        <div key={title || 'lead'} role="group" aria-label={title || 'Busca sugerida'} className="bp-gs-group">
          {title && <div className="bp-gs-title" aria-hidden="true">{title}</div>}
          {list.map(o => {
            const i = ++index;
            return (
              <Link key={o.key} id={`gs-opt-${i}`} role="option" aria-selected={i === current} tabIndex={-1}
                className={`command-result${i === current ? ' bp-gs-active' : ''}${o.key === 'intent' ? ' bp-gs-intent' : ''}`} to={o.to}
                onMouseEnter={() => setActive(i)} onClick={() => closeModal()}>
                <span><Icon name={o.icon} size={16} /> &nbsp; {o.label}</span><small>{o.hint}</small>
              </Link>
            );
          })}
        </div>
      ) : null) : <EmptyState title="Nada encontrado" description="Tente outro termo de busca." />}
    </div>
  </>;
}

interface GlobalOption { key: string; to: string; icon: string; label: React.ReactNode; hint: string }
