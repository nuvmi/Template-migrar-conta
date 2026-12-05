// Telas de saúde das câmeras e dos servidores de vídeo (Passo 5).
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const HealthPage = page(() => import('./Saude'), 'HealthPage');
const AvailabilityReportPage = page(() => import('./Relatorio'), 'AvailabilityReportPage');
const ServersPage = page(() => import('./Servidores'), 'ServersPage');
const ServerDetailPage = page(() => import('./Servidores'), 'ServerDetailPage');
const LegacyInfraRedirect = page(() => import('./Servidores'), 'LegacyInfraRedirect');

export const routes: AppRoute[] = [
  { path: '/saude', title: 'Saúde das câmeras', section: 'Equipamentos', element: <HealthPage /> },
  { path: '/saude/relatorio', title: 'Relatório de disponibilidade', section: 'Equipamentos', element: <AvailabilityReportPage /> },
  { path: '/servidores', title: 'Servidores de vídeo', section: 'Plataforma', element: <ServersPage /> },
  { path: '/servidores/:id', title: 'Servidor de vídeo', section: 'Plataforma', element: <ServerDetailPage /> },
  // Endereços antigos: a amostra de /servidor e /armazenamento viraram /servidores (equipe e parceiro) ou /saude (cliente).
  { path: '/servidor', title: 'Servidores de vídeo', section: 'Plataforma', element: <LegacyInfraRedirect /> },
  { path: '/armazenamento', title: 'Gravação garantida', section: 'Equipamentos', element: <LegacyInfraRedirect /> },
];
