// Filtros e buscas ficam no endereço (?q=…&status=…), como na demonstração.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';

/** Lê um parâmetro do endereço. */
export function useQueryParam(key: string, fallback = '') {
  const [params] = useSearchParams();
  return params.get(key) ?? fallback;
}

/** Altera vários parâmetros de uma vez. Valor vazio, null ou undefined remove o parâmetro. */
export function useSetQuery() {
  const [, setParams] = useSearchParams();
  return useCallback((values: Record<string, string | number | null | undefined>) => {
    setParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(values)) {
        if (v === null || v === undefined || v === '') next.delete(k); else next.set(k, String(v));
      }
      return next;
    }, { replace: true });
  }, [setParams]);
}

/**
 * Campo de busca ligado ao endereço, com espera de 240 ms (como na demonstração).
 * Uso: const [text, setText] = useDebouncedQuery('q');  <input value={text} onChange={e => setText(e.target.value)} />
 */
export function useDebouncedQuery(key: string, delay = 240): [string, (value: string) => void] {
  const current = useQueryParam(key);
  const setQuery = useSetQuery();
  const [text, setText] = useState(current);
  const timer = useRef<number | undefined>(undefined);
  const typing = useRef(false);
  useEffect(() => { if (!typing.current) setText(current); }, [current]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const update = useCallback((value: string) => {
    typing.current = true;
    setText(value);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { typing.current = false; setQuery({ [key]: value }); }, delay);
  }, [delay, key, setQuery]);
  return [text, update];
}

export function useIsMobile(breakpoint = 767) {
  const query = `(max-width: ${breakpoint}px)`;
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setMobile(media.matches);
    onChange();
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [query]);
  return !!mobile;
}
