// Perímetros (lista, detalhe, novo e editar). Conversão de listPerimeters(), detailPerimeter() e perimeterForm().
import { useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { Camera, Perimeter, VmsEvent } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, SelectField, Stat, TextField } from '../../components/ui';
import { useIsMobile } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { useHiddenCameraIds, useVisibleEvents, withoutHidden } from '../../hooks/useVisibleEvents';
import { filterRows, nextMoment } from '../../lib/core';
import { todayIso } from '../../lib/dates';
import { EventRows } from './EventPages';
import {
  BackLink, CameraMedia, ClearFilters, DefinitionList, DemoCallout, DemoNotice, defaultZone, detailPath, Disclosure, EventSource, isDemo,
  latestFirst, MaybeFilterPanel, Missing, modules, optionEntries, perimeterModes, perimeterTypes, SearchFilter, SelectFilter,
  type AnEvent, type AnPerimeter, type Zone
} from './shared';

function PerimeterBadge({ rule }: { rule: Perimeter }) {
  return rule.active ? <Badge tone="success">Ativo</Badge> : <Badge tone="neutral">Pausado</Badge>;
}

export function PerimeterListPage() {
  const mobile = useIsMobile();
  const [query] = useSearchParams();
  // Regras de câmeras escondidas da pessoa (grupo privado ou outra unidade) não aparecem.
  const { data: allRules } = useCollection('perimeters');
  const { data: cameras } = useVisibleCameras();
  const rules = withoutHidden(allRules, useHiddenCameraIds());
  const cameraFor = (id: string) => cameras.find(c => c.id === id);
  const matches = rules
    .filter(rule => !query.get('camera') || rule.cameraId === query.get('camera'))
    .filter(rule => !query.get('status') || (rule.active ? 'active' : 'paused') === query.get('status'));
  const searchable = matches.map(rule => ({ ...rule, cameraName: cameraFor(rule.cameraId)?.name, typeLabel: perimeterTypes[rule.type] }));
  const filtered = filterRows(searchable, query.get('q') || '', ['name', 'cameraName', 'schedule', 'typeLabel']);
  const rows = filtered.map(rule => {
    const path = detailPath('/perimetros', rule.id);
    return [
      <span className="an-event-cell"><span className="an-row-icon" aria-hidden="true"><Icon name="shield" size={17} /></span>
        <span><Link className="an-row-link" to={path}>{rule.name}</Link><span className="an-cell-meta">{rule.id}</span></span></span>,
      <EventSource camera={cameraFor(rule.cameraId)} />, perimeterTypes[rule.type] || 'Ocorrência', perimeterModes[rule.mode] || '—', rule.schedule || '—',
      <PerimeterBadge rule={rule} />, <Button to={path} icon="chevronRight" variant="ghost">Ver perímetro</Button>
    ];
  });
  const newButton = <Button to="/perimetros/novo" icon="plus" variant="primary">Novo perímetro</Button>;
  const active = rules.filter(rule => rule.active).length;
  const stats = (
    <div className="stats-grid an-stats an-stats-three">
      <Stat label="Perímetros definidos" value={rules.length} meta="Todas as regras cadastradas" icon="shield" tone="info" />
      <Stat label="Regras ativas" value={active} meta="Disponíveis para simulação" icon="checkCircle" tone="success" />
      <Stat label="Regras pausadas" value={rules.length - active} meta={isDemo() ? 'Pausadas na demonstração' : 'Sem monitoramento'} icon="pause" tone="neutral" />
    </div>
  );
  return (
    <div className="section-stack an-page">
      <PageHeader title="Perímetros" description="Defina áreas de referência e teste regras de entrada nas cenas das câmeras." actions={newButton} />
      {mobile ? <Disclosure label="Resumo das regras" meta={`${active} ativas`} icon="chart" className="an-stats-panel">{stats}</Disclosure> : stats}
      <Card title="Regras de perímetro" action={<span className="an-result-count">{filtered.length} de {rules.length}</span>}>
        <div className="an-filterbar">
          <SearchFilter placeholder="Buscar perímetro ou câmera" />
          <MaybeFilterPanel mobile={mobile} keys={['camera', 'status']}>
            <SelectFilter label="Câmera" queryKey="camera" options={[{ value: '', label: 'Todas as câmeras' }, ...cameras.map(c => ({ value: c.id, label: c.name }))]} />
            <SelectFilter label="Estado" queryKey="status" options={[{ value: '', label: 'Todos os estados' }, { value: 'active', label: 'Ativos' }, { value: 'paused', label: 'Pausados' }]} />
          </MaybeFilterPanel>
          <ClearFilters path="/perimetros" />
        </div>
        {filtered.length
          ? <DataTable headers={['Perímetro', 'Câmera', 'Gatilho', 'Resposta', 'Horário', 'Estado', mobile ? '' : 'Ações']} rows={rows} rowKeys={filtered.map(x => x.id)} className="an-table" />
          : <EmptyState title="Nenhum perímetro encontrado" description="Crie uma regra de demonstração ou ajuste os filtros." action={newButton} />}
      </Card>
      <DemoNotice>Os testes usam a cena de demonstração e podem incluir uma ocorrência de simulação no histórico local.</DemoNotice>
    </div>
  );
}

type ZoneInput = Partial<Record<keyof Zone, unknown>>;

function validatedZone(values: ZoneInput | null | undefined): Zone | null {
  if (!values) return null;
  const keys = Object.keys(defaultZone) as Array<keyof Zone>;
  if (keys.some(key => String(values[key] ?? '').trim() === '')) return null;
  const zone = { left: Number(values.left), top: Number(values.top), width: Number(values.width), height: Number(values.height) };
  if (!Object.values(zone).every(Number.isInteger) || zone.left < 0 || zone.top < 0 || zone.width < 5 || zone.height < 5 ||
    zone.left + zone.width > 100 || zone.top + zone.height > 100) return null;
  return zone;
}

function ZoneOverlay({ zone }: { zone: Zone }) {
  const { left, top, width, height } = validatedZone(zone) || defaultZone;
  const style = { '--an-zone-left': `${left}%`, '--an-zone-top': `${top}%`, '--an-zone-width': `${width}%`, '--an-zone-height': `${height}%` } as CSSProperties;
  return <div className="an-zone" style={style} aria-hidden="true"><span>Área da regra</span></div>;
}

function PerimeterPreview({ camera, zone }: { camera: Camera | undefined; zone: Zone | null }) {
  return <><CameraMedia camera={camera} />{camera && zone && <ZoneOverlay zone={zone} />}</>;
}

export function PerimeterDetailPage() {
  const mobile = useIsMobile();
  const { id } = useParams();
  const navigate = useNavigate();
  const { toast, openModal, closeModal, confirm } = useFeedback();
  const { data: allRules, isLoading } = useCollection('perimeters');
  const { data: cameras, isLoading: loadingCameras } = useVisibleCameras();
  const { data: events } = useVisibleEvents();
  const rules = withoutHidden(allRules, useHiddenCameraIds());
  const actions = useCollectionActions('perimeters');
  const eventActions = useCollectionActions('events');
  if (isLoading || loadingCameras) return <Loading />;
  const rule = rules.find(x => x.id === id) as AnPerimeter | undefined;
  if (!rule) return <Missing path="/perimetros" name="Perímetro" />;
  const path = detailPath('/perimetros', rule.id);
  const camera = cameras.find(c => c.id === rule.cameraId);
  const zone = validatedZone(rule.zone || defaultZone) || defaultZone;
  const related = latestFirst((events as AnEvent[]).filter(event => event.perimeterId === rule.id));

  const toggle = async () => {
    await actions.update(rule.id, { active: !rule.active });
    toast(!rule.active ? (isDemo() ? 'Regra reativada para demonstração.' : 'Regra reativada.') : 'Regra pausada.', 'success');
  };

  const removeRule = () => confirm({
    title: 'Excluir perímetro',
    body: 'Excluir a regra ' + rule.name + '?',
    label: 'Excluir regra',
    danger: true,
    async onConfirm() {
      await actions.remove(rule.id);
      navigate('/perimetros');
      toast(isDemo() ? 'Perímetro excluído da demonstração.' : 'Perímetro excluído.', 'success');
    }
  });

  const runTest = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    if (!rule.active || !camera) { toast('O perímetro precisa estar ativo e associado a uma câmera.', 'warning'); return; }
    if (values.get('type') !== rule.type || values.get('movement') !== 'entries' || values.get('scheduleMatch') === 'no') {
      toast('A simulação não corresponde às condições desta regra.', 'info');
      return;
    }
    const alertMode = rule.mode === 'alarm';
    const event = {
      type: rule.type as VmsEvent['type'],
      title: alertMode ? 'Alerta simulado de perímetro' : 'Marcação simulada de gravação',
      description: 'Resultado da simulação para a regra ' + rule.name + '.',
      cameraId: rule.cameraId,
      ...nextMoment(events, todayIso()),
      severity: alertMode ? 'warning' : 'info',
      status: 'new',
      area: rule.name,
      perimeterId: rule.id
    } as unknown as Omit<VmsEvent, 'id'>;
    closeModal();
    await eventActions.create(event);
    toast('Ocorrência de simulação adicionada ao histórico local.', 'success');
  };

  const simulate = () => {
    if (!rule.active || !camera) { toast('O perímetro precisa estar ativo e associado a uma câmera.', 'warning'); return; }
    openModal({
      title: 'Simular ocorrência',
      body: <>
        <DemoCallout>Configure o cenário para conferir a resposta da regra no protótipo.</DemoCallout>
        <form id="an-perimeter-test" className="form-grid an-test-form" onSubmit={runTest}>
          <SelectField label="Tipo detectado" name="type" defaultValue={rule.type} options={optionEntries(perimeterTypes)} required />
          <SelectField label="Movimento" name="movement" defaultValue="entries" options={[{ value: 'entries', label: 'Entra na área' }, { value: 'outside', label: 'Permanece fora da área' }]} required />
          <SelectField label="Horário de teste" name="scheduleMatch" defaultValue="yes" full help={rule.schedule} required
            options={[{ value: 'yes', label: 'Dentro do horário configurado' }, { value: 'no', label: 'Fora do horário configurado' }]} />
        </form>
      </>,
      footer: <>
        <Button variant="secondary" onClick={closeModal}>Cancelar</Button>
        <Button type="submit" icon="play" variant="primary" form="an-perimeter-test">Executar simulação</Button>
      </>
    });
  };

  return (
    <div className="section-stack an-page">
      <BackLink to="/perimetros" label="Perímetros" />
      <PageHeader title={rule.name} description="Área de referência da câmera e condições de entrada." actions={<>
        <Button to={path + '/editar'} variant="secondary" icon="edit">Editar regra</Button>
        <Button icon="play" variant="primary" onClick={simulate} disabled={!rule.active || !camera}>Simular ocorrência</Button>
      </>} />
      <div className="an-detail-grid">
        <div className="section-stack">
          <Card title="Área monitorada">
            <div className="an-zone-media"><PerimeterPreview camera={camera} zone={zone} /></div>
            <div className="an-evidence-caption"><span>{camera?.name || 'Câmera indisponível'}</span>{isDemo() && <span>Imagem de demonstração</span>}</div>
          </Card>
        </div>
        <div className="section-stack">
          <Card title="Condições da regra">
            <DefinitionList entries={[
              ['Estado', <PerimeterBadge rule={rule} />], ['Câmera', <EventSource camera={camera} />], ['Entrada de', perimeterTypes[rule.type] || 'Ocorrência'],
              ['Resposta', perimeterModes[rule.mode] || '—'], ['Horário', rule.schedule || '—'], ['Área da imagem', `${zone.width}% × ${zone.height}%`]
            ]} />
            <div className="an-action-row">
              <Button icon={rule.active ? 'pause' : 'play'} variant="secondary" onClick={() => void toggle()}>{rule.active ? 'Pausar regra' : 'Reativar regra'}</Button>
              <Button icon="trash" variant="danger" onClick={removeRule}>Excluir regra</Button>
            </div>
          </Card>
          <DemoNotice>O teste avalia o gatilho no protótipo e registra a resposta simulada no histórico local.</DemoNotice>
        </div>
      </div>
      <Card title="Ocorrências da simulação" action={<span className="an-result-count">{related.length}</span>}>
        {related.length ? <EventRows config={modules.alerts} events={related} cameras={cameras} mobile={mobile} />
          : <EmptyState title="Nenhuma ocorrência simulada" description="Os gatilhos acionados nesta regra aparecem aqui." />}
      </Card>
    </div>
  );
}

export function PerimeterFormPage({ edit }: { edit: boolean }) {
  const { id } = useParams();
  const { data: allRules, isLoading } = useCollection('perimeters');
  const { data: cameras, isLoading: loadingCameras } = useVisibleCameras();
  const rules = withoutHidden(allRules, useHiddenCameraIds());
  if (isLoading || loadingCameras) return <Loading />;
  const rule = edit ? (rules.find(x => x.id === id) as AnPerimeter | undefined) ?? null : null;
  if (edit && !rule) return <Missing path="/perimetros" name="Perímetro" />;
  return <PerimeterForm key={rule?.id || 'novo'} rule={rule} cameras={cameras} />;
}

function PerimeterForm({ rule, cameras }: { rule: AnPerimeter | null; cameras: Camera[] }) {
  const mobile = useIsMobile();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const { create, update } = useCollectionActions('perimeters');
  const returnPath = rule ? detailPath('/perimetros', rule.id) : '/perimetros';
  const initialZone = validatedZone(rule?.zone || defaultZone) || defaultZone;
  const [cameraId, setCameraId] = useState(rule?.cameraId || cameras[0]?.id || '');
  const [zoneText, setZoneText] = useState<Record<keyof Zone, string>>({
    left: String(initialZone.left), top: String(initialZone.top), width: String(initialZone.width), height: String(initialZone.height)
  });
  const camera = cameras.find(c => c.id === cameraId);
  const zone = validatedZone(zoneText);
  const cameraOptions = [{ value: '', label: 'Selecione uma câmera' }, ...cameras.map(item => ({ value: item.id, label: item.name }))];
  if (cameraId && !camera) cameraOptions.push({ value: cameraId, label: 'Câmera indisponível' });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const record = {
      name: String(values.get('name') || '').trim(),
      cameraId: String(values.get('cameraId') || ''),
      type: String(values.get('type') || ''),
      mode: String(values.get('mode') || ''),
      schedule: String(values.get('schedule') || '').trim(),
      active: Boolean(values.get('active')),
      zone
    };
    if (!record.name || !record.schedule || record.name.length > 80 || record.schedule.length > 80 ||
      !cameras.some(c => c.id === record.cameraId) || !Object.hasOwn(perimeterTypes, record.type) || !Object.hasOwn(perimeterModes, record.mode)) {
      toast('Preencha o nome, a câmera, a condição, a resposta e o horário.', 'warning');
      return;
    }
    if (!zone) {
      toast('A área precisa caber no quadro e medir pelo menos 5% em cada dimensão.', 'warning');
      return;
    }
    const saved = rule ? await update(rule.id, record as Partial<Perimeter>) : await create(record as Omit<Perimeter, 'id'>);
    navigate(detailPath('/perimetros', (saved as Perimeter | undefined)?.id || rule?.id || ''));
    toast(isDemo() ? 'Perímetro salvo na demonstração.' : 'Perímetro salvo.', 'success');
  };

  const zoneField = (label: string, key: keyof Zone, min: number) => (
    <TextField label={label} name={key} type="number" min={min} max={100} step={1} required value={zoneText[key]}
      onChange={e => setZoneText(z => ({ ...z, [key]: e.target.value }))}
      {...(mobile ? { inputMode: 'numeric' as const, 'aria-describedby': 'an-zone-message' } : {})} />
  );
  const zoneFields = <>
    {zoneField('Distância da esquerda (%)', 'left', 0)}
    {zoneField('Distância do topo (%)', 'top', 0)}
    {zoneField('Largura (%)', 'width', 5)}
    {zoneField('Altura (%)', 'height', 5)}
  </>;
  const preview = <>
    <div className="an-zone-media" id="an-zone-preview"><PerimeterPreview camera={camera} zone={zone} /></div>
    <p className="an-evidence-caption" id="an-zone-message" role="status">{zone ? (isDemo() ? 'Cena de demonstração' : camera?.name || '') : 'Ajuste a área para que caiba no quadro.'}</p>
  </>;
  const conditions = (
    <Card title="Condições da regra">
      <div className="form-grid">
        <TextField label="Nome do perímetro" name="name" defaultValue={rule?.name || ''} placeholder="Ex. Acesso de serviço" required full maxLength={80} />
        <SelectField label="Câmera" name="cameraId" value={cameraId} onChange={e => setCameraId(e.target.value)} options={cameraOptions} required full />
        <SelectField label="Entrada de" name="type" defaultValue={rule?.type || 'person'} options={optionEntries(perimeterTypes)} required />
        <SelectField label="Resposta simulada" name="mode" defaultValue={rule?.mode || 'alarm'} options={optionEntries(perimeterModes)} required />
        <TextField label="Horário" name="schedule" defaultValue={rule?.schedule || 'Contínuo'} placeholder="Ex. Seg–sex, 07h–18h" required full maxLength={80}
          help="Informe a janela que será usada como referência no teste." />
        <label className="an-checkbox"><input type="checkbox" name="active" defaultChecked={rule?.active !== false} /><span>Regra ativa para simulação</span></label>
      </div>
    </Card>
  );

  return (
    <div className="section-stack an-page">
      <BackLink to={returnPath} label={rule ? rule.name : 'Perímetros'} />
      <PageHeader title={rule ? 'Editar perímetro' : 'Novo perímetro'} description="Selecione a câmera, o gatilho e a área da sua regra de demonstração." />
      {cameras.length ? (
        <form id="an-perimeter-form" className="section-stack" onSubmit={submit}>
          {mobile ? (
            <div className="an-detail-grid">
              {conditions}
              <Card title="Área e prévia">
                {preview}
                <p className="an-description an-zone-guidance">A prévia acompanha os valores abaixo. Posição e dimensões são porcentagens da imagem; a área deve caber inteira no quadro.</p>
                <div className="form-grid an-zone-controls">{zoneFields}</div>
              </Card>
            </div>
          ) : (
            <div className="an-detail-grid">
              <div className="section-stack">
                {conditions}
                <Card title="Dimensões da área">
                  <p className="an-description">Posição e dimensões em porcentagem da imagem. A área deve caber inteira no quadro.</p>
                  <div className="form-grid">{zoneFields}</div>
                </Card>
              </div>
              <div className="section-stack">
                <Card title="Prévia da área">{preview}</Card>
              </div>
            </div>
          )}
          <div className="form-actions an-form-actions">
            <Button to={returnPath} variant="secondary">Cancelar</Button>
            <Button type="submit" icon="save" variant="primary">Salvar perímetro</Button>
          </div>
        </form>
      ) : <EmptyState title="Cadastre uma câmera primeiro" description="Cada perímetro precisa de uma câmera de referência."
        action={<Button to="/cameras/nova" icon="plus" variant="primary">Cadastrar câmera</Button>} />}
    </div>
  );
}
