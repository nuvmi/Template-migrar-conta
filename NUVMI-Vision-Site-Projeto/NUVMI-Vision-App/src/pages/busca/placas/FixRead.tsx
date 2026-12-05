// Janela "Corrigir leitura" (Passo 7, leituras para corrigir), aberta numa leitura fraca da Busca de placas.
// Sugere as placas possíveis (troca comum de leitura), deixa digitar a certa ou marcar como ilegível. A leitura original fica guardada.
import { useState, type FormEvent } from 'react';
import type { PlateSearchRow } from '../../../api/types';
import { useReportActions } from '../../../api/hooks';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon } from '../../../components/ui';
import { fixProblem, plateCandidates } from '../../../lib/reports';
import { recordingLink } from '../../../lib/search';
import { normalizePlate } from '../../../lib/watchlists';
import { PlateText } from './PlateText';

export function FixRead({ row, cameraLine, onDone }: { row: PlateSearchRow; cameraLine: string; onDone: (value: string) => void }) {
  const actions = useReportActions();
  const { toast, closeModal } = useFeedback();
  const term = row.term && !/[?*]/.test(row.term) ? row.term : null;
  const candidates = [...new Set([...(term && term !== row.plate ? [term] : []), ...plateCandidates(row.plate)])].slice(0, 4);
  const [value, setValue] = useState(candidates[0] ?? row.plate.replace(/\?/g, ''));
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async (raw: string) => {
    setBusy(true);
    try {
      await actions.correctRead(row.id, raw);
      toast(raw === 'illegible' ? `Leitura ${row.plate} marcada como ilegível.` : `Leitura corrigida: ${row.plate} → ${raw}. A original fica guardada.`, 'success');
      onDone(raw);
      closeModal();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Não foi possível corrigir.');
    } finally { setBusy(false); }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const plate = normalizePlate(value);
    const err = plate ? fixProblem(plate) : 'Digite a placa.';
    setProblem(err);
    if (err) { document.getElementById('bp-fix-input')?.focus(); return; }
    void send(plate);
  };

  return (
    <form className="bp-fix" onSubmit={submit} noValidate>
      <div className="bp-fix-read">
        <span className="bp-fix-label">Lido</span>
        <PlateText plate={row.plate} changed={row.changed} />
        <span className="muted small">{row.confidence}% · {cameraLine}</span>
      </div>
      {candidates.length > 0 && (
        <div className="bp-fix-options">
          <span className="bp-fix-label">Placa certa</span>
          <div className="bp-fix-choices" role="radiogroup" aria-label="Sugestões">
            {candidates.map(c => (
              <button key={c} type="button" role="radio" aria-checked={value === c} className={`bp-fix-choice${value === c ? ' active' : ''}`} onClick={() => { setValue(c); setProblem(null); }}>
                <PlateText plate={c} changed={[...c].flatMap((ch, i) => (ch !== row.plate[i] ? [i] : []))} />
                {c === term && <small>placa pedida</small>}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="field">
        <label className="field-label" htmlFor="bp-fix-input">{candidates.length ? 'Ou digite a placa' : 'Placa certa'}</label>
        <input id="bp-fix-input" className="field-control mono" value={value} maxLength={8} autoComplete="off" spellCheck={false} aria-invalid={!!problem || undefined}
          aria-describedby={problem ? 'bp-fix-err' : undefined} onChange={e => { setValue(e.target.value.toUpperCase()); setProblem(null); }} />
        {problem && <p className="bp-error" id="bp-fix-err" role="alert">{problem}</p>}
      </div>
      <p className="bp-fix-note"><Icon name="info" size={14} />A leitura original fica guardada. Se a placa certa estiver numa lista de alerta, o alerta é criado na hora.</p>
      <div className="bp-fix-actions">
        <Button to={recordingLink(row.cameraId, row.at)} variant="ghost" icon="play">Ver a gravação</Button>
        <Button type="button" variant="ghost" icon="eyeoff" disabled={busy} onClick={() => void send('illegible')}>Marcar ilegível</Button>
        <Button type="submit" variant="primary" icon="check" disabled={busy}>{busy ? 'Salvando…' : 'Salvar correção'}</Button>
      </div>
    </form>
  );
}
