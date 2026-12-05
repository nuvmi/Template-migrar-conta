// /organizacao — Organização das câmeras (Passo 9): árvore Empresa › Ponto › Câmera (ou por região, ou por etiqueta),
// o ponto escolhido no meio, "Câmeras sem ponto" e as regiões ao lado.
// Endereço: ?visao=empresa|regiao|etiqueta e ?ponto=<id>. Mover: arrastar (computador) ou "Mover para…" (teclado e celular).
// Toda mudança vai para o Registro de atividades pelo servidor; aqui só mostramos e oferecemos "Desfazer".
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useCollection, useOrganizationActions } from '../../api/hooks';
import type { Camera, CameraPoint, Company, Region } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { CameraMap } from '../../components/map';
import { camerasToGeo } from '../../components/map/geo';
import { Badge, Button, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { cx } from '../../lib/core';
import {
  addressLine, camerasOfPoint, camerasOfRegion, camerasWithTag, camerasWithoutPoint, compass, foldText, normalizeTag,
  regionOfPoint, senseLabels, suggestedTags, tagsInUse
} from '../../lib/organization';

type View = 'empresa' | 'regiao' | 'etiqueta';
const views: Array<{ id: View; label: string }> = [
  { id: 'empresa', label: 'Por empresa' }, { id: 'regiao', label: 'Por região' }, { id: 'etiqueta', label: 'Por etiqueta' }
];
const DRAG_TYPE = 'application/x-nuvmi-cameras';

const errorText = (e: unknown, fallback = 'Não deu certo. Tente de novo.') => (e instanceof Error && e.message ? e.message : fallback);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const statusText: Record<string, string> = { online: 'online', offline: 'sem sinal', error: 'com falha', draft: 'rascunho' };
const headingText = (c: Camera) => (c.address?.heading == null ? '—' : `${Math.round(c.address.heading)}° (${compass(c.address.heading)})`);
const unitNameOf = (companies: Company[], companyId: string | null | undefined, unitId: string | null | undefined) =>
  companies.find(c => c.id === companyId)?.units?.find(u => u.id === unitId)?.name ?? '';

/** Ordem dos pontos: unidade e depois nome. */
function sortPoints(points: CameraPoint[], companies: Company[]) {
  return [...points].sort((a, b) => {
    const ua = unitNameOf(companies, a.companyId, a.unitId), ub = unitNameOf(companies, b.companyId, b.unitId);
    return ua.localeCompare(ub, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR');
  });
}

interface UndoInfo { id: number; text: string; back: Array<[string, string | null]> }

export function OrganizationPage() {
  const { can, tier } = useMyPermissions();
  const camsQ = useVisibleCameras();
  const pointsQ = useCollection('points');
  const regionsQ = useCollection('regions');
  const companiesQ = useCollection('companies');
  if (!can('org.view')) {
    return (
      <div className="og-page">
        <PageHeader title="Organização das câmeras" description="Pontos, regiões e etiquetas das câmeras." />
        <EmptyState title="Sem acesso à organização" description="Seu perfil não inclui ver a organização das câmeras. Se precisar, peça ao administrador da empresa." />
      </div>
    );
  }
  if (camsQ.isLoading || pointsQ.isLoading || companiesQ.isLoading) return <Loading />;
  return <Organization cameras={camsQ.data} points={pointsQ.data} regions={regionsQ.data} companies={companiesQ.data}
    canEdit={can('org.edit')} canRegions={can('regions.edit') && (tier === 'plataforma' || tier === 'revenda')} />;
}

function Organization({ cameras, points, regions, companies, canEdit, canRegions }: {
  cameras: Camera[]; points: CameraPoint[]; regions: Region[]; companies: Company[]; canEdit: boolean; canRegions: boolean;
}) {
  const mobile = useIsMobile();
  const setQuery = useSetQuery();
  const org = useOrganizationActions();
  const { toast, openModal, closeModal, confirm } = useFeedback();
  const rawView = useQueryParam('visao') as View;
  const view: View = views.some(v => v.id === rawView) ? rawView : 'empresa';
  const pointParam = useQueryParam('ponto');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  // No celular a árvore começa fechada (só a empresa do ponto escolhido aberta), para o ponto aparecer logo.
  const [collapsed, setCollapsed] = useState<Set<string>>(() => {
    if (!mobile) return new Set();
    const open = points.find(p => p.id === pointParam)?.companyId
      ?? [...companies].sort((x, y) => x.name.localeCompare(y.name, 'pt-BR')).find(co => cameras.some(c => c.companyId === co.id && c.pointId))?.id;
    return new Set(companies.filter(c => c.id !== open).map(c => `co:${c.id}`));
  });
  const [dragCompany, setDragCompany] = useState<string | null>(null);
  const [undo, setUndo] = useState<UndoInfo | null>(null);
  const [dropKey, setDropKey] = useState<string | null>(null);
  const dragging = useRef<{ ids: string[]; companyId: string | null } | null>(null);
  const centerRef = useRef<HTMLElement>(null);
  const canDrag = canEdit && !mobile;

  // Empresas que aparecem: as das câmeras que a pessoa vê e as dos pontos que ela pode editar.
  const myCompanies = useMemo(() => companies.filter(co => cameras.some(c => c.companyId === co.id) || points.some(p => p.companyId === co.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')), [companies, cameras, points]);
  const pointIds = useMemo(() => new Set(points.map(p => p.id)), [points]);
  const noPoint = useMemo(() => camerasWithoutPoint(cameras, points), [cameras, points]);
  const ordered = useMemo(() => sortPoints(points, companies), [points, companies]);
  const treeOrder = useMemo(() => myCompanies.flatMap(co => ordered.filter(p => p.companyId === co.id)), [myCompanies, ordered]);
  const point = points.find(p => p.id === pointParam) ?? treeOrder.find(p => cameras.some(c => c.pointId === p.id)) ?? treeOrder[0] ?? null;
  const cameraById = (id: string) => cameras.find(c => c.id === id);
  const companyName = (id: string | null | undefined) => companies.find(c => c.id === id)?.name ?? '';

  // Some a seleção de câmeras que deixaram de existir (ou de ser vistas).
  useEffect(() => { setPicked(list => (list.every(id => cameras.some(c => c.id === id)) ? list : list.filter(id => cameras.some(c => c.id === id)))); }, [cameras]);
  useEffect(() => { if (!undo) return; const t = setTimeout(() => setUndo(u => (u?.id === undo.id ? null : u)), 12_000); return () => clearTimeout(t); }, [undo]);

  const q = foldText(search);
  const camMatches = (c: Camera) => !q || foldText(c.name).includes(q);
  const pointMatches = (p: CameraPoint) => !q || foldText(`${p.name} ${unitNameOf(companies, p.companyId, p.unitId)}`).includes(q);

  /* ---------- Ações ---------- */

  async function move(ids: string[], target: string | null) {
    const back = ids.map(id => [id, cameraById(id)?.pointId ?? null] as [string, string | null]).filter(([, from]) => (from ?? null) !== target);
    if (!back.length) { toast(target ? 'As câmeras já estão neste ponto.' : 'As câmeras já estão sem ponto.', 'info'); return; }
    const targetName = target ? points.find(p => p.id === target)?.name ?? 'o ponto' : null;
    try {
      await org.moveCameras(back.map(([id]) => id), target);
    } catch (e) { toast(errorText(e), 'danger'); return; }
    const who = back.length === 1 ? cameraById(back[0][0])?.name ?? 'Câmera' : plural(back.length, 'câmera', 'câmeras');
    const text = targetName ? `${who} ${back.length === 1 ? 'movida' : 'movidas'} para ${targetName}.` : `${who} ${back.length === 1 ? 'tirada' : 'tiradas'} do ponto.`;
    toast(`${text} A mudança foi registrada.`, 'success');
    setUndo({ id: Date.now(), text, back });
    setPicked(list => list.filter(id => !back.some(([x]) => x === id)));
  }

  async function undoMove(info: UndoInfo) {
    setUndo(null);
    const groups = new Map<string | null, string[]>();
    for (const [id, from] of info.back) groups.set(from, [...(groups.get(from) ?? []), id]);
    try {
      for (const [from, ids] of groups) await org.moveCameras(ids, from);
      toast('Mudança desfeita.', 'success');
    } catch (e) { toast(errorText(e), 'danger'); }
  }

  function openMove(ids: string[]) {
    const list = ids.map(cameraById).filter((c): c is Camera => !!c);
    if (!list.length) return;
    const cos = [...new Set(list.map(c => c.companyId ?? null))];
    if (cos.length > 1) {
      openModal({ title: 'Mover para…', body: <p>O ponto e a câmera precisam ser da mesma empresa. Marque câmeras de uma empresa só e tente de novo.</p>,
        footer: <Button variant="primary" onClick={closeModal}>Entendi</Button> });
      return;
    }
    const options = sortPoints(points.filter(p => p.companyId === cos[0]), companies);
    openModal({
      title: list.length === 1 ? `Mover ${list[0].name}` : `Mover ${list.length} câmeras`,
      body: <MoveForm cameras={list} options={options} companies={companies} onCancel={closeModal}
        onMove={target => { closeModal(); void move(list.map(c => c.id), target); }} />
    });
  }

  function openTags(ids: string[]) {
    const list = ids.map(cameraById).filter((c): c is Camera => !!c);
    if (!list.length) return;
    const all = [...new Set([...suggestedTags, ...tagsInUse(cameras, points)])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    openModal({
      title: list.length === 1 ? `Etiquetas de ${list[0].name}` : `Etiquetas de ${list.length} câmeras`,
      body: <TagForm cameras={list} all={all} onCancel={closeModal} onSave={async (add, remove) => {
        try {
          await org.tagCameras(list.map(c => c.id), add, remove);
          closeModal();
          toast('Etiquetas atualizadas.', 'success');
        } catch (e) { toast(errorText(e), 'danger'); }
      }} />
    });
  }

  function openRegion(region: Region | null) {
    openModal({
      title: region ? `Região ${region.name}` : 'Nova região', wide: true,
      body: <RegionForm region={region} companies={myCompanies} points={ordered} allCompanies={companies} onCancel={closeModal}
        onSave={async input => {
          try {
            await org.saveRegion(input, region?.id);
            closeModal();
            toast(region ? 'Região atualizada.' : 'Região criada.', 'success');
          } catch (e) { toast(errorText(e), 'danger'); }
        }} />
    });
  }

  function removeRegion(region: Region) {
    confirm({
      title: 'Apagar região', danger: true, label: 'Apagar região',
      body: `A região "${region.name}" deixa de existir. As câmeras e os pontos continuam iguais, e quem vê cada câmera não muda.`,
      onConfirm: async () => {
        try { await org.removeRegion(region.id); toast('Região apagada.', 'success'); } catch (e) { toast(errorText(e), 'danger'); }
      }
    });
  }

  const choosePoint = (id: string) => {
    setQuery({ ponto: id });
    if (mobile) requestAnimationFrame(() => centerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const toggle = (id: string) => setPicked(list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]));
  const toggleNode = (key: string) => setCollapsed(set => { const next = new Set(set); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  /* ---------- Arrastar ---------- */

  const dragStart = (e: DragEvent, cam: Camera) => {
    const ids = picked.includes(cam.id) ? picked : [cam.id];
    const companyIds = [...new Set(ids.map(id => cameraById(id)?.companyId ?? null))];
    dragging.current = { ids, companyId: companyIds.length === 1 ? companyIds[0] : '__mixed' };
    setDragCompany(dragging.current.companyId);
    e.dataTransfer.setData(DRAG_TYPE, ids.join(','));
    e.dataTransfer.setData('text/plain', ids.length === 1 ? cam.name : `${ids.length} câmeras`);
    e.dataTransfer.effectAllowed = 'move';
  };
  const dragEnd = () => { dragging.current = null; setDropKey(null); setDragCompany(null); };
  /** Alvo de soltar: um ponto (ou "sem ponto" da empresa) ou uma etiqueta. */
  const dropProps = (key: string, accept: () => boolean, onDrop: (ids: string[]) => void) => (!canDrag ? {} : {
    onDragOver: (e: DragEvent) => { if (!dragging.current || !accept()) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; if (dropKey !== key) setDropKey(key); },
    onDragLeave: (e: DragEvent) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDropKey(k => (k === key ? null : k)); },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      const ids = dragging.current?.ids ?? e.dataTransfer.getData(DRAG_TYPE).split(',').filter(Boolean);
      dragging.current = null; setDropKey(null); setDragCompany(null);
      if (ids.length) onDrop(ids);
    }
  });
  const pointDrop = (p: CameraPoint) => dropProps(`pt:${p.id}`, () => dragging.current?.companyId === p.companyId, ids => void move(ids, p.id));
  const noPointDrop = (companyId: string) => dropProps(`np:${companyId}`, () => dragging.current?.companyId === companyId, ids => void move(ids, null));
  const tagDrop = (tag: string) => dropProps(`tg:${tag}`, () => true, async ids => {
    try { await org.tagCameras(ids, [tag]); toast(`Etiqueta "${tag}" colocada em ${plural(ids.length, 'câmera', 'câmeras')}.`, 'success'); } catch (e) { toast(errorText(e), 'danger'); }
  });

  /* ---------- Árvore ---------- */

  const camRow = (c: Camera, sub?: ReactNode) => (
    <li key={c.id} className={cx('og-cam', picked.includes(c.id) && 'on')} draggable={canDrag} onDragStart={canDrag ? e => dragStart(e, c) : undefined} onDragEnd={canDrag ? dragEnd : undefined}>
      {canEdit && <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} aria-label={`Marcar ${c.name}`} />}
      {canDrag && <span className="og-grip" aria-hidden="true">⋮⋮</span>}
      <span className={`og-dot og-${c.status}`} title={statusText[c.status] ?? c.status} aria-hidden="true" />
      <button type="button" className="og-cam-name" onClick={() => c.pointId && pointIds.has(c.pointId) ? choosePoint(c.pointId) : undefined} disabled={!c.pointId || !pointIds.has(c.pointId)}>
        <span>{c.name}</span>{sub && <small>{sub}</small>}
        <span className="sr-only">, {statusText[c.status] ?? c.status}</span>
      </button>
      {canEdit && <button type="button" className="icon-button og-cam-more" aria-label={`Mover ${c.name} para…`} title="Mover para…" onClick={() => openMove([c.id])}><Icon name="more" size={16} /></button>}
    </li>
  );

  const pointNode = (p: CameraPoint, opts: { showCompany?: boolean } = {}) => {
    const cams = camerasOfPoint(cameras, p.id).filter(c => camMatches(c) || pointMatches(p));
    if (q && !cams.length && !pointMatches(p)) return null;
    const unit = unitNameOf(companies, p.companyId, p.unitId);
    const key = `pt:${p.id}`;
    const open = !collapsed.has(key) || !!q;
    return (
      <li key={p.id} className="og-node">
        <div className={cx('og-point-row', point?.id === p.id && 'active', dropKey === key && 'drop')} {...pointDrop(p)}>
          <button type="button" className="og-twist" aria-expanded={open} aria-label={`${open ? 'Fechar' : 'Abrir'} ${p.name}`} onClick={() => toggleNode(key)}><Icon name={open ? 'chevron' : 'chevronRight'} size={14} /></button>
          <button type="button" className="og-point-name" aria-current={point?.id === p.id ? 'true' : undefined} onClick={() => choosePoint(p.id)}>
            <Icon name="target" size={15} />
            <span><strong>{p.name}</strong><small>{[opts.showCompany ? companyName(p.companyId) : '', unit].filter(Boolean).join(' · ') || 'Sem unidade'}</small></span>
          </button>
          <span className="og-count">{camerasOfPoint(cameras, p.id).length}</span>
        </div>
        {open && (cams.length
          ? <ul className="og-cams">{cams.map(c => camRow(c))}</ul>
          : <p className="og-empty-point">{canDrag ? 'Nenhuma câmera. Arraste uma câmera para cá.' : 'Nenhuma câmera neste ponto.'}</p>)}
      </li>
    );
  };

  const noPointNode = (companyId: string) => {
    const cams = cameras.filter(c => c.companyId === companyId && (!c.pointId || !pointIds.has(c.pointId)) && camMatches(c));
    if (!cams.length && dragCompany !== companyId) return null;
    const key = `np:${companyId}`;
    return (
      <li key={key} className="og-node">
        <div className={cx('og-point-row og-nopoint', dropKey === key && 'drop')} {...noPointDrop(companyId)}>
          <span className="og-twist" aria-hidden="true" />
          <span className="og-point-name og-static"><Icon name="alert" size={15} /><span><strong>Sem ponto</strong><small>{dragCompany === companyId ? 'Solte aqui para tirar do ponto' : 'Escolha um ponto para cada uma'}</small></span></span>
          <span className="og-count">{cams.length}</span>
        </div>
        {cams.length > 0 && <ul className="og-cams">{cams.map(c => camRow(c))}</ul>}
      </li>
    );
  };

  const group = (key: string, title: ReactNode, meta: ReactNode, children: ReactNode, extra?: object) => {
    const open = !collapsed.has(key) || !!q;
    return (
      <li key={key} className="og-group">
        <div className={cx('og-group-row', dropKey === key && 'drop')} {...extra}>
          <button type="button" className="og-group-btn" aria-expanded={open} onClick={() => toggleNode(key)}>
            <Icon name={open ? 'chevron' : 'chevronRight'} size={15} /><strong>{title}</strong>
          </button>
          <span className="og-group-meta">{meta}</span>
        </div>
        {open && <ul className="og-points">{children}</ul>}
      </li>
    );
  };

  let tree: ReactNode;
  if (view === 'empresa') {
    tree = myCompanies.map(co => {
      const pts = ordered.filter(p => p.companyId === co.id).map(p => pointNode(p)).filter(Boolean);
      const np = noPointNode(co.id);
      if (q && !pts.length && !np) return null;
      return group(`co:${co.id}`, co.name, plural(cameras.filter(c => c.companyId === co.id).length, 'câmera', 'câmeras'), <>{pts}{np}</>);
    });
  } else if (view === 'regiao') {
    const inRegion = (p: CameraPoint, r: Region) => regionOfPoint(p, regions)?.id === r.id || (!regionOfPoint(p, regions) && r.companyIds.includes(p.companyId));
    const loose = ordered.filter(p => !regions.some(r => inRegion(p, r)));
    tree = <>
      {regions.map(r => {
        const pts = ordered.filter(p => inRegion(p, r)).map(p => pointNode(p, { showCompany: true })).filter(Boolean);
        if (q && !pts.length) return null;
        return group(`rg:${r.id}`, r.name, plural(camerasOfRegion(r, cameras, points).length, 'câmera', 'câmeras'),
          pts.length ? pts : <li className="og-empty-point">Nenhum ponto nesta região.</li>);
      })}
      {loose.length > 0 && group('rg:none', 'Sem região', plural(loose.length, 'ponto', 'pontos'), loose.map(p => pointNode(p, { showCompany: true })).filter(Boolean))}
    </>;
  } else {
    const tags = tagsInUse(cameras, points);
    tree = tags.length ? tags.map(t => {
      const cams = camerasWithTag(t, cameras, points).filter(camMatches);
      if (q && !cams.length && !foldText(t).includes(q)) return null;
      return group(`tg:${t}`, t, plural(cams.length, 'câmera', 'câmeras'),
        cams.map(c => camRow(c, [points.find(p => p.id === c.pointId)?.name ?? 'sem ponto', companyName(c.companyId)].filter(Boolean).join(' · '))), tagDrop(t));
    }) : <li className="og-empty-point">Nenhuma etiqueta em uso ainda.</li>;
  }

  /* ---------- Tela ---------- */

  const pickedCams = picked.map(cameraById).filter((c): c is Camera => !!c);
  const noPointPicked = noPoint.filter(c => picked.includes(c.id));
  const allNoPoint = noPoint.length > 0 && noPointPicked.length === noPoint.length;

  return (
    <div className="og-page">
      <PageHeader title="Organização das câmeras"
        description={canEdit
          ? (mobile ? 'Use “Mover para…” em cada câmera. O ponto guarda o endereço e a posição no mapa.' : 'Arraste uma câmera para outro ponto. O ponto guarda o endereço e a posição no mapa.')
          : 'Veja onde fica cada câmera: o ponto, o endereço e a posição no mapa.'}
        actions={<>
          {canRegions && <Button icon="plus" onClick={() => openRegion(null)}>Região</Button>}
          {canEdit && <Button icon="plus" variant="primary" to="/organizacao/pontos/novo">Novo ponto</Button>}
        </>} />

      <div className="og-toolbar">
        <div className="og-seg" role="group" aria-label="Organizar por">
          {views.map(v => <button key={v.id} type="button" aria-pressed={view === v.id} className={cx(view === v.id && 'on')} onClick={() => setQuery({ visao: v.id === 'empresa' ? '' : v.id })}>{v.label}</button>)}
        </div>
        {!canEdit && <span className="og-readonly"><Icon name="eye" size={15} />Somente leitura</span>}
      </div>

      {undo && (
        <div className="og-undo" role="status">
          <Icon name="checkCircle" size={16} /><span>{undo.text}</span>
          <Button className="btn-sm" icon="refresh" onClick={() => void undoMove(undo)}>Desfazer</Button>
          <button type="button" className="icon-button" aria-label="Fechar aviso" onClick={() => setUndo(null)}><Icon name="x" size={14} /></button>
        </div>
      )}

      {canEdit && pickedCams.length > 0 && (
        <div className="og-batch" role="region" aria-label="Câmeras marcadas">
          <strong>{plural(pickedCams.length, 'selecionada', 'selecionadas')}</strong>
          <span className="og-batch-names">{pickedCams.slice(0, 3).map(c => c.name).join(', ')}{pickedCams.length > 3 ? '…' : ''}</span>
          <div className="og-batch-actions">
            <Button className="btn-sm" variant="primary" icon="layers" onClick={() => openMove(picked)}>Mover para…</Button>
            <Button className="btn-sm" icon="filter" onClick={() => openTags(picked)}>Etiqueta</Button>
            <Button className="btn-sm" variant="ghost" onClick={() => setPicked([])}>Limpar</Button>
          </div>
        </div>
      )}

      <div className="og-grid">
        <section className="card og-tree-card" aria-label="Árvore das câmeras">
          <div className="og-search">
            <Icon name="search" size={15} />
            <input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar câmera ou ponto" aria-label="Buscar câmera ou ponto" />
          </div>
          <ul className="og-tree">{tree}</ul>
          <p className="og-foot">Empresa › Unidade › <strong>Ponto</strong> › Câmera. O ponto é o lugar físico (um portão, um poste, um cruzamento); a unidade continua igual.</p>
        </section>

        <section className="og-center" ref={centerRef} aria-label="Ponto escolhido">
          {point
            ? <PointPanel point={point} cameras={camerasOfPoint(cameras, point.id)} points={points} regions={regions} companies={companies} canEdit={canEdit}
                dropActive={dropKey === `center:${point.id}`}
                drop={dropProps(`center:${point.id}`, () => dragging.current?.companyId === point.companyId, ids => void move(ids, point.id))}
                onMove={id => openMove([id])} onRemove={id => void move([id], null)} />
            : <div className="card"><EmptyState title="Nenhum ponto ainda" description="O ponto é o lugar físico que junta as câmeras: um portão, um poste, um cruzamento."
                action={canEdit ? <Button icon="plus" variant="primary" to="/organizacao/pontos/novo">Novo ponto</Button> : undefined} /></div>}
        </section>

        <aside className="og-side" aria-label="Pendências e regiões">
          <section className="card og-nopoint-card">
            <div className="og-card-head">
              <h2>Câmeras sem ponto</h2>
              <Badge tone={noPoint.length ? 'warning' : 'success'}>{noPoint.length}</Badge>
            </div>
            {noPoint.length ? <>
              {canEdit && (
                <label className="og-checkall">
                  <input type="checkbox" checked={allNoPoint} onChange={() => setPicked(list => (allNoPoint ? list.filter(id => !noPoint.some(c => c.id === id)) : [...new Set([...list, ...noPoint.map(c => c.id)])]))} />
                  Marcar todas
                </label>
              )}
              <ul className="og-nopoint-list">
                {noPoint.map(c => {
                  const p = c.pointId ? points.find(x => x.id === c.pointId) : null;
                  return (
                    <li key={c.id} className={cx('og-np', picked.includes(c.id) && 'on')} draggable={canDrag} onDragStart={canDrag ? e => dragStart(e, c) : undefined} onDragEnd={canDrag ? dragEnd : undefined}>
                      {canEdit && <input type="checkbox" checked={picked.includes(c.id)} onChange={() => toggle(c.id)} aria-label={`Marcar ${c.name}`} />}
                      <span><strong>{c.name}</strong><small>{companyName(c.companyId)} · {p ? `ponto ${p.name} sem endereço` : 'sem ponto'}</small></span>
                      {canEdit && <button type="button" className="icon-button" aria-label={`Mover ${c.name} para…`} title="Mover para…" onClick={() => openMove([c.id])}><Icon name="more" size={16} /></button>}
                    </li>
                  );
                })}
              </ul>
              {canEdit && noPointPicked.length > 0 && (
                <div className="og-np-actions">
                  <span>{plural(noPointPicked.length, 'marcada', 'marcadas')}</span>
                  <Button className="btn-sm" variant="primary" onClick={() => openMove(noPointPicked.map(c => c.id))}>Mover para…</Button>
                  <Button className="btn-sm" onClick={() => openTags(noPointPicked.map(c => c.id))}>Etiqueta</Button>
                </div>
              )}
              <p className="og-note">Sem ponto ou com ponto sem endereço. Elas também aparecem em Saúde das câmeras.</p>
            </> : <p className="og-note">Todas as câmeras têm ponto com endereço.</p>}
          </section>

          <section className="card og-regions-card">
            <div className="og-card-head">
              <h2>Regiões</h2>
              {canRegions && <Button className="btn-sm" icon="plus" onClick={() => openRegion(null)}>Nova</Button>}
            </div>
            {regions.length ? (
              <ul className="og-regions">
                {regions.map(r => {
                  const n = camerasOfRegion(r, cameras, points).length;
                  const cos = new Set([...r.companyIds, ...points.filter(p => regionOfPoint(p, regions)?.id === r.id).map(p => p.companyId)]);
                  return (
                    <li key={r.id}>
                      <button type="button" className="og-region-name" onClick={() => setQuery({ visao: 'regiao' })}>
                        <strong>{r.name}</strong><small>{plural(cos.size, 'empresa', 'empresas')} · {plural(n, 'câmera', 'câmeras')}</small>
                      </button>
                      {canRegions && <span className="og-region-actions">
                        <button type="button" className="icon-button" aria-label={`Editar a região ${r.name}`} title="Editar" onClick={() => openRegion(r)}><Icon name="edit" size={15} /></button>
                        <button type="button" className="icon-button" aria-label={`Apagar a região ${r.name}`} title="Apagar" onClick={() => removeRegion(r)}><Icon name="trash" size={15} /></button>
                      </span>}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="og-note">Nenhuma região.</p>}
            <p className="og-note">Região só agrupa, para relatórios e mapa. Quem vê cada câmera continua decidido pela empresa, unidade e grupos.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

/* ---------- Ponto escolhido ---------- */

function PointPanel({ point, cameras, points, regions, companies, canEdit, drop, dropActive, onMove, onRemove }: {
  point: CameraPoint; cameras: Camera[]; points: CameraPoint[]; regions: Region[]; companies: Company[]; canEdit: boolean;
  drop: object; dropActive: boolean; onMove: (id: string) => void; onRemove: (id: string) => void;
}) {
  const company = companies.find(c => c.id === point.companyId);
  const unit = unitNameOf(companies, point.companyId, point.unitId);
  const region = regionOfPoint(point, regions);
  const address = addressLine(point.address);
  const scene = point.photoUrl?.startsWith('scene:') ? Number(point.photoUrl.slice(6)) % 4 : null;
  const geo = useMemo(() => camerasToGeo(cameras, points, companies), [cameras, points, companies]);
  return (
    <article className={cx('card og-point', dropActive && 'drop')} {...drop}>
      <header className="og-point-head">
        <span className="og-point-icon" aria-hidden="true"><Icon name="target" size={18} /></span>
        <div>
          <h2>{point.name}</h2>
          <p>Ponto · {[company?.name, unit || 'sem unidade'].filter(Boolean).join(' · ')}</p>
        </div>
        {canEdit && <Button icon="edit" to={`/organizacao/pontos/${encodeURIComponent(point.id)}`}>Editar ponto</Button>}
      </header>
      <div className="og-point-body">
        <dl className="og-facts">
          <div><dt>Endereço</dt><dd>{address ? <>{address}{point.address.cep && <span className="og-sub">CEP {point.address.cep}</span>}</> : <span className="og-missing">Sem endereço</span>}</dd></div>
          <div><dt>Posição</dt><dd className="mono">{point.lat != null && point.lng != null ? `${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}` : <span className="og-missing">Sem posição</span>}</dd></div>
          <div><dt>Região</dt><dd>{region?.name ?? <span className="muted">Sem região</span>}</dd></div>
          <div><dt>Etiquetas</dt><dd>{point.tags.length ? <span className="og-tags">{point.tags.map(t => <span key={t} className="og-tag">{t}</span>)}</span> : <span className="muted">Nenhuma</span>}</dd></div>
          {point.note && <div><dt>Observação</dt><dd>{point.note}</dd></div>}
        </dl>
        <div className="og-media">
          {scene !== null && (
            <figure className="og-photo">
              <div className={`camera-scene scene-${scene}`} role="img" aria-label={`Foto ilustrativa do local ${point.name}`} />
              <figcaption>Foto do local · ilustrativa</figcaption>
            </figure>
          )}
          <div className="og-map"><CameraMap cameras={geo} compact showCones height={scene !== null ? 170 : 230} label={`Mapa do ponto ${point.name}`} /></div>
        </div>
      </div>
      <div className="og-point-cams">
        <h3>{cameras.length ? `Câmeras do ponto (${cameras.length})` : 'Câmeras do ponto'}</h3>
        {cameras.length ? (
          <ul className="og-cam-list">
            <li className="og-cam-list-head" aria-hidden="true"><span>Câmera</span><span>Direção</span><span>Sentido de quem passa</span><span>Posição</span></li>
            {cameras.map(c => (
              <li key={c.id}>
                <span className="og-cl-name"><Link to={`/cameras/${encodeURIComponent(c.id)}`} className="og-cam-link">{c.name}</Link><small><span className={`og-dot og-${c.status}`} aria-hidden="true" />{c.manufacturer || c.model} · {statusText[c.status] ?? c.status}</small>
                  {canEdit && <span className="og-cl-actions">
                    <button type="button" className="og-textbtn" onClick={() => onMove(c.id)}>Mover para…</button>
                    <button type="button" className="og-textbtn" onClick={() => onRemove(c.id)}>Tirar do ponto</button>
                  </span>}
                </span>
                <span data-label="Direção">{headingText(c)}</span>
                <span data-label="Sentido">{c.sense ? cap(senseLabels[c.sense]) : <span className="muted">Não informado</span>}</span>
                <span data-label="Posição">{c.fineTune ? <Badge tone="info">Ajuste fino</Badge> : <span className="muted">Do ponto</span>}</span>
              </li>
            ))}
          </ul>
        ) : <p className="og-note">{canEdit ? 'Nenhuma câmera neste ponto. Arraste uma câmera da árvore ou use “Mover para…”.' : 'Nenhuma câmera neste ponto.'}</p>}
        <p className="og-note">As câmeras herdam o endereço e a posição do ponto (menos as com ajuste fino). A direção e o sentido ficam em cada câmera e são usados na busca de placas e no Movimento.</p>
      </div>
    </article>
  );
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/* ---------- Janelas ---------- */

function MoveForm({ cameras, options, companies, onMove, onCancel }: {
  cameras: Camera[]; options: CameraPoint[]; companies: Company[]; onMove: (target: string | null) => void; onCancel: () => void;
}) {
  const current = [...new Set(cameras.map(c => c.pointId ?? null))];
  const [target, setTarget] = useState<string>('');
  const single = cameras.length === 1 ? cameras[0] : null;
  const newHref = `/organizacao/pontos/novo?${new URLSearchParams({
    empresa: cameras[0]?.companyId ?? '', ...(single?.unitId ? { unidade: single.unitId } : {}), ...(single ? { camera: single.id } : {}), voltar: '/organizacao'
  })}`;
  return (
    <form className="og-move" onSubmit={e => { e.preventDefault(); if (target) onMove(target === '__none' ? null : target); }}>
      <p>{single ? `Escolha o novo ponto de ${single.name}.` : `Escolha o ponto das ${cameras.length} câmeras.`} Só aparecem pontos de {companies.find(c => c.id === cameras[0]?.companyId)?.name ?? 'mesma empresa'}.</p>
      <fieldset className="og-move-list">
        <legend className="sr-only">Ponto</legend>
        {options.map(p => {
          const here = current.length === 1 && current[0] === p.id;
          return (
            <label key={p.id} className={cx('og-move-opt', target === p.id && 'on')}>
              <input type="radio" name="og-target" value={p.id} checked={target === p.id} disabled={here} onChange={() => setTarget(p.id)} />
              <span><strong>{p.name}</strong><small>{[unitNameOf(companies, p.companyId, p.unitId) || 'Sem unidade', addressLine(p.address) || 'sem endereço'].join(' · ')}{here ? ' · ponto atual' : ''}</small></span>
            </label>
          );
        })}
        <label className={cx('og-move-opt', target === '__none' && 'on')}>
          <input type="radio" name="og-target" value="__none" checked={target === '__none'} disabled={current.length === 1 && current[0] === null} onChange={() => setTarget('__none')} />
          <span><strong>Sem ponto</strong><small>A câmera vai para “Câmeras sem ponto”.</small></span>
        </label>
      </fieldset>
      <Link className="link og-move-new" to={newHref}><Icon name="plus" size={14} /> Criar um ponto novo</Link>
      <div className="og-modal-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={!target}>Mover</Button>
      </div>
    </form>
  );
}

function TagForm({ cameras, all, onSave, onCancel }: { cameras: Camera[]; all: string[]; onSave: (add: string[], remove: string[]) => Promise<void>; onCancel: () => void }) {
  const present = [...new Set(cameras.flatMap(c => c.tags ?? []))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [chosen, setChosen] = useState<string[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const list = mode === 'add' ? [...new Set([...all, ...chosen])] : present;
  const toggle = (t: string) => setChosen(c => (c.includes(t) ? c.filter(x => x !== t) : [...c, t]));
  const addText = () => { const t = normalizeTag(text); if (t && !chosen.includes(t)) setChosen(c => [...c, t]); setText(''); };
  const submit = async () => {
    const extra = normalizeTag(text);
    const tags = [...new Set([...chosen, ...(extra && mode === 'add' ? [extra] : [])])];
    if (!tags.length) return;
    setBusy(true);
    await onSave(mode === 'add' ? tags : [], mode === 'remove' ? tags : []);
    setBusy(false);
  };
  return (
    <form className="og-tagform" onSubmit={e => { e.preventDefault(); void submit(); }}>
      <div className="og-seg og-seg-sm" role="group" aria-label="O que fazer">
        <button type="button" aria-pressed={mode === 'add'} className={cx(mode === 'add' && 'on')} onClick={() => { setMode('add'); setChosen([]); }}>Colocar etiqueta</button>
        <button type="button" aria-pressed={mode === 'remove'} className={cx(mode === 'remove' && 'on')} onClick={() => { setMode('remove'); setChosen([]); }} disabled={!present.length}>Tirar etiqueta</button>
      </div>
      <div className="chips og-tag-chips" role="group" aria-label="Etiquetas">
        {list.map(t => <button key={t} type="button" className={cx('chip', chosen.includes(t) && 'active')} aria-pressed={chosen.includes(t)} onClick={() => toggle(t)}>{chosen.includes(t) && <Icon name="check" size={12} />} {t}</button>)}
        {!list.length && <p className="og-note">Estas câmeras não têm etiqueta.</p>}
      </div>
      {mode === 'add' && (
        <div className="og-tag-new">
          <label className="field-label" htmlFor="og-tag-text">Etiqueta nova</label>
          <div className="og-inline">
            <input id="og-tag-text" className="field-control" value={text} maxLength={32} placeholder="ex.: entrada de serviço" onChange={e => setText(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addText(); } }} />
            <Button onClick={addText} disabled={!normalizeTag(text)}>Incluir</Button>
          </div>
        </div>
      )}
      <p className="og-note">Etiqueta só agrupa (relatórios, mapa, seletor “Onde”). Não muda quem vê a câmera.</p>
      <div className="og-modal-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={busy || (!chosen.length && !(mode === 'add' && normalizeTag(text)))}>{mode === 'add' ? 'Colocar' : 'Tirar'}</Button>
      </div>
    </form>
  );
}

function RegionForm({ region, companies, allCompanies, points, onSave, onCancel }: {
  region: Region | null; companies: Company[]; allCompanies: Company[]; points: CameraPoint[];
  onSave: (input: { name: string; companyIds: string[]; pointIds: string[] }) => Promise<void>; onCancel: () => void;
}) {
  const [name, setName] = useState(region?.name ?? '');
  const [companyIds, setCompanyIds] = useState<string[]>(region?.companyIds ?? []);
  const [pointIds, setPointIds] = useState<string[]>(region ? points.filter(p => p.regionId === region.id || region.pointIds.includes(p.id)).map(p => p.id) : []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const flip = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);
  const submit = async () => {
    if (name.trim().length < 2) { setError('Dê um nome à região (ex.: Goiânia · Sul).'); document.getElementById('og-region-name')?.focus(); return; }
    setError(''); setBusy(true);
    await onSave({ name: name.trim(), companyIds, pointIds });
    setBusy(false);
  };
  return (
    <form className="og-regionform" onSubmit={e => { e.preventDefault(); void submit(); }} noValidate>
      <div className="field">
        <label className="field-label" htmlFor="og-region-name">Nome da região <span className="required">*</span></label>
        <input id="og-region-name" className="field-control" value={name} maxLength={60} placeholder="ex.: Goiânia · Sul" aria-invalid={!!error} onChange={e => setName(e.target.value)} />
        {error && <p className="og-field-error" role="alert">{error}</p>}
      </div>
      <fieldset className="og-region-box">
        <legend>Empresas inteiras</legend>
        <p className="og-note">Todas as câmeras da empresa entram na região.</p>
        <div className="og-checks">
          {companies.map(co => <label key={co.id} className="checkbox-field"><input type="checkbox" checked={companyIds.includes(co.id)} onChange={() => setCompanyIds(l => flip(l, co.id))} />{co.name}</label>)}
        </div>
      </fieldset>
      <fieldset className="og-region-box">
        <legend>Pontos</legend>
        <p className="og-note">Ou escolha só alguns pontos. Um ponto fica em uma região só.</p>
        {companies.map(co => {
          const pts = points.filter(p => p.companyId === co.id);
          if (!pts.length) return null;
          return (
            <div key={co.id} className="og-region-co">
              <strong>{co.name}</strong>
              <div className="og-checks">
                {pts.map(p => <label key={p.id} className="checkbox-field"><input type="checkbox" checked={pointIds.includes(p.id)} onChange={() => setPointIds(l => flip(l, p.id))} />
                  {p.name}<small className="muted"> · {unitNameOf(allCompanies, p.companyId, p.unitId) || 'sem unidade'}</small></label>)}
              </div>
            </div>
          );
        })}
      </fieldset>
      <p className="og-note">Região só agrupa. Não muda quem vê as câmeras.</p>
      <div className="og-modal-actions">
        <Button onClick={onCancel}>Cancelar</Button>
        <Button type="submit" variant="primary" disabled={busy}>{region ? 'Salvar região' : 'Criar região'}</Button>
      </div>
    </form>
  );
}
