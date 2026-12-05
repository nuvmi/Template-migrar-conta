// Organização das câmeras (Passo 9): pontos, regiões e etiquetas.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const OrganizationPage = page(() => import('./Organizacao'), 'OrganizationPage');
const PointPage = page(() => import('./Ponto'), 'PointPage');

export const routes: AppRoute[] = [
  { path: '/organizacao', title: 'Organização das câmeras', section: 'Equipamentos', element: <OrganizationPage /> },
  { path: '/organizacao/pontos/:id', title: 'Ponto de câmeras', section: 'Equipamentos', element: <PointPage /> }
];
