// Relatórios de placas (Passo 7).
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const ReportsHome = page(() => import('./Central'), 'ReportsHome');
const MovementPage = page(() => import('./Movimento'), 'MovementPage');
const FrequentPage = page(() => import('./Frequentes'), 'FrequentPage');
const ConvoyPage = page(() => import('./Investigacao'), 'ConvoyPage');
const SamePointsPage = page(() => import('./Investigacao'), 'SamePointsPage');
const HeatmapPage = page(() => import('./MapaDeCalor'), 'HeatmapPage');
const ReadsToFixPage = page(() => import('./Corrigir'), 'ReadsToFixPage');
const SceneCountPage = page(() => import('./Contagem'), 'SceneCountPage');

export const routes: AppRoute[] = [
  { path: '/relatorios', title: 'Relatórios', section: 'Relatórios', element: <ReportsHome /> },
  { path: '/relatorios/movimento', title: 'Movimento de veículos', section: 'Relatórios', element: <MovementPage /> },
  { path: '/relatorios/frequentes', title: 'Veículos frequentes', section: 'Relatórios', element: <FrequentPage /> },
  { path: '/relatorios/andaram-juntos', title: 'Andaram juntos', section: 'Relatórios', element: <ConvoyPage /> },
  { path: '/relatorios/mesmos-pontos', title: 'Passaram nos mesmos pontos', section: 'Relatórios', element: <SamePointsPage /> },
  { path: '/relatorios/mapa-de-calor', title: 'Mapa de calor', section: 'Relatórios', element: <HeatmapPage /> },
  { path: '/relatorios/leituras-para-corrigir', title: 'Leituras para corrigir', section: 'Relatórios', element: <ReadsToFixPage /> },
  { path: '/relatorios/contagem', title: 'Contagem de pessoas e veículos', section: 'Relatórios', element: <SceneCountPage /> }
];
