// Câmeras: lista (/cameras), detalhes (/cameras/:id) e formulário (/cameras/nova, /cameras/:id/editar).
// Conversão de cameraList, cameraDetail e cameraForm em web/operacao.js e mobile/operacao.js.
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useCollection, useCollectionActions, useItem, useSettings } from '../../api/hooks';
import type { Camera, CameraStatus } from '../../api/types';
import { CameraTile } from '../../components/CameraTile';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, SelectField, Stat, TextField } from '../../components/ui';
import { todayIso } from '../../lib/dates';
import { useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import {
  Back, CameraFilters, DefinitionList, MAX_RETENTION, MIN_RETENTION, Missing, NoAccess, SearchQuery, StatusBadge, ToggleButton,
  cameraEvents, cameraPath, formMessage, formatDate, hasLocation, isDemo, link, sceneOptions, statusKeys, statusOptions, useCameraMatches
} from './shared';

function CameraStats({ cameras }: { cameras: Camera[] }) {
  const count = (status: string) => cameras.filter(camera => camera.status === status).length;
  const meta = isDemo() ? 'Estado demonstrativo' : 'Estado atual';
  return (
    <div className="stats-grid op-camera-stats">
      <Stat label="Câmeras" value={cameras.length} meta={isDemo() ? 'No inventário local' : 'No inventário'} icon="camera" />
      <Stat label="Online" value={count('online')} meta={meta} icon="wifi" />
      <Stat label="Offline" value={count('offline')} meta={meta} icon="power" />
      <Stat label="Com falha" value={count('error')} meta={meta} icon="alert" />
    </div>
  );
}

export function CamerasPage() {
  const mobile = useIsMobile();
  const { cameras, matches: filtered } = useCameraMatches();
  const setQuery = useSetQuery();
  const view = useQueryParam('view') === 'cards' ? 'cards' : 'table';
  const unit = useQueryParam('unit'), status = useQueryParam('status');
  const toggles = <>
    <ToggleButton label="Lista" icon="menu" selected={view === 'table'} onClick={() => setQuery({ view: 'table' })} />
    <ToggleButton label="Grade" icon="grid" selected={view === 'cards'} onClick={() => setQuery({ view: 'cards' })} />
  </>;
  const activeFilters = [unit, status].filter(Boolean).length;
  const toolbar = mobile ? (
    <div className="op-toolbar op-inventory-toolbar">
      <SearchQuery placeholder="Buscar câmera, local ou endereço" />
      <details className="op-disclosure op-inventory-filters" open={activeFilters > 0 || undefined}>
        <summary><span><Icon name="filter" size={17} />Filtros e exibição</span>
          {activeFilters > 0 && <Badge tone="info">{activeFilters + (activeFilters === 1 ? ' ativo' : ' ativos')}</Badge>}
          <Icon name="chevron" size={18} /></summary>
        <div className="op-disclosure-body">
          <CameraFilters cameras={cameras} showSearch={false} />
          <div className="op-filter"><span>Visualização</span><div className="segmented op-view-toggle" role="group" aria-label="Visualização">{toggles}</div></div>
        </div>
      </details>
    </div>
  ) : (
    <div className="op-toolbar"><CameraFilters cameras={cameras} /><div className="segmented op-view-toggle" aria-label="Visualização">{toggles}</div></div>
  );

  const results = view === 'table' ? (
    <DataTable headers={['Câmera', 'Unidade e local', 'Estado', 'Resolução', 'Gravação', 'Ações']} empty="Nenhuma câmera corresponde aos filtros."
      rowKeys={filtered.map(c => c.id)}
      rows={filtered.map(camera => [
        <Link className="op-entity" to={cameraPath(camera.id)}><span className="op-entity-icon"><Icon name="camera" size={19} /></span><span><strong>{camera.name}</strong><small className="mono">{camera.ip}</small></span></Link>,
        <><strong>{camera.unit}</strong><small className="op-table-sub">{camera.location}</small></>,
        <StatusBadge camera={camera} />,
        <span className="mono">{camera.resolution}</span>,
        camera.recording ? <Badge tone="info">Ativa</Badge> : <Badge>Desativada</Badge>,
        <Link className="link op-table-action" to={cameraPath(camera.id) + '/editar'} aria-label={`Editar ${camera.name}`}><Icon name="edit" size={16} />Editar</Link>
      ])} />
  ) : filtered.length ? (
    <div className="op-camera-cards">
      {filtered.map(camera => (
        <article key={camera.id} className="op-camera-card">
          <CameraTile camera={camera} link={false} />
          <div className="op-camera-card-info"><span><strong>{camera.unit}</strong><small>{camera.location}</small></span>
            <Link className="link" to={cameraPath(camera.id)}>Ver câmera <Icon name="arrowUpRight" size={15} /></Link></div>
        </article>
      ))}
    </div>
  ) : <EmptyState title="Nenhuma câmera encontrada" description="Ajuste os filtros para visualizar outras câmeras." />;

  const count = <Badge>{filtered.length + (filtered.length === 1 ? ' resultado' : ' resultados')}</Badge>;
  const online = cameras.filter(c => c.status === 'online').length;
  return (
    <div className={mobile ? 'section-stack op-inventory-page' : 'section-stack'}>
      <PageHeader title="Câmeras" description="Inventário, estado e configuração dos pontos de vídeo." actions={<Button variant="primary" to="/cameras/nova" icon="plus">Nova câmera</Button>} />
      {mobile ? (
        <details className="op-disclosure op-inventory-summary">
          <summary><span>{cameras.length}{cameras.length === 1 ? ' câmera' : ' câmeras'} · {online} online</span><Icon name="chevron" size={18} /></summary>
          <div className="op-disclosure-body"><CameraStats cameras={cameras} /></div>
        </details>
      ) : <CameraStats cameras={cameras} />}
      <Card title={mobile ? 'Inventário' : 'Inventário de câmeras'} action={count} className={mobile ? 'op-inventory-card' : undefined}>{toolbar}{results}</Card>
    </div>
  );
}

export function CameraDetailPage() {
  const { id } = useParams();
  const { data: cameras, isLoading, isHidden } = useVisibleCameras();
  const { data: allEvents } = useCollection('events');
  if (isLoading) return <Loading />;
  const camera = cameras.find(c => c.id === id);
  if (isHidden(id)) return <div className="section-stack"><NoAccess to="/cameras" /></div>;
  if (!camera) return <div className="section-stack"><Missing kind="Câmera" to="/cameras" /></div>;
  const events = cameraEvents(allEvents, camera.id).slice(0, 5);
  return (
    <div className="section-stack">
      <Back to="/cameras" label="Todas as câmeras" />
      <PageHeader title={camera.name} description={[camera.unit, camera.location].filter(Boolean).join(' · ')} actions={<>
        <Button to={link('/ao-vivo', { camera: camera.id, layout: 1 })} icon="video" variant="secondary">Ver ao vivo</Button>
        <Button variant="primary" to={cameraPath(camera.id) + '/editar'} icon="edit">Editar câmera</Button>
      </>} />
      <div className="op-detail-grid">
        <Card title="Visualização da câmera" action={<StatusBadge camera={camera} />} className="op-media-card">
          <div className="op-detail-preview">
            <CameraTile camera={camera} link={false} quality="main" />
            {isDemo() && <div className="op-visual-note"><Icon name="info" size={16} /><span>Cena de referência da demonstração.</span></div>}
          </div>
        </Card>
        <Card title="Configuração" action={<Button to={link('/mapa', { camera: camera.id })} icon="map" variant="ghost">Ver no mapa</Button>}>
          <DefinitionList fields={[
            ['Unidade', camera.unit], ['Posição', camera.location], ['Modelo', camera.model],
            ['Endereço IPv4', camera.ip], ['Resolução', camera.resolution],
            ['Gravação', camera.recording ? 'Ativa' : 'Desativada'], ['Retenção', camera.retention + ' dias'],
            ['Coordenadas', hasLocation(camera) ? Number(camera.lat).toFixed(5) + ', ' + Number(camera.lng).toFixed(5) : '—']
          ]} />
        </Card>
      </div>
      <Card title="Eventos recentes" action={<Button to={link('/gravacoes', { camera: camera.id, date: todayIso() })} icon="film" variant="secondary">Consultar gravações</Button>}>
        {events.length ? (
          <div className="op-event-list">
            {events.map(event => (
              <Link key={event.id} className="op-event" to={'/alertas/' + encodeURIComponent(event.id)}>
                <span className="op-event-icon"><Icon name="bell" size={16} /></span>
                <span className="op-event-text"><strong>{event.title}</strong><small>{formatDate(event.date)} · {event.time}</small></span>
                <Icon name="chevronRight" size={16} />
              </Link>
            ))}
          </div>
        ) : <EmptyState title="Nenhum evento nesta câmera" description="Os eventos de referência aparecem aqui quando associados à câmera." />}
      </Card>
    </div>
  );
}

function validRetention(days: number) {
  return Number.isInteger(days) && days >= MIN_RETENTION && days <= MAX_RETENTION;
}

function validIP(value: string) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(value) && value.split('.').every(part => Number(part) <= 255);
}

export function CameraFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const { data: existing, isLoading } = useItem('cameras', id);
  const { isLoading: loadingVisible, isHidden } = useVisibleCameras();
  const { data: settings, isLoading: loadingSettings } = useSettings();
  if (editing ? isLoading || loadingVisible : loadingSettings) return <Loading />;
  if (editing && isHidden(id)) return <div className="section-stack"><NoAccess to="/cameras" /></div>;
  if (editing && !existing) return <div className="section-stack"><Missing kind="Câmera" to="/cameras" /></div>;
  const configured = Number(settings?.retention);
  const camera: Camera = existing ?? {
    id: '', name: '', unit: '', location: '', ip: '', model: '', status: 'offline', resolution: '1920 × 1080',
    retention: validRetention(configured) ? configured : 30, scene: 0, lat: '' as unknown as number, lng: '' as unknown as number, recording: true
  };
  return <CameraForm key={camera.id || 'nova'} camera={camera} editing={editing} />;
}

function CameraForm({ camera, editing }: { camera: Camera; editing: boolean }) {
  const { toast, openModal, closeModal } = useFeedback();
  const navigate = useNavigate();
  const actions = useCollectionActions('cameras');
  const returnPath = editing ? cameraPath(camera.id) : '/cameras';
  const demo = isDemo();

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    const fields = ['name', 'unit', 'location', 'ip', 'model', 'resolution'] as const;
    const text = Object.fromEntries(fields.map(name => [name, String(values[name] || '').trim()])) as Record<(typeof fields)[number], string>;
    const blank = fields.find(name => !text[name]);
    const retention = Number(values.retention);
    const lat = values.lat === '' || values.lat === undefined ? null : Number(values.lat);
    const lng = values.lng === '' || values.lng === undefined ? null : Number(values.lng);
    const status = (statusKeys.includes(values.status) ? values.status : 'offline') as CameraStatus;
    const scene = sceneOptions.some(item => item.value === values.scene) ? Number(values.scene) : 0;
    if (blank) return formMessage(form, blank, 'Preencha este campo.', toast);
    if (!validIP(text.ip)) return formMessage(form, 'ip', 'Informe um endereço IPv4 válido, como 192.0.2.10.', toast);
    if (!validRetention(retention)) return formMessage(form, 'retention', 'Informe de 1 a 365 dias.', toast);
    if ((lat === null) !== (lng === null)) return formMessage(form, lat === null ? 'lat' : 'lng', 'Preencha as duas coordenadas.', toast);
    if (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) return formMessage(form, 'lat', 'Informe um valor entre −90 e 90.', toast);
    if (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180)) return formMessage(form, 'lng', 'Informe um valor entre −180 e 180.', toast);
    const data = { ...text, status, retention, scene, recording: Boolean(values.recording), lat: lat as number, lng: lng as number };
    try {
      const saved = editing ? await actions.update(camera.id, data) : await actions.create(data);
      navigate(cameraPath(saved.id));
      toast(demo ? 'Câmera salva na demonstração.' : 'Câmera salva.', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Revise os dados e tente novamente.', 'danger');
    }
  };

  const testConfig = (button: HTMLButtonElement) => {
    const form = button.closest('form');
    const input = form?.elements.namedItem('ip') as HTMLInputElement | null;
    if (!form || !input || !validIP(input.value.trim())) {
      if (form && input) formMessage(form, 'ip', 'Informe um endereço IPv4 válido para testar a configuração.', toast);
      return;
    }
    openModal({
      title: 'Teste de configuração',
      body: <div className="op-test-result"><Icon name="checkCircle" size={24} /><div><strong>Formato IPv4 validado</strong>
        <p>{input.value.trim()} é um endereço IPv4 válido. {demo ? 'A demonstração verifica o formato localmente.' : 'O formato foi verificado neste navegador.'}</p></div></div>,
      footer: <Button onClick={closeModal}>Concluir</Button>
    });
  };

  const required = { required: true, maxLength: 100 };
  return (
    <div className="section-stack">
      <Back to={returnPath} label={editing ? 'Detalhes da câmera' : 'Todas as câmeras'} />
      <PageHeader title={editing ? 'Editar câmera' : 'Nova câmera'} description="Configure os dados de referência e a posição de instalação." />
      <form className="section-stack op-form" onSubmit={submit}>
        <Card title="Identificação">
          <div className="form-grid">
            <TextField label="Nome da câmera" name="name" defaultValue={camera.name} {...required} placeholder="Ex. Portaria Norte" />
            <TextField label="Unidade" name="unit" defaultValue={camera.unit} {...required} placeholder="Ex. Unidade Centro" />
            <TextField label="Local ou ponto de instalação" name="location" defaultValue={camera.location} {...required} full placeholder="Ex. Entrada principal" />
          </div>
        </Card>
        <Card title="Vídeo e conexão" action={<Button icon="activity" variant="secondary" onClick={e => testConfig(e.currentTarget)}>Testar configuração</Button>}>
          <div className="form-grid">
            <TextField label="Endereço IPv4" name="ip" defaultValue={camera.ip} required placeholder="192.0.2.10" maxLength={15} autoComplete="off" inputMode="decimal" />
            <TextField label="Modelo" name="model" defaultValue={camera.model} {...required} placeholder="Ex. Vision D4" />
            <TextField label="Resolução" name="resolution" defaultValue={camera.resolution} required placeholder="1920 × 1080" maxLength={30} />
            <SelectField label={demo ? 'Estado demonstrativo' : 'Estado'} name="status" defaultValue={camera.status} required options={statusOptions().slice(1)} />
            <SelectField label="Cena de referência" name="scene" defaultValue={String(camera.scene)} required options={sceneOptions} />
            <TextField label="Retenção em dias" name="retention" type="number" defaultValue={camera.retention} required min={MIN_RETENTION} max={MAX_RETENTION} step={1} />
            <label className="op-check-row"><input type="checkbox" name="recording" defaultChecked={camera.recording} />
              <span><strong>{demo ? 'Gravação de demonstração' : 'Gravação'}</strong><small>{demo ? 'Exibe períodos de exemplo na tela de gravações.' : 'Mantém os períodos gravados disponíveis na tela de gravações.'}</small></span></label>
          </div>
        </Card>
        <Card title="Localização no mapa">
          <div className="form-grid">
            <TextField label="Latitude" name="lat" type="number" defaultValue={camera.lat ?? ''} min={-90} max={90} step="any" placeholder="-23,55000" />
            <TextField label="Longitude" name="lng" type="number" defaultValue={camera.lng ?? ''} min={-180} max={180} step="any" placeholder="-46,63000" />
          </div>
          <p className="muted small op-form-note">Preencha as duas coordenadas para exibir a câmera no mapa.</p>
        </Card>
        <div className="form-actions op-form-actions">
          <Button to={returnPath} variant="secondary">Cancelar</Button>
          <Button variant="primary" type="submit" icon="save" disabled={actions.isSaving}>Salvar câmera</Button>
        </div>
      </form>
    </div>
  );
}
