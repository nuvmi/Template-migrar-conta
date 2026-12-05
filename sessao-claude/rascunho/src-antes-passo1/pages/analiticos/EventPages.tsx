// Listas e detalhes de eventos: alertas, facial, objetos, prevenção de perdas e OCR/LPR.
// A demonstração registra essas rotas num laço sobre `modules`; aqui, um par de componentes recebe o módulo.
import type { FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { Camera, VmsEvent } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, Stat, TextAreaField } from '../../components/ui';
import { useIsMobile } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { useVisibleEvents } from '../../hooks/useVisibleEvents';
import { downloadText, filterRows, normalize } from '../../lib/core';
import {
  ClearFilters, Confidence, currentStamp, DefinitionList, DemoCallout, DemoNotice, detailPath, Disclosure, displayDate,
  EventMedia, EventSource, eventIcons, eventKinds, HistoryList, historyEntries, isDemo, kind, LinkButton, MaybeFilterPanel, Missing,
  modules, optionEntries, review, SearchFilter, SelectFilter, severity, StateBadge, BackLink,
  type AnEvent, type ModuleConfig, type ModuleKey, type HistoryItem
} from './shared';

const moduleEvents = (config: ModuleConfig, events: VmsEvent[]) => events.filter(event => !config.types || config.types.includes(event.type));

export function filteredEvents(config: ModuleConfig, events: VmsEvent[], cameras: Camera[], query: URLSearchParams) {
  const filterKeys: Record<string, keyof VmsEvent> = { camera: 'cameraId', status: 'status', severity: 'severity', type: 'type' };
  const matching = moduleEvents(config, events).filter(event => Object.entries(filterKeys).every(([parameter, field]) => {
    const value = query.get(parameter);
    if (!value) return true;
    // "Em aberto" (atalho do celular) = novos e em revisão.
    return parameter === 'status' && value === 'open' ? event.status === 'new' || event.status === 'reviewing' : event[field] === value;
  }));
  const searchable = matching.map(event => ({
    event, id: event.id, title: event.title, plate: event.plate, person: event.person, area: event.area,
    description: event.description, kind: kind(event), camera: cameras.find(c => c.id === event.cameraId)?.name
  }));
  return filterRows(searchable, query.get('q') || '', ['id', 'title', 'plate', 'person', 'area', 'description', 'kind', 'camera'])
    .map(match => match.event)
    .sort((a, b) => `${b.date ?? ''} ${b.time ?? ''}`.localeCompare(`${a.date ?? ''} ${a.time ?? ''}`));
}

const eventLabel = (config: ModuleConfig, event: VmsEvent) => config.key === 'ocr' ? event.plate || 'Placa pendente' : event.title || kind(event);

function faceReference(event: VmsEvent) {
  const name = String(event.person || '').trim();
  return name && !['nao identificada', 'sem correspondencia'].includes(normalize(name)) ? name : '';
}

function featuredValue(config: ModuleConfig, event: VmsEvent, camera: Camera | undefined) {
  if (config.key === 'ocr') return event.plate || 'Sem leitura';
  if (config.key === 'facial') return faceReference(event) || 'Sem correspondência';
  if (config.key === 'loss') return event.area || camera?.location || 'Área pendente';
  return kind(event);
}

function EventStats({ config, events, mobile }: { config: ModuleConfig; events: VmsEvent[]; mobile: boolean }) {
  const unresolved = events.filter(event => event.status !== 'resolved').length;
  const critical = events.filter(event => event.severity === 'critical').length;
  const resolved = events.filter(event => event.status === 'resolved').length;
  const extras: Partial<Record<ModuleKey, number>> = {
    facial: events.filter(event => faceReference(event)).length,
    objects: new Set(events.map(event => event.type)).size,
    loss: critical,
    ocr: new Set(events.map(event => event.plate).filter(Boolean)).size
  };
  const grid = (
    <div className="stats-grid an-stats">
      <Stat label={config.key === 'alerts' ? 'Total de alertas' : 'Eventos registrados'} value={events.length} meta={isDemo() ? 'Base demonstrativa' : 'Total na base'} icon={config.icon} tone="info" />
      <Stat label="Aguardando revisão" value={unresolved} meta="Novos e em revisão" icon="clock" tone="warning" />
      <Stat label={config.metric || 'Alertas críticos'} value={config.metric ? extras[config.key] ?? 0 : critical} meta="Total na base" icon={config.key === 'alerts' ? 'alert' : config.icon} tone="danger" />
      <Stat label="Resolvidos" value={resolved} meta="Revisão concluída" icon="checkCircle" tone="success" />
    </div>
  );
  return mobile ? <Disclosure label="Resumo dos eventos" meta={`${unresolved} pendentes`} icon="chart" className="an-stats-panel">{grid}</Disclosure> : grid;
}

/** Tabela de eventos (também usada no detalhe do perímetro). */
export function EventRows({ config, events, cameras, mobile }: { config: ModuleConfig; events: VmsEvent[]; cameras: Camera[]; mobile: boolean }) {
  const trackType = config.key === 'alerts' || config.key === 'objects';
  const headings = [config.key === 'ocr' ? 'Placa' : 'Ocorrência', 'Câmera', 'Data e hora', trackType ? 'Tipo' : 'Confiança', 'Prioridade', 'Revisão', mobile ? '' : 'Ações'];
  const rows = events.map(event => {
    const path = detailPath(config.path, event.id);
    return [
      <span className="an-event-cell"><span className="an-row-icon" aria-hidden="true"><Icon name={eventIcons[event.type] || 'activity'} size={16} /></span>
        <span><Link className={`an-row-link${config.key === 'ocr' ? ' mono' : ''}`} to={path}>{eventLabel(config, event)}</Link><span className="an-cell-meta">{config.key === 'ocr' ? event.title : event.id}</span></span></span>,
      <EventSource camera={cameras.find(c => c.id === event.cameraId)} />,
      <><time className="mono" dateTime={`${event.date}T${event.time}`}>{event.time || '—'}</time><span className="an-cell-meta">{displayDate(event.date)}</span></>,
      trackType ? kind(event) : <Confidence value={event.confidence} />,
      <StateBadge labels={severity} value={event.severity} />,
      <StateBadge labels={review} value={event.status} />,
      mobile ? <LinkButton to={path} icon="chevronRight" label={`Abrir ${eventLabel(config, event)}`}>Abrir ocorrência</LinkButton>
        : <Button to={path} variant="ghost" icon="chevronRight">Abrir</Button>
    ];
  });
  return <DataTable headers={headings} rows={rows} rowKeys={events.map(x => x.id)} className="an-table" empty="Nenhum evento corresponde aos filtros." />;
}

function EventFeature({ config, event, cameras }: { config: ModuleConfig; event: VmsEvent | undefined; cameras: Camera[] }) {
  if (!event || config.key === 'alerts') return null;
  const camera = cameras.find(c => c.id === event.cameraId);
  return (
    <div className="an-feature card">
      <div className="an-feature-media"><EventMedia camera={camera} event={event} /></div>
      <div className="an-feature-content">
        <div className="an-feature-label"><Icon name={config.icon} size={16} /><span>{config.feature} · evento mais recente</span></div>
        <h2 className={config.key === 'ocr' ? 'mono an-plate' : ''}>{featuredValue(config, event, camera)}</h2>
        <p>{event.title || kind(event)}</p>
        <div className="an-feature-meta"><span>{camera?.name || 'Câmera indisponível'}</span><time>{event.time || '—'}</time><Confidence value={event.confidence} /></div>
        <Button to={detailPath(config.path, event.id)} icon="arrowUpRight" variant="secondary">Ver evidência</Button>
      </div>
    </div>
  );
}

function csvValue(value: unknown) {
  let cell = String(value ?? '');
  if (/^[\s﻿]*[=+\-@]|^[\t\r\n]/.test(cell)) cell = "'" + cell;
  return '"' + cell.replace(/"/g, '""') + '"';
}

export function EventListPage({ moduleKey }: { moduleKey: ModuleKey }) {
  const config = modules[moduleKey];
  const mobile = useIsMobile();
  const [query] = useSearchParams();
  const { toast } = useFeedback();
  const { data: allEvents } = useVisibleEvents();
  const { data: cameras } = useVisibleCameras();
  const events = moduleEvents(config, allEvents);
  const matching = filteredEvents(config, allEvents, cameras, query);

  const exportCsv = () => {
    const rows = [
      ['Identificador', 'Ocorrência', 'Tipo', 'Câmera', 'Data', 'Hora', 'Confiança', 'Prioridade', 'Revisão', 'Placa'],
      ...matching.map(event => [
        event.id, event.title, kind(event), cameras.find(c => c.id === event.cameraId)?.name, event.date, event.time, event.confidence,
        severity[event.severity]?.[0], review[event.status]?.[0], event.plate
      ])
    ];
    downloadText(`nuvmi-${moduleKey}.csv`, '﻿' + rows.map(row => row.map(csvValue).join(';')).join('\r\n'), 'text/csv');
    toast(`${matching.length} ${matching.length === 1 ? 'ocorrência exportada' : 'ocorrências exportadas'}.`, 'success');
  };

  const statusOptions = [{ value: '', label: 'Todos os estados' }, ...(mobile ? [{ value: 'open', label: 'Em aberto' }] : []), ...optionEntries(review)];

  return (
    <div className="section-stack an-page">
      <PageHeader title={config.title} description={config.description} actions={<>
        <Button icon="download" variant="secondary" onClick={exportCsv}>Exportar CSV</Button>
        {moduleKey === 'facial' && <Button to="/facial/pessoas" icon="users" variant="primary">Pessoas de referência</Button>}
      </>} />
      <EventStats config={config} events={events} mobile={mobile} />
      <EventFeature config={config} event={matching[0]} cameras={cameras} />
      <Card title={config.list} className="an-results" action={<span className="an-result-count">{matching.length} de {events.length}</span>}>
        <div className="an-filterbar">
          <SearchFilter placeholder={moduleKey === 'ocr' ? 'Buscar por placa ou câmera' : 'Buscar eventos ou câmeras'} />
          <MaybeFilterPanel mobile={mobile} keys={['camera', 'status', 'severity', 'type']}>
            <SelectFilter label="Câmera" queryKey="camera" options={[{ value: '', label: 'Todas as câmeras' }, ...cameras.map(c => ({ value: c.id, label: c.name }))]} />
            <SelectFilter label="Revisão" queryKey="status" options={statusOptions} />
            <SelectFilter label="Prioridade" queryKey="severity" options={[{ value: '', label: 'Todas as prioridades' }, ...optionEntries(severity)]} />
            {(moduleKey === 'alerts' || moduleKey === 'objects') &&
              <SelectFilter label="Tipo" queryKey="type" options={[{ value: '', label: 'Todos os tipos' }, ...optionEntries(eventKinds).filter(o => !config.types || config.types.includes(o.value))]} />}
          </MaybeFilterPanel>
          <ClearFilters path={config.path} />
        </div>
        {matching.length ? <EventRows config={config} events={matching} cameras={cameras} mobile={mobile} />
          : <EmptyState title="Nenhum evento encontrado" description="Altere os filtros para consultar outras ocorrências." />}
      </Card>
      {config.guidance && <DemoNotice>{config.guidance}</DemoNotice>}
    </div>
  );
}

const statusOptions: Record<string, Array<[string, string, string, string]>> = {
  new: [['reviewing', 'Iniciar revisão', 'play', 'primary']],
  reviewing: [['resolved', 'Marcar como resolvido', 'check', 'primary'], ['new', 'Voltar para a fila', 'chevronLeft', 'secondary']],
  resolved: [['new', 'Reabrir ocorrência', 'refresh', 'secondary']]
};

function recordingPath(event: VmsEvent) {
  const query = new URLSearchParams();
  if (event.cameraId) query.set('camera', event.cameraId);
  if (event.date) query.set('date', event.date);
  if (event.time) query.set('time', event.time);
  return '/gravacoes?' + query.toString();
}

export function EventDetailPage({ moduleKey }: { moduleKey: ModuleKey }) {
  const config = modules[moduleKey];
  const mobile = useIsMobile();
  const { id } = useParams();
  const { toast } = useFeedback();
  // Ocorrência de câmera escondida da pessoa aparece como não encontrada.
  const { data: events, isLoading } = useVisibleEvents();
  const { data: cameras, isLoading: loadingCameras } = useVisibleCameras();
  const { data: perimeters } = useCollection('perimeters');
  const { update } = useCollectionActions('events');
  if (isLoading || loadingCameras) return <Loading />;
  const event = events.find(x => x.id === id) as AnEvent | undefined;
  if (!event || (config.types && !config.types.includes(event.type))) return <Missing path={config.path} name={config.singular} />;
  const camera = cameras.find(c => c.id === event.cameraId);

  const addHistory = (item: HistoryItem, patch: Partial<AnEvent> = {}) =>
    update(event.id, { ...patch, history: [...historyEntries(event), item] } as Partial<VmsEvent>);

  const changeStatus = async (status: string) => {
    const allowed: Record<string, string[]> = { new: ['reviewing'], reviewing: ['resolved', 'new'], resolved: ['new'] };
    if (!allowed[event.status]?.includes(status)) return;
    await addHistory({ label: 'Estado atualizado', date: currentStamp(), text: `${review[event.status][0]} → ${review[status][0]}` }, { status: status as VmsEvent['status'] });
    toast('Estado da ocorrência atualizado.', 'success');
  };

  const addNote = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const note = String(new FormData(form).get('note') || '').trim();
    if (!note || note.length > 500) { toast('Digite uma nota de até 500 caracteres.', 'warning'); return; }
    await addHistory({ label: 'Nota adicionada', date: currentStamp(), text: note });
    form.reset();
    toast('Nota operacional salva.', 'success');
  };

  const details: Array<[string, React.ReactNode]> = [
    ['Identificador', <span className="mono">{event.id}</span>], ['Tipo', kind(event)],
    ['Prioridade', <StateBadge labels={severity} value={event.severity} />], ['Revisão', <StateBadge labels={review} value={event.status} />],
    ['Confiança da amostra', <Confidence value={event.confidence} />], ['Origem', <EventSource camera={camera} />]
  ];
  if (event.plate) details.push(['Placa de exemplo', <span className="mono">{event.plate}</span>]);
  if (event.type === 'face') details.push(['Referência fictícia', faceReference(event) || 'Sem correspondência']);
  if (event.area) details.push(['Área', event.area]);
  const rule = perimeters.find(p => p.id === event.perimeterId);
  if (rule) details.push(['Perímetro', <Link className="link" to={detailPath('/perimetros', rule.id)}>{rule.name}</Link>]);

  const relatedModule = Object.values(modules).find(m => m.types?.includes(event.type));
  const related = moduleKey === 'alerts' && relatedModule
    ? <Button to={detailPath(relatedModule.path, event.id)} icon={relatedModule.icon} variant="secondary">{relatedModule.title}</Button>
    : moduleKey !== 'alerts' ? <Button to={detailPath('/alertas', event.id)} icon="bell" variant="secondary">Ver na fila de alertas</Button> : null;

  const history = [{ label: 'Ocorrência registrada', date: `${displayDate(event.date)} · ${event.time || '—'}`, text: isDemo() ? 'Registro da demonstração.' : 'Registro do sistema.' }, ...historyEntries(event)].reverse();

  const evidence = (
    <Card title="Evidência visual">
      <div className="an-evidence"><EventMedia camera={camera} event={event} /></div>
      <div className="an-evidence-caption"><span>{camera?.name || 'Câmera indisponível'} · {event.time || '—'}</span>{isDemo() && <span>Imagem de demonstração</span>}</div>
      <div className="an-action-row">{camera && <Button to={recordingPath(event)} icon="film" variant="secondary">Consultar gravações</Button>}{related}</div>
    </Card>
  );
  const historyCard = (
    <Card title="Histórico de revisão">
      <HistoryList items={history} />
      <form className="an-note-form" onSubmit={addNote}>
        <TextAreaField label="Nota operacional" name="note" placeholder="Registre observações desta revisão" required maxLength={500}
          help={mobile ? 'Até 500 caracteres. A nota fica vinculada a esta ocorrência.' : undefined} />
        <Button type="submit" icon="plus" variant="secondary">Adicionar nota</Button>
      </form>
    </Card>
  );
  const detailsCard = (
    <Card title="Detalhes da ocorrência">
      <p className="an-description">{event.description || 'Ocorrência incluída na base de demonstração.'}</p>
      <DefinitionList entries={details} />
    </Card>
  );
  const callout = config.guidance ? <DemoNotice>{config.guidance}</DemoNotice>
    : isDemo() ? <DemoCallout>As alterações de revisão e as notas ficam salvas neste navegador.</DemoCallout> : null;

  return (
    <div className="section-stack an-page">
      <BackLink to={config.path} label={config.title} />
      <PageHeader title={eventLabel(config, event)} description={`${config.singular} · ${displayDate(event.date)} às ${event.time || '—'}`}
        actions={(statusOptions[event.status] || []).map(([status, label, icon, variant]) =>
          <Button key={status} icon={icon} variant={variant} onClick={() => void changeStatus(status)}>{label}</Button>)} />
      {mobile ? (
        <div className="an-detail-grid">{evidence}{detailsCard}{historyCard}{callout}</div>
      ) : (
        <div className="an-detail-grid">
          <div className="section-stack an-detail-main">{evidence}{historyCard}</div>
          <div className="section-stack an-detail-aside">{detailsCard}{callout}</div>
        </div>
      )}
    </div>
  );
}
