
(function(N) {
  'use strict';

  const { badge, button, camera: scene, card, empty, field, header, icon, stat, table } = N.ui;
  const e = N.e;
  const demoDate = '2026-12-01';
  const minRetention = 1;
  const maxRetention = 365;
  const cameraStatuses = {
    online: { label: 'Online', tone: 'success' },
    offline: { label: 'Offline', tone: 'neutral' },
    error: { label: 'Com falha', tone: 'danger' }
  };
  const statusKeys = Object.keys(cameraStatuses);
  const layouts = [
    { value: 4, label: '4 posições' },
    { value: 6, label: '6 posições' },
    { value: 9, label: '9 posições' }
  ];
  const liveLayouts = [{value:1,label:'1 posição'}, ...layouts];
  const sceneOptions = [
    { value: 0, label: 'Cena 1' }, { value: 1, label: 'Cena 2' },
    { value: 2, label: 'Cena 3' }, { value: 3, label: 'Cena 4' }
  ];

  const cameras = () => N.state.data.cameras;
  const mosaics = () => N.state.data.mosaics;
  const findCamera = id => cameras().find(camera => camera.id === id);
  const findMosaic = id => mosaics().find(mosaic => mosaic.id === id);
  const cameraPath = id => '/cameras/' + encodeURIComponent(id);
  const mosaicPath = id => '/mosaicos/' + encodeURIComponent(id);
  const link = (path, params) => path + (params ? '?' + new URLSearchParams(params).toString() : '');
  const option = (value, label, selected) => '<option value="' + e(value) + '"' + (String(value) === String(selected) ? ' selected' : '') + '>' + e(label) + '</option>';
  const validLayout = (value, options = layouts, fallback = 4) => options.some(item => item.value === Number(value)) ? Number(value) : fallback;

  function statusBadge(camera) {
    const state = cameraStatuses[camera.status] || cameraStatuses.offline;
    return badge(state.label, state.tone);
  }

  function selectQuery(key, label, entries, value) {
    return '<label class="op-filter"><span>' + e(label) + '</span><select class="field-control" data-query="' + e(key) + '">' +
      entries.map(entry => option(entry.value, entry.label, value)).join('') + '</select></label>';
  }

  function searchQuery(query, placeholder) {
    return '<label class="op-search">' + icon('search', 17) + '<input class="field-control" type="search" data-query="q" value="' +
      e(query) + '" placeholder="' + e(placeholder) + '" aria-label="' + e(placeholder) + '"></label>';
  }

  function unitOptions() {
    const units = [...new Set(cameras().map(camera => camera.unit).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    return [{value:'',label:'Todas as unidades'}, ...units.map(unit => ({value:unit,label:unit}))];
  }

  function statusOptions() {
    return [{value:'',label:'Todos os estados'}, ...Object.entries(cameraStatuses).map(([value, item]) => ({value,label:item.label}))];
  }

  function cameraMatches(query) {
    const status = query.get('status');
    const unit = query.get('unit');
    return N.core.filterRows(cameras(), query.get('q') || '', ['name', 'unit', 'location', 'ip', 'model'])
      .filter(camera => (!status || camera.status === status) && (!unit || camera.unit === unit));
  }

  function cameraFilters(query, showSearch = true) {
    return '<div class="op-filters">' +
      (showSearch ? searchQuery(query.get('q') || '', 'Buscar câmera, local ou endereço') : '') +
      selectQuery('unit', 'Unidade', unitOptions(), query.get('unit') || '') +
      selectQuery('status', 'Estado', statusOptions(), query.get('status') || '') +
      '</div>';
  }

  function back(path, label) {
    return '<a class="back-link op-back" href="#' + path + '">' + icon('chevronLeft', 16) + e(label) + '</a>';
  }

  function missing(kind, path) {
    const gender = kind === 'Câmera' ? 'a' : 'o';
    const title = kind + ' não encontrad' + gender;
    return header(title, 'Confira o endereço ou escolha um registro da lista.') +
      empty(title, 'O registro solicitado está indisponível nesta demonstração.', button('Voltar à lista', {href:path, icon:'chevronLeft'}));
  }

  function definitionList(fields) {
    return '<dl class="op-definitions">' + fields.map(([label, value]) =>
      '<div><dt>' + e(label) + '</dt><dd>' + (value === undefined || value === null || value === '' ? '—' : e(value)) + '</dd></div>'
    ).join('') + '</dl>';
  }

  function cameraEvents(cameraId) {
    return N.state.data.events.filter(event => event.cameraId === cameraId)
      .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  }

  function recordingsHref(cameraId, date = demoDate, time) {
    return link('/gravacoes', time ? {camera:cameraId,date,time} : {camera:cameraId,date});
  }

  function cameraSummary() {
    const all = cameras();
    const count = status => all.filter(camera => camera.status === status).length;
    return '<details class="op-disclosure op-inventory-summary"><summary><span>' + all.length +
      (all.length === 1 ? ' câmera' : ' câmeras') + ' · ' + count('online') + ' online</span>' + icon('chevron',18) +
      '</summary><div class="op-disclosure-body"><div class="stats-grid op-camera-stats">' +
      stat('Câmeras', all.length, 'No inventário local', 'camera') +
      stat('Online', count('online'), 'Estado demonstrativo', 'wifi') +
      stat('Offline', count('offline'), 'Estado demonstrativo', 'power') +
      stat('Com falha', count('error'), 'Estado demonstrativo', 'alert') +
      '</div></div></details>';
  }

  function cameraList(ctx) {
    const view = ctx.query.get('view') === 'cards' ? 'cards' : 'table';
    const filtered = cameraMatches(ctx.query);
    const activeFilters = ['unit','status'].filter(key => ctx.query.get(key)).length;
    const toolbar = '<div class="op-toolbar op-inventory-toolbar">' + searchQuery(ctx.query.get('q') || '', 'Buscar câmera, local ou endereço') +
      '<details class="op-disclosure op-inventory-filters"' + (activeFilters ? ' open' : '') + '><summary><span>' + icon('filter',17) +
      'Filtros e exibição</span>' + (activeFilters ? badge(activeFilters + (activeFilters === 1 ? ' ativo' : ' ativos'), 'info') : '') +
      icon('chevron',18) + '</summary><div class="op-disclosure-body">' + cameraFilters(ctx.query, false) +
      '<div class="op-filter"><span>Visualização</span><div class="segmented op-view-toggle" role="group" aria-label="Visualização">' +
      toggleButton('Lista', 'menu', view === 'table', 'op-camera-view', 'table') +
      toggleButton('Grade', 'grid', view === 'cards', 'op-camera-view', 'cards') + '</div></div></div></details></div>';
    const rows = filtered.map(camera => [
      '<a class="op-entity" href="#' + cameraPath(camera.id) + '"><span class="op-entity-icon">' + icon('camera', 19) + '</span><span><strong>' +
        e(camera.name) + '</strong><small class="mono">' + e(camera.ip) + '</small></span></a>',
      '<strong>' + e(camera.unit) + '</strong><small class="op-table-sub">' + e(camera.location) + '</small>',
      statusBadge(camera),
      '<span class="mono">' + e(camera.resolution) + '</span>',
      camera.recording ? badge('Ativa', 'info') : badge('Desativada'),
      '<a class="link op-table-action" href="#' + cameraPath(camera.id) + '/editar" aria-label="Editar ' + e(camera.name) + '">' + icon('edit', 16) + 'Editar</a>'
    ]);
    const results = view === 'table' ? table(['Câmera', 'Unidade e local', 'Estado', 'Resolução', 'Gravação', 'Ações'], rows, {
      empty: 'Nenhuma câmera corresponde aos filtros.'
    }) : filtered.length ? '<div class="op-camera-cards">' + filtered.map(camera =>
      '<article class="op-camera-card">' + scene(camera, {compact:false,link:false}) +
      '<div class="op-camera-card-info"><span><strong>' + e(camera.unit) + '</strong><small>' + e(camera.location) +
      '</small></span><a class="link" href="#' + cameraPath(camera.id) + '">Ver câmera ' + icon('arrowUpRight', 15) + '</a></div></article>'
    ).join('') + '</div>' : empty('Nenhuma câmera encontrada', 'Ajuste os filtros para visualizar outras câmeras.');
    return '<div class="section-stack op-inventory-page">' + header('Câmeras', 'Inventário, estado e configuração dos pontos de vídeo.', button('Nova câmera', {variant:'primary', href:'/cameras/nova', icon:'plus'})) +
      cameraSummary() + card('Inventário', toolbar + results, badge(filtered.length + (filtered.length === 1 ? ' resultado' : ' resultados')), 'op-inventory-card') + '</div>';
  }

  function toggleButton(label, glyph, selected, action, value) {
    return '<button type="button" class="op-toggle' + (selected ? ' active' : '') + '" aria-pressed="' + selected +
      '" data-action="' + e(action) + '" data-value="' + e(value) + '">' + (glyph ? icon(glyph, 16) : '') + e(label) + '</button>';
  }

  function cameraDetail(ctx) {
    const camera = findCamera(ctx.params.id);
    if (!camera) return missing('Câmera', '/cameras');
    const events = cameraEvents(camera.id).slice(0, 5);
    const actions = button('Ver ao vivo', {href:link('/ao-vivo', {camera:camera.id,layout:1}), icon:'video', variant:'secondary'}) +
      button('Editar câmera', {variant:'primary', href:cameraPath(camera.id) + '/editar', icon:'edit'});
    const viewing = '<div class="op-detail-preview">' + scene(camera, {link:false}) +
      '<div class="op-visual-note">' + icon('info', 16) + '<span>Cena de referência da demonstração.</span></div></div>';
    const attributes = definitionList([
      ['Unidade',camera.unit], ['Posição',camera.location], ['Modelo',camera.model],
      ['Endereço IPv4',camera.ip], ['Resolução',camera.resolution],
      ['Gravação',camera.recording ? 'Ativa' : 'Desativada'], ['Retenção',camera.retention + ' dias'],
      ['Coordenadas',hasLocation(camera) ? Number(camera.lat).toFixed(5) + ', ' + Number(camera.lng).toFixed(5) : '—']
    ]);
    const eventList = events.length
      ? '<div class="op-event-list">' + events.map(event =>
        '<a class="op-event" href="#/alertas/' + encodeURIComponent(event.id) + '"><span class="op-event-icon">' + icon('bell', 16) +
        '</span><span class="op-event-text"><strong>' + e(event.title) + '</strong><small>' + e(formatDate(event.date)) + ' · ' + e(event.time) +
        '</small></span>' + icon('chevronRight', 16) + '</a>').join('') + '</div>'
      : empty('Nenhum evento nesta câmera', 'Os eventos de referência aparecem aqui quando associados à câmera.');
    return '<div class="section-stack">' + back('/cameras', 'Todas as câmeras') +
      header(camera.name, [camera.unit, camera.location].filter(Boolean).join(' · '), actions) +
      '<div class="op-detail-grid">' + card('Visualização da câmera', viewing, statusBadge(camera), 'op-media-card') +
      card('Configuração', attributes, button('Ver no mapa', {href:link('/mapa',{camera:camera.id}), icon:'map', variant:'ghost'})) + '</div>' +
      card('Eventos recentes', eventList, button('Consultar gravações', {href:recordingsHref(camera.id), icon:'film', variant:'secondary'})) +
      '</div>';
  }

  function validRetention(days) {
    return Number.isInteger(days) && days >= minRetention && days <= maxRetention;
  }

  function cameraForm(ctx) {
    const editing = Boolean(ctx.params.id);
    const configuredRetention = Number(N.state.data.settings?.retention);
    const camera = editing ? findCamera(ctx.params.id) : {
      name:'',unit:'',location:'',ip:'',model:'',status:'offline',resolution:'1920 × 1080',
      retention:validRetention(configuredRetention) ? configuredRetention : 30,scene:0,lat:'',lng:'',recording:true
    };
    if (!camera) return missing('Câmera', '/cameras');
    const returnPath = editing ? cameraPath(camera.id) : '/cameras';
    const required = {required:true,attrs:'maxlength="100"'};
    const identity = '<div class="form-grid">' +
      field('Nome da câmera','name', camera.name, {...required,placeholder:'Ex. Portaria Norte'}) +
      field('Unidade','unit', camera.unit, {...required,placeholder:'Ex. Unidade Centro'}) +
      field('Local ou ponto de instalação','location',camera.location,{...required,full:true,placeholder:'Ex. Entrada principal'}) +
      '</div>';
    const connection = '<div class="form-grid">' +
      field('Endereço IPv4','ip',camera.ip,{...required,placeholder:'192.0.2.10',attrs:'maxlength="15" autocomplete="off" inputmode="decimal"'}) +
      field('Modelo','model',camera.model,{...required,placeholder:'Ex. Vision D4'}) +
      field('Resolução','resolution',camera.resolution,{...required,placeholder:'1920 × 1080',attrs:'maxlength="30"'}) +
      field('Estado demonstrativo','status',camera.status,{required:true,options:statusOptions().slice(1)}) +
      field('Cena de referência','scene',camera.scene,{required:true,options:sceneOptions}) +
      field('Retenção em dias','retention',camera.retention,{type:'number',required:true,min:minRetention,max:maxRetention,step:1}) +
      '<label class="op-check-row"><input type="checkbox" name="recording"' + (camera.recording ? ' checked' : '') +
      '><span><strong>Gravação de demonstração</strong><small>Exibe períodos de exemplo na tela de gravações.</small></span></label></div>';
    const coordinates = '<div class="form-grid">' +
      field('Latitude','lat',camera.lat ?? '',{type:'number',min:-90,max:90,step:'any',placeholder:'-23,55000'}) +
      field('Longitude','lng',camera.lng ?? '',{type:'number',min:-180,max:180,step:'any',placeholder:'-46,63000'}) +
      '</div><p class="muted small op-form-note">Preencha as duas coordenadas para exibir a câmera no mapa.</p>';
    return '<div class="section-stack">' + back(returnPath, editing ? 'Detalhes da câmera' : 'Todas as câmeras') +
      header(editing ? 'Editar câmera' : 'Nova câmera', 'Configure os dados de referência e a posição de instalação.') +
      '<form class="section-stack op-form" data-form="op-camera"' + (editing ? ' data-id="' + e(camera.id) + '"' : '') + '>' +
      card('Identificação', identity) + card('Vídeo e conexão', connection,
        button('Testar configuração', {action:'op-camera-test', icon:'activity', variant:'secondary'})) +
      card('Localização no mapa', coordinates) +
      '<div class="form-actions op-form-actions">' + button('Cancelar', {href:returnPath, variant:'secondary'}) +
      button('Salvar câmera', {variant:'primary', type:'submit', icon:'save'}) + '</div></form></div>';
  }

  function validIP(value) {
    return /^\d{1,3}(\.\d{1,3}){3}$/.test(value) && value.split('.').every(part => Number(part) <= 255);
  }

  function formMessage(form, name, message) {
    const input = form.elements?.namedItem(name);
    if (input) {
      input.setCustomValidity(message);
      form.reportValidity();
      input.setCustomValidity('');
    } else {
      N.toast(message, 'warning');
    }
  }

  N.forms['op-camera'] = (values, form) => {
    const id = form.dataset.id;
    const fields = ['name','unit','location','ip','model','resolution'];
    const valuesByName = Object.fromEntries(fields.map(name => [name, String(values[name] || '').trim()]));
    const blankField = fields.find(name => !valuesByName[name]);
    const retention = Number(values.retention);
    const lat = values.lat === '' || values.lat === undefined ? null : Number(values.lat);
    const lng = values.lng === '' || values.lng === undefined ? null : Number(values.lng);
    const status = statusKeys.includes(values.status) ? values.status : 'offline';
    const sceneIndex = sceneOptions.some(item => String(item.value) === values.scene) ? Number(values.scene) : 0;
    if (blankField) return formMessage(form, blankField, 'Preencha este campo.');
    if (!validIP(valuesByName.ip)) return formMessage(form, 'ip', 'Informe um endereço IPv4 válido, como 192.0.2.10.');
    if (!validRetention(retention)) return formMessage(form, 'retention', 'Informe de 1 a 365 dias.');
    if ((lat === null) !== (lng === null)) return formMessage(form, lat === null ? 'lat' : 'lng', 'Preencha as duas coordenadas.');
    if (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) return formMessage(form, 'lat', 'Informe um valor entre −90 e 90.');
    if (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180)) return formMessage(form, 'lng', 'Informe um valor entre −180 e 180.');
    const existing = id ? findCamera(id) : null;
    if (id && !existing) return N.toast('A câmera não está disponível nesta demonstração.', 'warning');
    const camera = {...existing,...valuesByName,id:existing?.id || N.id('cam'),status,retention,lat,lng,scene:sceneIndex,recording:Boolean(values.recording)};
    N.update(db => {
      if (existing) Object.assign(existing, camera);
      else db.cameras.push(camera);
    });
    N.go(cameraPath(camera.id));
    N.toast('Câmera salva na demonstração.', 'success');
  };

  N.actions['op-camera-view'] = el => N.setQuery({view:el.dataset.value});
  N.actions['op-camera-test'] = el => {
    const input = el.closest('form')?.elements.namedItem('ip');
    if (!input || !validIP(input.value.trim())) {
      if (input) formMessage(input.form, 'ip', 'Informe um endereço IPv4 válido para testar a configuração.');
      return;
    }
    N.modal({
      title:'Teste de configuração',
      body:'<div class="op-test-result">' + icon('checkCircle', 24) + '<div><strong>Formato IPv4 validado</strong><p>' +
        e(input.value.trim()) + ' é um endereço IPv4 válido. A demonstração verifica o formato localmente.</p></div></div>',
      footer:button('Concluir', {action:'close-modal', variant:'secondary'})
    });
  };

  function hasLocation(camera) {
    return camera.lat !== null && camera.lat !== undefined && camera.lat !== '' &&
      camera.lng !== null && camera.lng !== undefined && camera.lng !== '' &&
      Number.isFinite(Number(camera.lat)) && Number.isFinite(Number(camera.lng)) &&
      Math.abs(Number(camera.lat)) <= 90 && Math.abs(Number(camera.lng)) <= 180;
  }

  function mapPoints(all) {
    const latitudes = all.map(camera => Number(camera.lat));
    const longitudes = all.map(camera => Number(camera.lng));
    const minLat = Math.min(...latitudes);
    const maxLat = Math.max(...latitudes);
    const minLng = Math.min(...longitudes);
    const maxLng = Math.max(...longitudes);
    // Small deterministic offsets make colocated demo cameras independently selectable.
    return all.map((camera, index) => {
      const duplicates = all.slice(0, index).filter(item => Number(item.lat) === Number(camera.lat) && Number(item.lng) === Number(camera.lng)).length;
      const dx = duplicates ? Math.cos(duplicates * 2.4) * Math.min(10, 2.75 * Math.sqrt(duplicates)) : 0;
      const dy = duplicates ? Math.sin(duplicates * 2.4) * Math.min(10, 2.75 * Math.sqrt(duplicates)) : 0;
      return {
        camera,
        x:(maxLng === minLng ? 50 : 16 + 68 * (Number(camera.lng) - minLng) / (maxLng - minLng)) + dx,
        y:(maxLat === minLat ? 50 : 20 + 59 * (maxLat - Number(camera.lat)) / (maxLat - minLat)) + dy
      };
    });
  }

  function mapDrawing() {
    return '<svg aria-hidden="true" class="op-map-base" viewBox="0 0 810 550" preserveAspectRatio="none">' +
      '<defs><pattern id="op-map-grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0V34" fill="none" stroke="currentColor" stroke-width=".65" opacity=".5"/></pattern></defs>' +
      '<rect width="810" height="550" fill="url(#op-map-grid)"/>' +
      '<g class="op-map-parks"><path d="M0 0h173l-15 114L0 142zM349 139l85-14 44 68-32 45-73-18zM610 0h200v72l-66 33-119-11zM659 364l151-22v208H690l-31-109zM141 416l82 23 18 111H76l22-79z"/></g>' +
      '<path class="op-map-water" d="M-20 375C62 318 135 343 184 306S276 214 347 264s93 120 154 60 87-102 153-91 123 32 178-8"/>' +
      '<g class="op-map-minor"><path d="M16 189l247-60 93-136M41 231l232-58 106-151M58 276l249-65 91-143M82 314l218-57M113 407l155-68 81-89M175 497l199-99 114-109M184 546l211-115 132-106M262 549l184-91 176-160M332 550l183-93 130-117M478 550l103-72 71-88M37 0l118 550M94 0l102 445M179 0l104 550M239 0l100 550M307 0l109 550M367 0l126 509M421 0l151 534M483 0l150 540M549 0l155 550M613 0l149 550M683 0l127 458M740 0l70 246M488 135l330-61M550 174l269-49M596 208l225-45M514 369l311-65M559 414l268-58M604 458l213-44M642 503l178-40M503 93l315-57M5 477l120-56M0 520l160-69M0 78l179-39"/></g>' +
      '<g class="op-map-major"><path d="M0 163C129 133 189 143 262 98S406 32 494 71s163 37 325-12M121 -15c45 156 45 221 79 310s87 154 99 270M-4 424l205-55 146-101 129-43 153 13 190-48M578-13l70 216 60 178 54 177M365 560c43-102 74-151 175-171s149-15 275-105"/></g>' +
      '<g class="op-map-road"><path d="M0 163C129 133 189 143 262 98S406 32 494 71s163 37 325-12M121 -15c45 156 45 221 79 310s87 154 99 270M-4 424l205-55 146-101 129-43 153 13 190-48M578-13l70 216 60 178 54 177M365 560c43-102 74-151 175-171s149-15 275-105"/></g></svg>';
  }

  function mapPage(ctx) {
    const available = cameras().filter(hasLocation);
    const matches = cameraMatches(ctx.query).filter(hasLocation);
    const requested = findCamera(ctx.query.get('camera'));
    const unmapped = requested && !hasLocation(requested) ? requested : null;
    const selected = matches.find(camera => camera === requested) || (unmapped ? null : matches[0]);
    const points = mapPoints(available).filter(point => matches.includes(point.camera));
    const focus = points.find(point => point.camera.id === selected?.id);
    const allowedZooms = [1, 1.3, 1.6, 2];
    const requestedZoom = Number(ctx.query.get('zoom'));
    const zoom = allowedZooms.includes(requestedZoom) ? requestedZoom : 1;
    const zoomIndex = allowedZooms.indexOf(zoom);
    const cameraControls =
      '<div class="op-map-controls" aria-label="Zoom do mapa">' +
      '<button type="button" aria-label="Aproximar" data-action="op-map-zoom" data-value="' + allowedZooms[zoomIndex + 1] + '"' + (zoomIndex === 3 ? ' disabled' : '') + '>' + icon('plus', 18) + '</button>' +
      '<button type="button" aria-label="Afastar" data-action="op-map-zoom" data-value="' + allowedZooms[zoomIndex - 1] + '"' + (zoomIndex === 0 ? ' disabled' : '') + '><span aria-hidden="true">−</span></button>' +
      '<button type="button" aria-label="Restaurar zoom" data-action="op-map-zoom" data-value="1"' + (zoom === 1 ? ' disabled' : '') + '>' + icon('refresh', 17) + '</button></div>';
    const map = '<div class="op-map-view"><div class="op-map-layer" style="--op-zoom:' + zoom + ';--op-origin:' + (focus?.x ?? 50) + '% ' + (focus?.y ?? 50) + '%">' +
      mapDrawing() + points.map(({camera, x, y}) => {
        const active = camera.id === selected?.id;
        const status = statusKeys.includes(camera.status) ? camera.status : 'offline';
        return '<button type="button" class="op-map-pin op-map-pin-' + status + '" aria-pressed="' + active + '" aria-label="' +
          e(camera.name + ' · ' + cameraStatuses[status].label) + '" title="' + e(camera.name) + '" style="left:' + x + '%;top:' + y +
          '%" data-action="op-select-camera" data-id="' + e(camera.id) + '">' + icon('camera', 16) + '</button>';
      }).join('') + '</div>' + cameraControls +
      '<div class="op-map-caption"><span>' + icon('map', 14) + ' Mapa esquemático</span><span class="mono">' + Math.round(zoom * 100) + '%</span></div></div>' +
      '<div class="op-map-footer">' + Object.entries(cameraStatuses).map(([status, item]) =>
        '<span><i class="op-dot op-dot-' + status + '"></i>' + e(item.label) + '</span>'
      ).join('') + '<span class="op-map-total">' + available.length + ' de ' + cameras().length + ' com coordenadas</span></div>';
    const side = matches.length
      ? '<div class="op-map-list">' + matches.map(camera =>
        '<button type="button" class="op-camera-choice' + (camera.id === selected?.id ? ' active' : '') + '" aria-pressed="' + (camera.id === selected?.id) +
        '" data-action="op-select-camera" data-id="' + e(camera.id) + '"><i class="op-dot op-dot-' + e(camera.status) + '"></i><span><strong>' + e(camera.name) +
        '</strong><small>' + e(camera.unit) + '</small></span>' + icon('chevronRight', 16) + '</button>'
      ).join('') + '</div>'
      : empty('Nenhuma câmera no mapa', 'Ajuste os filtros ou adicione coordenadas ao cadastro da câmera.');
    const preview = selected
      ? card(selected.name, '<div class="op-map-preview">' + scene(selected, {compact:true,link:false}) + '<div>' +
        '<p class="muted small">' + e(selected.location) + '</p><div class="op-map-preview-actions">' +
        button('Detalhes', {href:cameraPath(selected.id), icon:'arrowUpRight', variant:'secondary'}) +
        button('Ao vivo', {href:link('/ao-vivo',{camera:selected.id,layout:1}), icon:'video', variant:'secondary'}) + '</div></div></div>', statusBadge(selected))
      : unmapped
        ? card(unmapped.name, '<p class="muted">Esta câmera ainda não tem coordenadas para exibição no mapa.</p>',
          button('Editar localização',{href:cameraPath(unmapped.id) + '/editar',icon:'edit',variant:'secondary'}))
        : '';
    return '<div class="section-stack">' +
      header('Mapa', 'Localize os pontos de vídeo e acompanhe o estado de cada câmera.', button('Inventário de câmeras', {href:'/cameras', icon:'camera', variant:'secondary'})) +
      '<div class="op-map-layout">' +
      '<div class="section-stack"><section class="card op-map-card"><div class="op-map-toolbar">' + cameraFilters(ctx.query) + '</div>' + map + '</section>' +
      preview + '</div>' + card('Câmeras no mapa', side, badge(String(matches.length))) + '</div></div>';
  }

  N.actions['op-map-zoom'] = el => N.setQuery({zoom:el.dataset.value});
  N.actions['op-select-camera'] = el => N.setQuery({camera:el.dataset.id});

  function vacantSlot(index) {
    return '<div class="op-view-empty"><span>' + icon('camera', 25) + '</span><small>Posição ' + String(index + 1).padStart(2, '0') + ' livre</small></div>';
  }

  function videoGrid(entries, layout, {activeId, inspect = false, detection = false} = {}) {
    return '<div class="op-feed-grid op-feed-layout-' + layout + (entries.length ? '' : ' op-feed-blank') + '">' +
      Array.from({length:layout}, (_, index) => {
        const camera = entries[index];
        return '<article class="op-view-slot' + (camera && camera.id === activeId ? ' op-view-active' : '') + '">' +
          (camera ? scene(camera,{compact:layout !== 1,link:false,detection:detection && camera.status === 'online'}) : vacantSlot(index)) +
          (camera && layout !== 1 ? '<div class="op-feed-caption"><strong>' + e(camera.name) + '</strong><small>' + e(camera.unit) + '</small></div>' : '') +
          (camera && inspect ? '<button type="button" class="op-feed-open" data-action="op-view-camera" data-id="' + e(camera.id) +
          '" aria-label="Ampliar ' + e(camera.name) + '" title="Ampliar imagem">' + icon('maximize', 17) + '</button>' : '') + '</article>';
      }).join('') + '</div>';
  }

  function layoutControls(layout, options, action) {
    return '<div class="op-layout-choice"><span class="op-layout-label">Câmeras no painel</span>' +
      '<div class="segmented op-layout-settings" role="group" aria-label="Quantidade de câmeras no painel">' +
      options.map(item => toggleButton(String(item.value), null, item.value === layout, action, item.value)).join('') + '</div></div>';
  }

  function simulationNote(content) {
    return '<p class="op-visual-note">' + icon('info', 16) + '<span>' + e(content) + '</span></p>';
  }

  function livePage(ctx) {
    const chosen = findCamera(ctx.query.get('camera'));
    const layout = validLayout(ctx.query.get('layout'), liveLayouts, 1);
    const detection = ctx.query.get('detection') === '1';
    const matches = cameraMatches(ctx.query);
    const ordered = chosen && matches.includes(chosen) ? [chosen, ...matches.filter(camera => camera !== chosen)] : matches;
    const active = ordered[0];
    const picker = '<div class="op-live-camera-picker">' + selectQuery('camera', 'Câmera em destaque',
      matches.length ? matches.map(camera => ({value:camera.id,label:camera.name + ' · ' + camera.unit})) : [{value:'',label:'Nenhuma câmera nos filtros'}], active?.id || '') + '</div>';
    const sources = matches.length ? '<div class="op-source-list">' + matches.map(camera =>
      '<button type="button" class="op-camera-choice' + (camera.id === active?.id ? ' active' : '') + '" aria-pressed="' + (camera.id === active?.id) +
      '" data-action="op-select-camera" data-id="' + e(camera.id) + '"><i class="op-dot op-dot-' + e(camera.status) + '"></i><span><strong>' + e(camera.name) +
      '</strong><small>' + e(camera.unit) + '</small></span>' + icon('chevronRight', 16) + '</button>').join('') + '</div>'
      : empty('Nenhuma câmera encontrada', 'Ajuste os filtros para selecionar uma câmera.');
    const panel = '<section class="card op-live-panel" id="op-live-panel"><div class="op-live-toolbar"><div class="op-live-toolbar-title"><span>' +
      icon('video', 18) + '</span><div><strong>Visualização de referência</strong><small>' + Math.min(ordered.length,layout) +
      ' de ' + layout + ' posições ocupadas</small></div></div><div class="op-view-tools">' +
      layoutControls(layout, liveLayouts, 'op-live-layout') +
      toggleButton('Detecções', 'eye', detection, 'op-live-detection', detection ? '0' : '1') +
      '<button type="button" class="op-toggle" data-action="op-fullscreen" aria-label="Alternar tela cheia" aria-pressed="false" title="Tela cheia">' + icon('maximize', 17) + 'Tela cheia</button></div></div>' + picker +
      videoGrid(ordered,layout,{activeId:active?.id,inspect:true,detection}) +
      simulationNote('Cenas estáticas de demonstração. As marcações analíticas são ilustrativas.') + '</section>';
    return '<div class="section-stack">' + header('Ao vivo', 'Organize as câmeras no painel de operação.', button('Abrir mosaicos', {href:'/mosaicos', icon:'layout', variant:'secondary'})) +
      '<div class="op-live-layout">' + panel +
      card('Fontes de vídeo', cameraFilters(ctx.query) + sources, badge(String(matches.length)), 'op-sources-card') + '</div></div>';
  }

  N.actions['op-live-layout'] = el => N.setQuery({layout:el.dataset.value});
  N.actions['op-live-detection'] = el => N.setQuery({detection:el.dataset.value});
  N.actions['op-view-camera'] = async el => {
    const camera = findCamera(el.dataset.id);
    if (!camera) return;
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    N.modal({
      title:camera.name,
      body:'<div class="op-inspect-scene">' + scene(camera,{link:false}) + simulationNote('Cena estática de demonstração.') + '</div>',
      footer:button('Ver detalhes', {action:'op-view-camera-detail', icon:'arrowUpRight', attrs:'data-id="' + e(camera.id) + '"'}) +
        button('Fechar', {action:'close-modal', variant:'secondary'}),
      wide:true
    });
  };
  N.actions['op-view-camera-detail'] = el => {
    N.closeModal();
    N.go(cameraPath(el.dataset.id));
  };
  function mountFeedPanel() {
    const panel = document.querySelector('.op-live-panel');
    const control = panel?.querySelector('[data-action="op-fullscreen"]');
    if (!control) return;
    panel.addEventListener('fullscreenchange', () => {
      control.setAttribute('aria-pressed', String(document.fullscreenElement === panel));
    });
    panel.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !panel.classList.contains('op-expanded-view')) return;
      panel.classList.remove('op-expanded-view');
      control.setAttribute('aria-pressed', 'false');
      control.focus();
    });
  }

  N.actions['op-fullscreen'] = async el => {
    const panel = el.closest('section');
    if (!panel) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (!panel.classList.contains('op-expanded-view') && panel.requestFullscreen) {
      try {
        await panel.requestFullscreen();
        return;
      } catch {
        // Embedded previews may block the browser fullscreen API.
      }
    }
    el.setAttribute('aria-pressed', String(panel.classList.toggle('op-expanded-view')));
  };

  const daySeconds = 86400;
  const firstDemoDate = '2026-11-25';
  const demoClips = [
    [0,7950], [10020,21000], [21900,34200], [34800,49740], [49950,68100], [69000,daySeconds]
  ];

  function formatDate(isoDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
    return isoDate.split('-').reverse().join('/');
  }

  function parseTime(str) {
    const parts = /^(\d{2}):([0-5]\d)(?::([0-5]\d))?$/.exec(str || '');
    if (!parts || Number(parts[1]) > 23) return null;
    return Number(parts[1]) * 3600 + Number(parts[2]) * 60 + Number(parts[3] || 0);
  }

  function clock(seconds, showSeconds = true) {
    const pad = value => String(value).padStart(2,'0');
    const hhmm = pad(Math.floor(seconds / 3600)) + ':' + pad(Math.floor(seconds % 3600 / 60));
    return showSeconds ? hhmm + ':' + pad(seconds % 60) : hhmm;
  }

  function recordingsDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return demoDate;
    const date = new Date(value + 'T12:00:00Z');
    return Number.isNaN(date.getTime()) || date.toISOString().slice(0,10) !== value ? demoDate : value;
  }

  function recordingsData(ctx) {
    const requested = ctx.query.get('camera') || ctx.query.get('cameraId');
    const camera = findCamera(requested) || (!requested ? cameras().find(camera => camera.recording) || cameras()[0] : null);
    const date = recordingsDate(ctx.query.get('date'));
    const events = camera ? cameraEvents(camera.id).filter(event => event.date === date && parseTime(event.time) !== null) : [];
    const clips = recordingClips(camera, date);
    const start = parseTime(ctx.query.get('time')) ?? (events.length ? parseTime(events[0].time) : clips[0]?.[0] ?? 0);
    return {camera,date,events,clips,start};
  }

  function recordingClips(camera, date) {
    if (!camera?.recording || date > demoDate || date < firstDemoDate) return [];
    const age = Math.round((Date.parse(demoDate) - Date.parse(date)) / 86400000);
    if (age >= Number(camera.retention)) return [];
    if (date === demoDate) return demoClips;
    const offset = ((Number(camera.scene) + age) % 5) * 60;
    return demoClips.map(([start, end]) => [start ? start + offset : start, end === daySeconds ? end : end - offset]);
  }

  function timeline(clips, events, start, hasCamera) {
    const length = daySeconds - 1;
    const percent = time => (100 * time / daySeconds).toFixed(4) + '%';
    const tracks = clips.map(([first, end]) => '<span class="op-time-clip" style="left:' + percent(first) +
      ';width:' + percent(end - first) + '"></span>').join('');
    const ticks = [0,3,6,9,12,15,18,21,24].map(hour => '<span>' + String(hour).padStart(2,'0') + ':00</span>').join('');
    const eventDots = events.map(event => '<i class="op-time-event-dot" aria-hidden="true" style="left:' + percent(parseTime(event.time)) + '"></i>').join('');
    const eventMarkers = events.map(event => '<button type="button" class="op-time-marker" data-action="op-recordings-seek" data-time="' +
      parseTime(event.time) + '" title="' + e(event.title + ' · ' + event.time) + '" aria-label="' + e('Ir para ' + event.time + ' · ' + event.title) +
      '">' + icon('bell', 15) + '<span class="mono">' + e(event.time) + '</span></button>').join('');
    return '<label class="op-filter op-time-field"><span>Ir para horário</span><input class="field-control" type="time" id="op-recordings-time" step="1" value="' +
      clock(start) + '"' + (!hasCamera ? ' disabled' : '') + '></label><p class="op-timeline-help">Arraste a linha ou informe o horário acima.</p>' +
      '<div class="op-time-ticks mono" aria-hidden="true">' + ticks + '</div><div class="op-time-track">' +
      '<div class="op-time-rail" aria-hidden="true">' + tracks + '</div><input class="op-time-input" type="range" min="0" max="' +
      length + '" step="1" value="' + start + '" id="op-recordings-range" aria-label="Horário da gravação" aria-valuetext="' + clock(start) +
      '"' + (!hasCamera ? ' disabled' : '') + '><i class="op-time-cursor" aria-hidden="true" style="left:' + percent(start) + '"></i>' +
      eventDots + '</div><div class="op-time-legend"><span><i></i> Segmento simulado</span><span><i></i> Sem cobertura</span><span><i></i> Evento</span></div>' +
      (eventMarkers ? '<div class="op-time-events" role="group" aria-label="Ir para um evento">' + eventMarkers + '</div>' : '');
  }

  function recordingsPage(ctx) {
    const {camera,date,events,clips,start} = recordingsData(ctx);
    const cameraOptions = [{value:'',label:'Escolha uma câmera'}, ...cameras().map(camera => ({value:camera.id,label:camera.name}))];
    const hasFrame = clips.some(([first, end]) => first <= start && start < end);
    const tools = '<div class="op-recording-filters">' + selectQuery('camera', 'Câmera', cameraOptions, camera?.id || '') +
      '<label class="op-filter"><span>Data</span><input class="field-control" aria-label="Data das gravações" type="date" value="' + e(date) + '" id="op-recordings-date"></label>' +
      '<div class="op-day-navigation" aria-label="Navegar entre dias">' +
      '<button type="button" class="op-toggle" data-action="op-recordings-day" data-date="' + e(date) + '" data-step="-1" aria-label="Dia anterior" title="Dia anterior">' + icon('chevronLeft',18) + 'Dia anterior</button>' +
      '<button type="button" class="op-toggle" data-action="op-recordings-day" data-date="' + e(date) + '" data-step="1" aria-label="Próximo dia" title="Próximo dia">Próximo dia' + icon('chevronRight',18) + '</button>' +
      '</div></div>';
    const stage = camera ? '<div class="op-recording-stage">' +
      '<div data-op-frame' + (hasFrame ? '' : ' hidden') + '>' + scene({...camera,status:'online'}, {link:false,live:false}) + '</div>' +
      '<div class="op-recording-gap" data-op-gap' + (hasFrame ? ' hidden' : '') + '>' + icon('film', 35) +
      '<strong>' + (clips.length ? 'Sem imagem neste horário' : 'Sem gravações') +
      '</strong><small>' + (clips.length ? 'Selecione um trecho disponível na linha do tempo.' : 'Escolha outra câmera ou data.') +
      '</small></div><span class="op-recording-label mono">SIMULAÇÃO</span></div>' :
      '<div class="op-recording-gap">' + icon('film', 35) + '<strong>Selecione uma câmera</strong><small>A linha do tempo é carregada para a câmera escolhida.</small></div>';
    const previous = button('−30 s', {action:'op-recordings-step',variant:'ghost',attrs:'data-step="-30"',disabled:!camera});
    const play = '<button type="button" class="op-play" data-action="op-recordings-play" aria-label="Reproduzir" title="Reproduzir" aria-pressed="false"' +
      (!clips.length ? ' disabled' : '') + '><span data-op-play>' + icon('play', 20) + '</span><span data-op-pause hidden>' + icon('pause', 20) + '</span></button>';
    const next = button('+30 s', {action:'op-recordings-step',variant:'ghost',attrs:'data-step="30"',disabled:!camera});
    const transport = '<div class="op-transport"><div class="op-transport-buttons">' + previous + play + next +
      '</div><time class="mono op-playback-time" data-op-clock>' + clock(start) + '</time>' +
      '<label class="op-speed"><span>Velocidade</span><select class="field-control" id="op-recordings-speed"' + (!clips.length ? ' disabled' : '') + '>' +
      [1,2,4].map(speed => option(speed,speed + '×',1)).join('') + '</select></label></div>';
    const eventList = events.length ? '<div class="op-event-list">' + events.map(event => {
      const time = parseTime(event.time);
      return '<div class="op-event op-recording-event"><button type="button" class="op-event-seek" data-action="op-recordings-seek" data-time="' + time +
        '" aria-label="' + e('Ir para ' + event.time + ' · ' + event.title) + '"><span class="op-event-icon">' + icon('bell',16) + '</span><span class="op-event-text"><strong>' +
        e(event.title) + '</strong><small class="mono">' + e(event.time) + '</small></span></button><a class="op-event-details" href="#/alertas/' +
        encodeURIComponent(event.id) + '" aria-label="' + e('Detalhes de ' + event.title) + '">' + icon('arrowUpRight',17) + '</a></div>';
    }).join('') + '</div>' : empty('Nenhum evento no período', 'Escolha uma câmera com eventos na data selecionada.');
    const clipList = clips.length ? '<div class="op-clip-list">' + clips.map(([first, end]) =>
      '<button type="button" data-action="op-recordings-seek" data-time="' + first + '">' + icon('play', 15) + '<span class="mono">' +
      clock(first, false) + ' — ' + clock(end, false) + '</span>' + icon('chevronRight', 14) + '</button>'
    ).join('') + '</div>' : empty('Sem gravações', 'Os trechos de referência são exibidos para câmeras com gravação ativa e datas disponíveis.');
    const actions = clips.length ? button('Exportar índice CSV',{
      action:'op-recordings-export',icon:'download',variant:'secondary',attrs:'data-camera="' + e(camera.id) + '" data-date="' + e(date) + '"'
    }) : '';
    return '<div class="section-stack" id="op-recordings">' +
      header('Gravações', 'Consulte trechos e eventos por câmera, data e horário.', actions) +
      '<div class="op-recording-layout"><div class="section-stack">' +
      card('Reprodução demonstrativa', tools + stage + transport + simulationNote('A reprodução percorre o índice de exemplo e exibe uma cena estática. Horário de Brasília.'),
        camera ? button('Ver câmera',{href:cameraPath(camera.id),variant:'ghost',icon:'arrowUpRight'}) : '', 'op-recording-card') +
      card('Linha do tempo', timeline(clips, events, start, Boolean(camera)), badge(formatDate(date)), 'op-timeline-card') +
      '</div><aside class="section-stack">' + card('Eventos no período', eventList, badge(String(events.length))) +
      card('Trechos disponíveis', clipList, badge(String(clips.length))) + '</aside></div></div>';
  }

  let playback;
  function mountRecordings(ctx) {
    if (playback) playback.stop();
    const root = document.getElementById('op-recordings');
    if (!root) return;
    const {clips,start} = recordingsData(ctx);
    const range = root.querySelector('#op-recordings-range');
    const timeInput = root.querySelector('#op-recordings-time');
    const speed = root.querySelector('#op-recordings-speed');
    const dateInput = root.querySelector('#op-recordings-date');
    const pointer = root.querySelector('.op-time-cursor');
    const playButton = root.querySelector('[data-action="op-recordings-play"]');
    const output = root.querySelector('[data-op-clock]');
    const frame = root.querySelector('[data-op-frame]');
    const gap = root.querySelector('[data-op-gap]');
    let position = start;
    let timer;

    function seek(seconds) {
      if (!Number.isFinite(seconds)) return;
      position = Math.max(0, Math.min(daySeconds - 1, Math.round(seconds)));
      const label = clock(position);
      const visible = clips.some(([first, end]) => first <= position && position < end);
      output.textContent = label;
      range.value = position;
      range.setAttribute('aria-valuetext', label);
      if (timeInput && document.activeElement !== timeInput) timeInput.value = label;
      pointer.style.left = (100 * position / (daySeconds - 1)) + '%';
      if (frame) frame.hidden = !visible;
      if (gap) gap.hidden = visible;
    }

    function updateButton(playing) {
      playButton.setAttribute('aria-pressed', String(playing));
      playButton.setAttribute('aria-label', playing ? 'Pausar' : 'Reproduzir');
      playButton.setAttribute('title', playing ? 'Pausar' : 'Reproduzir');
      playButton.querySelector('[data-op-play]').hidden = playing;
      playButton.querySelector('[data-op-pause]').hidden = !playing;
    }

    function stop() {
      clearInterval(timer);
      timer = undefined;
      updateButton(false);
    }

    range.addEventListener('input', () => seek(range.valueAsNumber));
    timeInput?.addEventListener('change', () => {
      const seconds = parseTime(timeInput.value);
      if (seconds === null) { timeInput.value = clock(position); return; }
      stop();
      seek(seconds);
    });
    dateInput?.addEventListener('change', () => N.setQuery({date:dateInput.value,time:''}));
    playback = {
      stop, seek,
      step:delta => seek(position + delta),
      toggle() {
        if (!clips.length || !root.isConnected) return;
        if (timer !== undefined) return stop();
        if (position >= daySeconds - 1) seek(0);
        updateButton(true);
        timer = setInterval(() => {
          if (!root.isConnected) return stop();
          seek(position + Number(speed.value));
          if (position >= daySeconds - 1) stop();
        }, 1000);
      }
    };
  }

  N.actions['op-recordings-play'] = () => playback?.toggle();
  N.actions['op-recordings-step'] = el => playback?.step(Number(el.dataset.step));
  N.actions['op-recordings-seek'] = el => playback?.seek(Number(el.dataset.time));
  N.actions['op-recordings-day'] = el => {
    const date = new Date(recordingsDate(el.dataset.date) + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + Number(el.dataset.step));
    N.setQuery({date:date.toISOString().slice(0,10),time:''});
  };
  N.actions['op-recordings-export'] = el => {
    const camera = findCamera(el.dataset.camera);
    const date = recordingsDate(el.dataset.date);
    const clips = recordingClips(camera,date);
    if (!clips.length) return;
    const csvCell = text => {
      const value = /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
      return '"' + value.replace(/"/g,'""') + '"';
    };
    const rows = clips.map(([first, end]) => [camera.name,date,clock(first),clock(end),'simulado'].map(csvCell).join(','));
    N.download('indice-gravacoes-' + date + '.csv', '\uFEFFcâmera,data,início,fim,origem\r\n' + rows.join('\r\n'), 'text/csv');
    N.toast('Índice de demonstração exportado.', 'success');
  };

  function mosaicFavorite(mosaic) {
    const label = mosaic.favorite ? 'Favorito' : 'Favoritar';
    return '<button type="button" class="op-toggle' + (mosaic.favorite ? ' active' : '') + '" aria-pressed="' + Boolean(mosaic.favorite) +
      '" data-action="op-mosaic-favorite" data-id="' + e(mosaic.id) + '">' + icon(mosaic.favorite ? 'check' : 'plus', 16) + e(label) + '</button>';
  }

  function mosaicEntries(mosaic) {
    return mosaic.cameras.map(findCamera);
  }

  function mosaicOverview(mosaic) {
    const layout = validLayout(mosaic.layout);
    const cells = Array.from({length:layout}, (_, index) => {
      const camera = findCamera(mosaic.cameras[index]);
      return '<span class="op-mosaic-cell' + (camera ? ' op-mosaic-cell-filled' : '') + '">' +
        (camera ? icon('camera', 18) : '') + '</span>';
    }).join('');
    return '<div class="op-mosaic-diagram op-mosaic-diagram-' + layout + '" aria-hidden="true">' + cells + '</div>';
  }

  function mosaicsPage(ctx) {
    const q = ctx.query.get('q') || '';
    const filter = ctx.query.get('filter') || '';
    const all = mosaics();
    const rows = N.core.filterRows(all, q, ['name'])
      .filter(mosaic => filter !== 'favorite' || mosaic.favorite)
      .sort((a, b) => Number(b.favorite) - Number(a.favorite));
    const toolbar = '<div class="op-toolbar op-mosaic-toolbar">' + searchQuery(q, 'Buscar mosaico') +
      '<div class="segmented op-view-toggle" aria-label="Filtrar mosaicos">' +
      toggleButton('Todos', 'layout', filter !== 'favorite','op-mosaic-filter','') +
      toggleButton('Favoritos', 'check', filter === 'favorite','op-mosaic-filter','favorite') +
      '</div></div>';
    const list = rows.length ? '<div class="op-mosaic-grid">' + rows.map(mosaic => {
      const count = mosaicEntries(mosaic).slice(0,validLayout(mosaic.layout)).filter(Boolean).length;
      return '<article class="op-mosaic-item"><a class="op-mosaic-art" href="#' + mosaicPath(mosaic.id) + '" aria-label="' +
        e('Abrir ' + mosaic.name) + '">' + mosaicOverview(mosaic) + '</a><div class="op-mosaic-copy"><div><h3><a href="#' +
        mosaicPath(mosaic.id) + '">' + e(mosaic.name) + '</a></h3><p>' + count + ' de ' + validLayout(mosaic.layout) +
        ' posições ocupadas</p></div>' + mosaicFavorite(mosaic) + '</div></article>';
    }).join('') + '</div>' : empty('Nenhum mosaico encontrado', 'Mude o filtro ou crie um novo painel.',button('Novo mosaico',{variant:'primary',href:'/mosaicos/novo',icon:'plus'}));
    return '<div class="section-stack">' + header('Mosaicos', 'Salve combinações de câmeras para abrir o mesmo painel com um toque.',
      button('Novo mosaico',{variant:'primary',href:'/mosaicos/novo',icon:'plus'})) + card('Painéis salvos', toolbar + list, badge(String(rows.length))) + '</div>';
  }

  function mosaicDetails(ctx) {
    const mosaic = findMosaic(ctx.params.id);
    if (!mosaic) return missing('Mosaico','/mosaicos');
    const layout = validLayout(mosaic.layout);
    const entries = mosaicEntries(mosaic);
    const count = entries.slice(0,layout).filter(Boolean).length;
    const actions = mosaicFavorite(mosaic) + button('Editar mosaico',{variant:'primary',href:mosaicPath(mosaic.id) + '/editar',icon:'edit'});
    const panel = '<section class="card op-live-panel"><div class="op-live-toolbar"><div class="op-live-toolbar-title"><span>' +
      icon('layout',18) + '</span><div><strong>Composição do painel</strong><small>' + count + ' de ' + layout +
      ' posições ocupadas</small></div></div><div class="op-view-tools">' +
      '<button class="op-toggle" type="button" data-action="op-fullscreen" aria-label="Alternar tela cheia" aria-pressed="false" title="Tela cheia">' +
      icon('maximize',17) + 'Tela cheia</button></div></div>' +
      videoGrid(entries,layout,{inspect:true}) + simulationNote('Cenas de referência da demonstração.') + '</section>';
    const slots = '<ol class="op-slot-summary">' + Array.from({length:layout}, (_, index) => {
      const camera = entries[index];
      const content = camera
        ? '<a href="#' + cameraPath(camera.id) + '"><strong>' + e(camera.name) + '</strong><small>' + e(camera.unit) + '</small></a>' + statusBadge(camera)
        : '<span class="muted">Posição livre</span>';
      return '<li><span class="op-slot-num mono">' + String(index + 1).padStart(2,'0') + '</span>' + content + '</li>';
    }).join('') + '</ol>';
    return '<div class="section-stack">' + back('/mosaicos','Todos os mosaicos') + header(mosaic.name,'Painel de câmeras salvo nesta demonstração.',actions) +
      '<div class="op-live-layout">' + panel + card('Posições do mosaico', slots, badge(layout + ' posições')) + '</div></div>';
  }

  function mosaicForm(ctx) {
    const editing = Boolean(ctx.params.id);
    const mosaic = editing ? findMosaic(ctx.params.id) : {name:'',layout:4,cameras:[],favorite:false};
    if (!mosaic) return missing('Mosaico','/mosaicos');
    const returnPath = editing ? mosaicPath(mosaic.id) : '/mosaicos';
    const layout = validLayout(mosaic.layout);
    const cameraOptions = [{value:'',label:'Posição livre'}, ...cameras().map(camera => ({value:camera.id,label:camera.name + ' · ' + camera.unit}))];
    const slotLabels = Array.from({length:9}, (_, index) =>
      '<div class="op-mosaic-slot-field" data-op-slot="' + index + '"' + (index >= layout ? ' hidden' : '') + '><label class="op-filter"><span>Posição ' +
      String(index + 1).padStart(2,'0') + '</span><select class="field-control" name="slot' + (index + 1) + '"' + (index >= layout ? ' disabled' : '') + '>' +
      cameraOptions.map(item => option(item.value, item.label, mosaic.cameras[index] || '')).join('') + '</select></label></div>'
    ).join('');
    const controls = '<div class="form-grid">' + field('Nome do mosaico','name',mosaic.name,{required:true,placeholder:'Ex. Monitoramento da portaria',attrs:'maxlength="100"'}) +
      field('Formato da grade','layout',layout,{required:true,options:layouts}) + '</div>';
    const slots = '<p class="muted small op-form-note">Escolha pelo menos uma câmera e defina a posição de cada uma no painel.</p><div class="op-mosaic-fields">' + slotLabels + '</div>';
    const preview = '<div id="op-mosaic-preview">' + videoGrid(mosaicEntries(mosaic),layout) + '</div>';
    const actions = (editing ? button('Excluir mosaico',{action:'op-mosaic-delete',variant:'danger',icon:'trash',attrs:'data-id="' + e(mosaic.id) + '"'}) : '') +
      '<div>' + button('Cancelar',{href:returnPath,variant:'secondary'}) + button('Salvar mosaico',{variant:'primary',type:'submit',icon:'save'}) + '</div>';
    return '<div class="section-stack">' + back(returnPath, editing ? 'Detalhes do mosaico' : 'Todos os mosaicos') +
      header(editing ? 'Editar mosaico' : 'Novo mosaico','Escolha o formato da grade e distribua as câmeras nas posições.') +
      '<form class="section-stack op-form" data-form="op-mosaic"' + (editing ? ' data-id="' + e(mosaic.id) + '"' : '') + '>' +
      card('Identificação e formato', controls) + '<div class="op-mosaic-form-layout">' +
      card('Seleção de câmeras', slots) + card('Prévia do mosaico',preview,'','op-mosaic-preview-card') +
      '</div><div class="form-actions op-form-actions op-mosaic-form-actions">' + actions + '</div></form></div>';
  }

  function mountMosaicForm() {
    const form = document.querySelector('[data-form="op-mosaic"]');
    if (!form) return;
    form.addEventListener('change', event => {
      if (event.target.name !== 'layout' && !/^slot\d+$/.test(event.target.name)) return;
      const layout = validLayout(form.elements.namedItem('layout').value);
      const entries = [];
      form.querySelectorAll('[data-op-slot]').forEach((slot, index) => {
        const select = slot.querySelector('select');
        slot.hidden = index >= layout;
        select.disabled = slot.hidden;
        if (!slot.hidden) entries.push(findCamera(select.value));
      });
      form.querySelector('#op-mosaic-preview').innerHTML = videoGrid(entries, layout);
    });
  }

  N.forms['op-mosaic'] = (values, form) => {
    const name = String(values.name || '').trim();
    const layout = validLayout(values.layout);
    const selected = Array.from({length:layout}, (_, index) => String(values['slot' + (index + 1)] || ''));
    if (!name) return formMessage(form, 'name', 'Preencha o nome do mosaico.');
    if (!selected.some(Boolean)) return formMessage(form, 'slot1', 'Selecione pelo menos uma câmera.');
    const invalid = selected.findIndex((id, index) => id && (!findCamera(id) || selected.indexOf(id) !== index));
    if (invalid !== -1) return formMessage(form, 'slot' + (invalid + 1), 'Escolha uma câmera disponível que ainda não esteja no mosaico.');
    const existing = form.dataset.id ? findMosaic(form.dataset.id) : null;
    if (form.dataset.id && !existing) return N.toast('O mosaico não está disponível nesta demonstração.', 'warning');
    const last = selected.reduce((last, id, index) => id ? index : last, -1);
    const next = {
      id:existing?.id || N.id('mos'), name, layout, cameras:selected.slice(0,last + 1),favorite:existing?.favorite || false
    };
    N.update(db => {
      if (existing) Object.assign(existing,next);
      else db.mosaics.push(next);
    });
    N.go(mosaicPath(next.id));
    N.toast('Mosaico salvo na demonstração.','success');
  };

  N.actions['op-mosaic-filter'] = el => N.setQuery({filter:el.dataset.value});
  N.actions['op-mosaic-favorite'] = el => {
    const mosaic = findMosaic(el.dataset.id);
    if (!mosaic) return;
    N.update(() => { mosaic.favorite = !mosaic.favorite; });
    N.toast(mosaic.favorite ? 'Mosaico adicionado aos favoritos.' : 'Mosaico removido dos favoritos.','success');
  };
  N.actions['op-mosaic-delete'] = el => {
    const mosaic = findMosaic(el.dataset.id);
    if (!mosaic) return;
    N.confirm({
      title:'Excluir mosaico',
      body:'O painel ' + mosaic.name + ' será removido da demonstração.',
      label:'Excluir',
      danger:true,
      onConfirm() {
        N.update(db => { db.mosaics = db.mosaics.filter(item => item.id !== mosaic.id); });
        N.go('/mosaicos');
        N.toast('Mosaico excluído da demonstração.','success');
      }
    });
  };

  N.register('/mapa',{title:'Mapa',section:'Operação',render:mapPage});
  N.register('/ao-vivo',{title:'Ao vivo',section:'Operação',render:livePage,mount:mountFeedPanel});
  N.register('/gravacoes',{title:'Gravações',section:'Operação',render:recordingsPage,mount:mountRecordings});
  N.register('/cameras',{title:'Câmeras',section:'Gestão',render:cameraList});
  N.register('/cameras/nova',{title:'Nova câmera',section:'Gestão',render:cameraForm});
  N.register('/cameras/:id',{title:'Detalhes da câmera',section:'Gestão',render:cameraDetail});
  N.register('/cameras/:id/editar',{title:'Editar câmera',section:'Gestão',render:cameraForm});
  N.register('/mosaicos',{title:'Mosaicos',section:'Operação',render:mosaicsPage});
  N.register('/mosaicos/novo',{title:'Novo mosaico',section:'Operação',render:mosaicForm,mount:mountMosaicForm});
  N.register('/mosaicos/:id',{title:'Detalhes do mosaico',section:'Operação',render:mosaicDetails,mount:mountFeedPanel});
  N.register('/mosaicos/:id/editar',{title:'Editar mosaico',section:'Operação',render:mosaicForm,mount:mountMosaicForm});
})(window.NV);

