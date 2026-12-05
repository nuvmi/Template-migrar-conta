// Mapa (/mapa, Passo 9.1): câmeras na posição real, cor pelo estado, grupos que se abrem com zoom, cone e janelinha.
// Filtro "Onde" (o mesmo seletor de todas as telas) e filtro de estado; lista ao lado sincronizada com o mapa.
import { useMemo, useRef } from 'react';
import { useCollection } from '../../api/hooks';
import type { Camera } from '../../api/types';
import { CameraMap, estadoLabels } from '../../components/map';
import { camerasToGeo } from '../../components/map/geo';
import { WherePicker } from '../../components/WherePicker';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { cx } from '../../lib/core';
import { cameraPath, cameraStatuses, hasLocation } from './shared';

const stateFilters: Array<{ value: string; label: string }> = [
  { value: '', label: 'Todos' }, { value: 'online', label: 'Online' }, { value: 'offline', label: 'Offline' }, { value: 'error', label: 'Com falha' }
];

export function MapaPage() {
  const { data: cameras, isLoading } = useVisibleCameras();
  const points = useCollection('points').data;
  const companies = useCollection('companies').data;
  const { can } = useMyPermissions();
  const mobile = useIsMobile();
  const setQuery = useSetQuery();
  const status = useQueryParam('status');
  const where = useQueryParam('onde');
  const selectedId = useQueryParam('camera') || null;
  const mapRef = useRef<HTMLElement>(null);

  const whereIds = useMemo(() => where.split(',').filter(Boolean), [where]);
  const matches = useMemo(() => cameras.filter(c => (!whereIds.length || whereIds.includes(c.id)) && (!status || c.status === status)), [cameras, whereIds, status]);
  const geo = useMemo(() => camerasToGeo(matches.filter(hasLocation), points, companies), [matches, points, companies]);
  const mapped = useMemo(() => new Set(geo.map(g => g.id)), [geo]);
  const unmapped = matches.filter(c => !mapped.has(c.id));
  const pointName = (c: Camera) => (c.pointId && points.find(p => p.id === c.pointId)?.name) || c.point || c.unit;
  const requested = cameras.find(c => c.id === selectedId) ?? null;

  const select = (id: string | null, fromList = false) => {
    setQuery({ camera: id });
    if (fromList && mobile && id && mapped.has(id)) mapRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const header = <PageHeader title="Mapa" description="Câmeras na posição real, com a cor do estado. Toque num pino para ver a prévia."
    actions={<Button to="/cameras" icon="camera" variant="secondary">Inventário de câmeras</Button>} />;
  if (isLoading) return <div className="section-stack">{header}<Loading /></div>;
  if (!cameras.length) {
    return <div className="section-stack">{header}<EmptyState title="Nenhuma câmera para mostrar" description="Quando houver câmeras que você pode ver, elas aparecem aqui no mapa." /></div>;
  }

  return (
    <div className="section-stack">
      {header}
      <div className="nm-page">
        <section className="card nm-page-map" ref={mapRef} aria-label="Mapa das câmeras">
          <div className="nm-page-tools">
            <WherePicker cameras={cameras} value={whereIds} onChange={ids => setQuery({ onde: ids.join(','), camera: null })} />
            <div className="segmented nm-page-states" role="group" aria-label="Estado">
              {stateFilters.map(f => (
                <button key={f.value} type="button" className={cx(status === f.value && 'active')} aria-pressed={status === f.value} onClick={() => setQuery({ status: f.value, camera: null })}>
                  {f.value && <i className={`nm-dot nm-state-${f.value === 'error' ? 'falha' : f.value}`} aria-hidden="true" />}{f.label}
                </button>
              ))}
            </div>
          </div>
          {geo.length ? (
            <CameraMap cameras={geo} height={mobile ? 380 : 'clamp(26rem, 62vh, 40rem)'} cluster showCones popup label="Mapa das câmeras"
              selectedId={selectedId && mapped.has(selectedId) ? selectedId : null} onSelect={id => select(id)} />
          ) : (
            <div className="nm-page-empty"><EmptyState title="Nenhuma câmera no mapa" description="Nenhuma câmera com posição passa por esses filtros. Ajuste o “Onde” ou o estado." /></div>
          )}
          <div className="nm-page-legend">
            {(['online', 'offline', 'falha'] as const).map(s => <span key={s}><i className={`nm-dot nm-state-${s}`} />{estadoLabels[s]}</span>)}
            <span><i className="nm-legend-group" aria-hidden="true">4</i>grupo de câmeras</span>
            <span className="nm-page-count"><strong>{geo.length} de {matches.length}</strong> com posição</span>
          </div>
        </section>
        <Card title="Câmeras no mapa" action={<Badge tone={geo.length === matches.length ? 'success' : 'warning'}>{`${geo.length} de ${matches.length}`}</Badge>} className="nm-page-list">
          {requested && !mapped.has(requested.id) && (
            <div className="nm-page-nopos">
              <p><Icon name="info" size={15} /><span><strong>{requested.name}</strong> ainda não tem posição no mapa.</span></p>
              {can('cameras.manage') && <Button to={`${cameraPath(requested.id)}/editar?etapa=localizacao`} icon="map" className="btn-sm">Definir no mapa</Button>}
            </div>
          )}
          {matches.length ? (
            <ul className="nm-page-cams">
              {matches.filter(c => mapped.has(c.id)).map(c => {
                const active = c.id === selectedId;
                const state = cameraStatuses[c.status] ?? cameraStatuses.offline;
                return (
                  <li key={c.id}>
                    <button type="button" className={cx('nm-page-cam', active && 'active')} aria-pressed={active} onClick={() => select(active ? null : c.id, true)}>
                      <i className={`nm-dot nm-state-${c.status === 'online' ? 'online' : c.status === 'error' ? 'falha' : 'offline'}`} aria-hidden="true" />
                      <span><strong>{c.name}</strong><small>{pointName(c)}{c.status !== 'online' ? ` · ${state.label.toLowerCase()}` : ''}</small></span>
                      <Icon name="chevronRight" size={16} />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <EmptyState title="Nenhuma câmera" description="Ajuste o “Onde” ou o estado." />}
          {unmapped.length > 0 && (
            <div className="nm-page-unmapped">
              <p className="nm-page-sub">Sem posição ({unmapped.length})</p>
              <ul className="nm-page-cams">
                {unmapped.map(c => (
                  <li key={c.id}>
                    <div className="nm-page-cam is-static">
                      <i className="nm-dot nm-state-offline" aria-hidden="true" />
                      <span><strong>{c.name}</strong><small>{pointName(c)}</small></span>
                      {can('cameras.manage') && <Button to={`${cameraPath(c.id)}/editar?etapa=localizacao`} variant="ghost" className="btn-sm" aria-label={`Definir posição de ${c.name}`}>Definir</Button>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="nm-page-note"><Icon name="lock" size={13} />O serviço de mapa recebe só o pedaço do mapa na tela. Nomes, placas e eventos ficam na NUVMI.</p>
        </Card>
      </div>
    </div>
  );
}

/** Escolha de câmera em lista (usada também no Ao vivo). */
export function CameraChoice({ camera, active, onSelect }: { camera: Camera; active: boolean; onSelect: (id: string) => void }) {
  return (
    <button type="button" className={cx('op-camera-choice', active && 'active')} aria-pressed={active} onClick={() => onSelect(camera.id)}>
      <i className={`op-dot op-dot-${camera.status}`} /><span><strong>{camera.name}</strong><small>{camera.unit}</small></span><Icon name="chevronRight" size={16} />
    </button>
  );
}
