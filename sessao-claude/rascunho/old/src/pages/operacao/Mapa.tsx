// Mapa (/mapa). Conversão de mapPage em web/operacao.js (igual no celular).
import type { CSSProperties } from 'react';
import type { Camera } from '../../api/types';
import { CameraTile } from '../../components/CameraTile';
import { Badge, Button, Card, EmptyState, Icon, PageHeader } from '../../components/ui';
import { useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { cx } from '../../lib/core';
import { CameraFilters, StatusBadge, cameraPath, cameraStatuses, hasLocation, link, statusKeys, useCameraMatches } from './shared';

const allowedZooms = [1, 1.3, 1.6, 2];

function mapPoints(all: Camera[]) {
  const latitudes = all.map(camera => Number(camera.lat)), longitudes = all.map(camera => Number(camera.lng));
  const minLat = Math.min(...latitudes), maxLat = Math.max(...latitudes), minLng = Math.min(...longitudes), maxLng = Math.max(...longitudes);
  // Pequenos deslocamentos fixos deixam câmeras no mesmo ponto selecionáveis uma a uma.
  return all.map((camera, index) => {
    const duplicates = all.slice(0, index).filter(item => Number(item.lat) === Number(camera.lat) && Number(item.lng) === Number(camera.lng)).length;
    const dx = duplicates ? Math.cos(duplicates * 2.4) * Math.min(10, 2.75 * Math.sqrt(duplicates)) : 0;
    const dy = duplicates ? Math.sin(duplicates * 2.4) * Math.min(10, 2.75 * Math.sqrt(duplicates)) : 0;
    return {
      camera,
      x: (maxLng === minLng ? 50 : 16 + 68 * (Number(camera.lng) - minLng) / (maxLng - minLng)) + dx,
      y: (maxLat === minLat ? 50 : 20 + 59 * (maxLat - Number(camera.lat)) / (maxLat - minLat)) + dy
    };
  });
}

function MapDrawing() {
  const major = 'M0 163C129 133 189 143 262 98S406 32 494 71s163 37 325-12M121 -15c45 156 45 221 79 310s87 154 99 270M-4 424l205-55 146-101 129-43 153 13 190-48M578-13l70 216 60 178 54 177M365 560c43-102 74-151 175-171s149-15 275-105';
  return (
    <svg aria-hidden="true" className="op-map-base" viewBox="0 0 810 550" preserveAspectRatio="none">
      <defs><pattern id="op-map-grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" fill="none" stroke="currentColor" strokeWidth=".65" opacity=".5" /></pattern></defs>
      <rect width="810" height="550" fill="url(#op-map-grid)" />
      <g className="op-map-parks"><path d="M0 0h173l-15 114L0 142zM349 139l85-14 44 68-32 45-73-18zM610 0h200v72l-66 33-119-11zM659 364l151-22v208H690l-31-109zM141 416l82 23 18 111H76l22-79z" /></g>
      <path className="op-map-water" d="M-20 375C62 318 135 343 184 306S276 214 347 264s93 120 154 60 87-102 153-91 123 32 178-8" />
      <g className="op-map-minor"><path d="M16 189l247-60 93-136M41 231l232-58 106-151M58 276l249-65 91-143M82 314l218-57M113 407l155-68 81-89M175 497l199-99 114-109M184 546l211-115 132-106M262 549l184-91 176-160M332 550l183-93 130-117M478 550l103-72 71-88M37 0l118 550M94 0l102 445M179 0l104 550M239 0l100 550M307 0l109 550M367 0l126 509M421 0l151 534M483 0l150 540M549 0l155 550M613 0l149 550M683 0l127 458M740 0l70 246M488 135l330-61M550 174l269-49M596 208l225-45M514 369l311-65M559 414l268-58M604 458l213-44M642 503l178-40M503 93l315-57M5 477l120-56M0 520l160-69M0 78l179-39" /></g>
      <g className="op-map-major"><path d={major} /></g>
      <g className="op-map-road"><path d={major} /></g>
    </svg>
  );
}

export function MapaPage() {
  const { cameras, matches: filtered } = useCameraMatches();
  const setQuery = useSetQuery();
  const requestedId = useQueryParam('camera');
  const requestedZoom = Number(useQueryParam('zoom'));
  const available = cameras.filter(hasLocation);
  const matches = filtered.filter(hasLocation);
  const requested = cameras.find(camera => camera.id === requestedId);
  const unmapped = requested && !hasLocation(requested) ? requested : null;
  const selected = matches.find(camera => camera.id === requested?.id) || (unmapped ? null : matches[0]);
  const points = mapPoints(available).filter(point => matches.some(m => m.id === point.camera.id));
  const focus = points.find(point => point.camera.id === selected?.id);
  const zoom = allowedZooms.includes(requestedZoom) ? requestedZoom : 1;
  const zoomIndex = allowedZooms.indexOf(zoom);
  const select = (id: string) => setQuery({ camera: id });

  return (
    <div className="section-stack">
      <PageHeader title="Mapa" description="Localize os pontos de vídeo e acompanhe o estado de cada câmera."
        actions={<Button to="/cameras" icon="camera" variant="secondary">Inventário de câmeras</Button>} />
      <div className="op-map-layout">
        <div className="section-stack">
          <section className="card op-map-card">
            <div className="op-map-toolbar"><CameraFilters cameras={cameras} /></div>
            <div className="op-map-view">
              <div className="op-map-layer" style={{ '--op-zoom': zoom, '--op-origin': `${focus?.x ?? 50}% ${focus?.y ?? 50}%` } as CSSProperties}>
                <MapDrawing />
                {points.map(({ camera, x, y }) => {
                  const status = statusKeys.includes(camera.status) ? camera.status : 'offline';
                  return (
                    <button key={camera.id} type="button" className={`op-map-pin op-map-pin-${status}`} aria-pressed={camera.id === selected?.id}
                      aria-label={`${camera.name} · ${cameraStatuses[status].label}`} title={camera.name} style={{ left: `${x}%`, top: `${y}%` }}
                      onClick={() => select(camera.id)}><Icon name="camera" size={16} /></button>
                  );
                })}
              </div>
              <div className="op-map-controls" aria-label="Zoom do mapa">
                <button type="button" aria-label="Aproximar" disabled={zoomIndex === 3} onClick={() => setQuery({ zoom: allowedZooms[zoomIndex + 1] })}><Icon name="plus" size={18} /></button>
                <button type="button" aria-label="Afastar" disabled={zoomIndex === 0} onClick={() => setQuery({ zoom: allowedZooms[zoomIndex - 1] })}><span aria-hidden="true">−</span></button>
                <button type="button" aria-label="Restaurar zoom" disabled={zoom === 1} onClick={() => setQuery({ zoom: 1 })}><Icon name="refresh" size={17} /></button>
              </div>
              <div className="op-map-caption"><span><Icon name="map" size={14} /> Mapa esquemático</span><span className="mono">{Math.round(zoom * 100)}%</span></div>
            </div>
            <div className="op-map-footer">
              {Object.entries(cameraStatuses).map(([status, item]) => <span key={status}><i className={`op-dot op-dot-${status}`} />{item.label}</span>)}
              <span className="op-map-total">{available.length} de {cameras.length} com coordenadas</span>
            </div>
          </section>
          {selected ? (
            <Card title={selected.name} action={<StatusBadge camera={selected} />}>
              <div className="op-map-preview">
                <CameraTile camera={selected} compact link={false} />
                <div>
                  <p className="muted small">{selected.location}</p>
                  <div className="op-map-preview-actions">
                    <Button to={cameraPath(selected.id)} icon="arrowUpRight" variant="secondary">Detalhes</Button>
                    <Button to={link('/ao-vivo', { camera: selected.id, layout: 1 })} icon="video" variant="secondary">Ao vivo</Button>
                  </div>
                </div>
              </div>
            </Card>
          ) : unmapped ? (
            <Card title={unmapped.name} action={<Button to={cameraPath(unmapped.id) + '/editar'} icon="edit" variant="secondary">Editar localização</Button>}>
              <p className="muted">Esta câmera ainda não tem coordenadas para exibição no mapa.</p>
            </Card>
          ) : null}
        </div>
        <Card title="Câmeras no mapa" action={<Badge>{String(matches.length)}</Badge>}>
          {matches.length ? (
            <div className="op-map-list">
              {matches.map(camera => <CameraChoice key={camera.id} camera={camera} active={camera.id === selected?.id} onSelect={select} />)}
            </div>
          ) : <EmptyState title="Nenhuma câmera no mapa" description="Ajuste os filtros ou adicione coordenadas ao cadastro da câmera." />}
        </Card>
      </div>
    </div>
  );
}

export function CameraChoice({ camera, active, onSelect }: { camera: Camera; active: boolean; onSelect: (id: string) => void }) {
  return (
    <button type="button" className={cx('op-camera-choice', active && 'active')} aria-pressed={active} onClick={() => onSelect(camera.id)}>
      <i className={`op-dot op-dot-${camera.status}`} /><span><strong>{camera.name}</strong><small>{camera.unit}</small></span><Icon name="chevronRight" size={16} />
    </button>
  );
}
