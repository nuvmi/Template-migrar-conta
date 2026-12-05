// Movimento de veículos (Passo 7, seção 3.2): só números agregados, nenhuma placa nesta página.
// Também exporta os filtros em pílulas (onde, período, escala), usados por Veículos frequentes.
// "Onde" é o seletor único do Passo 9 (WherePicker, só câmeras que leem placa); a URL guarda ?cameras=… e a unidade fica vazia.
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { MovementPoint, MovementResult, ReportCompare, ReportFilter, ReportScale } from '../../api/types';
import type { ReportContext } from '../../api/client';
import { useMovementReport, useReportContext } from '../../api/hooks';
import { Button, Card, EmptyState, Icon, Loading, Stat } from '../../components/ui';
import { WherePicker } from '../../components/WherePicker';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { autoScale, compareLabels, periodLabels, periodRange, scaleLabels, type PeriodPreset } from '../../lib/reports';
import { brClock, brDate, brDay, brIso, nowIso } from '../../lib/dates';
import { ExportButtons, ReportShell } from './shared';
import { ScheduleButton } from './Agendar';

const DAY = 86_400_000;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const pad = (n: number) => String(n).padStart(2, '0');
const weekdayShort = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const brHourOf = (iso: string) => new Date(Date.parse(iso) - 3 * 3_600_000).getUTCHours();
const shortDay = (iso: string) => brDate(brDay(iso)).slice(0, 5);

/* ---------- Filtros (estado no endereço) ---------- */

export interface ReportFilterState {
  ctx: ReportContext | undefined;
  loading: boolean;
  error: unknown;
  companyParam: string | null;
  unitId: string;
  cameraIds: string[];
  preset: PeriodPreset;
  customFrom: string;
  customTo: string;
  scale: ReportScale | 'auto';
  compare: ReportCompare;
  range: { from: string; to: string };
  /** null enquanto o contexto carrega. */
  filter: ReportFilter | null;
  set: (values: Record<string, string | number | null | undefined>) => void;
}

/** Filtro comum dos relatórios: empresa (equipe NUVMI), onde (câmeras), período, escala e comparação. */
export function useReportFilters(defaultPreset: Exclude<PeriodPreset, 'custom'>): ReportFilterState {
  const set = useSetQuery();
  const companyParam = useQueryParam('empresa') || null;
  const ctxQ = useReportContext(companyParam);
  const ctx = ctxQ.data;
  const camerasParam = useQueryParam('cameras');
  const preset = ((useQueryParam('periodo') || defaultPreset) as PeriodPreset);
  const customFrom = useQueryParam('de');
  const customTo = useQueryParam('ate');
  const scale = (useQueryParam('escala') || 'auto') as ReportScale | 'auto';
  const compare = (useQueryParam('comparar') || 'weeks4') as ReportCompare;
  const today = brDay(nowIso());

  // Passo 9: a escolha é por câmeras (seletor "Onde"); a unidade fica vazia (o servidor já limita ao que a pessoa vê).
  const unitId = '';
  const cameraKey = useMemo(() => {
    const ids = camerasParam.split(',').filter(Boolean);
    const valid = ctx ? ids.filter(id => ctx.cameras.some(c => c.id === id)) : ids;
    return valid.join(',');
  }, [camerasParam, ctx]);
  const cameraIds = useMemo(() => cameraKey.split(',').filter(Boolean), [cameraKey]);

  const range = useMemo(() => {
    if (preset === 'custom' && /^\d{4}-\d\d-\d\d$/.test(customFrom) && /^\d{4}-\d\d-\d\d$/.test(customTo) && customTo >= customFrom) {
      return { from: brIso(customFrom, '00:00'), to: brIso(customTo, '23:59:59') };
    }
    return periodRange(preset === 'custom' ? defaultPreset : preset, nowIso());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, customFrom, customTo, defaultPreset, today]);

  const filter = useMemo<ReportFilter | null>(() => (ctx ? {
    companyId: ctx.companyId, unitIds: unitId ? [unitId] : [], cameraIds, from: range.from, to: range.to, scale, compare
  } : null), [ctx, unitId, cameraIds, range.from, range.to, scale, compare]);

  return {
    ctx, loading: ctxQ.isLoading, error: ctxQ.error, companyParam, unitId, cameraIds, preset, customFrom, customTo, scale, compare, range, filter, set
  };
}

/** Texto legível dos filtros (cabeçalho do arquivo exportado). */
export function filtersText(f: ReportFilterState, extra: string[] = []) {
  const parts: string[] = [];
  if (f.ctx && f.ctx.companies.length > 1) parts.push(f.ctx.companies.find(c => c.id === f.ctx!.companyId)?.name ?? '');
  parts.push(cameraLabel(f));
  parts.push(`Período: ${periodText(f)}`);
  return [...parts, ...extra].filter(Boolean).join(' · ');
}
function cameraLabel(f: ReportFilterState) {
  const names = f.cameraIds.map(id => f.ctx?.cameras.find(c => c.id === id)?.name ?? id);
  if (!names.length) return 'Todas as câmeras de placa';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} e ${names[1]}`;
  return `${names.length} câmeras`;
}
function periodText(f: ReportFilterState) {
  if (f.preset !== 'custom' || !f.customFrom) return periodLabels[f.preset === 'custom' ? 'today' : f.preset];
  return f.customFrom === f.customTo ? brDate(f.customFrom) : `${brDate(f.customFrom).slice(0, 5)} a ${brDate(f.customTo).slice(0, 5)}`;
}

/** Uma pílula de filtro que abre uma pequena janela com as opções. */
export function Pill({ label, value, children, wide }: { label: string; value: ReactNode; wide?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const close = () => { setOpen(false); btn.current?.focus(); };
  return (
    <div className="rp-pill-wrap" ref={ref}>
      <button ref={btn} type="button" className={`rp-pill${open ? ' open' : ''}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(o => !o)}>
        <span className="rp-pill-label">{label}:</span> <strong>{value}</strong><Icon name="chevron" size={14} />
      </button>
      {open && <div id={id} className={`rp-pop${wide ? ' rp-pop-wide' : ''}`} role="group" aria-label={label}>{children(close)}</div>}
    </div>
  );
}

/** Opção de uma pílula (uma escolha só). */
export function PillOption({ active, onClick, children, disabled, hint }: { active: boolean; onClick: () => void; children: ReactNode; disabled?: boolean; hint?: string }) {
  return (
    <button type="button" className={`rp-opt${active ? ' active' : ''}`} aria-pressed={active} disabled={disabled} onClick={onClick}>
      <span className="rp-opt-check">{active && <Icon name="check" size={14} />}</span>
      <span>{children}{hint && <small>{hint}</small>}</span>
    </button>
  );
}

/** Pílulas: empresa (equipe NUVMI), onde (seletor único), período e, no Movimento, escala e comparação. */
export function ReportFilterBar({ f, withScale, children }: { f: ReportFilterState; withScale?: boolean; children?: ReactNode }) {
  const ctx = f.ctx;
  const [from, setFrom] = useState(f.customFrom || brDay(f.range.from));
  const [to, setTo] = useState(f.customTo || brDay(f.range.to));
  const { data: visible } = useVisibleCameras();
  // Câmeras de placa da empresa do relatório (as que o servidor mandou no contexto), com os dados completos para o seletor.
  const pool = useMemo(() => (ctx ? visible.filter(c => c.companyId === ctx.companyId && ctx.cameras.some(x => x.id === c.id)) : []), [visible, ctx]);
  if (!ctx) return null;
  const today = brDay(nowIso());
  const minDay = brDay(new Date(Date.parse(brIso(today, '12:00')) - (ctx.retentionDays - 1) * DAY).toISOString());
  const effective = f.scale === 'auto' ? autoScale(f.range.from, f.range.to) : f.scale;
  const long = Date.parse(f.range.to) - Date.parse(f.range.from) > 2 * DAY;
  const company = ctx.companies.find(c => c.id === ctx.companyId);
  return (
    <div className="rp-filters" role="group" aria-label="Filtros do relatório">
      {ctx.companies.length > 1 && (
        <Pill label="Empresa" value={company?.name ?? '—'}>
          {close => <div className="rp-opts rp-opts-scroll">{ctx.companies.map(c => (
            <PillOption key={c.id} active={c.id === ctx.companyId} onClick={() => { f.set({ empresa: c.id, unidade: null, cameras: null }); close(); }}>{c.name}</PillOption>
          ))}</div>}
        </Pill>
      )}
      <WherePicker cameras={pool} value={f.cameraIds} only="plates" allLabel="Todas as câmeras de placa"
        onChange={ids => f.set({ unidade: null, cameras: ids.length && ids.length < pool.length ? ids.join(',') : null })} />
      <Pill label="Período" value={periodText(f)} wide>
        {close => (
          <div className="rp-opts">
            {(['today', 'yesterday', '7d', '30d'] as const).map(p => (
              <PillOption key={p} active={f.preset === p} onClick={() => { f.set({ periodo: p, de: null, ate: null }); close(); }}>{periodLabels[p]}</PillOption>
            ))}
            <div className={`rp-custom${f.preset === 'custom' ? ' active' : ''}`}>
              <span className="rp-custom-title">Personalizado</span>
              <div className="rp-custom-dates">
                <label><span>De</span><input type="date" className="field-control" min={minDay} max={today} value={from} onChange={e => setFrom(e.target.value)} /></label>
                <label><span>Até</span><input type="date" className="field-control" min={from || minDay} max={today} value={to} onChange={e => setTo(e.target.value)} /></label>
              </div>
              <Button variant="primary" disabled={!from || !to || to < from} onClick={() => { f.set({ periodo: 'custom', de: from, ate: to }); close(); }}>Aplicar</Button>
              <small>As leituras ficam guardadas por {ctx.retentionDays} dias.</small>
            </div>
          </div>
        )}
      </Pill>
      {withScale && (
        <Pill label="Escala" value={f.scale === 'auto' ? `${scaleLabels[effective]} (automática)` : scaleLabels[f.scale]}>
          {close => <div className="rp-opts">
            <PillOption active={f.scale === 'auto'} onClick={() => { f.set({ escala: null }); close(); }} hint={`até 2 dias: 1 hora; até 31 dias: 1 dia`}>Automática</PillOption>
            {(Object.keys(scaleLabels) as ReportScale[]).map(s => (
              <PillOption key={s} active={f.scale === s} disabled={s === '15m' && long} hint={s === '15m' && long ? 'só para até 2 dias' : undefined}
                onClick={() => { f.set({ escala: s }); close(); }}>{scaleLabels[s]}</PillOption>
            ))}
          </div>}
        </Pill>
      )}
      {withScale && (
        <Pill label="Comparar com" value={compareShort(f.compare)} wide>
          {close => <div className="rp-opts">
            {(Object.keys(compareLabels) as ReportCompare[]).map(c => (
              <PillOption key={c} active={f.compare === c} onClick={() => { f.set({ comparar: c === 'weeks4' ? null : c }); close(); }}>{cap(compareLabels[c])}</PillOption>
            ))}
          </div>}
        </Pill>
      )}
      {children}
    </div>
  );
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const compareShort = (c: ReportCompare) => (c === 'weeks4' ? 'média de 4 semanas' : compareLabels[c]);

/* ---------- Textos de intervalo ---------- */

export function bucketLabel(p: { start: string; end: string }, scale: ReportScale) {
  if (scale === '1h') { const h = brHourOf(p.start); return `${pad(h)}h–${pad((h + 1) % 24)}h`; }
  if (scale === '15m') return `${brClock(p.start)}–${brClock(new Date(Date.parse(p.end) + 1000).toISOString())}`;
  if (scale === '1d') return `${weekdayShort[new Date(Date.parse(p.start) - 3 * 3_600_000).getUTCDay()]} ${shortDay(p.start)}`;
  return `semana de ${shortDay(p.start)}`;
}
function tickLabel(p: MovementPoint, scale: ReportScale) {
  if (scale === '1h') return `${pad(brHourOf(p.start))}h`;
  if (scale === '15m') return brClock(p.start);
  return shortDay(p.start);
}

/* ---------- Gráfico ---------- */

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(v: number) {
  // Quatro linhas de grade com números redondos.
  const raw = Math.max(1, v / 4);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = (mag >= 10 ? [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] : [1, 2, 3, 4, 5, 6, 8, 10]).map(m => m * mag).find(s => s >= raw) ?? 10 * mag;
  return step * 4;
}

function MovementChart({ result, compareText, onOpen }: { result: MovementResult; compareText: string | null; onOpen: ((p: MovementPoint) => void) | null }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const series = result.series;
  const n = series.length;
  const W = Math.max(280, width), H = width < 500 ? 220 : 270;
  const L = 38, R = 10, T = 22, B = 26;
  const pw = W - L - R, ph = H - T - B;
  const max = niceMax(Math.max(1, ...series.map(p => Math.max(p.passages ?? 0, p.normal ?? 0))));
  const band = pw / Math.max(1, n);
  const x = (i: number) => L + band * (i + 0.5);
  const y = (v: number) => T + ph - (v / max) * ph;
  const ticks = [0, 1, 2, 3, 4].map(k => (max / 4) * k);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 52))));

  const done = series.map((p, i) => ({ p, i })).filter(({ p }) => p.passages !== null && !p.inProgress);
  const live = series.findIndex(p => p.inProgress && p.passages !== null);
  const solid = done.map(({ p, i }) => `${x(i)},${y(p.passages!)}`).join(' ');
  const lastDone = done.length ? done[done.length - 1] : null;
  const normalPts = series.map((p, i) => (p.normal === null ? null : [x(i), y(p.normal)] as const)).filter(Boolean) as Array<readonly [number, number]>;
  const normalLine = normalPts.map(([a, b]) => `${a},${b}`).join(' ');
  const normalArea = normalPts.length ? `M${normalPts[0][0]},${T + ph} L${normalLine.replace(/ /g, ' L')} L${normalPts[normalPts.length - 1][0]},${T + ph} Z` : '';
  const futureFrom = series.findIndex(p => p.passages === null);
  const nowX = futureFrom > 0 ? L + band * futureFrom : null;
  const h = hover !== null ? series[hover] : null;
  const fmtV = (v: number | null) => (v === null ? '—' : fmt(v));
  const desc = (p: MovementPoint) => `${bucketLabel(p, result.scale)}: ${p.passages === null ? 'ainda não aconteceu' : `${fmt(p.passages)} passagens${p.inProgress ? ' até agora' : ''}`}${p.normal !== null ? `, dia normal ${fmt(p.normal)}` : ''}`;

  return (
    <div className="rp-chart" ref={wrapRef}>
      {width > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Passagens por ${scaleLabels[result.scale]}${compareText ? `, comparadas com ${compareText}` : ''}`}>
          {ticks.map(t => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="rp-grid" />
              <text x={L - 6} y={y(t) + 4} className="rp-axis" textAnchor="end">{fmt(Math.round(t))}</text>
            </g>
          ))}
          {series.map((p, i) => (i % every === 0 ? <text key={p.start} x={x(i)} y={H - 7} className="rp-axis" textAnchor="middle">{tickLabel(p, result.scale)}</text> : null))}
          {normalArea && <path d={normalArea} className="rp-normal-area" />}
          {normalLine && <polyline points={normalLine} className="rp-normal-line" />}
          {nowX !== null && (
            <g>
              <line x1={nowX} x2={nowX} y1={T - 6} y2={T + ph} className="rp-now" />
              <text x={nowX + (nowX > W - 190 ? -6 : 6)} y={T - 9} className="rp-axis rp-now-text" textAnchor={nowX > W - 190 ? 'end' : 'start'}>
                agora {brClock(nowIso())}{width > 560 ? ' · o resto ainda não aconteceu' : ''}
              </text>
            </g>
          )}
          {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ph} className="rp-hover-line" />}
          {solid && <polyline points={solid} className="rp-today" />}
          {live >= 0 && lastDone && live === lastDone.i + 1 && (
            <line x1={x(lastDone.i)} y1={y(lastDone.p.passages!)} x2={x(live)} y2={y(series[live].passages!)} className="rp-today rp-live" />
          )}
          {live >= 0 && <circle cx={x(live)} cy={y(series[live].passages!)} r={3.5} className="rp-live-dot" />}
          {done.length < 40 && done.map(({ p, i }) => <circle key={p.start} cx={x(i)} cy={y(p.passages!)} r={hover === i ? 4.5 : 2.5} className="rp-dot" />)}
          {series.map((p, i) => {
            const clickable = !!onOpen && p.passages !== null;
            return (
              <rect key={p.start} x={L + band * i} y={T} width={band} height={ph} className={`rp-hit${clickable ? ' clickable' : ''}`}
                tabIndex={p.passages !== null ? 0 : -1} role={clickable ? 'link' : 'img'} aria-label={desc(p) + (clickable ? '. Abrir as passagens' : '')}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                onClick={() => clickable && onOpen!(p)}
                onKeyDown={e => { if (clickable && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen!(p); } }} />
            );
          })}
        </svg>
      )}
      {h && hover !== null && (
        <div className="rp-tip" style={{ left: Math.min(Math.max(x(hover), 90), W - 90), top: 4 }} aria-hidden="true">
          <strong>{bucketLabel(h, result.scale)}</strong>
          <span><i className="rp-key rp-key-today" />{h.passages === null ? 'ainda não aconteceu' : `${fmtV(h.passages)} passagens${h.inProgress ? ' até agora' : ''}`}</span>
          {h.normal !== null && <span><i className="rp-key rp-key-normal" />normal {fmtV(h.normal)}</span>}
          {onOpen && h.passages !== null && <em>clique para ver as passagens</em>}
        </div>
      )}
    </div>
  );
}

/* ---------- Barras ---------- */

export function Bars({ items, unit }: { items: Array<{ key: string; label: string; value: number; tone?: string }>; unit: 'n' | 'pct' }) {
  const max = Math.max(1, ...items.map(i => i.value));
  if (!items.length) return <p className="rp-muted">Sem passagens no período.</p>;
  return (
    <ul className="rp-bars">
      {items.map(i => (
        <li key={i.key}>
          <span className="rp-bar-label">{i.label}</span>
          <span className="rp-bar-track" aria-hidden="true"><span className={`rp-bar-fill${i.tone ? ` ${i.tone}` : ''}`} style={{ width: `${(i.value / (unit === 'pct' ? 100 : max)) * 100}%` }} /></span>
          <span className="rp-bar-value">{unit === 'pct' ? `${fmtPct(i.value)}%` : fmt(i.value)}</span>
        </li>
      ))}
    </ul>
  );
}
const fmtPct = (v: number) => (Math.round(v * 10) / 10).toLocaleString('pt-BR');

/* ---------- Página ---------- */

export function MovementPage() {
  const { can } = useMyPermissions();
  const navigate = useNavigate();
  const f = useReportFilters('today');
  const { data: r, isLoading, error, isFetching } = useMovementReport(can('reports.view') ? f.filter : null);

  if (!can('reports.view')) {
    return (
      <ReportShell kind="movement" title="Movimento de veículos">
        <EmptyState title="Sem acesso a este relatório" description="Você não tem permissão para ver o movimento de veículos. Peça ao administrador da sua empresa." />
      </ReportShell>
    );
  }

  const compareText = r && r.compare !== 'none' ? compareLabels[r.compare] : null;
  const includesNow = Date.parse(f.range.to) >= Date.parse(nowIso());
  const delta = r?.deltaVsNormal ?? null;
  const deltaText = delta === null ? 'sem comparação' : `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${fmtPct(Math.abs(delta * 100))}% sobre o normal${includesNow ? ' neste horário' : ''}`;
  const openHour = can('plates.view') && r ? (p: MovementPoint) => {
    const end = p.end < nowIso() ? p.end : nowIso();
    navigate(`/ocr-lpr?de=${encodeURIComponent(p.start)}&ate=${encodeURIComponent(end)}&cameras=${r.cameraIds.join(',')}`);
  } : null;
  const busy = r?.busiest;
  const extra = [r ? `Escala: ${scaleLabels[r.scale]}` : '', compareText ? `Comparado com: ${compareText}` : ''];

  return (
    <ReportShell kind="movement" title="Movimento de veículos"
      description="Quantas passagens as câmeras de placa registraram, comparadas com um dia normal."
      actions={<>
        <ExportButtons disabled={!f.filter} input={() => (f.filter ? { kind: 'movement', params: f.filter, title: 'Movimento de veículos', filtersText: filtersText(f, extra) } : null)} />
        {f.ctx && <ScheduleButton kind="movement" unitIds={f.filter?.unitIds ?? []} cameraIds={f.cameraIds} companyId={f.ctx.companyId} />}
      </>}>
      {f.loading ? <Loading /> : !f.ctx ? (
        <EmptyState title="Nenhuma câmera de placa" description={f.error instanceof Error ? f.error.message : 'Não há câmeras de placa disponíveis para este relatório.'} />
      ) : (
        <>
          <div className="rp-toolbar">
            <ReportFilterBar f={f} withScale />
            {r && <span className="rp-updated" aria-live="polite">{isFetching ? 'atualizando…' : `atualizado às ${brClock(r.generatedAt)}`}</span>}
          </div>
          {error ? <EmptyState title="Não foi possível gerar o relatório" description={error instanceof Error ? error.message : 'Tente novamente.'} />
            : isLoading || !r ? <Loading label="Calculando o movimento…" /> : (
              <>
                <div className="rp-stats">
                  <Stat icon="route" label={includesNow ? 'Passagens até agora' : 'Passagens'} value={fmt(r.passages)}
                    meta={<span className={delta === null ? '' : delta > 0.05 ? 'rp-up' : delta < -0.05 ? 'rp-down' : ''}>{deltaText}</span>} />
                  <Stat icon="layers" label="Veículos diferentes" value={fmt(r.distinct)} meta="cada placa contada uma vez" />
                  <Stat icon="clock" label={r.scale === '1h' || r.scale === '15m' ? 'Hora mais cheia' : r.scale === '1d' ? 'Dia mais cheio' : 'Semana mais cheia'}
                    value={busy ? bucketLabel(busy, r.scale) : '—'} meta={busy ? `${fmt(busy.passages)} passagens` : 'ainda sem passagens'} />
                  <Stat icon="alert" label="Não cadastrados" value={`${fmtPct(r.unregisteredPct)}%`}
                    meta={<>dos veículos · {fmt(r.unregistered)} {r.unregistered === 1 ? 'veículo' : 'veículos'}{can('reports.frequent') && <> · <Link className="link" to={`/relatorios/frequentes?nao-cadastrados=1${f.ctx.companies.length > 1 ? `&empresa=${f.ctx.companyId}` : ''}`}>ver lista</Link></>}</>} />
                </div>
                <div className="rp-move-grid">
                  <Card title={`Passagens por ${r.scale === '1h' ? 'hora' : r.scale === '15m' ? '15 minutos' : r.scale === '1d' ? 'dia' : 'semana'}`} className="rp-chart-card">
                    <MovementChart result={r} compareText={compareText} onOpen={openHour} />
                    <div className="rp-legend">
                      <span><i className="rp-key rp-key-today" />{includesNow && r.scale === '1h' ? 'Hoje' : 'Período escolhido'}</span>
                      {compareText && <span><i className="rp-key rp-key-normal" />Dia normal ({compareText})</span>}
                      {r.series.some(p => p.inProgress) && <span><i className="rp-key rp-key-live" />Em andamento</span>}
                      {openHour && <span className="rp-legend-hint">Clique num intervalo para ver as passagens</span>}
                    </div>
                  </Card>
                  <div className="rp-side">
                    <Card title="Por câmera">
                      <Bars unit="n" items={r.byCamera.map(c => ({ key: c.cameraId, label: c.name, value: c.passages }))} />
                    </Card>
                    <Card title="Tipo de veículo · % das passagens">
                      <Bars unit="pct" items={r.byType.map(t => ({ key: t.type, label: t.type, value: t.pct }))} />
                    </Card>
                    <Card title="Quem passou · % das passagens">
                      {f.ctx.hasRegistry
                        ? <Bars unit="pct" items={[...r.bySituation].sort((a, b) => b.pct - a.pct).map(s => ({
                          key: s.situation, label: s.situation === 'resident' ? f.ctx!.residentLabel : s.label, value: s.pct, tone: s.situation === 'unregistered' ? 'warn' : undefined
                        }))} />
                        : <p className="rp-muted">A empresa não tem o cadastro da portaria. Sem ele não dá para separar {f.ctx.residentLabel.toLowerCase()}, visitantes e não cadastrados.</p>}
                    </Card>
                    <div className="rp-quality">
                      <Icon name="checkCircle" size={16} />
                      <span>Placas lidas inteiras: <strong>{fmtPct(r.fullReadPct)}%</strong>
                        {r.partialReads > 0 && <> · {fmt(r.partialReads)} {r.partialReads === 1 ? 'lida' : 'lidas'} pela metade
                          {can('reads.fix') && <> · <Link className="link" to="/relatorios/leituras-para-corrigir">corrigir {fmt(r.partialReads)} {r.partialReads === 1 ? 'leitura' : 'leituras'}</Link></>}</>}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
        </>
      )}
    </ReportShell>
  );
}
