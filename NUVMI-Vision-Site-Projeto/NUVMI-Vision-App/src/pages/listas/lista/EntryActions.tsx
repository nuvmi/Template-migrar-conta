// Janelas de ação sobre um alerta de lista: renovar (nova validade + motivo), pausar/reativar e encerrar (motivo).
import { useState } from 'react';
import { useWatchActions } from '../../../api/hooks';
import type { WatchEntry } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon, TextAreaField, TextField } from '../../../components/ui';
import { brDay } from '../../../lib/dates';
import { DEFAULT_VALID_DAYS, daysLeft, maxDaysFor, validUntilIn } from '../../../lib/watchlists';
import { brDayText } from './common';

const dayToIso = (day: string) => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T23:59:00-03:00`).toISOString() : '');

function RenewForm({ entry, now }: { entry: WatchEntry; now: string }) {
  const { renew } = useWatchActions();
  const { toast, closeModal } = useFeedback();
  const max = maxDaysFor(entry.kind);
  const [day, setDay] = useState(brDay(validUntilIn(Math.min(DEFAULT_VALID_DAYS, max), now)));
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const iso = dayToIso(day);
    if (!iso || Date.parse(iso) <= Date.parse(now)) { setError('Escolha uma data no futuro.'); return; }
    if (daysLeft(iso, now) > max + 1) { setError(entry.kind === 'person' ? 'Pessoa: no máximo 90 dias.' : 'No máximo 1 ano.'); return; }
    if (reason.trim().length < 5) { setError('Escreva o motivo de novo (ex.: o B.O. continua aberto).'); return; }
    setBusy(true);
    try {
      await renew(entry.id, iso, reason.trim());
      toast(`Alerta renovado até ${brDayText(iso)}.`, 'success');
      closeModal();
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível renovar.'); setBusy(false); }
  };
  const quick = entry.kind === 'person' ? [30, 60, 90] : [30, 90, 180, 365];
  return (
    <div className="wl-modal-form">
      <p>Hoje vale até <strong>{brDayText(entry.validUntil)}</strong>. Para renovar, diga de novo por que o alerta ainda é preciso.</p>
      <TextField label="Nova validade" type="date" required value={day} onChange={e => setDay(e.target.value)} min={brDay(now)}
        help={entry.kind === 'person' ? 'Pessoa: no máximo 90 dias a partir de hoje.' : 'No máximo 1 ano a partir de hoje.'} />
      <div className="chips" role="group" aria-label="Validade rápida">
        {quick.map(d => <button key={d} type="button" className="chip" onClick={() => setDay(brDay(validUntilIn(d, now)))}>{d === 365 ? '1 ano' : `${d} dias`}</button>)}
      </div>
      <TextAreaField label="Motivo" required rows={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ex.: B.O. 4821/2026 segue aberto; veículo não foi recuperado." />
      {error && <p className="wl-error" role="alert"><Icon name="alert" size={14} />{error}</p>}
      <div className="wl-modal-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="primary" icon="refresh" disabled={busy} onClick={() => void save()}>{busy ? 'Renovando…' : 'Renovar'}</Button>
      </div>
    </div>
  );
}

function StatusForm({ entry, to }: { entry: WatchEntry; to: 'paused' | 'closed' }) {
  const { setStatus } = useWatchActions();
  const { toast, closeModal } = useFeedback();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const close = to === 'closed';
  const save = async () => {
    if (close && reason.trim().length < 3) { setError('Diga por que o alerta foi encerrado.'); return; }
    setBusy(true);
    try {
      await setStatus(entry.id, to, reason.trim());
      toast(close ? 'Alerta encerrado.' : 'Alerta pausado. Ele não avisa até ser reativado.', 'success');
      closeModal();
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); setBusy(false); }
  };
  return (
    <div className="wl-modal-form">
      {close
        ? <p>O alerta para de avisar e sai da lista principal. Não dá para reativar depois: se precisar, crie outro.</p>
        : <p>Enquanto pausado, o alerta não avisa. A validade continua correndo.</p>}
      {close && entry.kind === 'person' && (
        <div className="callout callout-warning"><Icon name="alert" size={17} /><span>As fotos de {entry.person?.reference} serão apagadas na hora. Fica só o registro de que o cadastro existiu.</span></div>
      )}
      <TextAreaField label={close ? 'Motivo do encerramento' : 'Motivo (opcional)'} required={close} rows={3} value={reason} onChange={e => setReason(e.target.value)}
        placeholder={close ? (entry.kind === 'person' ? 'Ex.: pessoa localizada.' : 'Ex.: veículo recuperado.') : 'Ex.: obra na portaria esta semana.'} />
      {error && <p className="wl-error" role="alert"><Icon name="alert" size={14} />{error}</p>}
      <div className="wl-modal-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant={close ? 'danger' : 'primary'} icon={close ? 'x' : 'pause'} disabled={busy} onClick={() => void save()}>
          {busy ? 'Salvando…' : close ? 'Encerrar alerta' : 'Pausar'}</Button>
      </div>
    </div>
  );
}

/** Abre as janelas de ação. */
export function useEntryActions(now: string) {
  const { openModal, toast } = useFeedback();
  const { setStatus } = useWatchActions();
  return {
    renew: (entry: WatchEntry) => openModal({ title: `Renovar ${entry.number}`, body: <RenewForm entry={entry} now={now} /> }),
    pause: (entry: WatchEntry) => openModal({ title: `Pausar ${entry.number}`, body: <StatusForm entry={entry} to="paused" /> }),
    close: (entry: WatchEntry) => openModal({ title: `Encerrar ${entry.number}`, body: <StatusForm entry={entry} to="closed" /> }),
    resume: async (entry: WatchEntry) => {
      try { await setStatus(entry.id, 'active', 'Reativado'); toast('Alerta reativado.', 'success'); }
      catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível reativar.', 'danger'); }
    }
  };
}
