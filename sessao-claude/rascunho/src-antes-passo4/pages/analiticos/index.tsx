// Telas do grupo. Cada `element` aponta para o componente da tela.
// Como na demonstração, as rotas de eventos saem de um laço sobre os módulos (alertas, facial, objetos, prevenção, OCR/LPR).
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const EventDetailPage = page(() => import('./EventPages'), 'EventDetailPage');
const EventListPage = page(() => import('./EventPages'), 'EventListPage');
const ModelDetailPage = page(() => import('./ModelPages'), 'ModelDetailPage');
const ModelListPage = page(() => import('./ModelPages'), 'ModelListPage');
const PeoplePage = page(() => import('./PeoplePage'), 'PeoplePage');
const PerimeterDetailPage = page(() => import('./PerimeterPages'), 'PerimeterDetailPage');
const PerimeterFormPage = page(() => import('./PerimeterPages'), 'PerimeterFormPage');
const PerimeterListPage = page(() => import('./PerimeterPages'), 'PerimeterListPage');
import { modules, type ModuleKey } from './modules';

const eventRoutes: AppRoute[] = (Object.keys(modules) as ModuleKey[]).flatMap(key => {
  const config = modules[key];
  const section = 'Ocorrências';
  return [
    { path: config.path, title: config.title, section, element: <EventListPage key={key} moduleKey={key} /> },
    { path: config.path + '/:id', title: config.singular, section, element: <EventDetailPage key={key} moduleKey={key} /> }
  ];
});

export const routes: AppRoute[] = [
  { path: '/facial/pessoas', title: "Pessoas de referência", section: "Inteligência", element: <PeoplePage /> },
  ...eventRoutes,
  { path: '/machine-learning', title: "Machine learning", section: "Inteligência", element: <ModelListPage /> },
  { path: '/machine-learning/:id', title: "Modelo", section: "Inteligência", element: <ModelDetailPage /> },
  { path: '/perimetros', title: "Regras de alarme", section: "Inteligência", element: <PerimeterListPage /> },
  { path: '/perimetros/novo', title: "Nova regra de alarme", section: "Inteligência", element: <PerimeterFormPage edit={false} /> },
  { path: '/perimetros/:id/editar', title: "Editar regra de alarme", section: "Inteligência", element: <PerimeterFormPage edit /> },
  { path: '/perimetros/:id', title: "Regra de alarme", section: "Inteligência", element: <PerimeterDetailPage /> },
];
