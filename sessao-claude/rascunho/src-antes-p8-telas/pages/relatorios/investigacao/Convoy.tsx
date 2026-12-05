// Andaram juntos ( /relatorios/andaram-juntos ): veículos que passaram colados numa placa, mais de uma vez.
import { useMemo, useState } from 'react';
import type { ReportContext } from '../../../api/client';
import type { ConvoyQuery, ConvoyResult, ConvoyRow } from '../../../api/types';
import { useReportActions, useReportContext } from '../../../api/hooks';
import { useFeedback } from '../../../components/feedback';
import { Button, Card, Icon, Loading, SelectField, TextField } from '../../../components/ui';
import { WherePicker } from '../../../components/WherePicker';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import { brClock, brDate, brDay, brIso, nowIso } from '../../../lib/dates';
import { DEFAULT_CONVOY, clampToRetention, convoyWindows, deltaText, periodRange } from '../../../lib/reports';
import { normalizePlate, plateFormat } from '../../../lib/watchlists';
import { PlateTag } from '../../listas/shared';
import { ExportButtons } from '../shared';
import { ConvoyDetail } from './ConvoyDetail';
import {
  AuditNotice, CompanyField, ExportFooterNote, InvestigationShell, InvestigationTabs, ReasonFields, SituationBadge, cameraNameOf, emptyReason,
  isReasonMessage, reasonDraftProblem, toReason, useEventTitle, vehicleText, whenText, type ReasonDraft
} from './common';

type Period = '7' | '30' | '90' | 'custom';
const periodNames: Record<Period, string> = { '7': 'Últimos 7 dias', '30': 'Últimos 30 dias', '90': 'Últimos 90 dias', custom: 'Personalizado' };
const windowLabel = (s: number) => (s < 60 ? `até ${s} s` : `até ${s / 60} min`);
const DAY = 86_400_000;

function rangeOf(period: Period, custom: { from: string; to: string }) {
  const now = nowIso();
  if (period === 'custom') {
    const [fd, ft] = custom.from.split('T'), [td, tt] = custom.to.split('T');
    return fd && td ? { from: brIso(fd, ft || '00:00'), to: brIso(td, tt || '23:59') } : null;
  }
  const r30 = periodRange('30d', now);
  if (period === '7') return { from: periodRange('7d', now).from, to: now };
  if (period === '30') return { from: r30.from, to: now };
  return { from: new Date(Date.parse(r30.from) - 60 * DAY).toISOString(), to: now };
}
const shortDay = (iso: string) => brDate(brDay(iso)).slice(0, 5);
const localInput = (iso: string) => `${brDay(iso)}T${brClock(iso)}`;

export function ConvoyPage() {
  const title = 'Andaram juntos';
  const description = 'Veículos que passaram pelas mesmas câmeras pouco antes ou pouco depois de uma placa, mais de uma vez.';
  const [last, setLast] = useState<{ query: ConvoyQuery; result: ConvoyResult } | null>(null);
  return (
    <InvestigationShell kind="convoy" title={title} description={description}
      actions={<ExportButtons disabled={!last} input={() => last && ({
        kind: 'convoy', params: last.query, title: `Andaram juntos · ${last.result.plate}`,
        filtersText: `Diferença ${windowLabel(last.query.windowSec)} · no mínimo ${last.query.minTimes} vezes · ${shortDay(last.result.from)} a ${shortDay(last.result.to < nowIso() ? last.result.to : nowIso())}${last.query.hideResidents ? ' · sem moradores' : ''}`
      })} />}>
      <ConvoyBody onResult={setLast} last={last} />
    </InvestigationShell>
  );
}

function ConvoyBody({ last, onResult }: { last: { query: ConvoyQuery; result: ConvoyResult } | null; onResult: (v: { query: ConvoyQuery; result: ConvoyResult }) => void }) {
  const [companyId, setCompanyId] = useState<string | null>(null);
  const { data: ctx, isLoading, error } = useReportContext(companyId);
  if (isLoading) return <Loading />;
  if (!ctx) return <p className="error-message">{error instanceof Error ? error.message : 'Não foi possível abrir a pesquisa.'}</p>;
  return <ConvoySearch key={ctx.companyId} ctx={ctx} companyId={companyId} onCompany={setCompanyId} last={last} onResult={onResult} />;
}

function ConvoySearch({ ctx, companyId, onCompany, last, onResult }: {
  ctx: ReportContext; companyId: string | null; onCompany: (id: string) => void;
  last: { query: ConvoyQuery; result: ConvoyResult } | null; onResult: (v: { query: ConvoyQuery; result: ConvoyResult }) => void;
}) {
  const actions = useReportActions();
  const { toast, openModal } = useFeedback();
  const [plate, setPlate] = useState('');
  const [windowSec, setWindowSec] = useState(DEFAULT_CONVOY.windowSec);
  const [minTimes, setMinTimes] = useState(DEFAULT_CONVOY.minTimes);
  const [period, setPeriod] = useState<Period>('30');
  const [custom, setCustom] = useState(() => { const r = periodRange('7d', nowIso()); return { from: localInput(r.from), to: localInput(nowIso()) }; });
  const [cameraIds, setCameraIds] = useState<string[]>([]);
  const { data: visible } = useVisibleCameras();
  // Seletor "Onde" (Passo 9): câmeras de placa desta empresa que a pessoa vê.
  const pool = useMemo(() => visible.filter(c => c.companyId === ctx.companyId && ctx.cameras.some(x => x.id === c.id)), [visible, ctx]);
  const [reason, setReason] = useState<ReasonDraft>(emptyReason);
  const [errors, setErrors] = useState<{ plate?: string; reason?: string; period?: string; general?: string }>({});
  const [busy, setBusy] = useState(false);
  const eventTitle = useEventTitle(last?.query.reason.eventId);

  const plateValue = normalizePlate(plate);
  const plateOk = !!plateFormat(plateValue);
  const range = rangeOf(period, custom);
  const clampPreview = range ? clampToRetention(range.from, range.to, ctx.retentionDays, nowIso()) : null;

  const run = async (query: ConvoyQuery, note?: string) => {
    setBusy(true);
    setErrors({});
    try {
      const result = await actions.convoy(query);
      onResult({ query, result });
      if (note) toast(note, 'info');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível pesquisar.';
      if (isReasonMessage(msg)) { setErrors({ reason: msg }); document.getElementById('ri-reason-text')?.focus(); }
      else if (/placa/i.test(msg)) { setErrors({ plate: msg }); document.getElementById('ri-plate')?.focus(); }
      else setErrors({ general: msg });
    } finally { setBusy(false); }
  };

  const search = () => {
    const next: typeof errors = {};
    if (!plateOk) next.plate = plateValue ? 'Placa inválida. Use o formato antigo (ABC-1234) ou Mercosul (ABC1D23).' : 'Digite a placa.';
    if (!range || range.to <= range.from) next.period = 'Escolha o início e o fim do período.';
    const rp = reasonDraftProblem(reason);
    if (rp) next.reason = rp;
    setErrors(next);
    if (next.plate) { document.getElementById('ri-plate')?.focus(); return; }
    if (next.period) { document.getElementById('ri-from')?.focus(); return; }
    if (next.reason) { document.getElementById(reason.kind ? 'ri-reason-text' : 'ri-reason-kind')?.focus(); return; }
    run({
      companyId: companyId ?? ctx.companyId, plate: plateValue, windowSec, minTimes, from: range!.from, to: range!.to,
      unitIds: [], cameraIds, hideResidents: false, reason: toReason(reason)
    });
  };

  const toggleResidents = () => {
    if (!last || busy) return;
    const hide = !last.query.hideResidents;
    run({ ...last.query, hideResidents: hide }, `Pesquisa refeita ${hide ? 'sem' : 'com'} ${ctx.residentLabel.toLowerCase()}. Ela também fica no registro de atividades.`);
  };

  const openDetail = (row: ConvoyRow) => {
    if (!last) return;
    openModal({ title: 'Andaram juntos · detalhe', wide: true, body: <ConvoyDetail result={last.result} row={row} ctx={ctx} eventTitle={eventTitle} /> });
  };

  return (
    <>
      <InvestigationTabs current="convoy" />
      <Card className="ri-form-card">
        <form className="ri-form" onSubmit={e => { e.preventDefault(); search(); }} noValidate>
          <div className="ri-fields">
            <CompanyField ctx={ctx} value={companyId} onChange={onCompany} />
            <div className="ri-plate-field">
              <TextField label="Placa" id="ri-plate" required value={plate} maxLength={8} autoComplete="off" placeholder="ABC1D23"
                onChange={e => setPlate(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                aria-invalid={!!errors.plate} aria-describedby={errors.plate ? 'ri-plate-error' : undefined} />
              <div className="ri-plate-preview" aria-hidden={!plateOk}>{plateOk ? <PlateTag text={plateValue} size="sm" /> : <span className="ri-muted ri-small">Antiga ou Mercosul</span>}</div>
              {errors.plate && <p className="ri-field-error" id="ri-plate-error" role="alert"><Icon name="alert" size={14} />{errors.plate}</p>}
            </div>
            <SelectField label="Diferença de tempo" id="ri-window" value={String(windowSec)} onChange={e => setWindowSec(Number(e.target.value))}
              options={convoyWindows.map(s => ({ value: String(s), label: windowLabel(s) }))} help="Vale para antes e para depois." />
            <SelectField label="Vezes juntos, no mínimo" id="ri-min" value={String(minTimes)} onChange={e => setMinTimes(Number(e.target.value))}
              options={Array.from({ length: 9 }, (_, i) => String(i + 2))} />
            <SelectField label="Período" id="ri-period" value={period} onChange={e => setPeriod(e.target.value as Period)}
              options={(Object.keys(periodNames) as Period[]).map(p => ({ value: p, label: periodNames[p] }))} />
            {period === 'custom' && <>
              <TextField label="De" id="ri-from" type="datetime-local" value={custom.from} onChange={e => setCustom({ ...custom, from: e.target.value })} />
              <TextField label="Até" id="ri-to" type="datetime-local" value={custom.to} onChange={e => setCustom({ ...custom, to: e.target.value })} />
            </>}
            <div className="field og-where-full">
              <span className="field-label">Onde</span>
              <WherePicker cameras={pool} value={cameraIds} only="plates" label="Câmeras" allLabel="Todas"
                onChange={ids => setCameraIds(ids.length < pool.length ? ids : [])} />
            </div>
          </div>
          {errors.period && <p className="ri-field-error" role="alert"><Icon name="alert" size={14} />{errors.period}</p>}
          {clampPreview?.clamped && (
            <p className="callout callout-info ri-clamp"><Icon name="info" size={16} />
              <span>As leituras de placa ficam guardadas por {ctx.retentionDays} dias. A pesquisa vai de {shortDay(clampPreview.from)} em diante.</span></p>
          )}
          <ReasonFields value={reason} onChange={setReason} error={errors.reason ?? null} companyId={ctx.companyId} />
          <div className="ri-submit">
            <AuditNotice />
            <Button type="submit" variant="primary" icon="search" disabled={busy}>{busy ? 'Pesquisando…' : 'Pesquisar'}</Button>
          </div>
          {errors.general && <p className="error-message" role="alert">{errors.general}</p>}
        </form>
      </Card>

      {last && <ConvoyResultView ctx={ctx} last={last} busy={busy} onToggleResidents={toggleResidents} onOpen={openDetail} eventTitle={eventTitle} />}
    </>
  );
}

function ConvoyResultView({ ctx, last, busy, onToggleResidents, onOpen, eventTitle }: {
  ctx: ReportContext; last: { query: ConvoyQuery; result: ConvoyResult }; busy: boolean; onToggleResidents: () => void; onOpen: (row: ConvoyRow) => void; eventTitle?: string;
}) {
  const { result, query } = last;
  const rows = result.rows;
  const end = result.to < nowIso() ? result.to : nowIso();
  const target = useMemo(() => [vehicleText(result.target.vehicle), result.target.situationLabel].filter(Boolean).join(' · '), [result]);
  return (
    <section className="card ri-result" aria-labelledby="ri-result-title" aria-busy={busy}>
      <div className="ri-result-head">
        <div className="ri-result-title">
          <h2 id="ri-result-title">{rows.length ? `${rows.length} ${rows.length === 1 ? 'veículo andou' : 'veículos andaram'} junto com` : 'Nenhum veículo andou junto com'}</h2>
          <PlateTag text={result.plate} size="sm" />
        </div>
        <p className="ri-muted">
          {target || 'Placa sem passagem registrada'} · {result.target.passages} {result.target.passages === 1 ? 'passagem' : 'passagens'} de {shortDay(result.from)} a {shortDay(end)} · diferença {windowLabel(query.windowSec)} · no mínimo {query.minTimes} vezes
        </p>
        <label className="ri-switch">
          <input type="checkbox" className="switch" checked={!!query.hideResidents} disabled={busy} onChange={onToggleResidents} />
          <span>Esconder {ctx.residentLabel.toLowerCase()}</span>
        </label>
      </div>
      {result.clamped && (
        <p className="callout callout-info ri-clamp"><Icon name="info" size={16} /><span>O período foi cortado em {shortDay(result.from)}: as leituras de placa ficam guardadas por {ctx.retentionDays} dias.</span></p>
      )}
      {rows.length ? (
        <div className="table-wrap ri-table-wrap">
          <table className="data-table ri-table">
            <thead><tr>{['Veículo', 'Vezes juntos', 'Costuma passar', 'Onde', 'Última vez', 'Situação', ''].map((h, i) => <th scope="col" key={i}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.plate} className={`ri-row${r.situation === 'watch' ? ' ri-row-watch' : ''}`} onClick={() => onOpen(r)}>
                  <td data-label="Veículo">
                    <button type="button" className="ri-plate-btn" onClick={e => { e.stopPropagation(); onOpen(r); }} aria-label={`Ver detalhe de ${r.plate}`}>
                      <PlateTag text={r.plate} size="sm" />
                    </button>
                    <span className="muted">{vehicleText(r.vehicle)}</span>
                  </td>
                  <td data-label="Vezes juntos"><strong className="ri-times">{r.times}</strong><span className="muted">em {r.days} {r.days === 1 ? 'dia' : 'dias'}</span></td>
                  <td data-label="Costuma passar">{deltaText(r.avgDeltaSec)}<span className="muted">{r.side === 'after' ? 'sempre atrás' : r.side === 'before' ? 'sempre na frente' : 'antes e depois'}</span></td>
                  <td data-label="Onde" className="ri-wrap">{r.cameraIds.map(id => cameraNameOf(ctx, id)).join(', ')}</td>
                  <td data-label="Última vez">{whenText(r.lastAt)}</td>
                  <td data-label="Situação"><SituationBadge situation={r.situation} label={r.situationLabel} /></td>
                  <td data-label=""><span className="ri-open"><Icon name="chevronRight" size={16} /></span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ri-empty">Nenhum veículo passou {windowLabel(query.windowSec)} antes ou depois de {result.plate} pelo menos {query.minTimes} vezes. Tente uma diferença maior ou menos vezes.</p>
      )}
      <div className="ri-result-foot">
        {rows.length > 0 && <p className="ri-muted ri-small"><Icon name="info" size={13} /> {ctx.residentLabel} saindo no mesmo horário aparecem muito. Olhe primeiro os não cadastrados e os que estão em lista. Clique numa linha para ver as passagens.</p>}
        <AuditNotice>Pesquisa registrada no registro de atividades com a placa {result.plate}, o período e o motivo.</AuditNotice>
        <ExportFooterNote reason={result.reason} eventTitle={eventTitle} />
      </div>
    </section>
  );
}
