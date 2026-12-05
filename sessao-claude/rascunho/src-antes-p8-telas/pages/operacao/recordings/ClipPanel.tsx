// Painel "Novo corte": trecho (início e fim), nome, ocorrência, velocidade, validade, opções e "Gerar corte".
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { useClipActions, useCollection, useFileProgress } from '../../../api/hooks';
import type { Camera, Clip, VmsEvent } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Button, Card, Icon, TextField } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { cx } from '../../../lib/core';
import { CLIP_SPEEDS, MAX_PARALLEL_JOBS, clipLimits, clipProblems, estimateBytes, formatBytes, formatDuration, gapsIn, suggestedClipName, validityLabel } from '../../../lib/clips';
import { brDate, brIso } from '../../../lib/dates';
import { isDemo } from '../shared';
import { RequestPermissionButton } from '../../supervisao/RequestPermission';
import type { Selection } from './Timeline';
import { LAST_SECOND, clock, parseTime, type Segment } from './time';

/** Campo de hora HH:MM:SS. Enquanto a pessoa digita, guarda o rascunho; aplica quando a hora fica válida. */
function TimeInput({ label, value, onChange, min, max }: { label: string; value: number; onChange: (seconds: number) => void; min: number; max: number }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}</label>
      <input id={id} className="field-control mono" type="time" step={1} value={draft ?? clock(value)}
        onFocus={() => setDraft(clock(value))} onBlur={() => setDraft(null)}
        onChange={e => {
          setDraft(e.target.value);
          const seconds = parseTime(e.target.value);
          if (seconds !== null) onChange(Math.max(min, Math.min(max, seconds)));
        }} />
    </div>
  );
}

const ACTIVE = ['queued', 'processing'];

type ClipPanelProps = {
  camera: Camera; date: string; selection: Selection; onSelection: (next: Selection) => void; segments: Segment[];
  events: VmsEvent[]; siblings: Camera[]; initialEventId: string | null;
};

/** Sem "Baixar trechos de vídeo" (recordings.export), o painel mostra o bloqueio e o "Pedir permissão". */
export function ClipPanel(props: ClipPanelProps) {
  const { can } = useMyPermissions();
  return can('recordings.export') ? <ClipPanelForm {...props} /> : <ClipPanelLocked />;
}

export function ClipPanelLocked() {
  return (
    <Card title="Novo corte" className="gv-panel">
      <div className="gv-panel-body">
        <p className="callout callout-info gv-callout"><Icon name="lock" size={16} /><span>Seu perfil não pode gerar cortes nem baixar vídeo. Se precisa para o trabalho, peça ao administrador.</span></p>
        <RequestPermissionButton permission="recordings.export" variant="secondary" />
      </div>
    </Card>
  );
}

function ClipPanelForm({ camera, date, selection, onSelection, segments, events, siblings, initialEventId }: ClipPanelProps) {
  const { toast } = useFeedback();
  const actions = useClipActions();
  const { userId } = useMyPermissions();
  const { data: companies } = useCollection('companies');
  const { data: plans } = useCollection('plans');
  const { data: clips } = useFileProgress('clips');
  const { data: timelapses } = useCollection('timelapses');
  const company = companies.find(c => c.id === camera.companyId);
  const plan = plans.find(p => p.id === company?.planId) ?? null;
  const limits = clipLimits(plan);

  const [customName, setCustomName] = useState<string | null>(null);
  const [eventId, setEventId] = useState(initialEventId && events.some(e => e.id === initialEventId) ? initialEventId : '');
  const [speed, setSpeed] = useState<Clip['speed']>('normal');
  const [validity, setValidity] = useState<number | null | undefined>(undefined);
  const [timestamp, setTimestamp] = useState(true);
  const [watermark, setWatermark] = useState(true);
  const [withSiblings, setWithSiblings] = useState(false);
  const [saving, setSaving] = useState(false);
  const [created, setCreated] = useState<Clip | null>(null);

  const validityDays = validity !== undefined && limits.validities.includes(validity) ? validity : (limits.validities.includes(7) ? 7 : limits.validities[0] ?? 7);
  const name = customName ?? suggestedClipName(camera.name, brDate(date), clock(selection.start, false));
  const cameraIds = [camera.id, ...(withSiblings ? siblings.map(c => c.id) : [])];
  const length = selection.end - selection.start;
  const gaps = gapsIn(selection.start, selection.end, segments);
  const running = clips.filter(c => c.createdBy === userId && ACTIVE.includes(c.status)).length
    + timelapses.filter(t => t.createdBy === userId && t.status === 'generating').length;
  const problems = clipProblems({ name, startSec: selection.start, endSec: selection.end, validityDays, cameraIds }, limits, running);
  const queued = running >= MAX_PARALLEL_JOBS;
  const blocking = queued ? problems.slice(0, -1) : problems;

  const generate = async () => {
    if (blocking.length || saving) return;
    setSaving(true);
    try {
      const clip = await actions.create({
        cameraIds, name: name.trim(), start: brIso(date, clock(selection.start)), end: brIso(date, clock(selection.end)),
        speed, eventId: eventId || null, options: { timestamp, watermark }, validityDays
      });
      setCreated(clip);
      toast(`Corte ${clip.protocol} criado. ${clip.status === 'failed' ? 'Não foi possível gerar: ' + (clip.failReason || 'veja os detalhes.') : queued ? 'Ele entrou na fila.' : 'Acompanhe em "Meus cortes".'}`, clip.status === 'failed' ? 'warning' : 'success');
      setCustomName(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível gerar o corte.', 'danger');
    } finally { setSaving(false); }
  };

  const eventOptions = events.map(e => ({ value: e.id, label: `${e.time} · ${e.title}` }));

  return (
    <Card title="Novo corte" className="gv-panel">
      <div className="gv-panel-body">
        <div className="gv-range">
          <TimeInput label="Início" value={selection.start} min={0} max={selection.end - 1} onChange={start => onSelection({ ...selection, start })} />
          <TimeInput label="Fim" value={selection.end} min={selection.start + 1} max={LAST_SECOND} onChange={end => onSelection({ ...selection, end })} />
        </div>
        <p className="gv-summary" aria-live="polite">
          <strong>{formatDuration(Math.max(0, length))}</strong>
          <span>cerca de {formatBytes(estimateBytes(Math.max(0, length), speed, cameraIds.length))}{cameraIds.length > 1 ? ` · ${cameraIds.length} arquivos` : ''}</span>
        </p>
        {gaps > 0 && <p className="callout callout-warning gv-callout"><Icon name="alert" size={16} /><span>Contém {gaps} trecho{gaps > 1 ? 's' : ''} sem gravação. Essas partes ficam pretas no vídeo.</span></p>}

        <TextField label="Nome do corte" required value={name} maxLength={120} onChange={e => setCustomName(e.target.value)}
          help={customName === null ? 'Sugestão com câmera, data e hora. Pode mudar.' : undefined} />

        <div className="field">
          <label className="field-label" htmlFor="gv-event">Vincular ocorrência <span className="gv-optional">(opcional)</span></label>
          <select id="gv-event" className="field-control" value={eventId} onChange={e => setEventId(e.target.value)}>
            <option value="">{events.length ? 'Nenhuma' : 'Nenhuma ocorrência desta câmera no dia'}</option>
            {eventOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>

        <div className="field">
          <span className="field-label" id="gv-speed-label">Velocidade</span>
          <div className="segmented gv-segmented" role="radiogroup" aria-labelledby="gv-speed-label">
            {CLIP_SPEEDS.map(s => (
              <button key={s.value} type="button" role="radio" aria-checked={speed === s.value} className={speed === s.value ? 'active' : ''} onClick={() => setSpeed(s.value)}>{s.label}</button>
            ))}
            <Link to={'/gravacoes/timelapse/novo?camera=' + encodeURIComponent(camera.id)} className="gv-timelapse-link">Timelapse <Icon name="arrowUpRight" size={13} /></Link>
          </div>
        </div>

        <div className="field">
          <span className="field-label" id="gv-validity-label">Validade</span>
          <div className="segmented gv-segmented" role="radiogroup" aria-labelledby="gv-validity-label">
            {limits.validities.map(d => (
              <button key={String(d)} type="button" role="radio" aria-checked={validityDays === d} className={validityDays === d ? 'active' : ''} onClick={() => setValidity(d)}>{validityLabel(d)}</button>
            ))}
          </div>
          <p className="field-help">O corte é uma cópia: continua existindo depois que a gravação original vence.{limits.maxDays !== null ? ` O plano${plan ? ' ' + plan.name : ''} guarda cortes por até ${limits.maxDays} dias.` : ''}</p>
        </div>

        <fieldset className="gv-options">
          <legend className="field-label">Opções</legend>
          <label className="checkbox-field"><input type="checkbox" checked={timestamp} onChange={e => setTimestamp(e.target.checked)} /> Gravar data e hora na imagem</label>
          <label className="checkbox-field"><input type="checkbox" checked={watermark} onChange={e => setWatermark(e.target.checked)} /> Marca d'água com usuário e data do download</label>
          <label className={cx('checkbox-field', !siblings.length && 'disabled')}>
            <input type="checkbox" checked={withSiblings} disabled={!siblings.length} onChange={e => setWithSiblings(e.target.checked)} />
            <span>Incluir outras câmeras do mesmo ponto
              <small>{siblings.length ? `${siblings.map(c => c.name).join(', ')} · um arquivo por câmera` : 'Nenhuma outra câmera neste ponto.'}</small></span>
          </label>
        </fieldset>

        {blocking.length > 0 && <ul className="gv-problems" role="alert">{blocking.map(p => <li key={p}><Icon name="alert" size={14} />{p}</li>)}</ul>}
        {queued && <p className="callout callout-info gv-callout"><Icon name="clock" size={16} /><span>Você já tem {MAX_PARALLEL_JOBS} cortes ou timelapses gerando. O novo entra na fila.</span></p>}

        <Button variant="primary" icon="film" className="gv-generate" onClick={generate} disabled={!!blocking.length || saving}>{saving ? 'Gerando…' : 'Gerar corte'}</Button>
        {created && <p className="gv-created" role="status">
          <Icon name="checkCircle" size={16} />
          <span>Corte <strong className="mono">{created.protocol}</strong> criado. <Link to={'/gravacoes/cortes/' + encodeURIComponent(created.id)}>Abrir o corte</Link></span>
        </p>}
        <p className="gv-footnote">O arquivo recebe um código de integridade (SHA-256) para servir como prova. Cada download fica registrado.{isDemo() ? ' Na demonstração o vídeo é simulado.' : ''}</p>
      </div>
    </Card>
  );
}
