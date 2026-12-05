// Telas do grupo. Cada `element` aponta para o componente da tela.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
import { VisaoGeralPage } from './VisaoGeral';
const DashboardPage = page(() => import('./Dashboard'), 'DashboardPage');
const DesignSystemPage = page(() => import('./DesignSystem'), 'DesignSystemPage');
const MaisPage = page(() => import('./Mais'), 'MaisPage');
const MapaDeTelasPage = page(() => import('./MapaDeTelas'), 'MapaDeTelasPage');

export const routes: AppRoute[] = [
  // Primeira tela: leve, sem buscar câmeras, eventos ou relatórios. Fica fora da divisão para abrir sem espera.
  { path: '/inicio', title: "Visão geral", section: "Visão geral", element: <VisaoGeralPage /> },
  { path: '/painel', title: "Painel", section: "Visão geral", element: <DashboardPage /> },
  { path: '/design-system', title: "Sistema de design", section: "Projeto", element: <DesignSystemPage /> },
  { path: '/mapa-de-telas', title: "Mapa de telas", section: "Projeto", element: <MapaDeTelasPage /> },
  { path: '/mais', title: "Mais", section: "Projeto", element: <MaisPage /> },
];
