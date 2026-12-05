// Componentes de mapa (Passo 9.2: Leaflet, como no VMS antigo). As telas importam só daqui (nunca de leaflet).
// Mapa base: azulejos de VITE_MAP_TILE_URL ou, sem ele (ou se não carregarem), o "Mapa simplificado" desenhado no navegador.
export type { CameraGeo, CameraMapProps, HeatMapProps, LatLng, PinPickerProps, RouteMapProps } from './types';
export { CameraMap, CameraPreview, estadoLabels } from './CameraMap';
export { PinPicker } from './PinPicker';
export { RouteMap } from './RouteMap';
export { HeatMap } from './HeatMap';
export { MAP_CONFIG } from './config';
