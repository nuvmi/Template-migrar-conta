// Escolher a posição: arrastar o pino e girar o cone da direção (alça na ponta).
// O endereço pela posição é pedido só quando o pino é solto (ou depois de parar de mover pelo teclado).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { useOrganizationActions } from '../../api/hooks';
import type { GeoAddress } from '../../api/types';
import { addressLine, compass, normalizeHeading } from '../../lib/organization';
import { cx } from '../../lib/core';
import { Icon } from '../ui';
import { angleTo, conePath, polar, round6, spread, type MapEngine, type Point } from './engine';
import { MapSurface } from './Surface';
import type { LatLng, PinPickerProps } from './types';

const HANDLE_R = 66;

export function PinPicker({ value, heading, fov = 60, onChange, onHeadingChange, onAddressFound, others = [], height = 340, disabled, label = 'Posição da câmera no mapa' }: PinPickerProps) {
  const { reverseGeocode } = useOrganizationActions();
  const engineRef = useRef<MapEngine | null>(null);
  const [found, setFound] = useState<{ text: string; approximate: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState<'pin' | 'cone' | null>(null);
  const keyTimer = useRef(0);
  const seq = useRef(0);
  const latest = useRef({ onAddressFound, onChange, onHeadingChange });
  latest.current = { onAddressFound, onChange, onHeadingChange };
  useEffect(() => () => window.clearTimeout(keyTimer.current), []);

  const has = !!value && Number.isFinite(value.lat) && Number.isFinite(value.lng) && !(value.lat === 0 && value.lng === 0);
  const fit = useMemo(() => (has ? [value!] : others.map(o => ({ lat: o.lat, lng: o.lng }))), [has, value?.lat, value?.lng, others]); // eslint-disable-line react-hooks/exhaustive-deps
  const fitKey = has ? 'pin' : `others:${others.map(o => o.id).join(',')}`;

  /** Endereço pela posição (só ao soltar o pino). Nada além de latitude e longitude vai para a consulta. */
  const lookup = async (p: LatLng) => {
    const n = ++seq.current;
    setBusy(true);
    try {
      const geo: GeoAddress = await reverseGeocode(p.lat, p.lng);
      if (n !== seq.current) return;
      setFound({ text: addressLine(geo.address) || 'Endereço não encontrado', approximate: geo.approximate });
      latest.current.onAddressFound?.(geo);
    } catch (error) {
      if (n === seq.current) setFound({ text: 'Não foi possível achar o endereço agora.', approximate: true });
      console.warn('[mapa] endereço pela posição falhou:', error);
    } finally { if (n === seq.current) setBusy(false); }
  };

  // Posição mudou por fora (latitude digitada, ponto escolhido): mantém o pino na tela e esquece o endereço achado.
  const emitted = useRef<string | null>(null);
  useEffect(() => {
    const key = has ? `${value!.lat},${value!.lng}` : '';
    if (emitted.current !== null && key !== emitted.current && !dragging) { seq.current++; setFound(null); setBusy(false); }
    emitted.current = null;
    const engine = engineRef.current;
    if (!engine || !has || dragging) return;
    const p = engine.project(value!);
    if (p.x < 30 || p.y < 30 || p.x > engine.width - 30 || p.y > engine.height - 30) engine.easeTo(value!, Math.max(engine.zoom, 16));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value?.lat, value?.lng]);

  const local = (e: RPointerEvent<Element>): Point => {
    const box = (e.currentTarget as Element).closest('.nm-overlay')!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const startDrag = (kind: 'pin' | 'cone') => (e: RPointerEvent<HTMLElement>) => {
    if (disabled || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    setDragging(kind);
  };
  const moveDrag = (e: RPointerEvent<HTMLElement>) => {
    const engine = engineRef.current;
    if (!dragging || !engine || !has) return;
    const q = local(e);
    if (dragging === 'pin') {
      const ll = engine.unproject(Math.max(0, Math.min(engine.width, q.x)), Math.max(0, Math.min(engine.height, q.y)));
      emitted.current = `${round6(ll.lat)},${round6(ll.lng)}`;
      latest.current.onChange({ lat: round6(ll.lat), lng: round6(ll.lng) });
    } else {
      latest.current.onHeadingChange?.(normalizeHeading(angleTo(engine.project(value!), q)));
    }
  };
  const endDrag = (e: RPointerEvent<HTMLElement>) => {
    if (!dragging) return;
    const kind = dragging;
    setDragging(null);
    try { (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId); } catch { /* já solto */ }
    const engine = engineRef.current;
    if (kind === 'pin' && engine) {
      const q = local(e);
      const ll = engine.unproject(Math.max(0, Math.min(engine.width, q.x)), Math.max(0, Math.min(engine.height, q.y)));
      void lookup({ lat: round6(ll.lat), lng: round6(ll.lng) });
    }
  };

  const pinKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const engine = engineRef.current;
    if (!engine || !has || disabled) return;
    const step = e.shiftKey ? 20 : 4;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (!d[e.key]) return;
    e.preventDefault();
    e.stopPropagation();
    const p = engine.project(value!);
    const ll = engine.unproject(p.x + d[e.key][0], p.y + d[e.key][1]);
    const next = { lat: round6(ll.lat), lng: round6(ll.lng) };
    emitted.current = `${next.lat},${next.lng}`;
    latest.current.onChange(next);
    window.clearTimeout(keyTimer.current);
    keyTimer.current = window.setTimeout(() => void lookup(next), 700);
  };
  const coneKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || !onHeadingChange) return;
    const step = e.shiftKey ? 15 : 5;
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? step : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -step : 0;
    if (!delta) return;
    e.preventDefault();
    e.stopPropagation();
    onHeadingChange(normalizeHeading((heading ?? 0) + delta));
  };

  const place = (p: LatLng) => {
    if (disabled || has) return;
    const next = { lat: round6(p.lat), lng: round6(p.lng) };
    emitted.current = `${next.lat},${next.lng}`;
    onChange(next);
    void lookup(next);
  };

  const hdg = heading != null && Number.isFinite(heading) ? normalizeHeading(heading) : null;

  return (
    <MapSurface label={label} height={height} fit={fit} fitKey={fitKey} fitMaxZoom={17} engineRef={engineRef} onBackgroundClick={place}
      className={cx('nm-picker', disabled && 'is-disabled', dragging && 'is-dragging')}
      hint={!has && !disabled ? <><Icon name="target" size={15} />Toque no mapa para marcar a posição.</> : undefined}
      render={({ engine }) => {
        const otherPins = spread(others.map(o => ({ item: o, p: engine.project(o) })));
        const p = has ? engine.project(value!) : null;
        const tip = p ? polar(p, hdg ?? 0, HANDLE_R) : null;
        return <>
          <svg className="nm-svg" width={engine.width} height={engine.height} aria-hidden="true">
            {otherPins.filter(o => o.item.direcaoGraus != null).map(o => <path key={o.item.id} className="nm-cone nm-cone-other" d={conePath(o.p, o.item.direcaoGraus!, o.item.campoVisaoGraus ?? 60, 34)} />)}
            {p && hdg !== null && <path className="nm-cone nm-cone-pick" d={conePath(p, hdg, fov, HANDLE_R)} />}
            {p && tip && onHeadingChange && !disabled && <line className="nm-cone-axis" x1={p.x} y1={p.y} x2={tip.x} y2={tip.y} />}
          </svg>
          {otherPins.map(o => (
            <span key={o.item.id} className="nm-other" style={{ left: o.p.x, top: o.p.y }} title={o.item.nome}><span className="sr-only">{o.item.nome}</span></span>
          ))}
          {p && tip && onHeadingChange && !disabled && (
            <button type="button" className={cx('nm-cone-handle nm-hit', hdg === null && 'is-unset')} style={{ left: tip.x, top: tip.y }} role="slider" aria-label="Direção da câmera (girar o cone)"
              aria-valuemin={0} aria-valuemax={359} aria-valuenow={hdg ?? 0} aria-valuetext={hdg === null ? 'Sem direção' : `${hdg}°, ${compass(hdg)}`}
              onPointerDown={startDrag('cone')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={coneKey}
              title={hdg === null ? 'Arraste para definir a direção' : 'Arraste para girar a direção'}>
              {hdg === null && <span className="nm-cone-hint" aria-hidden="true">Direção</span>}
            </button>
          )}
          {p && (
            <button type="button" className={cx('nm-drop nm-hit', disabled && 'is-locked')} style={{ left: p.x, top: p.y }} disabled={disabled}
              aria-label={disabled ? 'Posição do ponto (somente leitura)' : `Pino da câmera. Latitude ${value!.lat.toFixed(5)}, longitude ${value!.lng.toFixed(5)}. Use as setas para mover.`}
              onPointerDown={startDrag('pin')} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onKeyDown={pinKey}>
              <svg viewBox="0 0 28 38" width="28" height="38" aria-hidden="true"><path d="M14 37C14 37 2 22.5 2 13.5a12 12 0 0 1 24 0C26 22.5 14 37 14 37Z" /><circle cx="14" cy="13.5" r="4.6" /></svg>
              {!disabled && !dragging && <span className="nm-drop-tip">Arraste para ajustar</span>}
            </button>
          )}
          {(found || busy) && (
            <div className="nm-found" role="status" aria-live="polite">
              <strong>{busy ? 'Procurando o endereço…' : found!.text}</strong>
              {!busy && found && <small>{found.approximate ? 'Endereço aproximado, achado pela posição do pino.' : 'Endereço achado pela posição do pino.'} Placas e nomes nunca vão para o serviço de mapa.</small>}
            </div>
          )}
        </>;
      }} />
  );
}
