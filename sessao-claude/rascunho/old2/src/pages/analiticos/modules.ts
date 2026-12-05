// Configuração dos módulos de ocorrências. Arquivo leve: a lista de rotas usa sem carregar as telas.
import type { IconName } from '../../components/icon-paths';

export type ModuleKey = 'alerts' | 'facial' | 'objects' | 'loss' | 'ocr';
export interface ModuleConfig {
  key: ModuleKey; path: string; title: string; singular: string; icon: IconName; list: string; description: string;
  types?: string[]; metric?: string; feature?: string; guidance?: string;
}

export const modules: Record<ModuleKey, ModuleConfig> = {
  alerts: {
    key: 'alerts', path: '/alertas', title: 'Alertas', singular: 'Alerta', icon: 'bell', list: 'Fila de alertas',
    description: 'Priorize os eventos das câmeras e acompanhe a revisão de cada ocorrência.'
  },
  facial: {
    key: 'facial', path: '/facial', title: 'Reconhecimento facial', singular: 'Evento facial', icon: 'face', list: 'Eventos faciais',
    description: 'Consulte os eventos faciais de demonstração e as referências do cadastro fictício.',
    types: ['face'], metric: 'Com referência', feature: 'Referências associadas',
    guidance: 'As correspondências são exemplos preenchidos para o protótipo. O cadastro usa nomes fictícios.'
  },
  objects: {
    key: 'objects', path: '/objetos', title: 'Detecção de objetos', singular: 'Detecção de objeto', icon: 'box', list: 'Detecções de objetos',
    description: 'Acompanhe ocorrências de pessoas, veículos e objetos nas cenas de demonstração.',
    types: ['person', 'vehicle', 'object'], metric: 'Classes registradas', feature: 'Classe da detecção',
    guidance: 'As classes e a confiança exibidas pertencem às amostras de demonstração.'
  },
  loss: {
    key: 'loss', path: '/prevencao-de-perdas', title: 'Prevenção de perdas', singular: 'Ocorrência de prevenção', icon: 'shield', list: 'Ocorrências registradas',
    description: 'Revise ocorrências nas áreas monitoradas e registre o contexto de cada análise.',
    types: ['loss'], metric: 'Ocorrências críticas', feature: 'Área monitorada',
    guidance: 'A classificação organiza a revisão operacional das amostras de demonstração.'
  },
  ocr: {
    key: 'ocr', path: '/ocr-lpr', title: 'OCR / LPR', singular: 'Leitura OCR / LPR', icon: 'plate', list: 'Leituras de placas',
    description: 'Pesquise placas de exemplo, confira a imagem da câmera e revise a confiança da leitura.',
    types: ['plate'], metric: 'Placas distintas', feature: 'Placa lida',
    guidance: 'Placas e níveis de confiança são dados de exemplo para revisão do fluxo.'
  }
};
