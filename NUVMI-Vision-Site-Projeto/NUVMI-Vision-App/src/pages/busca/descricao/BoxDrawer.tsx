// Camada para marcar o objeto com uma caixa (arrastar com o mouse ou com o dedo). A caixa sai em frações da imagem (0 a 1).
import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { BoxRect } from '../../../api/types';

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function BoxDrawer({ box, onChange, label = 'Marque o objeto: arraste sobre a imagem' }: { box: BoxRect | null; onChange: (box: BoxRect | null) => void; label?: string }) {
  const layer = useRef<HTMLDivElement>(null);
  const start = useRef<[number, number] | null>(null);
  const [drawing, setDrawing] = useState<BoxRect | null>(null);
  const point = (e: ReactPointerEvent) => {
    const r = layer.current!.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)] as [number, number];
  };
  const rectOf = (a: [number, number], b: [number, number]): BoxRect => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])];
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    layer.current?.setPointerCapture(e.pointerId);
    const p = point(e);
    start.current = p;
    setDrawing([p[0], p[1], 0, 0]);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    setDrawing(rectOf(start.current, point(e)));
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    const b = rectOf(start.current, point(e));
    start.current = null;
    setDrawing(null);
    // Toque rápido sem arrastar não apaga a caixa que já existe.
    if (b[2] < 0.01 && b[3] < 0.01) return;
    onChange(b.map(v => Math.round(v * 1000) / 1000) as BoxRect);
  };
  // Teclado: as setas movem a caixa (com Shift, mudam o tamanho).
  const onKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 0.02;
    const dir: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const d = dir[e.key];
    if (!d) return;
    e.preventDefault();
    const b: BoxRect = box ?? [0.4, 0.4, 0.2, 0.2];
    if (e.shiftKey) onChange([b[0], b[1], Math.max(0.03, Math.min(1 - b[0], b[2] + d[0])), Math.max(0.03, Math.min(1 - b[1], b[3] + d[1]))]);
    else onChange([Math.max(0, Math.min(1 - b[2], b[0] + d[0])), Math.max(0, Math.min(1 - b[3], b[1] + d[1])), b[2], b[3]]);
  };
  const shown = drawing ?? box;
  return (
    <div ref={layer} className="bu-draw" role="application" tabIndex={0} aria-label={`${label}. Com o teclado, as setas movem a caixa e Shift + setas mudam o tamanho.`}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { start.current = null; setDrawing(null); }} onKeyDown={onKey}>
      {shown && <span className={`bu-draw-box${drawing ? ' live' : ''}`} style={{ left: `${shown[0] * 100}%`, top: `${shown[1] * 100}%`, width: `${shown[2] * 100}%`, height: `${shown[3] * 100}%` }} />}
      {!shown && <span className="bu-draw-hint">Arraste para marcar o objeto</span>}
    </div>
  );
}
