// Plataforma: parceiros (revendas e integradores, um cadastro só), empresas clientes, planos,
// oportunidades de venda e cobrança dos parceiros.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const CompanyDetail = page(() => import('./Companies'), 'CompanyDetail');
const CompanyForm = page(() => import('./Companies'), 'CompanyForm');
const CompanyList = page(() => import('./Companies'), 'CompanyList');
const PlanForm = page(() => import('./Plans'), 'PlanForm');
const PlanList = page(() => import('./Plans'), 'PlanList');
const PartnerDetail = page(() => import('./Partners'), 'PartnerDetail');
const PartnerForm = page(() => import('./Partners'), 'PartnerForm');
const PartnerList = page(() => import('./Partners'), 'PartnerList');
const OpportunityList = page(() => import('./Opportunities'), 'OpportunityList');
const OpportunityForm = page(() => import('./Opportunities'), 'OpportunityForm');
const CompanySettingsPage = page(() => import('./CompanySettings'), 'CompanySettingsPage');
const BillingPage = page(() => import('./Billing'), 'BillingPage');

export const routes: AppRoute[] = [
  { path: '/parceiros', title: 'Parceiros', section: 'Plataforma', element: <PartnerList /> },
  { path: '/parceiros/novo', title: 'Novo parceiro', section: 'Plataforma', element: <PartnerForm key="new" /> },
  { path: '/parceiros/:id/editar', title: 'Editar parceiro', section: 'Plataforma', element: <PartnerForm key="edit" editing /> },
  { path: '/parceiros/:id', title: 'Parceiro', section: 'Plataforma', element: <PartnerDetail /> },
  { path: '/empresas', title: 'Empresas', section: 'Plataforma', element: <CompanyList /> },
  { path: '/empresas/nova', title: 'Nova empresa', section: 'Plataforma', element: <CompanyForm key="new" /> },
  { path: '/empresas/:id/editar', title: 'Editar empresa', section: 'Plataforma', element: <CompanyForm key="edit" editing /> },
  { path: '/empresas/:id', title: 'Empresa', section: 'Plataforma', element: <CompanyDetail /> },
  { path: '/minha-empresa', title: 'Configurações da empresa', section: 'Administração', element: <CompanySettingsPage /> },
  { path: '/planos', title: 'Planos', section: 'Plataforma', element: <PlanList /> },
  { path: '/planos/novo', title: 'Novo plano', section: 'Plataforma', element: <PlanForm key="new" /> },
  { path: '/planos/:id/editar', title: 'Editar plano', section: 'Plataforma', element: <PlanForm key="edit" editing /> },
  { path: '/oportunidades', title: 'Oportunidades', section: 'Plataforma', element: <OpportunityList /> },
  { path: '/oportunidades/nova', title: 'Nova oportunidade', section: 'Plataforma', element: <OpportunityForm /> },
  { path: '/cobranca', title: 'Cobrança', section: 'Plataforma', element: <BillingPage /> },
];
