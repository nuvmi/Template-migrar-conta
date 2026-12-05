// /saude — Painel de saúde das câmeras: o que está fora do ar ou gravando mal, em ordem de urgência, e quem cuida.
// Estado no endereço: ?filtro= (card ou chip), ?unidade=empresa|unidade, ?aba=chamados, ?chamado=<id> (janela do chamado).
import { useCallback } from 'react';
import { api } from '../../api';
import { useHealthPolling } from '../../api/hooks';
import { Button, Icon, PageHeader, Tabs } from '../../components/ui';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useMyPermissions } from '../../hooks/usePermissions';
import { agoText } from '../../lib/health';
import { AttentionList } from './painel/AttentionList';
import { DailyBars, UnitAvailability } from './painel/Availability';
import { MonthlyReportLine } from './painel/ReportSettings';
import { DownMapCard, MissingPointCard } from './painel/OrgCards';
import { RetentionCard } from './painel/Retention';
import { SimulateMenu } from './painel/SimulateMenu';
import { SummaryCards } from './painel/SummaryCards';
import { TicketDialog } from './painel/TicketDetail';
import { TicketsList } from './painel/TicketsList';
import { filterLabels, unitKey, useHealthData, useTick, type HealthFilter } from './painel/useHealthData';
import { useHealthAbilities } from './shared';

const STALE_MS = 2 * 60_000;
const filters = Object.keys(filterLabels) as HealthFilter[];

function UpdatedAt({ at }: { at: number }) {
  useTick(5_000);
  if (!at) return null;
  return <span className="hl-updated"><span className="hl-live-dot" aria-hidden="true" />Atualizado {agoText(new Date(at).toISOString(), new Date().toISOString())}</span>;
}

export function HealthPage() {
  useHealthPolling(30_000);
  const mobile = useIsMobile();
  const data = useHealthData();
  const abilities = useHealthAbilities();
  const { can } = useMyPermissions();
  const setQuery = useSetQuery();
  const rawFilter = useQueryParam('filtro') as HealthFilter;
  const filter = filters.includes(rawFilter) ? rawFilter : '';
  const unit = useQueryParam('unidade');
  const tab = useQueryParam('aba') === 'chamados' ? 'chamados' : 'painel';
  const ticketId = useQueryParam('chamado');
  const closeTicket = useCallback(() => setQuery({ chamado: '' }), [setQuery]);
  const openTicket = (id: string) => setQuery({ chamado: id });

  const user = data.user;
  const platform = user?.tier === 'plataforma';
  const client = !!user?.companyId && user.tier !== 'revenda' && !platform;
  const stale = data.updatedAt > 0 && Date.now() - data.updatedAt > STALE_MS;
  const unitCam = unit ? data.cameras.find(c => unitKey(c) === unit) : undefined;
  const unitName = unitCam ? data.placeOf(unitCam) : null;
  const openTickets = data.tickets.filter(t => t.status !== 'resolved').length;
  const reportCompanies = data.companies.filter(c => data.cameras.some(cam => cam.companyId === c.id));
  const demoTools = api.mode === 'mock' && (platform || can('health.maintenance') || can('health.tickets'));

  return (
    <div className="hl-page">
      <PageHeader title="Saúde das câmeras" description="O que está fora do ar ou gravando mal, em ordem de urgência, e quem está cuidando."
        actions={<>
          <UpdatedAt at={data.updatedAt} />
          {demoTools && <SimulateMenu data={data} />}
          {abilities.report && <Button to="/saude/relatorio" icon="file">Relatório de disponibilidade</Button>}
        </>} />

      {stale && (
        <div className="callout callout-warning hl-stale" role="status">
          <Icon name="alert" size={16} />
          <p><strong>Os dados estão atrasados.</strong> A última atualização foi {agoText(new Date(data.updatedAt).toISOString(), new Date().toISOString())}. O que aparece abaixo pode não ser o estado de agora.</p>
          <Button className="btn-sm" icon="refresh" onClick={data.refetch}>Tentar de novo</Button>
        </div>
      )}
      {user?.role === 'operator' && <div className="callout callout-info hl-note"><Icon name="info" size={16} /><p>Você vê as câmeras da sua unidade. Para abrir chamado ou pôr em manutenção, fale com o coordenador.</p></div>}
      {user?.role === 'coordinator' && !platform && <div className="callout callout-info hl-note"><Icon name="users" size={16} /><p>Você vê as câmeras dos grupos que coordena.</p></div>}

      <SummaryCards summary={data.summary} filter={filter} onFilter={f => setQuery({ filtro: f, aba: '' })} />

      <Tabs items={[
        { label: 'Painel', to: '/saude', active: tab === 'painel' },
        { label: openTickets ? `Chamados (${openTickets})` : 'Chamados', to: '/saude?aba=chamados', active: tab === 'chamados' }
      ]} />

      <div className="hl-grid">
        <div className="hl-main">
          {tab === 'chamados'
            ? <TicketsList data={data} mobile={mobile} onOpen={openTicket} />
            : <AttentionList data={data} filter={filter} unit={unit} unitName={unitName} mobile={mobile}
                onFilter={f => setQuery({ filtro: f })} onClearUnit={() => setQuery({ unidade: '' })} onOpenTicket={openTicket} />}
        </div>
        <aside className="hl-aside" aria-label="Disponibilidade">
          <DailyBars data={data} />
          <UnitAvailability data={data} unit={unit} onUnit={key => setQuery({ unidade: key, aba: '' })} />
          <DownMapCard data={data} />
          <MissingPointCard />
          {client && user?.companyId && can('storage.view') && <RetentionCard data={data} companyId={user.companyId} />}
          <MonthlyReportLine companies={reportCompanies} />
        </aside>
      </div>

      {api.mode === 'mock' && <p className="hl-demo-note">Demonstração: as verificações rodam sobre leituras simuladas.{demoTools ? ' Use "Simular" para criar um problema.' : ''}</p>}
      {ticketId && <TicketDialog id={ticketId} data={data} onClose={closeTicket} />}
    </div>
  );
}
