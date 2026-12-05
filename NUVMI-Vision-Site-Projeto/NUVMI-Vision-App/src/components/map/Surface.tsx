// Quadro comum dos mapas: escolhe o mapa real (MapLibre, carregado só quando há configuração e WebGL)
// ou o mapa simplificado, e desenha por cima o que cada mapa pede (pinos, grupos, linhas, calor).
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MutableRefObject, type ReactNode } from 'react';
import { useTheme } from '../../hooks/prefs';
import { cx } from '../../lib/core';
import { Icon } from '../ui';
import { mapConfig, webglOk } from './config';
import { fitView, groupOnScreen, type Group, type MapEngine, type View } from './engine';
import type { RealGroup, RealMapProps } from './RealMap';
import { SketchMap } from './Sketch';
import type { LatLng } from './types';

/** Estilos que já falharam nesta sessão: os próximos mapas vão direto ao simplificado. */
const failedStyles = new Set<string>();

function LoadFailed({ onFail }: { onFail: RealMapProps['onFail'] }) {
  useEffect(() => { onFail('Não foi possível carregar o mapa.'); }, [onFail]);
  return null;
}
const RealMap = lazy(() => import('./RealMap').catch(error => {
  console.error('[mapa] não foi possível carregar o MapLibre:', error);
  return { default: (p: RealMapProps) => <LoadFailed onFail={p.onFail} /> };
}));

const DEFAULT_CENTER: LatLng = { lat: -16.6869, lng: -49.2648 };

export type ClusterItem = LatLng & { id: string };

export interface SurfaceContext {
  engine: MapEngine;
  /** Grupos (só quando o mapa agrupa). Grupo com 1 item = pino solto. */
  groups: Group<ClusterItem>[] | null;
}

export interface SurfaceProps {
  label: string;
  height?: number | string;
  compact?: boolean;
  /** O que precisa caber na tela; muda o enquadramento quando `fitKey` muda. */
  fit: LatLng[];
  fitKey: string;
  fitMaxZoom?: number;
  cluster?: { items: ClusterItem[]; radius?: number } | null;
  /** Calor desenhado pelo MapLibre (só no mapa real; o simplificado desenha por cima). */
  heat?: Array<LatLng & { w: number }> | null;
  onBackgroundClick?: (p: LatLng) => void;
  engineRef?: MutableRefObject<MapEngine | null>;
  /** Avisa quando o motor liga, troca (real ↔ simplificado) ou desliga. */
  onEngineChange?: (engine: MapEngine | null) => void;
  render: (ctx: SurfaceContext) => ReactNode;
  /** Conteúdo extra por cima (legenda, avisos). */
  children?: ReactNode;
  className?: string;
  /** Mensagem no centro (ex.: "Toque no mapa para marcar a posição"). */
  hint?: ReactNode;
}

export function MapSurface({ label, height = 360, compact, fit, fitKey, fitMaxZoom, cluster, heat, onBackgroundClick, engineRef, onEngineChange, render, children, className, hint }: SurfaceProps) {
  const { theme } = useTheme();
  const config = useMemo(() => mapConfig(theme), [theme]);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const wantReal = !!config && webglOk() && !failedStyles.has(config.styleKey) && failedKey !== config.styleKey;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [engine, setEngine] = useState<MapEngine | null>(null);
  const [, setTick] = useState(0);
  const frame = useRef(0);
  const [realGroups, setRealGroups] = useState<{ key: string; groups: RealGroup[] } | null>(null);
  const [creditOpen, setCreditOpen] = useState(false);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize(s => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const changeRef = useRef(onEngineChange);
  changeRef.current = onEngineChange;
  const lastMode = useRef<string | null>(null);
  const onEngine = useCallback((e: MapEngine | null) => {
    setEngine(e);
    if (engineRef) engineRef.current = e;
    const mode = e?.mode ?? null;
    if (mode !== lastMode.current) { lastMode.current = mode; changeRef.current?.(e); }
  }, [engineRef]);
  const onMove = useCallback(() => {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => { frame.current = 0; setTick(t => t + 1); });
  }, []);
  const onFail = useCallback((reason: string, error?: unknown) => {
    console.error('[mapa] voltando ao mapa simplificado:', reason, error ?? '');
    if (config) { failedStyles.add(config.styleKey); setFailedKey(config.styleKey); }
  }, [config]);
  const onGroups = useCallback((key: string, groups: RealGroup[]) => setRealGroups({ key, groups }), []);

  // Enquadra de novo quando o conjunto muda (filtros, outra rota) ou quando o motor troca.
  const fitRef = useRef(fit);
  fitRef.current = fit;
  const fitted = useRef<{ mode: string; key: string }>({ mode: '', key: '' });
  useEffect(() => {
    if (!engine) return;
    if (fitted.current.mode === engine.mode && fitted.current.key === fitKey) return;
    const first = fitted.current.mode !== engine.mode;
    fitted.current = { mode: engine.mode, key: fitKey };
    if (first) return; // o motor novo já nasce enquadrado (initial)
    if (fitRef.current.length) engine.fit(fitRef.current, { maxZoom: fitMaxZoom });
  }, [engine, fitKey, fitMaxZoom]);

  // Enquanto a pessoa não mexeu no mapa, mudança de tamanho do quadro reenquadra (layout ainda assentando, girar o celular).
  const touched = useRef(false);
  const engineNow = useRef(engine);
  engineNow.current = engine;
  useEffect(() => {
    const e = engineNow.current;
    if (!e || touched.current || !fitRef.current.length) return;
    const t = window.setTimeout(() => { if (!touched.current) engineNow.current?.fit(fitRef.current, { maxZoom: fitMaxZoom, animate: false }); }, 120);
    return () => window.clearTimeout(t);
  }, [size.w, size.h, fitMaxZoom]);

  const initial: View = useMemo(() => fitView(fit, size.w, size.h, { maxZoom: fitMaxZoom ?? 17 }) ?? { center: DEFAULT_CENTER, zoom: 12 },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [size.w > 0 && size.h > 0, wantReal, fitKey]);

  const clusterKey = cluster ? cluster.items.map(i => `${i.id}@${i.lat.toFixed(6)},${i.lng.toFixed(6)}`).join('|') : '';
  const realCluster = useMemo(() => (cluster ? { items: cluster.items, key: clusterKey, radius: cluster.radius ?? 40 } : null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [clusterKey, cluster?.radius]);

  let groups: Group<ClusterItem>[] | null = null;
  if (engine && cluster) {
    if (engine.mode === 'real' && realGroups && realGroups.key === clusterKey) {
      const byId = new Map(cluster.items.map(i => [i.id, i]));
      groups = realGroups.groups.map(g => ({ key: g.key, lat: g.lat, lng: g.lng, items: g.ids.map(id => byId.get(id)).filter((x): x is ClusterItem => !!x) }))
        .filter(g => g.items.length);
    } else groups = groupOnScreen(cluster.items, engine, cluster.radius ?? 40);
  }

  const backgroundClick = (p: { x: number; y: number }) => { if (engine && onBackgroundClick) onBackgroundClick(engine.unproject(p.x, p.y)); };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!engine || e.target !== e.currentTarget) return;
    const step = e.shiftKey ? 240 : 80;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (moves[e.key]) { e.preventDefault(); engine.panBy(...moves[e.key]); return; }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); engine.zoomBy(1); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); engine.zoomBy(-1); }
    else if (e.key === '0' && fit.length) { e.preventDefault(); engine.fit(fit, { maxZoom: fitMaxZoom }); }
  };

  const real = engine?.mode === 'real';
  const credit = real && config ? `© colaboradores do OpenStreetMap · ${config.provider}` : null;
  const ready = size.w > 0 && size.h > 0;

  return (
    <div ref={box} className={cx('nm-map', compact && 'nm-compact', real ? 'nm-is-real' : 'nm-is-sketch', className)}
      style={{ height } as CSSProperties} role="application" aria-roledescription="mapa" aria-label={label} tabIndex={0} onKeyDown={e => { touched.current = true; onKey(e); }}
      onPointerDownCapture={() => { touched.current = true; }} onWheelCapture={() => { touched.current = true; }}>
      {ready && (wantReal && config
        ? <Suspense fallback={null}>
            <RealMap config={config} initial={initial} width={size.w} height={size.h} onEngine={onEngine} onMove={onMove} onFail={onFail}
              onBackgroundClick={onBackgroundClick ? backgroundClick : undefined} cluster={realCluster} onGroups={onGroups} heat={heat ?? null} showScale={!compact} />
          </Suspense>
        : <SketchMap key="sketch" width={size.w} height={size.h} initial={initial} onEngine={onEngine} onBackgroundClick={onBackgroundClick ? backgroundClick : undefined} />)}
      {engine && <div className="nm-overlay">{render({ engine, groups })}</div>}
      {!engine && wantReal && <div className="nm-loading" role="status"><Icon name="loader" size={16} />Carregando mapa…</div>}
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
