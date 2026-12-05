import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMockApi } from './mock';
import { createHttpApi, ENDPOINTS } from './http';
import { seedCollections } from './seed';
import { filterRows, initials, stats, validateEmail } from '../lib/core';

describe('dados de exemplo (mock)', () => {
  beforeEach(() => localStorage.clear());

  it('começa com os dados da demonstração e sessão aberta', async () => {
    const api = createMockApi();
    expect(api.mode).toBe('mock');
    expect(await api.list('cameras')).toHaveLength(seedCollections.cameras.length);
    expect(await api.auth.session()).not.toBeNull();
  });

  it('cria, altera e remove registros e salva no navegador', async () => {
    const api = createMockApi();
    const base = seedCollections.cameras[0];
    const created = await api.create('cameras', { ...base, id: undefined, name: 'Câmera teste' });
    expect(created.id).toMatch(/^cam-/);
    await api.update('cameras', created.id, { name: 'Câmera renomeada' });
    expect((await createMockApi().get('cameras', created.id))?.name).toBe('Câmera renomeada');
    await api.remove('cameras', created.id);
    expect(await api.get('cameras', created.id)).toBeNull();
  });

  it('avisa evento novo pelo canal em tempo real', async () => {
    const api = createMockApi();
    const listener = vi.fn();
    const stop = api.subscribe(listener);
    await api.create('events', { ...seedCollections.events[0], id: undefined });
    stop();
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ type: 'event.created' }));
  });

  it('vídeo ao vivo usa a cena ilustrativa', async () => {
    const api = createMockApi();
    const source = await api.video.live(seedCollections.cameras[0].id, 'sub');
    expect(['demo', 'unavailable']).toContain(source.kind);
  });

  it('resumo do topo conta as ocorrências em aberto', async () => {
    const api = createMockApi();
    const open = seedCollections.events.filter(x => x.status !== 'resolved').length;
    expect(await api.eventSummary()).toEqual({ open, hasNew: seedCollections.events.some(x => x.status === 'new') });
  });

  it('volta ao estado inicial', async () => {
    const api = createMockApi();
    await api.remove('cameras', seedCollections.cameras[0].id);
    await api.resetDemo?.();
    expect(await api.list('cameras')).toHaveLength(seedCollections.cameras.length);
  });
});

describe('servidor real (http)', () => {
  const fetchMock = vi.fn();
  const reply = (body: unknown, status = 200) =>
    new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  beforeEach(() => { sessionStorage.clear(); fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => vi.unstubAllGlobals());

  it('faz login, guarda o token e envia nas chamadas seguintes', async () => {
    const api = createHttpApi({ baseUrl: 'https://api.exemplo.test/v1/' });
    fetchMock.mockResolvedValueOnce(reply({ token: 'abc', user: { name: 'Carlos Mendes', email: 'carlos@exemplo.test', role: 'admin' } }));
    await api.auth.login('carlos@exemplo.test', 'senha');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.exemplo.test/v1' + ENDPOINTS.login);

    fetchMock.mockResolvedValueOnce(reply([{ id: 'cam-1', name: 'Entrada' }]));
    const cameras = await api.list('cameras');
    expect(cameras[0].id).toBe('cam-1');
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe('https://api.exemplo.test/v1/cameras');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer abc');
  });

  it('avisa a sessão expirada quando o servidor responde 401', async () => {
    const api = createHttpApi({ baseUrl: 'https://api.exemplo.test' });
    const expired = vi.fn();
    window.addEventListener('nuvmi:session-expired', expired);
    fetchMock.mockResolvedValueOnce(reply({ message: 'expirada' }, 401));
    await expect(api.list('cameras')).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalled();
    window.removeEventListener('nuvmi:session-expired', expired);
  });

  it('resumo do topo é um pedido pequeno e separado', async () => {
    const api = createHttpApi({ baseUrl: 'https://api.exemplo.test' });
    fetchMock.mockResolvedValueOnce(reply({ open: 3, hasNew: true }));
    expect(await api.eventSummary()).toEqual({ open: 3, hasNew: true });
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.exemplo.test' + ENDPOINTS.eventSummary);
  });

  it('get devolve null quando o registro não existe', async () => {
    const api = createHttpApi({ baseUrl: 'https://api.exemplo.test' });
    fetchMock.mockResolvedValueOnce(reply({}, 404));
    expect(await api.get('cameras', 'nao-existe')).toBeNull();
  });

  it('vídeo: repassa o token ao player e trata falha como indisponível', async () => {
    sessionStorage.setItem('nuvmi-vision-token', 'tok');
    const api = createHttpApi({ baseUrl: 'https://api.exemplo.test' });
    fetchMock.mockResolvedValueOnce(reply({ kind: 'webrtc', url: 'https://media.exemplo.test/whep/cam-1' }));
    const live = await api.video.live('cam-1', 'main');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.exemplo.test/cameras/cam-1/stream?quality=main');
    expect(live).toMatchObject({ kind: 'webrtc', headers: { Authorization: 'Bearer tok' } });

    fetchMock.mockResolvedValueOnce(reply({}, 500));
    expect((await api.video.playback('cam-1', '2026-12-01T10:00:00Z')).kind).toBe('unavailable');
  });
});

describe('funções puras', () => {
  it('filtra sem diferenciar acentos e maiúsculas', () => {
    const rows = [{ name: 'Recepção' }, { name: 'Estoque' }];
    expect(filterRows(rows, 'recepcao', ['name'])).toEqual([{ name: 'Recepção' }]);
  });
  it('valida e-mail e iniciais', () => {
    expect(validateEmail('carlos@exemplo.test')).toBe(true);
    expect(validateEmail('carlos@')).toBe(false);
    expect(initials('Carlos Mendes')).toBe('CM');
  });
  it('calcula disponibilidade das câmeras', () => {
    const s = stats(seedCollections.cameras, seedCollections.events);
    expect(s.total).toBe(seedCollections.cameras.length);
    expect(s.availability).toBeGreaterThanOrEqual(0);
    expect(s.availability).toBeLessThanOrEqual(100);
  });
});
