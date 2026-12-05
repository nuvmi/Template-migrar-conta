// Mosaicos: lista (/mosaicos), detalhes (/mosaicos/:id) e formulário (/mosaicos/novo, /mosaicos/:id/editar).
// Conversão de mosaicsPage, mosaicDetails e mosaicForm em web/operacao.js e mobile/operacao.js.
import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions, useItem } from '../../api/hooks';
import type { Camera, Mosaic } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading, PageHeader, SelectField, TextField } from '../../components/ui';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { cx, filterRows } from '../../lib/core';
import {
  Back, FeedPanel, Missing, SearchQuery, SimulationNote, StatusBadge, ToggleButton, VideoGrid,
  cameraPath, formMessage, isDemo, layouts, mobileLayouts, mosaicPath, pad2, validLayout
} from './shared';

function FavoriteButton({ mosaic }: { mosaic: Mosaic }) {
  const { update } = useCollectionActions('mosaics');
  const { can } = useMyPermissions();
  const { toast } = useFeedback();
  const toggle = async () => {
    const favorite = !mosaic.favorite;
    try {
      await update(mosaic.id, { favorite });
      toast(favorite ? 'Mosaico adicionado aos favoritos.' : 'Mosaico removido dos favoritos.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível alterar o favorito.', 'danger');
    }
  };
  if (!can('mosaics.manage')) return null;
  return (
    <button type="button" className={cx('op-toggle', mosaic.favorite && 'active')} aria-pressed={Boolean(mosaic.favorite)} onClick={toggle}>
      <Icon name={mosaic.favorite ? 'check' : 'plus'} size={16} />{mosaic.favorite ? 'Favorito' : 'Favoritar'}
    </button>
  );
}

const findCamera = (cameras: Camera[], id: string | undefined) => (id ? cameras.find(camera => camera.id === id) : undefined);

/** Posições do mosaico sem as câmeras que a pessoa não vê: elas somem da grade, sem deixar vaga com o nome. */
const visibleSlots = (mosaic: Mosaic, isHidden: (id: string) => boolean) => mosaic.cameras.filter(id => !isHidden(id));

function MosaicOverview({ layout, slots, cameras }: { layout: number; slots: string[]; cameras: Camera[] }) {
  return (
    <div className={`op-mosaic-diagram op-mosaic-diagram-${layout}`} aria-hidden="true">
      {Array.from({ length: layout }, (_, index) => {
        const camera = findCamera(cameras, slots[index]);
        return <span key={index} className={cx('op-mosaic-cell', camera && 'op-mosaic-cell-filled')}>{camera && <Icon name="camera" size={18} />}</span>;
      })}
    </div>
  );
}

export function MosaicosPage() {
  const mobile = useIsMobile();
  const { data: all } = useCollection('mosaics');
  const { data: cameras, isHidden } = useVisibleCameras();
  const setQuery = useSetQuery();
  const q = useQueryParam('q'), filter = useQueryParam('filter');
  const rows = filterRows(all, q, ['name'])
    .filter(mosaic => filter !== 'favorite' || mosaic.favorite)
    .sort((a, b) => Number(b.favorite) - Number(a.favorite));
  const { can } = useMyPermissions();
  const newButton = can('mosaics.manage') ? <Button variant="primary" to="/mosaicos/novo" icon="plus">Novo mosaico</Button> : undefined;
  return (
    <div className="section-stack">
      <PageHeader title="Mosaicos" description={`Salve combinações de câmeras para abrir o mesmo painel com um ${mobile ? 'toque' : 'clique'}.`} actions={newButton} />
      <Card title="Painéis salvos" action={<Badge>{String(rows.length)}</Badge>}>
        <div className="op-toolbar op-mosaic-toolbar">
          <SearchQuery placeholder="Buscar mosaico" />
          <div className="segmented op-view-toggle" aria-label="Filtrar mosaicos">
            <ToggleButton label="Todos" icon="layout" selected={filter !== 'favorite'} onClick={() => setQuery({ filter: '' })} />
            <ToggleButton label="Favoritos" icon="check" selected={filter === 'favorite'} onClick={() => setQuery({ filter: 'favorite' })} />
          </div>
        </div>
        {rows.length ? (
          <div className="op-mosaic-grid">
            {rows.map(mosaic => {
              const layout = validLayout(mosaic.layout);
              const slots = visibleSlots(mosaic, isHidden);
              const count = slots.slice(0, layout).filter(id => findCamera(cameras, id)).length;
              return (
                <article key={mosaic.id} className="op-mosaic-item">
                  <Link className="op-mosaic-art" to={mosaicPath(mosaic.id)} aria-label={'Abrir ' + mosaic.name}><MosaicOverview layout={layout} slots={slots} cameras={cameras} /></Link>
                  <div className="op-mosaic-copy">
                    <div><h3><Link to={mosaicPath(mosaic.id)}>{mosaic.name}</Link></h3><p>{count} de {layout} posições ocupadas</p></div>
                    <FavoriteButton mosaic={mosaic} />
                  </div>
                </article>
              );
            })}
          </div>
        ) : <EmptyState title="Nenhum mosaico encontrado" description="Mude o filtro ou crie um novo painel." action={newButton} />}
      </Card>
    </div>
  );
}

export function MosaicDetailPage() {
  const mobile = useIsMobile();
  const { id } = useParams();
  const { data: mosaic, isLoading } = useItem('mosaics', id);
  const { data: cameras, isLoading: loadingCameras, isHidden } = useVisibleCameras();
  const { can } = useMyPermissions();
  if (isLoading || loadingCameras) return <Loading />;
  if (!mosaic) return <div className="section-stack"><Missing kind="Mosaico" to="/mosaicos" /></div>;
  const layout = validLayout(mosaic.layout);
  const entries = visibleSlots(mosaic, isHidden).map(cid => findCamera(cameras, cid));
  const count = entries.slice(0, layout).filter(Boolean).length;
  return (
    <div className="section-stack">
      <Back to="/mosaicos" label="Todos os mosaicos" />
      <PageHeader title={mosaic.name} description={isDemo() ? 'Painel de câmeras salvo nesta demonstração.' : 'Painel de câmeras salvo.'}
        actions={<><FavoriteButton mosaic={mosaic} />{can('mosaics.manage') && <Button variant="primary" to={mosaicPath(mosaic.id) + '/editar'} icon="edit">Editar mosaico</Button>}</>} />
      <div className="op-live-layout">
        <FeedPanel showLabel={mobile} toolbar={fullscreen => (
          <div className="op-live-toolbar">
            <div className="op-live-toolbar-title"><span><Icon name="layout" size={18} /></span>
              <div><strong>Composição do painel</strong><small>{count} de {layout} posições ocupadas</small></div></div>
            <div className="op-view-tools">{fullscreen}</div>
          </div>
        )}>
          <VideoGrid entries={entries} layout={layout} inspect />
          {isDemo() && <SimulationNote>Cenas de referência da demonstração.</SimulationNote>}
        </FeedPanel>
        <Card title="Posições do mosaico" action={<Badge>{layout + ' posições'}</Badge>}>
          <ol className="op-slot-summary">
            {Array.from({ length: layout }, (_, index) => {
              const camera = entries[index];
              return (
                <li key={index}><span className="op-slot-num mono">{pad2(index + 1)}</span>
                  {camera ? <><Link to={cameraPath(camera.id)}><strong>{camera.name}</strong><small>{camera.unit}</small></Link><StatusBadge camera={camera} /></>
                    : <span className="muted">Posição livre</span>}
                </li>
              );
            })}
          </ol>
        </Card>
      </div>
    </div>
  );
}

export function MosaicFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { data: existing, isLoading } = useItem('mosaics', id);
  const { isLoading: loadingCameras } = useVisibleCameras();
  if ((editing && isLoading) || loadingCameras) return <Loading />;
  if (editing && !existing) return <div className="section-stack"><Missing kind="Mosaico" to="/mosaicos" /></div>;
  const mosaic: Mosaic = existing ?? { id: '', name: '', layout: 4, cameras: [], favorite: false };
  return <MosaicForm key={mosaic.id || 'novo'} mosaic={mosaic} editing={editing} />;
}

function MosaicForm({ mosaic, editing }: { mosaic: Mosaic; editing: boolean }) {
  const mobile = useIsMobile();
  const demo = isDemo();
  const { data: cameras, isHidden } = useVisibleCameras();
  const actions = useCollectionActions('mosaics');
  const { toast, confirm } = useFeedback();
  const navigate = useNavigate();
  const returnPath = editing ? mosaicPath(mosaic.id) : '/mosaicos';
  const [layout, setLayout] = useState(validLayout(mosaic.layout));
  // Câmeras que a pessoa não vê ficam fora das posições, mas continuam salvas no fim do mosaico para quem as vê.
  const [kept] = useState(() => mosaic.cameras.filter(cid => isHidden(cid)));
  const [slots, setSlots] = useState(() => { const own = visibleSlots(mosaic, isHidden); return Array.from({ length: 9 }, (_, i) => own[i] || ''); });
  const cameraOptions = [{ value: '', label: 'Posição livre' }, ...cameras.map(camera => ({ value: camera.id, label: camera.name + ' · ' + camera.unit }))];
  const entries = slots.slice(0, layout).map(cid => findCamera(cameras, cid));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    const name = String(values.name || '').trim();
    const size = validLayout(values.layout);
    const selected = Array.from({ length: size }, (_, index) => String(values['slot' + (index + 1)] || ''));
    if (!name) return formMessage(form, 'name', 'Preencha o nome do mosaico.', toast);
    if (!selected.some(Boolean)) return formMessage(form, 'slot1', 'Selecione pelo menos uma câmera.', toast);
    const invalid = selected.findIndex((cid, index) => cid && (!findCamera(cameras, cid) || selected.indexOf(cid) !== index));
    if (invalid !== -1) return formMessage(form, 'slot' + (invalid + 1), 'Escolha uma câmera disponível que ainda não esteja no mosaico.', toast);
    const last = selected.reduce((acc, cid, index) => (cid ? index : acc), -1);
    const data = { name, layout: size, cameras: [...selected.slice(0, last + 1), ...kept], favorite: mosaic.favorite || false };
    try {
      const saved = editing ? await actions.update(mosaic.id, data) : await actions.create(data);
      navigate(mosaicPath(saved.id));
      toast(demo ? 'Mosaico salvo na demonstração.' : 'Mosaico salvo.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Revise os dados e tente novamente.', 'danger');
    }
  };

  const remove = () => confirm({
    title: 'Excluir mosaico',
    body: 'O painel ' + mosaic.name + (demo ? ' será removido da demonstração.' : ' será removido.'),
    label: 'Excluir',
    danger: true,
    async onConfirm() {
      try {
        await actions.remove(mosaic.id);
        navigate('/mosaicos');
        toast(demo ? 'Mosaico excluído da demonstração.' : 'Mosaico excluído.', 'success');
      } catch (error) {
        toast(error instanceof Error ? error.message : 'Não foi possível excluir o mosaico.', 'danger');
      }
    }
  });

  return (
    <div className="section-stack">
      <Back to={returnPath} label={editing ? 'Detalhes do mosaico' : 'Todos os mosaicos'} />
      <PageHeader title={editing ? 'Editar mosaico' : 'Novo mosaico'} description="Escolha o formato da grade e distribua as câmeras nas posições." />
      <form className="section-stack op-form" onSubmit={submit}>
        <Card title="Identificação e formato">
          <div className="form-grid">
            <TextField label="Nome do mosaico" name="name" defaultValue={mosaic.name} required placeholder="Ex. Monitoramento da portaria" maxLength={100} />
            <SelectField label="Formato da grade" name="layout" value={String(layout)} required onChange={e => setLayout(validLayout(e.target.value))}
              options={(mobile ? mobileLayouts : layouts).map(x => ({ value: String(x.value), label: x.label }))} />
          </div>
        </Card>
        <div className="op-mosaic-form-layout">
          <Card title="Seleção de câmeras">
            <p className="muted small op-form-note">Escolha pelo menos uma câmera e defina a posição de cada uma no painel.</p>
            <div className="op-mosaic-fields">
              {slots.map((value, index) => (
                <div key={index} className="op-mosaic-slot-field" hidden={index >= layout}>
                  <label className="op-filter"><span>Posição {pad2(index + 1)}</span>
                    <select className="field-control" name={'slot' + (index + 1)} disabled={index >= layout} value={value}
                      onChange={e => setSlots(list => list.map((x, i) => (i === index ? e.target.value : x)))}>
                      {cameraOptions.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
                    </select>
                  </label>
                </div>
              ))}
            </div>
          </Card>
          <Card title="Prévia do mosaico" className="op-mosaic-preview-card">
            <div id="op-mosaic-preview"><VideoGrid entries={entries.some(Boolean) ? entries : []} layout={layout} /></div>
          </Card>
        </div>
        <div className="form-actions op-form-actions op-mosaic-form-actions">
          {editing && <Button variant="danger" icon="trash" onClick={remove}>Excluir mosaico</Button>}
          <div>
            <Button to={returnPath} variant="secondary">Cancelar</Button>
            <Button variant="primary" type="submit" icon="save" disabled={actions.isSaving}>Salvar mosaico</Button>
          </div>
        </div>
      </form>
    </div>
  );
}
