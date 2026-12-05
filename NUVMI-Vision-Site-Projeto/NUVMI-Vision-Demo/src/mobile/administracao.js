
(function (N) {
  'use strict';

  const U = N.ui;
  const e = N.e;
  const number = new Intl.NumberFormat('pt-BR');
  const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  const roles = {
    admin: ['Administrador', 'Configura o ambiente, gerencia acessos e acompanha a operação.', 'shield'],
    operator: ['Operador', 'Monitora câmeras, verifica gravações e acompanha ocorrências.', 'activity'],
    viewer: ['Visualizador', 'Consulta as áreas de monitoramento disponíveis para seu perfil.', 'eye']
  };
  const statuses = {
    active: ['Ativo', 'success'], invited: ['Convite pendente', 'info'], disabled: ['Suspenso', 'neutral'],
    trial: ['Em avaliação', 'info'], inactive: ['Inativo', 'neutral'],
    completed: ['Concluída', 'success'], missed: ['Perdida', 'warning'], ongoing: ['Em andamento', 'info']
  };
  const entity = {
    users: {
      base: '/usuarios', create: 'novo', title: 'Usuários', singular: 'usuário', newTitle: 'Novo usuário',
      description: 'Gerencie as pessoas com acesso ao ambiente e acompanhe o status de cada conta.',
      icon: 'users', filters: ['active', 'invited', 'disabled'], initial: 'invited', paused: 'disabled',
      activeMetric: 'Contas ativas',
      fields: ['name', 'email', 'role', 'unit', 'status'],
      search: ['name', 'email', 'unit'], placeholder: 'Buscar por nome, e-mail ou unidade',
      table: ['Usuário', 'Perfil', 'Unidade', 'Status', 'Último acesso', ''],
      overview: 'Conta e acesso', context: 'Os perfis descrevem as permissões previstas para cada tipo de acesso neste ambiente.',
      formContext: 'O cadastro fica neste navegador. O status de convite pendente identifica um acesso ainda não ativado na demonstração.'
    },
    companies: {
      base: '/empresas', create: 'nova', title: 'Empresas', singular: 'empresa', newTitle: 'Nova empresa',
      description: 'Consulte as empresas cadastradas, seus contatos e o parque de câmeras atribuído a cada operação.',
      icon: 'building', filters: ['active', 'trial', 'inactive'], initial: 'trial', paused: 'inactive',
      activeMetric: 'Empresas ativas',
      fields: ['name', 'document', 'contact', 'email', 'city', 'cameras', 'status'],
      search: ['name', 'document', 'contact', 'city'], placeholder: 'Buscar empresa, documento ou cidade',
      table: ['Empresa', 'Contato', 'Cidade', 'Câmeras', 'Status', ''],
      overview: 'Cadastro da empresa', context: 'O total de câmeras é um dado cadastral deste ambiente de demonstração.',
      formContext: 'Use um documento fictício e um e-mail de exemplo para identificar a empresa no ambiente de demonstração.'
    },
    resellers: {
      base: '/revendas', create: 'nova', title: 'Revendas', singular: 'revenda', newTitle: 'Nova revenda',
      description: 'Acompanhe a rede de parceiros e consulte o contato cadastrado de cada revenda.',
      icon: 'route', filters: ['active', 'inactive'], initial: 'active', paused: 'inactive',
      activeMetric: 'Revendas ativas',
      fields: ['name', 'contact', 'email', 'city', 'companies', 'status'],
      search: ['name', 'contact', 'email', 'city'], placeholder: 'Buscar revenda, contato ou cidade',
      table: ['Revenda', 'Contato', 'Cidade', 'Empresas', 'Status', ''],
      overview: 'Cadastro da revenda', context: 'A carteira é apresentada como total cadastrado de empresas atendidas.',
      formContext: 'Cadastre o ponto de contato e o total de empresas atendidas por esta revenda.'
    }
  };

  function options(values, labels) {
    return values.map(value => ({ value, label: labels[value][0] }));
  }

  function badge(status) {
    return Object.hasOwn(statuses, status) ? U.badge(...statuses[status]) : U.badge('Indefinido');
  }

  function back(base, label) {
    return `<a class="back-link" href="#${e(base)}">${U.icon('chevronLeft', 16)}${e(label)}</a>`;
  }

  function missing(title, description, base, label) {
    return `<div class="ad-page">${back(base, label)}${U.card('', U.empty(title, description))}</div>`;
  }

  function info(text, tone = 'info') {
    const icon = tone === 'warning' ? 'alert' : 'info';
    return `<div class="callout callout-${tone} ad-callout">${U.icon(icon, 18)}<p>${e(text)}</p></div>`;
  }

  function initials(name) {
    return String(name || '').trim().split(/\s+/).slice(0, 2).map(word => word[0] || '').join('').toLocaleUpperCase('pt-BR');
  }

  function detailLink(base, id) {
    return `${base}/${encodeURIComponent(id)}`;
  }

  function linkedName(item, path, subtitle, icon) {
    const mark = icon ? U.icon(icon, 18) : e(initials(item.name));
    return `<a class="ad-linked-name" href="#${e(path)}">
      <span class="avatar avatar-sm ad-avatar" aria-hidden="true">${mark}</span>
      <span class="ad-name-text"><strong>${e(item.name)}</strong>${subtitle ? `<small>${e(subtitle)}</small>` : ''}</span>
    </a>`;
  }

  function rowAction(path, name) {
    return `<a class="btn btn-secondary ad-row-action" href="#${e(path)}" aria-label="Ver detalhes de ${e(name)}"><span>Ver detalhes</span>${U.icon('chevronRight', 17)}</a>`;
  }

  function filters(ctx, placeholder, validStatuses, queryLabel) {
    const selected = ctx.query.get('status') || '';
    const current = validStatuses.includes(selected) ? selected : '';
    return `<div class="ad-list-controls">
      <label class="search-field ad-search">${U.icon('search', 18)}<span class="ad-visually-hidden">${e(queryLabel)}</span>
        <input type="search" data-query="q" autocomplete="off" enterkeyhint="search" value="${e(ctx.query.get('q') || '')}" placeholder="${e(placeholder)}">
      </label>
      <details class="ad-disclosure ad-filter-options"${current ? ' open' : ''}>
        <summary><span>${U.icon('filter', 18)}<span>Filtros${current ? ` · ${e(statuses[current][0])}` : ''}</span></span>${U.icon('chevron', 18)}</summary>
        <label class="ad-filter"><span class="field-label">Status</span>
          <select data-query="status" class="field-control">
            <option value=""${current ? '' : ' selected'}>Todos os status</option>
            ${options(validStatuses, statuses).map(option => `<option value="${e(option.value)}"${current === option.value ? ' selected' : ''}>${e(option.label)}</option>`).join('')}
          </select>
        </label>
      </details>
    </div>`;
  }

  function subset(rows, ctx, fields, allowedStatuses) {
    const selected = ctx.query.get('status');
    const searched = N.core.filterRows(rows, ctx.query.get('q') || '', fields);
    return allowedStatuses.includes(selected) ? searched.filter(row => row.status === selected) : searched;
  }

  function countLabel(filtered, total) {
    return `<span class="ad-count" aria-live="polite">${number.format(filtered)} de ${number.format(total)} registros</span>`;
  }

  function statDisclosure(summary, body) {
    return `<details class="ad-disclosure ad-stat-disclosure">
      <summary><span>${U.icon('chart', 18)}<strong>${e(summary)}</strong></span>${U.icon('chevron', 18)}</summary>
      <div class="stats-grid ad-stats">${body}</div>
    </details>`;
  }

  function statLine(rows, spec) {
    const active = rows.filter(row => row.status === 'active').length;
    const middle = spec.filters[1];
    const third = spec.filters[2] || 'inactive';
    const count = status => number.format(rows.filter(row => row.status === status).length);
    const related = rows.reduce((total, row) => total + (Number(row.companies) || 0), 0);
    const thirdStat = spec.base === '/revendas'
      ? U.stat('Empresas na carteira', number.format(related), 'Total cadastrado nas revendas', 'building')
      : U.stat(spec.base === '/usuarios' ? 'Convites pendentes' : 'Em avaliação', count(middle), 'Aguardando ativação', 'clock', 'info');
    const fourthStat = spec.base === '/usuarios'
      ? U.stat('Contas suspensas', count(third), 'Acesso suspenso na demonstração', 'lock')
      : U.stat(spec.base === '/revendas' ? 'Revendas inativas' : 'Empresas inativas', count(third), '', 'pause');
    const totalLabel = rows.length === 1 ? spec.singular : spec.title.toLocaleLowerCase('pt-BR');
    const activeLabel = `ativ${spec.base === '/usuarios' ? 'o' : 'a'}${active === 1 ? '' : 's'}`;
    return statDisclosure(`${number.format(rows.length)} ${totalLabel} · ${number.format(active)} ${activeLabel}`, `
      ${U.stat('Total de registros', number.format(rows.length), '', spec.icon)}
      ${U.stat(spec.activeMetric, number.format(active), '', 'checkCircle', 'success')}
      ${thirdStat}${fourthStat}
    `);
  }

  function entityRow(collection, row, spec) {
    const href = detailLink(spec.base, row.id);
    const action = rowAction(href, row.name);
    const state = badge(row.status);
    if (collection === 'users') {
      return [linkedName(row, href, row.email), e((roles[row.role] || ['Indefinido'])[0]), e(row.unit || '—'), state, e(row.lastAccess || '—'), action];
    }
    const contact = `<span class="ad-list-text"><strong>${e(row.contact || '—')}</strong><small>${e(row.email || '')}</small></span>`;
    const amount = row[collection === 'companies' ? 'cameras' : 'companies'];
    return [linkedName(row, href, row.document, spec.icon), contact, e(row.city || '—'), number.format(Number(amount) || 0), state, action];
  }

  function listPage(collection, ctx) {
    const spec = entity[collection];
    const rows = N.state.data[collection];
    const found = subset(rows, ctx, spec.search, spec.filters);
    const profileLink = collection === 'users' ? U.button('Perfis de acesso', { href: '/usuarios/perfis', icon: 'shield', variant: 'secondary' }) : '';
    return `<div class="ad-page">
      ${U.header(spec.title, spec.description, `${U.button(spec.newTitle, { href: `${spec.base}/${spec.create}`, icon: 'plus', variant: 'primary' })}${profileLink}`)}
      ${statLine(rows, spec)}
      ${U.card(`Lista de ${spec.title.toLowerCase()}`, `
        ${filters(ctx, spec.placeholder, spec.filters, `Buscar ${spec.title.toLowerCase()}`)}
        ${U.table(spec.table, found.map(row => entityRow(collection, row, spec)), { className: 'ad-table', empty: 'Nenhum registro encontrado com estes filtros.' })}
      `, countLabel(found.length, rows.length), 'ad-table-card')}
    </div>`;
  }

  const label = {
    name: 'Nome', email: 'E-mail', role: 'Perfil de acesso', unit: 'Unidade', status: 'Status',
    document: 'Documento', contact: 'Responsável', city: 'Cidade', cameras: 'Câmeras cadastradas',
    companies: 'Empresas atendidas', lastAccess: 'Último acesso'
  };
  const requiredTextFields = new Set(['name', 'email', 'unit', 'document', 'contact']);

  function fieldFor(key, values, spec) {
    const config = {
      name: { required: true, attrs: 'maxlength="100"', placeholder: 'Nome completo' },
      email: { type: 'email', required: true, attrs: 'maxlength="254" inputmode="email" autocapitalize="none" spellcheck="false"', placeholder: 'contato@exemplo.test' },
      role: { options: options(Object.keys(roles), roles), required: true },
      unit: { required: true, attrs: 'maxlength="100"', placeholder: 'Unidade ou equipe' },
      status: { options: options(spec.filters, statuses), required: true },
      document: { required: true, attrs: 'maxlength="40"', placeholder: 'CNPJ ou identificador cadastral' },
      contact: { required: true, attrs: 'maxlength="100"', placeholder: 'Nome do responsável' },
      city: { attrs: 'maxlength="100"', placeholder: 'Cidade, UF' },
      cameras: { type: 'number', required: true, min: 0, max: 1000000, step: 1, attrs: 'inputmode="numeric"' },
      companies: { type: 'number', required: true, min: 0, max: 1000000, step: 1, attrs: 'inputmode="numeric"' }
    };
    return U.field(label[key], key, values[key] ?? '', config[key]);
  }

  function formActions(path, labelText) {
    return `<div class="form-actions ad-form-actions">
      ${U.button(labelText, { icon: 'save', type: 'submit', variant: 'primary' })}
      ${U.button('Cancelar', { href: path, variant: 'secondary' })}
    </div>`;
  }

  function formPage(collection, ctx, editing) {
    const spec = entity[collection];
    const db = N.state.data;
    const item = editing ? db[collection].find(row => row.id === ctx.params.id) : null;
    if (editing && !item) return missing('Cadastro não encontrado', 'Confira o endereço ou volte à lista para escolher outro cadastro.', spec.base, spec.title);
    const title = editing ? `Editar ${spec.singular}` : spec.newTitle;
    const cancel = editing ? detailLink(spec.base, item.id) : spec.base;
    const values = item || { status: spec.initial, role: 'viewer', cameras: 0, companies: 0 };
    const description = editing ? `Atualize as informações de ${item.name}.` : `Preencha os dados para criar o cadastro de ${spec.singular}.`;
    return `<div class="ad-page">
      ${back(cancel, editing ? 'Voltar ao cadastro' : spec.title)}
      ${U.header(title, description)}
      <div class="ad-split">
        ${U.card('Dados do cadastro', `<form data-form="ad-entity" data-collection="${e(collection)}" data-id="${e(item?.id || '')}">
          <div class="form-grid ad-form-grid">${spec.fields.map(key => fieldFor(key, values, spec)).join('')}</div>
          ${formActions(cancel, editing ? 'Salvar alterações' : 'Criar cadastro')}
        </form>`)}
        ${U.card('Ambiente de demonstração', `<div class="ad-aside-icon">${U.icon(spec.icon, 21)}</div><p class="ad-aside-copy">${e(spec.formContext)}</p>`, '', 'ad-aside')}
      </div>
    </div>`;
  }

  function detailData(item, spec, collection) {
    const fields = collection === 'users' ? [...spec.fields, 'lastAccess'] : spec.fields;
    return `<dl class="ad-facts">
      ${fields.map(key => {
        const raw = item[key];
        let value = e((raw ?? '') === '' ? '—' : raw);
        if (key === 'status') value = badge(raw);
        if (key === 'role') value = e((roles[raw] || ['Indefinido'])[0]);
        if (key === 'cameras' || key === 'companies') value = number.format(Number(raw) || 0);
        return `<div><dt>${e(label[key])}</dt><dd>${value}</dd></div>`;
      }).join('')}
    </dl>`;
  }

  function detailPage(collection, ctx) {
    const spec = entity[collection];
    const item = N.state.data[collection].find(row => row.id === ctx.params.id);
    if (!item) return missing('Cadastro não encontrado', 'Confira o endereço ou volte à lista para escolher outro cadastro.', spec.base, spec.title);
    const itemPath = detailLink(spec.base, item.id);
    const isPaused = item.status === spec.paused;
    const user = collection === 'users';
    const stateAction = isPaused ? (user ? 'Restaurar acesso' : 'Reativar cadastro') : (user ? 'Suspender acesso' : 'Desativar cadastro');
    const summary = user ? (roles[item.role] || ['Perfil indefinido'])[0] : (item.city || spec.overview);
    return `<div class="ad-page">
      ${back(spec.base, spec.title)}
      ${U.header(item.name, summary, U.button('Editar cadastro', { href: `${itemPath}/editar`, icon: 'edit', variant: 'primary' }))}
      <div class="ad-split">
        ${U.card(spec.overview, detailData(item, spec, collection))}
        ${U.card(user ? 'Acesso ao ambiente' : 'Situação cadastral', `
          <div class="ad-aside-icon">${U.icon(user ? 'shield' : spec.icon, 21)}</div>
          <p class="ad-aside-copy">${e(spec.context)}</p>
          ${user ? U.button('Consultar perfis', { href: '/usuarios/perfis', icon: 'users', variant: 'secondary' }) : ''}
          ${U.button(stateAction, { action: 'ad-state', variant: isPaused ? 'secondary' : 'danger', icon: isPaused ? 'checkCircle' : 'pause', attrs: `data-collection="${e(collection)}" data-id="${e(item.id)}"` })}
        `, '', 'ad-aside')}
      </div>
    </div>`;
  }

  function validation(message, form, field) {
    N.toast(message, 'warning');
    form?.elements?.[field]?.focus?.();
  }

  function notifySaved(message) {
    if (!N.storageWarning) N.toast(message, 'success');
  }

  N.forms['ad-entity'] = (values, form) => {
    const collection = form.dataset.collection;
    const spec = entity[collection];
    if (!spec) return;
    const id = form.dataset.id;
    const rows = N.state.data[collection];
    const previous = rows.find(row => row.id === id);
    if (id && !previous) return validation('Este cadastro já não está disponível.', form, 'name');
    const draft = {};
    for (const key of spec.fields) {
      const value = String(values[key] ?? '').trim();
      if (requiredTextFields.has(key) && !value) return validation(`Preencha o campo ${label[key].toLowerCase()}.`, form, key);
      if (key === 'cameras' || key === 'companies') {
        const amount = Number(value);
        if (!value || !Number.isInteger(amount) || amount < 0 || amount > 1000000) return validation('Informe um total inteiro entre 0 e 1.000.000.', form, key);
        draft[key] = amount;
      } else {
        draft[key] = value;
      }
    }
    if (!N.core.validateEmail(draft.email)) return validation('Informe um e-mail válido.', form, 'email');
    if (!spec.filters.includes(draft.status)) return validation('Selecione um status válido.', form, 'status');
    if (collection === 'users' && !Object.hasOwn(roles, draft.role)) return validation('Selecione um perfil de acesso.', form, 'role');
    if (collection === 'users' && rows.some(row => row.id !== id && String(row.email || '').toLowerCase() === draft.email.toLowerCase())) {
      return validation('Já existe um usuário com este e-mail.', form, 'email');
    }
    if (collection === 'companies') {
      const normalizeDocument = value => String(value || '').replace(/[.\s/-]/g, '').toLowerCase();
      const normalized = normalizeDocument(draft.document);
      if (!normalized) return validation('Informe um identificador válido.', form, 'document');
      if (rows.some(row => row.id !== id && normalizeDocument(row.document) === normalized)) return validation('Já existe uma empresa com este documento.', form, 'document');
    }
    const nextId = id || N.id({ users: 'usr', companies: 'emp', resellers: 'rev' }[collection]);
    N.update(db => {
      if (previous) {
        if (previous.status !== draft.status) delete previous.previousStatus;
        Object.assign(previous, draft);
      } else {
        db[collection].push({ ...draft, id: nextId, ...(collection === 'users' ? { lastAccess: '' } : {}) });
      }
    });
    N.go(detailLink(spec.base, nextId));
    notifySaved(id ? 'Alterações salvas neste navegador.' : 'Cadastro criado na demonstração.');
  };

  N.actions['ad-state'] = el => {
    const { collection, id } = el.dataset;
    const spec = entity[collection];
    if (!spec) return;
    const row = N.state.data[collection].find(item => item.id === id);
    if (!row) return;
    const restore = row.status === spec.paused;
    const user = collection === 'users';
    const action = restore ? (user ? 'Restaurar acesso' : 'Reativar cadastro') : (user ? 'Suspender acesso' : 'Desativar cadastro');
    N.confirm({
      title: `${action}?`,
      body: `O status de ${row.name} será alterado neste navegador.`,
      label: action,
      danger: !restore,
      onConfirm() {
        N.update(db => {
          const record = db[collection].find(item => item.id === id);
          if (!record) return;
          if (restore) {
            record.status = spec.filters.includes(record.previousStatus) && record.previousStatus !== spec.paused ? record.previousStatus : 'active';
            delete record.previousStatus;
          } else {
            record.previousStatus = record.status;
            record.status = spec.paused;
          }
        });
        notifySaved('Status atualizado na demonstração.');
      }
    });
  };

  function accessProfiles() {
    const rows = N.state.data.users;
    const labels = ['Permissão', ...Object.values(roles).map(role => role[0])];
    const definitions = [
      ['Consultar painel e câmeras', true, true, true],
      ['Consultar gravações', true, true, true],
      ['Tratar alertas e ocorrências', true, true, false],
      ['Configurar câmeras e analíticos', true, false, false],
      ['Gerenciar usuários, empresas e revendas', true, false, false],
      ['Configurar serviços e infraestrutura', true, false, false]
    ];
    const permissions = definitions.map(([title, ...flags]) => [e(title), ...flags.map(allowed => allowed
      ? `<span class="ad-permission-value ad-allowed">${U.icon('check', 16)}<span>Permitido</span></span>`
      : '<span class="ad-permission-value ad-permission-denied">Sem permissão</span>')]);
    return `<div class="ad-page">
      ${back('/usuarios', 'Usuários')}
      ${U.header('Perfis de acesso', 'Consulte as atribuições de cada perfil e a quantidade de pessoas vinculadas.')}
      <div class="grid-3 ad-role-grid">
        ${Object.entries(roles).map(([key, role]) => U.card(role[0], `
          <div class="ad-role-icon">${U.icon(role[2], 23)}</div>
          <p>${e(role[1])}</p>
          <span class="ad-role-count">${number.format(rows.filter(row => row.role === key).length)} <span>contas vinculadas</span></span>
        `, '', 'ad-role-card')).join('')}
      </div>
      ${U.card('Matriz de permissões', U.table(labels, permissions, { className: 'ad-permissions' }))}
      ${info('A matriz descreve as permissões previstas. Os perfis e as restrições deste protótipo são demonstrativos.')}
    </div>`;
  }

  for (const collection of Object.keys(entity)) {
    const spec = entity[collection];
    const section = collection === 'users' ? 'Gestão' : 'Administração';
    N.register(spec.base, { title: spec.title, section, render: ctx => listPage(collection, ctx) });
    N.register(`${spec.base}/${spec.create}`, { title: spec.newTitle, section, render: ctx => formPage(collection, ctx, false) });
    if (collection === 'users') N.register('/usuarios/perfis', { title: 'Perfis de acesso', section, render: accessProfiles });
    N.register(`${spec.base}/:id/editar`, { title: `Editar ${spec.singular}`, section, render: ctx => formPage(collection, ctx, true) });
    N.register(`${spec.base}/:id`, { title: `Detalhes de ${spec.singular}`, section, render: ctx => detailPage(collection, ctx) });
  }

  function switchField(name, title, description, checked) {
    return `<label class="ad-setting-switch">
      <span><strong>${e(title)}</strong><small>${e(description)}</small></span>
      <input type="checkbox" name="${e(name)}" value="on"${checked ? ' checked' : ''}>
    </label>`;
  }

  function phoneOverview(ctx) {
    const db = N.state.data;
    const recent = subset(db.calls, ctx, ['contact', 'number', 'summary'], ['completed', 'missed', 'ongoing']);
    const completed = db.calls.filter(call => call.status === 'completed').length;
    const missed = db.calls.filter(call => call.status === 'missed').length;
    const displayAgent = db.settings.phoneAgent || 'Aurora';
    const rows = recent.map(call => {
      const path = detailLink('/ia-telefonica/chamadas', call.id);
      const review = call.reviewed ? `<span class="ad-reviewed">${U.icon('check', 14)} Revisada</span>` : '';
      return [
        linkedName({ name: call.contact }, path, call.number, 'phone'),
        e(call.time || '—'), e(call.duration || '—'), `<span class="ad-call-status">${badge(call.status)}${review}</span>`, rowAction(path, call.contact)
      ];
    });
    return `<div class="ad-page">
      ${U.header('IA telefônica', 'Consulte o histórico de atendimento e ajuste o cenário da assistente virtual.', U.button('Configurar assistente', { href: '/ia-telefonica/configuracao', icon: 'settings', variant: 'primary' }))}
      <div class="ad-service-banner">
        <span class="ad-service-icon">${U.icon('phone', 23)}</span>
        <div><small>Assistente virtual · Simulação</small><strong>${e(displayAgent)}</strong><p>${db.settings.phoneGreeting ? `<span class="ad-visually-hidden">Saudação</span>“${e(db.settings.phoneGreeting)}”` : 'Chamadas fictícias e configuração local.'}</p></div>
        ${U.badge(db.settings.phoneEnabled ? 'Cenário habilitado' : 'Cenário desabilitado', db.settings.phoneEnabled ? 'success' : 'neutral')}
      </div>
      ${statDisclosure(`${number.format(db.calls.length)} ${db.calls.length === 1 ? 'chamada' : 'chamadas'} · ${number.format(missed)} ${missed === 1 ? 'perdida' : 'perdidas'}`, `
        ${U.stat('Chamadas registradas', number.format(db.calls.length), 'Histórico da demonstração', 'phone')}
        ${U.stat('Concluídas', number.format(completed), '', 'checkCircle', 'success')}
        ${U.stat('Perdidas', number.format(missed), '', 'alert', 'warning')}
      `)}
      ${U.card('Histórico de chamadas', `
        ${filters(ctx, 'Buscar contato, número ou resumo', ['completed', 'missed', 'ongoing'], 'Buscar chamadas')}
        ${U.table(['Contato', 'Horário', 'Duração', 'Status', ''], rows, { className: 'ad-table', empty: 'Nenhuma chamada encontrada com estes filtros.' })}
      `, countLabel(recent.length, db.calls.length), 'ad-table-card')}
    </div>`;
  }

  function phoneConfig() {
    const settings = N.state.data.settings;
    return `<div class="ad-page">
      ${back('/ia-telefonica', 'IA telefônica')}
      ${U.header('Configuração da assistente', 'Defina o nome e a saudação usados no cenário de demonstração.')}
      <div class="ad-split">
        ${U.card('Atendimento', `<form data-form="ad-phone">
          ${switchField('phoneEnabled', 'Habilitar cenário de atendimento', 'Controla a indicação de disponibilidade no painel da simulação.', settings.phoneEnabled)}
          <div class="form-grid ad-form-grid">
            ${U.field('Nome da assistente', 'phoneAgent', settings.phoneAgent, { required: true, attrs: 'maxlength="60"', full: true })}
            ${U.field('Mensagem de saudação', 'phoneGreeting', settings.phoneGreeting || '', { type: 'textarea', placeholder: 'Olá! Como posso ajudar?', help: 'Roteiro local do cenário de atendimento.', attrs: 'maxlength="500"', full: true })}
          </div>
          ${formActions('/ia-telefonica', 'Salvar configuração')}
        </form>`)}
        ${U.card('Telefonia demonstrativa', `<div class="ad-aside-icon">${U.icon('mic', 21)}</div><p class="ad-aside-copy">A configuração fica neste navegador. O histórico usa chamadas fictícias e o cenário é exibido sem conexão telefônica.</p>`, '', 'ad-aside')}
      </div>
    </div>`;
  }

  N.forms['ad-phone'] = (values, form) => {
    const phoneAgent = String(values.phoneAgent || '').trim();
    if (!phoneAgent) return validation('Informe o nome da assistente.', form, 'phoneAgent');
    N.update(db => {
      db.settings.phoneAgent = phoneAgent;
      db.settings.phoneEnabled = values.phoneEnabled === 'on';
      db.settings.phoneGreeting = String(values.phoneGreeting || '').trim();
    });
    N.go('/ia-telefonica');
    notifySaved('Configuração da assistente salva na demonstração.');
  };

  function callPage(ctx) {
    const call = N.state.data.calls.find(item => item.id === ctx.params.id);
    if (!call) return missing('Chamada não encontrada', 'Volte ao histórico para consultar outra chamada.', '/ia-telefonica', 'IA telefônica');
    const action = U.button(call.reviewed ? 'Remover revisão' : 'Marcar como revisada', {
      action: 'ad-review-call', icon: call.reviewed ? 'refresh' : 'check', variant: call.reviewed ? 'secondary' : 'primary', attrs: `data-id="${e(call.id)}"`
    });
    return `<div class="ad-page">
      ${back('/ia-telefonica', 'Histórico de chamadas')}
      ${U.header(call.contact || 'Detalhes da chamada', 'Registro do cenário de atendimento telefônico.', action)}
      <div class="ad-split">
        ${U.card('Resumo da chamada', `<div class="ad-summary">
          <span class="ad-aside-icon">${U.icon('phone', 21)}</span>
          <p>${e(call.summary || 'Ainda não há um resumo para esta chamada.')}</p>
        </div>`, call.reviewed ? U.badge('Revisada', 'success') : U.badge('Revisão pendente'))}
        ${U.card('Dados da chamada', `<dl class="ad-facts ad-facts-single">
          <div><dt>Número</dt><dd class="mono">${e(call.number || '—')}</dd></div>
          <div><dt>Horário</dt><dd>${e(call.time || '—')}</dd></div>
          <div><dt>Duração</dt><dd>${e(call.duration || '—')}</dd></div>
          <div><dt>Status</dt><dd>${badge(call.status)}</dd></div>
        </dl>`)}
      </div>
    </div>`;
  }

  N.actions['ad-review-call'] = el => {
    const call = N.state.data.calls.find(item => item.id === el.dataset.id);
    if (!call) return;
    N.update(() => { call.reviewed = !call.reviewed; });
    notifySaved(call.reviewed ? 'Chamada marcada como revisada.' : 'Marcação de revisão removida.');
  };

  N.register('/ia-telefonica', { title: 'IA telefônica', section: 'IA Telefônica', render: phoneOverview });
  N.register('/ia-telefonica/configuracao', { title: 'Configuração da assistente', section: 'IA Telefônica', render: phoneConfig });
  N.register('/ia-telefonica/chamadas/:id', { title: 'Detalhes da chamada', section: 'IA Telefônica', render: callPage });

  const storageTotal = 8000;
  const storageClasses = [
    { name: 'Gravações', size: 4800, tone: 'recordings' },
    { name: 'Índices de eventos', size: 760, tone: 'events' },
    { name: 'Reserva do sistema', size: 600, tone: 'reserved' }
  ];
  const storageVolumes = [
    { name: 'Gravações principais', label: 'Volume A', used: 4160, total: 5000 },
    { name: 'Arquivo e serviços', label: 'Volume B', used: 2000, total: 3000 }
  ];

  function terabytes(gigabytes) {
    return `${decimal.format(gigabytes / 1000)} TB`;
  }

  function storagePage() {
    const { settings } = N.state.data;
    const storageThreshold = integerWithin(settings.storageThreshold, 1, 100) ? Number(settings.storageThreshold) : 80;
    const retention = integerWithin(settings.retention, 1, 365) ? Number(settings.retention) : 30;
    const used = storageClasses.reduce((sum, item) => sum + item.size, 0);
    const free = storageTotal - used;
    const percentage = Math.round(used / storageTotal * 100);
    const reachedThreshold = percentage >= storageThreshold;
    const status = reachedThreshold ? U.badge('Limite atingido', 'warning') : U.badge('Dentro do limite', 'success');
    const segments = [...storageClasses, { name: 'Disponível', size: free, tone: 'free' }];
    return `<div class="ad-page">
      ${U.header('Armazenamento', 'Acompanhe a capacidade da amostra e ajuste os parâmetros de retenção e aviso.', U.button('Status do servidor', { href: '/servidor', icon: 'server', variant: 'secondary' }))}
      <div class="ad-split ad-storage-layout">
        ${U.card('Capacidade em uso', `
          <div class="ad-capacity-value"><strong>${percentage}%</strong><span>${terabytes(used)} usados de ${terabytes(storageTotal)}</span></div>
          <div class="ad-storage-bar" aria-hidden="true">
            ${segments.map(segment => `<span class="ad-segment-${segment.tone}" style="--ad-share:${segment.size / storageTotal * 100}%"></span>`).join('')}
            <span class="ad-storage-marker" style="--ad-threshold:${storageThreshold}%"></span>
          </div>
          <div class="ad-storage-scale"><span>0 TB</span><span>Limite de aviso em ${storageThreshold}%</span><span>${terabytes(storageTotal)}</span></div>
          <dl class="ad-storage-legend">${segments.map(segment => `<div><dt><span class="ad-dot ad-segment-${segment.tone}"></span>${e(segment.name)}</dt><dd>${terabytes(segment.size)}</dd></div>`).join('')}</dl>
        `, status)}
        ${U.card('Política de armazenamento', `<form data-form="ad-storage">
          <div class="form-grid ad-form-grid">
            ${U.field('Retenção padrão em dias', 'retention', retention, { type: 'number', required: true, min: 1, max: 365, step: 1, full: true, attrs: 'inputmode="numeric"' })}
            ${U.field('Limite de aviso em %', 'storageThreshold', storageThreshold, { type: 'number', required: true, min: 1, max: 100, step: 1, full: true, attrs: 'inputmode="numeric"' })}
          </div>
          <div class="form-actions ad-form-actions">${U.button('Salvar política', { icon: 'save', type: 'submit', variant: 'primary' })}</div>
        </form>`, '', 'ad-storage-settings')}
      </div>
      ${reachedThreshold ? info(`A ocupação desta amostra atingiu o limite de ${storageThreshold}% definido para o aviso.`, 'warning') : ''}
      ${U.card('Volumes de armazenamento', U.table(['Volume', 'Ocupação', 'Usado', 'Capacidade'], storageVolumes.map(volume => {
        const usage = Math.round(volume.used / volume.total * 100);
        return [
          `<span class="ad-list-text"><strong>${e(volume.name)}</strong><small>${e(volume.label)}</small></span>`,
          `<div class="ad-meter-cell"><progress value="${usage}" max="100" aria-label="Ocupação de ${e(volume.name)}"></progress><span>${usage}%</span></div>`,
          terabytes(volume.used), terabytes(volume.total)
        ];
      }), { className: 'ad-volumes-table' }), U.badge('Amostra local', 'neutral'))}
      ${info('A capacidade representa uma amostra fixa. A retenção salva é a política padrão da demonstração.')}
    </div>`;
  }

  function integerWithin(value, min, max) {
    const converted = Number(value);
    return String(value ?? '').trim() && Number.isInteger(converted) && converted >= min && converted <= max;
  }

  N.forms['ad-storage'] = (values, form) => {
    if (!integerWithin(values.retention, 1, 365)) return validation('Informe uma retenção entre 1 e 365 dias.', form, 'retention');
    if (!integerWithin(values.storageThreshold, 1, 100)) return validation('Informe um limite inteiro entre 1 e 100%.', form, 'storageThreshold');
    N.update(db => {
      db.settings.retention = Number(values.retention);
      db.settings.storageThreshold = Number(values.storageThreshold);
    });
    notifySaved('Política salva na demonstração.');
  };

  const serverSamples = [
    { time: '10:40', cpu: [21, 22, 27, 30, 24, 29, 26, 28, 32, 28, 31], memory: [53, 54, 53, 56, 56, 54, 57, 56, 56, 57, 58], disk: [18, 20, 16, 22, 25, 24, 21, 19, 24, 22, 24], warning: '' },
    { time: '10:45', cpu: [31, 30, 28, 26, 30, 32, 29, 28, 33, 35, 34], memory: [58, 57, 58, 59, 60, 58, 61, 62, 60, 60, 61], disk: [24, 25, 34, 29, 31, 28, 45, 51, 57, 55, 53], warning: 'index' },
    { time: '10:50', cpu: [34, 31, 33, 27, 32, 34, 37, 36, 33, 32, 33], memory: [61, 60, 60, 59, 58, 60, 60, 61, 60, 60, 60], disk: [53, 50, 52, 47, 41, 34, 32, 29, 25, 27, 28], warning: '' }
  ];
  const services = [
    { id: 'portal', name: 'Painel de operação', icon: 'layout', description: 'Interface e serviços do aplicativo' },
    { id: 'recording', name: 'Processamento de gravações', icon: 'film', description: 'Processamento e disponibilidade de arquivos' },
    { id: 'events', name: 'Fila de eventos', icon: 'bell', description: 'Recepção de ocorrências analíticas' },
    { id: 'index', name: 'Indexação de eventos', icon: 'folder', description: 'Índices para pesquisa e recuperação' }
  ];

  function serverMetric(labelText, points, icon, tone) {
    const lastValue = points[points.length - 1];
    return `<div class="ad-server-metric">
      <div class="ad-metric-heading">${U.icon(icon, 17)}<span>${e(labelText)}</span></div>
      <strong>${lastValue}%</strong>
      <div aria-hidden="true">${U.sparkline(points, { color: tone, height: 60 })}</div>
      <span class="ad-metric-range">${Math.min(...points)}–${Math.max(...points)}% no intervalo</span>
    </div>`;
  }

  function serverPage(ctx) {
    const requested = Number(ctx.query.get('amostra'));
    const position = Number.isInteger(requested) && requested >= 0 && requested < serverSamples.length ? requested : 0;
    const sample = serverSamples[position];
    const bannerStatus = sample.warning ? U.badge('Um serviço em atenção', 'warning') : U.badge('Serviços operacionais', 'success');
    return `<div class="ad-page">
      ${U.header('Status do servidor', 'Consulte os indicadores e a disponibilidade dos serviços em uma série de amostras.',
        U.button('Próxima amostra', { action: 'ad-next-server-sample', icon: 'refresh', attrs: `data-sample="${position}"`, variant: 'secondary' }))}
      <div class="ad-service-banner">
        <span class="ad-service-icon">${U.icon('server', 23)}</span>
        <div><small>Monitoramento demonstrativo</small><strong>Servidor de operação</strong><p>Amostra ${position + 1} de ${serverSamples.length} · 01/12/2026 às ${sample.time} (São Paulo)</p></div>
        ${bannerStatus}
      </div>
      ${U.card('Indicadores de utilização', `<div class="ad-server-metrics">
        ${serverMetric('CPU', sample.cpu, 'activity', 'var(--primary)')}
        ${serverMetric('Memória', sample.memory, 'box', 'var(--blue)')}
        ${serverMetric('Atividade de disco', sample.disk, 'harddrive', 'var(--warning)')}
      </div>`, U.badge('Amostra histórica', 'neutral'), 'ad-server-card')}
      ${U.card('Disponibilidade dos serviços', `<div class="ad-service-list">
        ${services.map(service => {
          const warning = sample.warning === service.id;
          return `<div class="ad-service-row"><span class="ad-service-row-icon">${U.icon(service.icon, 16)}</span>
            <div><strong>${e(service.name)}</strong><small>${e(warning ? 'Tempo de processamento acima da referência.' : service.description)}</small></div>
            ${U.badge(warning ? 'Em atenção' : 'Operacional', warning ? 'warning' : 'success')}
          </div>`;
        }).join('')}
      </div>`, U.button('Ver armazenamento', { href: '/armazenamento', variant: 'ghost', icon: 'harddrive' }))}
      ${info('As amostras são locais e apresentam horários fixos. O botão Próxima amostra percorre a série de demonstração.')}
    </div>`;
  }

  N.actions['ad-next-server-sample'] = el => {
    const current = Number(el.dataset.sample) || 0;
    N.setQuery({ amostra: String((current + 1) % serverSamples.length) });
  };

  function emailSecurity() {
    const settings = N.state.data.settings;
    return `<div class="ad-page">
      ${U.header('E-mail e segurança', 'Ajuste as configurações de avisos e a política de acesso do ambiente de demonstração.')}
      <div class="grid-2 ad-settings-grid">
        ${U.card('Notificações por e-mail', `<form data-form="ad-email">
          ${switchField('notifications', 'Habilitar avisos por e-mail', 'Define a preferência de notificações no cenário.', settings.notifications)}
          <div class="form-grid ad-form-grid">
            ${U.field('E-mail de destino', 'email', settings.email, { type: 'email', required: true, placeholder: 'operacao@exemplo.test', attrs: 'maxlength="254" inputmode="email" autocapitalize="none" spellcheck="false"', full: true })}
            ${U.field('Servidor SMTP', 'smtpHost', settings.smtpHost, { placeholder: 'smtp.exemplo.test', attrs: 'maxlength="253" autocapitalize="none" spellcheck="false"' })}
            ${U.field('Porta SMTP', 'smtpPort', settings.smtpPort, { type: 'number', required: true, min: 1, max: 65535, step: 1, attrs: 'inputmode="numeric"' })}
          </div>
          <div class="form-actions ad-form-actions">${U.button('Salvar notificações', { icon: 'save', type: 'submit', variant: 'primary' })}</div>
        </form>`, U.icon('mail', 19), 'ad-settings-card')}
        ${U.card('Política de segurança', `<form data-form="ad-security">
          ${switchField('twoFactor', 'Exigir verificação em duas etapas', 'Registra a preferência de política no cenário.', settings.twoFactor)}
          <dl class="ad-facts ad-facts-single"><div><dt>Política na demonstração</dt><dd>${U.badge(settings.twoFactor ? 'Duas etapas exigidas' : 'Duas etapas opcionais', settings.twoFactor ? 'info' : 'neutral')}</dd></div></dl>
          <div class="form-actions ad-form-actions">${U.button('Salvar política', { icon: 'save', type: 'submit', variant: 'primary' })}</div>
        </form>`, U.icon('lock', 19), 'ad-settings-card')}
      </div>
      ${info('Use endereços de exemplo. O painel registra os parâmetros de e-mail e de verificação em duas etapas para simulação.')}
    </div>`;
  }

  N.forms['ad-email'] = (values, form) => {
    const email = String(values.email || '').trim();
    const smtpHost = String(values.smtpHost || '').trim();
    if (!N.core.validateEmail(email)) return validation('Informe um e-mail de destino válido.', form, 'email');
    if (smtpHost && !/^[a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]*[a-z\d])?)*\.?$/i.test(smtpHost)) {
      return validation('Informe apenas o nome do servidor SMTP, como smtp.exemplo.test.', form, 'smtpHost');
    }
    if (!integerWithin(values.smtpPort, 1, 65535)) return validation('Informe uma porta inteira entre 1 e 65.535.', form, 'smtpPort');
    N.update(db => {
      db.settings.notifications = values.notifications === 'on';
      db.settings.email = email;
      db.settings.smtpHost = smtpHost;
      db.settings.smtpPort = String(Number(values.smtpPort));
    });
    notifySaved('Preferências de e-mail salvas na demonstração.');
  };

  N.forms['ad-security'] = values => {
    N.update(db => { db.settings.twoFactor = values.twoFactor === 'on'; });
    notifySaved('Política salva na demonstração.');
  };

  function profilePage() {
    const profile = N.state.data.profile;
    const role = roles[N.state.role]?.[0] || 'Conta de demonstração';
    return `<div class="ad-page">
      ${U.header('Meu perfil', 'Atualize seu cartão de identificação no ambiente de demonstração.')}
      <div class="ad-service-banner ad-profile-banner">
        <span class="ad-service-icon ad-profile-initials" aria-hidden="true">${e(initials(profile.name))}</span>
        <div><small>${e(profile.company || 'CONTA DEMONSTRATIVA')}</small><strong>${e(profile.name)}</strong><p>${e(profile.email)}</p></div>
        ${U.badge(role, 'info')}
      </div>
      <div class="ad-split">
        ${U.card('Dados pessoais', `<form data-form="ad-profile">
          <div class="form-grid ad-form-grid">
            ${U.field('Nome completo', 'name', profile.name, { required: true, attrs: 'maxlength="100" autocomplete="name"' })}
            ${U.field('E-mail', 'email', profile.email, { type: 'email', required: true, attrs: 'maxlength="254" autocomplete="email" inputmode="email" autocapitalize="none" spellcheck="false"' })}
            ${U.field('Empresa', 'company', profile.company, { attrs: 'maxlength="100" autocomplete="organization"' })}
            ${U.field('Telefone', 'phone', profile.phone, { type: 'tel', attrs: 'maxlength="40" autocomplete="tel"', placeholder: '(00) 00000-0000' })}
          </div>
          <div class="form-actions ad-form-actions">${U.button('Salvar perfil', { icon: 'save', type: 'submit', variant: 'primary' })}</div>
        </form>`)}
        ${U.card('Aparência da interface', `<div class="ad-aside-icon">${U.icon('sliders', 21)}</div><p class="ad-aside-copy">Escolha o tema usado ao navegar pelo NUVMI Vision neste navegador.</p>${U.button('Ver preferências', { href: '/preferencias', icon: 'chevronRight', variant: 'secondary' })}`, '', 'ad-aside')}
      </div>
    </div>`;
  }

  N.forms['ad-profile'] = (values, form) => {
    const name = String(values.name || '').trim();
    const email = String(values.email || '').trim();
    if (!name) return validation('Informe seu nome.', form, 'name');
    if (!N.core.validateEmail(email)) return validation('Informe um e-mail válido.', form, 'email');
    N.update(db => {
      Object.assign(db.profile, { name, email, company: String(values.company || '').trim(), phone: String(values.phone || '').trim() });
    });
    notifySaved('Perfil salvo neste navegador.');
  };

  function themeOption(theme, name, icon, current) {
    return `<label class="ad-theme-option">
      <input type="radio" name="theme" value="${theme}"${current === theme ? ' checked' : ''}>
      <span class="ad-theme-sample ad-theme-${theme}" aria-hidden="true"><span></span><span><i></i><i></i><i></i><i></i></span></span>
      <span class="ad-theme-label">${U.icon(icon, 19)}<strong>${e(name)}</strong><span class="ad-theme-selected" aria-hidden="true">${U.icon('checkCircle', 17)}</span></span>
    </label>`;
  }

  function preferences() {
    const current = N.state.theme === 'dark' ? 'dark' : 'light';
    return `<div class="ad-page">
      ${back('/perfil', 'Meu perfil')}
      ${U.header('Preferências', 'Personalize a aparência do NUVMI Vision neste navegador.')}
      ${U.card('Tema da interface', `<form data-form="ad-theme">
        <fieldset class="ad-theme-fieldset"><legend>Escolha um tema</legend><div class="ad-theme-options">
          ${themeOption('light', 'Claro', 'sun', current)}
          ${themeOption('dark', 'Escuro', 'moon', current)}
        </div></fieldset>
        <div class="form-actions ad-form-actions">${U.button('Aplicar tema', { icon: 'check', type: 'submit', variant: 'primary' })}</div>
      </form>`, U.badge(current === 'dark' ? 'Tema escuro ativo' : 'Tema claro ativo', 'info'), 'ad-preferences-card')}
    </div>`;
  }

  N.forms['ad-theme'] = values => {
    if (values.theme !== 'dark' && values.theme !== 'light') return;
    N.setTheme(values.theme);
    notifySaved('Tema aplicado neste navegador.');
  };

  N.register('/armazenamento', { title: 'Armazenamento', section: 'Infraestrutura', render: storagePage });
  N.register('/servidor', { title: 'Status do servidor', section: 'Infraestrutura', render: serverPage });
  N.register('/email-seguranca', { title: 'E-mail e segurança', section: 'Administração', render: emailSecurity });
  N.register('/perfil', { title: 'Meu perfil', section: 'Administração', render: profilePage });
  N.register('/preferencias', { title: 'Preferências', section: 'Administração', render: preferences });
})(window.NV);

