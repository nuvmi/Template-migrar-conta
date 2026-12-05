// Respostas da conferência: "É o veículo/É a pessoa", "Não é" (com motivo) e "Não sei".
// Depois de "Não é → já recuperado" (ou pessoa desaparecida encontrada), oferece encerrar o alerta.
import { useState } from 'react';
import { useCollection, useWatchActions } from '../../../api/hooks';
import type { WatchHitView } from '../../../api/client';
import type { WatchDismissReason } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon, TextAreaField } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { brClock } from '../../../lib/dates';
import { dismissReasons, personDismissReasons } from '../../../lib/watchlists';

type Answer = 'confirmed' | 'dismissed' | 'unsure';

/** Rótulo do motivo de "Não é" (para pessoa, sem falar de placa). */
const personReasonLabels: Partial<Record<WatchDismissReason, string>> = { similar: 'Parecida, mas não é a pessoa', closed: 'Motivo encerrado', other: 'Outro' };
export const reasonLabel = (r: WatchDismissReason, person: boolean) => (person && personReasonLabels[r]) || dismissReasons[r];

/** O que "É o veículo" faz, em frases curtas (mostrado antes de confirmar). */
export function confirmSteps(view: WatchHitView, groupNames: string[]) {
  const { entry, hit } = view;
  const person = entry.kind === 'person';
  const steps: string[] = [];
  if (entry.notify.central) steps.push('Envia à central de monitoramento.');
  if (entry.notify.clip) {
    const t = Date.parse(hit.at);
    steps.push(`Gera o corte: 30 s antes e 30 s depois (${brClock(new Date(t - 30_000).toISOString(), true)} → ${brClock(new Date(t + 30_000).toISOString(), true)}).`);
  }
  const who = groupNames.length ? groupNames.join(', ') : entry.notify.groupIds.length ? 'os grupos do alerta' : '';
  const people = entry.notify.userIds.length;
  if (who || people) steps.push(`Avisa ${[who, people ? `${people} ${people === 1 ? 'pessoa' : 'pessoas'}` : ''].filter(Boolean).join(' e ')}.`);
  steps.push(`Marca o alerta como confirmado${person ? ' (só agora saem os envios externos)' : ''}.`);
  return steps;
}

export function useGroupNames(ids: string[]) {
  const { data: groups } = useCollection('groups');
  return groups.filter(g => ids.includes(g.id)).map(g => g.name);
}

/** Abre a janela de cada resposta. */
export function useAnswerDialog(view: WatchHitView) {
  const { openModal, closeModal } = useFeedback();
  const person = view.entry.kind === 'person';
  const titles: Record<Answer, string> = {
    confirmed: person ? 'É a pessoa?' : 'É o veículo?',
    dismissed: 'Não é: qual o motivo?',
    unsure: 'Não sei: deixar em análise'
  };
  return (answer: Answer) => openModal({ title: titles[answer], body: <AnswerForm view={view} answer={answer} onDone={closeModal} /> });
}

function AnswerForm({ view, answer, onDone }: { view: WatchHitView; answer: Answer; onDone: () => void }) {
  const { answerHit } = useWatchActions();
  const { toast } = useFeedback();
  const groupNames = useGroupNames(view.entry.notify.groupIds);
  const person = view.entry.kind === 'person';
  const reasons: WatchDismissReason[] = person ? personDismissReasons : (Object.keys(dismissReasons) as WatchDismissReason[]);
  const [reason, setReason] = useState<WatchDismissReason | ''>('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [close, setClose] = useState(false);

  const save = async () => {
    if (answer === 'dismissed' && !reason) { setError('Escolha o motivo.'); return; }
    if (reason === 'other' && note.trim().length < 3) { setError('Em “Outro”, escreva o motivo na observação.'); return; }
    setBusy(true); setError('');
    try {
      const res = await answerHit(view.hit.id, { status: answer, reason: reason || undefined, note: note.trim() || undefined });
      if (res.suggestClose) { setClose(true); return; }
      toast(answer === 'confirmed' ? (person ? 'Confirmado: é a pessoa.' : 'Confirmado: é o veículo.') : answer === 'dismissed' ? 'Alerta descartado.' : 'Alerta deixado em análise.', answer === 'confirmed' ? 'success' : 'info');
      onDone();
    } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); }
    finally { setBusy(false); }
  };

  if (close) return <CloseEntryStep view={view} found={answer === 'confirmed'} onDone={onDone} />;

  return (
    <div className="cf-answer">
      {answer === 'confirmed' && <>
        <p>Ao confirmar, o sistema faz o que o alerta pediu:</p>
        <ul className="cf-steps">{confirmSteps(view, groupNames).map(s => <li key={s}><Icon name="check" size={14} />{s}</li>)}</ul>
      </>}
      {answer === 'dismissed' && (
        <fieldset className="cf-fieldset">
          <legend>Motivo</legend>
          <div className="chips">
            {reasons.map(r => <button key={r} type="button" className={cx('chip', reason === r && 'active')} aria-pressed={reason === r}
              onClick={() => { setReason(r); setError(''); }}>{reasonLabel(r, person)}</button>)}
          </div>
          <p className="field-help">{reason === 'recovered' ? 'Com “já recuperado”, o sistema sugere encerrar o alerta.' : 'O motivo ajuda a calibrar os alertas.'}</p>
        </fieldset>
      )}
      {answer === 'unsure' && <p className="cf-muted">O alerta fica em análise. Você ou outra pessoa pode responder depois.</p>}
      <TextAreaField label={reason === 'other' ? 'Observação' : 'Observação (opcional)'} value={note} maxLength={500} rows={3} onChange={e => setNote(e.target.value)}
        placeholder={answer === 'confirmed' ? 'O que foi visto ou feito' : 'Ex.: a placa era de outro carro'} />
      {error && <p className="cf-error" role="alert"><Icon name="alert" size={14} />{error}</p>}
      <div className="cf-modal-actions">
        <Button onClick={onDone}>Cancelar</Button>
        <Button variant={answer === 'confirmed' ? 'primary' : 'secondary'} icon={answer === 'confirmed' ? 'check' : answer === 'dismissed' ? 'x' : 'help'} onClick={() => void save()} disabled={busy}>
          {busy ? 'Salvando…' : answer === 'confirmed' ? (person ? 'Confirmar: é a pessoa' : 'Confirmar: é o veículo') : answer === 'dismissed' ? 'Descartar alerta' : 'Deixar em análise'}
        </Button>
      </div>
    </div>
  );
}

/** Depois da resposta: encerrar o alerta (veículo recuperado, pessoa localizada). */
function CloseEntryStep({ view, found, onDone }: { view: WatchHitView; found: boolean; onDone: () => void }) {
  const { setStatus } = useWatchActions();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const person = view.entry.kind === 'person';
  const why = person ? 'Pessoa localizada' : 'Veículo já recuperado';

  const closeIt = async () => {
    setBusy(true); setError('');
    try { await setStatus(view.entry.id, 'closed', why); toast(`Alerta ${view.entry.number} encerrado.`, 'success'); onDone(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível encerrar.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="cf-answer">
      <p className="cf-done"><Icon name="checkCircle" size={18} /><strong>Resposta salva.</strong></p>
      <p>{found && person ? 'A pessoa foi encontrada.' : 'O veículo já foi recuperado.'} O alerta {view.entry.number} ainda está ativo e vai continuar avisando.</p>
      {view.canEdit ? <>
        <p className="cf-muted">Encerrar para de avisar{person ? ' e apaga as fotos cadastradas' : ''}. Fica no registro de atividades com o motivo “{why}”.</p>
        {error && <p className="cf-error" role="alert"><Icon name="alert" size={14} />{error}</p>}
        <div className="cf-modal-actions">
          <Button onClick={onDone}>Agora não</Button>
          <Button variant="primary" icon="lock" onClick={() => void closeIt()} disabled={busy}>{busy ? 'Encerrando…' : 'Encerrar o alerta'}</Button>
        </div>
      </> : <>
        <p className="cf-muted">Você não pode encerrar este alerta. Avise quem cadastrou ({view.entry.createdByName}) para encerrar.</p>
        <div className="cf-modal-actions"><Button variant="primary" onClick={onDone}>Entendi</Button></div>
      </>}
    </div>
  );
}
