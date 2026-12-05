// Mapa de calor (Passo 7, /relatorios/mapa-de-calor). Um círculo por câmera de placa, do tamanho do movimento.
// Só vale para quem tem 5 ou mais câmeras de placa com localização; com menos, o Movimento já basta.
import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { ReportFilter } from '../../api/types';
import type { ReportContext } from '../../api/client';
import { useHeatmapReport, useReportContext } from '../../api/hooks';
import { HeatMap } from '../../components/map';
import { Badge, Button, Card, EmptyState, Icon, Loading, SelectField } from '../../components/ui';
import { WherePicker } from '../../components/WherePicker';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile } from '../../hooks/useQueryParams';
import { brClock, brDate, brDay, brIso, nowIso } from '../../lib/dates';
import { HEATMAP_MIN_CAMERAS, clampToRetention, periodLabels, periodRange, type PeriodPreset } from '../../lib/reports';
import { ExportButtons, ReportShell } from './shared';
import { ScheduleButton } from './Agendar';

/* ---------- Filtro de período e câmeras (também usado em Leituras para corrigir) ---------- */

export interface RmFilterState { preset: PeriodPreset; fromDay: string; toDay: string; cameraIds: string[] }
export const rmInitialFilter = (preset: PeriodPreset): RmFilterState => {
  const today = brDay(nowIso());
  return { preset, fromDay: today, toDay: today, cameraIds: [] };
};

/** Início e fim do período escolhido (cortado na guarda das leituras). */
export function rmRange(f: RmFilterState, retentionDays: number) {
  const now = nowIso();
  const base = f.preset === 'custom'
    ? { from: brIso(f.fromDay, '00:00'), to: brIso(f.toDay < f.fromDay ? f.fromDay : f.toDay, '23:59:59') }
    : periodRange(f.preset, now);
  return clampToRetention(base.from, base.to, retentionDays, now);
}

/** "Hoje", "7 dias", "01/12/2026 a 03/12/2026". */
export function rmPeriodText(f: RmFilterState) {
  if (f.preset !== 'custom') return periodLabels[f.preset];
  return f.fromDay === f.toDay ? brDate(f.fromDay) : `${brDate(f.fromDay)} a ${brDate(f.toDay)}`;
}

export function rmCamerasText(ctx: ReportContext, ids: string[]) {
  if (!ids.length) return ctx.cameras.length === 1 ? ctx.cameras[0].name : `todas as ${ctx.cameras.length} câmeras de placa`;
  return ctx.cameras.filter(c => ids.includes(c.id)).map(c => c.name).join(', ');
}

/** Pílulas de período e de câmeras. */
export function RmFilters({ ctx, value, onChange, presets = ['today', 'yesterday', '7d', '30d', 'custom'] }: {
  ctx: ReportContext; value: RmFilterState; onChange: (next: RmFilterState) => void; presets?: PeriodPreset[];
}) {
  const today = brDay(nowIso());
  const set = (patch: Partial<RmFilterState>) => onChange({ ...value, ...patch });
  // Câmeras do relatório (de placa, da empresa escolhida) no seletor "Onde" de todas as telas.
  const { data: visible } = useVisibleCameras();
  const reportIds = useMemo(() => new Set(ctx.cameras.map(c => c.id)), [ctx.cameras]);
  const pickable = useMemo(() => visible.filter(c => reportIds.has(c.id)), [visible, reportIds]);
  const range = rmRange(value, ctx.retentionDays);
  return (
    <div className="rm-filters">
      <div className="rm-filter-row" role="group" aria-label="Período">
        <span className="rm-filter-label">Período</span>
        <div className="chips">
          {presets.map(p => (
            <button key={p} type="button" className={`chip${value.preset === p ? ' active' : ''}`} aria-pressed={value.preset === p} onClick={() => set({ preset: p })}>{periodLabels[p]}</button>
          ))}
        </div>
      </div>
      {value.preset === 'custom' && (
        <div className="rm-filter-dates">
          <label className="field"><span className="field-label">De</span>
            <input className="field-control" type="date" value={value.fromDay} max={today} onChange={e => e.target.value && set({ fromDay: e.target.value })} /></label>
          <label className="field"><span className="field-label">Até</span>
            <input className="field-control" type="date" value={value.toDay} min={value.fromDay} max={today} onChange={e => e.target.value && set({ toDay: e.target.value })} /></label>
        </div>
      )}
      {range.clamped && <p className="rm-note"><Icon name="info" size={14} />As leituras ficam guardadas por {ctx.retentionDays} dias. O período começa em {brDate(brDay(range.from))}.</p>}
      {ctx.cameras.length > 1 && (
        <div className="rm-filter-row" role="group" aria-label="Câmeras">
          <span className="rm-filter-label">Câmeras</span>
          <WherePicker cameras={pickable} value={value.cameraIds} only="plates" allLabel="Todas as câmeras de placa"
            onChange={ids => set({ cameraIds: ids.length === pickable.length ? [] : ids })} />
        </div>
      )}
    </div>
  );
}

/** Seletor de empresa (equipe NUVMI e parceiros, que veem mais de uma). */
export function RmCompanyPicker({ ctx, onChange }: { ctx: ReportContext; onChange: (id: string) => void }) {
  if (ctx.companies.length < 2) return null;
  return (
    <div className="rm-company">
      <SelectField label="Empresa" value={ctx.companyId} onChange={e => onChange(e.target.value)} options={ctx.companies.map(c => ({ value: c.id, label: c.name }))} />
    </div>
  );
}

/* ---------- Mapa ---------- */

const hourText = (h: number) => `${String(h).padStart(2, '0')}h–${String((h + 1) % 24).padStart(2, '0')}h`;
const cameraEditPath = (id: string) => `/cameras/${encodeURIComponent(id)}/editar?etapa=localizacao`;

/** Cor da escala: verde bem claro (pouco) até a cor principal (muito). Nunca vermelho. */
const heatColor = (t: number) => `color-mix(in srgb, var(--primary) ${Math.round(18 + 82 * t)}%, var(--primary-soft))`;

export function HeatmapPage() {
  const { can } = useMyPermissions();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const { data: ctx, isLoading, error } = useReportContext(companyId);
  const [filter, setFilter] = useState<RmFilterState>(() => rmInitialFilter('today'));
  const [hour, setHour] = useState<number | null>(null);
  const mobile = useIsMobile();
  const navigate = useNavigate();

  const range = ctx ? rmRange(filter, ctx.retentionDays) : null;
  const query = useMemo<ReportFilter | null>(() => (ctx && range && ctx.heatmapEligible && can('reports.view')
    ? { companyId: ctx.companyId, unitIds: [], cameraIds: filter.cameraIds, from: range.from, to: range.to } : null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [ctx?.companyId, ctx?.heatmapEligible, range?.from, range?.to, filter.cameraIds.join(','), can]);
  const { data: heat, isLoading: heatLoading, error: heatError } = useHeatmapReport(query);

  const shell = (children: ReactNode, actions?: ReactNode) => (
    <ReportShell kind="heatmap" title="Mapa de calor" description="Onde passa mais carro, pela localização das câmeras de placa." actions={actions}>{children}</ReportShell>
  );

  if (!can('reports.view')) {
    return shell(<Card><EmptyState title="Sem acesso ao mapa de calor" description="Peça ao administrador a permissão “Ver relatórios de movimento”." /></Card>);
  }
  if (isLoading) return shell(<Loading />);
  if (error || !ctx || !range) {
    return shell(<Card><EmptyState title="Relatório indisponível" description={error instanceof Error ? error.message : 'Não há câmeras de placa disponíveis para relatórios.'} /></Card>);
  }

  const picker = <RmCompanyPicker ctx={ctx} onChange={id => { setCompanyId(id); setFilter(rmInitialFilter('today')); setHour(null); }} />;
  const located = ctx.cameras.filter(c => typeof c.lat === 'number' && typeof c.lng === 'number' && (c.lat !== 0 || c.lng !== 0));
  const noLocation = ctx.cameras.filter(c => !located.includes(c));

  if (!ctx.heatmapEligible) {
    const missing = Math.max(0, HEATMAP_MIN_CAMERAS - located.length);
    return shell(<>
      {picker}
      <Card>
        <EmptyState title="O mapa de calor ainda não vale para você"
          description={<>Ele aparece a partir de {HEATMAP_MIN_CAMERAS} câmeras de placa com localização. Você tem {located.length} {located.length === 1 ? 'câmera' : 'câmeras'} com localização: {missing === 1 ? 'falta 1' : `faltam ${missing}`}{noLocation.length ? `, e ${noLocation.length} ${noLocation.length === 1 ? 'está' : 'estão'} sem localização` : ''}. Com poucas câmeras, o Movimento mostra o mesmo de um jeito mais simples.</>}
          action={<Button to="/relatorios/movimento" icon="chart" variant="primary">Ver o Movimento</Button>} />
      </Card>
      {noLocation.length > 0 && <MissingCard items={noLocation.map(c => ({ cameraId: c.id, name: c.name }))} canEdit={can('cameras.manage')} />}
    </>);
  }

  const cams = heat?.cameras ?? [];
  const valueOf = (c: { passages: number; byHour: number[] }) => (hour === null ? c.passages : c.byHour[hour] ?? 0);
  const totalsByHour = Array.from({ length: 24 }, (_, h) => cams.reduce((s, c) => s + (c.byHour[h] ?? 0), 0));
  const hourMax = Math.max(1, ...cams.flatMap(c => c.byHour));
  const max = hour === null ? Math.max(1, heat?.max ?? 0) : hourMax;
  const total = cams.reduce((s, c) => s + valueOf(c), 0);
  const ranked = [...cams].sort((a, b) => valueOf(b) - valueOf(a));
  const now = nowIso();
  const todayOnly = brDay(range.from) === brDay(now) && brDay(range.to) === brDay(now);
  const nowHour = Number(brClock(now).slice(0, 2));
  const future = todayOnly && hour !== null && hour > nowHour;
  const filtersText = `${rmPeriodText(filter)}${hour !== null ? ` · ${hourText(hour)}` : ''} · ${rmCamerasText(ctx, filter.cameraIds)}`;
  const openMovement = (id: string) => navigate(`/relatorios/movimento?cameras=${encodeURIComponent(id)}`);

  const actions = <>
    <ExportButtons disabled={!heat} input={() => (query ? { kind: 'heatmap', params: query, title: 'Mapa de calor', filtersText } : null)} />
    <ScheduleButton kind="heatmap" unitIds={[]} cameraIds={filter.cameraIds} companyId={ctx.companyId} />
  </>;

  return shell(<>
    {picker}
    <Card className="rm-filter-card"><RmFilters ctx={ctx} value={filter} onChange={f => setFilter(f)} /></Card>
    <div className="rm-heat-layout">
      <section className="card rm-map-card" aria-labelledby="rm-map-title">
        <div className="card-header">
          <div>
            <h2 className="card-title" id="rm-map-title">Movimento no mapa</h2>
            <p className="card-subtitle">{hour === null ? `${rmPeriodText(filter)}, dia todo` : `${rmPeriodText(filter)}, das ${hourText(hour)}`} · {total.toLocaleString('pt-BR')} passagens</p>
          </div>
          {heatLoading && <Badge>Atualizando…</Badge>}
        </div>
        <div className="nm-heat-wrap">
          <HeatMap mode="circles" height={mobile ? 340 : 460} onSelect={openMovement}
            points={cams.map(c => ({ id: c.cameraId, lat: c.lat, lng: c.lng, weight: valueOf(c), label: c.name }))} />
          {heatError && <div className="rm-map-message">{heatError instanceof Error ? heatError.message : 'Não foi possível carregar.'}</div>}
          {future && <div className="rm-map-message">Essa hora ainda não chegou.</div>}
          <div className="rm-map-legend nm-heat-legend">
            <span>menos</span><i className="rm-legend-scale" aria-hidden="true" /><span>mais</span>
          </div>
        </div>
        <div className="rm-hours">
          <div className="rm-hours-head">
            <label htmlFor="rm-hour" className="rm-filter-label">Hora do dia</label>
            <strong className="rm-hours-value">{hour === null ? 'Dia todo' : hourText(hour)}</strong>
            <button type="button" className={`chip${hour === null ? ' active' : ''}`} aria-pressed={hour === null} onClick={() => setHour(null)}>Dia todo</button>
          </div>
          <div className="rm-hour-bars" aria-hidden="true">
            {totalsByHour.map((n, h) => {
              const hMax = Math.max(1, ...totalsByHour);
              return <span key={h} className={`rm-hour-bar${hour === h ? ' active' : ''}${todayOnly && h > nowHour ? ' future' : ''}`} style={{ height: `${Math.max(4, Math.round(100 * n / hMax))}%` }} onClick={() => setHour(h)} />;
            })}
          </div>
          <input id="rm-hour" className={`rm-hour-range${hour === null ? ' idle' : ''}`} type="range" min={0} max={23} step={1} value={hour ?? nowHour}
            aria-valuetext={hour === null ? 'Dia todo' : hourText(hour)} onChange={e => setHour(Number(e.target.value))} />
          <div className="rm-hour-ticks" aria-hidden="true"><span>00h</span><span>06h</span><span>12h</span><span>18h</span><span>23h</span></div>
        </div>
      </section>
      <div className="section-stack rm-side">
        <Card title="Câmeras por passagens" action={<Badge>{String(cams.length)}</Badge>}>
          {heatLoading && !heat ? <Loading /> : (
            <ol className="rm-rank">
              {ranked.map(c => {
                const v = valueOf(c);
                return (
                  <li key={c.cameraId}>
                    <button type="button" className="rm-rank-item" onClick={() => openMovement(c.cameraId)}>
                      <span className="rm-rank-name">{c.name}</span>
                      <span className="rm-rank-value mono">{v.toLocaleString('pt-BR')}</span>
                      <span className="rm-rank-bar" aria-hidden="true"><i style={{ width: `${max ? Math.round(100 * v / max) : 0}%`, background: heatColor(max ? v / max : 0) }} /></span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          <p className="rm-note"><Icon name="info" size={14} />Toque numa câmera para abrir o Movimento dela.</p>
        </Card>
        <MissingCard items={heat?.missing ?? noLocation.map(c => ({ cameraId: c.id, name: c.name }))} canEdit={can('cameras.manage')} />
      </div>
    </div>
  </>, actions);
}

function MissingCard({ items, canEdit }: { items: Array<{ cameraId: string; name: string }>; canEdit: boolean }) {
  return (
    <Card title="Câmeras sem localização" action={items.length ? <Badge tone="warning">{String(items.length)}</Badge> : undefined}>
      {items.length ? (
        <ul className="rm-missing">
          {items.map(c => (
            <li key={c.cameraId}>
              <span><Icon name="camera" size={15} />{c.name}</span>
              {canEdit ? <Button to={cameraEditPath(c.cameraId)} icon="map" variant="secondary" className="btn-sm">Definir no mapa</Button>
                : <small className="muted">Peça ao administrador</small>}
            </li>
          ))}
        </ul>
      ) : <p className="muted small">Todas as câmeras de placa têm localização.</p>}
    </Card>
  );
}
