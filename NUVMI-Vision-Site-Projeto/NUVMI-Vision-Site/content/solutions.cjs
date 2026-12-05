'use strict';

module.exports = [
  {
    slug: 'vms',
    title: 'VMS em nuvem',
    eyebrow: 'Câmeras e gravações',
    headline: 'Todas as suas câmeras.',
    accent: 'Uma visão clara.',
    summary: 'Reúna o monitoramento das suas unidades em um só lugar. Acompanhe imagens, consulte gravações e encontre a câmera certa para cada situação.',
    icon: 'camera',
    features: [
      { title: 'Ao vivo, do seu jeito', body: 'Veja uma câmera em destaque ou organize várias imagens em mosaicos para acompanhar os pontos da operação.' },
      { title: 'Histórico fácil de consultar', body: 'Escolha a câmera, a data e o horário. A linha do tempo ajuda a localizar o trecho que você precisa revisar.' },
      { title: 'Acesso por responsabilidade', body: 'Organize câmeras por unidade e defina quais imagens cada usuário pode consultar.' }
    ],
    workflow: [
      { title: 'Entender o cenário', body: 'Mapeie unidades, câmeras, conexão e necessidades de gravação.' },
      { title: 'Conectar e organizar', body: 'Configure as câmeras compatíveis, os grupos e as permissões de acesso.' },
      { title: 'Acompanhar a operação', body: 'Use o painel para visualizar imagens e consultar o histórico disponível.' }
    ],
    applications: ['Centrais de monitoramento', 'Empresas com várias unidades', 'Condomínios e áreas comuns'],
    faq: [
      { question: 'Posso aproveitar as câmeras que já tenho?', answer: 'A compatibilidade depende dos modelos e da rede. O levantamento técnico identifica o que pode ser aproveitado.' },
      { question: 'Por quanto tempo as gravações ficam disponíveis?', answer: 'A retenção é definida no projeto e no contrato, conforme a necessidade da operação.' },
      { question: 'Preciso estar no local para acompanhar?', answer: 'O acesso é feito pela web, com conexão e permissão de usuário. A infraestrutura necessária é avaliada no projeto.' }
    ],
    note: 'Conectividade, compatibilidade e retenção são dimensionadas para cada instalação.'
  },
  {
    slug: 'lpr-ocr',
    title: 'LPR / OCR',
    eyebrow: 'Leitura de placas',
    headline: 'Cada passagem',
    accent: 'tem contexto.',
    summary: 'Associe placas às imagens dos acessos. Consulte passagens com câmera, data e horário para apoiar a conferência de veículos.',
    icon: 'plate',
    features: [
      { title: 'Leitura com evidência', body: 'A leitura da placa acompanha a imagem do momento e o ponto de captura.' },
      { title: 'Veículos conhecidos', body: 'Organize listas de placas conforme as regras de acesso da sua operação.' },
      { title: 'Busca direcionada', body: 'Localize as passagens registradas de uma placa e revise o contexto da ocorrência.' }
    ],
    workflow: [
      { title: 'Preparar o acesso', body: 'Avalie enquadramento, distância e iluminação da câmera.' },
      { title: 'Ajustar a leitura', body: 'Configure a área de captura e as listas necessárias.' },
      { title: 'Consultar as passagens', body: 'Confira registros e imagens no histórico de eventos.' }
    ],
    applications: ['Portarias de condomínios', 'Pátios e docas', 'Estacionamentos privados'],
    faq: [
      { question: 'Qualquer câmera consegue ler placas?', answer: 'A qualidade depende da câmera e das condições da cena. Alguns acessos precisam de uma câmera dedicada.' },
      { question: 'É possível acionar um portão pela placa?', answer: 'Essa automação depende do equipamento de acesso e de uma integração avaliada para o projeto.' },
      { question: 'Posso procurar uma passagem antiga?', answer: 'Sim, dentro do histórico disponível. O prazo de guarda dos registros é definido no contrato.' }
    ],
    note: 'A leitura exige condições adequadas de captura. As listas e a finalidade de uso são definidas pela organização responsável.'
  },
  {
    slug: 'reconhecimento-facial',
    title: 'Reconhecimento facial',
    eyebrow: 'Pessoas cadastradas',
    headline: 'Acessos conhecidos.',
    accent: 'Contexto para decidir.',
    summary: 'Apoie a conferência de pessoas cadastradas em pontos de acesso autorizados, com imagem e contexto para a equipe responsável.',
    icon: 'face',
    features: [
      { title: 'Base definida pela operação', body: 'Organize os cadastros de referência conforme a finalidade e as regras do local.' },
      { title: 'Ocorrências com contexto', body: 'Consulte a câmera, o horário e a imagem associada ao evento para apoiar a revisão.' },
      { title: 'Consulta com permissão', body: 'Restrinja o acesso aos cadastros e registros às pessoas autorizadas.' }
    ],
    workflow: [
      { title: 'Definir a finalidade', body: 'Delimite onde o recurso será utilizado e quem poderá acessá-lo.' },
      { title: 'Preparar o cadastro', body: 'Organize as referências autorizadas e avalie as condições de captura.' },
      { title: 'Revisar as ocorrências', body: 'Consulte as evidências e aplique os procedimentos da operação.' }
    ],
    applications: ['Acessos corporativos autorizados', 'Portarias com pessoas cadastradas', 'Áreas internas de acesso controlado'],
    faq: [
      { question: 'O recurso reconhece qualquer pessoa?', answer: 'A proposta é conferir pessoas em uma base cadastrada para uma finalidade definida, dentro do cenário autorizado.' },
      { question: 'Quem pode consultar os registros?', answer: 'Os usuários autorizados pela organização, conforme as permissões configuradas para a operação.' },
      { question: 'O que precisa ser definido antes da implantação?', answer: 'Finalidade, base legal adequada, cadastros, prazo de guarda e procedimentos de revisão, além das condições técnicas do local.' }
    ],
    note: 'Biometria exige uma implantação cuidadosa. O uso deve seguir a finalidade definida e as responsabilidades da organização contratante.'
  },
  {
    slug: 'analytics',
    title: 'Analytics',
    eyebrow: 'Eventos e alertas',
    headline: 'Da imagem',
    accent: 'ao evento.',
    summary: 'Dê contexto ao que acontece nas câmeras. Organize detecções, perímetros e alertas para ajudar a equipe a encontrar o que merece atenção.',
    icon: 'scan',
    features: [
      { title: 'Áreas que fazem sentido', body: 'Defina perímetros de interesse nas imagens para acompanhar pontos específicos da operação.' },
      { title: 'Eventos organizados', body: 'Consulte ocorrências de pessoas e objetos com a câmera e o momento associados.' },
      { title: 'Revisão com contexto', body: 'Reúna imagem, identificação da câmera e horário para apoiar a análise da equipe.' }
    ],
    workflow: [
      { title: 'Escolher o que observar', body: 'Identifique as áreas e os tipos de ocorrência relevantes para o local.' },
      { title: 'Configurar as regras', body: 'Ajuste perímetros, horários e parâmetros conforme o cenário.' },
      { title: 'Acompanhar os eventos', body: 'Consulte os registros e revise as situações que precisam de atenção.' }
    ],
    applications: ['Perímetros de áreas privadas', 'Pontos de circulação interna', 'Apoio a centrais de monitoramento'],
    faq: [
      { question: 'Posso monitorar uma parte da imagem?', answer: 'Os perímetros permitem delimitar áreas de interesse, conforme os recursos configurados no projeto.' },
      { question: 'É possível definir horários para uma regra?', answer: 'As regras podem considerar a rotina da operação. A configuração é ajustada aos pontos e horários de interesse.' },
      { question: 'Uma detecção confirma uma ocorrência?', answer: 'A detecção é um sinal para revisão. A equipe deve conferir a imagem e o contexto antes de decidir a ação.' }
    ],
    note: 'Os resultados dependem do cenário, da qualidade das imagens e da configuração. As evidências apoiam a avaliação humana.'
  }
];
