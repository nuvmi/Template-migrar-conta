// Regras de alarme (antes "Perímetros"): lista, detalhe, nova e editar.
// Uma câmera pode ter várias regras. O botão de pânico é uma regra sem câmera.
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useAlertActions, useCollection, useCollectionActions } from '../../api/hooks';
import type { Perimeter } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader, Stat } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { useHiddenCameraIds, useVisibleEvents, withoutHidden } from '../../hooks/useVisibleEvents';
import { channelLabels, ruleActiveAt, ruleSentence, ruleStats, scheduleSummary, windowLabel } from '../../lib/alarmRules';
import { filterRows } from '../../lib/core';
import { brClock, brWeekday, nowIso, todayIso } from '../../lib/dates';
import { EventRows } from './EventPages';
import {
  BackLink, ClearFilters, DefinitionList, DemoNotice, detailPath, Disclosure, EventSource, isDemo, latestFirst, MaybeFilterPanel, Missing, modules,
  SearchFilter, SelectFilter
} from './shared';
import { RuleForm } from './regras/RuleForm';
import { RuleStage } from './regras/RuleStage';
import { companyName, objectNames, objectsText, PanicScene, PriorityBadge, ruleCompanyId, RuleStateBadge, triggerLabel } from './regras/ruleUi';

const NEEDS_TUNING = 30;
const PANIC = 'panico';

function useRules() {
  const { data: allRules, isLoading } = useCollection('perimeters');
  const hidden = useHiddenCameraIds();
  const { data: cameras, isLoading: loadingCameras } = useVisibleCameras({ includeDrafts: true });
  // Botão de pânico não tem câmera: só aparece para quem vê alguma câmera da empresa dele.
  const companies = new Set(cameras.map(c => c.companyId).filter(Boolean));
  const rules = withoutHidden(allRules, hidden).filter(r => r.kind !== 'panic' || !r.companyId || companies.has(r.companyId));
  return { rules, isLoading: isLoading || loadingCameras };
}

function FalsePositiveRate({ fired, rate, falsePositives }: { fired: number; rate: number; falsePositives: number }) {
  if (!fired) return <span className="rg-muted">Sem disparos</span>;
  return (
    <span className="rg-stat-cell">
      <span><strong>{fired}</strong> {fired === 1 ? 'disparo' : 'disparos'}</span>
      <span className={rate > NEEDS_TUNING ? 'rg-fp-high' : 'rg-muted'}>{rate}% falso positivo{falsePositives ? ` (${falsePositives})` : ''}</span>
      {rate > NEEDS_TUNING && <Badge tone="warning">precisa de ajuste</Badge>}
    </span>
  );
}

export function PerimeterListPage() {
  const mobile = useIsMobile();
  const [query] = useSearchParams();
  const me = useMyPermissions();
  const canManage = me.can('perimeters.manage');
  const { toast } = useFeedback();
  const { rules } = useRules();
  const { data: cameras } = useVisibleCameras();
  const { data: events } = useVisibleEvents();
  const { data: companies } = useCollection('companies');
  const { update } = useCollectionActions('perimeters');
  const today = todayIso();
  const now = nowIso();
  const cameraFor = (id: string) => cameras.find(c => c.id === id);
  const perCamera = (id: string) => rules.filter(r => r.cameraId && r.cameraId === id).length;
  const businessHours = (rule: Perimeter) => companies.find(c => c.id === cameraFor(rule.cameraId)?.companyId)?.businessHours ?? [];
  const stats = new Map(rules.map(r => [r.id, ruleStats(events, r.id, today)]));

  const camFilter = query.get('camera');
  const matches = rules
    .filter(rule => !camFilter || (camFilter === PANIC ? rule.kind === 'panic' : rule.cameraId === camFilter))
    .filter(rule => !query.get('status') || (rule.active ? 'active' : 'paused') === query.get('status'))
    .filter(rule => !query.get('priority') || rule.priority === query.get('priority'));
  const searchable = matches.map(rule => ({
    ...rule, cameraName: rule.kind === 'panic' ? 'Botão de pânico' : cameraFor(rule.cameraId)?.name, sentence: ruleSentence(rule),
    when: scheduleSummary(rule.windows, rule.outsideBusinessHours), objectsLabel: objectNames(rule.objects).join(' ')
  }));
  const filtered = filterRows(searchable, query.get('q') || '', ['name', 'cameraName', 'sentence', 'when', 'objectsLabel']);

  const toggle = async (rule: Perimeter) => {
    try {
      await update(rule.id, { active: !rule.active });
      toast(rule.active ? `Regra "${rule.name}" pausada.` : `Regra "${rule.name}" ativada.`, 'success');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível mudar a regra.', 'danger'); }
  };

  const rows = filtered.map(rule => {
    const path = detailPath('/perimetros', rule.id);
    const s = stats.get(rule.id)!;
    const count = perCamera(rule.cameraId);
    return [
      <span className="rg-rule-cell"><span className="an-row-icon" aria-hidden="true"><Icon name={rule.kind === 'panic' ? 'alert' : rule.shape?.kind === 'line' ? 'route' : 'target'} size={16} /></span>
        <span><Link className="an-row-link" to={path}>{rule.name}</Link><span className="rg-sentence-short">{rule.sentence}</span></span></span>,
      rule.kind === 'panic'
        ? <span className="rg-cam-cell"><strong>Botão de pânico</strong><span className="an-cell-meta">App, botão físico ou API</span></span>
        : <span className="rg-cam-cell"><EventSource camera={cameraFor(rule.cameraId)} />{count > 1 && <Link className="rg-count-link" to={`/perimetros?camera=${encodeURIComponent(rule.cameraId)}`}>{count} regras nesta câmera</Link>}</span>,
      <PriorityBadge value={rule.priority} />,
      <span className="rg-cam-cell"><span>{triggerLabel(rule)}</span><span className="an-cell-meta">{objectsText(rule)}</span></span>,
      <span className="rg-when-cell">{rule.when}</span>,
      <FalsePositiveRate {...s} />,
      <label className="rg-list-switch"><input type="checkbox" className="switch" checked={rule.active} disabled={!canManage}
        aria-label={`${rule.active ? 'Pausar' : 'Ativar'} a regra ${rule.name}`} onChange={() => void toggle(rule)} />
        <span>{rule.active ? (ruleActiveAt(rule, brWeekday(now), brClock(now), businessHours(rule)) ? 'Ativa agora' : 'Ativa · fora do horário') : 'Pausada'}</span></label>,
      mobile
        ? <span className="an-table-actions rg-actions">
          <Button to={path} icon="eye" variant="secondary">Ver regra</Button>
          {canManage && <Button to={path + '/editar'} icon="edit" variant="secondary">Editar</Button>}
        </span>
        : <span className="rg-actions">
          <Button to={path} icon="eye" variant="ghost" className="rg-icon-btn" aria-label={`Ver a regra ${rule.name}`}><span className="sr-only">Ver</span></Button>
          {canManage && <Button to={path + '/editar'} icon="edit" variant="ghost" className="rg-icon-btn" aria-label={`Editar a regra ${rule.name}`}><span className="sr-only">Editar</span></Button>}
        </span>
    ];
  });

  const activeCount = rules.filter(r => r.active).length;
  const activeNow = rules.filter(r => ruleActiveAt(r, brWeekday(now), brClock(now), businessHours(r))).length;
  const fired = [...stats.values()].reduce((s, x) => s + x.fired, 0);
  const tuning = [...stats.values()].filter(x => x.rate > NEEDS_TUNING).length;
  const statGrid = (
    <div className="stats-grid an-stats">
      <Stat label="Regras" value={rules.length} meta={`${activeCount} ligadas · ${rules.length - activeCount} pausadas`} icon="shield" tone="info" />
      <Stat label="Valendo agora" value={activeNow} meta={`Horário de ${brClock(now)}`} icon="clock" tone="success" />
      <Stat label="Disparos em 7 dias" value={fired} meta="Todas as regras" icon="bell" tone="warning" />
      <Stat label="Precisam de ajuste" value={tuning} meta={`Mais de ${NEEDS_TUNING}% de falso positivo`} icon="sliders" tone="danger" />
    </div>
  );
  const actions = canManage ? <>
    <Button to="/perimetros/novo?tipo=panico" icon="alert">Novo botão de pânico</Button>
    <Button to="/perimetros/novo" icon="plus" variant="primary">Nova regra</Button>
  </> : undefined;
  const cameraOptions = [{ value: '', label: 'Todas as câmeras' }, { value: PANIC, label: 'Botão de pânico' },
    ...cameras.filter(c => rules.some(r => r.cameraId === c.id)).map(c => ({ value: c.id, label: c.name }))];

  return (
    <div className="section-stack an-page rg-page">
      <PageHeader title="Regras de alarme" description="O que dispara, quando vale, quem é avisado e qual a resposta. Uma câmera pode ter várias regras." actions={actions} />
      {mobile ? <Disclosure label="Resumo das regras" meta={`${activeNow} valendo agora`} icon="chart" className="an-stats-panel">{statGrid}</Disclosure> : statGrid}
      <Card title="Regras" action={<span className="an-result-count">{filtered.length} de {rules.length}</span>}>
        <div className="an-filterbar">
          <SearchFilter placeholder="Buscar regra, câmera ou objeto" />
          <MaybeFilterPanel mobile={mobile} keys={['camera', 'status', 'priority']}>
            <SelectFilter label="Câmera" queryKey="camera" options={cameraOptions} />
            <SelectFilter label="Estado" queryKey="status" options={[{ value: '', label: 'Todos os estados' }, { value: 'active', label: 'Ligadas' }, { value: 'paused', label: 'Pausadas' }]} />
            <SelectFilter label="Prioridade" queryKey="priority" options={[{ value: '', label: 'Todas as prioridades' }, { value: 'critical', label: 'Crítica' }, { value: 'warning', label: 'Atenção' }, { value: 'info', label: 'Informativa' }]} />
          </MaybeFilterPanel>
          <ClearFilters path="/perimetros" />
        </div>
        {filtered.length
          ? <DataTable headers={['Regra', 'Câmera', 'Prioridade', 'Gatilho', 'Quando', 'Últimos 7 dias', 'Ligada', mobile ? '' : 'Ações']} rows={rows} rowKeys={filtered.map(x => x.id)} className="an-table rg-table" />
          : <EmptyState title="Nenhuma regra encontrada" description="Crie uma regra ou ajuste os filtros." action={canManage ? <Button to="/perimetros/novo" icon="plus" variant="primary">Nova regra</Button> : undefined} />}
      </Card>
      <DemoNotice>Disparos e falsos positivos vêm das ocorrências de exemplo. "Testar" cria uma ocorrência de teste na fila de alertas.</DemoNotice>
    </div>
  );
}

export function PerimeterDetailPage() {
  const mobile = useIsMobile();
  const { id } = useParams();
  const navigate = useNavigate();
  const me = useMyPermissions();
  const canManage = me.can('perimeters.manage');
  const { toast, confirm } = useFeedback();
  const { rules, isLoading } = useRules();
  const { data: cameras, isLoading: loadingCameras } = useVisibleCameras();
  const { data: events } = useVisibleEvents();
  const { data: groups } = useCollection('groups');
  const { data: users } = useCollection('users');
  const { data: companies } = useCollection('companies');
  const { data: centrals } = useCollection('centrals');
  const actions = useCollectionActions('perimeters');
  const { simulate } = useAlertActions();
  if (isLoading || loadingCameras) return <Loading />;
  const rule = rules.find(x => x.id === id);
  if (!rule) return <Missing path="/perimetros" name="Regra de alarme" />;
  const path = detailPath('/perimetros', rule.id);
  const camera = cameras.find(c => c.id === rule.cameraId);
  const companyId = ruleCompanyId(rule, cameras, groups);
  const company = companies.find(c => c.id === companyId);
  const related = latestFirst(events.filter(event => event.perimeterId === rule.id));
  const s = ruleStats(events, rule.id, todayIso());
  const now = nowIso();
  const activeNow = ruleActiveAt(rule, brWeekday(now), brClock(now), company?.businessHours ?? []);
  const sameCamera = rule.cameraId ? rules.filter(r => r.cameraId === rule.cameraId).length : 0;

  const toggle = async () => {
    await actions.update(rule.id, { active: !rule.active });
    toast(rule.active ? 'Regra pausada.' : 'Regra ativada.', 'success');
  };
  const runTest = async () => {
    try {
      const ev = await simulate(rule.id);
      toast(`Ocorrência de teste criada (${ev.id}). Ela aparece em "Ocorrências recentes".`, 'success');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível testar.', 'danger'); }
  };
  const removeRule = () => confirm({
    title: 'Excluir regra',
    body: `Excluir a regra "${rule.name}"? As ocorrências antigas continuam na fila.`,
    label: 'Excluir regra', danger: true,
    async onConfirm() {
      await actions.remove(rule.id);
      navigate('/perimetros');
      toast('Regra excluída.', 'success');
    }
  });

  const central = company?.monitoring ? centrals.find(c => c.id === company.monitoring!.centralId) : undefined;
  const action = cameras.flatMap(c => c.actions ?? []).find(a => a.id === rule.responses.actionId);
  const responses: Array<[string, boolean, string?]> = [
    ['Gerar alerta', rule.responses.alert],
    ...(rule.kind === 'panic' ? [] : [['Marcar a gravação', rule.responses.markRecording], ['Gerar corte automático', rule.responses.autoClip, '30 s antes a 30 s depois']] as Array<[string, boolean, string?]>),
    ['Acionar botão de ação', !!rule.responses.actionId, action?.name],
    ['Enviar para a central', !!rule.responses.central, rule.responses.central
      ? `${central?.name ?? 'Central'} · zona ${rule.responses.central.zone}${rule.responses.central.partition ? ` · partição ${rule.responses.central.partition}` : ''}${rule.responses.central.onlyAfterConfirm ? ' · só depois que o operador confirmar' : ''}`
      : undefined]
  ];
  const groupNames = groups.filter(g => rule.notify.groupIds.includes(g.id)).map(g => g.name);
  const userNames = users.filter(u => rule.notify.userIds.includes(u.id)).map(u => u.name);

  return (
    <div className="section-stack an-page rg-page">
      <BackLink to="/perimetros" label="Regras de alarme" />
      <PageHeader title={rule.name} description={<span className="rg-title-meta"><RuleStateBadge rule={rule} /><PriorityBadge value={rule.priority} />
        <span>{rule.kind === 'panic' ? 'Botão de pânico' : camera?.name ?? 'Câmera indisponível'}{companyName(companies, companyId) ? ` · ${companyName(companies, companyId)}` : ''}</span></span>}
        actions={canManage ? <>
          <Button icon="play" onClick={() => void runTest()}>Testar</Button>
          <Button icon={rule.active ? 'pause' : 'power'} onClick={() => void toggle()}>{rule.active ? 'Pausar' : 'Ativar'}</Button>
          <Button to={path + '/editar'} icon="edit" variant="primary">Editar regra</Button>
        </> : undefined} />
      <p className="rg-sentence rg-sentence-wide"><Icon name="info" size={16} /><span>{ruleSentence(rule)}</span></p>
      <div className="stats-grid an-stats">
        <Stat label="Disparos em 7 dias" value={s.fired} meta={related.length ? `${related.length} no histórico` : 'Nenhum ainda'} icon="bell" tone="info" />
        <Stat label="Falsos positivos" value={s.falsePositives} meta="Classificados nos 7 dias" icon="x" tone="neutral" />
        <Stat label="% falso positivo" value={`${s.rate}%`} meta={s.rate > NEEDS_TUNING ? 'Precisa de ajuste' : 'Dentro do esperado'} icon="sliders" tone={s.rate > NEEDS_TUNING ? 'danger' : 'success'} />
        <Stat label="Agora" value={activeNow ? 'Valendo' : 'Parada'} meta={rule.active ? `Horário de ${brClock(now)}` : 'Regra pausada'} icon="clock" tone={activeNow ? 'success' : 'warning'} />
      </div>
      <div className="rg-layout">
        <div className="rg-col-scene">
          <Card title={rule.kind === 'panic' ? 'Origem do disparo' : 'Cena e desenho'}
            action={sameCamera > 1 ? <Link className="link" to={`/perimetros?camera=${encodeURIComponent(rule.cameraId)}`}>{sameCamera} regras nesta câmera</Link> : undefined}>
            {rule.kind === 'panic' ? <PanicScene /> : <RuleStage camera={camera} shape={rule.shape} />}
            {rule.kind !== 'panic' && <p className="rg-muted">{rule.shape?.kind === 'line' ? 'Linha de passagem. A e B são os lados; a seta mostra o sentido que dispara.' : rule.shape ? `Área com ${rule.shape.points.length} pontos.` : 'Sem desenho.'}{isDemo() ? ' Cena de demonstração.' : ''}</p>}
          </Card>
        </div>
        <div className="rg-col-settings section-stack">
          {rule.kind !== 'panic' && (
            <Card title="Detecção">
              <DefinitionList entries={[
                ['Câmera', <EventSource camera={camera} />],
                ['Gatilho', triggerLabel(rule) + (rule.trigger === 'dwell' ? ` · ${rule.dwellSeconds} s` : '')],
                ['Objetos', objectsText(rule)],
                ['Sensibilidade', `${rule.sensitivity} de 5`],
                ['Confiança mínima', `${rule.minConfidence}%`]
              ]} />
            </Card>
          )}
          <Card title="Quando">
            {rule.windows.length || rule.outsideBusinessHours ? (
              <ul className="rg-plain-list">
                {rule.windows.map((w, i) => <li key={i}><Icon name="clock" size={15} />{windowLabel(w)}</li>)}
                {rule.outsideBusinessHours && <li><Icon name="building" size={15} />Fora do horário comercial{company?.businessHours?.length ? ` (${scheduleSummary(company.businessHours)})` : ''}</li>}
              </ul>
            ) : <p className="rg-muted">Sempre (sem janela de horário).</p>}
          </Card>
          <Card title="Quem é avisado">
            <DefinitionList entries={[
              ['Grupos', groupNames.length ? groupNames.join(', ') : '—'],
              ['Usuários', userNames.length ? userNames.join(', ') : '—'],
              ['Canais', rule.notify.channels.length ? <span className="chips">{rule.notify.channels.map(c => <span key={c} className="chip active">{channelLabels[c]}</span>)}</span> : '—']
            ]} />
          </Card>
          <Card title="Resposta">
            <ul className="rg-plain-list">
              {responses.map(([label, on, extra]) => <li key={label} className={on ? '' : 'off'}><Icon name={on ? 'checkCircle' : 'x'} size={15} /><span>{label}{on && extra ? <small> · {extra}</small> : null}</span></li>)}
            </ul>
          </Card>
          {canManage && <div className="an-action-row"><Button icon="trash" variant="danger" onClick={removeRule}>Excluir regra</Button></div>}
        </div>
      </div>
      <Card title="Ocorrências recentes" action={<span className="an-result-count">{related.length}</span>}>
        {related.length ? <EventRows config={modules.alerts} events={related.slice(0, 10)} cameras={cameras} mobile={mobile} />
          : <EmptyState title="Nenhuma ocorrência ainda" description="Os disparos desta regra aparecem aqui. Use Testar para criar uma ocorrência de teste." />}
      </Card>
    </div>
  );
}

export function PerimeterFormPage({ edit }: { edit: boolean }) {
  const { id } = useParams();
  const [query] = useSearchParams();
  const me = useMyPermissions();
  const { rules, isLoading } = useRules();
  const { data: cameras, isLoading: loadingCameras } = useVisibleCameras();
  const groups = useCollection('groups');
  const users = useCollection('users');
  const companies = useCollection('companies');
  if (isLoading || loadingCameras || groups.isLoading || users.isLoading || companies.isLoading) return <Loading />;
  const rule = edit ? rules.find(x => x.id === id) ?? null : null;
  if (edit && !rule) return <Missing path="/perimetros" name="Regra de alarme" />;
  if (!me.can('perimeters.manage')) {
    return <>
      <PageHeader title={rule ? rule.name : 'Nova regra de alarme'} />
      <EmptyState title="Sem permissão" description="Você precisa da permissão “Configurar regras de alarme”." action={<Button to="/perimetros" icon="chevronLeft">Voltar às regras</Button>} />
    </>;
  }
  const panic = rule ? rule.kind === 'panic' : query.get('tipo') === PANIC;
  if (!panic && !cameras.length) {
    return <>
      <PageHeader title="Nova regra de alarme" />
      <EmptyState title="Cadastre uma câmera primeiro" description="A regra de detecção precisa de uma câmera."
        action={<Button to="/cameras/nova" icon="plus" variant="primary">Cadastrar câmera</Button>} />
    </>;
  }
  return <RuleForm key={(rule?.id ?? 'novo') + (panic ? '-p' : '')} rule={rule} cameras={cameras} rules={rules} initialCamera={query.get('camera') ?? undefined} panic={panic} />;
}
