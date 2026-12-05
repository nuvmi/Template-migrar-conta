// Plataforma: revendas, empresas clientes e planos (integradores continuam em administracao/Entities.tsx por enquanto).
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const CompanyDetail = page(() => import('./Companies'), 'CompanyDetail');
const CompanyForm = page(() => import('./Companies'), 'CompanyForm');
const CompanyList = page(() => import('./Companies'), 'CompanyList');
const PlanForm = page(() => import('./Plans'), 'PlanForm');
const PlanList = page(() => import('./Plans'), 'PlanList');
const ResellerDetail = page(() => import('./Resellers'), 'ResellerDetail');
const ResellerForm = page(() => import('./Resellers'), 'ResellerForm');
const ResellerList = page(() => import('./Resellers'), 'ResellerList');

export const routes: AppRoute[] = [
  { path: '/revendas', title: 'Revendas', section: 'Plataforma', element: <ResellerList /> },
  { path: '/revendas/nova', title: 'Nova revenda', section: 'Plataforma', element: <ResellerForm key="new" /> },
  { path: '/revendas/:id/editar', title: 'Editar revenda', section: 'Plataforma', element: <ResellerForm key="edit" editing /> },
  { path: '/revendas/:id', title: 'Revenda', section: 'Plataforma', element: <ResellerDetail /> },
  { path: '/empresas', title: 'Empresas', section: 'Plataforma', element: <CompanyList /> },
  { path: '/empresas/nova', title: 'Nova empresa', section: 'Plataforma', element: <CompanyForm key="new" /> },
  { path: '/empresas/:id/editar', title: 'Editar empresa', section: 'Plataforma', element: <CompanyForm key="edit" editing /> },
  { path: '/empresas/:id', title: 'Empresa', section: 'Plataforma', element: <CompanyDetail /> },
  { path: '/planos', title: 'Planos', section: 'Plataforma', element: <PlanList /> },
  { path: '/planos/novo', title: 'Novo plano', section: 'Plataforma', element: <PlanForm key="new" /> },
  { path: '/planos/:id/editar', title: 'Editar plano', section: 'Plataforma', element: <PlanForm key="edit" editing /> },
];
