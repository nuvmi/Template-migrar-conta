// Busca avançada e IA (Passo 8): busca por descrição e por foto, busca de placas e busca de rosto (com regras fortes).
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const SearchPage = page(() => import('./Busca'), 'SearchPage');
const PlateSearchPage = page(() => import('./Placas'), 'PlateSearchPage');
const FaceSearchPage = page(() => import('./Rosto'), 'FaceSearchPage');

export const routes: AppRoute[] = [
  { path: '/busca', title: 'Buscar nas gravações', section: 'Monitoramento', element: <SearchPage /> },
  { path: '/ocr-lpr/busca', title: 'Busca de placas', section: 'Analíticos', element: <PlateSearchPage /> },
  { path: '/busca/rosto', title: 'Onde esta pessoa apareceu', section: 'Inteligência', element: <FaceSearchPage /> }
];
