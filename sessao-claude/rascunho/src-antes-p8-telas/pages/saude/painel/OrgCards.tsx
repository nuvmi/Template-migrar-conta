// Saúde (Passo 9): pendência de cadastro "Câmeras sem ponto" e o mapa das câmeras fora do ar ou com falha
// (ajuda a ver se um bairro inteiro caiu). Os dois usam a organização das câmeras (pontos).
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useCollection } from '../../../api/hooks';
import { CameraMap } from '../../../components/map';
import { camerasToGeo } from '../../../components/map/geo';
import { Icon } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import { camerasWithoutPoint } from '../../../lib/organization';
import type { HealthData } from './useHealthData';

/** "Pendências de cadastro · Câmeras sem ponto" (só para quem vê a organização). */
export function MissingPointCard() {
  const { can } = useMyPermissions();
  const { data: cameras } = useVisibleCameras();
  const points = useCollection('points').data;
  const companies = useCollection('companies').data;
  const list = useMemo(() => camerasWithoutPoint(cameras, points), [cameras, points]);
  if (!can('org.view') || !list.length) return null;
  const companyName = (id: string | null | undefined) => companies.find(c => c.id === id)?.name ?? '';
  return (
    <section className="card hl-side og-health-card" aria-labelledby="og-hl-missing">
      <div className="card-header"><h2 className="card-title" id="og-hl-missing">Pendências de cadastro</h2></div>
      <div className="card-body">
        <p className="hl-small"><strong>{list.length === 1 ? '1 câmera sem ponto' : `${list.length} câmeras sem ponto`}</strong> ou com ponto sem endereço. Sem ponto, a câmera não aparece no lugar certo do mapa.</p>
        <ul className="og-health-list">
          {list.slice(0, 5).map(c => <li key={c.id}><span>{c.name}</span><small>{companyName(c.companyId)}</small></li>)}
          {list.length > 5 && <li><small>e mais {list.length - 5}</small></li>}
        </ul>
        <Link className="link" to="/organizacao">{can('org.edit') ? 'Escolher o ponto na Organização' : 'Ver na Organização'} <Icon name="arrowUpRight" size={13} /></Link>
      </div>
    </section>
  );
}

/** Mapa compacto com as câmeras fora do ar ou com falha. */
export function DownMapCard({ data }: { data: HealthData }) {
  const points = useCollection('points').data;
  const down = useMemo(() => data.cameras.filter(c => c.status === 'offline' || c.status === 'error'), [data.cameras]);
  const geo = useMemo(() => camerasToGeo(down, points, data.companies), [down, points, data.companies]);
  const offline = down.filter(c => c.status === 'offline').length, failing = down.length - offline;
  return (
    <section className="card hl-side og-health-card" aria-labelledby="og-hl-map">
      <div className="card-header"><h2 className="card-title" id="og-hl-map">Mapa das câmeras com problema</h2></div>
      <div className="card-body">
        {down.length ? <>
          <div className="og-map"><CameraMap cameras={geo} compact cluster height={200} label="Mapa das câmeras sem sinal ou com falha" /></div>
          <div className="og-health-legend">
            <span><span className="og-dot og-offline" aria-hidden="true" />{offline} sem sinal</span>
            <span><span className="og-dot og-error" aria-hidden="true" />{failing} com falha</span>
          </div>
          {geo.length < down.length && <p className="hl-small muted">{down.length - geo.length === 1 ? '1 câmera não tem posição' : `${down.length - geo.length} câmeras não têm posição`} e não aparece no mapa.</p>}
          <p className="hl-small muted">Várias câmeras perto umas das outras fora do ar podem ser falta de energia ou de internet no bairro.</p>
        </> : <p className="hl-small muted"><Icon name="checkCircle" size={14} /> Nenhuma câmera sem sinal ou com falha agora.</p>}
      </div>
    </section>
  );
}
