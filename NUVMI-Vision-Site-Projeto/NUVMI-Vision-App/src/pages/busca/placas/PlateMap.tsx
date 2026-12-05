// "Ver no mapa": as câmeras por onde as placas do resultado passaram. Com uma placa escolhida, o caminho dela em ordem de hora.
import { useMemo, useState } from 'react';
import type { PlateSearchRow } from '../../../api/types';
import type { SearchContext } from '../../../api/client';
import { CameraMap, RouteMap, type CameraGeo } from '../../../components/map';
import { EmptyState, SelectField } from '../../../components/ui';
import { useIsMobile } from '../../../hooks/useQueryParams';
import { brClock, brDateTime, brDay, nowIso } from '../../../lib/dates';

export const whenText = (iso: string) => (brDay(iso) === brDay(nowIso()) ? brClock(iso) : brDateTime(iso));

export function PlateMap({ rows, ctx }: { rows: PlateSearchRow[]; ctx: SearchContext }) {
  const mobile = useIsMobile();
  const plates = useMemo(() => [...new Set(rows.map(r => r.plate))], [rows]);
  const [plate, setPlate] = useState(plates.length === 1 ? plates[0] : '');
  const camOf = (id: string) => ctx.cameras.find(c => c.id === id);
  const shown = plate ? rows.filter(r => r.plate === plate) : rows;
  const counts = new Map<string, number>();
  for (const r of shown) counts.set(r.cameraId, (counts.get(r.cameraId) ?? 0) + 1);
  const located = [...counts.keys()].map(camOf).filter((c): c is NonNullable<typeof c> => !!c && c.lat !== null && c.lng !== null);
  const missing = [...counts.keys()].filter(id => !located.some(c => c.id === id)).length;
  const geo: CameraGeo[] = located.map(c => ({ id: c.id, nome: c.name, estado: 'online', lat: c.lat!, lng: c.lng!, pontoNome: c.unit }));
  const route = plate ? [...shown].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).flatMap(r => {
    const c = camOf(r.cameraId);
    return c && c.lat !== null && c.lng !== null ? [{ lat: c.lat, lng: c.lng, label: c.name, time: whenText(r.at) }] : [];
  }) : [];
  const height = mobile ? 280 : 380;

  return (
    <div className="bp-map">
      {plates.length > 1 && (
        <SelectField label="Mostrar" value={plate} onChange={e => setPlate(e.target.value)}
          options={[{ value: '', label: `Todas as placas (${rows.length} passagens)` }, ...plates.map(p => ({ value: p, label: `${p} · caminho em ordem de hora` }))]} />
      )}
      {!located.length ? (
        <EmptyState title="Sem localização" description="As câmeras destas passagens ainda não têm localização no cadastro. Ela é marcada na etapa Localização da câmera." />
      ) : plate ? (
        <RouteMap points={route} height={height} compact={mobile} showDistance />
      ) : (
        <CameraMap cameras={geo} height={height} compact={mobile} cluster={false} showCones={false} label="Câmeras com passagens da busca" />
      )}
      <ul className="bp-map-list">
        {[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => (
          <li key={id}><span>{camOf(id)?.name ?? 'Câmera'}</span><strong>{n === 1 ? '1 passagem' : `${n} passagens`}</strong></li>
        ))}
      </ul>
      {missing > 0 && <p className="muted small">{missing === 1 ? '1 câmera não tem' : `${missing} câmeras não têm`} localização e não aparece no mapa.</p>}
      <p className="muted small">O mapa mostra só as passagens já carregadas na lista.</p>
    </div>
  );
}
