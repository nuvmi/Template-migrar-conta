
(function(N){
  'use strict';
  const U=N.ui,e=N.e;
  const tabs=[
    {path:'/dashboard',label:'Início',icon:'home'},
    {path:'/cameras',label:'Câmeras',icon:'video'},
    {path:'/alertas',label:'Eventos',icon:'bell'},
    {path:'/gravacoes',label:'Gravações',icon:'film'},
    {path:'/mais',label:'Mais',icon:'grid'}
  ];
  function tabForPath(value){
    const path=String(value||'').split('?')[0];
    const within=root=>path===root||path.startsWith(root+'/');
    if(within('/dashboard'))return '/dashboard';
    if(['/cameras','/ao-vivo','/mapa','/mosaicos'].some(within))return '/cameras';
    if(['/alertas','/facial','/objetos','/prevencao-de-perdas','/ocr-lpr'].some(within))return '/alertas';
    if(within('/gravacoes'))return '/gravacoes';
    return '/mais';
  }
  function bottomNavigation(path){
    const active=tabForPath(path),open=N.state.data.events.filter(x=>x.status!=='resolved').length;
    return `<nav class="m-bottom-nav" aria-label="Navegação principal">${tabs.map(t=>`<a href="#${t.path}" class="m-bottom-item ${active===t.path?'is-active':''}" ${active===t.path?'aria-current="page"':''}><span class="m-tab-icon">${U.icon(t.icon,22)}${t.path==='/alertas'&&open?`<span class="m-tab-count" aria-label="${open} eventos em aberto">${open>99?'99+':open}</span>`:''}</span><span>${t.label}</span></a>`).join('')}</nav>`;
  }
  function shell(content,ctx){
    const profile=N.state.data.profile,initials=profile.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('');
    return `<div class="mobile-surface"><a href="#main" class="skip-link" data-action="focus-main">Pular para o conteúdo</a><header class="m-topbar"><a class="m-brand" href="#/dashboard" aria-label="NUVMI Vision, início">${U.logo()}</a><div class="m-top-actions"><button class="icon-button" data-action="open-search" aria-label="Pesquisar telas e câmeras">${U.icon('search',21)}</button><button class="icon-button" data-action="open-notifications" aria-label="Abrir notificações">${U.icon('bell',21)}${N.state.data.events.some(x=>x.status==='new')?'<span class="notification-dot"></span>':''}</button><a class="m-profile-link" href="#/perfil" aria-label="Meu perfil, ${e(profile.name)}"><span class="avatar">${e(initials)}</span></a></div></header><main class="m-content" id="main" tabindex="-1">${content}<footer class="m-footer"><span>NUVMI Vision Mobile</span><button data-action="open-help">Demonstração ${U.icon('info',13)}</button></footer></main>${bottomNavigation(ctx.path)}</div>`;
  }
  N.mobile={tabs,tabForPath,shell};

  const primary=new Set(['/dashboard','/cameras','/alertas','/gravacoes']);
  const descriptions={
    '/mapa':'Encontre suas câmeras','/ao-vivo':'Acompanhe uma câmera','/mosaicos':'Seus painéis de imagens',
    '/usuarios':'Equipe e permissões','/perimetros':'Áreas e regras de detecção','/facial':'Ocorrências e referências',
    '/objetos':'Pessoas, veículos e objetos','/prevencao-de-perdas':'Acompanhe ocorrências','/ocr-lpr':'Leituras de placas',
    '/machine-learning':'Modelos e avaliações','/ia-telefonica':'Assistente e chamadas','/armazenamento':'Capacidade e retenção',
    '/servidor':'Saúde da infraestrutura','/revendas':'Parceiros da plataforma','/empresas':'Organizações e unidades',
    '/email-seguranca':'Notificações e preferências'
  };
  N.register('/mais',{title:'Mais',section:'Projeto',render(){
    const profile=N.state.data.profile,initials=profile.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('');
    const row=(href,label,ico,description='')=>`<a class="m-menu-row" href="#${href}"><span class="m-menu-icon">${U.icon(ico,21)}</span><span class="m-menu-copy"><strong>${e(label)}</strong>${description?`<small>${e(description)}</small>`:''}</span>${U.icon('chevronRight',17)}</a>`;
    return U.header('Tudo em um lugar.','Acesse os recursos da sua operação.','','MAIS RECURSOS')+
      `<a class="m-account-card" href="#/perfil"><span class="avatar">${e(initials)}</span><span><strong>${e(profile.name)}</strong><small>${e(profile.company||'Minha conta')} · Administrador</small></span>${U.icon('chevronRight',18)}</a>`+
      N.nav.map(group=>{const items=group.items.filter(([href])=>!primary.has(href));return items.length?`<section class="m-menu-section"><h2>${e(group.label)}</h2><div class="m-menu-list">${items.map(([href,label,ico])=>row(href,label,ico,descriptions[href])).join('')}</div></section>`:'';}).join('')+
      `<section class="m-menu-section"><h2>Minha experiência</h2><div class="m-menu-list">${row('/preferencias','Preferências','sliders','Aparência da interface')}<button class="m-menu-row" data-action="toggle-theme"><span class="m-menu-icon">${U.icon(N.state.theme==='dark'?'sun':'moon',21)}</span><span class="m-menu-copy"><strong>${N.state.theme==='dark'?'Ativar tema claro':'Ativar tema escuro'}</strong><small>Personalize sua visualização</small></span><span class="m-theme-indicator" aria-hidden="true"></span></button>${row('/mapa-de-telas','Todas as telas','layout','Explore o projeto completo')}${row('/design-system','Sistema de design','grid','Cores, tipografia e componentes')}${row('/login','Tela de acesso','lock','Explorar o login demonstrativo')}<button class="m-menu-row" data-action="open-help"><span class="m-menu-icon">${U.icon('help',21)}</span><span class="m-menu-copy"><strong>Ajuda e projeto</strong><small>Sobre esta demonstração</small></span>${U.icon('chevronRight',17)}</button></div></section>`;
  }});
})(window.NV);

