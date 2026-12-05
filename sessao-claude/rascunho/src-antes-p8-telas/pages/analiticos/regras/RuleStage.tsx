// Cena da câmera com o desenho da regra (área em polígono ou linha de passagem com sentido).
// Pontos se adicionam clicando e se arrastam com mouse, toque ou teclado (setas). Coordenadas de 0 a 1.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Camera, RuleShape } from '../../../api/types';
import { CameraMedia } from '../shared';
import { cx } from '../../../lib/core';

const W = 160, H = 90;
type Pt = [number, number];
const clamp = (v: number) => Math.min(1, Math.max(0, Math.round(v * 1000) / 1000));
const pct = (v: number) => `${Math.round(v * 100)}%`;

export type DrawMode = 'polygon' | 'line';

interface Props {
  camera: Camera | undefined;
  shape: RuleShape | null;
  /** Sem onChange = só leitura. */
  onChange?: (shape: RuleShape | null, opts?: { continuing?: boolean }) => void;
  mode?: DrawMode;
  label?: string;
}

/** Lados A e B da linha: A fica à esquerda de quem vai do ponto 1 ao ponto 2. */
export function lineSides(a: Pt, b: Pt) {
  const ax = a[0] * W, ay = a[1] * H, bx = b[0] * W, by = b[1] * H;
  const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
  const nx = dy / len, ny = -dx / len; // normal para o lado A
  const mx = (ax + bx) / 2, my = (ay + by) / 2, k = 11;
  return { mx, my, A: [mx + nx * k, my + ny * k] as Pt, B: [mx - nx * k, my - ny * k] as Pt };
}

export function RuleStage({ camera, shape, onChange, mode = shape?.kind ?? 'polygon', label }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ index: number } | null>(null);
  const [pendingA, setPendingA] = useState<Pt | null>(null);
  const editable = !!onChange;

  const toPoint = (e: { clientX: number; clientY: number }): Pt => {
    const r = svg.current!.getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
  };

  const points: Pt[] = shape?.kind === 'polygon' ? shape.points : shape?.kind === 'line' ? [shape.a, shape.b] : [];

  const moveIndex = (index: number, p: Pt, continuing: boolean) => {
    if (!shape || !onChange) return;
    if (shape.kind === 'polygon') onChange({ ...shape, points: shape.points.map((q, i) => (i === index ? p : q)) }, { continuing });
    else onChange(index === 0 ? { ...shape, a: p } : { ...shape, b: p }, { continuing });
  };

  const removeIndex = (index: number) => {
    if (!onChange || shape?.kind !== 'polygon') return;
    const next = shape.points.filter((_, i) => i !== index);
    onChange(next.length ? { kind: 'polygon', points: next } : null);
  };

  const onBackground = (e: { clientX: number; clientY: number }) => {
    if (!onChange) return;
    const p = toPoint(e);
    if (mode === 'polygon') {
      const pts = shape?.kind === 'polygon' ? shape.points : [];
      onChange({ kind: 'polygon', points: [...pts, p] });
    } else if (shape?.kind !== 'line') {
      if (!pendingA) setPendingA(p);
      else { onChange({ kind: 'line', a: pendingA, b: p, direction: 'both' }); setPendingA(null); }
    }
  };

  const handleDown = (index: number) => (e: PointerEvent<SVGCircleElement>) => {
    e.stopPropagation(); e.preventDefault();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { index };
    moveIndex(index, points[index], false); // guarda o estado anterior para "Desfazer"
  };
  const handleMove = (e: PointerEvent<SVGCircleElement>) => {
    if (!drag.current) return;
    moveIndex(drag.current.index, toPoint(e), true);
  };
  const handleUp = () => { drag.current = null; };

  const handleKey = (index: number) => (e: KeyboardEvent<SVGCircleElement>) => {
    const step = e.shiftKey ? 0.05 : 0.01;
    const [x, y] = points[index];
    const moves: Record<string, Pt> = { ArrowLeft: [x - step, y], ArrowRight: [x + step, y], ArrowUp: [x, y - step], ArrowDown: [x, y + step] };
    if (moves[e.key]) { e.preventDefault(); moveIndex(index, [clamp(moves[e.key][0]), clamp(moves[e.key][1])], false); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && shape?.kind === 'polygon') { e.preventDefault(); removeIndex(index); }
  };

  const sv = (p: Pt) => [p[0] * W, p[1] * H] as const;
  const line = shape?.kind === 'line' ? shape : null;
  const sides = line ? lineSides(line.a, line.b) : null;

  return (
    <div className={cx('rg-stage', editable && 'rg-stage-edit', editable && mode === 'line' && line && 'rg-stage-locked')}>
      <CameraMedia camera={camera} />
      <svg ref={svg} className="rg-draw" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
        role={editable ? 'application' : 'img'}
        aria-label={label ?? (editable ? (mode === 'polygon' ? 'Cena da câmera. Clique para adicionar pontos da área.' : 'Cena da câmera. Clique em dois pontos para criar a linha.') : 'Desenho da regra sobre a cena')}
        onClick={editable ? onBackground : undefined}>
        <defs>
          <marker id="rg-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" className="rg-arrow-head" />
          </marker>
        </defs>
        {shape?.kind === 'polygon' && shape.points.length >= 3 &&
          <polygon className="rg-area" points={shape.points.map(p => sv(p).join(',')).join(' ')} />}
        {shape?.kind === 'polygon' && shape.points.length > 0 && shape.points.length < 3 &&
          <polyline className="rg-area-open" points={shape.points.map(p => sv(p).join(',')).join(' ')} />}
        {line && sides && <>
          <line className="rg-line" x1={line.a[0] * W} y1={line.a[1] * H} x2={line.b[0] * W} y2={line.b[1] * H} />
          {(line.direction === 'ab' || line.direction === 'both') &&
            <line className="rg-dir" x1={sides.A[0]} y1={sides.A[1]} x2={sides.B[0] + (sides.B[0] - sides.mx) * .1} y2={sides.B[1] + (sides.B[1] - sides.my) * .1} markerEnd="url(#rg-arrow)" />}
          {(line.direction === 'ba' || line.direction === 'both') &&
            <line className="rg-dir" x1={sides.B[0]} y1={sides.B[1]} x2={sides.A[0] + (sides.A[0] - sides.mx) * .1} y2={sides.A[1] + (sides.A[1] - sides.my) * .1} markerEnd="url(#rg-arrow)" />}
          <g className="rg-side" transform={`translate(${sides.A[0] + (sides.A[0] - sides.mx) * .55} ${sides.A[1] + (sides.A[1] - sides.my) * .55})`}><circle r="4.2" /><text dy="1.5">A</text></g>
          <g className="rg-side" transform={`translate(${sides.B[0] + (sides.B[0] - sides.mx) * .55} ${sides.B[1] + (sides.B[1] - sides.my) * .55})`}><circle r="4.2" /><text dy="1.5">B</text></g>
        </>}
        {pendingA && <circle className="rg-pending" cx={pendingA[0] * W} cy={pendingA[1] * H} r="2.2" />}
        {points.map((p, i) => {
          const [x, y] = sv(p);
          const name = line ? `Ponta ${i + 1} da linha` : `Ponto ${i + 1} de ${points.length}`;
          return (
            <g key={i} className="rg-handle">
              {editable ? <>
                <circle className="rg-hit" cx={x} cy={y} r="6.5" onPointerDown={handleDown(i)} onPointerMove={handleMove} onPointerUp={handleUp}
                  onPointerCancel={handleUp} onClick={e => e.stopPropagation()} />
                <circle className="rg-dot" cx={x} cy={y} r="2.4" tabIndex={0} role="slider"
                  aria-label={`${name}. Use as setas para mover${line ? '' : ' e Delete para apagar'}.`}
                  aria-valuetext={`horizontal ${pct(p[0])}, vertical ${pct(p[1])}`} aria-valuenow={Math.round(p[0] * 100)} aria-valuemin={0} aria-valuemax={100}
                  onKeyDown={handleKey(i)} onPointerDown={handleDown(i)} onPointerMove={handleMove} onPointerUp={handleUp} onPointerCancel={handleUp}
                  onClick={e => e.stopPropagation()} />
              </> : <circle className="rg-dot" cx={x} cy={y} r="1.8" />}
              {!line && <text className="rg-num" x={x} y={y - 4.2}>{i + 1}</text>}
            </g>
          );
        })}
      </svg>
      {editable && mode === 'line' && !line && <p className="rg-stage-hint">{pendingA ? 'Agora clique onde a linha termina.' : 'Clique onde a linha começa.'}</p>}
      {editable && mode === 'polygon' && points.length < 3 && <p className="rg-stage-hint">{points.length ? `Mais ${3 - points.length} ${3 - points.length === 1 ? 'ponto' : 'pontos'} para fechar a área.` : 'Clique na cena para marcar os cantos da área.'}</p>}
    </div>
  );
}
