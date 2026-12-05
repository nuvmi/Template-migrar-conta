// Conversões puras para os mapas (sem MapLibre: pode ser usada em qualquer tela e nos testes).
import type { Camera, CameraPoint, Company, MapCamera, MapCameraStatus } from '../../api/types';
import type { CameraGeo, LatLng } from './types';

/** Câmera → pino. Câmera sem posição válida fica de fora (devolve null). Nunca leva placa, nome de pessoa ou evento. */
export function toCameraGeo(c: Camera, points: CameraPoint[] = [], companies: Array<Pick<Company, 'id' | 'name'>> = []): CameraGeo | null {
  if (!Number.isFinite(c.lat) || !Number.isFinite(c.lng) || (c.lat === 0 && c.lng === 0) || Math.abs(c.lat) > 90 || Math.abs(c.lng) > 180) return null;
  const estado: CameraGeo['estado'] = c.status === 'online' ? 'online' : c.status === 'error' ? 'falha' : c.status === 'draft' ? 'provisionando' : 'offline';
  return {
    id: c.id, nome: c.name, estado, lat: c.lat, lng: c.lng, direcaoGraus: c.address?.heading ?? null, campoVisaoGraus: 60,
    pontoNome: (c.pointId && points.find(p => p.id === c.pointId)?.name) || c.point || undefined,
    empresaNome: companies.find(x => x.id === c.companyId)?.name, previaUrl: `scene:${c.scene}`
  };
}
export const camerasToGeo = (cams: Camera[], points: CameraPoint[] = [], companies: Array<Pick<Company, 'id' | 'name'>> = []) =>
  cams.map(c => toCameraGeo(c, points, companies)).filter((x): x is CameraGeo => !!x);

/** Distância em linha reta (km), fórmula de haversine (o mesmo número do "Possível clone"). */
export function distanceKm(a: LatLng, b: LatLng) {
  const R = 6371, rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const kmText = (km: number) => `${km.toFixed(km < 10 ? 2 : 1).replace('.', ',')} km`;

/** Caixa que contém todos os pontos (com folga), para enquadrar o mapa. */
export function boundsOf(list: LatLng[], pad = 0.15): [[number, number], [number, number]] | null {
  if (!list.length) return null;
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const p of list) { minLat = Math.min(minLat, p.lat); maxLat = Math.max(maxLat, p.lat); minLng = Math.min(minLng, p.lng); maxLng = Math.max(maxLng, p.lng); }
  const dLat = Math.max(maxLat - minLat, 0.002) * pad, dLng = Math.max(maxLng - minLng, 0.002) * pad;
  return [[minLng - dLng, minLat - dLat], [maxLng + dLng, maxLat + dLat]];
}

/** Estado do mapa (nomes do VMS antigo) → estado da NUVMI, e o contrário. */
export const statusToEstado: Record<MapCameraStatus, CameraGeo['estado']> = { online: 'online', offline: 'offline', degraded: 'falha', provisioning: 'provisionando', disabled: 'desabilitada' };
export const estadoToStatus: Record<CameraGeo['estado'], MapCameraStatus> = { online: 'online', offline: 'offline', falha: 'degraded', provisionando: 'provisioning', desabilitada: 'disabled' };

/** Câmera vinda de /map/cameras → pino. */
export function mapCameraToGeo(c: MapCamera, companyName?: string): CameraGeo {
  return {
    id: c.id, nome: c.name, estado: statusToEstado[c.status] ?? 'offline', lat: c.latitude, lng: c.longitude, direcaoGraus: c.direcaoGraus ?? null,
    campoVisaoGraus: 60, pontoNome: c.pontoNome ?? c.site ?? undefined, empresaNome: companyName, previaUrl: c.thumbnailPath
  };
}
