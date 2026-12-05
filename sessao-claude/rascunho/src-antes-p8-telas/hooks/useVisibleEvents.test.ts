import { describe, expect, it } from 'vitest';
import { seedCollections } from '../api/seed';
import { scopeCameras } from '../lib/visibility';
import { withoutHidden } from './useVisibleEvents';

const { users, cameras, groups, companies, events } = seedCollections;
const user = (id: string) => users.find(u => u.id === id)!;

function hiddenFor(id: string) {
  const seen = new Set(scopeCameras(user(id), cameras, groups, companies).map(c => c.id));
  return new Set(cameras.filter(c => !seen.has(c.id)).map(c => c.id));
}

describe('withoutHidden', () => {
  it('tira ocorrências de câmeras escondidas e mantém as sem câmera', () => {
    const rows = [{ id: 'a', cameraId: 'cam-x' }, { id: 'b', cameraId: 'cam-y' }, { id: 'c', cameraId: '' }, { id: 'd' }];
    expect(withoutHidden(rows, new Set(['cam-x'])).map(r => r.id)).toEqual(['b', 'c', 'd']);
  });

  it('operadores dos exemplos só recebem ocorrências das câmeras que veem', () => {
    for (const id of ['usr-02', 'usr-03']) {
      const hidden = hiddenFor(id);
      expect(hidden.size).toBeGreaterThan(0);
      const seen = withoutHidden(events, hidden);
      expect(seen.every(e => !e.cameraId || !hidden.has(e.cameraId))).toBe(true);
    }
  });

  it('equipe NUVMI vê todas as ocorrências', () => {
    expect(withoutHidden(events, hiddenFor('usr-01'))).toHaveLength(events.length);
  });
});
