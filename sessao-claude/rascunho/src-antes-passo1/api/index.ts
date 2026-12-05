// Escolhe a fonte de dados pela variável VITE_DATA_SOURCE (arquivo .env).
import type { NuvmiApi } from './client';
import { createHttpApi } from './http';
import { createMockApi } from './mock';

function createApi(): NuvmiApi {
  const source = import.meta.env.VITE_DATA_SOURCE || 'mock';
  if (source === 'http') {
    const baseUrl = import.meta.env.VITE_API_URL;
    if (!baseUrl) throw new Error('VITE_API_URL não foi definido. Veja .env.example.');
    return createHttpApi({ baseUrl, realtimeUrl: import.meta.env.VITE_REALTIME_URL || undefined });
  }
  return createMockApi();
}

export const api: NuvmiApi = createApi();
export type { NuvmiApi } from './client';
export { ApiError } from './client';
export * from './types';
