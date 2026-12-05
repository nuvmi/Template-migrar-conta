
(function(N) {
  'use strict';
  N.e=N.core.escapeHTML;
  N.pages=[]; N.actions={}; N.forms={};
  N.register=(path,page)=>N.pages.push({path,...page});
  N.id=prefix=>prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
  const cameras=[
    ['cam-01','Portaria · Entrada','Residencial Aurora','Acesso principal','online',0],
    ['cam-02','Garagem · Bloco A','Residencial Aurora','Pavimento térreo','online',1],
    ['cam-03','Recepção · Torre 1','Centro Empresarial','Hall de entrada','online',2],
    ['cam-04','Alameda · Jardim','Parque das Oliveiras','Área externa','online',3],
    ['cam-05','Portaria · Saída','Residencial Aurora','Acesso de veículos','online',0],
    ['cam-06','Garagem · Bloco B','Residencial Aurora','Subsolo 1','online',1],
    ['cam-07','Recepção · Torre 2','Centro Empresarial','Acesso de visitantes','online',2],
    ['cam-08','Jardim · Caminho sul','Parque das Oliveiras','Área de convivência','online',3],
    ['cam-09','Acesso · Serviço','Centro Empresarial','Entrada lateral','online',0],
    ['cam-10','Garagem · Visitantes','Centro Empresarial','Subsolo 2','online',1],
    ['cam-11','Portão · Fundos','Parque das Oliveiras','Perímetro externo','offline',3],
    ['cam-12','Hall · Elevadores','Residencial Aurora','Bloco C','error',2]
  ].map((c,i)=>({id:c[0],name:c[1],unit:c[2],location:c[3],status:c[4],scene:c[5],ip:'192.0.2.'+(10+i),model:i%2?'Hikvision · Demo':'Intelbras · Demo',resolution:'1920 × 1080',retention:30,recording:c[4]==='online',lat:-16.68+(i%4)*0.007,lng:-49.27+Math.floor(i/4)*0.009}));
  const events=[
    {id:'evt-001',type:'person',title:'Pessoa em área restrita',cameraId:'cam-04',time:'15:42',date:'2026-12-01',confidence:97,severity:'critical',status:'new',description:'Movimento identificado no perímetro Jardim lateral, fora do horário configurado. Evento fictício para demonstração do fluxo de atendimento.',area:'Jardim lateral'},
    {id:'evt-002',type:'plate',title:'Placa identificada',cameraId:'cam-01',time:'15:38',date:'2026-12-01',confidence:99,severity:'info',status:'resolved',description:'Veículo de exemplo passou pelo acesso principal. A leitura da placa é um dado de demonstração.',plate:'ABC1D23',area:'Entrada de veículos'},
    {id:'evt-003',type:'face',title:'Pessoa não identificada',cameraId:'cam-03',time:'15:34',date:'2026-12-01',confidence:88,severity:'warning',status:'new',description:'Evento demonstrativo sem correspondência no cadastro fictício. Não representa uma identificação biométrica real.',person:'Não identificada',area:'Hall de entrada'},
    {id:'evt-004',type:'vehicle',title:'Veículo no acesso',cameraId:'cam-05',time:'15:29',date:'2026-12-01',confidence:96,severity:'info',status:'resolved',description:'Passagem de veículo registrada no cenário de demonstração.',area:'Saída de veículos'},
    {id:'evt-005',type:'loss',title:'Objeto deixado no ambiente',cameraId:'cam-07',time:'15:21',date:'2026-12-01',confidence:92,severity:'warning',status:'reviewing',description:'Objeto permaneceu no cenário além do intervalo de exemplo. A ocorrência exige revisão humana; não comprova perda ou conduta indevida.',area:'Recepção'},
    {id:'evt-006',type:'object',title:'Bicicleta detectada',cameraId:'cam-08',time:'15:17',date:'2026-12-01',confidence:95,severity:'info',status:'resolved',description:'Bicicleta na área de convivência. Classe e confiança são valores fictícios.',area:'Alameda sul'},
    {id:'evt-007',type:'plate',title:'Veículo de visitante',cameraId:'cam-09',time:'14:56',date:'2026-12-01',confidence:98,severity:'info',status:'resolved',description:'Leitura de placa usada como exemplo do histórico OCR/LPR.',plate:'DEF4G56',area:'Acesso de serviço'},
    {id:'evt-008',type:'face',title:'Correspondência de demonstração',cameraId:'cam-03',time:'14:48',date:'2026-12-01',confidence:96,severity:'info',status:'resolved',description:'Correspondência fictícia para visualizar o fluxo de análise. Nenhuma biometria real foi processada.',person:'Pessoa exemplo 01',area:'Hall de entrada'},
    {id:'evt-009',type:'person',title:'Pessoa no corredor',cameraId:'cam-08',time:'14:31',date:'2026-12-01',confidence:94,severity:'info',status:'resolved',description:'Movimento de pessoa registrado no cenário ilustrativo.',area:'Jardim'},
    {id:'evt-010',type:'object',title:'Objeto em zona monitorada',cameraId:'cam-02',time:'14:08',date:'2026-12-01',confidence:91,severity:'info',status:'resolved',description:'Exemplo de detecção de objeto na garagem.',area:'Garagem A'},
    {id:'evt-011',type:'loss',title:'Permanência prolongada de objeto',cameraId:'cam-07',time:'13:47',date:'2026-12-01',confidence:90,severity:'info',status:'resolved',description:'Ocorrência demonstrativa revisada. O sistema organiza evidências para avaliação, sem atribuir intenção.',area:'Recepção'},
    {id:'evt-012',type:'plate',title:'Entrada de veículo',cameraId:'cam-01',time:'13:22',date:'2026-12-01',confidence:97,severity:'info',status:'resolved',description:'Placa fictícia para consulta por período e câmera.',plate:'GHI7J89',area:'Portaria'}
  ];
  N.seed={cameras,events,
    facialPeople:[{id:'reference-01',name:'Pessoa exemplo 01',reference:'DEMO-01',category:'Equipe fictícia',notes:'Referência de exemplo para revisão de eventos.'},{id:'reference-02',name:'Pessoa exemplo 02',reference:'DEMO-02',category:'Visitante fictício',notes:'Cadastro demonstrativo com identificador interno.'}],
    mosaics:[{id:'mos-01',name:'Visão geral · Operação',layout:4,cameras:['cam-01','cam-02','cam-03','cam-04'],favorite:true},{id:'mos-02',name:'Residencial Aurora',layout:6,cameras:['cam-01','cam-02','cam-05','cam-06','cam-12'],favorite:false},{id:'mos-03',name:'Acessos e perímetros',layout:4,cameras:['cam-01','cam-04','cam-05','cam-08'],favorite:false}],
    perimeters:[{id:'per-01',name:'Jardim lateral',cameraId:'cam-04',mode:'alarm',schedule:'Todos os dias · 20:00–06:00',active:true,type:'person'},{id:'per-02',name:'Entrada de veículos',cameraId:'cam-01',mode:'record',schedule:'24 horas · todos os dias',active:true,type:'vehicle'},{id:'per-03',name:'Área de carga',cameraId:'cam-09',mode:'alarm',schedule:'Seg–sex · 18:00–07:00',active:true,type:'person'},{id:'per-04',name:'Garagem Bloco A',cameraId:'cam-02',mode:'record',schedule:'24 horas · todos os dias',active:false,type:'object'}],
    users:[{id:'usr-01',name:'Carlos Mendes',email:'carlos@exemplo.test',role:'admin',unit:'Todas as unidades',status:'active',lastAccess:'Hoje, 15:40'},{id:'usr-02',name:'Ana Martins',email:'ana@exemplo.test',role:'operator',unit:'Residencial Aurora',status:'active',lastAccess:'Hoje, 14:52'},{id:'usr-03',name:'Pedro Lima',email:'pedro@exemplo.test',role:'operator',unit:'Centro Empresarial',status:'active',lastAccess:'Hoje, 13:18'},{id:'usr-04',name:'Luiza Costa',email:'luiza@exemplo.test',role:'viewer',unit:'Parque das Oliveiras',status:'invited',lastAccess:'Aguardando acesso'}],
    companies:[{id:'emp-01',name:'Residencial Aurora',document:'00.000.000/0001-00',contact:'Marina · Exemplo',email:'aurora@exemplo.test',cameras:6,status:'active',city:'Goiânia · GO'},{id:'emp-02',name:'Centro Empresarial',document:'00.000.000/0002-00',contact:'Daniel · Exemplo',email:'centro@exemplo.test',cameras:4,status:'active',city:'Goiânia · GO'},{id:'emp-03',name:'Parque das Oliveiras',document:'00.000.000/0003-00',contact:'Rafaela · Exemplo',email:'parque@exemplo.test',cameras:2,status:'trial',city:'Aparecida de Goiânia · GO'}],
    resellers:[{id:'rev-01',name:'Parceiro Centro-Oeste',contact:'Contato demonstração',email:'parceiro@exemplo.test',companies:2,status:'active',city:'Goiânia · GO'},{id:'rev-02',name:'Parceiro Sudeste',contact:'Contato demonstração',email:'sudeste@exemplo.test',companies:1,status:'active',city:'São Paulo · SP'}],
    calls:[{id:'call-01',contact:'Visitante · Exemplo',number:'+55 (62) 0000-0001',time:'Hoje, 15:28',duration:'02:14',status:'completed',summary:'Exemplo: atendimento da portaria e orientação sobre acesso de visitante. Transcrição fictícia.'},{id:'call-02',contact:'Portaria · Exemplo',number:'+55 (62) 0000-0002',time:'Hoje, 14:56',duration:'01:08',status:'completed',summary:'Exemplo: consulta sobre procedimento de entrada. Nenhuma chamada real foi realizada.'},{id:'call-03',contact:'Chamada de teste',number:'+55 (62) 0000-0003',time:'Hoje, 13:40',duration:'00:00',status:'missed',summary:'Registro fictício de chamada não atendida.'}],
    models:[{id:'mod-01',name:'Detecção de pessoas e objetos',type:'Objetos',version:'2.4.0',status:'active',accuracy:96.2,updated:'01/12/2026'},{id:'mod-02',name:'Leitura de placas brasileiras',type:'OCR/LPR',version:'1.8.2',status:'active',accuracy:98.4,updated:'30/11/2026'},{id:'mod-03',name:'Análise facial',type:'Facial',version:'1.3.0',status:'testing',accuracy:94.8,updated:'29/11/2026'}],
    settings:{notifications:true,email:'operacao@exemplo.test',smtpHost:'',smtpPort:'587',retention:30,twoFactor:false,phoneAgent:'Aurora',phoneEnabled:false,phoneGreeting:'',storageThreshold:80},
    profile:{name:'Carlos Mendes',email:'carlos@exemplo.test',company:'LAB21',phone:''}
  };
  let saved={};
  try { const value=JSON.parse((localStorage.getItem('nuvmi-vision-mobile-v1')||'{}').replace(/Gabriel Duarte/g,'Carlos Mendes').replace(/gabriel@exemplo\.test/g,'carlos@exemplo.test')); if(value&&typeof value==='object'&&!Array.isArray(value))saved=value;else N.storageWarning=true; } catch { N.storageWarning=true; }
  N.state={data:N.core.safeLoad(JSON.stringify(saved.data||{}),N.seed),theme:['light','dark'].includes(saved.theme)?saved.theme:'light',role:['admin','operator','viewer'].includes(saved.role)?saved.role:'admin',rememberEmail:!!(saved.rememberEmail&&N.core.validateEmail(saved.loginEmail)),loginEmail:saved.rememberEmail&&N.core.validateEmail(saved.loginEmail)?String(saved.loginEmail):''};
  N.demoDate='2026-12-01';
  N.nextDemoMoment=function(){const moments=N.state.data.events.map(x=>Date.parse(String(x.date)+'T'+String(x.time)+':00Z')).filter(Number.isFinite);const next=new Date(Math.max(Date.parse(N.demoDate+'T15:42:00Z'),...moments)+60000);return {date:next.toISOString().slice(0,10),time:next.toISOString().slice(11,16)};};
  N.persist=function(){try{localStorage.setItem('nuvmi-vision-mobile-v1',JSON.stringify(N.state));N.storageWarning=false;}catch{N.storageWarning=true;if(N.toast)N.toast('O navegador não permitiu salvar. As alterações valem nesta sessão.','warning');}};
  N.update=function(fn){fn(N.state.data);N.persist();if(N.render)N.render();};
  N.setTheme=function(theme){N.state.theme=theme==='dark'?'dark':'light';N.persist();if(typeof document!=='undefined')document.documentElement.dataset.theme=N.state.theme;if(N.render)N.render();};
  N.nav=[
    {label:'Operação',items:[['/dashboard','Visão geral','grid'],['/mapa','Mapa','map'],['/ao-vivo','Ao vivo','video'],['/gravacoes','Gravações','film'],['/alertas','Alertas','bell'],['/mosaicos','Mosaicos','layout']]},
    {label:'Gestão',items:[['/cameras','Câmeras','camera'],['/usuarios','Usuários e acessos','users'],['/perimetros','Perímetros','route']]},
    {label:'Analíticos',items:[['/facial','Facial','face'],['/objetos','Objetos','box'],['/prevencao-de-perdas','Prevenção de perdas','shield'],['/ocr-lpr','OCR / LPR','plate'],['/machine-learning','Machine Learning','brain']]},
    {label:'IA Telefônica',items:[['/ia-telefonica','Gestão da IA','phone']]},
    {label:'Infraestrutura',items:[['/armazenamento','Armazenamento','harddrive'],['/servidor','Status do servidor','server']]},
    {label:'Administração',items:[['/revendas','Revendas SaaS','building'],['/empresas','Empresas SaaS','building'],['/email-seguranca','E-mail e segurança','mail']]}
  ];
})(window.NV);

