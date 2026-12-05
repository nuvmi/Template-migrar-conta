// Campo de placas em "chips": Enter, vírgula ou espaço adicionam; colar uma lista separa sozinho; Backspace no vazio tira o último.
import { useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { termKind } from '../../../lib/search';
import { addTerms } from './state';

export interface ChipExtra { key: string; label: string; onRemove: () => void }

export function ChipInput({ id, values, onChange, placeholder, tone = 'primary', extras = [], error, describedBy, label }: {
  id: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  /** "danger" para "Deixar de fora". */
  tone?: 'primary' | 'danger';
  /** Chips que não são placas (grupos de "Deixar de fora"). */
  extras?: ChipExtra[];
  error?: boolean;
  describedBy?: string;
  label: ReactNode;
}) {
  const [text, setText] = useState('');
  const commit = (raw = text) => {
    if (!raw.trim()) return;
    onChange(addTerms(values, raw));
    setText('');
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ' || e.key === ';') {
      if (text.trim()) { e.preventDefault(); commit(); }
      else if (e.key !== 'Enter') e.preventDefault();
    } else if (e.key === 'Backspace' && !text && values.length) {
      onChange(values.slice(0, -1));
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (/[\s,;]/.test(pasted.trim())) { e.preventDefault(); commit(`${text} ${pasted}`); }
  };
  const remove = (v: string) => onChange(values.filter(x => x !== v));

  return (
    <div className={cx('bp-chips', `tone-${tone}`, error && 'has-error')} onClick={e => { if (e.target === e.currentTarget) document.getElementById(id)?.focus(); }}>
      <ul className="bp-chip-list" aria-label={typeof label === 'string' ? label : undefined}>
        {values.map(v => {
          const kind = termKind(v);
          return (
            <li key={v} className={cx('bp-chip', kind === 'fragment' && 'is-fragment', kind === 'invalid' && 'is-invalid')}
              title={kind === 'invalid' ? 'Não é placa nem pedaço de placa' : kind === 'fragment' ? 'Pedaço de placa' : 'Placa inteira'}>
              {kind === 'invalid' && <Icon name="alert" size={12} />}
              <span className="mono">{v}</span>
              <button type="button" aria-label={`Tirar ${v}`} onClick={() => remove(v)}><Icon name="x" size={12} /></button>
            </li>
          );
        })}
        {extras.map(x => (
          <li key={x.key} className="bp-chip is-group">
            <span>{x.label}</span>
            <button type="button" aria-label={`Tirar ${x.label}`} onClick={x.onRemove}><Icon name="x" size={12} /></button>
          </li>
        ))}
      </ul>
      <input id={id} className="bp-chip-input mono" value={text} placeholder={values.length + extras.length ? '' : placeholder} autoComplete="off" spellCheck={false}
        autoCapitalize="characters" aria-invalid={error || undefined} aria-describedby={describedBy}
        onChange={e => setText(e.target.value.toUpperCase())} onKeyDown={onKey} onPaste={onPaste} onBlur={() => commit()} />
    </div>
  );
}
