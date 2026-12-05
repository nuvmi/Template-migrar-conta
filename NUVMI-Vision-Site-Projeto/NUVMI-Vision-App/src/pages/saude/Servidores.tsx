// Servidores de vídeo (Passo 5): /servidores (um cartão por servidor) e /servidores/:id (abas).
// Equipe NUVMI vê todos; parceiro com servidor próprio vê só os dele (a API já filtra).
// Quando o dado não chega há mais de 2 min, a tela diz "Sem dados há X min" e mostra "—", nunca 0%.
import { useState } from 'react';
import { Navigate, useParams } from 'react-router';
import { useCollection, useHealthActions, useHealthPolling, useSession, useSettings } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Button, Card, EmptyState, Loading, PageHeader, Tabs } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam } from '../../hooks/useQueryParams';
import { BackLink, isDemo } from '../administracao/shared';
import { CamerasTab } from './servidores/Cameras';
import { DiskTab, policyOf } from './servidores/Disk';
import { OverviewTab } from './servidores/Overview';
import { ServicesTab } from './servidores/Services';
import { Advice, ServerCard, StateBadge, integer, serverFacts, serverPath, useNow } from './servidores/parts';

/* ---------- Lista ---------- */

export function ServersPage() {
  useHealthPolling(30_000);
  const now = useNow();
  const { data: servers, isLoading } = useCollection('videoServers');
  const { data: cameras } = useCollection('cameras');
  const { data: session } = useSession();
  const { data: settings } = useSettings();
  const { threshold } = policyOf(settings);
  const partner = session?.user.tier === 'revenda';

  if (isLoading) return <Loading />;
  const facts = servers.map(s => serverFacts(s, servers, cameras, now));
  const stale = facts.filter(f => f.stale).length;
  const filling = facts.filter(f => f.full !== null).length;
  const attention = facts.filter(f => f.state === 'warning' && f.full === null).length;
  const slots = facts.filter(f => !f.stale).reduce((t, f) => t + f.slots, 0);

  return (
    <div className="section-stack sv-page">
      <PageHeader title="Servidores de vídeo"
        description={partner ? 'Capacidade e folga de disco do seu servidor. Quando um número não chega, a tela diz há quanto tempo.'
          : 'Capacidade, folga de disco e câmeras de cada servidor. Quando um número não chega, a tela diz há quanto tempo, em vez de mostrar zero.'} />
      {servers.length ? (
        <>
          <ul className="sv-summary" aria-label="Resumo">
            <li><strong>{servers.length}</strong> {servers.length === 1 ? 'servidor' : 'servidores'}</li>
            {stale > 0 && <li className="is-danger"><strong>{stale}</strong> sem dados</li>}
            {filling > 0 && <li className="is-warning"><strong>{filling}</strong> com disco enchendo</li>}
            {attention > 0 && <li className="is-warning"><strong>{attention}</strong> com serviço em atenção</li>}
            <li><strong>{integer.format(slots)}</strong> vagas para câmeras novas</li>
          </ul>
          <div className="sv-grid">
            {servers.map(s => <ServerCard key={s.id} server={s} all={servers} cameras={cameras} now={now} threshold={threshold} />)}
          </div>
          {isDemo() && <p className="sv-demo-note">Demonstração: os números dos servidores são simulados.</p>}
        </>
      ) : (
        <Card><EmptyState title="Nenhum servidor para mostrar" description="Os servidores aparecem aqui para a equipe NUVMI e para parceiros com servidor próprio." /></Card>
      )}
    </div>
  );
}

/* ---------- Detalhe ---------- */

const tabs = { geral: 'Visão geral', disco: 'Disco', cameras: 'Câmeras', servicos: 'Serviços' } as const;
type TabKey = keyof typeof tabs;

export function ServerDetailPage() {
  useHealthPolling(30_000);
  const { id } = useParams();
  const now = useNow();
  const raw = useQueryParam('aba');
  const tab: TabKey = Object.hasOwn(tabs, raw) ? (raw as TabKey) : 'geral';
  const { data: servers, isLoading } = useCollection('videoServers');
  const { data: cameras } = useCollection('cameras');
  const { data: session } = useSession();
  const { data: settings } = useSettings();
  const { threshold } = policyOf(settings);

  if (isLoading) return <Loading />;
  const server = servers.find(s => s.id === id);
  if (!server) return (
    <div className="section-stack sv-page">
      <BackLink to="/servidores" label="Todos os servidores" />
      <PageHeader title="Servidor não encontrado" description="Confira o endereço ou escolha um servidor da lista." />
      <Card><EmptyState title="Servidor não encontrado" description="Ele não existe ou não está liberado para você." action={<Button to="/servidores" icon="chevronLeft">Voltar à lista</Button>} /></Card>
    </div>
  );
  const f = serverFacts(server, servers, cameras, now);
  const platform = session?.user.tier === 'plataforma';

  return (
    <div className="section-stack sv-page">
      <BackLink to="/servidores" label="Todos os servidores" />
      <PageHeader title={server.name} actions={<StateBadge server={server} now={now} />}
        description={`${server.region} · ${integer.format(f.count)} de ${integer.format(server.cameraLimit)} câmeras · ${f.stale ? `último dado às ${f.lastClock}` : `atualizado às ${f.lastClock}`}`} />
      {(f.stale || f.full !== null || f.advice.tone !== 'success') && (
        <Advice tone={f.advice.tone}>{f.advice.text}</Advice>
      )}
      <Tabs items={(Object.keys(tabs) as TabKey[]).map(t => ({ label: tabs[t], to: `${serverPath(server.id)}?aba=${t}`, active: tab === t }))} />
      {tab === 'geral' && <OverviewTab server={server} facts={f} threshold={threshold} />}
      {tab === 'disco' && <DiskTab server={server} facts={f} canEditPolicy={platform} />}
      {tab === 'cameras' && <CamerasTab server={server} servers={servers} cameras={cameras} />}
      {tab === 'servicos' && <ServicesTab server={server} stale={f.stale} lastClock={f.lastClock} />}
      <DemoSwitch serverId={server.id} stale={f.stale} />
    </div>
  );
}

/** Só na demonstração: faz o servidor parar de mandar dados, ou voltar. */
function DemoSwitch({ serverId, stale }: { serverId: string; stale: boolean }) {
  const { simulate } = useHealthActions();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  if (!simulate) return null;
  const run = async () => {
    setBusy(true);
    try {
      await simulate(stale ? 'server_back' : 'server_silent', serverId);
      toast(stale ? 'Servidor voltou a mandar dados.' : 'Servidor parou de mandar dados. Veja como a tela fica.', 'info');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível simular.', 'danger'); }
    finally { setBusy(false); }
  };
  return (
    <p className="sv-demo-note">
      Demonstração:{' '}
      <button type="button" className="sv-demo-link" disabled={busy} onClick={run}>{stale ? 'Simular: voltar a mandar dados' : 'Simular: servidor sem dados'}</button>
    </p>
  );
}

/* ---------- Endereços antigos ---------- */

/** /servidor e /armazenamento: equipe e parceiro com servidor vão para /servidores; os demais, para /saude. */
export function LegacyInfraRedirect() {
  const { data: session, isLoading } = useSession();
  const { can } = useMyPermissions();
  if (isLoading || !session) return <Loading />;
  return <Navigate to={session.user.platformAccess && can('server.view') ? '/servidores' : '/saude'} replace />;
}
