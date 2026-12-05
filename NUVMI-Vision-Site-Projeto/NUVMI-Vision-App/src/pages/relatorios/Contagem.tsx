// Contagem de pessoas e veículos (Passo 8, seção 7): quantos passaram numa câmera, por intervalo, na câmera inteira
// ou ao cruzar uma linha de regra de alarme (entrou/saiu), comparado com um dia normal, como o Movimento.
// Só números agregados: ninguém é identificado. Abre para quem vê a câmera (live.view). Ainda não dá para agendar.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import type { Camera, CountObject, ReportCompare, ReportScale, SceneCountPoint, SceneCountQuery, SceneCountResult } from '../../api/types';
import { useCollection, useSceneCount } from '../../api/hooks';
import { Button, Card, EmptyState, Icon, Loading, Stat } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { autoScale, compareLabels, periodLabels, periodRange, scaleLabels, type PeriodPreset } from '../../lib/reports';
import { countObjectLabels } from '../../lib/search';
import { brClock, brDate, brDay, brIso, nowIso } from '../../lib/dates';
import { ExportButtons, ReportShell } from './shared';
import { Pill, PillOption, bucketLabel } from './Movimento';

const DAY = 86_400_000;
const fmt = (n: number) => n.toLocaleString('pt-BR');
const pad = (n: number) => String(n).padStart(2, '0');
const brHourOf = (iso: string) => new Date(Date.parse(iso) - 3 * 3_600_000).getUTCHours();
const shortDay = (iso: string) => brDate(brDay(iso)).slice(0, 5);
const fmtPct = (v: number) => (Math.round(v * 10) / 10).toLocaleString('pt-BR');
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const OBJECTS: CountObject[] = ['person', 'vehicle', 'bicycle'];
const objectIcon: Record<CountObject, string> = { person: 'users', vehicle: 'route', bicycle: 'activity' };
const isPlateCam = (c: Camera) => (c.algorithms ?? []).some(a => a.key === 'plates' && a.enabled);

/* ---------- Gráfico (hoje × dia normal) ---------- */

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
  const raw = Math.max(1, v / 4);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 3, 4, 5, 6, 8, 10].map(m => m * mag).find(s => s >= raw) ?? 10 * mag;
  return Math.max(4, step * 4);
}
function tickLabel(p: SceneCountPoint, scale: ReportScale) {
  if (scale === '1h') return `${pad(brHourOf(p.start))}h`;
  if (scale === '15m') return brClock(p.start);
  return shortDay(p.start);
}

function CountChart({ result, many, compareText }: { result: SceneCountResult; many: string; compareText: string | null }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const series = result.series;
  const n = series.length;
  const W = Math.max(260, width), H = width < 500 ? 220 : 270;
  const L = 36, R = 10, T = 22, B = 26;
  const pw = W - L - R, ph = H - T - B;
  const max = niceMax(Math.max(1, ...series.map(p => Math.max(p.count ?? 0, p.normal ?? 0))));
  const band = pw / Math.max(1, n);
  const x = (i: number) => L + band * (i + 0.5);
  const y = (v: number) => T + ph - (v / max) * ph;
  const ticks = [0, 1, 2, 3, 4].map(k => (max / 4) * k);
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(pw / 52))));
  const done = series.map((p, i) => ({ p, i })).filter(({ p }) => p.count !== null && !p.inProgress);
  const live = series.findIndex(p => p.inProgress && p.count !== null);
  const solid = done.map(({ p, i }) => `${x(i)},${y(p.count!)}`).join(' ');
  const lastDone = done.length ? done[done.length - 1] : null;
  const normalPts = series.map((p, i) => (p.normal === null ? null : [x(i), y(p.normal)] as const)).filter(Boolean) as Array<readonly [number, number]>;
  const normalLine = normalPts.map(([a, b]) => `${a},${b}`).join(' ');
  const normalArea = normalPts.length ? `M${normalPts[0][0]},${T + ph} L${normalLine.replace(/ /g, ' L')} L${normalPts[normalPts.length - 1][0]},${T + ph} Z` : '';
  const futureFrom = series.findIndex(p => p.count === null);
  const nowX = futureFrom > 0 ? L + band * futureFrom : null;
  const h = hover !== null ? series[hover] : null;
  const desc = (p: SceneCountPoint) => `${bucketLabel(p, result.scale)}: ${p.count === null ? 'ainda não aconteceu' : `${fmt(p.count)} ${many}${p.inProgress ? ' até agora' : ''}`}${p.normal !== null ? `, dia normal ${fmt(p.normal)}` : ''}${p.entered !== null ? `, entraram ${fmt(p.entered)}, saíram ${fmt(p.exited ?? 0)}` : ''}`;

  return (
    <div className="rp-chart" ref={wrapRef}>
      {width > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`${cap(many)} por ${scaleLabels[result.scale]}${compareText ? `, comparadas com ${compareText}` : ''}`}>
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
            <line x1={x(lastDone.i)} y1={y(lastDone.p.count!)} x2={x(live)} y2={y(series[live].count!)} className="rp-today rp-live" />
          )}
          {live >= 0 && <circle cx={x(live)} cy={y(series[live].count!)} r={3.5} className="rp-live-dot" />}
          {done.length < 40 && done.map(({ p, i }) => <circle key={p.start} cx={x(i)} cy={y(p.count!)} r={hover === i ? 4.5 : 2.5} className="rp-dot" />)}
          {series.map((p, i) => (
            <rect key={p.start} x={L + band * i} y={T} width={band} height={ph} className="rp-hit" tabIndex={p.count !== null ? 0 : -1} role="img" aria-label={desc(p)}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
          ))}
        </svg>
      )}
      {h && hover !== null && (
        <div className="rp-tip" style={{ left: Math.min(Math.max(x(hover), 90), W - 90), top: 4 }} aria-hidden="true">
          <strong>{bucketLabel(h, result.scale)}</strong>
          <span><i className="rp-key rp-key-today" />{h.count === null ? 'ainda não aconteceu' : `${fmt(h.count)} ${many}${h.inProgress ? ' até agora' : ''}`}</span>
          {h.normal !== null && <span><i className="rp-key rp-key-normal" />normal {fmt(h.normal)}</span>}
          {h.entered !== null && <span className="ct-tip-io">entraram {fmt(h.entered)} · saíram {fmt(h.exited ?? 0)}</span>}
        </div>
      )}
    </div>
  );
}

/* ---------- Página ---------- */

export function SceneCountPage() {
  const { can } = useMyPermissions();
  const set = useSetQuery();
  const { data: cameras, isLoading } = useVisibleCameras();
  const { data: companies } = useCollection('companies');
  const cameraParam = useQueryParam('camera');
  const objectParam = useQueryParam('objeto') as CountObject | '';
  const lineParam = useQueryParam('linha');
  const preset = (useQueryParam('periodo') || 'today') as PeriodPreset;
  const customFrom = useQueryParam('de');
  const customTo = useQueryParam('ate');
  const scale = (useQueryParam('escala') || 'auto') as ReportScale | 'auto';
  const compare = (useQueryParam('comparar') || 'weeks4') as ReportCompare;
  const allowed = can('live.view');

  const camera = cameras.find(c => c.id === cameraParam) ?? cameras[0] ?? null;
  const object: CountObject = OBJECTS.includes(objectParam as CountObject) ? (objectParam as CountObject) : camera && isPlateCam(camera) ? 'vehicle' : 'person';
  const today = brDay(nowIso());
  const range = useMemo(() => {
    if (preset === 'custom' && /^\d{4}-\d\d-\d\d$/.test(customFrom) && /^\d{4}-\d\d-\d\d$/.test(customTo) && customTo >= customFrom) {
      return { from: brIso(customFrom, '00:00'), to: brIso(customTo, '23:59:59') };
    }
    return periodRange(preset === 'custom' ? 'today' : preset, nowIso());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, customFrom, customTo, today]);
  const query = useMemo<SceneCountQuery | null>(() => (allowed && camera ? {
    companyId: camera.companyId ?? null, cameraId: camera.id, object, lineId: lineParam || null, from: range.from, to: range.to, scale, compare
  } : null), [allowed, camera, object, lineParam, range.from, range.to, scale, compare]);
  const { data: r, isLoading: loadingCount, error, isFetching } = useSceneCount(query);

  const title = 'Contagem de pessoas e veículos';
  if (!allowed) {
    return (
      <ReportShell kind="scene_count" title={title}>
        <EmptyState title="Sem acesso a este relatório" description="A contagem abre para quem pode ver as câmeras. Peça ao administrador da sua empresa." />
      </ReportShell>
    );
  }
  if (isLoading) return <ReportShell kind="scene_count" title={title}><Loading /></ReportShell>;
  if (!camera) {
    return (
      <ReportShell kind="scene_count" title={title}>
        <EmptyState title="Nenhuma câmera" description="Você ainda não vê nenhuma câmera ativa. A contagem precisa de uma câmera." />
      </ReportShell>
    );
  }

  const labels = countObjectLabels[object];
  const line = r?.lineId ? r.lines.find(l => l.id === r.lineId) ?? null : null;
  const compareText = r && r.compare !== 'none' ? compareLabels[r.compare] : null;
  const includesNow = Date.parse(range.to) >= Date.parse(nowIso());
  const delta = r?.deltaVsNormal ?? null;
  const deltaText = delta === null ? 'sem comparação' : `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${fmtPct(Math.abs(delta * 100))}%`;
  const effective = scale === 'auto' ? autoScale(range.from, range.to) : scale;
  const long = Date.parse(range.to) - Date.parse(range.from) > 2 * DAY;
  // Só números: a contagem vale pelo menos 30 dias para trás, mesmo com gravação guardada por menos tempo.
  const retention = Math.max(30, camera.retention ?? 7);
  const multiCompany = new Set(cameras.map(c => c.companyId)).size > 1;
  const companyName = (id: string | null | undefined) => companies.find(c => c.id === id)?.name ?? '';
  const periodText = preset !== 'custom' || !customFrom ? periodLabels[preset === 'custom' ? 'today' : preset]
    : customFrom === customTo ? brDate(customFrom) : `${brDate(customFrom).slice(0, 5)} a ${brDate(customTo).slice(0, 5)}`;
  const whereText = line ? `linha “${line.name}”` : 'câmera inteira';
  const filtersText = [multiCompany ? companyName(camera.companyId) : '', camera.name, cap(labels.many), `Onde: ${whereText}`, `Período: ${periodText}`,
    r ? `Escala: ${scaleLabels[r.scale]}` : '', compareText ? `Comparado com: ${compareText}` : ''].filter(Boolean).join(' · ');
  const busy = r?.busiest;

  return (
    <ReportShell kind="scene_count" title={title}
      description="Quantas pessoas, veículos ou bicicletas passaram numa câmera, comparado com um dia normal."
      actions={<ExportButtons disabled={!query || !r} input={() => (query ? { kind: 'scene_count', params: query, title, filtersText } : null)} />}>
      <div className="rp-toolbar">
        <div className="rp-filters" role="group" aria-label="Filtros da contagem">
          <Pill label="Câmera" value={camera.name} wide>
            {close => (
              <div className="rp-opts rp-opts-scroll">
                {cameras.map((c, i) => (
                  <div key={c.id}>
                    {multiCompany && (i === 0 || cameras[i - 1].companyId !== c.companyId) && <span className="ct-opt-group">{companyName(c.companyId)}</span>}
                    <PillOption active={c.id === camera.id} hint={c.unit || undefined}
                      onClick={() => { set({ camera: c.id, linha: null, objeto: null }); close(); }}>{c.name}</PillOption>
                  </div>
                ))}
              </div>
            )}
          </Pill>
          <Pill label="O quê" value={cap(labels.many)}>
            {close => <div className="rp-opts">{OBJECTS.map(o => (
              <PillOption key={o} active={o === object} onClick={() => { set({ objeto: o }); close(); }}>{cap(countObjectLabels[o].many)}</PillOption>
            ))}</div>}
          </Pill>
          <Pill label="Onde contar" value={line ? line.name : 'Câmera inteira'} wide>
            {close => (
              <div className="rp-opts">
                <PillOption active={!lineParam} onClick={() => { set({ linha: null }); close(); }} hint="tudo o que aparece na imagem">Câmera inteira</PillOption>
                {(r?.lines ?? []).map(l => (
                  <PillOption key={l.id} active={lineParam === l.id} hint="separa quem entrou e quem saiu" onClick={() => { set({ linha: l.id }); close(); }}>Linha “{l.name}”</PillOption>
                ))}
                {r && !r.lines.length && <p className="ct-pop-note">Esta câmera não tem linha. Desenhe uma linha numa <Link className="link" to="/perimetros/novo">regra de alarme</Link> para contar quem entrou e saiu.</p>}
              </div>
            )}
          </Pill>
          <PeriodPill preset={preset} customFrom={customFrom} customTo={customTo} range={range} retention={retention} text={periodText} set={set} />
          <Pill label="Escala" value={scale === 'auto' ? `${scaleLabels[effective]} (automática)` : scaleLabels[scale]}>
            {close => <div className="rp-opts">
              <PillOption active={scale === 'auto'} onClick={() => { set({ escala: null }); close(); }} hint="até 2 dias: 1 hora; até 31 dias: 1 dia">Automática</PillOption>
              {(Object.keys(scaleLabels) as ReportScale[]).map(s => (
                <PillOption key={s} active={scale === s} disabled={s === '15m' && long} hint={s === '15m' && long ? 'só para até 2 dias' : undefined}
                  onClick={() => { set({ escala: s }); close(); }}>{scaleLabels[s]}</PillOption>
              ))}
            </div>}
          </Pill>
          <Pill label="Comparar com" value={compare === 'weeks4' ? 'média de 4 semanas' : compareLabels[compare]} wide>
            {close => <div className="rp-opts">
              {(Object.keys(compareLabels) as ReportCompare[]).map(c => (
                <PillOption key={c} active={compare === c} onClick={() => { set({ comparar: c === 'weeks4' ? null : c }); close(); }}>{cap(compareLabels[c])}</PillOption>
              ))}
            </div>}
          </Pill>
        </div>
        {r && <span className="rp-updated" aria-live="polite">{isFetching ? 'atualizando…' : `atualizado às ${brClock(r.generatedAt)}`}</span>}
      </div>

      <p className="ct-privacy"><Icon name="shield" size={15} />Só números: ninguém é identificado. Sem rosto, sem placa, sem nome.</p>

      {error ? <EmptyState title="Não foi possível contar" description={error instanceof Error ? error.message : 'Tente novamente.'} />
        : loadingCount || !r ? <Loading label="Contando…" /> : (
          <>
            <div className="rp-stats">
              <Stat icon={objectIcon[object]} label={`${cap(labels.many)}${includesNow ? ' até agora' : ''}`} value={fmt(r.total)}
                meta={line ? `cruzaram a linha “${line.name}”` : 'na câmera inteira'} />
              <Stat icon="chart" label="Contra o normal" value={deltaText}
                meta={<span className={delta === null ? '' : delta > 0.05 ? 'rp-up' : delta < -0.05 ? 'rp-down' : ''}>{compareText ? `${includesNow ? 'neste horário, ' : ''}${compareText}` : 'escolha uma comparação'}</span>} />
              <Stat icon="arrowUpRight" label="Entraram · saíram" value={r.entered !== null ? `${fmt(r.entered)} · ${fmt(r.exited ?? 0)}` : '—'}
                meta={r.entered !== null ? 'pela linha escolhida' : r.lines.length ? 'escolha uma linha em “Onde contar”' : 'a câmera não tem linha'} />
              <Stat icon="clock" label={r.scale === '1h' || r.scale === '15m' ? 'Horário mais cheio' : r.scale === '1d' ? 'Dia mais cheio' : 'Semana mais cheia'}
                value={busy ? bucketLabel(busy, r.scale) : '—'} meta={busy ? `${fmt(busy.count)} ${busy.count === 1 ? labels.one : labels.many}` : 'ainda sem movimento'} />
            </div>
            <div className="rp-move-grid">
              <Card title={`${cap(labels.many)} por ${r.scale === '1h' ? 'hora' : r.scale === '15m' ? '15 minutos' : r.scale === '1d' ? 'dia' : 'semana'}`} className="rp-chart-card">
                <CountChart result={r} many={labels.many} compareText={compareText} />
                <div className="rp-legend">
                  <span><i className="rp-key rp-key-today" />{includesNow && r.scale === '1h' ? 'Hoje' : 'Período escolhido'}</span>
                  {compareText && <span><i className="rp-key rp-key-normal" />Dia normal ({compareText})</span>}
                  {r.series.some(p => p.inProgress) && <span><i className="rp-key rp-key-live" />Em andamento</span>}
                </div>
              </Card>
              <div className="rp-side">
                <Card title="Sobre esta contagem">
                  <dl className="ct-facts">
                    <div><dt>Câmera</dt><dd>{camera.name}{camera.unit ? <small>{camera.unit}</small> : null}</dd></div>
                    <div><dt>Onde conta</dt><dd>{line ? <>Linha “{line.name}”<small>quem cruza num sentido entrou; no outro, saiu</small></> : 'Câmera inteira'}</dd></div>
                    <div><dt>O quê</dt><dd>{cap(labels.many)}</dd></div>
                  </dl>
                  <div className="ct-side-links">
                    <Button icon="map" to={`/cameras/${encodeURIComponent(camera.id)}?aba=movimento`}>Ver mapa de calor</Button>
                  </div>
                </Card>
                {line && r.entered !== null && (
                  <Card title="Pela linha">
                    <ul className="ct-io">
                      <li><span>Entraram</span><strong>{fmt(r.entered)}</strong></li>
                      <li><span>Saíram</span><strong>{fmt(r.exited ?? 0)}</strong></li>
                      <li><span>Diferença</span><strong>{r.entered - (r.exited ?? 0) > 0 ? '+' : ''}{fmt(r.entered - (r.exited ?? 0))}</strong></li>
                    </ul>
                  </Card>
                )}
              </div>
            </div>
          </>
        )}
    </ReportShell>
  );
}

function PeriodPill({ preset, customFrom, customTo, range, retention, text, set }: {
  preset: PeriodPreset; customFrom: string; customTo: string; range: { from: string; to: string }; retention: number; text: string;
  set: (v: Record<string, string | null>) => void;
}) {
  const [from, setFrom] = useState(customFrom || brDay(range.from));
  const [to, setTo] = useState(customTo || brDay(range.to));
  const today = brDay(nowIso());
  const minDay = brDay(new Date(Date.parse(brIso(today, '12:00')) - (retention - 1) * DAY).toISOString());
  return (
    <Pill label="Período" value={text} wide>
      {close => (
        <div className="rp-opts">
          {(['today', 'yesterday', '7d', '30d'] as const).map(p => (
            <PillOption key={p} active={preset === p} onClick={() => { set({ periodo: p, de: null, ate: null }); close(); }}>{periodLabels[p]}</PillOption>
          ))}
          <div className={`rp-custom${preset === 'custom' ? ' active' : ''}`}>
            <span className="rp-custom-title">Personalizado</span>
            <div className="rp-custom-dates">
              <label><span>De</span><input type="date" className="field-control" min={minDay} max={today} value={from} onChange={e => setFrom(e.target.value)} /></label>
              <label><span>Até</span><input type="date" className="field-control" min={from || minDay} max={today} value={to} onChange={e => setTo(e.target.value)} /></label>
            </div>
            <Button variant="primary" disabled={!from || !to || to < from} onClick={() => { set({ periodo: 'custom', de: from, ate: to }); close(); }}>Aplicar</Button>
            <small>Dá para ver até {retention} dias para trás.</small>
          </div>
        </div>
      )}
    </Pill>
  );
}
