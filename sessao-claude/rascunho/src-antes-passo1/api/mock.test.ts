import { describe, expect, it } from 'vitest';
import { normalizeRecords } from './mock';

describe('normalizeRecords (dados salvos de versões antigas)', () => {
  const seed = [{ id: 'a', name: 'A', tags: ['x'], active: true, housing: null as null | { n: number }, extra: { on: true } }];
  it('completa campos novos sem apagar o que já existia', () => {
    const [r] = normalizeRecords([{ id: 'a', name: 'Editado' }], seed);
    expect(r).toEqual({ id: 'a', name: 'Editado', tags: ['x'], active: true, housing: null, extra: { on: true } });
  });
  it('registro criado pela pessoa ganha valores vazios do mesmo tipo', () => {
    const [r] = normalizeRecords([{ id: 'novo', name: 'Meu' }], seed);
    expect(r).toMatchObject({ id: 'novo', name: 'Meu', tags: [], active: false, housing: null });
  });
});
