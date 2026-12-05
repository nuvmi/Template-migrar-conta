// Classificação da ocorrência (Confirmado, Falso positivo com motivo, Teste) e envio à central de monitoramento.
import { useState } from 'react';
import { useAlertActions, useCollection } from '../../../api/hooks';
import type { EventClassification, VmsEvent } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, Icon, TextAreaField } from '../../../components/ui';
import { classificationLabels, dispatchLabels, falseReasons } from '../../../lib/alarmRules';
import { cx } from '../../../lib/core';
import { brDateTime } from '../../../lib/dates';

export const classificationTone: Record<EventClassification, string> = { confirmed: 'danger', false_positive: 'neutral', test: 'info' };

export function ClassificationBadge({ value }: { value?: EventClassification }) {
  return value ? <Badge tone={classificationTone[value]}>{classificationLabels[value]}</Badge> : <Badge tone="neutral">Não classificada</Badge>;
}

const options: Array<{ value: EventClassification; label: string; help: string; icon: string }> = [
  { value: 'confirmed', label: 'Confirmado', help: 'Aconteceu de verdade.', icon: 'checkCircle' },
  { value: 'false_positive', label: 'Falso positivo', help: 'A câmera disparou sem motivo real.', icon: 'x' },
  { value: 'test', label: 'Teste', help: 'Disparo de teste ou treino.', icon: 'tool' }
];

/** Conteúdo da janela "Resolver ocorrência". */
export function ClassifyForm({ event, initial, onDone }: { event: VmsEvent; initial?: EventClassification; onDone: () => void }) {
  const { classify } = useAlertActions();
  const { toast } = useFeedback();
  const [value, setValue] = useState<EventClassification | ''>(initial ?? '');
  const [reason, setReason] = useState(event.falseReason ?? '');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const waiting = event.dispatch?.status === 'waiting';

  const save = async () => {
    if (!value) { setError('Escolha como a ocorrência termina.'); return; }
    if (value === 'false_positive' && !reason) { setError('Escolha o motivo do falso positivo.'); return; }
    setBusy(true);
    try {
      await classify(event.id, value, value === 'false_positive' ? reason : undefined, note.trim() || undefined);
      toast(`Ocorrência resolvida como ${classificationLabels[value].toLowerCase()}.`, 'success');
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar.');
    } finally { setBusy(false); }
  };

  return (
    <div className="rg-classify">
      <div className="rg-options" role="radiogroup" aria-label="Classificação">
        {options.map(o => (
          <label key={o.value} className={cx('rg-option', value === o.value && 'active')}>
            <input type="radio" name="rg-class" checked={value === o.value} onChange={() => { setValue(o.value); setError(''); }} />
            <span><strong>{o.label}</strong><small>{o.help}</small></span>
          </label>
        ))}
      </div>
      {value === 'false_positive' && (
        <fieldset className="rg-fieldset">
          <legend>Motivo</legend>
          <div className="chips">
            {falseReasons.map(r => <button key={r} type="button" className={cx('chip', reason === r && 'active')} aria-pressed={reason === r}
              onClick={() => { setReason(r); setError(''); }}>{r}</button>)}
          </div>
          <p className="field-help">Entra no % de falso positivo da regra, para mostrar quais precisam de ajuste.</p>
        </fieldset>
      )}
      {waiting && value && <p className="rg-muted">{value === 'confirmed' ? 'Ao confirmar, o disparo é enviado à central de monitoramento.' : 'O disparo não será enviado à central.'}</p>}
      <TextAreaField label="Observação (opcional)" value={note} maxLength={500} rows={3} onChange={e => setNote(e.target.value)} placeholder="O que foi visto ou feito" />
      {error && <p className="rg-error" role="alert"><Icon name="alert" size={14} />{error}</p>}
      <div className="rg-modal-actions">
        <Button onClick={onDone}>Cancelar</Button>
        <Button variant="primary" icon="check" onClick={() => void save()} disabled={busy}>{busy ? 'Salvando…' : 'Resolver ocorrência'}</Button>
      </div>
    </div>
  );
}

export function useClassifyDialog() {
  const { openModal, closeModal } = useFeedback();
  return (event: VmsEvent, initial?: EventClassification) => openModal({
    title: event.classification ? 'Mudar a classificação' : 'Resolver ocorrência',
    body: <ClassifyForm event={event} initial={initial ?? event.classification} onDone={closeModal} />
  });
}

export function ClassificationCard({ event, canHandle }: { event: VmsEvent; canHandle: boolean }) {
  const open = useClassifyDialog();
  return (
    <Card title="Classificação">
      <div className="rg-class-current">
        <ClassificationBadge value={event.classification} />
        {event.classification === 'false_positive' && event.falseReason && <span className="rg-muted">Motivo: {event.falseReason}</span>}
      </div>
      {event.note && <p className="rg-muted">Observação: {event.note}</p>}
      {!event.classification && <p className="rg-muted">Ao resolver, escolha Confirmado, Falso positivo ou Teste.</p>}
      {canHandle && (
        <div className="an-action-row">
          {event.classification
            ? <Button icon="edit" onClick={() => open(event)}>Mudar classificação</Button>
            : <Button icon="check" variant="primary" onClick={() => open(event)}>Resolver ocorrência</Button>}
        </div>
      )}
    </Card>
  );
}

export function DispatchCard({ event, canHandle }: { event: VmsEvent; canHandle: boolean }) {
  const { resendDispatch, classify } = useAlertActions();
  const { data: centrals } = useCollection('centrals');
  const { toast } = useFeedback();
  const open = useClassifyDialog();
  const [busy, setBusy] = useState(false);
  const d = event.dispatch;
  if (!d) return null;
  const info = dispatchLabels[d.status];
  const central = centrals.find(c => c.id === d.centralId);

  const resend = async () => {
    setBusy(true);
    try { await resendDispatch(event.id); toast('Disparo reenviado à central.', 'success'); }
    catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível reenviar.', 'danger'); }
    finally { setBusy(false); }
  };
  const confirm = async () => {
    setBusy(true);
    try { await classify(event.id, 'confirmed'); toast('Ocorrência confirmada e enviada à central.', 'success'); }
    catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível confirmar.', 'danger'); }
    finally { setBusy(false); }
  };

  return (
    <Card title="Central de monitoramento" className="rg-dispatch">
      <div className="rg-class-current"><Badge tone={info.tone}>{info.label}</Badge>{central && <span className="rg-muted">{central.name}</span>}</div>
      {d.status === 'waiting' && <p className="rg-muted">Esta regra só envia à central depois que o operador confirmar.</p>}
      {canHandle && (d.status === 'waiting' || d.status === 'failed') && (
        <div className="an-action-row">
          {d.status === 'waiting' && <>
            <Button icon="check" variant="primary" onClick={() => void confirm()} disabled={busy}>Confirmar e enviar</Button>
            <Button icon="x" onClick={() => open(event, 'false_positive')} disabled={busy}>Falso positivo</Button>
          </>}
          {d.status === 'failed' && <Button icon="refresh" variant="primary" onClick={() => void resend()} disabled={busy}>Reenviar</Button>}
        </div>
      )}
      <ol className="rg-dispatch-history" aria-label="Histórico de envios">
        {d.history.slice().reverse().map((h, i) => (
          <li key={i} className={`rg-ds-${h.status}`}><span className="rg-ds-dot" /><div><strong>{dispatchLabels[h.status].label}</strong><time>{brDateTime(h.at)}</time><p>{h.text}</p></div></li>
        ))}
      </ol>
    </Card>
  );
}
