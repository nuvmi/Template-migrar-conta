// /gravacoes/timelapse — lista de timelapses (prontos, gerando, agendados).
// /gravacoes/timelapse/novo — formulário com resumo que recalcula na hora (timelapseMath).
// /gravacoes/timelapse/:id — detalhe com resumo, aparência, situação, SHA-256, links e histórico.
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { ApiError } from '../../../api';
import { useClipActions, useCollection, useFileProgress } from '../../../api/hooks';
import type { Camera, Corner, Timelapse } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useIsMobile, useQueryParam, useSetQuery } from '../../../hooks/useQueryParams';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import {
  TIMELAPSE_DURATIONS, TIMELAPSE_FPS, TIMELAPSE_STATUS, canDownload, formatDuration, timelapseMath, timelapseProblems, validUntilFrom, validityLabel,
  type TimelapseDraft
} from '../../../lib/clips';
import { cx, normalize } from '../../../lib/core';
import { brClock, brDate, brDateTime, brDay, brIso, nowIso, todayIso } from '../../../lib/dates';
import { isDemo } from '../shared';
import { FilterShell, SearchBox } from './Clips';
import {
  AccessLogCard, ActionsCard, Facts, FileMissing, FileTabs, IntegrityCard, LinksCard, RowActions, StatusCell, ValidityCell,
  cameraName, filePath, intervalText, number, periodLabel, usePlanLimits, useFileActions
} from './shared';

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const CORNERS: Array<{ value: Corner; label: string }> = [
  { value: 'top-left', label: 'Superior esquerdo' }, { value: 'top-right', label: 'Superior direito' },
  { value: 'bottom-left', label: 'Inferior esquerdo' }, { value: 'bottom-right', label: 'Inferior direito' }
];
const cornerLabel = (c: Corner | null) => (c ? `canto ${CORNERS.find(x => x.value === c)?.label.toLowerCase()}` : 'não aparece');
const EFFECTS: Array<{ value: Timelapse['appearance']['effect']; label: string; help: string }> = [
  { value: 'none', label: 'Nenhum', help: 'As fotos em sequência, sem tratamento.' },
  { value: 'deflicker', label: 'Redução de cintilação', help: 'Suaviza a troca de luz entre uma foto e outra.' },
  { value: 'dissolve', label: 'Dissolvência', help: 'Uma foto se mistura à próxima: movimento mais suave.' }
];

const addDays = (day: string, n: number) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

function windowText(w: Timelapse['dailyWindow']) {
  if (!w) return 'O dia todo';
  const days = w.days.length === 0 || w.days.length === 7 ? 'todos os dias' : w.days.slice().sort().map(d => WEEKDAYS[d].toLowerCase()).join(', ');
  return `${w.from} às ${w.to} · ${days}`;
}

/* ---------- Logotipo (marca própria do parceiro ou da empresa) ---------- */

function useBrandLogo(companyId: string | null | undefined) {
  const companies = useCollection('companies');
  const resellers = useCollection('resellers');
  const company = companies.data.find(c => c.id === companyId);
  const reseller = resellers.data.find(r => r.id === company?.resellerId);
  const brand = company?.brand ?? reseller?.brand ?? null;
  return brand?.logo ? { src: brand.logo, owner: company?.brand ? company.name : reseller?.name ?? '' } : null;
}

/** Quadro com logotipo e data e hora nos cantos escolhidos. */
function AppearancePreview({ appearance, scene, logo, stamp, children }: {
  appearance: Timelapse['appearance']; scene: number; logo: { src: string } | null; stamp: string; children?: React.ReactNode;
}) {
  return (
    <div className="ar-preview">
      <div className={`camera-scene scene-${scene % 4}`} aria-hidden="true" />
      {appearance.logo && (
        <span className={cx('ar-corner', appearance.logo)}>{logo ? <img src={logo.src} alt="" /> : <span className="ar-corner-brand">NUVMI</span>}</span>
      )}
      {appearance.timestamp && <span className={cx('ar-corner ar-corner-time mono', appearance.timestamp)}>{stamp}</span>}
      {appearance.effect !== 'none' && <span className="ar-preview-effect">{EFFECTS.find(e => e.value === appearance.effect)?.label}</span>}
      {children}
    </div>
  );
}

function CornerPicker({ label, value, taken, onChange }: { label: string; value: Corner | null; taken: Corner | null; onChange: (c: Corner | null) => void }) {
  return (
    <fieldset className="ar-corner-field">
      <legend>
        <label className="checkbox-field"><input type="checkbox" checked={value !== null}
          onChange={e => onChange(e.target.checked ? (CORNERS.find(c => c.value !== taken)?.value ?? 'top-left') : null)} />{label}</label>
      </legend>
      <div className="ar-corner-grid" role="radiogroup" aria-label={`Canto: ${label}`}>
        {CORNERS.map(c => (
          <button key={c.value} type="button" role="radio" aria-checked={value === c.value} aria-label={c.label} title={c.label}
            disabled={value === null || taken === c.value} className={cx('ar-corner-btn', c.value, value === c.value && 'active')} onClick={() => onChange(c.value)}><span /></button>
        ))}
      </div>
      <small className="muted">{value ? cornerLabel(value) : 'Não aparece'}</small>
    </fieldset>
  );
}

/* ---------- Lista ---------- */

const TL_FILTERS = ['q', 'camera', 'status'];

export function TimelapsesPage() {
  const mobile = useIsMobile();
  const [params] = useSearchParams();
  const { data: items, isLoading } = useFileProgress('timelapses');
  const { data: cameras } = useVisibleCameras();
  const { can } = useMyPermissions();
  const actions = useFileActions(cameras);

  const q = normalize(params.get('q') ?? ''), camera = params.get('camera'), status = params.get('status');
  const rows = items.filter(t => (!camera || t.cameraId === camera) && (!status || t.status === status)
    && (!q || normalize(`${t.protocol} ${t.name} ${cameraName(cameras, t.cameraId)}`).includes(q)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const headers = ['Protocolo', 'Nome', 'Câmera', 'Período', 'Vídeo final', 'Situação', 'Validade', mobile ? '' : 'Ações'];
  const table = rows.map(t => [
    <Link className="mono ar-protocol" to={filePath(t)}>{t.protocol}</Link>,
    <span className="ar-name-cell"><Link className="ar-name" to={filePath(t)}>{t.name}</Link><small className="ar-sub muted">{t.origin === 'scheduled' ? 'Captura agendada' : 'De gravações já feitas'} · {t.createdByName}</small></span>,
    cameraName(cameras, t.cameraId),
    <span className="ar-period"><span>{periodLabel(t.start, t.end)}</span><small className="muted">{windowText(t.dailyWindow)}</small></span>,
    <span className="ar-period"><span>{formatDuration(t.durationSeconds)}</span><small className="muted">{number(t.photos)} fotos · 1 a cada {intervalText(t.intervalSeconds)}</small></span>,
    <StatusCell item={t} />,
    <ValidityCell item={t} />,
    <RowActions item={t} actions={actions} />
  ]);

  const newButton = can('recordings.export') ? <Button variant="primary" icon="plus" to="/gravacoes/timelapse/novo">Novo timelapse</Button> : undefined;
  return (
    <div className="section-stack ar-page">
      <PageHeader title="Cortes e timelapses" description="Timelapse transforma horas ou dias de imagem num vídeo curto. Bom para obras, eventos e fluxo de pessoas." actions={newButton} />
      <FileTabs active="timelapses" />
      {isLoading ? <Loading /> : items.length === 0 ? (
        <EmptyState title="Nenhum timelapse ainda" description="Escolha uma câmera e um período. O sistema calcula quantas fotos usar para chegar na duração que você quer."
          action={newButton} />
      ) : <>
        <FilterShell mobile={mobile} keys={TL_FILTERS}>
          <SearchBox placeholder="Protocolo ou nome" />
          <TlSelect queryKey="camera" label="Câmera" options={[{ value: '', label: 'Todas' }, ...cameras.map(c => ({ value: c.id, label: c.name }))]} />
          <TlSelect queryKey="status" label="Situação" options={[{ value: '', label: 'Todas' }, ...Object.entries(TIMELAPSE_STATUS).map(([value, s]) => ({ value, label: s.label }))]} />
        </FilterShell>
        <DataTable headers={headers} rows={table} rowKeys={rows.map(t => t.id)} className="ar-table ar-tl-table" empty="Nenhum timelapse com estes filtros." />
        <p className="ar-foot muted small"><Icon name="info" size={14} />A validade segue a mesma regra dos cortes. Agendado: a captura começa na data inicial e o vídeo fica pronto depois da data final.{isDemo() ? ' Na demonstração, o andamento é simulado.' : ''}</p>
      </>}
    </div>
  );
}

function TlSelect({ queryKey, label, options }: { queryKey: string; label: string; options: Array<{ value: string; label: string }> }) {
  const value = useQueryParam(queryKey);
  const setQuery = useSetQuery();
  return (
    <label className="ar-filter"><span>{label}</span>
      <select className="field-control" value={value} onChange={e => setQuery({ [queryKey]: e.target.value })}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/* ---------- Formulário ---------- */

type DurationChoice = number | 'custom';

export function TimelapseFormPage() {
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const { can } = useMyPermissions();
  const { createTimelapse } = useClipActions();
  const { data: cameras, isLoading } = useVisibleCameras();
  const cameraParam = useQueryParam('camera');
  const today = todayIso(), yesterday = addDays(today, -1);

  const [origin, setOrigin] = useState<Timelapse['origin']>('recorded');
  const [name, setName] = useState('');
  const [cameraId, setCameraId] = useState(cameraParam);
  const [startDay, setStartDay] = useState(yesterday);
  const [startTime, setStartTime] = useState('07:00');
  const [endDay, setEndDay] = useState(yesterday);
  const [endTime, setEndTime] = useState('18:00');
  const [windowOn, setWindowOn] = useState(false);
  const [winFrom, setWinFrom] = useState('07:00');
  const [winTo, setWinTo] = useState('18:00');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [choice, setChoice] = useState<DurationChoice>(30);
  const [custom, setCustom] = useState('45');
  const [appearance, setAppearance] = useState<Timelapse['appearance']>({ logo: 'top-left', timestamp: 'bottom-right', effect: 'deflicker' });
  const [validity, setValidity] = useState<string>('7');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  const camera: Camera | undefined = cameras.find(c => c.id === cameraId);
  const { limits } = usePlanLimits(camera?.companyId ?? null);
  const logo = useBrandLogo(camera?.companyId ?? null);
  const canSchedule = can('recordings.schedule');
  const validities = limits.validities;
  const validityValue = validities.some(v => String(v) === validity) ? validity : String(validities[0]);

  const durationSeconds = choice === 'custom' ? Math.round(Number(custom.replace(',', '.')) || 0) : choice;
  const dailyWindow = windowOn ? { from: winFrom, to: winTo, days: days.length === 7 ? [] : days.slice().sort() } : null;
  const startIso = startDay && startTime ? brIso(startDay, startTime) : '';
  const endIso = endDay && endTime ? brIso(endDay, endTime) : '';
  const validDates = !!startIso && !!endIso && !Number.isNaN(Date.parse(startIso)) && !Number.isNaN(Date.parse(endIso));

  const draft: TimelapseDraft = { name, cameraId, origin, start: startIso, end: endIso, durationSeconds, dailyWindow };
  const oldest = camera ? brIso(addDays(today, -Math.max(0, camera.retention || 0)), '00:00') : null;
  const problems = validDates ? timelapseProblems(draft, nowIso(), oldest) : ['Preencha a data e a hora inicial e final.'];
  const math = validDates && Date.parse(endIso) > Date.parse(startIso) ? timelapseMath(startIso, endIso, dailyWindow, Math.max(1, durationSeconds)) : null;
  const intervalFor = (seconds: number) => (math && seconds > 0 ? intervalText(Math.round(math.sourceSeconds / (seconds * TIMELAPSE_FPS) * 10) / 10) : '—');

  const pickOrigin = (next: Timelapse['origin']) => {
    if (next === origin) return;
    setOrigin(next);
    // Sugere um período que faça sentido para cada origem.
    if (next === 'scheduled') { setStartDay(addDays(today, 1)); setStartTime('07:00'); setEndDay(addDays(today, 8)); setEndTime('18:00'); setWindowOn(true); }
    else { setStartDay(yesterday); setStartTime('07:00'); setEndDay(yesterday); setEndTime('18:00'); }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (problems.length) { toast(problems[0], 'warning'); return; }
    setBusy(true);
    try {
      const created = await createTimelapse({
        cameraId, name: name.trim(), origin, start: startIso, end: endIso, dailyWindow, durationSeconds, appearance,
        validityDays: validityValue === 'null' ? null : Number(validityValue)
      });
      toast(origin === 'scheduled' ? `${created.protocol} agendado.` : `${created.protocol} criado. Ele fica pronto em alguns minutos.`, 'success');
      navigate(filePath(created));
    } catch (error) {
      toast(error instanceof ApiError || error instanceof Error ? error.message : 'Não foi possível criar.', 'danger');
    } finally { setBusy(false); }
  };

  if (!can('recordings.export')) {
    return (
      <div className="section-stack ar-page">
        <PageHeader title="Novo timelapse" description="Transforme horas ou dias de gravação num vídeo curto." />
        <EmptyState title="Sem permissão" description='Criar timelapse exige a permissão "Baixar trechos de vídeo". Peça ao administrador da empresa.'
          action={<Button to="/gravacoes/timelapse" icon="chevronLeft">Voltar aos timelapses</Button>} />
      </div>
    );
  }
  if (isLoading) return <Loading />;

  const stamp = validDates ? `${brDate(brDay(startIso))} ${brClock(startIso)}` : '01/12/2026 07:00';
  return (
    <div className="section-stack ar-page">
      <Link className="back-link ar-back" to="/gravacoes/timelapse"><Icon name="chevronLeft" size={16} />Timelapses</Link>
      <PageHeader title="Novo timelapse" description="Transforme horas ou dias de gravação num vídeo curto." />
      <form className="ar-form" onSubmit={submit} noValidate>
        <div className="ar-form-main">
          <Card className="ar-form-card">
            <div className="ar-fieldset">
              <span className="field-label" id="tl-origin-label">De onde vêm as imagens?</span>
              <div className="ar-origin" role="radiogroup" aria-labelledby="tl-origin-label">
                <button type="button" role="radio" aria-checked={origin === 'recorded'} className={cx('ar-origin-btn', origin === 'recorded' && 'active')} onClick={() => pickOrigin('recorded')}>
                  <Icon name="film" size={17} /><span><strong>Gravações já feitas</strong><small>Período que já está guardado</small></span>
                </button>
                <button type="button" role="radio" aria-checked={origin === 'scheduled'} disabled={!canSchedule} className={cx('ar-origin-btn', origin === 'scheduled' && 'active')} onClick={() => pickOrigin('scheduled')}>
                  <Icon name="calendar" size={17} /><span><strong>Agendar para o futuro</strong><small>Captura uma foto por intervalo até a data final</small></span>
                </button>
              </div>
              {!canSchedule && <p className="field-help ar-help"><Icon name="lock" size={13} />Agendar ocupa capacidade de captura: só administrador e coordenador (permissão "Agendar timelapse").</p>}
            </div>

            <div className="form-grid ar-grid">
              <div className="field">
                <label className="field-label" htmlFor="tl-name">Nome <span className="required">*</span></label>
                <input id="tl-name" className="field-control" value={name} maxLength={80} placeholder="Ex.: Obra bloco C · semana 48" onChange={e => setName(e.target.value)} aria-invalid={tried && !name.trim()} />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="tl-camera">Câmera <span className="required">*</span></label>
                <select id="tl-camera" className="field-control" value={cameraId} onChange={e => setCameraId(e.target.value)} aria-invalid={tried && !cameraId}>
                  <option value="">Escolha uma câmera</option>
                  {cameras.map(c => <option key={c.id} value={c.id}>{c.name}{c.unit ? ` · ${c.unit}` : ''}</option>)}
                </select>
                {camera && origin === 'recorded' && <p className="field-help">Guarda {camera.retention} {camera.retention === 1 ? 'dia' : 'dias'} de gravação (desde {brDate(addDays(today, -camera.retention))}).</p>}
              </div>
            </div>

            <div className="ar-dates">
              <div className="field"><label className="field-label" htmlFor="tl-sd">Data inicial</label><input id="tl-sd" className="field-control" type="date" value={startDay} onChange={e => setStartDay(e.target.value)} /></div>
              <div className="field"><label className="field-label" htmlFor="tl-st">Hora inicial</label><input id="tl-st" className="field-control" type="time" value={startTime} onChange={e => setStartTime(e.target.value)} /></div>
              <div className="field"><label className="field-label" htmlFor="tl-ed">Data final</label><input id="tl-ed" className="field-control" type="date" value={endDay} onChange={e => setEndDay(e.target.value)} /></div>
              <div className="field"><label className="field-label" htmlFor="tl-et">Hora final</label><input id="tl-et" className="field-control" type="time" value={endTime} onChange={e => setEndTime(e.target.value)} /></div>
            </div>

            <div className="ar-window">
              <label className="checkbox-field ar-check"><input type="checkbox" checked={windowOn} onChange={e => setWindowOn(e.target.checked)} />Só neste horário de cada dia (opcional)</label>
              {windowOn && (
                <div className="ar-window-body">
                  <div className="ar-window-times">
                    <div className="field"><label className="field-label" htmlFor="tl-wf">Das</label><input id="tl-wf" className="field-control" type="time" value={winFrom} onChange={e => setWinFrom(e.target.value)} /></div>
                    <div className="field"><label className="field-label" htmlFor="tl-wt">Até</label><input id="tl-wt" className="field-control" type="time" value={winTo} onChange={e => setWinTo(e.target.value)} /></div>
                  </div>
                  <div className="chips" role="group" aria-label="Dias da semana">
                    {WEEKDAYS.map((label, d) => (
                      <button key={label} type="button" className={cx('chip', days.includes(d) && 'active')} aria-pressed={days.includes(d)}
                        onClick={() => setDays(list => (list.includes(d) ? (list.length > 1 ? list.filter(x => x !== d) : list) : [...list, d]))}>{label}</button>
                    ))}
                  </div>
                  <p className="field-help">Pula as noites e os dias sem atividade. Ex.: obra das 7 h às 18 h, de segunda a sábado.</p>
                </div>
              )}
            </div>

            <div className="ar-fieldset">
              <span className="ar-section-label" id="tl-duration-label">Duração do vídeo final</span>
              <div className="ar-durations" role="radiogroup" aria-labelledby="tl-duration-label">
                {TIMELAPSE_DURATIONS.map(d => (
                  <button key={d.seconds} type="button" role="radio" aria-checked={choice === d.seconds} className={cx('ar-duration', choice === d.seconds && 'active')} onClick={() => setChoice(d.seconds)}>
                    <strong>{d.label}</strong><small>1 foto a cada {intervalFor(d.seconds)}</small>
                  </button>
                ))}
                <div className={cx('ar-duration ar-duration-custom', choice === 'custom' && 'active')}>
                  <button type="button" role="radio" aria-checked={choice === 'custom'} onClick={() => setChoice('custom')}><strong>Personalizado</strong><small>em segundos</small></button>
                  {choice === 'custom' && <input className="field-control" type="number" min={10} max={600} step={1} value={custom} onChange={e => setCustom(e.target.value)} aria-label="Duração personalizada em segundos" />}
                </div>
              </div>
            </div>

            <div className="ar-summary" aria-live="polite">
              <span className="ar-section-label">Resumo estimado</span>
              {math ? (
                <p>
                  <strong>{number(math.photos)}</strong> fotos · uma foto a cada <strong>{intervalText(math.intervalSeconds)}</strong> · aceleração <strong>{number(math.acceleration)}×</strong> ·{' '}
                  {origin === 'scheduled' ? <>pronto ~{math.readyMinutes} min depois de {brDateTime(endIso)}</> : <>pronto em <strong>~{math.readyMinutes} min</strong></>}
                  <small className="muted"> · {formatDuration(math.sourceSeconds)} de imagem, {TIMELAPSE_FPS} fotos por segundo de vídeo</small>
                </p>
              ) : <p className="muted">Escolha o período para ver as contas.</p>}
            </div>

            {tried && problems.length > 0 && (
              <div className="callout callout-warning ar-problems" role="alert">
                <Icon name="alert" size={17} />
                <ul>{problems.map(p => <li key={p}>{p}</li>)}</ul>
              </div>
            )}

            <div className="form-actions">
              <Button to="/gravacoes/timelapse">Cancelar</Button>
              <Button variant="primary" type="submit" icon={origin === 'scheduled' ? 'calendar' : 'film'} disabled={busy}>{busy ? 'Criando…' : origin === 'scheduled' ? 'Agendar timelapse' : 'Criar timelapse'}</Button>
            </div>
          </Card>
        </div>

        <aside className="ar-form-side">
          <Card title="Aparência">
            <AppearancePreview appearance={appearance} scene={camera?.scene ?? 0} logo={logo} stamp={stamp} />
            <p className="muted small ar-preview-note">Prévia simples: mostra só onde ficam o logotipo e a data e hora.</p>
            <div className="ar-corners">
              <CornerPicker label="Logotipo" value={appearance.logo} taken={appearance.timestamp} onChange={c => setAppearance(a => ({ ...a, logo: c }))} />
              <CornerPicker label="Data e hora" value={appearance.timestamp} taken={appearance.logo} onChange={c => setAppearance(a => ({ ...a, timestamp: c }))} />
            </div>
            <p className="field-help">{logo ? `Usa o logotipo da marca própria (${logo.owner}).` : 'Usa o logotipo da NUVMI. Com marca própria, entra o logotipo do parceiro.'}</p>
            <div className="field ar-effect">
              <label className="field-label" htmlFor="tl-effect">Efeito</label>
              <select id="tl-effect" className="field-control" value={appearance.effect} onChange={e => setAppearance(a => ({ ...a, effect: e.target.value as Timelapse['appearance']['effect'] }))}>
                {EFFECTS.map(x => <option key={x.value} value={x.value}>{x.label}</option>)}
              </select>
              <p className="field-help">{EFFECTS.find(x => x.value === appearance.effect)?.help}</p>
            </div>
          </Card>
          <Card title="Validade">
            <div className="field">
              <label className="field-label" htmlFor="tl-validity">Guardar o vídeo por</label>
              <select id="tl-validity" className="field-control" value={validityValue} onChange={e => setValidity(e.target.value)}>
                {validities.map(v => <option key={String(v)} value={String(v)}>{validityLabel(v)}{v ? ` (até ${brDate(validUntilFrom(today, v)!)})` : ''}</option>)}
              </select>
              <p className="field-help">{limits.maxDays === null ? 'O plano permite manter sem prazo.' : `O plano permite até ${limits.maxDays} dias.`} O vídeo é uma cópia: continua existindo depois que a gravação original vence.</p>
            </div>
          </Card>
        </aside>
      </form>
    </div>
  );
}

/* ---------- Detalhe ---------- */

export function TimelapseDetailPage() {
  const { id } = useParams();
  const { data: items, isLoading } = useFileProgress('timelapses');
  const { data: cameras } = useVisibleCameras();
  const actions = useFileActions(cameras);
  const item = items.find(t => t.id === id);
  const camera = cameras.find(c => c.id === item?.cameraId);
  const logo = useBrandLogo(item?.companyId);
  if (isLoading) return <Loading />;
  if (!item) return <FileMissing kind="timelapses" />;
  const status = TIMELAPSE_STATUS[item.status];
  const math = timelapseMath(item.start, item.end, item.dailyWindow, item.durationSeconds, item.fps);
  const ready = canDownload(item, todayIso());
  const working = item.status === 'generating' || item.status === 'capturing';

  return (
    <div className="section-stack ar-page">
      <Link className="back-link ar-back" to="/gravacoes/timelapse"><Icon name="chevronLeft" size={16} />Timelapses</Link>
      <PageHeader eyebrow={<span className="mono">{item.protocol}</span>} title={item.name}
        description={<>{cameraName(cameras, item.cameraId)} · {periodLabel(item.start, item.end)}</>}
        actions={<Badge tone={status.tone}>{status.label}{working ? ` ${item.progress}%` : ''}</Badge>} />
      <div className="ar-detail">
        <div className="ar-detail-main">
          <section className="card ar-player-card" aria-label="Prévia do timelapse">
            <AppearancePreview appearance={item.appearance} scene={camera?.scene ?? 0} logo={logo} stamp={`${brDate(brDay(item.start))} ${brClock(item.start)}`}>
              {!ready && (
                <div className="ar-player-state">
                  <Icon name={item.status === 'scheduled' ? 'calendar' : item.status === 'failed' ? 'alert' : item.status === 'expired' ? 'lock' : 'loader'} size={26} />
                  <strong>{item.status === 'scheduled' ? `Agendado para ${brDateTime(item.start)}` : item.status === 'failed' ? 'Não foi possível gerar' : item.status === 'expired' ? 'Timelapse expirado' : `${status.label} ${item.progress}%`}</strong>
                  <small>{item.status === 'failed' ? item.failReason ?? '' : item.status === 'expired' ? 'O arquivo não está mais disponível.' : 'O vídeo aparece aqui quando ficar pronto.'}</small>
                </div>
              )}
              {isDemo() && ready && <span className="camera-demo-label">CENA ILUSTRATIVA</span>}
            </AppearancePreview>
            {working && <div className="progress ar-progress-lg"><span style={{ width: `${item.progress}%` }} /></div>}
          </section>
          <Card title="Resumo">
            <Facts fields={[
              ['Protocolo', <span className="mono">{item.protocol}</span>],
              ['Origem', item.origin === 'scheduled' ? 'Captura agendada' : 'Gravações já feitas'],
              ['Câmera', cameraName(cameras, item.cameraId)],
              ['Período', `${brDateTime(item.start)} → ${brDateTime(item.end)}`],
              ['Horário de cada dia', windowText(item.dailyWindow)],
              ['Imagem usada', formatDuration(math.sourceSeconds)],
              ['Vídeo final', `${formatDuration(item.durationSeconds)} · ${item.fps} fotos por segundo`],
              ['Fotos', `${number(item.photos)} · uma a cada ${intervalText(item.intervalSeconds)}`],
              ['Aceleração', `${number(math.acceleration)}×`],
              ['Situação', <StatusCell item={item} />],
              ['Validade', <ValidityCell item={item} />],
              ['Responsável', item.createdByName],
              ['Criado em', brDateTime(item.createdAt)]
            ]} />
          </Card>
          <Card title="Aparência">
            <Facts fields={[
              ['Logotipo', cornerLabel(item.appearance.logo)],
              ['Data e hora', cornerLabel(item.appearance.timestamp)],
              ['Efeito', EFFECTS.find(e => e.value === item.appearance.effect)?.label ?? item.appearance.effect]
            ]} />
          </Card>
          <IntegrityCard files={item.file ? [item.file] : []} cameras={cameras} />
        </div>
        <aside className="ar-detail-side">
          <ActionsCard item={item} actions={actions} backTo="/gravacoes/timelapse" />
          <LinksCard item={item} actions={actions} />
          <AccessLogCard item={item} />
        </aside>
      </div>
    </div>
  );
}
