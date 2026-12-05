// Mapa (/mapa, Passo 9.2): como o mapa do VMS antigo. Cartões de estado que filtram, "N pontos carregados",
// "Ver todas" e busca; o mapa pede só as câmeras da área visível (400 ms depois de parar) e atualiza o estado a cada 15 s.
// Escolher uma câmera põe ?camera=<id> no endereço, aproxima (zoom 16) e abre o painel ao lado (no celular, a janelinha).
// O link antigo ?cameraId=<id> também funciona.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useCollection, useMapCameras } from '../../api/hooks';
import type { Camera, MapBounds, MapCamera } from '../../api/types';
import { CameraMap, CameraPreview, MAP_CONFIG, estadoLabels } from '../../components/map';
import { mapCameraToGeo } from '../../components/map/geo';
import type { CameraGeo } from '../../components/map/types';
import { WherePicker } from '../../components/WherePicker';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { cx } from '../../lib/core';
import { brDateTime, nowIso } from '../../lib/dates';
import { agoText } from '../../lib/health';
import { addressLine, compass, foldText } from '../../lib/organization';
import { cameraPath, cameraStatuses, hasLocation } from './shared';

const enc = encodeURIComponent;
const estadoOf = (c: Camera): CameraGeo['estado'] => (c.status === 'online' ? 'online' : c.status === 'error' ? 'falha' : 'offline');
const located = (c: Camera) => hasLocation(c) && !(Number(c.lat) === 0 && Number(c.lng) === 0);

/** Cartões de estado: filtram o mapa (o de "Sem localização" abre a lista de câmeras já filtrada). */
const CARDS: Array<{ key: '' | CameraGeo['estado']; label: string; param: string }> = [
  { key: '', label: 'Total', param: '' },
  { key: 'online', label: 'Online', param: 'online' },
  { key: 'offline', label: 'Offline', param: 'offline' },
  { key: 'falha', label: 'Com falha', param: 'error' },
  { key: 'provisionando', label: 'Provisionando', param: 'provisioning' },
  { key: 'desabilitada', label: 'Desabilitadas', param: 'disabled' }
];
const paramToEstado: Record<string, CameraGeo['estado']> = { online: 'online', offline: 'offline', error: 'falha', provisioning: 'provisionando', disabled: 'desabilitada' };

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div className="nm-panel-fact"><dt>{label}</dt><dd>{children}</dd></div>;
}

/** Painel da câmera escolhida: prévia, Ao vivo, endereço, posição, última comunicação, dias de gravação e os botões. */
function CameraPanel({ camera, live, pointName, address, onClose }: { camera: Camera; live: MapCamera | null; pointName: string; address: string; onClose: () => void }) {
  const { can } = useMyPermissions();
  const estado = live ? mapCameraToGeo(live).estado : estadoOf(camera);
  const heading = camera.address?.heading;
  const seen = live?.lastHeartbeatAt;
  const recording = live ? live.record : camera.recording;
  const days = live?.retentionDays ?? camera.retention;
  return (
    <section className="card nm-panel" aria-label={`Câmera ${camera.name}`}>
      <div className="nm-panel-media">
        <CameraPreview camera={{ nome: camera.name, previaUrl: live?.thumbnailPath ?? `scene:${camera.scene}` }} />
        <span className={`nm-popup-state nm-state-${estado}`}><i />{estadoLabels[estado]}{estado === 'online' ? ' · ao vivo' : ''}</span>
        <button type="button" className="nm-popup-close" aria-label="Fechar painel da câmera" onClick={onClose}><Icon name="x" size={15} /></button>
      </div>
      <div className="nm-panel-body">
        <h2 className="nm-panel-title">{camera.name}</h2>
        <p className="nm-panel-sub">{[pointName, camera.unit].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ')}</p>
        <dl className="nm-panel-facts">
          <Fact label="Endereço">{address || <span className="muted">Sem endereço</span>}</Fact>
          <Fact label="Posição"><span className="mono">{Number(camera.lat).toFixed(5)}, {Number(camera.lng).toFixed(5)}</span>{heading != null && <small> · {Math.round(heading)}° ({compass(heading)})</small>}</Fact>
          <Fact label="Última comunicação">{seen ? <span title={brDateTime(seen)}>{agoText(seen, nowIso())}</span> : <span className="muted">—</span>}</Fact>
          <Fact label="Gravação">{recording ? `${days} ${days === 1 ? 'dia' : 'dias'} guardados` : 'Desligada'}</Fact>
        </dl>
        <div className="nm-panel-actions">
          {can('live.view') && <Button to={`/ao-vivo?camera=${enc(camera.id)}&layout=1`} variant="primary" icon="play" className="btn-sm">Ao vivo</Button>}
          {can('recordings.view') && <Button to={`/gravacoes?camera=${enc(camera.id)}`} icon="film" className="btn-sm">Gravações</Button>}
          <Button to={`${cameraPath(camera.id)}?aba=saude`} icon="activity" className="btn-sm">Saúde</Button>
          {can('cameras.manage') && <Button to={`${cameraPath(camera.id)}/editar?etapa=localizacao`} icon="edit" className="btn-sm">Editar</Button>}
        </div>
      </div>
    </section>
  );
}

export function MapaPage() {
  const { data: cameras, isLoading } = useVisibleCameras();
  const points = useCollection('points').data;
  const companies = useCollection('companies').data;
  const { can } = useMyPermissions();
  const mobile = useIsMobile();
  const setQuery = useSetQuery();
  const status = useQueryParam('status');
  const where = useQueryParam('onde');
  const legacyId = useQueryParam('cameraId');
  const selectedId = useQueryParam('camera') || legacyId || null;
  const [text, setText] = useState('');
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [refit, setRefit] = useState(0);
  const area = useMapCameras(bounds, MAP_CONFIG.pollingSeconds);

  // Link do VMS antigo (?cameraId=) vira o de agora (?camera=).
  useEffect(() => { if (legacyId) setQuery({ camera: legacyId, cameraId: null }); }, [legacyId, setQuery]);

  const estado = paramToEstado[status] ?? null;
  const whereIds = useMemo(() => where.split(',').filter(Boolean), [where]);
  const pointName = (c: Pick<Camera, 'pointId' | 'point' | 'unit'>) => (c.pointId && points.find(p => p.id === c.pointId)?.name) || c.point || c.unit;
  const q = foldText(text.trim());
  const passes = (c: Camera) => (!whereIds.length || whereIds.includes(c.id)) && (!q || foldText(`${c.name} ${pointName(c)} ${c.unit}`).includes(q));

  // Todas as câmeras que a pessoa vê (para os cartões, a lista e o enquadramento).
  const inScope = useMemo(() => cameras.filter(passes), [cameras, whereIds, q, points]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => {
    const out: Record<string, number> = { '': inScope.length };
    for (const c of inScope) out[estadoOf(c)] = (out[estadoOf(c)] ?? 0) + 1;
    return out;
  }, [inScope]);
  const matches = useMemo(() => inScope.filter(c => !estado || estadoOf(c) === estado), [inScope, estado]);
  const withPos = useMemo(() => matches.filter(located), [matches]);
  const unmapped = matches.filter(c => !located(c));
  const missingAll = cameras.filter(c => !located(c)).length;
  const fitTo = useMemo(() => withPos.map(c => ({ lat: Number(c.lat), lng: Number(c.lng) })), [withPos]);

  // Pinos: só as câmeras da área visível que chegaram do servidor, com os mesmos filtros.
  const allowed = useMemo(() => new Set(withPos.map(c => c.id)), [withPos]);
  const companyName = (id?: string | null) => companies.find(x => x.id === id)?.name;
  const pins = useMemo<CameraGeo[]>(() => {
    const byId = new Map(cameras.map(c => [c.id, c]));
    if (!area.data) return [];
    return area.data.filter(m => allowed.has(m.id)).map(m => ({ ...mapCameraToGeo(m, companyName(byId.get(m.id)?.companyId)), pontoNome: m.pontoNome ?? pointName(byId.get(m.id) ?? { pointId: null, point: '', unit: m.site ?? '' }) }));
  }, [area.data, allowed, cameras, points, companies]); // eslint-disable-line react-hooks/exhaustive-deps
  const liveById = useMemo(() => new Map((area.data ?? []).map(m => [m.id, m])), [area.data]);

  const requested = cameras.find(c => c.id === selectedId) ?? null;
  const selectable = !!requested && allowed.has(requested.id);
  const select = (id: string | null) => setQuery({ camera: id, cameraId: null });

  const header = <PageHeader title="Mapa" description="Câmeras na posição real, com a cor do estado. Escolha uma câmera para ver a prévia e os detalhes."
    actions={<Button to="/cameras" icon="camera" variant="secondary">Inventário de câmeras</Button>} />;
  if (isLoading) return <div className="section-stack">{header}<Loading /></div>;
  if (!cameras.length) {
    return <div className="section-stack">{header}<EmptyState title="Nenhuma câmera para mostrar" description="Quando houver câmeras que você pode ver, elas aparecem aqui no mapa." /></div>;
  }

  const cards = CARDS.filter(c => !c.key || c.key === 'online' || c.key === 'offline' || c.key === 'falha' || (counts[c.key] ?? 0) > 0);
  const loaded = pins.length;

  return (
    <div className="section-stack">
      {header}
      <div className="nm-cards" role="group" aria-label="Filtrar o mapa pelo estado">
        {cards.map(c => {
          const active = (estado ?? '') === c.key;
          return (
            <button key={c.label} type="button" className={cx('nm-card', c.key && `nm-state-${c.key}`, active && 'active')} aria-pressed={active}
              onClick={() => setQuery({ status: active && c.key ? '' : c.param, camera: null })}>
              <span className="nm-card-label">{c.key && <i className="nm-dot" aria-hidden="true" />}{c.label}</span>
              <strong>{counts[c.key] ?? 0}</strong>
            </button>
          );
        })}
        <Link className={cx('nm-card nm-card-missing', missingAll > 0 && 'has')} to="/cameras?location=missing">
          <span className="nm-card-label"><Icon name="map" size={13} />Sem localização</span>
          <strong>{missingAll}</strong>
        </Link>
      </div>
      <div className="nm-page">
        <section className="card nm-page-map" aria-label="Mapa das câmeras">
          <div className="nm-page-tools">
            <WherePicker cameras={cameras} value={whereIds} onChange={ids => setQuery({ onde: ids.join(','), camera: null })} />
            <label className="nm-search">
              <Icon name="search" size={15} />
              <span className="sr-only">Buscar câmera no mapa</span>
              <input type="search" value={text} placeholder="Buscar câmera ou ponto" onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && withPos.length) { e.preventDefault(); select(withPos[0].id); } }} />
            </label>
            <span className="nm-loaded" role="status" aria-live="polite">
              {area.isFetching && !area.data ? 'Carregando…' : <><strong>{loaded}</strong> {loaded === 1 ? 'ponto carregado' : 'pontos carregados'}</>}
            </span>
            <Button icon="target" variant="secondary" className="btn-sm" onClick={() => { select(null); setRefit(n => n + 1); }}>Ver todas</Button>
          </div>
          {withPos.length ? (
            <CameraMap cameras={pins} fitTo={fitTo} refitNonce={refit} onBoundsChange={setBounds} height={mobile ? 380 : 'clamp(26rem, 64vh, 42rem)'}
              cluster showCones popup={mobile} label="Mapa das câmeras" selectedId={selectable ? requested!.id : null} onSelect={id => select(id)}>
              {missingAll > 0 && (
                <div className="nm-missing" role="note">
                  <Icon name="alert" size={14} />
                  <span>{missingAll} {missingAll === 1 ? 'câmera sem localização' : 'câmeras sem localização'}</span>
                  <Link to="/cameras?location=missing">Corrigir</Link>
                </div>
              )}
            </CameraMap>
          ) : (
            <div className="nm-page-empty"><EmptyState title="Nenhuma câmera no mapa" description="Nenhuma câmera com posição passa por esses filtros. Ajuste o estado, o “Onde” ou a busca." /></div>
          )}
          <div className="nm-page-legend">
            {(['online', 'offline', 'falha'] as const).map(s => <span key={s}><i className={`nm-dot nm-state-${s}`} />{estadoLabels[s]}</span>)}
            <span><i className="nm-legend-group" aria-hidden="true">4</i>grupo (cor do pior estado)</span>
            <span className="nm-page-count"><strong>{withPos.length} de {matches.length}</strong> com posição</span>
          </div>
        </section>
        <div className="nm-page-side">
          {!mobile && requested && selectable && (
            <CameraPanel camera={requested} live={liveById.get(requested.id) ?? null} pointName={pointName(requested)}
              address={addressLine((requested.pointId && points.find(p => p.id === requested.pointId)?.address) || requested.address)} onClose={() => select(null)} />
          )}
          <Card title="Câmeras no mapa" action={<Badge tone={withPos.length === matches.length ? 'success' : 'warning'}>{`${withPos.length} de ${matches.length}`}</Badge>} className="nm-page-list">
            {requested && !located(requested) && (
              <div className="nm-page-nopos">
                <p><Icon name="info" size={15} /><span><strong>{requested.name}</strong> ainda não tem posição no mapa.</span></p>
                {can('cameras.manage') && <Button to={`${cameraPath(requested.id)}/editar?etapa=localizacao`} icon="map" className="btn-sm">Definir no mapa</Button>}
              </div>
            )}
            {matches.length ? (
              <ul className="nm-page-cams">
                {withPos.map(c => {
                  const active = c.id === selectedId;
                  const state = cameraStatuses[c.status] ?? cameraStatuses.offline;
                  return (
                    <li key={c.id}>
                      <button type="button" className={cx('nm-page-cam', active && 'active')} aria-pressed={active} onClick={() => select(active ? null : c.id)}>
                        <i className={`nm-dot nm-state-${estadoOf(c)}`} aria-hidden="true" />
                        <span><strong>{c.name}</strong><small>{pointName(c)}{c.status !== 'online' ? ` · ${state.label.toLowerCase()}` : ''}</small></span>
                        <Icon name="chevronRight" size={16} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : <EmptyState title="Nenhuma câmera" description="Ajuste o estado, o “Onde” ou a busca." />}
            {unmapped.length > 0 && (
              <div className="nm-page-unmapped">
                <p className="nm-page-sub">Sem posição ({unmapped.length})</p>
                <ul className="nm-page-cams">
                  {unmapped.map(c => (
                    <li key={c.id}>
                      <div className="nm-page-cam is-static">
                        <i className="nm-dot nm-state-offline" aria-hidden="true" />
                        <span><strong>{c.name}</strong><small>{pointName(c)}</small></span>
                        {can('cameras.manage') && <Button to={`${cameraPath(c.id)}/editar?etapa=localizacao`} variant="ghost" className="btn-sm" aria-label={`Definir posição de ${c.name}`}>Definir</Button>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <p className="nm-page-note"><Icon name="lock" size={13} />O serviço de mapa recebe só o pedaço do mapa na tela. Nomes, placas e eventos ficam na NUVMI.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Escolha de câmera em lista (usada também no Ao vivo). */
export function CameraChoice({ camera, active, onSelect }: { camera: Camera; active: boolean; onSelect: (id: string) => void }) {
  return (
    <button type="button" className={cx('op-camera-choice', active && 'active')} aria-pressed={active} onClick={() => onSelect(camera.id)}>
      <i className={`op-dot op-dot-${camera.status}`} /><span><strong>{camera.name}</strong><small>{camera.unit}</small></span><Icon name="chevronRight" size={16} />
    </button>
  );
}
