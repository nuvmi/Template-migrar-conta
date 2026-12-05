// Telas do grupo Supervisão (Passo 4). Cada `element` aponta para o componente da tela.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const AuditPage = page(() => import('./Auditoria'), 'AuditPage');
const RequestsPage = page(() => import('./Solicitacoes'), 'RequestsPage');
const GrantPage = page(() => import('./AcessoLiberado'), 'GrantPage');
const AccountRequestPage = page(() => import('./PedirAcesso'), 'AccountRequestPage');

export const routes: AppRoute[] = [
  { path: '/auditoria', title: 'Registro de atividades', section: 'Supervisão', element: <AuditPage /> },
  { path: '/solicitacoes', title: 'Solicitações de acesso', section: 'Supervisão', element: <RequestsPage /> },
  { path: '/acesso-liberado/:id', title: 'Acesso liberado', section: 'Supervisão', element: <GrantPage /> },
  { path: '/pedir-acesso', title: 'Pedir acesso', section: 'Acesso', element: <AccountRequestPage />, auth: true },
];
