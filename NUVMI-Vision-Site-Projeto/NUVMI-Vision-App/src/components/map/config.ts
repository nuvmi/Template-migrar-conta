// Configuração dos mapas (Passo 9.2: Leaflet, como no VMS antigo). O mapa base vem de variáveis do build:
//   VITE_MAP_TILE_URL       endereço dos azulejos XYZ, ex.: https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png (só para teste)
//   VITE_MAP_TILE_URL_DARK  azulejos do tema escuro (opcional; sem ela, usa o claro)
//   VITE_MAP_KEY            chave do provedor; entra no lugar de "{key}" no endereço (opcional)
//   VITE_MAP_ATTRIBUTION    crédito do mapa (padrão: © colaboradores do OpenStreetMap)
// Sem endereço, ou com "{key}" e sem chave, ou se os azulejos não carregarem, fica o "Mapa simplificado",
// desenhado no navegador (nenhum pedido a provedor de mapa).

/** Mesma configuração do VMS antigo (zoom do Leaflet: azulejos de 256 px). */
export const MAP_CONFIG = {
  defaultCenter: { latitude: -14.235004, longitude: -51.92528 }, // centro do Brasil
  defaultZoom: 4,
  singleCameraZoom: 15,
  selectedCameraZoom: 16,
  fitBoundsMaxZoom: 16,
  boundsDebounceMs: 400,
  pollingSeconds: 15
} as const;

export type MapSettings = typeof MAP_CONFIG;

export const MIN_ZOOM = 3;
export const MAX_ZOOM = 19;

export interface TileConfig {
  url: string;
  /** Identifica o mapa base (troca de tema ou de endereço remonta a camada). */
  key: string;
  attribution: string;
}

const env = import.meta.env as Record<string, string | undefined>;
export const OSM_CREDIT = '© colaboradores do OpenStreetMap';

export function tileConfig(theme: 'light' | 'dark'): TileConfig | null {
  const light = (env.VITE_MAP_TILE_URL || '').trim();
  const dark = (env.VITE_MAP_TILE_URL_DARK || '').trim();
  const key = (env.VITE_MAP_KEY || '').trim();
  const raw = theme === 'dark' && dark ? dark : light;
  if (!raw) return null;
  if (raw.includes('{key}') && !key) return null;
  const url = raw.split('{key}').join(encodeURIComponent(key));
  const custom = (env.VITE_MAP_ATTRIBUTION || '').trim();
  return { url, key: `${theme}|${raw}`, attribution: custom || OSM_CREDIT };
}

/** Sem nenhum azulejo carregado nesse tempo, volta ao mapa simplificado. */
export const TILE_TIMEOUT_MS = 8000;
