// Leituras para corrigir (Passo 7, /relatorios/leituras-para-corrigir).
// Fila das placas lidas com pouca confiança ou pela metade. A correção guarda as duas leituras; se a placa certa
// estiver numa lista de alerta, o servidor cria o alerta tardio.
import { useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { PlateQuality, ReadToFix, ReportFilter, WatchHit } from '../../api/types';
import { useCollection, usePlateQuality, useReadsToFix, useReportActions, useReportContext } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, Stat } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { brClock, brDate, brDateTime, brDay, nowIso } from '../../lib/dates';
import { FIX_CONFIDENCE, fixProblem } from '../../lib/reports';
import { displayPlate, normalizePlate } from '../../lib/watchlists';
import { PlateTag } from '../listas/shared';
import { RmCompanyPicker, RmFilters, rmCamerasText, rmInitialFilter, rmPeriodText, rmRange, type RmFilterState } from './MapaDeCalor';
import { ExportButtons, ReportShell } from './shared';

const PAGE = 12;
/** Mesma regra da Saúde: últimas 24 h abaixo de 90% e 10 pontos ou mais abaixo dos 7 dias anteriores. */
const QUALITY_MIN = 90, QUALITY_DROP = 10;

const whenText = (iso: string) => (brDay(iso) === brDay(nowIso()) ? `hoje, ${brClock(iso)}` : brDateTime(iso));
/** Posições em que a sugestão difere do que foi lido (ou o "?" da leitura pela metade). */
function diffsOf(read: string, other: string | null) {
  if (read.includes('?')) return [...read].flatMap((ch, i) => (ch === '?' ? [i] : []));
  if (!other) return [];
  return [...other].flatMap((ch, i) => (ch !== read[i] ? [i] : []));
}

/** Recorte da placa desenhado (não há foto): a leitura borrada, com ruído; o caractere não lido vira mancha. */
function PlateCrop({ item }: { item: ReadToFix }) {
  const blur = item.kind === 'partial' ? 1.1 : Math.max(0.4, (FIX_CONFIDENCE - item.confidence) / 22);
  const seed = [...item.id].reduce((s, ch) => s + ch.charCodeAt(0), 0);
  return (
    <span className="rm-crop" role="img" aria-label={`Recorte ilustrativo da placa lida como ${item.plate}`}
      style={{ '--rm-blur': `${blur.toFixed(2)}px`, '--rm-tilt': `${(seed % 7) - 3}deg`, '--rm-shift': `${seed % 40}px` } as CSSProperties}>
      <span className="rm-crop-plate" aria-hidden="true">
        <span className="rm-crop-band" />
        <span className="rm-crop-text">{[...item.plate].map((ch, i) => (ch === '?' ? <i key={i} className="rm-crop-smudge" /> : <span key={i}>{ch}</span>))}</span>
      </span>
      <span className="rm-crop-noise" aria-hidden="true" />
    </span>
  );
}

interface LateNotice { hit: WatchHit; plate: string }

function FixRow({ item, cameraName, onLate }: { item: ReadToFix; cameraName: string; onLate: (n: LateNotice) => void }) {
  const actions = useReportActions();
  const { toast, confirm } = useFeedback();
  const [typing, setTyping] = useState(false);
  const [value, setValue] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const partial = item.kind === 'partial';
  const fieldId = `rm-fix-${item.id}`;

  const send = async (raw: string) => {
    setBusy(true);
    try {
      const res = await actions.correctRead(item.id, raw);
      toast(raw === 'illegible' ? `Leitura ${item.plate} marcada como ilegível.` : `Leitura corrigida: ${item.plate} → ${displayPlate(raw)}.`, 'success');
      if (res.lateHit) onLate({ hit: res.lateHit, plate: raw });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível corrigir.';
      if (typing) setProblem(msg); else toast(msg, 'danger');
    } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const plate = normalizePlate(value);
    const err = plate ? fixProblem(plate) : 'Digite a placa.';
    setProblem(err);
    if (err) { document.getElementById(fieldId)?.focus(); return; }
    void send(plate);
  };
  const illegible = () => confirm({
    title: 'Marcar como ilegível?', label: 'Marcar ilegível',
    body: `A leitura ${item.plate} sai da fila e fica guardada como ilegível. Ela não entra nas contas de placas.`,
    onConfirm: () => send('illegible')
  });

  return (
    <li className={`rm-fix${busy ? ' busy' : ''}`}>
      <PlateCrop item={item} />
      <div className="rm-fix-read">
        <span className="rm-fix-label">Lido</span>
        <PlateTag text={item.plate} size="md" fragment={partial} diffs={diffsOf(item.plate, item.suggestion)} />
        <span className={`rm-fix-conf${item.confidence < FIX_CONFIDENCE ? ' low' : ''}`}>{partial ? 'incompleta' : `${item.confidence}% de confiança`}</span>
      </div>
      <div className="rm-fix-suggest">
        <span className="rm-fix-label">Sugestão</span>
        {item.suggestion ? <PlateTag text={item.suggestion} size="md" diffs={diffsOf(item.plate, item.suggestion)} /> : <span className="muted">—</span>}
        <p className="rm-fix-why">{item.why}</p>
      </div>
      <div className="rm-fix-where">
        <span className="rm-fix-label">Câmera e hora</span>
        <strong>{cameraName}</strong>
        <span className="muted">{whenText(item.at)}</span>
      </div>
      <div className="rm-fix-actions">
        {item.suggestion && !typing && (
          <Button variant="primary" icon="check" disabled={busy} onClick={() => void send(item.suggestion!)}>Confirmar sugestão</Button>
        )}
        {!typing && <Button variant="secondary" icon="edit" disabled={busy} onClick={() => { setTyping(true); setValue(item.suggestion ?? item.plate.replace(/\?/g, '')); setTimeout(() => document.getElementById(fieldId)?.focus(), 0); }}>Digitar</Button>}
        {!typing && <Button variant="ghost" icon="eyeoff" disabled={busy} onClick={illegible}>Ilegível</Button>}
        {typing && (
          <form className="rm-fix-form" onSubmit={submit} noValidate>
            <label htmlFor={fieldId} className="rm-fix-label">Placa certa</label>
            <div className="rm-fix-input">
              <input id={fieldId} className="field-control wl-plate-input" value={value} maxLength={8} autoComplete="off" spellCheck={false}
                aria-invalid={!!problem} aria-describedby={problem ? `${fieldId}-err` : undefined}
                onChange={e => { setValue(e.target.value.toUpperCase()); if (problem) setProblem(null); }} />
              <Button type="submit" variant="primary" icon="save" disabled={busy}>Salvar</Button>
              <Button type="button" variant="ghost" disabled={busy} onClick={() => { setTyping(false); setProblem(null); }}>Cancelar</Button>
            </div>
            {problem && <p className="rm-fix-error" id={`${fieldId}-err`} role="alert">{problem}</p>}
          </form>
        )}
      </div>
    </li>
  );
}

/** Uma câmera na "Qualidade por câmera": a mesma conta da Saúde (últimas 24 h × 7 dias anteriores). */
function QualityRow({ q }: { q: PlateQuality }) {
  const fmt = (n: number) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
  return (
    <li className={`rm-quality${q.low ? ' bad' : ''}`}>
      <div className="rm-quality-top">
        <strong>{q.name}</strong>
        <span className="mono">{q.fullPct === null ? 'sem passagens' : fmt(q.fullPct)}</span>
      </div>
      <span className="rm-quality-bar" aria-hidden="true"><i style={{ width: `${q.fullPct ?? 0}%` }} /></span>
      <span className="muted small">
        {q.baselinePct !== null ? `Placas lidas inteiras nas últimas 24 h · era ${fmt(q.baselinePct)} nos 7 dias anteriores` : 'Placas lidas inteiras nas últimas 24 h'}
      </span>
      {q.low && (
        <p className="rm-quality-warn"><Icon name="alert" size={14} />Verificar foco e ângulo da câmera de placa. <Link to="/saude" className="link">Ver na Saúde</Link></p>
      )}
    </li>
  );
}

export function ReadsToFixPage() {
  const { can } = useMyPermissions();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const { data: ctx, isLoading, error } = useReportContext(companyId);
  const [filter, setFilter] = useState<RmFilterState>(() => rmInitialFilter('7d'));
  const [notices, setNotices] = useState<LateNotice[]>([]);
  const [shown, setShown] = useState(PAGE);
  const corrections = useCollection('plateCorrections');
  const hits = useCollection('watchHits');
  const allowed = can('reads.fix');
  const quality = usePlateQuality(ctx?.companyId, !!ctx && allowed);

  const range = ctx ? rmRange(filter, ctx.retentionDays) : null;
  const query = useMemo<ReportFilter | null>(() => (ctx && range && allowed
    ? { companyId: ctx.companyId, unitIds: [], cameraIds: filter.cameraIds, from: range.from, to: range.to } : null),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [ctx?.companyId, range?.from, range?.to, filter.cameraIds.join(','), allowed]);
  const queue = useReadsToFix(query);

  const shell = (children: ReactNode, actions?: ReactNode) => (
    <ReportShell kind="reads_fix" title="Leituras para corrigir"
      description="Placas lidas com pouca confiança ou pela metade. Confirme a sugestão, digite a placa certa ou marque como ilegível. A leitura original fica guardada."
      actions={actions}>{children}</ReportShell>
  );

  if (!allowed) return shell(<Card><EmptyState title="Sem acesso a esta fila" description="Corrigir leituras é para administradores, coordenadores e operadores. Peça a permissão “Corrigir leituras de placa” ao administrador." /></Card>);
  if (isLoading) return shell(<Loading />);
  if (error || !ctx || !range) return shell(<Card><EmptyState title="Fila indisponível" description={error instanceof Error ? error.message : 'Não há câmeras de placa disponíveis.'} /></Card>);

  const nameOf = (id: string) => ctx.cameras.find(c => c.id === id)?.name ?? 'Câmera';
  const items = queue.data ?? [];
  const withSuggestion = items.filter(i => i.suggestion).length;
  const partials = items.filter(i => i.kind === 'partial').length;
  const camIds = new Set(ctx.cameras.map(c => c.id));
  const recent = corrections.data.filter(c => c.companyId === ctx.companyId && camIds.has(c.cameraId)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 8);
  const eventOfHit = (id: string | null) => (id ? hits.data.find(h => h.id === id)?.eventId ?? null : null);
  const shownCams = filter.cameraIds.length ? ctx.cameras.filter(c => filter.cameraIds.includes(c.id)) : ctx.cameras;
  const filtersText = `${rmPeriodText(filter)} · ${rmCamerasText(ctx, filter.cameraIds)}`;

  const actions = <ExportButtons disabled={!queue.data} input={() => (query ? { kind: 'reads_fix', params: query, title: 'Leituras para corrigir', filtersText } : null)} />;

  return shell(<>
    {notices.map(n => (
      <div key={n.hit.id} className="callout callout-warning rm-late" role="status">
        <Icon name="bell" size={18} />
        <div>
          <strong>Alerta tardio criado: {displayPlate(n.plate)} lida errado às {brClock(n.hit.late?.readAt ?? n.hit.at)}, corrigida às {brClock(n.hit.late?.correctedAt ?? nowIso())}.</strong>
          <p>A placa certa está numa lista de alerta. A ocorrência já está na fila de alertas.</p>
          <Link className="link" to={`/alertas/${encodeURIComponent(n.hit.eventId)}`}>Abrir a ocorrência</Link>
        </div>
        <button type="button" className="rm-late-close" aria-label="Fechar aviso" onClick={() => setNotices(list => list.filter(x => x.hit.id !== n.hit.id))}><Icon name="x" size={16} /></button>
      </div>
    ))}
    <RmCompanyPicker ctx={ctx} onChange={id => { setCompanyId(id); setFilter(rmInitialFilter('7d')); }} />
    <Card className="rm-filter-card"><RmFilters ctx={ctx} value={filter} onChange={f => { setFilter(f); setShown(PAGE); }} /></Card>
    <div className="grid-3 rm-stats">
      <Stat label="Na fila" value={queue.isLoading ? '…' : items.length.toLocaleString('pt-BR')} icon="plate" meta={rmPeriodText(filter)} />
      <Stat label="Com sugestão" value={queue.isLoading ? '…' : withSuggestion.toLocaleString('pt-BR')} icon="checkCircle" meta="placa conhecida parecida" />
      <Stat label="Lidas pela metade" value={queue.isLoading ? '…' : partials.toLocaleString('pt-BR')} icon="alert" meta="faltou algum caractere" />
    </div>
    <Card title="Fila" action={<Badge>{`abaixo de ${FIX_CONFIDENCE}% ou incompleta`}</Badge>}>
      {queue.isLoading ? <Loading /> : queue.error ? (
        <p className="error-message">{queue.error instanceof Error ? queue.error.message : 'Não foi possível carregar a fila.'}</p>
      ) : items.length ? (
        <ul className="rm-fix-list">
          {items.slice(0, shown).map(item => <FixRow key={item.id} item={item} cameraName={nameOf(item.cameraId)} onLate={n => setNotices(list => [n, ...list.filter(x => x.hit.id !== n.hit.id)])} />)}
        </ul>
      ) : null}
      {!queue.isLoading && !queue.error && items.length > shown && (
        <div className="rm-more">
          <span className="muted small">Mostrando {shown} de {items.length.toLocaleString('pt-BR')}</span>
          <Button variant="secondary" icon="plus" onClick={() => setShown(n => n + PAGE)}>Mostrar mais</Button>
        </div>
      )}
      {queue.isLoading || queue.error || items.length ? null : <EmptyState title="Nada para corrigir" description="Todas as placas desse período foram lidas inteiras ou já foram corrigidas." />}
    </Card>
    <div className="rm-fix-bottom">
      <Card title="Corrigidas recentemente" action={recent.length ? <Badge>{String(recent.length)}</Badge> : undefined}>
        {recent.length ? (
          <ul className="rm-done">
            {recent.map(c => {
              const ev = eventOfHit(c.lateHitId);
              return (
                <li key={c.id}>
                  <div className="rm-done-plates">
                    <PlateTag text={c.original} size="sm" fragment={c.original.includes('?')} diffs={c.corrected === 'illegible' ? [] : diffsOf(c.original, c.corrected)} />
                    <Icon name="chevronRight" size={14} />
                    {c.corrected === 'illegible' ? <Badge>Ilegível</Badge> : <PlateTag text={c.corrected} size="sm" />}
                  </div>
                  <span className="muted small">{c.byName} · {brDate(brDay(c.at))} {brClock(c.at)} · {nameOf(c.cameraId)}, lida às {brClock(c.readAt)}</span>
                  {c.lateHitId && (ev
                    ? <Link to={`/alertas/${encodeURIComponent(ev)}`} className="rm-done-late"><Badge tone="danger">Alerta tardio</Badge></Link>
                    : <span className="rm-done-late"><Badge tone="danger">Alerta tardio</Badge></span>)}
                </li>
              );
            })}
          </ul>
        ) : <p className="muted small">Nenhuma correção ainda. A leitura original fica guardada junto com a corrigida.</p>}
      </Card>
      <Card title="Qualidade por câmera">
        {quality.isLoading ? <Loading /> : (
          <ul className="rm-quality-list">
            {(quality.data ?? []).filter(q => shownCams.some(c => c.id === q.cameraId)).map(q => <QualityRow key={q.cameraId} q={q} />)}
          </ul>
        )}
        <p className="rm-note"><Icon name="info" size={14} />Abaixo de {QUALITY_MIN}% e {QUALITY_DROP} pontos menor que nos 7 dias anteriores, a câmera ganha o aviso na Saúde.</p>
      </Card>
    </div>
  </>, actions);
}
