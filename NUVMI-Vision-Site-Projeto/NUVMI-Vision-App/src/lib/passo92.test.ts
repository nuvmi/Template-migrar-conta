// Passo 9.2: mapa igual ao do VMS antigo (pinos, grupos com a cor do pior estado, /map/cameras pela área visível).
import { beforeEach, describe, expect, it } from 'vitest';
import { createMockApi } from '../api/mock';
import type { MapCamera } from '../api/types';
import { MAP_CONFIG } from '../components/map/config';
import { estadoToStatus, mapCameraToGeo, statusToEstado } from '../components/map/geo';
import { cameraIcon, worstEstado } from '../components/map/markers';

const BRASIL = { north: 6, south: -34, east: -28, west: -74 };

describe('configuração do mapa (seção 3)', () => {
  it('centro do Brasil, zoom 4, uma câmera no 15, escolhida no 16, área com espera de 400 ms e atualização a cada 15 s', () => {
    expect(MAP_CONFIG.defaultCenter).toEqual({ latitude: -14.235004, longitude: -51.92528 });
    expect(MAP_CONFIG.defaultZoom).toBe(4);
    expect(MAP_CONFIG.singleCameraZoom).toBe(15);
    expect(MAP_CONFIG.selectedCameraZoom).toBe(16);
    expect(MAP_CONFIG.fitBoundsMaxZoom).toBe(16);
    expect(MAP_CONFIG.boundsDebounceMs).toBe(400);
    expect(MAP_CONFIG.pollingSeconds).toBe(15);
  });
});

describe('estados e pinos', () => {
  it('os cinco estados vão e voltam sem perder nada', () => {
    for (const s of ['online', 'offline', 'degraded', 'provisioning', 'disabled'] as const) expect(estadoToStatus[statusToEstado[s]]).toBe(s);
  });

  it('o grupo pega o pior estado de dentro', () => {
    expect(worstEstado(['online', 'online'])).toBe('online');
    expect(worstEstado(['online', 'falha'])).toBe('falha');
    expect(worstEstado(['falha', 'offline', 'online'])).toBe('offline');
    expect(worstEstado(['desabilitada', 'provisionando'])).toBe('provisionando');
  });

  it('pino de 28 px com as classes do VMS antigo e a escolhida marcada', () => {
    const geo = mapCameraToGeo({ id: 'x', name: 'Portão <A>', latitude: -16.7, longitude: -49.2, status: 'degraded', record: true });
    const icon = cameraIcon(geo, true);
    expect(icon.options.className).toBe('nuvmi-marker nuvmi-marker--degraded nuvmi-marker--selected');
    expect(icon.options.iconSize).toEqual([28, 28]);
    expect(String(icon.options.html)).toContain('nuvmi-marker__dot');
    expect(String(icon.options.html)).toContain('Portão &lt;A&gt;');
  });
});

describe('GET /map/cameras pela área visível (seção 4)', () => {
  beforeEach(() => localStorage.clear());

  it('o Brasil inteiro traz as câmeras com posição; um recorte pequeno traz menos', async () => {
    const api = createMockApi();
    const all = await api.map.cameras(BRASIL);
    expect(all.length).toBeGreaterThan(5);
    for (const c of all) {
      expect(['online', 'offline', 'degraded', 'provisioning', 'disabled']).toContain(c.status);
      expect(Number.isFinite(c.latitude) && Number.isFinite(c.longitude)).toBe(true);
    }
    const one: MapCamera = all[0];
    const d = 0.0005;
    const small = await api.map.cameras({ north: one.latitude + d, south: one.latitude - d, east: one.longitude + d, west: one.longitude - d });
    expect(small.map(c => c.id)).toContain(one.id);
    expect(small.length).toBeLessThan(all.length);
    expect(await api.map.cameras({ north: 50, south: 40, east: 10, west: 0 })).toHaveLength(0);
  });
});
