p='src/pages/analiticos/EventPages.tsx'
s=open(p,encoding='utf8').read()
def rep(a,b):
    global s
    assert s.count(a)==1, a
    s=s.replace(a,b)
rep("""const statusOptions: Record<string, Array<[string, string, string, string]>> = {
  new: [['reviewing', 'Iniciar revisão', 'play', 'primary']],
  reviewing: [['resolved', 'Marcar como resolvido', 'check', 'primary'], ['new', 'Voltar para a fila', 'chevronLeft', 'secondary']],
  resolved: [['new', 'Reabrir ocorrência', 'refresh', 'secondary']]
};
""","""// "resolved" abre a janela de classificação (Confirmado, Falso positivo ou Teste).
const statusOptions: Record<string, Array<[string, string, string, string]>> = {
  new: [['reviewing', 'Iniciar revisão', 'play', 'secondary'], ['resolved', 'Resolver', 'check', 'primary']],
  reviewing: [['new', 'Voltar para a fila', 'chevronLeft', 'secondary'], ['resolved', 'Resolver', 'check', 'primary']],
  resolved: [['new', 'Reabrir ocorrência', 'refresh', 'secondary']]
};
""")
rep("""  return '/gravacoes?' + query.toString();
}
""","""  return '/gravacoes?' + query.toString();
}

/** Tela de cortes já aberta no momento da ocorrência (o corte fica ligado a ela). */
function clipPath(event: VmsEvent) {
  const query = new URLSearchParams({ camera: event.cameraId, date: event.date, time: event.time.length === 5 ? event.time + ':00' : event.time, event: event.id });
  return '/gravacoes?' + query.toString();
}
""")
rep("""  const { update } = useCollectionActions('events');
  if (isLoading""","""  const { update } = useCollectionActions('events');
  const me = useMyPermissions();
  const openClassify = useClassifyDialog();
  if (isLoading""")
rep("""  const changeStatus = async (status: string) => {
    const allowed: Record<string, string[]> = { new: ['reviewing'], reviewing: ['resolved', 'new'], resolved: ['new'] };
    if (!allowed[event.status]?.includes(status)) return;
    await addHistory({ label: 'Estado atualizado', date: currentStamp(), text: `${review[event.status][0]} → ${review[status][0]}` }, { status: status as VmsEvent['status'] });
    toast('Estado da ocorrência atualizado.', 'success');
  };""","""  const canHandle = me.can('events.handle');
  const changeStatus = async (status: string) => {
    const allowed: Record<string, string[]> = { new: ['reviewing', 'resolved'], reviewing: ['resolved', 'new'], resolved: ['new'] };
    if (!allowed[event.status]?.includes(status)) return;
    if (status === 'resolved') { openClassify(event); return; }
    // Reabrir tira a classificação: ao resolver de novo, a pessoa escolhe outra vez.
    const reopen = event.status === 'resolved' ? { classification: undefined, falseReason: undefined } : {};
    await addHistory({ label: 'Estado atualizado', date: currentStamp(), text: `${review[event.status][0]} → ${review[status][0]}` }, { status: status as VmsEvent['status'], ...reopen });
    toast('Estado da ocorrência atualizado.', 'success');
  };""")
rep("""  if (rule) details.push(['Perímetro', <Link className="link" to={detailPath('/perimetros', rule.id)}>{rule.name}</Link>]);""","""  if (rule) details.push(['Regra de alarme', <Link className="link" to={detailPath('/perimetros', rule.id)}>{rule.name}</Link>]);
  details.push(['Classificação', <ClassificationBadge value={event.classification} />]);""")
rep("""      <div className="an-action-row">{camera && <Button to={recordingPath(event)} icon="film" variant="secondary">Consultar gravações</Button>}{related}</div>""","""      <div className="an-action-row">
        {camera && <Button to={recordingPath(event)} icon="film" variant="secondary">Consultar gravações</Button>}
        {event.clipId ? <Button to={`/gravacoes/cortes/${encodeURIComponent(event.clipId)}`} icon="video" variant="secondary">Ver corte</Button>
          : camera && me.can('recordings.export') && <Button to={clipPath(event)} icon="video" variant="secondary">Gerar corte</Button>}
        {related}
      </div>""")
rep("""      <PageHeader title={eventLabel(config, event)} description={`${config.singular} · ${displayDate(event.date)} às ${event.time || '—'}`}
        actions={(statusOptions[event.status] || []).map(([status, label, icon, variant]) =>
          <Button key={status} icon={icon} variant={variant} onClick={() => void changeStatus(status)}>{label}</Button>)} />
      {mobile ? (
        <div className="an-detail-grid">{evidence}{detailsCard}{historyCard}{callout}</div>
      ) : (
        <div className="an-detail-grid">
          <div className="section-stack an-detail-main">{evidence}{historyCard}</div>
          <div className="section-stack an-detail-aside">{detailsCard}{callout}</div>
        </div>
      )}""","""      <PageHeader title={eventLabel(config, event)} description={`${config.singular} · ${displayDate(event.date)} às ${event.time || '—'}`}
        actions={canHandle ? (statusOptions[event.status] || []).map(([status, label, icon, variant]) =>
          <Button key={status} icon={icon} variant={variant} onClick={() => void changeStatus(status)}>{label}</Button>) : undefined} />
      {mobile ? (
        <div className="an-detail-grid">{evidence}{dispatchCard}{classificationCard}{detailsCard}{historyCard}{callout}</div>
      ) : (
        <div className="an-detail-grid">
          <div className="section-stack an-detail-main">{evidence}{historyCard}</div>
          <div className="section-stack an-detail-aside">{dispatchCard}{classificationCard}{detailsCard}{callout}</div>
        </div>
      )}""")
rep("""  const callout = config.guidance""","""  const classificationCard = <ClassificationCard event={event} canHandle={canHandle} />;
  const dispatchCard = event.dispatch ? <DispatchCard event={event} canHandle={canHandle} /> : null;
  const callout = config.guidance""")
open(p,'w',encoding='utf8').write(s)
