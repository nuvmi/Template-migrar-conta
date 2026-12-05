// Central de Integrações (Passo 9): centrais de monitoramento, webhooks e chaves de API.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const IntegrationsHome = page(() => import('./Central'), 'IntegrationsHome');
const CentralsPage = page(() => import('./Centrais'), 'CentralsPage');
const WebhooksPage = page(() => import('./Webhooks'), 'WebhooksPage');
const WebhookFormPage = page(() => import('./WebhookForm'), 'WebhookFormPage');
const WebhookDetailPage = page(() => import('./WebhookDetail'), 'WebhookDetailPage');
const ApiKeysPage = page(() => import('./Chaves'), 'ApiKeysPage');

export const routes: AppRoute[] = [
  { path: '/integracoes', title: 'Integrações', section: 'Administração', element: <IntegrationsHome /> },
  { path: '/integracoes/centrais', title: 'Centrais de monitoramento', section: 'Administração', element: <CentralsPage /> },
  { path: '/integracoes/webhooks', title: 'Webhooks', section: 'Administração', element: <WebhooksPage /> },
  { path: '/integracoes/webhooks/novo', title: 'Novo webhook', section: 'Administração', element: <WebhookFormPage /> },
  { path: '/integracoes/webhooks/:id', title: 'Webhook', section: 'Administração', element: <WebhookDetailPage /> },
  { path: '/integracoes/chaves', title: 'Chaves de API', section: 'Administração', element: <ApiKeysPage /> }
];
