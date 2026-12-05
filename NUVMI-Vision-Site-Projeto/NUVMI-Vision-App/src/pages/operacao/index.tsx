// Telas do grupo. Cada `element` aponta para o componente da tela.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const AoVivoPage = page(() => import('./AoVivo'), 'AoVivoPage');
const CameraDetailPage = page(() => import('./Cameras'), 'CameraDetailPage');
const CameraFormPage = page(() => import('./CameraWizard'), 'CameraFormPage');
const CamerasPage = page(() => import('./Cameras'), 'CamerasPage');
const GravacoesPage = page(() => import('./Gravacoes'), 'GravacoesPage');
const ClipsPage = page(() => import('./arquivos/Clips'), 'ClipsPage');
const ClipDetailPage = page(() => import('./arquivos/Clips'), 'ClipDetailPage');
const TimelapsesPage = page(() => import('./arquivos/Timelapses'), 'TimelapsesPage');
const TimelapseFormPage = page(() => import('./arquivos/Timelapses'), 'TimelapseFormPage');
const TimelapseDetailPage = page(() => import('./arquivos/Timelapses'), 'TimelapseDetailPage');
const MapaPage = page(() => import('./Mapa'), 'MapaPage');
const MosaicDetailPage = page(() => import('./Mosaicos'), 'MosaicDetailPage');
const MosaicFormPage = page(() => import('./Mosaicos'), 'MosaicFormPage');
const MosaicosPage = page(() => import('./Mosaicos'), 'MosaicosPage');

export const routes: AppRoute[] = [
  { path: '/mapa', title: "Mapa", section: "Monitoramento", element: <MapaPage /> },
  { path: '/ao-vivo', title: "Ao vivo", section: "Monitoramento", element: <AoVivoPage /> },
  { path: '/gravacoes', title: "Gravações", section: "Monitoramento", element: <GravacoesPage /> },
  { path: '/gravacoes/cortes', title: "Cortes e timelapses", section: "Monitoramento", element: <ClipsPage /> },
  { path: '/gravacoes/cortes/:id', title: "Corte", section: "Monitoramento", element: <ClipDetailPage /> },
  { path: '/gravacoes/timelapse', title: "Timelapses", section: "Monitoramento", element: <TimelapsesPage /> },
  { path: '/gravacoes/timelapse/novo', title: "Novo timelapse", section: "Monitoramento", element: <TimelapseFormPage /> },
  { path: '/gravacoes/timelapse/:id', title: "Timelapse", section: "Monitoramento", element: <TimelapseDetailPage /> },
  { path: '/cameras', title: "Câmeras", section: "Equipamentos", element: <CamerasPage /> },
  { path: '/cameras/nova', title: "Nova câmera", section: "Equipamentos", element: <CameraFormPage /> },
  { path: '/cameras/:id', title: "Detalhes da câmera", section: "Equipamentos", element: <CameraDetailPage /> },
  { path: '/cameras/:id/editar', title: "Editar câmera", section: "Equipamentos", element: <CameraFormPage /> },
  { path: '/mosaicos', title: "Mosaicos", section: "Monitoramento", element: <MosaicosPage /> },
  { path: '/mosaicos/novo', title: "Novo mosaico", section: "Monitoramento", element: <MosaicFormPage /> },
  { path: '/mosaicos/:id', title: "Detalhes do mosaico", section: "Monitoramento", element: <MosaicDetailPage /> },
  { path: '/mosaicos/:id/editar', title: "Editar mosaico", section: "Monitoramento", element: <MosaicFormPage /> },
];
