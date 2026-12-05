// Mapa de câmeras: pinos pela cor do estado, grupos que se abrem com zoom, cone da direção e janelinha.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useMyPermissions } from '../../hooks/usePermissions';
import { compass } from '../../lib/organization';
import { cx } from '../../lib/core';
import { Button, Icon } from '../ui';
import { conePath, spread, type Group, type MapEngine, type Point } from './engine';
import { MapSurface, type ClusterItem } from './Surface';
import type { CameraGeo, CameraMapProps } from './types';

export const estadoLabels: Record<CameraGeo['estado'], string> = { online: 'Online', offline: 'Offline', falha: 'Com falha' };

const enc = encodeURIComponent;

/** Prévia ilustrativa ("scene:N" na demonstração) ou imagem da câmera. */
function Preview({ camera }: { camera: CameraGeo }) {
  const scene = /^scene:(\d+)$/.exec(camera.previaUrl ?? '');
  if (scene) return <div className={`camera-scene scene-${Number(scene[1]) % 4}`} role="img" aria-label={`Imagem ilustrativa: ${camera.nome}`} />;
  if (camera.previaUrl && /^(https?:|blob:|data:image\/)/.test(camera.previaUrl)) return <img src={camera.previaUrl} alt={`Prévia: ${camera.nome}`} />;
  return <div className="nm-popup-noimg"><Icon name="camera" size={22} /></div>;
}

function CameraPopup({ camera, p, engine, onClose }: { camera: CameraGeo; p: Point; engine: MapEngine; onClose: () => void }) {
  const { can } = useMyPermissions();
  const ref = useRef<HTMLDivElement>(null);
  // Lugar da janelinha: acima, abaixo ou ao lado do pino; em mapa pequeno, presa embaixo.
  const W = 308, H = 304, gap = 24;
  const dock = engine.width < 520 || engine.height < H + 24;
  const style: CSSProperties = dock ? {} : (() => {
    const left = Math.max(8, Math.min(engine.width - W - 8, p.x - W / 2));
    if (p.y - gap - H >= 8) return { left, top: p.y - gap, transform: 'translateY(-100%)' };
    if (p.y + gap + H <= engine.height - 8) return { left, top: p.y + gap };
    const top = Math.max(8, Math.min(engine.height - H - 8, p.y - H / 2));
    return p.x + 30 + W <= engine.width - 8 ? { left: p.x + 30, top } : { left: Math.max(8, p.x - 30 - W), top };
  })();
  const sub = [camera.pontoNome, camera.empresaNome].filter(Boolean).join(' · ');
  const dir = camera.direcaoGraus != null ? `Direção ${Math.round(camera.direcaoGraus)}° (${compass(camera.direcaoGraus)})` : null;
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
  return (
    <div ref={ref} className={cx('nm-popup nm-hit', dock && 'nm-popup-dock')} style={style} role="dialog" aria-label={`Câmera ${camera.nome}`} onKeyDown={onKey}
      onPointerDown={e => e.stopPropagation()}>
      <div className="nm-popup-media">
        <Preview camera={camera} />
        <span className={`nm-popup-state nm-state-${camera.estado}`}><i />{estadoLabels[camera.estado]}{camera.estado === 'online' ? ' · ao vivo' : ''}</span>
      </div>
      <div className="nm-popup-body">
        <strong className="nm-popup-title">{camera.nome}</strong>
        {sub && <small>{sub}</small>}
        {dir && <small>{dir}</small>}
      </div>
      <div className="nm-popup-actions">
        {can('live.view') && <Button to={`/ao-vivo?camera=${enc(camera.id)}&layout=1`} variant="primary" icon="play" className="btn-sm">Ao vivo</Button>}
        {can('recordings.view') && <Button to={`/gravacoes?camera=${enc(camera.id)}`} icon="film" className="btn-sm">Gravações</Button>}
        <Button to={`/cameras/${enc(camera.id)}`} className="btn-sm">Detalhes</Button>
      </div>
      <button type="button" className="nm-popup-close" aria-label="Fechar janela da câmera" onClick={onClose}><Icon name="x" size={15} /></button>
    </div>
  );
}

function GroupList({ group, p, engine, onPick, onClose }: { group: Group<ClusterItem>; p: Point; engine: MapEngine; onPick: (id: string) => void; onClose: () => void }) {
  const left = Math.max(8, Math.min(engine.width - 236, p.x - 114));
  const style: CSSProperties = p.y > engine.height / 2 ? { left, top: p.y - 26, transform: 'translateY(-100%)' } : { left, top: p.y + 26 };
  return (
    <div className="nm-grouplist nm-hit" style={style} role="dialog" aria-label={`${group.items.length} câmeras no mesmo lugar`}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }} onPointerDown={e => e.stopPropagation()}>
      <p className="nm-grouplist-head">{group.items.length} câmeras no mesmo lugar<button type="button" aria-label="Fechar" onClick={onClose}><Icon name="x" size={14} /></button></p>
      <ul>
        {(group.items as Array<ClusterItem & { cam?: CameraGeo }>).map(i => (
          <li key={i.id}><button type="button" onClick={() => onPick(i.id)}><i className={`nm-dot nm-state-${i.cam?.estado ?? 'offline'}`} />{i.cam?.nome ?? i.id}</button></li>
        ))}
      </ul>
    </div>
  );
}

/** Pino de câmera (botão). */
export function CameraPin({ camera, p, selected, onClick }: { camera: CameraGeo; p: Point; selected?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className={cx('nm-pin nm-hit', `nm-state-${camera.estado}`, selected && 'is-selected')} style={{ left: p.x, top: p.y }}
      aria-pressed={!!selected} aria-label={`${camera.nome} · ${estadoLabels[camera.estado]}${camera.pontoNome ? ` · ${camera.pontoNome}` : ''}`} title={camera.nome}
      onClick={onClick}>
      <Icon name="camera" size={selected ? 15 : 13} />
    </button>
  );
}

export function CameraMap({ cameras, height = 420, compact, cluster = true, showCones = true, selectedId, onSelect, popup = true, label = 'Mapa das câmeras', children }: CameraMapProps) {
  const [inner, setInner] = useState<string | null>(null);
  const controlled = selectedId !== undefined;
  const selected = (controlled ? selectedId : inner) ?? null;
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [popupOpen, setPopupOpen] = useState(true);
  const engineRef = useRef<MapEngine | null>(null);
  const fromMap = useRef(false);
  const select = (id: string | null) => {
    fromMap.current = true;
    if (!controlled) setInner(id);
    setPopupOpen(true);
    setOpenGroup(null);
    onSelect?.(id);
  };

  const byId = useMemo(() => new Map(cameras.map(c => [c.id, c])), [cameras]);
  const sel = selected ? byId.get(selected) ?? null : null;
  const fitKey = useMemo(() => cameras.map(c => c.id).sort().join(','), [cameras]);
  const fit = useMemo(() => cameras.map(c => ({ lat: c.lat, lng: c.lng })), [cameras]);
  // A câmera escolhida fica sempre fora dos grupos (aparece sozinha, com a janelinha).
  const items = useMemo(() => cameras.filter(c => c.id !== sel?.id).map(c => ({ id: c.id, lat: c.lat, lng: c.lng, cam: c })), [cameras, sel?.id]);

  // Escolha feita fora do mapa (lista ao lado, link "Ver no mapa"): traz a câmera para a tela.
  const [ready, setReady] = useState<string | null>(null);
  const revealed = useRef<string | null>(null);
  const initialSel = useRef(sel?.id ?? null);
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !sel) return;
    if (revealed.current === `${ready}:${sel.id}`) return;
    const first = revealed.current === null && initialSel.current === sel.id;
    revealed.current = `${ready}:${sel.id}`;
    const clicked = fromMap.current;
    fromMap.current = false;
    const p = engine.project(sel);
    const m = 48;
    // Veio de fora (link, lista): aproxima nela. Clicou no próprio mapa: só traz para a tela se estiver na borda.
    if (first || !clicked) engine.easeTo(sel, Math.max(engine.zoom, 16));
    else if (p.x < m || p.y < m || p.x > engine.width - m || p.y > engine.height - m) engine.easeTo(sel, engine.zoom);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.id, ready]);
  useEffect(() => { setPopupOpen(true); }, [selected]);

  return (
    <MapSurface label={label} height={height} compact={compact} fit={fit} fitKey={fitKey} engineRef={engineRef} onEngineChange={e => setReady(e?.mode ?? null)}
      cluster={cluster ? { items } : null} onBackgroundClick={() => { setOpenGroup(null); if (selected) select(null); }}
      render={({ engine, groups }) => {
        const list: Array<Group<ClusterItem & { cam?: CameraGeo }>> = (groups as Array<Group<ClusterItem & { cam?: CameraGeo }>> | null)
          ?? items.map(i => ({ key: i.id, lat: i.lat, lng: i.lng, items: [i] }));
        const singles = spread(list.filter(g => g.items.length === 1).map(g => ({ item: g.items[0].cam ?? byId.get(g.items[0].id)!, p: engine.project(g.items[0]) })).filter(x => x.item));
        const clusters = list.filter(g => g.items.length > 1);
        const selP = sel ? engine.project(sel) : null;
        const inView = (p: Point) => p.x > -80 && p.y > -80 && p.x < engine.width + 80 && p.y < engine.height + 80;
        const openG = clusters.find(g => g.key === openGroup) ?? null;
        return <>
          {showCones && (
            <svg className="nm-svg" width={engine.width} height={engine.height} aria-hidden="true">
              {singles.filter(s => s.item.direcaoGraus != null && inView(s.p)).map(s => (
                <path key={s.item.id} className={`nm-cone nm-state-${s.item.estado}`} d={conePath(s.p, s.item.direcaoGraus!, s.item.campoVisaoGraus ?? 60, 44)} />
              ))}
              {sel && selP && sel.direcaoGraus != null && <path className={`nm-cone is-selected nm-state-${sel.estado}`} d={conePath(selP, sel.direcaoGraus, sel.campoVisaoGraus ?? 60, 60)} />}
            </svg>
          )}
          {clusters.map(g => {
            const p = engine.project(g);
            if (!inView(p)) return null;
            const names = g.items.map(i => (i as { cam?: CameraGeo }).cam?.nome ?? i.id);
            const states = new Set(g.items.map(i => (i as { cam?: CameraGeo }).cam?.estado));
            const alert = states.has('falha') ? 'falha' : states.has('offline') ? 'offline' : 'online';
            const size = Math.min(52, 32 + 4 * Math.log2(g.items.length));
            return (
              <button key={g.key} type="button" className={cx('nm-cluster nm-hit', `nm-cluster-${alert}`)} style={{ left: p.x, top: p.y, '--nm-size': `${size}px` } as CSSProperties}
                aria-label={`Grupo de ${g.items.length} câmeras: ${names.join(', ')}. Aproximar`} title={names.join('\n')}
                onClick={() => {
                  const lats = g.items.map(i => i.lat), lngs = g.items.map(i => i.lng);
                  const same = Math.max(...lats) - Math.min(...lats) < 2e-5 && Math.max(...lngs) - Math.min(...lngs) < 2e-5;
                  if (same || engine.zoom >= engine.maxZoom - 0.5) setOpenGroup(g.key);
                  else { setOpenGroup(null); engine.fit(g.items, { maxZoom: 19 }); }
                }}>
                {g.items.length}
              </button>
            );
          })}
          {singles.filter(s => inView(s.p)).map(s => <CameraPin key={s.item.id} camera={s.item} p={s.p} onClick={() => select(s.item.id)} />)}
          {sel && selP && <CameraPin camera={sel} p={selP} selected onClick={() => setPopupOpen(o => !o)} />}
          {openG && <GroupList group={openG} p={engine.project(openG)} engine={engine} onPick={id => select(id)} onClose={() => setOpenGroup(null)} />}
          {popup && sel && selP && popupOpen && <CameraPopup camera={sel} p={selP} engine={engine} onClose={() => setPopupOpen(false)} />}
        </>;
      }}>
      {children}
    </MapSurface>
  );
}
