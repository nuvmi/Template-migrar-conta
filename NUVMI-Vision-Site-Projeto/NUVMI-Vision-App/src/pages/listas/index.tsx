// Listas de alerta de placas e faces (Passo 6).
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const WatchListPage = page(() => import('./Listas'), 'WatchListPage');
const WatchFormPage = page(() => import('./Cadastro'), 'WatchFormPage');
const WatchDetailPage = page(() => import('./Detalhe'), 'WatchDetailPage');
const CloneDetailPage = page(() => import('./Clones'), 'CloneDetailPage');
const LegacyPeopleRedirect = page(() => import('./Listas'), 'LegacyPeopleRedirect');

export const routes: AppRoute[] = [
  { path: '/listas-alerta', title: 'Listas de alerta', section: 'Inteligência', element: <WatchListPage /> },
  { path: '/listas-alerta/novo', title: 'Novo alerta de lista', section: 'Inteligência', element: <WatchFormPage edit={false} /> },
  { path: '/listas-alerta/clones/:id', title: 'Possível clone', section: 'Inteligência', element: <CloneDetailPage /> },
  { path: '/listas-alerta/:id', title: 'Alerta de lista', section: 'Inteligência', element: <WatchDetailPage /> },
  { path: '/listas-alerta/:id/editar', title: 'Editar alerta de lista', section: 'Inteligência', element: <WatchFormPage edit /> },
  // Endereço antigo: "Pessoas de referência" virou a aba Pessoas.
  { path: '/facial/pessoas', title: 'Listas de alerta', section: 'Inteligência', element: <LegacyPeopleRedirect /> }
];
