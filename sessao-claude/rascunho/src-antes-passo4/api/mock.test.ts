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

import { createMockApi } from './mock';

describe('credenciais de câmera (demonstração)', () => {
  it('senha só entra; a lista nunca a devolve; "Mostrar" fica no histórico', async () => {
    localStorage.clear();
    const api = createMockApi();
    await api.cameras.saveSecrets('cam-01', { password: 'segredo-de-teste-123' });
    const cams = await api.list('cameras');
    expect(JSON.stringify(cams)).not.toContain('segredo-de-teste-123');
    expect(await api.exportDemo!()).not.toContain('segredo-de-teste-123');
    const shown = await api.cameras.revealSecrets('cam-01');
    expect(shown.password).toBe('segredo-de-teste-123');
    const audit = await api.list('audit');
    expect(audit[0]).toMatchObject({ action: 'camera.credentials.view', targetId: 'cam-01' });
  });
  it('rascunho não recebe servidor; ao ativar, o sistema escolhe; alterações ficam no histórico', async () => {
    localStorage.clear();
    const api = createMockApi();
    const base = (await api.get('cameras', 'cam-01'))!;
    const { id: _id, ...rest } = base;
    const draft = await api.create('cameras', { ...rest, name: 'Nova', status: 'draft', videoServer: null });
    expect(draft.videoServer).toBeNull();
    const active = await api.update('cameras', draft.id, { status: 'online', retention: 60 });
    expect(active.videoServer?.id).toBe('srv-go-02');
    await api.update('cameras', draft.id, { name: 'Nova portaria' });
    const audit = (await api.list('audit')).filter(a => a.targetId === draft.id).map(a => a.action);
    expect(audit).toEqual(['camera.update', 'camera.activate', 'camera.create']);
  });
});
