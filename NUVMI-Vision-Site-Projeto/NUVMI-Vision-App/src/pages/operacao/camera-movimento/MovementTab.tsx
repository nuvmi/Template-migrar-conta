// Aba "Movimento" da câmera (/cameras/:id?aba=movimento, Passo 8 seção 7): mapa de calor por cima da imagem da câmera,
// mostrando onde pessoas ou veículos mais passam ou ficam parados. Só números agregados: ninguém é identificado.
import { useMemo, useState } from 'react';
import { api } from '../../../api';
import { useSceneHeat } from '../../../api/hooks';
import type { Camera, SceneHeatQuery } from '../../../api/types';
import { SceneShot } from '../../../components/SceneShot';
import { Button, Card, Icon, Loading } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { brClock, brDay, nowIso } from '../../../lib/dates';
import { periodRange } from '../../../lib/reports';
import { HEAT_COLS, HEAT_ROWS, heatAvailable } from '../../../lib/sceneIndex';
import { heatColor, heatModeLabels } from '../../../lib/search';

type HeatObject = 'person' | 'vehicle';
type HeatMode = 'passage' | 'dwell';
type HeatPeriod = 'today' | '7d';
const objectLabels: Record<HeatObject, string> = { person: 'Pessoas', vehicle: 'Veículos' };
const periodText: Record<HeatPeriod, string> = { today: 'Hoje', '7d': '7 dias' };
const fmt = (n: number) => n.toLocaleString('pt-BR');

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" className={v === value ? 'active' : undefined} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  );
}

export function CameraMovementTab({ camera }: { camera: Camera }) {
  const { can } = useMyPermissions();
  const [object, setObject] = useState<HeatObject>('person');
  const [mode, setMode] = useState<HeatMode>('passage');
  const [period, setPeriod] = useState<HeatPeriod>('today');
  const today = brDay(nowIso());
  const range = useMemo(() => periodRange(period, nowIso()), [period, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const available = heatAvailable(camera.scene, object);
  const query = useMemo<SceneHeatQuery | null>(() => (available ? { cameraId: camera.id, object, mode, from: range.from, to: range.to } : null),
    [available, camera.id, object, mode, range.from, range.to]);
  const { data: heat, isLoading, error } = useSceneHeat(query);
  const many = object === 'person' ? 'pessoas' : 'veículos';

  const legendStops = [0.1, 0.3, 0.5, 0.7, 0.9, 1];
  const totalText = !heat ? '' : mode === 'passage'
    ? `${fmt(heat.total)} ${heat.total === 1 ? (object === 'person' ? 'pessoa passou' : 'veículo passou') : `${many} passaram`}`
    : `${fmt(heat.total)} ${heat.total === 1 ? 'minuto parado' : 'minutos parados'}`;

  return (
    <div className="ct-move">
      <Card title="Mapa de calor da cena" className="ct-heat-card">
        <div className="ct-move-controls">
          <Segmented label="O quê" value={object} onChange={setObject} options={[['person', objectLabels.person], ['vehicle', objectLabels.vehicle]]} />
          <Segmented label="O que mostrar" value={mode} onChange={setMode} options={[['passage', heatModeLabels.passage], ['dwell', heatModeLabels.dwell]]} />
          <Segmented label="Período" value={period} onChange={setPeriod} options={[['today', periodText.today], ['7d', periodText['7d']]]} />
        </div>
        {!available ? (
          <div className="ct-off" role="status">
            <Icon name="info" size={18} />
            <span>Nesta câmera não passam {many}, então não há mapa de {many}. {object === 'vehicle' ? 'Veja o mapa de Pessoas.' : 'Veja o mapa de Veículos.'}</span>
          </div>
        ) : error ? (
          <div className="ct-off" role="alert"><Icon name="alert" size={18} /><span>{error instanceof Error ? error.message : 'Não foi possível montar o mapa.'}</span></div>
        ) : isLoading || !heat ? <Loading label="Montando o mapa…" /> : (
          <>
            <div className="ct-heat-wrap">
              <SceneShot scene={heat.scene} alt={`Imagem da câmera ${camera.name} com o mapa de calor: ${heatModeLabels[mode].toLowerCase()} (${many}, ${periodText[period].toLowerCase()})`}>
                <div className="ct-heat-grid" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${heat.cols || HEAT_COLS}, 1fr)`, gridTemplateRows: `repeat(${heat.rows || HEAT_ROWS}, 1fr)` }}>
                  {heat.cells.map((v, i) => <span key={i} style={{ background: heatColor(v) }} />)}
                </div>
              </SceneShot>
            </div>
            <div className="ct-heat-legend">
              <span>pouco</span>
              <span className="ct-heat-scale" aria-hidden="true">{legendStops.map(s => <i key={s} style={{ background: heatColor(s) }} />)}</span>
              <span>muito</span>
              <span className="ct-heat-legend-when">· {periodText[period]}, até {brClock(heat.generatedAt)}</span>
            </div>
            {heat.total === 0 && <p className="ct-heat-note">Ainda sem movimento de {many} neste período.</p>}
            {api.mode === 'mock' && <p className="ct-heat-note">Imagem ilustrativa.</p>}
          </>
        )}
      </Card>
      <div className="ct-move-side">
        <Card title={mode === 'passage' ? 'Total no período' : 'Tempo parado no período'}>
          {available && heat ? (
            <>
              <strong className="ct-move-total">{fmt(heat.total)}</strong>
              <span className="ct-move-sub">{totalText} · {periodText[period].toLowerCase()}</span>
            </>
          ) : <p>{available ? '…' : 'Sem mapa para esta escolha.'}</p>}
          {can('live.view') && <Button icon="chart" to={`/relatorios/contagem?camera=${encodeURIComponent(camera.id)}`}>Ver contagem</Button>}
        </Card>
        <Card title="Como ler">
          <p>As cores mostram {mode === 'passage' ? 'por onde as pessoas ou os veículos mais passam' : 'onde eles ficam parados por mais tempo'}. Serve para ver caminhos, filas e áreas comuns.</p>
          <p className="ct-privacy-p"><Icon name="shield" size={14} /> Só números agregados: ninguém é identificado.</p>
        </Card>
      </div>
    </div>
  );
}
