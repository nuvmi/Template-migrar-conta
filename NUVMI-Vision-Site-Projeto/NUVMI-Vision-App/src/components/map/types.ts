// Contrato dos mapas (Passo 9.1). As telas usam só estes tipos e os componentes de ./index.
import type { ReactNode } from 'react';
import type { GeoAddress } from '../../api/types';

export interface LatLng { lat: number; lng: number }

/** Câmera no mapa. Só entram câmeras que a pessoa pode ver (a lista vem de useVisibleCameras). */
export interface CameraGeo {
  id: string;
  nome: string;
  /** Estado no mapa: falha = com erro (degraded); provisionando = sendo instalada; desabilitada = desligada. */
  estado: 'online' | 'offline' | 'falha' | 'provisionando' | 'desabilitada';
  lat: number;
  lng: number;
  direcaoGraus?: number | null;
  /** Abertura do cone (padrão 60°). */
  campoVisaoGraus?: number;
  pontoNome?: string;
  empresaNome?: string;
  previaUrl?: string;
}

/** Mapa de câmeras: /mapa, mapinha da Organização, camada da Saúde, "Mesmos pontos". */
export interface CameraMapProps {
  cameras: CameraGeo[];
  height?: number | string;
  /** Sem controles extras; crédito do mapa compacto (botão "i"), mas sempre presente. */
  compact?: boolean;
  /** Juntar câmeras próximas em grupos (markercluster) que se abrem com zoom e, no zoom máximo, em leque. */
  cluster?: boolean;
  /** Área visível depois que o mapa para de mexer (400 ms), para pedir só as câmeras dessa área. */
  onBoundsChange?: (bounds: import('../../api/types').MapBounds) => void;
  /** Enquadrar todas de novo ("Ver todas"). */
  refitNonce?: number;
  /** Câmeras para enquadrar (padrão: as do mapa). Útil quando os pinos vêm só da área visível. */
  fitTo?: LatLng[];
  layoutVersion?: unknown;
  showCones?: boolean;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** Janelinha ao clicar: prévia, Ao vivo, Gravações e Detalhes. */
  popup?: boolean;
  /** Rótulo acessível do mapa. */
  label?: string;
  /** Conteúdo extra por cima (legenda). */
  children?: ReactNode;
}

/** Escolher a posição: arrastar o pino e o cone da direção. O endereço é pedido só quando o pino é solto. */
export interface PinPickerProps {
  value: LatLng | null;
  heading: number | null;
  fov?: number;
  onChange: (value: LatLng) => void;
  onHeadingChange?: (deg: number) => void;
  /** Chamado depois de soltar o pino, com o endereço achado pela posição. */
  onAddressFound?: (address: GeoAddress) => void;
  /** Outras câmeras do ponto, em cinza, para referência. */
  others?: CameraGeo[];
  height?: number;
  disabled?: boolean;
  label?: string;
}

/** Possível clone e "Por onde passou": lugares numerados, linha entre eles e distância. */
export interface RouteMapProps {
  points: Array<LatLng & { label: string; time?: string }>;
  showDistance?: boolean;
  height?: number;
  compact?: boolean;
}

/** Mapa de calor: círculos ou mancha pelo número de passagens. */
export interface HeatMapProps {
  points: Array<LatLng & { weight: number; label?: string; id?: string }>;
  mode?: 'circles' | 'blur';
  height?: number;
  onSelect?: (id: string) => void;
}
