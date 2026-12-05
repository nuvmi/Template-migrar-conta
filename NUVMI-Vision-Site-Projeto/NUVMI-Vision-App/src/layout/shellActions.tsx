// Ações do topo e do menu: notificações, unidade, busca global, ajuda, exportar e restaurar dados de exemplo.
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { keys } from '../api/hooks';
import type { CollectionName, Collections, Session } from '../api/types';
import { useFeedback } from '../components/feedback';
import { Badge, Button, EmptyState, Icon } from '../components/ui';
import { useVisibleCameras } from '../hooks/useVisibleCameras';
import { withoutHidden } from '../hooks/useVisibleEvents';
import { downloadText, filterRows } from '../lib/core';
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

function GlobalSearch() {
  const [q, setQ] = useState('');
  const { data: cameras } = useVisibleCameras();
  const pages = appRoutes.filter(p => !p.path.includes(':') && p.path !== '/404');
  const items = filterRows(pages, q, ['title', 'section', 'path']).slice(0, 14);
  const cams = q ? filterRows(cameras, q, ['name', 'unit']).slice(0, 4) : [];
  return <>
    <label htmlFor="global-query" className="sr-only">Pesquisar telas e câmeras</label>
    <input id="global-query" className="command-search" placeholder="Buscar telas, câmeras e módulos…" autoComplete="off" value={q} onChange={e => setQ(e.target.value)} autoFocus />
    <div id="command-results" className="command-results">
      {items.length + cams.length ? <>
        {items.map(p => <Link key={p.path} className="command-result" to={p.path}><span><Icon name="layout" size={16} /> &nbsp; {p.title}</span><small>{p.section}</small></Link>)}
        {cams.map(c => <Link key={c.id} className="command-result" to={`/cameras/${c.id}`}><span><Icon name="camera" size={16} /> &nbsp; {c.name}</span><small>{c.unit}</small></Link>)}
      </> : <EmptyState title="Nada encontrado" description="Tente outro termo de busca." />}
    </div>
  </>;
}
