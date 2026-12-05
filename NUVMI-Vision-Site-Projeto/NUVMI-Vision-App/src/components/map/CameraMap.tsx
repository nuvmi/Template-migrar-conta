// Mapa de câmeras (Passo 9.2, como no VMS antigo): pinos L.divIcon pela cor do estado, grupos do markercluster
// com a cor do pior estado, leque no zoom máximo, câmera escolhida maior com anel azul, e aproximar ao escolher.
// Por cima (React): cone da direção dos pinos soltos e, nos mapas pequenos, a janelinha da câmera.
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useMap } from 'react-leaflet';
import { useMyPermissions } from '../../hooks/usePermissions';
import { compass } from '../../lib/organization';
import { cx } from '../../lib/core';
import { Button, Icon } from '../ui';
import { MAP_CONFIG } from './config';
import { conePath, type MapEngine, type Point } from './engine';
import { cameraIcon, cameraText, clusterIcon, estadoLabels, type CameraMarker } from './markers';
import { MapSurface } from './Surface';
import type { CameraGeo, CameraMapProps, LatLng } from './types';

export { estadoLabels };

const enc = encodeURIComponent;

/** Prévia ilustrativa ("scene:N" na demonstração) ou imagem da câmera. */
export function CameraPreview({ camera }: { camera: Pick<CameraGeo, 'nome' | 'previaUrl'> }) {
  const scene = /^scene:(\d+)$/.exec(camera.previaUrl ?? '');
  if (scene) return <div className={`camera-scene scene-${Number(scene[1]) % 4}`} role="img" aria-label={`Imagem ilustrativa: ${camera.nome}`} />;
  if (camera.previaUrl && /^(https?:|blob:|data:image\/)/.test(camera.previaUrl)) return <img src={camera.previaUrl} alt={`Prévia: ${camera.nome}`} />;
  return <div className="nm-popup-noimg"><Icon name="camera" size={22} /></div>;
}

function CameraPopup({ camera, p, engine, onClose }: { camera: CameraGeo; p: Point; engine: MapEngine; onClose: () => void }) {
  const { can } = useMyPermissions();
  // Lugar da janelinha: acima, abaixo ou ao lado do pino; em mapa pequeno, presa embaixo.
  const W = 308, H = 304, gap = 24;
  const dock = engine.width < 520 || engine.height < H + 24;
  const style: CSSProperties = dock ? {} : (() => {
    const left = Math.max(8, Math.min(engine.width - W - 8, p.x - W / 2));
    if (p.y - gap - H >= 8) return { left, top: p.y - gap, transform: 'translateY(-100%)' };
    if (p.y + gap + H <= engine.height - 8) return { left, top: p.y + gap };
    const top = Math.max(8, Math.min(engine.height - H - 8, p.y - H / 2));
    return p.x + 30 + W <= engine.width - 8 ? { left: p.x + 30, top } : { left: Math.max(8, p.x - 30 - W), top };
  })();
  const sub = [camera.pontoNome, camera.empresaNome].filter(Boolean).join(' · ');
  const dir = camera.direcaoGraus != null ? `Direção ${Math.round(camera.direcaoGraus)}° (${compass(camera.direcaoGraus)})` : null;
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
  return (
    <div className={cx('nm-popup nm-hit', dock && 'nm-popup-dock')} style={style} role="dialog" aria-label={`Câmera ${camera.nome}`} onKeyDown={onKey}
      onPointerDown={e => e.stopPropagation()}>
      <div className="nm-popup-media">
        <CameraPreview camera={camera} />
        <span className={`nm-popup-state nm-state-${camera.estado}`}><i />{estadoLabels[camera.estado]}{camera.estado === 'online' ? ' · ao vivo' : ''}</span>
      </div>
      <div className="nm-popup-body">
        <strong className="nm-popup-title">{camera.nome}</strong>
        {sub && <small>{sub}</small>}
        {dir && <small>{dir}</small>}
      </div>
      <div className="nm-popup-actions">
        {can('live.view') && <Button to={`/ao-vivo?camera=${enc(camera.id)}&layout=1`} variant="primary" icon="play" className="btn-sm">Ao vivo</Button>}
        {can('recordings.view') && <Button to={`/gravacoes?camera=${enc(camera.id)}`} icon="film" className="btn-sm">Gravações</Button>}
        <Button to={`/cameras/${enc(camera.id)}`} className="btn-sm">Detalhes</Button>
      </div>
      <button type="button" className="nm-popup-close" aria-label="Fechar janela da câmera" onClick={onClose}><Icon name="x" size={15} /></button>
    </div>
  );
}

/** Pinos soltos na tela agora (fora de grupo), na posição em que aparecem (no leque, a posição aberta). */
type Visible = Map<string, LatLng>;

/** Pinos das câmeras: grupo do markercluster (ou camada simples) e a escolhida por cima, fora dos grupos. */
function CameraClusterLayer({ cameras, selectedId, cluster, onSelect, onVisible }: {
  cameras: CameraGeo[]; selectedId: string | null; cluster: boolean; onSelect: (id: string) => void; onVisible: (v: Visible) => void;
}) {
  const map = useMap();
  const group = useRef<L.MarkerClusterGroup | L.LayerGroup | null>(null);
  const markers = useRef(new Map<string, CameraMarker>());
  const selMarker = useRef<CameraMarker | null>(null);
  const cbs = useRef({ onSelect, onVisible });
  cbs.current = { onSelect, onVisible };

  const report = useCallback(() => {
    const g = group.current;
    const out: Visible = new Map();
    const bounds = map.getBounds().pad(0.2);
    markers.current.forEach((m, id) => {
      const shown = g instanceof L.MarkerClusterGroup ? g.getVisibleParent(m) === m : true;
      if (shown && bounds.contains(m.getLatLng())) { const ll = m.getLatLng(); out.set(id, { lat: ll.lat, lng: ll.lng }); }
    });
    if (selMarker.current?.camera) { const ll = selMarker.current.getLatLng(); out.set(selMarker.current.camera.id, { lat: ll.lat, lng: ll.lng }); }
    cbs.current.onVisible(out);
  }, [map]);

  useEffect(() => {
    const g: L.MarkerClusterGroup | L.LayerGroup = cluster
      ? L.markerClusterGroup({ spiderfyOnMaxZoom: true, showCoverageOnHover: false, zoomToBoundsOnClick: true, maxClusterRadius: 52, iconCreateFunction: clusterIcon, spiderLegPolylineOptions: { weight: 1.5, color: '#5f6f6b', opacity: 0.6 } })
      : L.layerGroup();
    g.addTo(map);
    group.current = g;
    const later = () => window.setTimeout(report, 0);
    map.on('zoomend moveend', later);
    g.on('animationend spiderfied unspiderfied', later);
    return () => { map.off('zoomend moveend', later); g.off(); g.remove(); group.current = null; };
  }, [map, cluster, report]);

  useEffect(() => {
    const g = group.current;
    if (!g) return;
    g.clearLayers();
    markers.current.clear();
    selMarker.current?.remove();
    selMarker.current = null;
    const make = (c: CameraGeo, selected: boolean) => {
      const m = L.marker([c.lat, c.lng], { icon: cameraIcon(c, selected), keyboard: true, title: c.nome, riseOnHover: true, zIndexOffset: selected ? 1000 : 0 }) as CameraMarker;
      m.camera = c;
      m.on('click', () => cbs.current.onSelect(c.id));
      m.on('add', () => m.getElement()?.setAttribute('aria-label', cameraText(c)));
      return m;
    };
    const list = cameras.filter(c => c.id !== selectedId).map(c => { const m = make(c, false); markers.current.set(c.id, m); return m; });
    if (g instanceof L.MarkerClusterGroup) g.addLayers(list); else list.forEach(m => g.addLayer(m));
    const sel = selectedId ? cameras.find(c => c.id === selectedId) : null;
    if (sel) { selMarker.current = make(sel, true); selMarker.current.addTo(map); }
    window.setTimeout(report, 0);
  }, [map, cameras, selectedId, cluster, report]);

  useEffect(() => () => { selMarker.current?.remove(); }, []);
  return null;
}

export function CameraMap({ cameras, height = 420, compact, cluster = true, showCones = true, selectedId, onSelect, popup = true, label = 'Mapa das câmeras',
  onBoundsChange, refitNonce, fitTo, layoutVersion, children }: CameraMapProps) {
  const [inner, setInner] = useState<string | null>(null);
  const controlled = selectedId !== undefined;
  const selected = (controlled ? selectedId : inner) ?? null;
  const [popupOpen, setPopupOpen] = useState(true);
  const [visible, setVisible] = useState<Visible>(new Map());
  const engineRef = useRef<MapEngine | null>(null);
  const select = useCallback((id: string | null) => {
    if (!controlled) setInner(id);
    setPopupOpen(true);
    onSelect?.(id);
  }, [controlled, onSelect]);

  const byId = useMemo(() => new Map(cameras.map(c => [c.id, c])), [cameras]);
  const sel = selected ? byId.get(selected) ?? null : null;
  const fit = useMemo(() => fitTo ?? cameras.map(c => ({ lat: c.lat, lng: c.lng })), [fitTo, cameras]);
  const fitKey = useMemo(() => fit.map(p => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).sort().join('|'), [fit]);

  // Ir até a escolhida: na lista, no link (?camera=) ou no próprio pino, o mapa aproxima (zoom 16).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !sel) return;
    engine.easeTo(sel, Math.max(engine.zoom, MAP_CONFIG.selectedCameraZoom));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.id, ready]);
  useEffect(() => { setPopupOpen(true); }, [selected]);

  return (
    <MapSurface label={label} height={height} compact={compact} fit={fit} fitKey={fitKey} refitNonce={refitNonce} engineRef={engineRef} layoutVersion={layoutVersion}
      onEngineChange={e => setReady(!!e)} onBoundsChange={onBoundsChange} onBackgroundClick={() => { if (selected) select(null); }}
      layers={<CameraClusterLayer cameras={cameras} selectedId={sel?.id ?? null} cluster={cluster} onSelect={id => select(id)} onVisible={setVisible} />}
      render={({ engine }) => {
        const selP = sel ? engine.project(visible.get(sel.id) ?? sel) : null;
        return <>
          {showCones && (
            <svg className="nm-svg" width={engine.width} height={engine.height} aria-hidden="true">
              {[...visible.entries()].map(([id, ll]) => {
                const c = byId.get(id);
                if (!c || c.direcaoGraus == null) return null;
                const isSel = id === sel?.id;
                return <path key={id} className={cx('nm-cone', `nm-state-${c.estado}`, isSel && 'is-selected')} d={conePath(engine.project(ll), c.direcaoGraus, c.campoVisaoGraus ?? 60, isSel ? 60 : 44)} />;
              })}
            </svg>
          )}
          {popup && sel && selP && popupOpen && <CameraPopup camera={sel} p={selP} engine={engine} onClose={() => setPopupOpen(false)} />}
        </>;
      }}>
      {children}
    </MapSurface>
  );
}
