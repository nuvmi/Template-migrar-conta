// Seletor "Onde" (Passo 9): o mesmo componente em Relatórios, Busca, Gravações, Mapa, Saúde e Listas de alerta.
// Árvore Empresa › Unidade › Ponto › Câmera com busca, e abas para escolher por Região ou por Etiqueta.
// Devolve só ids de câmeras (vazio = todas as permitidas). Nunca mostra câmera que a pessoa não pode ver:
// a lista de câmeras vem de quem chama (normalmente useVisibleCameras).
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useCollection } from '../api/hooks';
import type { Camera } from '../api/types';
import { camerasOfRegion, camerasWithTag, foldText, readsPlates, tagsInUse, whereSummary, whereTree } from '../lib/organization';
import { Icon } from './ui';
import '../styles/where-picker.css';

export interface WherePickerProps {
  /** Câmeras que podem ser escolhidas (já filtradas pelo que a pessoa vê). */
  cameras: Camera[];
  /** Ids escolhidos; vazio = todas. */
  value: string[];
  onChange: (cameraIds: string[]) => void;
  /** "plates": só câmeras que leem placa (relatórios e buscas de placa). */
  only?: 'plates';
  /** Texto antes do resumo no botão (padrão "Onde"). */
  label?: string;
  /** Resumo quando nada está marcado. */
  allLabel?: string;
  /** Escolher uma câmera só (o clique fecha). */
  single?: boolean;
  /** Sem "Todas": exige pelo menos uma. */
  required?: boolean;
  disabled?: boolean;
  /** Abre a janela alinhada à direita do botão. */
  alignRight?: boolean;
}

type Tab = 'tree' | 'region' | 'tag';

const statusTone = (s: Camera['status']) => (s === 'online' ? 'ok' : s === 'draft' ? 'muted' : 'down');

export function WherePicker({ cameras, value, onChange, only, label = 'Onde', allLabel = 'Todas as câmeras', single, required, disabled, alignRight }: WherePickerProps) {
  const points = useCollection('points').data;
  const regions = useCollection('regions').data;
  const companies = useCollection('companies').data;
  const pool = useMemo(() => (only === 'plates' ? cameras.filter(readsPlates) : cameras), [cameras, only]);
  const poolIds = useMemo(() => new Set(pool.map(c => c.id)), [pool]);
  const selected = useMemo(() => value.filter(id => poolIds.has(id)), [value, poolIds]);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('tree');
  const [query, setQuery] = useState('');
  const wrap = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const popId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); btn.current?.focus(); } };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const tree = useMemo(() => whereTree(pool, points, companies), [pool, points, companies]);
  const q = foldText(query);
  const filtered = useMemo(() => {
    if (!q) return tree;
    return tree.map(co => ({
      ...co,
      units: co.units.map(u => ({
        ...u,
        points: u.points.map(p => ({
          ...p,
          cameras: foldText(`${co.name} ${u.name} ${p.name}`).includes(q) ? p.cameras : p.cameras.filter(c => foldText(c.name).includes(q))
        })).filter(p => p.cameras.length)
      })).filter(u => u.points.length)
    })).filter(co => co.units.length);
  }, [tree, q]);

  const myRegions = useMemo(() => regions.map(r => ({ region: r, ids: camerasOfRegion(r, pool, points).map(c => c.id) })).filter(x => x.ids.length), [regions, pool, points]);
  const myTags = useMemo(() => tagsInUse(pool, points.filter(p => pool.some(c => c.pointId === p.id))).map(t => ({ tag: t, ids: camerasWithTag(t, pool, points).map(c => c.id) })).filter(x => x.ids.length), [pool, points]);

  const summary = whereSummary(selected, pool, points, companies, allLabel);
  const set = (ids: string[]) => {
    const unique = [...new Set(ids)].filter(id => poolIds.has(id));
    // Tudo marcado = "todas" (vazio), a não ser que a tela exija uma escolha.
    onChange(!required && unique.length === pool.length ? [] : unique);
  };
  const isOn = (id: string) => selected.includes(id);
  const groupState = (ids: string[]) => {
    const n = ids.filter(isOn).length;
    return n === 0 ? 'none' : n === ids.length ? 'all' : 'some';
  };
  const toggleGroup = (ids: string[]) => {
    if (single) return;
    const st = groupState(ids);
    set(st === 'all' ? selected.filter(id => !ids.includes(id)) : [...selected, ...ids]);
  };
  const toggleOne = (id: string) => {
    if (single) { onChange([id]); setOpen(false); btn.current?.focus(); return; }
    set(isOn(id) ? selected.filter(x => x !== id) : [...selected, id]);
  };
  const pickOnly = (ids: string[]) => { set(ids); };

  return (
    <div className={`wp${alignRight ? ' wp-right' : ''}`} ref={wrap}>
      <button ref={btn} type="button" className={`wp-btn${open ? ' open' : ''}`} aria-expanded={open} aria-controls={popId} disabled={disabled} onClick={() => setOpen(o => !o)}>
        <Icon name="map" size={15} />
        <span className="wp-btn-label">{label}:</span>
        <strong title={summary}>{summary}</strong>
        <Icon name="chevron" size={14} />
      </button>
      {open && (
        <div id={popId} className="wp-pop" role="dialog" aria-label={`${label}: escolher câmeras`}>
          <div className="wp-tabs" role="tablist" aria-label="Escolher por">
            {([['tree', 'Lugares'], ['region', 'Região'], ['tag', 'Etiqueta']] as Array<[Tab, string]>).map(([id, text]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{text}</button>
            ))}
          </div>

          {tab === 'tree' && (
            <>
              <label className="wp-search">
                <Icon name="search" size={15} />
                <input type="search" placeholder="Buscar empresa, ponto ou câmera" value={query} onChange={e => setQuery(e.target.value)} aria-label="Buscar câmera" autoFocus />
              </label>
              <div className="wp-tree" role="tree" aria-multiselectable={!single}>
                {!single && !required && (
                  <button type="button" role="treeitem" aria-selected={!selected.length} className={`wp-all${!selected.length ? ' on' : ''}`} onClick={() => onChange([])}>
                    <span className={`wp-box ${!selected.length ? 'all' : 'none'}`} aria-hidden />{allLabel} <small>{pool.length}</small>
                  </button>
                )}
                {filtered.map(co => {
                  const coIds = co.units.flatMap(u => u.points.flatMap(p => p.cameras.map(c => c.id)));
                  const many = tree.length > 1;
                  return (
                    <div key={co.id} className="wp-co" role="group" aria-label={co.name}>
                      {many && <GroupRow level={0} name={co.name} count={coIds.length} state={groupState(coIds)} single={single} onToggle={() => toggleGroup(coIds)} onOnly={() => pickOnly(coIds)} />}
                      {co.units.map(u => {
                        const uIds = u.points.flatMap(p => p.cameras.map(c => c.id));
                        const showUnit = co.units.length > 1 || !many;
                        return (
                          <div key={u.id ?? 'none'} role="group" aria-label={u.name}>
                            {showUnit && <GroupRow level={many ? 1 : 0} name={many ? u.name : `${co.name} · ${u.name}`} count={uIds.length} state={groupState(uIds)} single={single} onToggle={() => toggleGroup(uIds)} onOnly={() => pickOnly(uIds)} />}
                            {u.points.map(p => {
                              const pIds = p.cameras.map(c => c.id);
                              const lvl = (many ? 1 : 0) + (showUnit ? 1 : 0);
                              return (
                                <div key={p.id ?? 'none'} role="group" aria-label={p.name}>
                                  <GroupRow level={lvl} name={p.name} count={pIds.length} state={groupState(pIds)} single={single} onToggle={() => toggleGroup(pIds)} onOnly={() => pickOnly(pIds)} point muted={!p.id} />
                                  {p.cameras.map(c => (
                                    <button key={c.id} type="button" role="treeitem" aria-selected={isOn(c.id)} className={`wp-row wp-cam${isOn(c.id) ? ' on' : ''}`} style={{ paddingLeft: 10 + (lvl + 1) * 16 }} onClick={() => toggleOne(c.id)}>
                                      <span className={`wp-box ${isOn(c.id) ? 'all' : 'none'}${single ? ' radio' : ''}`} aria-hidden />
                                      <span className={`wp-dot ${statusTone(c.status)}`} aria-hidden />
                                      <span className="wp-name">{c.name}</span>
                                    </button>
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
                {!filtered.length && <p className="wp-note">{pool.length ? 'Nada encontrado com esse nome.' : only === 'plates' ? 'Nenhuma câmera de placa disponível.' : 'Nenhuma câmera disponível.'}</p>}
              </div>
            </>
          )}

          {tab === 'region' && (
            <div className="wp-list">
              {myRegions.map(({ region, ids }) => (
                <GroupRow key={region.id} level={0} name={region.name} count={ids.length} state={groupState(ids)} single={single} onToggle={() => toggleGroup(ids)} onOnly={() => pickOnly(ids)} />
              ))}
              {!myRegions.length && <p className="wp-note">Nenhuma região com estas câmeras. Regiões são criadas pelo parceiro em Organização.</p>}
            </div>
          )}

          {tab === 'tag' && (
            <div className="wp-list">
              {myTags.map(({ tag, ids }) => (
                <GroupRow key={tag} level={0} name={tag} count={ids.length} state={groupState(ids)} single={single} onToggle={() => toggleGroup(ids)} onOnly={() => pickOnly(ids)} tag />
              ))}
              {!myTags.length && <p className="wp-note">Nenhuma etiqueta nestas câmeras. Etiquetas são colocadas em Organização.</p>}
            </div>
          )}

          <div className="wp-foot">
            <span>{selected.length ? `${selected.length} de ${pool.length} ${pool.length === 1 ? 'câmera' : 'câmeras'}` : `${allLabel} (${pool.length})`}</span>
            {!single && selected.length > 0 && !required && <button type="button" className="wp-link" onClick={() => onChange([])}>Limpar</button>}
            <button type="button" className="wp-done" onClick={() => { setOpen(false); btn.current?.focus(); }}>Pronto</button>
          </div>
        </div>
      )}
    </div>
  );
}

function GroupRow({ level, name, count, state, single, onToggle, onOnly, point, tag, muted }: {
  level: number; name: string; count: number; state: 'none' | 'some' | 'all'; single?: boolean; onToggle: () => void; onOnly: () => void; point?: boolean; tag?: boolean; muted?: boolean;
}) {
  return (
    <div className={`wp-row wp-group${muted ? ' muted' : ''}`} style={{ paddingLeft: 10 + level * 16 }}>
      {single ? <span className="wp-group-icon" aria-hidden><Icon name={tag ? 'filter' : point ? 'target' : 'building'} size={14} /></span> : (
        <button type="button" className={`wp-box ${state}`} role="checkbox" aria-checked={state === 'all' ? true : state === 'some' ? 'mixed' : false} aria-label={`Marcar ${name}`} onClick={onToggle} />
      )}
      <button type="button" className="wp-name wp-group-name" onClick={single ? undefined : onToggle} disabled={single}>
        {name} <small>{count} {count === 1 ? 'câmera' : 'câmeras'}</small>
      </button>
      {!single && <button type="button" className="wp-only" onClick={onOnly} aria-label={`Só ${name}`}>só estas</button>}
    </div>
  );
}
