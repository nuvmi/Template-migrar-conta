// Filtros: busca única com sugestões (pessoa, objeto, IP), período rápido, empresa e categorias.
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { AuditCategory, AuditEntry } from '../../../api/types';
import { Button, Icon } from '../../../components/ui';
import { useDebouncedQuery, useIsMobile, useSetQuery } from '../../../hooks/useQueryParams';
import { auditCategories, auditSuggestions, periodPresets } from '../../../lib/audit';
import { cx } from '../../../lib/core';
import { brDate } from '../../../lib/dates';
import { clearFilters, hasFilters, type AuditUrlState } from './filters';

type Suggestion = ReturnType<typeof auditSuggestions>[number];
const kindLabel: Record<Suggestion['kind'], string> = { person: 'Pessoa', object: 'Objeto', ip: 'Endereço IP' };
const kindIcon: Record<Suggestion['kind'], string> = { person: 'user', object: 'box', ip: 'wifi' };

function SearchBox({ entries }: { entries: AuditEntry[] }) {
  const [text, setText] = useDebouncedQuery('q');
  const setQuery = useSetQuery();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const listId = useId();
  const suggestions = useMemo(() => auditSuggestions(entries, text, 8), [entries, text]);
  const show = open && suggestions.length > 0;

  // A busca grava no endereço com espera; a escolha espera essa gravação terminar e usa o setQuery mais novo.
  const typedAt = useRef(0);
  const latest = useRef(setQuery);
  useEffect(() => { latest.current = setQuery; }, [setQuery]);
  const pick = (s: Suggestion) => {
    setOpen(false);
    const wait = Math.max(0, 300 - (Date.now() - typedAt.current));
    window.setTimeout(() => latest.current({ q: '', ...(s.kind === 'person' ? { pessoa: s.id } : s.kind === 'object' ? { objeto: s.id } : { ip: s.id }) }), wait);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!show) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => (c + 1) % suggestions.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => (c - 1 + suggestions.length) % suggestions.length); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(suggestions[Math.min(cursor, suggestions.length - 1)]); }
    else if (e.key === 'Escape') setOpen(false);
  };

  return (
    <div className="sv-search">
      <label className="search-field">
        <Icon name="search" size={18} />
        <span className="sr-only">Buscar no registro</span>
        <input type="search" autoComplete="off" value={text} placeholder="Buscar pessoa, câmera, regra, IP ou frase"
          role="combobox" aria-expanded={show} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={show ? `${listId}-${cursor}` : undefined}
          onChange={e => { typedAt.current = Date.now(); setText(e.target.value); setOpen(true); setCursor(0); }}
          onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 150)} onKeyDown={onKey} />
      </label>
      {show && (
        <ul className="sv-suggest" id={listId} role="listbox" aria-label="Sugestões">
          {suggestions.map((s, i) => (
            <li key={s.kind + s.id} id={`${listId}-${i}`} role="option" aria-selected={i === cursor}
              className={cx(i === cursor && 'active')} onMouseDown={e => { e.preventDefault(); pick(s); }} onMouseEnter={() => setCursor(i)}>
              <Icon name={kindIcon[s.kind]} size={16} />
              <span className="sv-suggest-text"><strong>{s.label}</strong><small>{kindLabel[s.kind]} · {s.hint}</small></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface FilterChip { key: string; label: string; icon: string }

export function FilterBar({ state, entries, chips, companies, showCompany, categories }: {
  state: AuditUrlState; entries: AuditEntry[]; chips: FilterChip[];
  companies: Array<{ id: string; name: string }>; showCompany: boolean; categories: typeof auditCategories;
}) {
  const mobile = useIsMobile();
  const setQuery = useSetQuery();
  const toggle = (cat: AuditCategory) => {
    const next = state.categories.includes(cat) ? state.categories.filter(c => c !== cat) : [...state.categories, cat];
    setQuery({ cat: next.join(',') });
  };
  const periodText = state.period === 'custom' ? `${brDate(state.from)} a ${brDate(state.to)}` : periodPresets.find(p => p.id === state.period)?.label;

  const options = (
    <div className="sv-filter-options">
      <div className="sv-filter-row">
        <div className="sv-field-group" role="group" aria-label="Período">
          <span className="sv-mini-label">Período</span>
          <div className="segmented sv-period">
            {periodPresets.map(p => (
              <button key={p.id} type="button" className={cx(state.period === p.id && 'active')} aria-pressed={state.period === p.id}
                onClick={() => setQuery(p.id === 'custom' ? { periodo: 'custom', de: state.from, ate: state.to } : { periodo: p.id === '7d' ? '' : p.id, de: '', ate: '' })}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        {state.period === 'custom' && (
          <div className="sv-dates">
            <label className="sv-date"><span className="sv-mini-label">De</span>
              <input type="date" className="field-control" value={state.from} max={state.to} onChange={e => setQuery({ de: e.target.value })} />
            </label>
            <label className="sv-date"><span className="sv-mini-label">Até</span>
              <input type="date" className="field-control" value={state.to} min={state.from} onChange={e => setQuery({ ate: e.target.value })} />
            </label>
          </div>
        )}
        {showCompany && (
          <label className="sv-date sv-company"><span className="sv-mini-label">Empresa</span>
            <select className="field-control" value={state.company} onChange={e => setQuery({ empresa: e.target.value })}>
              <option value="">Todas as empresas</option>
              {companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="sv-cats" role="group" aria-label="Categorias">
        {categories.map(c => {
          const on = state.categories.includes(c.id);
          return (
            <button key={c.id} type="button" className={cx('sv-cat', on && 'active')} aria-pressed={on} onClick={() => toggle(c.id)}>
              <Icon name={on ? 'check' : c.icon} size={15} />{c.label}
            </button>
          );
        })}
      </div>
    </div>
  );

  const summary = [periodText, state.company && companies.find(c => c.id === state.company)?.name, state.categories.length && `${state.categories.length} ${state.categories.length === 1 ? 'categoria' : 'categorias'}`].filter(Boolean).join(' · ');

  return (
    <div className="sv-filters">
      <SearchBox entries={entries} />
      {mobile ? (
        <details className="sv-disclosure" open={state.categories.length || state.period === 'custom' ? true : undefined}>
          <summary><span><Icon name="filter" size={17} />Filtros · {summary}</span><Icon name="chevron" size={17} /></summary>
          {options}
        </details>
      ) : options}
      {(chips.length > 0 || hasFilters(state)) && (
        <div className="sv-chips">
          {chips.map(c => (
            <span key={c.key} className="sv-chip">
              <Icon name={c.icon} size={14} /><span>{c.label}</span>
              <button type="button" aria-label={`Tirar o filtro ${c.label}`} onClick={() => setQuery({ [c.key]: '' })}><Icon name="x" size={13} /></button>
            </span>
          ))}
          {hasFilters(state) && <Button variant="ghost" className="btn-sm" icon="x" onClick={() => setQuery(clearFilters)}>Limpar filtros</Button>}
        </div>
      )}
    </div>
  );
}
