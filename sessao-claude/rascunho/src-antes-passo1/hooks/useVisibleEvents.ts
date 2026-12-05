// Ocorrências que quem está logado pode ver: some o que vem de câmera escondida dela (grupo privado ou outra unidade).
// Ocorrências sem câmera continuam aparecendo. Use no lugar de useCollection('events') nas telas de operação.
import { useMemo } from 'react';
import { useCollection } from '../api/hooks';
import type { VmsEvent } from '../api/types';
import { useVisibleCameras } from './useVisibleCameras';

/** Ids das câmeras que existem mas a pessoa não pode ver. */
export function useHiddenCameraIds() {
  const all = useCollection('cameras');
  const visible = useVisibleCameras();
  return useMemo(() => {
    const ids = new Set(visible.data.map(c => c.id));
    return new Set(all.data.filter(c => !ids.has(c.id)).map(c => c.id));
  }, [all.data, visible.data]);
}

/** Tira da lista os registros ligados a câmeras escondidas (ocorrências, perímetros…). */
export function withoutHidden<T extends { cameraId?: string | null }>(rows: T[], hidden: Set<string>): T[] {
  return hidden.size ? rows.filter(row => !row.cameraId || !hidden.has(row.cameraId)) : rows;
}

export function useVisibleEvents() {
  const events = useCollection('events');
  const hidden = useHiddenCameraIds();
  const data = useMemo<VmsEvent[]>(() => withoutHidden(events.data, hidden), [events.data, hidden]);
  return { ...events, data };
}
