// Mapa real (MapLibre GL). Este arquivo só é carregado (com a folha de estilo do MapLibre) quando há
// estilo configurado e WebGL: as outras telas não pagam por ele.
// Privacidade: o provedor recebe só os pedidos do próprio estilo (estilo, tiles, fontes, ícones).
// Pinos, grupos, linhas e calor são desenhados aqui no navegador; nada sobre câmeras, placas ou eventos sai daqui.
import maplibregl, { type GeoJSONSource, type Map as MlMap, type MapGeoJSONFeature } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { STYLE_TIMEOUT_MS, type MapConfig } from './config';
import type { MapEngine, View } from './engine';
import { boundsOf } from './geo';
import type { LatLng } from './types';

export interface RealGroup { key: string; lat: number; lng: number; ids: string[] }

export interface RealMapProps {
  config: MapConfig;
  initial: View;
  width: number;
  height: number;
  onEngine: (engine: MapEngine | null) => void;
  onMove: () => void;
  onFail: (reason: string, error?: unknown) => void;
  onBackgroundClick?: (p: { x: number; y: number }) => void;
  /** Pontos para agrupar (fonte GeoJSON com cluster: true). `clusterKey` muda quando a lista muda. */
  cluster?: { items: Array<LatLng & { id: string }>; key: string; radius: number } | null;
  onGroups?: (key: string, groups: RealGroup[]) => void;
  /** Mancha de calor (camada heatmap do MapLibre). Pesos de 0 a 1. */
  heat?: Array<LatLng & { w: number }> | null;
  showScale?: boolean;
}

const MIN_ZOOM = 2, MAX_ZOOM = 19;

const cssVar = (name: string, fallback: string) => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
};

// Tipos mínimos de GeoJSON (o pacote de tipos do GeoJSON não está instalado).
interface PointFeature { type: 'Feature'; properties: Record<string, unknown>; geometry: { type: 'Point'; coordinates: [number, number] } }
interface Collection { type: 'FeatureCollection'; features: PointFeature[] }
type GeoData = Parameters<GeoJSONSource['setData']>[0];

const pointsData = (items: Array<LatLng & { id: string }>): Collection => ({
  type: 'FeatureCollection',
  features: items.map(i => ({ type: 'Feature', properties: { id: i.id }, geometry: { type: 'Point', coordinates: [i.lng, i.lat] } }))
});
const heatData = (items: Array<LatLng & { w: number }>): Collection => ({
  type: 'FeatureCollection',
  features: items.map(i => ({ type: 'Feature', properties: { w: i.w }, geometry: { type: 'Point', coordinates: [i.lng, i.lat] } }))
});

export default function RealMap(props: RealMapProps) {
  const box = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const loaded = useRef(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const p = latest.current;
    let done = false;
    const fail = (reason: string, error?: unknown) => {
      if (done) return;
      done = true;
      latest.current.onFail(reason, error);
    };
    let map: MlMap;
    try {
      map = new maplibregl.Map({
        container: el,
        style: p.config.style as maplibregl.StyleSpecification | string,
        center: [p.initial.center.lng, p.initial.center.lat],
        zoom: p.initial.zoom,
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        keyboard: false,
        // Só a chave do provedor (já na URL do estilo). Nenhum cabeçalho, nenhum dado da NUVMI.
        transformRequest: url => ({ url: p.config.key ? url.split('{key}').join(encodeURIComponent(p.config.key)) : url })
      });
    } catch (error) {
      fail('Não foi possível iniciar o mapa (WebGL).', error);
      return;
    }
    mapRef.current = map;
    map.touchZoomRotate.disableRotation();
    map.getCanvas().setAttribute('tabindex', '-1');
    map.getCanvas().setAttribute('aria-hidden', 'true');
    if (p.showScale) map.addControl(new maplibregl.ScaleControl({ unit: 'metric', maxWidth: 90 }), 'bottom-left');

    const timer = window.setTimeout(() => { if (!loaded.current) fail(`O estilo do mapa não abriu em ${STYLE_TIMEOUT_MS / 1000} s.`); }, STYLE_TIMEOUT_MS);
    map.on('error', e => {
      if (!loaded.current) fail('O estilo do mapa não abriu.', e.error);
      else console.warn('[mapa] falha no provedor do mapa:', e.error?.message ?? e.error);
    });

    let seq = 0;
    const refreshGroups = async () => {
      const c = latest.current.cluster;
      const src = map.getSource('nm-points') as GeoJSONSource | undefined;
      if (!c || !src || !latest.current.onGroups) return;
      const version = ++seq;
      const key = c.key;
      const feats = map.querySourceFeatures('nm-points') as MapGeoJSONFeature[];
      const clusters = new Map<number, MapGeoJSONFeature>();
      const singles = new Map<string, MapGeoJSONFeature>();
      for (const f of feats) {
        const props = f.properties as { cluster?: boolean; cluster_id?: number; id?: string; point_count?: number };
        if (props.cluster && props.cluster_id !== undefined) clusters.set(props.cluster_id, f);
        else if (props.id) singles.set(props.id, f);
      }
      try {
        const groups: RealGroup[] = await Promise.all([...clusters.entries()].map(async ([cid, f]) => {
          const leaves = await src.getClusterLeaves(cid, Number((f.properties as { point_count?: number }).point_count) || 1000, 0);
          const [lng, lat] = (f.geometry as unknown as PointFeature['geometry']).coordinates;
          return { key: `c${cid}`, lat, lng, ids: leaves.map(l => String((l.properties as { id?: string })?.id)) };
        }));
        for (const [id, f] of singles) {
          if (groups.some(g => g.ids.includes(id))) continue;
          const [lng, lat] = (f.geometry as unknown as PointFeature['geometry']).coordinates;
          groups.push({ key: id, lat, lng, ids: [id] });
        }
        if (version === seq && !done) latest.current.onGroups?.(key, groups);
      } catch { /* grupo mudou no meio da conta: a próxima volta acerta */ }
    };

    map.on('load', () => {
      if (done) return;
      loaded.current = true;
      window.clearTimeout(timer);
      const primary = cssVar('--primary', '#00776B');
      map.addSource('nm-points', { type: 'geojson', data: pointsData(latest.current.cluster?.items ?? []) as GeoData, cluster: true, clusterRadius: latest.current.cluster?.radius ?? 40, clusterMaxZoom: 17 });
      // Camada invisível: só faz a fonte carregar para a conta dos grupos (os pinos são desenhados por cima, em HTML).
      map.addLayer({ id: 'nm-points-load', type: 'circle', source: 'nm-points', paint: { 'circle-radius': 1, 'circle-opacity': 0, 'circle-stroke-opacity': 0 } });
      map.addSource('nm-heat', { type: 'geojson', data: heatData(latest.current.heat ?? []) as GeoData });
      map.addLayer({
        id: 'nm-heat', type: 'heatmap', source: 'nm-heat',
        paint: {
          'heatmap-weight': ['get', 'w'],
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 18, 1.6],
          'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, 14, 15, 40, 19, 110],
          'heatmap-opacity': 0.8,
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, 'rgba(0,214,160,0.25)', 0.55, 'rgba(0,150,120,0.55)', 1, primary]
        }
      });
      const engine: MapEngine = {
        mode: 'real',
        get width() { return map.getContainer().clientWidth; },
        get height() { return map.getContainer().clientHeight; },
        get zoom() { return map.getZoom(); },
        minZoom: MIN_ZOOM,
        maxZoom: MAX_ZOOM,
        project: q => { const r = map.project([q.lng, q.lat]); return { x: r.x, y: r.y }; },
        unproject: (x, y) => { const r = map.unproject([x, y]); return { lat: r.lat, lng: r.lng }; },
        fit: (list, opts) => {
          const b = boundsOf(list, 0.12);
          if (!b) return;
          const c = map.getContainer();
          const pad = Math.max(0, Math.min(36, c.clientWidth / 5, c.clientHeight / 5));
          map.fitBounds(b, { padding: pad, maxZoom: opts?.maxZoom ?? 17, animate: opts?.animate ?? true, duration: 500 });
        },
        easeTo: (q, zoom) => map.easeTo({ center: [q.lng, q.lat], zoom: zoom ?? map.getZoom(), duration: 450 }),
        zoomBy: (delta, around) => map.easeTo({ zoom: map.getZoom() + delta, around: around ? map.unproject([around.x, around.y]) : undefined, duration: 250 }),
        panBy: (dx, dy) => map.panBy([dx, dy], { duration: 200 })
      };
      latest.current.onEngine(engine);
      void refreshGroups();
    });
    map.on('move', () => latest.current.onMove());
    map.on('moveend', () => { void refreshGroups(); });
    map.on('idle', () => { void refreshGroups(); });
    map.on('click', e => {
      // Clique no fundo (pinos são HTML por cima e não chegam aqui).
      latest.current.onBackgroundClick?.({ x: e.point.x, y: e.point.y });
    });

    return () => {
      window.clearTimeout(timer);
      done = true;
      loaded.current = false;
      mapRef.current = null;
      latest.current.onEngine(null);
      map.remove();
    };
  }, []);

  // Tamanho do quadro mudou.
  useEffect(() => { mapRef.current?.resize(); }, [props.width, props.height]);

  // Lista para agrupar mudou.
  const clusterKey = props.cluster?.key ?? '';
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    (map.getSource('nm-points') as GeoJSONSource | undefined)?.setData(pointsData(latest.current.cluster?.items ?? []) as GeoData);
  }, [clusterKey]);

  const heatKey = JSON.stringify(props.heat ?? []);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loaded.current) return;
    (map.getSource('nm-heat') as GeoJSONSource | undefined)?.setData(heatData(latest.current.heat ?? []) as GeoData);
  }, [heatKey]);

  return <div ref={box} className="nm-real" />;
}
