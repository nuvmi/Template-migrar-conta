// Passaram nos mesmos pontos ( /relatorios/mesmos-pontos ): placas vistas em vários lugares e horários escolhidos.
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import type { ReportContext } from '../../../api/client';
import type { SamePointsQuery, SamePointsResult, SamePointsSegment } from '../../../api/types';
import { useReportActions, useReportContext } from '../../../api/hooks';
import { Button, Card, Icon, Loading, SelectField, TextField } from '../../../components/ui';
import { WherePicker } from '../../../components/WherePicker';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import { brClock, brDate, brDay, brIso, nowIso } from '../../../lib/dates';
import { SEGMENT_MINUTES, samePointsProblem } from '../../../lib/reports';
import { PlateTag } from '../../listas/shared';
import { ExportButtons } from '../shared';
import {
  AuditNotice, CompanyField, ExportFooterNote, InvestigationShell, InvestigationTabs, ReasonFields, SituationBadge, cameraNameOf, emptyReason,
  isReasonMessage, reasonDraftProblem, recordingLink, toReason, useEventTitle, vehicleText, type ReasonDraft
} from './common';

interface SegmentDraft { key: number; cameraId: string; day: string; start: string; end: string }
const MAX_SEGMENTS = 5;

const toMin = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHhmm = (min: number) => { const m = Math.max(0, Math.min(23 * 60 + 59, min)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const toSegment = (s: SegmentDraft): SamePointsSegment => ({
  cameraIds: s.cameraId ? [s.cameraId] : [],
  from: s.day && s.start ? brIso(s.day, s.start) : '',
  to: s.day && s.end ? brIso(s.day, `${s.end}:59`) : ''
});
const segmentText = (seg: SamePointsSegment) => seg.from ? `${brClock(seg.from)}–${brClock(seg.to)}` : '';

export function SamePointsPage() {
  const title = 'Passaram nos mesmos pontos';
  const description = 'Placas vistas em todos os lugares e horários escolhidos. Útil para achar um veículo que só se sabe por onde passou.';
  const [last, setLast] = useState<{ query: SamePointsQuery; result: SamePointsResult; names: string[] } | null>(null);
  return (
    <InvestigationShell kind="same_points" title={title} description={description}
      actions={<ExportButtons disabled={!last} input={() => last && ({
        kind: 'same_points', params: last.query, title: 'Passaram nos mesmos pontos',
        filtersText: `${last.query.segments.map((s, i) => `${last.names[i]} ${brDate(brDay(s.from)).slice(0, 5)} ${segmentText(s)}`).join('; ')} · pelo menos ${last.query.minSegments} de ${last.query.segments.length}`
      })} />}>
      <Body last={last} onResult={setLast} />
    </InvestigationShell>
  );
}

type Last = { query: SamePointsQuery; result: SamePointsResult; names: string[] };

function Body({ last, onResult }: { last: Last | null; onResult: (v: Last) => void }) {
  const [companyId, setCompanyId] = useState<string | null>(null);
  const { data: ctx, isLoading, error } = useReportContext(companyId);
  if (isLoading) return <Loading />;
  if (!ctx) return <p className="error-message">{error instanceof Error ? error.message : 'Não foi possível abrir a pesquisa.'}</p>;
  return <Search key={ctx.companyId} ctx={ctx} companyId={companyId} onCompany={setCompanyId} last={last} onResult={onResult} />;
}

function initialSegments(ctx: ReportContext): SegmentDraft[] {
  const now = nowIso();
  const start = Math.floor((toMin(brClock(now)) - 2 * SEGMENT_MINUTES) / 5) * 5;
  return [0, 1].map(i => ({
    key: i, cameraId: ctx.cameras[i % Math.max(1, ctx.cameras.length)]?.id ?? '', day: brDay(now),
    start: toHhmm(start - (1 - i) * 15), end: toHhmm(start - (1 - i) * 15 + SEGMENT_MINUTES)
  }));
}

function Search({ ctx, companyId, onCompany, last, onResult }: { ctx: ReportContext; companyId: string | null; onCompany: (id: string) => void; last: Last | null; onResult: (v: Last) => void }) {
  const actions = useReportActions();
  const { data: visible } = useVisibleCameras();
  // Seletor "Onde" (Passo 9), uma câmera por trecho: só as de placa desta empresa que a pessoa vê.
  const pool = useMemo(() => visible.filter(c => c.companyId === ctx.companyId && ctx.cameras.some(x => x.id === c.id)), [visible, ctx]);
  const [segments, setSegments] = useState<SegmentDraft[]>(() => initialSegments(ctx));
  const [minSegments, setMinSegments] = useState(2);
  const [minTouched, setMinTouched] = useState(false);
  const [reason, setReason] = useState<ReasonDraft>(emptyReason);
  const [errors, setErrors] = useState<{ segments?: string; reason?: string; general?: string }>({});
  const [busy, setBusy] = useState(false);
  const eventTitle = useEventTitle(last?.query.reason.eventId);
  // Sem escolha da pessoa, "pelo menos" acompanha o número de trechos (todos).
  const min = minTouched ? Math.min(minSegments, segments.length) : segments.length;

  const update = (key: number, patch: Partial<SegmentDraft>) => setSegments(list => list.map(s => {
    if (s.key !== key) return s;
    const next = { ...s, ...patch };
    // Mudou o início: o fim acompanha a janela padrão se ficou antes do início.
    if (patch.start && (!next.end || toMin(next.end) <= toMin(next.start))) next.end = toHhmm(toMin(next.start) + SEGMENT_MINUTES);
    return next;
  }));
  const add = () => setSegments(list => {
    if (list.length >= MAX_SEGMENTS) return list;
    const prev = list[list.length - 1];
    const used = new Set(list.map(s => s.cameraId));
    const cam = ctx.cameras.find(c => !used.has(c.id))?.id ?? prev?.cameraId ?? '';
    const start = prev ? toMin(prev.end) + 5 : toMin(brClock(nowIso()));
    return [...list, { key: Math.max(...list.map(s => s.key)) + 1, cameraId: cam, day: prev?.day ?? brDay(nowIso()), start: toHhmm(start), end: toHhmm(start + SEGMENT_MINUTES) }];
  });
  const remove = (key: number) => setSegments(list => (list.length > 2 ? list.filter(s => s.key !== key) : list));

  const search = async () => {
    const segs = segments.map(toSegment);
    const next: typeof errors = {};
    const sp = samePointsProblem(segs, min);
    if (sp) next.segments = sp;
    const rp = reasonDraftProblem(reason);
    if (rp) next.reason = rp;
    setErrors(next);
    if (next.segments) return;
    if (next.reason) { document.getElementById(reason.kind ? 'ri-reason-text' : 'ri-reason-kind')?.focus(); return; }
    const query: SamePointsQuery = { companyId: companyId ?? ctx.companyId, segments: segs, minSegments: min, reason: toReason(reason) };
    setBusy(true);
    try {
      const result = await actions.samePoints(query);
      onResult({ query, result, names: segs.map(s => cameraNameOf(ctx, s.cameraIds[0])) });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível pesquisar.';
      if (isReasonMessage(msg)) { setErrors({ reason: msg }); document.getElementById('ri-reason-text')?.focus(); }
      else if (/trecho/i.test(msg)) setErrors({ segments: msg });
      else setErrors({ general: msg });
    } finally { setBusy(false); }
  };

  return (
    <>
      <InvestigationTabs current="same_points" />
      <Card className="ri-form-card">
        <form className="ri-form" onSubmit={e => { e.preventDefault(); search(); }} noValidate>
          {ctx.companies.length > 1 && <div className="ri-fields"><CompanyField ctx={ctx} value={companyId} onChange={onCompany} /></div>}
          <ol className="ri-segments" aria-label="Trechos">
            {segments.map((s, i) => (
              <li key={s.key} className="ri-segment">
                <span className="ri-segment-n" aria-hidden="true">{i + 1}</span>
                <div className="ri-segment-fields">
                  <div className="field og-where-full">
                    <span className="field-label">{`Câmera do trecho ${i + 1}`}</span>
                    <WherePicker cameras={pool} value={s.cameraId ? [s.cameraId] : []} only="plates" single required label="Câmera" allLabel="Escolha…"
                      onChange={ids => update(s.key, { cameraId: ids[ids.length - 1] ?? '' })} />
                  </div>
                  <TextField label="Data" id={`ri-seg-day-${s.key}`} type="date" value={s.day} max={brDay(nowIso())} onChange={e => update(s.key, { day: e.target.value })} />
                  <TextField label="Início" id={`ri-seg-start-${s.key}`} type="time" value={s.start} onChange={e => update(s.key, { start: e.target.value })} />
                  <TextField label="Fim" id={`ri-seg-end-${s.key}`} type="time" value={s.end} onChange={e => update(s.key, { end: e.target.value })} />
                </div>
                <Button variant="ghost" icon="trash" className="ri-segment-remove" disabled={segments.length <= 2} onClick={() => remove(s.key)} aria-label={`Remover o trecho ${i + 1}`}>
                  <span className="ri-only-mobile">Remover</span>
                </Button>
              </li>
            ))}
          </ol>
          <div className="ri-segment-bar">
            <Button icon="plus" onClick={add} disabled={segments.length >= MAX_SEGMENTS}>Adicionar trecho</Button>
            <span className="ri-muted ri-small">De 2 a {MAX_SEGMENTS} trechos. Cada um com até 6 horas; o padrão é uma janela de {SEGMENT_MINUTES} minutos.</span>
            <SelectField label="Mostrar placas vistas em" id="ri-min-seg" value={String(min)} onChange={e => { setMinTouched(true); setMinSegments(Number(e.target.value)); }}
              options={Array.from({ length: segments.length - 1 }, (_, k) => k + 2).map(n => ({ value: String(n), label: n === segments.length ? `todos os ${n} trechos` : `pelo menos ${n} de ${segments.length}` }))}
              help={min < segments.length ? 'Útil quando uma câmera pode ter perdido a leitura.' : undefined} />
          </div>
          {errors.segments && <p className="ri-field-error" role="alert"><Icon name="alert" size={14} />{errors.segments}</p>}
          <ReasonFields value={reason} onChange={setReason} error={errors.reason ?? null} companyId={ctx.companyId} />
          <div className="ri-submit">
            <AuditNotice>Esta pesquisa fica registrada com as câmeras, os horários e o motivo.</AuditNotice>
            <Button type="submit" variant="primary" icon="search" disabled={busy}>{busy ? 'Pesquisando…' : 'Pesquisar'}</Button>
          </div>
          {errors.general && <p className="error-message" role="alert">{errors.general}</p>}
        </form>
      </Card>
      {last && <ResultView ctx={ctx} last={last} eventTitle={eventTitle} />}
    </>
  );
}

function ResultView({ ctx, last, eventTitle }: { ctx: ReportContext; last: Last; eventTitle?: string }) {
  const { result, query, names } = last;
  const total = query.segments.length;
  const headers = query.segments.map((s, i) => ({ name: names[i] ?? cameraNameOf(ctx, s.cameraIds[0]), when: `${brDate(brDay(s.from)).slice(0, 5)} · ${segmentText(s)}` }));
  return (
    <section className="card ri-result" aria-labelledby="ri-sp-title">
      <div className="ri-result-head">
        <div className="ri-result-title">
          <h2 id="ri-sp-title">{result.rows.length ? `${result.rows.length} ${result.rows.length === 1 ? 'placa vista' : 'placas vistas'}` : 'Nenhuma placa vista'} {query.minSegments === total ? `nos ${total} trechos` : `em pelo menos ${query.minSegments} de ${total} trechos`}</h2>
        </div>
        <p className="ri-muted">Cada horário abre a gravação daquele momento.</p>
      </div>
      {result.rows.length ? (
        <div className="table-wrap ri-table-wrap">
          <table className="data-table ri-table ri-sp-table">
            <thead>
              <tr>
                <th scope="col">Placa</th>
                <th scope="col">Trechos</th>
                {headers.map((h, i) => <th scope="col" key={i}><span className="ri-th-name">{h.name}</span><span className="ri-th-when">{h.when}</span></th>)}
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map(r => (
                <tr key={r.plate} className={r.situation === 'watch' ? 'ri-row-watch' : undefined}>
                  <td data-label="Placa"><PlateTag text={r.plate} size="sm" /><span className="muted">{vehicleText(r.vehicle)}</span></td>
                  <td data-label="Trechos"><strong className={r.count === total ? 'ri-count-all' : undefined}>{r.count} de {total}</strong></td>
                  {r.hits.map((h, i) => (
                    <td key={i} data-label={`${i + 1} · ${headers[i].name}`}>
                      {h ? <Link className="link ri-hit" to={recordingLink(h.cameraId, h.at)} title={`Abrir a gravação de ${headers[i].name} às ${brClock(h.at, true)}`}><Icon name="play" size={12} />{brClock(h.at)}</Link>
                        : <span className="ri-muted" aria-label="Não vista">—</span>}
                    </td>
                  ))}
                  <td data-label="Situação"><SituationBadge situation={r.situation} label={r.situationLabel} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="ri-empty">Nenhuma placa apareceu em {query.minSegments === total ? 'todos os trechos' : `pelo menos ${query.minSegments} trechos`}. Aumente a janela de horário ou escolha “pelo menos N de {total}”.</p>
      )}
      <div className="ri-result-foot">
        <AuditNotice>Pesquisa registrada no registro de atividades com as câmeras, os horários e o motivo.</AuditNotice>
        <ExportFooterNote reason={result.reason} eventTitle={eventTitle} />
      </div>
    </section>
  );
}
