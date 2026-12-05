// Câmeras: lista (/cameras, com rascunhos) e detalhes (/cameras/:id, em CameraDetail.tsx). O cadastro em etapas fica em CameraWizard.tsx.
// Conversão de cameraList, cameraDetail e cameraForm em web/operacao.js e mobile/operacao.js.
import { Link } from 'react-router';
import type { Camera } from '../../api/types';
import { CameraTile } from '../../components/CameraTile';
import { Badge, Button, Card, DataTable, EmptyState, Icon, PageHeader, Stat } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { CameraFilters, SearchQuery, StatusBadge, ToggleButton, cameraPath, isDemo, useCameraMatches } from './shared';

function CameraStats({ cameras }: { cameras: Camera[] }) {
  // Rascunho não é câmera no ar: fica fora do total, do online e do offline (só aparece como observação).
  const live = cameras.filter(camera => camera.status !== 'draft');
  const drafts = cameras.length - live.length;
  const count = (status: string) => live.filter(camera => camera.status === status).length;
  const meta = isDemo() ? 'Estado demonstrativo' : 'Estado atual';
  const inventory = isDemo() ? 'No inventário local' : 'No inventário';
  return (
    <div className="stats-grid op-camera-stats">
      <Stat label="Câmeras" value={live.length} meta={drafts ? `${inventory} · ${drafts} em rascunho` : inventory} icon="camera" />
      <Stat label="Online" value={count('online')} meta={meta} icon="wifi" />
      <Stat label="Offline" value={count('offline')} meta={meta} icon="power" />
      <Stat label="Com falha" value={count('error')} meta={meta} icon="alert" />
    </div>
  );
}

export function CamerasPage() {
  const mobile = useIsMobile();
  const canManage = useMyPermissions().can('cameras.manage');
  const { cameras, matches: filtered } = useCameraMatches({ includeDrafts: true });
  const setQuery = useSetQuery();
  const view = useQueryParam('view') === 'cards' ? 'cards' : 'table';
  const unit = useQueryParam('unit'), status = useQueryParam('status');
  const toggles = <>
    <ToggleButton label="Lista" icon="menu" selected={view === 'table'} onClick={() => setQuery({ view: 'table' })} />
    <ToggleButton label="Grade" icon="grid" selected={view === 'cards'} onClick={() => setQuery({ view: 'cards' })} />
  </>;
  const missing = useQueryParam('location') === 'missing';
  const activeFilters = [unit, status, missing ? 'location' : ''].filter(Boolean).length;
  const toolbar = mobile ? (
    <div className="op-toolbar op-inventory-toolbar">
      <SearchQuery placeholder="Buscar câmera, local ou endereço" />
      <details className="op-disclosure op-inventory-filters" open={activeFilters > 0 || undefined}>
        <summary><span><Icon name="filter" size={17} />Filtros e exibição</span>
          {activeFilters > 0 && <Badge tone="info">{activeFilters + (activeFilters === 1 ? ' ativo' : ' ativos')}</Badge>}
          <Icon name="chevron" size={18} /></summary>
        <div className="op-disclosure-body">
          <CameraFilters cameras={cameras} showSearch={false} drafts />
          <div className="op-filter"><span>Visualização</span><div className="segmented op-view-toggle" role="group" aria-label="Visualização">{toggles}</div></div>
        </div>
      </details>
    </div>
  ) : (
    <div className="op-toolbar"><CameraFilters cameras={cameras} drafts /><div className="segmented op-view-toggle" aria-label="Visualização">{toggles}</div></div>
  );

  const results = view === 'table' ? (
    <DataTable headers={['Câmera', 'Unidade e local', 'Estado', 'Resolução', 'Gravação', 'Ações']} empty="Nenhuma câmera corresponde aos filtros."
      rowKeys={filtered.map(c => c.id)}
      rows={filtered.map(camera => [
        <Link className="op-entity" to={cameraPath(camera.id)}><span className="op-entity-icon"><Icon name="camera" size={19} /></span><span><strong>{camera.name || 'Câmera sem nome'}</strong><small className="mono">{camera.ip || '—'}</small></span></Link>,
        <><strong>{camera.unit}</strong><small className="op-table-sub">{camera.location}</small></>,
        <StatusBadge camera={camera} />,
        <span className="mono">{camera.resolution || '—'}</span>,
        camera.status === 'draft' ? <span className="muted">Não iniciada</span> : camera.recording ? <Badge tone="info">Ativa</Badge> : <Badge>Desativada</Badge>,
        !canManage ? <Link className="link op-table-action" to={cameraPath(camera.id)} aria-label={`Abrir ${camera.name}`}>Abrir</Link>
          : camera.status === 'draft'
          ? <Link className="link op-table-action" to={cameraPath(camera.id) + '/editar'} aria-label={`Continuar cadastro de ${camera.name}`}><Icon name="edit" size={16} />Continuar</Link>
          : <Link className="link op-table-action" to={cameraPath(camera.id) + '/editar'} aria-label={`Editar ${camera.name}`}><Icon name="edit" size={16} />Editar</Link>
      ])} />
  ) : filtered.length ? (
    <div className="op-camera-cards">
      {filtered.map(camera => (
        <article key={camera.id} className="op-camera-card">
          <CameraTile camera={camera} link={false} />
          <div className="op-camera-card-info"><span><strong>{camera.unit}</strong><small>{camera.location}</small></span>
            <Link className="link" to={cameraPath(camera.id)}>Ver câmera <Icon name="arrowUpRight" size={15} /></Link></div>
        </article>
      ))}
    </div>
  ) : <EmptyState title="Nenhuma câmera encontrada" description="Ajuste os filtros para visualizar outras câmeras." />;

  const count = <Badge>{filtered.length + (filtered.length === 1 ? ' resultado' : ' resultados')}</Badge>;
  const online = cameras.filter(c => c.status === 'online').length;
  const live = cameras.filter(c => c.status !== 'draft').length;
  return (
    <div className={mobile ? 'section-stack op-inventory-page' : 'section-stack'}>
      <PageHeader title="Câmeras" description="Inventário, estado e configuração dos pontos de vídeo." actions={canManage ? <Button variant="primary" to="/cameras/nova" icon="plus">Nova câmera</Button> : undefined} />
      {mobile ? (
        <details className="op-disclosure op-inventory-summary">
          <summary><span>{live}{live === 1 ? ' câmera' : ' câmeras'} · {online} online</span><Icon name="chevron" size={18} /></summary>
          <div className="op-disclosure-body"><CameraStats cameras={cameras} /></div>
        </details>
      ) : <CameraStats cameras={cameras} />}
      <Card title={mobile ? 'Inventário' : 'Inventário de câmeras'} action={count} className={mobile ? 'op-inventory-card' : undefined}>{toolbar}{missing && (
        <div className="op-missing-filter" role="status">
          <Icon name="map" size={15} /><span>Mostrando só as câmeras <strong>sem localização</strong> no mapa.</span>
          <Button variant="ghost" className="btn-sm" onClick={() => setQuery({ location: null })}>Mostrar todas</Button>
        </div>
      )}{results}</Card>
    </div>
  );
}

// A ficha da câmera (abas Saúde, Configuração, Inteligência e Histórico) fica em CameraDetail.tsx.
export { CameraDetailPage } from './CameraDetail';
