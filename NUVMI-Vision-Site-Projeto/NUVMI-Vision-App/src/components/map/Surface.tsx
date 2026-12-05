// Quadro comum dos mapas (Passo 9.2): Leaflet + react-leaflet, como no VMS antigo.
// Mapa base: azulejos do provedor (VITE_MAP_TILE_URL) ou, sem endereço ou se não carregarem, o mapa simplificado
// desenhado no navegador. Pinos e grupos de câmeras são camadas do Leaflet (ver CameraMap); o resto (cones, linhas,
// calor, pino arrastável) é desenhado por cima, em React, pelo `render`.
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react';
import { MapContainer, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { MapBounds } from '../../api/types';
import { useTheme } from '../../hooks/prefs';
import { cx } from '../../lib/core';
import { Icon } from '../ui';
import { MAP_CONFIG, MAX_ZOOM, MIN_ZOOM, TILE_TIMEOUT_MS, tileConfig, type TileConfig } from './config';
import { DrawnLayer } from './DrawnLayer';
import type { MapEngine } from './engine';
import type { LatLng } from './types';

/** Endereços de azulejos que já falharam nesta sessão: os próximos mapas vão direto ao simplificado. */
const failedTiles = new Set<string>();

export interface SurfaceContext { engine: MapEngine }

export interface SurfaceProps {
  label: string;
  height?: number | string;
  compact?: boolean;
  /** O que precisa caber na tela; enquadra de novo quando `fitKey` muda. */
  fit: LatLng[];
  fitKey: string;
  /** Zoom máximo ao enquadrar (padrão 16; com um ponto só, 15). */
  fitMaxZoom?: number;
  /** Muda quando a pessoa pede "Ver todas": enquadra de novo. */
  refitNonce?: number;
  onBackgroundClick?: (p: LatLng) => void;
  /** Área visível, avisada depois que o mapa para de mexer (espera de 400 ms). */
  onBoundsChange?: (bounds: MapBounds) => void;
  /** Muda quando o layout ao redor muda (menu lateral): recalcula o tamanho do mapa. */
  layoutVersion?: unknown;
  engineRef?: MutableRefObject<MapEngine | null>;
  onEngineChange?: (engine: MapEngine | null) => void;
  /** Camadas do Leaflet (dentro do MapContainer): pinos e grupos de câmeras. */
  layers?: ReactNode;
  render?: (ctx: SurfaceContext) => ReactNode;
  /** Conteúdo extra por cima (legenda, avisos). */
  children?: ReactNode;
  className?: string;
  /** Mensagem no centro (ex.: "Toque no mapa para marcar a posição"). */
  hint?: ReactNode;
}

const toLL = (p: LatLng) => L.latLng(p.lat, p.lng);

/** Enquadra a lista: um ponto só fica no zoom de câmera única; vários, até o zoom máximo. */
function fitMap(map: L.Map, list: LatLng[], maxZoom: number | undefined, animate: boolean) {
  if (!list.length) return;
  const b = L.latLngBounds(list.map(toLL));
  const size = map.getSize();
  const pad = Math.max(12, Math.min(48, size.x / 6, size.y / 6));
  if (list.length === 1 || b.getNorthEast().distanceTo(b.getSouthWest()) < 3) {
    map.setView(b.getCenter(), maxZoom ?? MAP_CONFIG.singleCameraZoom, { animate });
  } else map.fitBounds(b, { padding: [pad, pad], maxZoom: maxZoom ?? MAP_CONFIG.fitBoundsMaxZoom, animate });
}

function buildEngine(map: L.Map, mode: MapEngine['mode'], fitMaxZoom: number | undefined, touched: MutableRefObject<boolean>): MapEngine {
  const size = map.getSize();
  return {
    mode, width: size.x, height: size.y, zoom: map.getZoom(), minZoom: map.getMinZoom(), maxZoom: map.getMaxZoom(),
    project: p => { const q = map.latLngToContainerPoint(toLL(p)); return { x: q.x, y: q.y }; },
    unproject: (x, y) => { const ll = map.containerPointToLatLng(L.point(x, y)); return { lat: ll.lat, lng: ll.lng }; },
    fit: (list, opts) => fitMap(map, list, opts?.maxZoom ?? fitMaxZoom, opts?.animate ?? true),
    easeTo: (p, zoom) => {
      // Movimento pedido (câmera escolhida, link): o ajuste automático de tamanho não pode desfazer.
      touched.current = true;
      const z = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), zoom ?? map.getZoom()));
      if (Math.abs(z - map.getZoom()) > 2) map.flyTo(toLL(p), z, { duration: 0.8 });
      else map.setView(toLL(p), z, { animate: true });
    },
    zoomBy: (delta, around) => {
      const z = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), map.getZoom() + delta));
      if (around) map.setZoomAround(L.point(around.x, around.y), z); else map.setZoom(z);
    },
    panBy: (dx, dy) => { map.panBy([dx, dy]); }
  };
}

/** Liga o Leaflet ao resto: motor para o desenho por cima, clique no fundo, rótulo acessível. */
function EngineBridge({ mode, label, fitMaxZoom, touched, onEngine, onZooming, onBackgroundClick }: {
  mode: MapEngine['mode']; label: string; fitMaxZoom?: number; touched: MutableRefObject<boolean>; onEngine: (e: MapEngine | null) => void;
  onZooming: (on: boolean) => void; onBackgroundClick?: (p: LatLng) => void;
}) {
  const map = useMap();
  const [tick, setTick] = useState(0);
  const frame = useRef(0);
  const bump = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => { frame.current = 0; setTick(t => t + 1); });
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const click = useRef(onBackgroundClick);
  click.current = onBackgroundClick;
  useMapEvents({
    move: bump, resize: bump, viewreset: bump,
    zoomstart: () => onZooming(true),
    zoomend: () => { onZooming(false); bump(); },
    click: e => click.current?.({ lat: e.latlng.lat, lng: e.latlng.lng })
  });
  const engine = useMemo(() => buildEngine(map, mode, fitMaxZoom, touched), [map, mode, fitMaxZoom, touched, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { onEngine(engine); }, [engine, onEngine]);
  useLayoutEffect(() => () => onEngine(null), [onEngine]);
  useEffect(() => {
    const el = map.getContainer();
    el.setAttribute('aria-label', label);
    el.setAttribute('aria-roledescription', 'mapa');
  }, [map, label]);
  return null;
}

/** Enquadra de novo quando o conjunto muda (filtros) ou quando a pessoa pede "Ver todas". */
function FitToList({ fit, fitKey, fitMaxZoom, refitNonce }: { fit: LatLng[]; fitKey: string; fitMaxZoom?: number; refitNonce?: number }) {
  const map = useMap();
  const last = useRef({ fitKey, refitNonce });
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => {
    if (last.current.fitKey === fitKey && last.current.refitNonce === refitNonce) return;
    last.current = { fitKey, refitNonce };
    fitMap(map, fitRef.current, fitMaxZoom, true);
  }, [map, fitKey, refitNonce, fitMaxZoom]);
  return null;
}

/** Vigia da área visível: avisa depois que o mapa para de mexer (e logo ao abrir). */
function BoundsWatcher({ onBoundsChange, debounceMs }: { onBoundsChange: (b: MapBounds) => void; debounceMs: number }) {
  const map = useMap();
  const cb = useRef(onBoundsChange);
  cb.current = onBoundsChange;
  const timer = useRef(0);
  const emit = useCallback(() => {
    const b = map.getBounds();
    cb.current({ north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() });
  }, [map]);
  useMapEvents({
    movestart: () => window.clearTimeout(timer.current),
    moveend: () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(emit, debounceMs); }
  });
  useEffect(() => { emit(); return () => window.clearTimeout(timer.current); }, [emit]);
  return null;
}

/** Ajuste de tamanho: o quadro mudou (menu lateral, girar o celular) → invalidateSize; sem ninguém ter mexido, enquadra de novo. */
function InvalidateOnLayout({ layoutVersion, touched, fit, fitMaxZoom }: { layoutVersion?: unknown; touched: MutableRefObject<boolean>; fit: LatLng[]; fitMaxZoom?: number }) {
  const map = useMap();
  const fitRef = useRef(fit);
  fitRef.current = fit;
  useEffect(() => {
    const el = map.getContainer();
    let t = 0;
    const ro = new ResizeObserver(() => {
      map.invalidateSize({ pan: false });
      window.clearTimeout(t);
      t = window.setTimeout(() => { if (!touched.current) fitMap(map, fitRef.current, fitMaxZoom, false); }, 120);
    });
    ro.observe(el);
    return () => { ro.disconnect(); window.clearTimeout(t); };
  }, [map, touched, fitMaxZoom]);
  useEffect(() => { map.invalidateSize({ pan: false }); }, [map, layoutVersion]);
  return null;
}

/** Mapa simplificado (azulejos desenhados no navegador). Troca de tema redesenha com as cores novas. */
function DrawnBase({ theme }: { theme: string }) {
  const map = useMap();
  const layer = useRef<L.GridLayer | null>(null);
  useEffect(() => {
    const l = new DrawnLayer({ tileSize: 256, maxZoom: MAX_ZOOM, className: 'nm-drawn' });
    l.addTo(map);
    layer.current = l;
    return () => { l.remove(); layer.current = null; };
  }, [map]);
  useEffect(() => {
    const f = requestAnimationFrame(() => layer.current?.redraw());
    return () => cancelAnimationFrame(f);
  }, [theme]);
  return null;
}

/** Azulejos do provedor. Nenhum azulejo em 8 s (ou só erros) → volta ao mapa simplificado. */
function ProviderTiles({ tiles, onFail }: { tiles: TileConfig; onFail: (reason: string) => void }) {
  const loaded = useRef(false);
  const errors = useRef(0);
  const done = useRef(false);
  const fail = useRef((reason: string) => { if (!done.current) { done.current = true; onFail(reason); } });
  useEffect(() => {
    const t = window.setTimeout(() => { if (!loaded.current) fail.current('Os azulejos do mapa não carregaram a tempo.'); }, TILE_TIMEOUT_MS);
    return () => window.clearTimeout(t);
  }, [tiles.key]);
  return (
    <TileLayer url={tiles.url} attribution={tiles.attribution} maxZoom={MAX_ZOOM} eventHandlers={{
      tileload: () => { loaded.current = true; },
      tileerror: () => { errors.current += 1; if (!loaded.current && errors.current >= 6) fail.current('Os azulejos do mapa não abriram.'); }
    }} />
  );
}

export function MapSurface({ label, height = 360, compact, fit, fitKey, fitMaxZoom, refitNonce, onBackgroundClick, onBoundsChange, layoutVersion, engineRef, onEngineChange, layers, render, children, className, hint }: SurfaceProps) {
  const { theme } = useTheme();
  const tiles = useMemo(() => tileConfig(theme), [theme]);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const real = !!tiles && !failedTiles.has(tiles.key) && failedKey !== tiles.key;
  const [engine, setEngine] = useState<MapEngine | null>(null);
  const [zooming, setZooming] = useState(false);
  const [creditOpen, setCreditOpen] = useState(false);
  const touched = useRef(false);

  const changeRef = useRef(onEngineChange);
  changeRef.current = onEngineChange;
  const lastMode = useRef<string | null>(null);
  const onEngine = useCallback((e: MapEngine | null) => {
    setEngine(e);
    if (engineRef) engineRef.current = e;
    const mode = e?.mode ?? null;
    if (mode !== lastMode.current) { lastMode.current = mode; changeRef.current?.(e); }
  }, [engineRef]);
  const onFail = useCallback((reason: string) => {
    console.warn('[mapa] voltando ao mapa simplificado:', reason);
    if (tiles) { failedTiles.add(tiles.key); setFailedKey(tiles.key); }
  }, [tiles]);

  // Primeira vista: enquadra o que precisa caber; sem nada com posição, o centro do Brasil.
  const start = useMemo(() => {
    if (!fit.length) return { center: L.latLng(MAP_CONFIG.defaultCenter.latitude, MAP_CONFIG.defaultCenter.longitude), zoom: MAP_CONFIG.defaultZoom };
    const b = L.latLngBounds(fit.map(toLL));
    if (fit.length === 1 || b.getNorthEast().distanceTo(b.getSouthWest()) < 3) return { center: b.getCenter(), zoom: fitMaxZoom ?? MAP_CONFIG.singleCameraZoom };
    return { bounds: b };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const credit = real && tiles ? tiles.attribution : null;
  const mode: MapEngine['mode'] = real ? 'real' : 'sketch';

  return (
    <div className={cx('nm-map', compact && 'nm-compact', real ? 'nm-is-real' : 'nm-is-sketch', zooming && 'nm-zooming', className)} style={{ height } as CSSProperties} data-zoom={engine ? Math.round(engine.zoom * 10) / 10 : undefined}
      onPointerDownCapture={() => { touched.current = true; }} onWheelCapture={() => { touched.current = true; }} onKeyDownCapture={() => { touched.current = true; }}>
      <MapContainer className="nm-leaflet" {...(start.bounds ? { bounds: start.bounds, boundsOptions: { padding: [40, 40], maxZoom: fitMaxZoom ?? MAP_CONFIG.fitBoundsMaxZoom } } : { center: start.center, zoom: start.zoom })}
        minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} zoomControl={false} attributionControl={false} keyboard zoomSnap={0.5} wheelPxPerZoomLevel={90} worldCopyJump>
        {real && tiles ? <ProviderTiles key={tiles.key} tiles={tiles} onFail={onFail} /> : <DrawnBase theme={theme} />}
        <EngineBridge mode={mode} label={label} fitMaxZoom={fitMaxZoom} touched={touched} onEngine={onEngine} onZooming={setZooming} onBackgroundClick={onBackgroundClick} />
        <FitToList fit={fit} fitKey={fitKey} fitMaxZoom={fitMaxZoom} refitNonce={refitNonce} />
        <InvalidateOnLayout layoutVersion={layoutVersion} touched={touched} fit={fit} fitMaxZoom={fitMaxZoom} />
        {onBoundsChange && <BoundsWatcher onBoundsChange={onBoundsChange} debounceMs={MAP_CONFIG.boundsDebounceMs} />}
        {layers}
      </MapContainer>
      {engine && render && <div className="nm-overlay">{render({ engine })}</div>}
      {hint && engine && <div className="nm-hint">{hint}</div>}
      {engine && (
        <div className="nm-controls" role="group" aria-label="Zoom do mapa">
          <button type="button" aria-label="Aproximar" disabled={engine.zoom >= engine.maxZoom - 0.01} onClick={() => engine.zoomBy(1)}><Icon name="plus" size={16} /></button>
          <button type="button" aria-label="Afastar" disabled={engine.zoom <= engine.minZoom + 0.01} onClick={() => engine.zoomBy(-1)}><span aria-hidden="true">−</span></button>
          {fit.length > 0 && <button type="button" aria-label="Enquadrar tudo" title="Enquadrar tudo" onClick={() => engine.fit(fit, { maxZoom: fitMaxZoom })}><Icon name="target" size={15} /></button>}
        </div>
      )}
      {children}
      {engine && !real && <div className="nm-sketch-label"><Icon name="map" size={13} /><span><strong>Mapa simplificado</strong> · posições aproximadas</span></div>}
      {credit && (compact
        ? <div className={cx('nm-credit nm-credit-compact', creditOpen && 'open')}>
            {creditOpen && <span>{credit}</span>}
            <button type="button" aria-expanded={creditOpen} aria-label={creditOpen ? 'Esconder crédito do mapa' : `Crédito do mapa: ${credit}`} title={credit} onClick={() => setCreditOpen(o => !o)}>i</button>
          </div>
        : <div className="nm-credit">{credit}</div>)}
    </div>
  );
}
