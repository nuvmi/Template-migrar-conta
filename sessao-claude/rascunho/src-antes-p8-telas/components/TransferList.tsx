// Lista de transferência: duas colunas ("Disponíveis" e "No grupo"), cada uma com busca, contagem,
// botão por item e botão para mover todos os itens mostrados. Componente controlado (items/selected/onChange).
// Classes CSS com prefixo tl- (src/styles/grupos.css).
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { filterRows } from '../lib/core';
import { Icon } from './ui';

export interface TransferItem {
  id: string;
  title: string;
  /** Linha de apoio (e-mail, unidade, status…). */
  subtitle?: string;
  /** Marca à direita do título (ex.: Badge). Não entra na busca. */
  badge?: ReactNode;
  /** Texto extra só para a busca. */
  keywords?: string;
}

export interface TransferListProps {
  items: TransferItem[];
  selected: string[];
  onChange: (selected: string[]) => void;
  /** Nome no plural, usado nos rótulos ("usuários", "câmeras"). */
  noun: string;
  availableLabel?: string;
  selectedLabel?: string;
  /** Nome do campo de busca da primeira coluna (para a validação focar a lista). */
  name?: string;
  emptyAvailable?: string;
  emptySelected?: string;
  disabled?: boolean;
}

type Side = 'available' | 'selected';

const number = new Intl.NumberFormat('pt-BR');

export function TransferList({
  items, selected, onChange, noun, availableLabel = 'Disponíveis', selectedLabel = 'No grupo', name,
  emptyAvailable, emptySelected, disabled
}: TransferListProps) {
  const uid = useId();
  const root = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<{ side: Side; index: number } | null>(null);
  const [query, setQuery] = useState<Record<Side, string>>({ available: '', selected: '' });
  const [announce, setAnnounce] = useState('');

  const chosen = useMemo(() => new Set(selected), [selected]);
  const columns = useMemo(() => {
    const available = items.filter(i => !chosen.has(i.id));
    const inGroup = items.filter(i => chosen.has(i.id));
    const fields: Array<keyof TransferItem> = ['title', 'subtitle', 'keywords'];
    return {
      available: { all: available, shown: filterRows(available, query.available, fields) },
      selected: { all: inGroup, shown: filterRows(inGroup, query.selected, fields) }
    };
  }, [items, chosen, query]);

  // Depois de mover um item, o foco vai para o item seguinte da mesma coluna (ou para a busca, se ela esvaziar).
  useLayoutEffect(() => {
    const target = pendingFocus.current;
    if (!target || !root.current) return;
    pendingFocus.current = null;
    const column = root.current.querySelector<HTMLElement>(`[data-tl-side="${target.side}"]`);
    const buttons = column ? Array.from(column.querySelectorAll<HTMLButtonElement>('.tl-item-button')) : [];
    const next = buttons[Math.min(target.index, buttons.length - 1)];
    (next ?? column?.querySelector<HTMLInputElement>('input[type="search"]'))?.focus();
  });

  function move(ids: string[], to: Side, focus?: { side: Side; index: number }) {
    if (!ids.length || disabled) return;
    const moving = new Set(ids);
    // Mantém a ordem original dos itens.
    const next = to === 'selected'
      ? items.filter(i => chosen.has(i.id) || moving.has(i.id)).map(i => i.id)
      : selected.filter(id => !moving.has(id));
    if (focus) pendingFocus.current = focus;
    onChange(next);
    const first = items.find(i => i.id === ids[0])?.title ?? '';
    const verb = to === 'selected' ? 'incluído' : 'removido';
    setAnnounce(ids.length === 1 ? `${first} ${verb}.` : `${number.format(ids.length)} ${noun} ${verb}s.`);
  }

  const column = (side: Side) => {
    const isAvailable = side === 'available';
    const label = isAvailable ? availableLabel : selectedLabel;
    const { all, shown } = columns[side];
    const q = query[side];
    const headingId = `${uid}-${side}-title`;
    const searchId = `${uid}-${side}-search`;
    const empty = q
      ? `Nenhum resultado para “${q}”.`
      : isAvailable ? (emptyAvailable ?? `Todos os ${noun} já estão incluídos.`) : (emptySelected ?? `Nenhum item incluído ainda.`);
    return (
      <section className={`tl-column tl-${side}`} data-tl-side={side} aria-labelledby={headingId}>
        <header className="tl-head">
          <h3 id={headingId} className="tl-title">{label}</h3>
          <span className="tl-count" aria-live="polite">
            {q ? `${number.format(shown.length)} de ${number.format(all.length)}` : number.format(all.length)}
          </span>
        </header>
        <label className="search-field tl-search" htmlFor={searchId}>
          <Icon name="search" size={16} />
          <span className="ad-visually-hidden">Buscar {noun} em {label}</span>
          <input id={searchId} type="search" autoComplete="off" name={isAvailable ? name : undefined} value={q}
            placeholder={`Buscar ${noun}`} onChange={e => setQuery(s => ({ ...s, [side]: e.target.value }))} />
        </label>
        <ul className="tl-list" aria-label={`${label}: ${noun}`}>
          {shown.map((item, index) => (
            <li key={item.id} className="tl-item">
              <span className="tl-item-text">
                <span className="tl-item-title"><strong>{item.title}</strong>{item.badge}</span>
                {item.subtitle && <small>{item.subtitle}</small>}
              </span>
              <button type="button" disabled={disabled}
                className={`icon-button tl-item-button ${isAvailable ? 'tl-add' : 'tl-remove'}`}
                aria-label={`${isAvailable ? 'Incluir' : 'Remover'} ${item.title}`} title={isAvailable ? 'Incluir' : 'Remover'}
                onClick={() => move([item.id], isAvailable ? 'selected' : 'available', { side, index })}>
                <Icon name={isAvailable ? 'plus' : 'x'} size={16} />
              </button>
            </li>
          ))}
          {!shown.length && <li className="tl-empty">{empty}</li>}
        </ul>
        <button type="button" className="btn btn-ghost btn-sm tl-bulk" disabled={disabled || !shown.length}
          onClick={() => move(shown.map(i => i.id), isAvailable ? 'selected' : 'available', { side, index: 0 })}>
          <Icon name={isAvailable ? 'plus' : 'x'} size={14} />
          {isAvailable ? 'Incluir todos os mostrados' : 'Remover todos os mostrados'}{shown.length ? ` (${number.format(shown.length)})` : ''}
        </button>
      </section>
    );
  };

  return (
    <div className="tl" ref={root}>
      {column('available')}
      {column('selected')}
      <p className="ad-visually-hidden" role="status" aria-live="polite">{announce}</p>
    </div>
  );
}
