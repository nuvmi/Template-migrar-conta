// Passagens de placa num intervalo (Passo 7). Aparece no /ocr-lpr quando se chega pelo gráfico do Movimento
// ou por "Ver passagens" de Veículos frequentes: ?de=ISO&ate=ISO&cameras=cam-01,cam-05&placa=ABC1D23.
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { PassageQuery, VehicleSituation } from '../../api/types';
import { usePlatePassages } from '../../api/hooks';
import { Badge, Card, DataTable, EmptyState, Icon, Loading } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { brClock, brDate, brDay, nowIso } from '../../lib/dates';
import { FIX_CONFIDENCE } from '../../lib/reports';
import { displayPlate, normalizePlate } from '../../lib/watchlists';
import { PlateTag } from '../listas/shared';

const situationTone: Record<VehicleSituation, 'success' | 'info' | 'neutral' | 'warning' | 'danger'> = {
  resident: 'success', provider: 'info', visitor: 'neutral', unregistered: 'warning', watch: 'danger'
};
const PARAMS = ['de', 'ate', 'cameras', 'placa'];
const validIso = (v: string | null) => !!v && !Number.isNaN(Date.parse(v));

export function PlatePassagesPanel() {
  const [params, setParams] = useSearchParams();
  const { can } = useMyPermissions();
  const cameras = useVisibleCameras();
  const from = params.get('de');
  const to = params.get('ate');
  const cameraIds = useMemo(() => (params.get('cameras') ?? '').split(',').map(s => s.trim()).filter(Boolean), [params]);
  const plate = normalizePlate(params.get('placa') ?? '');
  const companyId = cameras.data.find(c => cameraIds.includes(c.id))?.companyId ?? null;
  const ok = validIso(from) && validIso(to) && can('plates.view');
  const query = useMemo<PassageQuery | null>(() => (ok && from && to && !cameras.isLoading
    ? { companyId, cameraIds, from: new Date(from).toISOString(), to: new Date(to).toISOString(), ...(plate ? { plate } : {}) } : null),
  [ok, from, to, cameraIds, plate, companyId, cameras.isLoading]);
  const { data, isLoading, error } = usePlatePassages(query);

  if (!from) return null;
  const clear = () => setParams(p => { const n = new URLSearchParams(p); PARAMS.forEach(k => n.delete(k)); return n; }, { replace: true });
  const clearLink = <button type="button" className="link rm-clear" onClick={clear}><Icon name="x" size={14} />limpar filtro</button>;
  const nameOf = (id: string) => cameras.data.find(c => c.id === id)?.name ?? id;

  if (!can('plates.view')) {
    return <Card title="Passagens" action={clearLink}><EmptyState title="Sem acesso às passagens" description="Peça ao administrador a permissão de ver leitura de placas." /></Card>;
  }
  if (!validIso(from) || !validIso(to)) {
    return <Card title="Passagens" action={clearLink}><p className="muted small">O endereço tem um horário inválido. Limpe o filtro e escolha de novo pelo relatório.</p></Card>;
  }

  const sameDay = brDay(from!) === brDay(to!);
  const when = sameDay
    ? `${brClock(from!)} a ${brClock(to!)}${brDay(from!) !== brDay(nowIso()) ? ` de ${brDate(brDay(from!))}` : ''}`
    : `${brDate(brDay(from!))} ${brClock(from!)} a ${brDate(brDay(to!))} ${brClock(to!)}`;
  const camsText = cameraIds.length ? `${cameraIds.length > 1 ? 'câmeras' : 'câmera'} ${cameraIds.map(nameOf).join(', ')}` : 'todas as câmeras';
  const title = <>Passagens de {when} · {camsText}{plate ? <> · placa {displayPlate(plate)}</> : null}</>;

  const rows = (data ?? []).map(p => {
    const partial = p.plate.includes('?');
    return [
      <span className="mono">{brClock(p.at, true)}{!sameDay && <span className="muted">{brDate(brDay(p.at))}</span>}</span>,
      <span className="rm-pass-plate">
        <PlateTag text={p.plate} size="sm" fragment={partial} diffs={partial ? [p.plate.indexOf('?')] : []} />
        {p.original && <small className="muted">lida como {p.original}</small>}
      </span>,
      <span>{p.vehicle.model}<span className="muted">{[p.vehicle.type, p.vehicle.color].filter(Boolean).join(' · ')}</span></span>,
      nameOf(p.cameraId),
      <span className={p.confidence < FIX_CONFIDENCE ? 'rm-low' : undefined}>{p.confidence}%</span>,
      <Badge tone={partial ? 'warning' : situationTone[p.situation]}>{p.situationLabel}</Badge>
    ];
  });

  return (
    <section className="card rm-passages" aria-labelledby="rm-passages-title">
      <div className="card-header">
        <div>
          <h2 className="card-title" id="rm-passages-title">{title}</h2>
          <p className="card-subtitle">{data ? `${data.length.toLocaleString('pt-BR')} ${data.length === 1 ? 'passagem' : 'passagens'}${data.length >= 500 ? ' (mostrando as 500 mais recentes)' : ''}` : 'Filtro vindo do relatório'}</p>
        </div>
        {clearLink}
      </div>
      <div className="card-body">
        {isLoading || cameras.isLoading ? <Loading /> : error ? (
          <p className="error-message">{error instanceof Error ? error.message : 'Não foi possível carregar as passagens.'}</p>
        ) : (
          <DataTable className="rm-pass-table" headers={['Horário', 'Placa', 'Veículo', 'Câmera', 'Confiança', 'Situação']} rows={rows}
            rowKeys={(data ?? []).map(p => p.id)} empty="Nenhuma passagem nesse intervalo." />
        )}
      </div>
    </section>
  );
}
