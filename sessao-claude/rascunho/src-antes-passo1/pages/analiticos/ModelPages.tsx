// Machine learning (/machine-learning e /machine-learning/:id). Conversão de listModels() e detailModel().
import { Link, useParams, useSearchParams } from 'react-router';
import { useCollection, useCollectionActions } from '../../api/hooks';
import type { Model } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, Stat } from '../../components/ui';
import { useIsMobile } from '../../hooks/useQueryParams';
import { filterRows } from '../../lib/core';
import {
  BackLink, ClearFilters, Confidence, currentStamp, DefinitionList, DemoCallout, DemoNotice, detailPath, Disclosure, displayDate,
  HistoryList, historyEntries, isDemo, MaybeFilterPanel, Missing, modelActions, modelStates, modelTransitions, optionEntries, percent,
  SearchFilter, SelectFilter, StateBadge, type AnModel
} from './shared';

export function ModelListPage() {
  const mobile = useIsMobile();
  const [query] = useSearchParams();
  const { data: models } = useCollection('models');
  const filtered = models.filter(model => !query.get('status') || model.status === query.get('status'));
  const matches = filterRows(filtered, query.get('q') || '', ['name', 'type', 'version']);
  const rows = matches.map(model => [
    <span className="an-event-cell"><span className="an-row-icon" aria-hidden="true"><Icon name="brain" size={18} /></span>
      <span><Link className="an-row-link" to={detailPath('/machine-learning', model.id)}>{model.name}</Link><span className="an-cell-meta">{model.type}</span></span></span>,
    <span className="mono">{model.version}</span>,
    <StateBadge labels={modelStates} value={model.status} />,
    <Confidence value={model.accuracy} />,
    displayDate(model.updated),
    <Button to={detailPath('/machine-learning', model.id)} variant="ghost" icon="chevronRight">Ver modelo</Button>
  ]);
  const stats = (
    <div className="stats-grid an-stats an-stats-three">
      <Stat label="Modelos catalogados" value={models.length} meta="Todas as versões listadas" icon="brain" tone="info" />
      <Stat label="Ativos" value={models.filter(m => m.status === 'active').length} meta={isDemo() ? 'Estado da demonstração' : 'Em operação'} icon="checkCircle" tone="success" />
      <Stat label="Em avaliação" value={models.filter(m => m.status === 'testing').length} meta="Aguardando revisão" icon="activity" tone="warning" />
    </div>
  );
  return (
    <div className="section-stack an-page">
      <PageHeader title="Machine learning" description="Consulte versões e acompanhe o estado dos modelos de demonstração." />
      {mobile ? <Disclosure label="Resumo dos modelos" meta={`${models.length} modelos`} icon="chart" className="an-stats-panel">{stats}</Disclosure> : stats}
      <Card title="Catálogo de modelos" action={<span className="an-result-count">{matches.length} de {models.length}</span>}>
        <div className="an-filterbar">
          <SearchFilter placeholder="Buscar modelo ou versão" />
          <MaybeFilterPanel mobile={mobile} keys={['status']}>
            <SelectFilter label="Estado" queryKey="status" options={[{ value: '', label: 'Todos os estados' }, ...optionEntries(modelStates)]} />
          </MaybeFilterPanel>
          <ClearFilters path="/machine-learning" />
        </div>
        {matches.length
          ? <DataTable headers={['Modelo', 'Versão', 'Estado', 'Precisão de exemplo', 'Data da amostra', mobile ? '' : 'Ações']} rows={rows} rowKeys={matches.map(x => x.id)} className="an-table" />
          : <EmptyState title="Nenhum modelo encontrado" description="Ajuste os filtros para consultar o catálogo." />}
      </Card>
      <DemoNotice>Os estados são salvos localmente. As métricas vêm das amostras do protótipo.</DemoNotice>
    </div>
  );
}

export function ModelDetailPage() {
  const mobile = useIsMobile();
  const { id } = useParams();
  const { data: models, isLoading } = useCollection('models');
  const { update } = useCollectionActions('models');
  const { toast, openModal, closeModal, confirm } = useFeedback();
  if (isLoading) return <Loading />;
  const model = models.find(x => x.id === id) as AnModel | undefined;
  if (!model) return <Missing path="/machine-learning" name="Modelo" />;

  const changeStatus = (status: string) => {
    if (!modelTransitions[model.status]?.includes(status)) return;
    const change = async () => {
      const oldState = modelStates[model.status]?.[0] ?? model.status;
      await update(model.id, { status, history: [...historyEntries(model), { label: 'Estado atualizado', date: currentStamp(), text: `${oldState} → ${modelStates[status][0]}` }] } as Partial<Model>);
      toast(isDemo() ? 'Estado do modelo atualizado na demonstração.' : 'Estado do modelo atualizado.', 'success');
    };
    if (status === 'active') {
      confirm({
        title: 'Ativar modelo na demonstração',
        body: 'O estado desta versão será atualizado neste navegador.',
        label: 'Ativar modelo',
        onConfirm: change
      });
      return;
    }
    void change();
  };

  const openReport = () => openModal({
    title: 'Avaliação de exemplo',
    body: <>
      <DemoCallout>Visualização dos valores cadastrados para o protótipo.</DemoCallout>
      <DefinitionList entries={[
        ['Modelo', model.name], ['Versão', <span className="mono">{model.version}</span>],
        ['Precisão da amostra', <Confidence value={model.accuracy} />], ['Data da amostra', displayDate(model.updated)]
      ]} />
    </>,
    footer: <Button variant="secondary" onClick={closeModal}>Fechar</Button>
  });

  const metrics = percent(model.accuracy);
  const history = [{ label: 'Versão incluída no catálogo', date: displayDate(model.updated), text: model.version }, ...historyEntries(model)].reverse();
  const metricCard = (
    <Card title="Precisão de exemplo">
      <div className="an-model-metric"><span className="an-model-icon"><Icon name="brain" size={34} /></span><div>
        <strong className="an-model-value">{metrics === null ? '—' : metrics.toLocaleString('pt-BR') + '%'}</strong>
        <p>Valor registrado para esta versão na base demonstrativa.</p>
      </div></div>
      <Confidence value={model.accuracy} />
      <div className="an-action-row"><Button icon="file" variant="secondary" onClick={openReport}>Ver avaliação de exemplo</Button></div>
    </Card>
  );
  const historyCard = <Card title="Histórico do modelo"><HistoryList items={history} /></Card>;
  const detailsCard = (
    <Card title="Detalhes da versão">
      <DefinitionList entries={[
        ['Identificador', <span className="mono">{model.id}</span>], ['Versão', <span className="mono">{model.version}</span>],
        ['Categoria', model.type], ['Estado', <StateBadge labels={modelStates} value={model.status} />], ['Atualização da amostra', displayDate(model.updated)]
      ]} />
    </Card>
  );
  const callout = <DemoNotice>A avaliação exibe métricas preenchidas para esta versão. Os controles alteram o estado da demonstração.</DemoNotice>;
  const transitions = modelTransitions[model.status] || [];

  return (
    <div className="section-stack an-page">
      <BackLink to="/machine-learning" label="Machine learning" />
      <PageHeader title={model.name} description={`${model.type || 'Modelo'} · versão ${model.version || '—'}`}
        actions={transitions.length ? transitions.map(status =>
          <Button key={status} variant={status === 'paused' ? 'secondary' : 'primary'} icon={status === 'paused' ? 'pause' : 'play'} onClick={() => changeStatus(status)}>{modelActions[status]}</Button>) : undefined} />
      {mobile
        ? <div className="an-detail-grid">{metricCard}{detailsCard}{historyCard}{callout}</div>
        : <div className="an-detail-grid">
          <div className="section-stack">{metricCard}{historyCard}</div>
          <div className="section-stack">{detailsCard}{callout}</div>
        </div>}
    </div>
  );
}
