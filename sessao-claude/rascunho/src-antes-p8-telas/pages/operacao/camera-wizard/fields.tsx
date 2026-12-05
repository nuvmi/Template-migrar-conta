// Peças de formulário do cadastro de câmera: chave liga/desliga, número, senha com "olho",
// escolha em cartões e editor de agenda semanal.
import { useEffect, useId, useState, type ReactNode } from 'react';
import type { TimeWindow } from '../../../api/types';
import { Button, Icon, TextField } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { WEEKDAYS } from '../../../lib/cameraSetup';

/** Mensagem de erro do campo (vai no lugar da ajuda). */
export function FieldError({ children }: { children: ReactNode }) {
  return <span className="cw-error"><Icon name="alert" size={14} />{children}</span>;
}

/** Chave liga/desliga com título e explicação. */
export function Switch({ label, description, checked, onChange, disabled, id }: {
  label: ReactNode; description?: ReactNode; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean; id?: string;
}) {
  const auto = useId();
  const inputId = id ?? `sw-${auto}`;
  return (
    <label className={cx('cw-switch', disabled && 'is-disabled')} htmlFor={inputId}>
      <span className="cw-switch-text"><strong>{label}</strong>{description && <small>{description}</small>}</span>
      <input id={inputId} type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
      <span className="cw-switch-track" aria-hidden="true" />
    </label>
  );
}

const sameNumber = (a: number | null, b: number | null) => Object.is(a, b) || (a === null && b === null);

/**
 * Campo numérico que aceita vírgula e valores intermediários ("-", "12,") sem perder o que foi digitado.
 * `blank` é o valor que representa "vazio" (null, 0 ou NaN).
 */
export function NumberField({ value, onValue, blank = null, decimal = false, label, help, full, id, ...rest }: {
  value: number | null; onValue: (value: number) => void; blank?: number | null; decimal?: boolean;
  label: ReactNode; help?: ReactNode; full?: boolean; id: string; placeholder?: string; required?: boolean; disabled?: boolean; readOnly?: boolean; 'aria-invalid'?: boolean;
}) {
  const format = (v: number | null) => (v === null || v === undefined || Number.isNaN(v) || (blank !== null && Object.is(v, blank)) ? '' : String(v).replace('.', ','));
  const parse = (text: string): number | null => (text.trim() === '' ? blank : Number(text.trim().replace(',', '.')));
  const [text, setText] = useState(() => format(value));
  useEffect(() => {
    // Valor mudou por fora (ex.: trocou o caminho de conexão): mostra o novo.
    setText(current => (sameNumber(parse(current), value) ? current : format(value)));
  }, [value]);
  return <TextField {...rest} id={id} label={label} help={help} full={full} value={text} inputMode={decimal ? 'decimal' : 'numeric'} autoComplete="off"
    onChange={e => { const next = e.target.value; setText(next); onValue(parse(next) as number); }} />;
}

/** Senha ou código: nunca vai para o registro da câmera. Mostra "guardada" quando já existe no servidor. */
export function SecretField({ id, label, value, onChange, stored, storedLabel = 'guardada', help, required }: {
  id: string; label: string; value: string; onChange: (value: string) => void; stored: boolean; storedLabel?: string; help?: ReactNode; required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>{label}{required && <> <span className="required">*</span></>}</label>
      <div className="cw-secret">
        <input id={id} className="field-control" type={visible ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)}
          autoComplete="new-password" spellCheck={false} autoCapitalize="off"
          placeholder={stored ? `•••••• (${storedLabel} — deixe em branco para manter)` : ''} />
        <button type="button" className="cw-secret-eye" onClick={() => setVisible(v => !v)} aria-pressed={visible}
          aria-label={visible ? `Ocultar ${label.toLowerCase()}` : `Mostrar ${label.toLowerCase()}`}>
          <Icon name={visible ? 'eyeoff' : 'eye'} size={17} />
        </button>
      </div>
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

/** Escolha única em cartões (caminho de conexão, tipo de câmera, modo de gravação). */
export function ChoiceCards<T extends string>({ name, legend, value, options, onChange, id, columns = 2 }: {
  name: string; legend: ReactNode; value: T; onChange: (value: T) => void; id?: string; columns?: 2 | 3 | 4;
  options: Array<{ value: T; label: string; description?: string; icon?: string }>;
}) {
  return (
    <fieldset className="cw-choices-set" id={id} tabIndex={id ? -1 : undefined}>
      <legend className="field-label">{legend}</legend>
      <div className={cx('cw-choices', `cw-choices-${columns}`)}>
        {options.map(o => (
          <label key={o.value} className={cx('cw-choice', value === o.value && 'active')}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.icon && <span className="cw-choice-icon"><Icon name={o.icon} size={19} /></span>}
            <span className="cw-choice-text"><strong>{o.label}</strong>{o.description && <small>{o.description}</small>}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Agenda semanal: lista de faixas (dias + das/até). */
export function ScheduleEditor({ value, onChange, id, label = 'Agenda' }: { value: TimeWindow[]; onChange: (value: TimeWindow[]) => void; id: string; label?: string }) {
  const set = (index: number, patch: Partial<TimeWindow>) => onChange(value.map((w, i) => (i === index ? { ...w, ...patch } : w)));
  const toggleDay = (index: number, day: number) => {
    const days = value[index].days;
    set(index, { days: days.includes(day) ? days.filter(d => d !== day) : [...days, day].sort() });
  };
  return (
    <div className="cw-schedule" id={id} tabIndex={-1} role="group" aria-label={label}>
      {value.length === 0 && <p className="muted small">Nenhuma faixa. Inclua pelo menos uma.</p>}
      {value.map((w, i) => (
        <div className="cw-window" key={i}>
          <div className="cw-days" role="group" aria-label={`Dias da faixa ${i + 1}`}>
            {WEEKDAYS.map((d, day) => (
              <button key={d} type="button" className={cx('cw-day', w.days.includes(day) && 'active')} aria-pressed={w.days.includes(day)} onClick={() => toggleDay(i, day)}>{d}</button>
            ))}
          </div>
          <div className="cw-window-times">
            <label><span>Das</span><input className="field-control" type="time" value={w.from} onChange={e => set(i, { from: e.target.value })} aria-label={`Início da faixa ${i + 1}`} /></label>
            <label><span>Até</span><input className="field-control" type="time" value={w.to} onChange={e => set(i, { to: e.target.value })} aria-label={`Fim da faixa ${i + 1}`} /></label>
            <button type="button" className="btn btn-ghost btn-sm cw-icon-btn" onClick={() => onChange(value.filter((_, x) => x !== i))} aria-label={`Remover faixa ${i + 1}`}>
              <Icon name="trash" size={16} />
            </button>
          </div>
        </div>
      ))}
      <div className="cw-schedule-actions">
        <Button icon="plus" className="btn-sm" onClick={() => onChange([...value, { days: [1, 2, 3, 4, 5], from: '08:00', to: '18:00' }])}>Adicionar faixa</Button>
        <Button variant="ghost" className="btn-sm" onClick={() => onChange([{ days: [0, 1, 2, 3, 4, 5, 6], from: '00:00', to: '23:59' }])}>Dia todo, todos os dias</Button>
      </div>
    </div>
  );
}
