// Componentes de mapa (Passo 9.1). As telas importam só daqui (nunca de maplibre-gl).
// Mapa real (MapLibre) quando há estilo configurado e WebGL; senão, o "Mapa simplificado" desenhado no navegador.
// O MapLibre e a folha de estilo dele são carregados só quando o mapa real liga (import dinâmico em Surface.tsx).
export type { CameraGeo, CameraMapProps, HeatMapProps, LatLng, PinPickerProps, RouteMapProps } from './types';
export { CameraMap, estadoLabels } from './CameraMap';
export { PinPicker } from './PinPicker';
export { RouteMap } from './RouteMap';
export { HeatMap } from './HeatMap';
