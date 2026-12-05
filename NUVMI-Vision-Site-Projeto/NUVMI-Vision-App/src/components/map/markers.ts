// Pino e grupo de câmeras, com as mesmas classes e a mesma lógica do VMS antigo:
// pino = L.divIcon de 28 × 28 px (nuvmi-marker nuvmi-marker--<estado>, --selected), grupo = nuvmi-cluster com a cor do pior estado.
// As cores seguem as do NUVMI novo (mapa.css).
import L from 'leaflet';
import { iconPaths } from '../icon-paths';
import { estadoToStatus } from './geo';
import type { CameraGeo } from './types';

export const estadoLabels: Record<CameraGeo['estado'], string> = {
  online: 'Online', offline: 'Offline', falha: 'Com falha', provisionando: 'Provisionando', desabilitada: 'Desabilitada'
};

const esc = (s: string) => s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));

export const CAMERA_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${iconPaths.camera}</svg>`;

/** Texto lido pelo leitor de tela no pino. */
export const cameraText = (c: CameraGeo) => `${c.nome} · ${estadoLabels[c.estado]}${c.pontoNome ? ` · ${c.pontoNome}` : ''}`;

export function cameraIcon(c: CameraGeo, selected: boolean) {
  return L.divIcon({
    className: `nuvmi-marker nuvmi-marker--${estadoToStatus[c.estado]}${selected ? ' nuvmi-marker--selected' : ''}`,
    html: `<span class="nuvmi-marker__dot" aria-hidden="true">${CAMERA_SVG}</span><span class="sr-only">${esc(cameraText(c))}</span>`,
    iconSize: [28, 28], iconAnchor: [14, 14]
  });
}

/** Ordem do pior para o melhor: o grupo pega a cor do pior estado dentro dele. */
const WORST: CameraGeo['estado'][] = ['offline', 'falha', 'provisionando', 'desabilitada', 'online'];
export const worstEstado = (list: CameraGeo['estado'][]) => WORST.find(e => list.includes(e)) ?? 'online';

/** Marcador com a câmera junto (para o grupo saber os estados de dentro). */
export type CameraMarker = L.Marker & { camera?: CameraGeo };

export function clusterIcon(cluster: L.MarkerCluster) {
  const children = cluster.getAllChildMarkers() as CameraMarker[];
  const estados = children.map(m => m.camera?.estado ?? 'offline');
  const worst = worstEstado(estados);
  const n = cluster.getChildCount();
  const off = estados.filter(e => e !== 'online').length;
  const text = `Grupo de ${n} câmeras${off ? `, ${off} fora do ar ou com falha` : ', todas online'}. Aproximar`;
  return L.divIcon({
    className: `nuvmi-cluster nuvmi-cluster--${estadoToStatus[worst]}`,
    html: `<div class="nuvmi-cluster__badge" title="${esc(children.map(m => m.camera?.nome ?? '').filter(Boolean).join('\n'))}"><span aria-hidden="true">${n}</span><span class="sr-only">${esc(text)}</span></div>`,
    iconSize: [40, 40]
  });
}
