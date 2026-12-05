// Resultado da Busca de placas: passagens com miniatura, placa destacada, por que apareceu, câmera e hora, veículo, leitura e ação.
// "Agrupar por placa" junta o que já carregou; o resto carrega ao rolar (cursor + searchId, sem registrar de novo).
import { useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router';
import type { PlateSearchResult, PlateSearchRow } from '../../../api/types';
import type { SearchContext } from '../../../api/client';
import { SceneShot } from '../../../components/SceneShot';
import { Badge, Button, Icon } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { boxFor, colorFromVehicle, isNight, recordingLink, typeFromVehicle } from '../../../lib/search';
import { PlateText } from './PlateText';
import { whenText } from './PlateMap';

const senseWord = { in: 'entrando', out: 'saindo' } as const;
const situationTone: Record<string, string> = { watch: 'danger', resident: 'success', provider: 'info', visitor: 'neutral', unregistered: 'neutral' };
export const vehicleText = (v: PlateSearchRow['vehicle']) => [v.model || v.type, (v.color || '').toLowerCase()].filter(Boolean).join(' ');
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface ResultState { meta: PlateSearchResult; rows: PlateSearchRow[] }

export function PlateResults({ ctx, result, grouped, onGroup, loadingMore, onMore, canFix, corrected, onFix, excludedText, demo }: {
  ctx: SearchContext;
  result: ResultState;
  grouped: boolean;
  onGroup: (on: boolean) => void;
  loadingMore: boolean;
  onMore: () => void;
  canFix: boolean;
  corrected: Record<string, string>;
  onFix: (row: PlateSearchRow) => void;
  excludedText: string;
  demo: boolean;
}) {
  const { meta, rows } = result;
  const sentinel = useRef<HTMLDivElement>(null);
  const more = meta.nextCursor !== null;

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !more || loadingMore || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(entries => { if (entries.some(e => e.isIntersecting)) onMore(); }, { rootMargin: '240px' });
    io.observe(el);
    return () => io.disconnect();
  }, [more, loadingMore, onMore, rows.length]);

  const groups = useMemo(() => {
    if (!grouped) return null;
    const map = new Map<string, PlateSearchRow[]>();
    for (const r of rows) map.set(r.plate, [...(map.get(r.plate) ?? []), r]);
    return [...map.entries()];
  }, [grouped, rows]);

  const sceneOf = (id: string) => ctx.cameras.find(c => c.id === id)?.scene ?? 0;
  const row = (r: PlateSearchRow) => <ResultRow key={r.id} r={r} scene={sceneOf(r.cameraId)} canFix={canFix} corrected={corrected[r.id]} onFix={onFix} />;

  return (
    <section className="card bp-results" aria-labelledby="bp-results-title">
      <div className="bp-results-head">
        <h2 id="bp-results-title">
          <strong>{plural(meta.total, 'passagem', 'passagens')}</strong>
          <span> de {plural(meta.plates, 'placa', 'placas')} · mais recentes primeiro</span>
        </h2>
        {rows.length > 0 && (
          <button type="button" className={cx('chip', 'bp-group-toggle', grouped && 'active')} aria-pressed={grouped} onClick={() => onGroup(!grouped)}>
            <Icon name="layers" size={13} />Agrupar por placa
          </button>
        )}
      </div>
      {meta.clamped && (
        <p className="callout callout-warning bp-clamped"><Icon name="clock" size={16} /><span>O período foi cortado no fim da guarda das leituras ({meta.retentionDays} dias). Leituras mais antigas já foram apagadas.</span></p>
      )}
      {grouped && more && <p className="bp-group-note">Agrupando as {rows.length} passagens já carregadas. Role até o fim para carregar o resto.</p>}

      {rows.length ? (
        <div className="bp-table" role="table" aria-label="Passagens encontradas">
          <div className="bp-tr bp-th" role="row">
            <span role="columnheader" className="bp-c-thumb"><span className="sr-only">Imagem</span></span>
            <span role="columnheader">Placa</span>
            <span role="columnheader">Por que apareceu</span>
            <span role="columnheader">Câmera e hora</span>
            <span role="columnheader">Veículo</span>
            <span role="columnheader">Leitura</span>
            <span role="columnheader"><span className="sr-only">Ação</span></span>
          </div>
          {groups ? groups.map(([plate, list]) => (
            <div key={plate} role="rowgroup" className="bp-rgroup">
              <div className="bp-rgroup-head" role="row">
                <span role="cell">
                  <PlateText plate={plate} matched={list[0].matched} changed={list[0].changed} />
                  <span className="muted">{plural(list.length, 'passagem', 'passagens')} · última {whenText(list[0].at)}{list.length > 1 ? ` · primeira ${whenText(list[list.length - 1].at)}` : ''}</span>
                  {list[0].situation !== 'unregistered' && <Badge tone={situationTone[list[0].situation]}>{list[0].situationLabel}</Badge>}
                </span>
              </div>
              {list.map(row)}
            </div>
          )) : <div role="rowgroup">{rows.map(row)}</div>}
        </div>
      ) : (
        <div className="bp-empty">
          <Icon name="plate" size={26} />
          <strong>Nenhuma passagem neste período</strong>
          <span>Tente um período maior, outras câmeras ou ligue "Incluir leituras parecidas".</span>
        </div>
      )}

      {more && (
        <div className="bp-more" ref={sentinel}>
          <Button variant="secondary" icon={loadingMore ? 'loader' : 'chevron'} disabled={loadingMore} onClick={onMore}>
            {loadingMore ? 'Carregando…' : `Carregar mais (${meta.total - rows.length} restantes)`}
          </Button>
        </div>
      )}
      <p className="bp-foot">
        {meta.excluded > 0 && <><Icon name="filter" size={13} /> {excludedText} </>}
        A busca entra no registro de atividades com as placas pesquisadas.
        {demo && rows.length > 0 && <span className="bp-demo"> Imagens ilustrativas.</span>}
      </p>
    </section>
  );
}

function ResultRow({ r, scene, canFix, corrected, onFix }: { r: PlateSearchRow; scene: number; canFix: boolean; corrected?: string; onFix: (row: PlateSearchRow) => void }) {
  const color = colorFromVehicle(r.vehicle.color);
  const box = boxFor(scene, 'vehicle', color, typeFromVehicle(r.vehicle.model, r.vehicle.type));
  const vehicle = vehicleText(r.vehicle);
  const fix = r.weak && canFix && !corrected;
  return (
    <div className={cx('bp-tr', r.weak && !corrected && 'is-weak')} role="row">
      <span role="cell" className="bp-c-thumb">
        <SceneShot scene={scene} box={box} dim={isNight(r.at)} className="bp-thumb" alt={`${r.cameraName}, ${whenText(r.at)}: ${vehicle || 'veículo'} marcado`} />
      </span>
      <span role="cell" className="bp-c-plate">
        <PlateText plate={r.plate} matched={r.matched} changed={r.changed} />
        {r.situation === 'watch' && <Badge tone="danger">Lista de alerta</Badge>}
        {corrected && <span className="bp-fixed"><Icon name="check" size={12} />{corrected === 'illegible' ? 'Marcada ilegível' : `Corrigida para ${corrected}`}</span>}
      </span>
      <span role="cell" className="bp-c-why">
        <span>{r.why}</span>
        {r.whyNote && <small>{r.whyNote}</small>}
      </span>
      <span role="cell" className="bp-c-where">
        <span>{r.cameraName}</span>
        <small>{whenText(r.at)}{r.sense ? ` · ${senseWord[r.sense]}` : ''}</small>
      </span>
      <span role="cell" className="bp-c-vehicle">{vehicle ? cap(vehicle) : '—'}{r.situation !== 'unregistered' && r.situation !== 'watch' && <small>{r.situationLabel}</small>}</span>
      <span role="cell" className={cx('bp-c-conf', r.weak && 'is-weak')}><span className="bp-label-m">Leitura </span>{r.confidence}%{r.weak && <small>fraca</small>}</span>
      <span role="cell" className="bp-c-action">
        {fix
          ? <button type="button" className="bp-action is-fix" onClick={() => onFix(r)}><Icon name="edit" size={14} />Corrigir</button>
          : <Link className="bp-action" to={recordingLink(r.cameraId, r.at)} aria-label={`Abrir a gravação de ${r.cameraName} às ${whenText(r.at)}`}><Icon name="play" size={14} />Abrir</Link>}
      </span>
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
