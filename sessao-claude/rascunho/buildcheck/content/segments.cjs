'use strict';

module.exports = [
  {
    id: 'condominios',
    title: 'Condomínios',
    description: 'Conecte a rotina da portaria ao acompanhamento das áreas comuns, com imagens e registros dos acessos em um mesmo ambiente.',
    needs: ['Conferir entradas e saídas de veículos', 'Acompanhar áreas comuns e perímetros', 'Consultar o contexto de uma ocorrência'],
    solutions: ['vms', 'lpr-ocr', 'analytics'],
    icon: 'building'
  },
  {
    id: 'varejo',
    title: 'Comércio e varejo',
    description: 'Dê à equipe uma visão dos pontos que precisam de atenção, da entrada da loja às áreas internas de apoio.',
    needs: ['Visualizar câmeras de diferentes lojas', 'Revisar imagens por data e horário', 'Acompanhar eventos nas áreas definidas'],
    solutions: ['vms', 'analytics'],
    icon: 'store'
  },
  {
    id: 'industria',
    title: 'Indústria',
    description: 'Organize o monitoramento de acessos, pátios e áreas de circulação, respeitando as responsabilidades de cada equipe.',
    needs: ['Conferir veículos nos acessos', 'Acompanhar perímetros de áreas privadas', 'Distribuir permissões por unidade e função'],
    solutions: ['vms', 'lpr-ocr', 'analytics'],
    icon: 'factory'
  },
  {
    id: 'logistica',
    title: 'Logística',
    description: 'Associe as passagens de veículos às imagens de pátios e docas para apoiar a conferência da movimentação no local.',
    needs: ['Consultar o histórico de uma placa', 'Localizar imagens de um acesso', 'Acompanhar pontos de carga e descarga'],
    solutions: ['lpr-ocr', 'vms', 'analytics'],
    icon: 'truck'
  },
  {
    id: 'empresas',
    title: 'Empresas e escritórios',
    description: 'Acompanhe áreas comuns e pontos de acesso com uma visão organizada e consultas limitadas às pessoas autorizadas.',
    needs: ['Reunir câmeras em um painel', 'Consultar registros de acessos autorizados', 'Conferir pessoas previamente cadastradas'],
    solutions: ['vms', 'reconhecimento-facial'],
    icon: 'office'
  },
  {
    id: 'multiunidades',
    title: 'Operações com várias unidades',
    description: 'Concentre a visualização de locais distintos e facilite a consulta da equipe responsável por acompanhar a operação.',
    needs: ['Organizar câmeras por local', 'Montar mosaicos para a central', 'Encontrar eventos e gravações por câmera'],
    solutions: ['vms', 'analytics'],
    icon: 'network'
  }
];
