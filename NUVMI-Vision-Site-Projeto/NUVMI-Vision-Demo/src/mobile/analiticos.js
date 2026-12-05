
(function (N) {
  'use strict';

  const { e, ui } = N;
  const severity = {
    critical: ['Crítica', 'danger'],
    warning: ['Atenção', 'warning'],
    info: ['Informativa', 'info']
  };
  const review = {
    new: ['Novo', 'warning'],
    reviewing: ['Em revisão', 'info'],
    resolved: ['Resolvido', 'success']
  };
  const eventKinds = {
    person: 'Pessoa',
    vehicle: 'Veículo',
    plate: 'Placa',
    face: 'Facial',
    loss: 'Prevenção de perdas',
    object: 'Objeto'
  };
  const eventIcons = { person: 'user', vehicle: 'route', plate: 'plate', face: 'face', loss: 'shield', object: 'box' };
  const modules = {
    alerts: {
      path: '/alertas', title: 'Alertas', singular: 'Alerta', icon: 'bell', list: 'Fila de alertas',
      description: 'Priorize os eventos das câmeras e acompanhe a revisão de cada ocorrência.'
    },
    facial: {
      path: '/facial', title: 'Reconhecimento facial', singular: 'Evento facial', icon: 'face', list: 'Eventos faciais',
      description: 'Consulte os eventos faciais de demonstração e as referências do cadastro fictício.',
      types: ['face'], metric: 'Com referência', feature: 'Referências associadas',
      guidance: 'As correspondências são exemplos preenchidos para o protótipo. O cadastro usa nomes fictícios.'
    },
    objects: {
      path: '/objetos', title: 'Detecção de objetos', singular: 'Detecção de objeto', icon: 'box', list: 'Detecções de objetos',
      description: 'Acompanhe ocorrências de pessoas, veículos e objetos nas cenas de demonstração.',
      types: ['person', 'vehicle', 'object'], metric: 'Classes registradas', feature: 'Classe da detecção',
      guidance: 'As classes e a confiança exibidas pertencem às amostras de demonstração.'
    },
    loss: {
      path: '/prevencao-de-perdas', title: 'Prevenção de perdas', singular: 'Ocorrência de prevenção', icon: 'shield', list: 'Ocorrências registradas',
      description: 'Revise ocorrências nas áreas monitoradas e registre o contexto de cada análise.',
      types: ['loss'], metric: 'Ocorrências críticas', feature: 'Área monitorada',
      guidance: 'A classificação organiza a revisão operacional das amostras de demonstração.'
    },
    ocr: {
      path: '/ocr-lpr', title: 'OCR / LPR', singular: 'Leitura OCR / LPR', icon: 'plate', list: 'Leituras de placas',
      description: 'Pesquise placas de exemplo, confira a imagem da câmera e revise a confiança da leitura.',
      types: ['plate'], metric: 'Placas distintas', feature: 'Placa lida',
      guidance: 'Placas e níveis de confiança são dados de exemplo para revisão do fluxo.'
    }
  };
  const modelStates = {
    active: ['Ativo', 'success'],
    testing: ['Em avaliação', 'info'],
    paused: ['Pausado', 'neutral']
  };
  const modelTransitions = { active: ['paused'], testing: ['active', 'paused'], paused: ['testing'] };
  const modelActions = { active: 'Ativar na demonstração', testing: 'Retomar avaliação', paused: 'Pausar modelo' };
  const perimeterTypes = { person: 'Pessoa', vehicle: 'Veículo', object: 'Objeto' };
  const perimeterModes = { alarm: 'Gerar alerta', record: 'Marcar gravação' };
  const defaultZone = { left: 25, top: 22, width: 49, height: 53 };
  const data = () => N.state.data;
  const cameraFor = id => data().cameras.find(camera => camera.id === id);
  const eventFor = id => data().events.find(event => event.id === id);
  const modelFor = id => data().models.find(model => model.id === id);
  const perimeterFor = id => data().perimeters.find(rule => rule.id === id);
  const people = () => data().facialPeople ?? [];
  const detailPath = (path, id) => path + '/' + encodeURIComponent(id);
  const attr = (key, value) => `data-${key}="${e(value)}"`;

  function optionEntries(labels) {
    return Object.entries(labels).map(([value, label]) => ({ value, label: Array.isArray(label) ? label[0] : label }));
  }

  function stateBadge(labels, value) {
    const [label, tone] = Object.hasOwn(labels, value) ? labels[value] : ['Sem classificação', 'neutral'];
    return ui.badge(label, tone);
  }

  function displayDate(value) {
    const iso = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : value || 'Sem data';
  }

  function percent(value) {
    const number = typeof value === 'number' ? value : Number(String(value ?? '').replace('%', '').replace(',', '.'));
    return value !== '' && value != null && Number.isFinite(number) ? Math.max(0, Math.min(number, 100)) : null;
  }

  function confidence(value) {
    const number = percent(value);
    if (number === null) return '<span class="muted">Sem leitura</span>';
    return `<span class="an-confidence"><meter min="0" max="100" value="${e(number)}" aria-label="Confiança da amostra"></meter><strong class="mono">${e(number.toLocaleString('pt-BR'))}%</strong></span>`;
  }

  function kind(event) {
    return eventKinds[event.type] ?? 'Ocorrência';
  }

  function demoCallout(label) {
    return `<div class="callout callout-info an-demo">${ui.icon('info', 17)}<span>${e(label)}</span></div>`;
  }

  function back(path, label) {
    return `<a class="back-link an-back" href="#${e(path)}">${ui.icon('chevronLeft', 16)}${e(label)}</a>`;
  }

  function missing(path, name) {
    return ui.header(name, 'Verifique o endereço ou volte à lista.') +
      ui.empty('Registro não encontrado', 'Este registro pode ter sido removido da demonstração.', ui.button('Voltar à lista', { href: path, icon: 'chevronLeft' }));
  }

  function selectFilter(label, key, value, options) {
    return `<label class="an-filter-field"><span>${e(label)}</span><select class="field-control" data-query="${e(key)}">${options.map(option =>
      `<option value="${e(option.value)}"${value === option.value ? ' selected' : ''}>${e(option.label)}</option>`).join('')}</select></label>`;
  }

  function searchFilter(query, placeholder) {
    return `<label class="search-field an-search">${ui.icon('search', 17)}<input type="search" data-query="q" value="${e(query.get('q') || '')}" placeholder="${e(placeholder)}" aria-label="${e(placeholder)}"></label>`;
  }

  function clearFilters(path, query) {
    return [...query.values()].some(Boolean) ? ui.button('Limpar filtros', { href: path, variant: 'ghost', icon: 'x' }) : '';
  }

  function disclosure(label, body, meta, icon, className, open = false) {
    return `<details class="an-disclosure ${e(className)}"${open ? ' open' : ''}>
      <summary><span class="an-disclosure-title">${ui.icon(icon, 18)}<span>${e(label)}</span></span><span class="an-disclosure-meta">${e(meta)}</span><span class="an-disclosure-caret">${ui.icon('chevron', 18)}</span></summary>
      <div class="an-disclosure-body">${body}</div>
    </details>`;
  }

  function filterPanel(query, keys, controls) {
    const count = keys.filter(key => query.get(key)).length;
    return disclosure('Filtrar resultados', controls, count ? `${count} ${count === 1 ? 'ativo' : 'ativos'}` : 'Todos', 'filter', 'an-filter-panel', count > 0);
  }

  function activeEventFilters(config, query) {
    return `<div class="an-filterbar">
      ${searchFilter(query, config === modules.ocr ? 'Buscar por placa ou câmera' : 'Buscar eventos ou câmeras')}
      ${filterPanel(query, ['camera', 'status', 'severity', 'type'], `
      ${selectFilter('Câmera', 'camera', query.get('camera') || '', [{ value: '', label: 'Todas as câmeras' }, ...data().cameras.map(camera => ({ value: camera.id, label: camera.name }))])}
      ${selectFilter('Revisão', 'status', query.get('status') || '', [{ value: '', label: 'Todos os estados' }, { value: 'open', label: 'Em aberto' }, ...optionEntries(review)])}
      ${selectFilter('Prioridade', 'severity', query.get('severity') || '', [{ value: '', label: 'Todas as prioridades' }, ...optionEntries(severity)])}
      ${config === modules.alerts || config === modules.objects ? selectFilter('Tipo', 'type', query.get('type') || '', [
        { value: '', label: 'Todos os tipos' },
        ...optionEntries(eventKinds).filter(option => !config.types || config.types.includes(option.value))
      ]) : ''}`)}
      ${clearFilters(config.path, query)}
    </div>`;
  }

  function moduleEvents(config) {
    return data().events.filter(event => !config.types || config.types.includes(event.type));
  }

  function filteredEvents(config, query) {
    const filterKeys = { camera: 'cameraId', status: 'status', severity: 'severity', type: 'type' };
    const matching = moduleEvents(config).filter(event => Object.entries(filterKeys).every(([parameter, field]) => {
      const value = query.get(parameter);
      if (!value) return true;
      return parameter === 'status' && value === 'open'
        ? event.status === 'new' || event.status === 'reviewing'
        : event[field] === value;
    }));
    const searchable = matching.map(event => ({
      event, id: event.id, title: event.title, plate: event.plate, person: event.person, area: event.area,
      description: event.description, kind: kind(event), camera: cameraFor(event.cameraId)?.name
    }));
    return N.core.filterRows(searchable, query.get('q') || '', ['id', 'title', 'plate', 'person', 'area', 'description', 'kind', 'camera'])
      .map(match => match.event)
      .sort((a, b) => `${b.date ?? ''} ${b.time ?? ''}`.localeCompare(`${a.date ?? ''} ${a.time ?? ''}`));
  }

  function eventLabel(config, event) {
    if (config === modules.ocr) return event.plate || 'Placa pendente';
    return event.title || kind(event);
  }

  function faceReference(event) {
    const name = String(event.person || '').trim();
    return name && !['nao identificada', 'sem correspondencia'].includes(N.core.normalize(name)) ? name : '';
  }

  function featuredValue(config, event) {
    if (config === modules.ocr) return event.plate || 'Sem leitura';
    if (config === modules.facial) return faceReference(event) || 'Sem correspondência';
    if (config === modules.loss) return event.area || cameraFor(event.cameraId)?.location || 'Área pendente';
    return kind(event);
  }

  function eventStats(config, events) {
    const unresolved = events.filter(event => event.status !== 'resolved').length;
    const critical = events.filter(event => event.severity === 'critical').length;
    const resolved = events.filter(event => event.status === 'resolved').length;
    const extras = {
      facial: events.filter(event => faceReference(event)).length,
      objects: new Set(events.map(event => event.type)).size,
      loss: critical,
      ocr: new Set(events.map(event => event.plate).filter(Boolean)).size
    };
    const moduleKey = Object.keys(modules).find(key => modules[key] === config);
    return disclosure('Resumo dos eventos', `<div class="stats-grid an-stats">
      ${ui.stat(config === modules.alerts ? 'Total de alertas' : 'Eventos registrados', events.length, 'Base demonstrativa', config.icon, 'info')}
      ${ui.stat('Aguardando revisão', unresolved, 'Novos e em revisão', 'clock', 'warning')}
      ${ui.stat(config.metric || 'Alertas críticos', config.metric ? extras[moduleKey] : critical, 'Total na base', config === modules.alerts ? 'alert' : config.icon, 'danger')}
      ${ui.stat('Resolvidos', resolved, 'Revisão concluída', 'checkCircle', 'success')}
    </div>`, `${unresolved} pendentes`, 'chart', 'an-stats-panel');
  }

  function eventSource(event) {
    const camera = cameraFor(event.cameraId);
    return camera
      ? `<a class="link" href="#${e(detailPath('/cameras', camera.id))}">${e(camera.name)}</a><span class="an-cell-meta">${e(camera.unit || camera.location || '')}</span>`
      : '<span class="muted">Câmera indisponível</span>';
  }

  function eventRows(config, events) {
    const trackType = config === modules.alerts || config === modules.objects;
    const headings = [
      config === modules.ocr ? 'Placa' : 'Ocorrência', 'Câmera', 'Data e hora',
      trackType ? 'Tipo' : 'Confiança', 'Prioridade', 'Revisão', ''
    ];
    const rows = events.map(event => {
      const path = detailPath(config.path, event.id);
      return [
        `<span class="an-event-cell"><span class="an-row-icon" aria-hidden="true">${ui.icon(eventIcons[event.type] || 'activity', 16)}</span><span><a class="an-row-link${config === modules.ocr ? ' mono' : ''}" href="#${e(path)}">${e(eventLabel(config, event))}</a><span class="an-cell-meta">${e(config === modules.ocr ? event.title : event.id)}</span></span></span>`,
        eventSource(event),
        `<time class="mono" datetime="${e(event.date)}T${e(event.time)}">${e(event.time || '—')}</time><span class="an-cell-meta">${e(displayDate(event.date))}</span>`,
        trackType ? e(kind(event)) : confidence(event.confidence),
        stateBadge(severity, event.severity),
        stateBadge(review, event.status),
        ui.button('Abrir ocorrência', { href: path, variant: 'secondary', icon: 'chevronRight', attrs: `aria-label="${e('Abrir ' + eventLabel(config, event))}"` })
      ];
    });
    return ui.table(headings, rows, { className: 'an-table', empty: 'Nenhum evento corresponde aos filtros.' });
  }

  function cameraMedia(camera) {
    return camera ? ui.camera(camera, { link: false, compact: true, live: false })
      : `<div class="an-camera-missing">${ui.icon('video', 27)}<span>Imagem de referência indisponível</span></div>`;
  }

  function eventMedia(camera, event) {
    const showMarker = camera?.status === 'online' && modules.objects.types.includes(event.type) && percent(event.confidence) !== null;
    return cameraMedia(camera) + (showMarker
      ? `<span class="an-detection" aria-hidden="true"><span>${e(kind(event))} · amostra</span></span>`
      : '');
  }

  function eventFeature(config, event) {
    if (!event || config === modules.alerts) return '';
    const camera = cameraFor(event.cameraId);
    const path = detailPath(config.path, event.id);
    return `<div class="an-feature card">
      <div class="an-feature-media">${eventMedia(camera, event)}</div>
      <div class="an-feature-content">
        <div class="an-feature-label">${ui.icon(config.icon, 16)}<span>${e(config.feature)} · evento mais recente</span></div>
        <h2 class="${config === modules.ocr ? 'mono an-plate' : ''}">${e(featuredValue(config, event))}</h2>
        <p>${e(event.title || kind(event))}</p>
        <div class="an-feature-meta"><span>${e(camera?.name || 'Câmera indisponível')}</span><time>${e(event.time || '—')}</time>${confidence(event.confidence)}</div>
        ${ui.button('Ver evidência', { href: path, icon: 'arrowUpRight', variant: 'secondary' })}
      </div>
    </div>`;
  }

  function eventList(key, ctx) {
    const config = modules[key];
    const events = moduleEvents(config);
    const matching = filteredEvents(config, ctx.query);
    const actions = ui.button('Exportar CSV', { action: 'an-export-events', icon: 'download', variant: 'secondary', attrs: `${attr('module', key)} ${attr('query', ctx.query.toString())}` }) +
      (key === 'facial' ? ui.button('Pessoas de referência', { href: '/facial/pessoas', icon: 'users', variant: 'primary' }) : '');
    const contents = matching.length
      ? eventRows(config, matching)
      : ui.empty('Nenhum evento encontrado', 'Altere os filtros para consultar outras ocorrências.');
    return `<div class="section-stack an-page">
      ${ui.header(config.title, config.description, actions)}
      ${eventStats(config, events)}
      ${eventFeature(config, matching[0])}
      ${ui.card(config.list, activeEventFilters(config, ctx.query) + contents, `<span class="an-result-count">${matching.length} de ${events.length}</span>`, 'an-results')}
      ${config.guidance ? demoCallout(config.guidance) : ''}
    </div>`;
  }

  function definitionList(entries) {
    return `<dl class="an-definitions">${entries.map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
  }

  function eventStatusActions(event) {
    const options = {
      new: [['reviewing', 'Iniciar revisão', 'play', 'primary']],
      reviewing: [['resolved', 'Marcar como resolvido', 'check', 'primary'], ['new', 'Voltar para a fila', 'chevronLeft', 'secondary']],
      resolved: [['new', 'Reabrir ocorrência', 'refresh', 'secondary']]
    };
    return (options[event.status] || []).map(([status, label, icon, variant]) =>
      ui.button(label, { action: 'an-event-status', icon, variant, attrs: `${attr('id', event.id)} ${attr('status', status)}` })).join('');
  }

  function eventHistory(event) {
    const created = { label: 'Ocorrência registrada', date: `${displayDate(event.date)} · ${event.time || '—'}`, text: 'Registro da demonstração.' };
    return historyList([created, ...historyEntries(event)].reverse());
  }

  function historyEntries(record) {
    return Array.isArray(record.history) ? record.history.filter(item => item && typeof item === 'object') : [];
  }

  function historyList(items) {
    return `<ol class="an-history">${items.map(item => `<li><span class="an-history-dot"></span><div><strong>${e(item.label)}</strong><time>${e(item.date)}</time><p>${e(item.text)}</p></div></li>`).join('')}</ol>`;
  }

  function recordingPath(event) {
    const query = new URLSearchParams();
    if (event.cameraId) query.set('camera', event.cameraId);
    if (event.date) query.set('date', event.date);
    if (event.time) query.set('time', event.time);
    return '/gravacoes?' + query.toString();
  }

  function eventDetail(key, ctx) {
    const config = modules[key];
    const event = eventFor(ctx.params.id);
    if (!event || (config.types && !config.types.includes(event.type))) return missing(config.path, config.singular);
    const camera = cameraFor(event.cameraId);
    const details = [
      ['Identificador', `<span class="mono">${e(event.id)}</span>`], ['Tipo', e(kind(event))],
      ['Prioridade', stateBadge(severity, event.severity)], ['Revisão', stateBadge(review, event.status)],
      ['Confiança da amostra', confidence(event.confidence)], ['Origem', eventSource(event)]
    ];
    if (event.plate) details.push(['Placa de exemplo', `<span class="mono">${e(event.plate)}</span>`]);
    if (event.type === 'face') details.push(['Referência fictícia', e(faceReference(event) || 'Sem correspondência')]);
    if (event.area) details.push(['Área', e(event.area)]);
    const rule = perimeterFor(event.perimeterId);
    if (rule) details.push(['Perímetro', `<a class="link" href="#${e(detailPath('/perimetros', rule.id))}">${e(rule.name)}</a>`]);
    const relatedModule = Object.values(modules).find(module => module.types?.includes(event.type));
    const related = key === 'alerts' && relatedModule
      ? ui.button(relatedModule.title, { href: detailPath(relatedModule.path, event.id), icon: relatedModule.icon, variant: 'secondary' })
      : key !== 'alerts' ? ui.button('Ver na fila de alertas', { href: detailPath('/alertas', event.id), icon: 'bell', variant: 'secondary' }) : '';
    const note = `<form data-form="an-event-note" class="an-note-form">
      <input type="hidden" name="id" value="${e(event.id)}">
      ${ui.field('Nota operacional', 'note', '', { type: 'textarea', placeholder: 'Registre observações desta revisão', required: true, attrs: 'maxlength="500"', help: 'Até 500 caracteres. A nota fica vinculada a esta ocorrência.' })}
      ${ui.button('Adicionar nota', { type: 'submit', icon: 'plus', variant: 'secondary' })}
    </form>`;
    return `<div class="section-stack an-page">
      ${back(config.path, config.title)}
      ${ui.header(eventLabel(config, event), `${config.singular} · ${displayDate(event.date)} às ${event.time || '—'}`, eventStatusActions(event))}
      <div class="an-detail-grid">
          ${ui.card('Evidência visual', `<div class="an-evidence">${eventMedia(camera, event)}</div>
            <div class="an-evidence-caption"><span>${e(camera?.name || 'Câmera indisponível')} · ${e(event.time || '—')}</span><span>Imagem de demonstração</span></div>
            <div class="an-action-row">${camera ? ui.button('Consultar gravações', { href: recordingPath(event), icon: 'film', variant: 'secondary' }) : ''}${related}</div>`)}
          ${ui.card('Detalhes da ocorrência', `<p class="an-description">${e(event.description || 'Ocorrência incluída na base de demonstração.')}</p>${definitionList(details)}`)}
          ${ui.card('Histórico de revisão', eventHistory(event) + note)}
          ${demoCallout(config.guidance || 'As alterações de revisão e as notas ficam salvas neste navegador.')}
      </div>
    </div>`;
  }

  function currentStamp() {
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date());
  }

  function appendEventHistory(event, label, text) {
    event.history = [...historyEntries(event), { label, date: currentStamp(), text }];
  }

  N.actions['an-event-status'] = element => {
    const { id, status } = element.dataset;
    const event = eventFor(id);
    const allowed = { new: ['reviewing'], reviewing: ['resolved', 'new'], resolved: ['new'] };
    if (!event || !allowed[event.status]?.includes(status)) return;
    N.update(() => {
      const previous = event.status;
      event.status = status;
      appendEventHistory(event, 'Estado atualizado', `${review[previous][0]} → ${review[status][0]}`);
    });
    N.toast('Estado da ocorrência atualizado.', 'success');
  };

  N.forms['an-event-note'] = values => {
    const event = eventFor(values.id);
    const note = String(values.note || '').trim();
    if (!event || !note || note.length > 500) {
      N.toast('Digite uma nota de até 500 caracteres.', 'warning');
      return;
    }
    N.update(() => appendEventHistory(event, 'Nota adicionada', note));
    N.toast('Nota operacional salva.', 'success');
  };

  function csvValue(value) {
    let cell = String(value ?? '');
    if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(cell)) cell = "'" + cell;
    return '"' + cell.replace(/"/g, '""') + '"';
  }

  N.actions['an-export-events'] = element => {
    const config = modules[element.dataset.module];
    if (!config) return;
    const events = filteredEvents(config, new URLSearchParams(element.dataset.query || ''));
    const rows = [
      ['Identificador', 'Ocorrência', 'Tipo', 'Câmera', 'Data', 'Hora', 'Confiança', 'Prioridade', 'Revisão', 'Placa'],
      ...events.map(event => [
        event.id, event.title, kind(event), cameraFor(event.cameraId)?.name, event.date, event.time, event.confidence,
        severity[event.severity]?.[0], review[event.status]?.[0], event.plate
      ])
    ];
    N.download('nuvmi-' + element.dataset.module + '.csv', '\uFEFF' + rows.map(row => row.map(csvValue).join(';')).join('\r\n'), 'text/csv');
    N.toast(`${events.length} ${events.length === 1 ? 'ocorrência exportada' : 'ocorrências exportadas'}.`, 'success');
  };

  function peoplePage(ctx) {
    const records = people();
    const matches = N.core.filterRows(records, ctx.query.get('q') || '', ['name', 'reference', 'category', 'notes']);
    const rows = matches.map(person => [
      `<span class="an-person-name"><span class="an-row-icon" aria-hidden="true">${ui.icon('user', 16)}</span><strong>${e(person.name)}</strong></span>`,
      `<span class="mono">${e(person.reference)}</span>`,
      e(person.category),
      `<span class="an-person-notes">${e(person.notes || '—')}</span>`,
      `<span class="an-table-actions">${ui.button('Editar', { action: 'an-person-dialog', icon: 'edit', variant: 'ghost', attrs: attr('id', person.id) })}
      ${ui.button('Remover', { action: 'an-person-delete', icon: 'trash', variant: 'ghost', attrs: attr('id', person.id) })}</span>`
    ]);
    return `<div class="section-stack an-page">
      ${back('/facial', 'Reconhecimento facial')}
      ${ui.header('Pessoas de referência', 'Organize o cadastro fictício usado nas jornadas de revisão facial.', ui.button('Nova referência', { action: 'an-person-dialog', icon: 'plus', variant: 'primary' }))}
      ${demoCallout('Use nomes e identificadores fictícios. Este cadastro tem somente campos de texto.')}
      ${ui.card('Cadastro de demonstração',
        `<div class="an-filterbar">${searchFilter(ctx.query, 'Buscar nome ou referência')}${clearFilters('/facial/pessoas', ctx.query)}</div>` +
        (matches.length ? ui.table(['Pessoa fictícia', 'Referência', 'Grupo', 'Observação', ''], rows, { className: 'an-table' })
          : ui.empty('Nenhuma referência encontrada', 'Cadastre uma referência fictícia ou ajuste a busca.')),
        `<span class="an-result-count">${matches.length} de ${records.length}</span>`)}
    </div>`;
  }

  N.actions['an-person-dialog'] = element => {
    const person = people().find(record => record.id === element.dataset.id);
    if (element.dataset.id && !person) return;
    N.modal({
      title: person ? 'Editar referência fictícia' : 'Nova referência fictícia',
      body: `<form class="form-grid an-person-form" id="an-person-form" data-form="an-person">
        <input type="hidden" name="id" value="${e(person?.id || '')}">
        ${ui.field('Nome fictício', 'name', person?.name, { placeholder: 'Ex. Pessoa exemplo 03', required: true, attrs: 'maxlength="80"' })}
        ${ui.field('Referência', 'reference', person?.reference, { placeholder: 'Ex. DEMO-03', required: true, attrs: 'maxlength="32"' })}
        ${ui.field('Grupo', 'category', person?.category, { placeholder: 'Ex. Visitantes fictícios', required: true, full: true, attrs: 'maxlength="60"' })}
        ${ui.field('Observação', 'notes', person?.notes, { type: 'textarea', full: true, attrs: 'maxlength="240"' })}
      </form>`,
      footer: ui.button('Cancelar', { action: 'close-modal', variant: 'secondary' }) +
        ui.button('Salvar referência', { type: 'submit', icon: 'save', variant: 'primary', attrs: 'form="an-person-form"' })
    });
  };

  N.forms['an-person'] = values => {
    const registry = people();
    const id = String(values.id || '');
    if (id && !registry.some(person => person.id === id)) return;
    const record = {
      id: id || N.id('reference'),
      name: String(values.name || '').trim(),
      reference: String(values.reference || '').trim(),
      category: String(values.category || '').trim(),
      notes: String(values.notes || '').trim()
    };
    if (!record.name || !record.reference || !record.category || record.name.length > 80 || record.reference.length > 32 ||
        record.category.length > 60 || record.notes.length > 240) {
      N.toast('Preencha nome fictício, referência e grupo dentro dos limites dos campos.', 'warning');
      return;
    }
    if (registry.some(person => person.id !== id && N.core.normalize(person.reference) === N.core.normalize(record.reference))) {
      N.toast('Esta referência já está cadastrada.', 'warning');
      return;
    }
    N.closeModal();
    N.update(db => {
      db.facialPeople = id ? registry.map(person => person.id === id ? record : person) : [...registry, record];
    });
    N.toast('Referência fictícia salva.', 'success');
  };

  N.actions['an-person-delete'] = element => {
    const person = people().find(record => record.id === element.dataset.id);
    if (!person) return;
    N.confirm({
      title: 'Remover referência',
      body: 'Remover ' + person.name + ' do cadastro fictício?',
      label: 'Remover',
      danger: true,
      onConfirm() {
        N.update(db => { db.facialPeople = people().filter(record => record.id !== person.id); });
        N.toast('Referência removida.', 'success');
      }
    });
  };

  function listModels(ctx) {
    const models = data().models;
    const filtered = models.filter(model => !ctx.query.get('status') || model.status === ctx.query.get('status'));
    const matches = N.core.filterRows(filtered, ctx.query.get('q') || '', ['name', 'type', 'version']);
    const rows = matches.map(model => [
      `<span class="an-event-cell"><span class="an-row-icon" aria-hidden="true">${ui.icon('brain', 18)}</span><span><a class="an-row-link" href="#${e(detailPath('/machine-learning', model.id))}">${e(model.name)}</a><span class="an-cell-meta">${e(model.type)}</span></span></span>`,
      `<span class="mono">${e(model.version)}</span>`,
      stateBadge(modelStates, model.status),
      confidence(model.accuracy),
      e(displayDate(model.updated)),
      ui.button('Ver modelo', { href: detailPath('/machine-learning', model.id), variant: 'ghost', icon: 'chevronRight' })
    ]);
    const modelFilters = `<div class="an-filterbar">${searchFilter(ctx.query, 'Buscar modelo ou versão')}
      ${filterPanel(ctx.query, ['status'], selectFilter('Estado', 'status', ctx.query.get('status') || '', [{ value: '', label: 'Todos os estados' }, ...optionEntries(modelStates)]))}
      ${clearFilters('/machine-learning', ctx.query)}
    </div>`;
    return `<div class="section-stack an-page">
      ${ui.header('Machine learning', 'Consulte versões e acompanhe o estado dos modelos de demonstração.')}
      ${disclosure('Resumo dos modelos', `<div class="stats-grid an-stats an-stats-three">
        ${ui.stat('Modelos catalogados', models.length, 'Todas as versões listadas', 'brain', 'info')}
        ${ui.stat('Ativos', models.filter(model => model.status === 'active').length, 'Estado da demonstração', 'checkCircle', 'success')}
        ${ui.stat('Em avaliação', models.filter(model => model.status === 'testing').length, 'Aguardando revisão', 'activity', 'warning')}
      </div>`, `${models.length} modelos`, 'chart', 'an-stats-panel')}
      ${ui.card('Catálogo de modelos', modelFilters +
        (matches.length ? ui.table(['Modelo', 'Versão', 'Estado', 'Precisão de exemplo', 'Data da amostra', ''], rows, { className: 'an-table' })
          : ui.empty('Nenhum modelo encontrado', 'Ajuste os filtros para consultar o catálogo.')),
        `<span class="an-result-count">${matches.length} de ${models.length}</span>`)}
      ${demoCallout('Os estados são salvos localmente. As métricas vêm das amostras do protótipo.')}
    </div>`;
  }

  function detailModel(ctx) {
    const model = modelFor(ctx.params.id);
    if (!model) return missing('/machine-learning', 'Modelo');
    const transitions = (modelTransitions[model.status] || []).map(status => ui.button(modelActions[status], {
      action: 'an-model-status', variant: status === 'paused' ? 'secondary' : 'primary', icon: status === 'paused' ? 'pause' : 'play',
      attrs: `${attr('id', model.id)} ${attr('status', status)}`
    })).join('');
    const metrics = percent(model.accuracy);
    const history = [{ label: 'Versão incluída no catálogo', date: displayDate(model.updated), text: model.version }, ...historyEntries(model)].reverse();
    return `<div class="section-stack an-page">
      ${back('/machine-learning', 'Machine learning')}
      ${ui.header(model.name, `${model.type || 'Modelo'} · versão ${model.version || '—'}`, transitions)}
      <div class="an-detail-grid">
          ${ui.card('Precisão de exemplo', `<div class="an-model-metric"><span class="an-model-icon">${ui.icon('brain', 34)}</span><div>
            <strong class="an-model-value">${metrics === null ? '—' : e(metrics.toLocaleString('pt-BR')) + '%'}</strong>
            <p>Valor registrado para esta versão na base demonstrativa.</p>
          </div></div>${confidence(model.accuracy)}
          <div class="an-action-row">${ui.button('Ver avaliação de exemplo', { action: 'an-model-report', icon: 'file', variant: 'secondary', attrs: attr('id', model.id) })}</div>`)}
          ${ui.card('Detalhes da versão', definitionList([
            ['Identificador', `<span class="mono">${e(model.id)}</span>`], ['Versão', `<span class="mono">${e(model.version)}</span>`],
            ['Categoria', e(model.type)], ['Estado', stateBadge(modelStates, model.status)], ['Atualização da amostra', e(displayDate(model.updated))]
          ]))}
          ${ui.card('Histórico do modelo', historyList(history))}
          ${demoCallout('A avaliação exibe métricas preenchidas para esta versão. Os controles alteram o estado da demonstração.')}
      </div>
    </div>`;
  }

  N.actions['an-model-status'] = element => {
    const { id, status } = element.dataset;
    const model = modelFor(id);
    if (!model || !modelTransitions[model.status]?.includes(status)) return;
    const change = () => {
      if (!modelTransitions[model.status]?.includes(status)) return;
      const oldState = modelStates[model.status][0];
      N.update(() => {
        model.status = status;
        model.history = [...historyEntries(model), { label: 'Estado atualizado', date: currentStamp(), text: `${oldState} → ${modelStates[status][0]}` }];
      });
      N.toast('Estado do modelo atualizado na demonstração.', 'success');
    };
    if (status === 'active') {
      N.confirm({
        title: 'Ativar modelo na demonstração',
        body: 'O estado desta versão será atualizado neste navegador.',
        label: 'Ativar modelo',
        onConfirm: change
      });
      return;
    }
    change();
  };

  N.actions['an-model-report'] = element => {
    const model = modelFor(element.dataset.id);
    if (!model) return;
    N.modal({
      title: 'Avaliação de exemplo',
      body: demoCallout('Visualização dos valores cadastrados para o protótipo.') + definitionList([
        ['Modelo', e(model.name)], ['Versão', `<span class="mono">${e(model.version)}</span>`],
        ['Precisão da amostra', confidence(model.accuracy)], ['Data da amostra', e(displayDate(model.updated))]
      ]),
      footer: ui.button('Fechar', { action: 'close-modal', variant: 'secondary' })
    });
  };

  function perimeterBadge(rule) {
    return rule.active ? ui.badge('Ativo', 'success') : ui.badge('Pausado', 'neutral');
  }

  function listPerimeters(ctx) {
    const rules = data().perimeters;
    const matches = rules
      .filter(rule => !ctx.query.get('camera') || rule.cameraId === ctx.query.get('camera'))
      .filter(rule => !ctx.query.get('status') || (rule.active ? 'active' : 'paused') === ctx.query.get('status'));
    const searchable = matches.map(rule => ({ ...rule, cameraName: cameraFor(rule.cameraId)?.name, typeLabel: perimeterTypes[rule.type] }));
    const filtered = N.core.filterRows(searchable, ctx.query.get('q') || '', ['name', 'cameraName', 'schedule', 'typeLabel']);
    const rows = filtered.map(rule => {
      const path = detailPath('/perimetros', rule.id);
      return [
        `<span class="an-event-cell"><span class="an-row-icon" aria-hidden="true">${ui.icon('shield', 17)}</span><span><a class="an-row-link" href="#${e(path)}">${e(rule.name)}</a><span class="an-cell-meta">${e(rule.id)}</span></span></span>`,
        eventSource(rule), e(perimeterTypes[rule.type] || 'Ocorrência'), e(perimeterModes[rule.mode] || '—'), e(rule.schedule || '—'),
        perimeterBadge(rule), ui.button('Ver perímetro', { href: path, icon: 'chevronRight', variant: 'ghost' })
      ];
    });
    const filters = `<div class="an-filterbar">${searchFilter(ctx.query, 'Buscar perímetro ou câmera')}
      ${filterPanel(ctx.query, ['camera', 'status'], `
      ${selectFilter('Câmera', 'camera', ctx.query.get('camera') || '', [{ value: '', label: 'Todas as câmeras' }, ...data().cameras.map(camera => ({ value: camera.id, label: camera.name }))])}
      ${selectFilter('Estado', 'status', ctx.query.get('status') || '', [{ value: '', label: 'Todos os estados' }, { value: 'active', label: 'Ativos' }, { value: 'paused', label: 'Pausados' }])}`)}
      ${clearFilters('/perimetros', ctx.query)}
    </div>`;
    return `<div class="section-stack an-page">
      ${ui.header('Perímetros', 'Defina áreas de referência e teste regras de entrada nas cenas das câmeras.', ui.button('Novo perímetro', { href: '/perimetros/novo', icon: 'plus', variant: 'primary' }))}
      ${disclosure('Resumo das regras', `<div class="stats-grid an-stats an-stats-three">
        ${ui.stat('Perímetros definidos', rules.length, 'Todas as regras cadastradas', 'shield', 'info')}
        ${ui.stat('Regras ativas', rules.filter(rule => rule.active).length, 'Disponíveis para simulação', 'checkCircle', 'success')}
        ${ui.stat('Regras pausadas', rules.filter(rule => !rule.active).length, 'Pausadas na demonstração', 'pause', 'neutral')}
      </div>`, `${rules.filter(rule => rule.active).length} ativas`, 'chart', 'an-stats-panel')}
      ${ui.card('Regras de perímetro', filters +
        (filtered.length ? ui.table(['Perímetro', 'Câmera', 'Gatilho', 'Resposta', 'Horário', 'Estado', ''], rows, { className: 'an-table' })
          : ui.empty('Nenhum perímetro encontrado', 'Crie uma regra de demonstração ou ajuste os filtros.', ui.button('Novo perímetro', { href: '/perimetros/novo', icon: 'plus', variant: 'primary' }))),
        `<span class="an-result-count">${filtered.length} de ${rules.length}</span>`)}
      ${demoCallout('Os testes usam a cena de demonstração e podem incluir uma ocorrência de simulação no histórico local.')}
    </div>`;
  }

  function validatedZone(values) {
    if (Object.keys(defaultZone).some(key => String(values[key] ?? '').trim() === '')) return null;
    const zone = {
      left: Number(values.left),
      top: Number(values.top),
      width: Number(values.width),
      height: Number(values.height)
    };
    if (!Object.values(zone).every(Number.isInteger) || zone.left < 0 || zone.top < 0 || zone.width < 5 || zone.height < 5 ||
      zone.left + zone.width > 100 || zone.top + zone.height > 100) return null;
    return zone;
  }

  function zoneOverlay(zone) {
    const { left, top, width, height } = validatedZone(zone || defaultZone) || defaultZone;
    return `<div class="an-zone" style="--an-zone-left:${e(left)}%;--an-zone-top:${e(top)}%;--an-zone-width:${e(width)}%;--an-zone-height:${e(height)}%" aria-hidden="true"><span>Área da regra</span></div>`;
  }

  function perimeterPreview(camera, zone) {
    return cameraMedia(camera) + (camera ? zoneOverlay(zone) : '');
  }

  function detailPerimeter(ctx) {
    const rule = perimeterFor(ctx.params.id);
    if (!rule) return missing('/perimetros', 'Perímetro');
    const path = detailPath('/perimetros', rule.id);
    const camera = cameraFor(rule.cameraId);
    const zone = validatedZone(rule.zone || defaultZone) || defaultZone;
    const related = data().events.filter(event => event.perimeterId === rule.id).slice().reverse();
    const actions = ui.button('Editar regra', { href: path + '/editar', variant: 'secondary', icon: 'edit' }) +
      ui.button('Simular ocorrência', { action: 'an-simulate-perimeter', icon: 'play', variant: 'primary', attrs: attr('id', rule.id), disabled: !rule.active || !camera });
    const activity = related.length ? eventRows(modules.alerts, related)
      : ui.empty('Nenhuma ocorrência simulada', 'Os gatilhos acionados nesta regra aparecem aqui.');
    const ruleActions = ui.button(rule.active ? 'Pausar regra' : 'Reativar regra', {
      action: 'an-toggle-perimeter', icon: rule.active ? 'pause' : 'play', variant: 'secondary', attrs: attr('id', rule.id)
    }) + ui.button('Excluir regra', { action: 'an-delete-perimeter', icon: 'trash', variant: 'danger', attrs: attr('id', rule.id) });
    return `<div class="section-stack an-page">
      ${back('/perimetros', 'Perímetros')}
      ${ui.header(rule.name, 'Área de referência da câmera e condições de entrada.', actions)}
      <div class="an-detail-grid">
        <div class="section-stack">
          ${ui.card('Área monitorada', `<div class="an-zone-media">${perimeterPreview(camera, zone)}</div>
            <div class="an-evidence-caption"><span>${e(camera?.name || 'Câmera indisponível')}</span><span>Imagem de demonstração</span></div>`)}
        </div>
        <div class="section-stack">
          ${ui.card('Condições da regra', definitionList([
            ['Estado', perimeterBadge(rule)], ['Câmera', eventSource(rule)], ['Entrada de', e(perimeterTypes[rule.type] || 'Ocorrência')],
            ['Resposta', e(perimeterModes[rule.mode] || '—')], ['Horário', e(rule.schedule || '—')],
            ['Área da imagem', e(`${zone.width}% × ${zone.height}%`)]
          ]) + `<div class="an-action-row">${ruleActions}</div>`)}
          ${demoCallout('O teste avalia o gatilho no protótipo e registra a resposta simulada no histórico local.')}
        </div>
      </div>
      ${ui.card('Ocorrências da simulação', activity, `<span class="an-result-count">${related.length}</span>`)}
    </div>`;
  }

  function perimeterForm(ctx, edit) {
    const rule = edit ? perimeterFor(ctx.params.id) : null;
    if (edit && !rule) return missing('/perimetros', 'Perímetro');
    const cameras = data().cameras;
    const returnPath = rule ? detailPath('/perimetros', rule.id) : '/perimetros';
    const zone = validatedZone(rule?.zone || defaultZone) || defaultZone;
    const cameraId = rule?.cameraId || cameras[0]?.id || '';
    const camera = cameraFor(cameraId);
    const cameraOptions = [{ value: '', label: 'Selecione uma câmera' }, ...cameras.map(item => ({ value: item.id, label: item.name }))];
    if (cameraId && !camera) cameraOptions.push({ value: cameraId, label: 'Câmera indisponível' });
    const zoneField = (label, key, min) => ui.field(label, key, zone[key], { type: 'number', min, max: 100, step: 1, required: true, attrs: 'inputmode="numeric" aria-describedby="an-zone-message"' });
    return `<div class="section-stack an-page">
      ${back(returnPath, rule ? rule.name : 'Perímetros')}
      ${ui.header(rule ? 'Editar perímetro' : 'Novo perímetro', 'Selecione a câmera, o gatilho e a área da sua regra de demonstração.')}
      ${cameras.length ? `<form id="an-perimeter-form" data-form="an-perimeter" class="section-stack">
        <input type="hidden" name="id" value="${e(rule?.id || '')}">
        <div class="an-detail-grid">
            ${ui.card('Condições da regra', `<div class="form-grid">
              ${ui.field('Nome do perímetro', 'name', rule?.name || '', { placeholder: 'Ex. Acesso de serviço', required: true, full: true, attrs: 'maxlength="80"' })}
              ${ui.field('Câmera', 'cameraId', cameraId, { options: cameraOptions, required: true, full: true })}
              ${ui.field('Entrada de', 'type', rule?.type || 'person', { options: optionEntries(perimeterTypes), required: true })}
              ${ui.field('Resposta simulada', 'mode', rule?.mode || 'alarm', { options: optionEntries(perimeterModes), required: true })}
              ${ui.field('Horário', 'schedule', rule?.schedule || 'Contínuo', { placeholder: 'Ex. Seg–sex, 07h–18h', required: true, full: true, attrs: 'maxlength="80"', help: 'Informe a janela que será usada como referência no teste.' })}
              <label class="an-checkbox"><input type="checkbox" name="active"${rule?.active === false ? '' : ' checked'}><span>Regra ativa para simulação</span></label>
            </div>`)}
            ${ui.card('Área e prévia', `<div class="an-zone-media" id="an-zone-preview">${perimeterPreview(camera, zone)}</div>
              <p class="an-evidence-caption" id="an-zone-message" role="status">Cena de demonstração</p>
              <p class="an-description an-zone-guidance">A prévia acompanha os valores abaixo. Posição e dimensões são porcentagens da imagem; a área deve caber inteira no quadro.</p>
              <div class="form-grid an-zone-controls">
                ${zoneField('Distância da esquerda (%)', 'left', 0)}
                ${zoneField('Distância do topo (%)', 'top', 0)}
                ${zoneField('Largura (%)', 'width', 5)}
                ${zoneField('Altura (%)', 'height', 5)}
              </div>`)}
        </div>
        <div class="form-actions an-form-actions">
          ${ui.button('Cancelar', { href: returnPath, variant: 'secondary' })}
          ${ui.button('Salvar perímetro', { type: 'submit', icon: 'save', variant: 'primary' })}
        </div>
      </form>` : ui.empty('Cadastre uma câmera primeiro', 'Cada perímetro precisa de uma câmera de referência.', ui.button('Cadastrar câmera', { href: '/cameras/nova', icon: 'plus', variant: 'primary' }))}
    </div>`;
  }

  function mountPerimeterForm() {
    const form = document.getElementById('an-perimeter-form');
    const preview = document.getElementById('an-zone-preview');
    const message = document.getElementById('an-zone-message');
    if (!form || !preview || !message) return;
    const syncPreview = () => {
      const values = Object.fromEntries(new FormData(form));
      const zone = validatedZone(values);
      const camera = cameraFor(values.cameraId);
      preview.innerHTML = zone ? perimeterPreview(camera, zone) : cameraMedia(camera);
      message.textContent = zone ? 'Cena de demonstração' : 'Ajuste a área para que caiba no quadro.';
    };
    form.addEventListener('input', event => {
      if (event.target.name === 'cameraId' || Object.hasOwn(defaultZone, event.target.name)) syncPreview();
    });
  }

  N.forms['an-perimeter'] = values => {
    const id = String(values.id || '');
    const previous = id ? perimeterFor(id) : null;
    if (id && !previous) return;
    const zone = validatedZone(values);
    const rule = {
      id: id || N.id('perimeter'),
      name: String(values.name || '').trim(),
      cameraId: values.cameraId,
      type: values.type,
      mode: values.mode,
      schedule: String(values.schedule || '').trim(),
      active: Boolean(values.active),
      zone
    };
    if (!rule.name || !rule.schedule || rule.name.length > 80 || rule.schedule.length > 80 ||
      !cameraFor(rule.cameraId) || !Object.hasOwn(perimeterTypes, rule.type) || !Object.hasOwn(perimeterModes, rule.mode)) {
      N.toast('Preencha o nome, a câmera, a condição, a resposta e o horário.', 'warning');
      return;
    }
    if (!zone) {
      N.toast('A área precisa caber no quadro e medir pelo menos 5% em cada dimensão.', 'warning');
      return;
    }
    N.update(db => {
      if (previous) Object.assign(previous, rule);
      else db.perimeters.push(rule);
    });
    N.go(detailPath('/perimetros', rule.id));
    N.toast('Perímetro salvo na demonstração.', 'success');
  };

  N.actions['an-toggle-perimeter'] = element => {
    const rule = perimeterFor(element.dataset.id);
    if (!rule) return;
    N.update(() => { rule.active = !rule.active; });
    N.toast(rule.active ? 'Regra reativada para demonstração.' : 'Regra pausada.', 'success');
  };

  N.actions['an-delete-perimeter'] = element => {
    const rule = perimeterFor(element.dataset.id);
    if (!rule) return;
    N.confirm({
      title: 'Excluir perímetro',
      body: 'Excluir a regra ' + rule.name + '?',
      label: 'Excluir regra',
      danger: true,
      onConfirm() {
        N.update(db => { db.perimeters = db.perimeters.filter(item => item.id !== rule.id); });
        N.go('/perimetros');
        N.toast('Perímetro excluído da demonstração.', 'success');
      }
    });
  };

  N.actions['an-simulate-perimeter'] = element => {
    const rule = perimeterFor(element.dataset.id);
    if (!rule || !rule.active || !cameraFor(rule.cameraId)) {
      N.toast('O perímetro precisa estar ativo e associado a uma câmera.', 'warning');
      return;
    }
    N.modal({
      title: 'Simular ocorrência',
      body: demoCallout('Configure o cenário para conferir a resposta da regra no protótipo.') +
        `<form id="an-perimeter-test" data-form="an-perimeter-test" class="form-grid an-test-form">
          <input type="hidden" name="id" value="${e(rule.id)}">
          ${ui.field('Tipo detectado', 'type', rule.type, { options: optionEntries(perimeterTypes), required: true })}
          ${ui.field('Movimento', 'movement', 'entries', { options: [{ value: 'entries', label: 'Entra na área' }, { value: 'outside', label: 'Permanece fora da área' }], required: true })}
          ${ui.field('Horário de teste', 'scheduleMatch', 'yes', { options: [{ value: 'yes', label: 'Dentro do horário configurado' }, { value: 'no', label: 'Fora do horário configurado' }], required: true, full: true, help: rule.schedule })}
        </form>`,
      footer: ui.button('Cancelar', { action: 'close-modal', variant: 'secondary' }) +
        ui.button('Executar simulação', { type: 'submit', icon: 'play', variant: 'primary', attrs: 'form="an-perimeter-test"' })
    });
  };

  N.forms['an-perimeter-test'] = values => {
    const rule = perimeterFor(values.id);
    if (!rule || !rule.active || !cameraFor(rule.cameraId)) {
      N.toast('O perímetro precisa estar ativo e associado a uma câmera.', 'warning');
      return;
    }
    if (values.type !== rule.type || values.movement !== 'entries' || values.scheduleMatch === 'no') {
      N.toast('A simulação não corresponde às condições desta regra.', 'info');
      return;
    }
    const alertMode = rule.mode === 'alarm';
    const event = {
      id: N.id('evt'),
      type: rule.type,
      title: alertMode ? 'Alerta simulado de perímetro' : 'Marcação simulada de gravação',
      description: 'Resultado da simulação para a regra ' + rule.name + '.',
      cameraId: rule.cameraId,
      ...N.nextDemoMoment(),
      severity: alertMode ? 'warning' : 'info',
      status: 'new',
      area: rule.name,
      perimeterId: rule.id
    };
    N.closeModal();
    N.update(db => { db.events.push(event); });
    N.toast('Ocorrência de simulação adicionada ao histórico local.', 'success');
  };

  N.register('/facial/pessoas', { title: 'Pessoas de referência', section: 'Analíticos', render: peoplePage });
  Object.entries(modules).forEach(([key, config]) => {
    const section = key === 'alerts' ? 'Operação' : 'Analíticos';
    N.register(config.path, { title: config.title, section, render: ctx => eventList(key, ctx) });
    N.register(config.path + '/:id', { title: config.singular, section, render: ctx => eventDetail(key, ctx) });
  });
  N.register('/machine-learning', { title: 'Machine learning', section: 'Analíticos', render: listModels });
  N.register('/machine-learning/:id', { title: 'Modelo', section: 'Analíticos', render: detailModel });
  N.register('/perimetros', { title: 'Perímetros', section: 'Gestão', render: listPerimeters });
  N.register('/perimetros/novo', { title: 'Novo perímetro', section: 'Gestão', render: ctx => perimeterForm(ctx, false), mount: mountPerimeterForm });
  N.register('/perimetros/:id/editar', { title: 'Editar perímetro', section: 'Gestão', render: ctx => perimeterForm(ctx, true), mount: mountPerimeterForm });
  N.register('/perimetros/:id', { title: 'Perímetro', section: 'Gestão', render: detailPerimeter });
})(window.NV);

