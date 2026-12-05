// Pílula com menu (Período, Mostrar, Ordem, troca de pílula do "Entendi assim"). Fecha com clique fora ou Esc.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../../../components/ui';

export function PillMenu({ label, value, children, className, auto, ariaLabel, alignRight }: {
  label?: ReactNode;
  value: ReactNode;
  /** Conteúdo do menu; recebe a função para fechar. */
  children: (close: () => void) => ReactNode;
  className?: string;
  /** Marquinha "pelo texto". */
  auto?: boolean;
  ariaLabel?: string;
  alignRight?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const close = () => { setOpen(false); btn.current?.focus(); };
  return (
    <div className={`bu-pop-wrap${className ? ` ${className}` : ''}`} ref={wrap}>
      <button ref={btn} type="button" className={`bu-pill${open ? ' open' : ''}`} aria-expanded={open} aria-controls={id} aria-label={ariaLabel} onClick={() => setOpen(o => !o)}>
        {label && <span className="bu-pill-label">{label}:</span>}
        <strong>{value}</strong>
        {auto && <span className="bu-auto">pelo texto</span>}
        <Icon name="chevron" size={13} />
      </button>
      {open && <div id={id} className={`bu-pop${alignRight ? ' right' : ''}`} role="dialog" aria-label={typeof label === 'string' ? label : ariaLabel}>{children(close)}</div>}
    </div>
  );
}

/** Opção de um menu com marca de escolhida. */
export function MenuOption({ selected, onClick, children, hint }: { selected?: boolean; onClick: () => void; children: ReactNode; hint?: ReactNode }) {
  return (
    <button type="button" className={`bu-opt${selected ? ' on' : ''}`} role="menuitemradio" aria-checked={!!selected} onClick={onClick}>
      <span className="bu-opt-mark" aria-hidden>{selected && <Icon name="check" size={14} />}</span>
      <span className="bu-opt-text">{children}{hint && <small>{hint}</small>}</span>
    </button>
  );
}
