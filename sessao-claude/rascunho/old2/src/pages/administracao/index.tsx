// Telas do grupo. Cada `element` aponta para o componente da tela.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const EntityDetail = page(() => import('./Entities'), 'EntityDetail');
const EntityForm = page(() => import('./Entities'), 'EntityForm');
const EntityList = page(() => import('./Entities'), 'EntityList');
const AccessProfiles = page(() => import('./users/Profiles'), 'AccessProfiles');
const UserDetail = page(() => import('./users/UserDetail'), 'UserDetail');
const UserForm = page(() => import('./users/UserForm'), 'UserForm');
const UserList = page(() => import('./users/UserList'), 'UserList');
const StoragePage = page(() => import('./Infra'), 'StoragePage');
const ServerPage = page(() => import('./Infra'), 'ServerPage');
const CallDetail = page(() => import('./Phone'), 'CallDetail');
const PhoneConfig = page(() => import('./Phone'), 'PhoneConfig');
const PhoneOverview = page(() => import('./Phone'), 'PhoneOverview');
const EmailSecurity = page(() => import('./Settings'), 'EmailSecurity');
const Preferences = page(() => import('./Settings'), 'Preferences');
const ProfilePage = page(() => import('./Settings'), 'ProfilePage');

export const routes: AppRoute[] = [
  { path: '/usuarios', title: "Usuários", section: "Administração", element: <UserList /> },
  { path: '/usuarios/novo', title: "Novo usuário", section: "Administração", element: <UserForm key="users-new" /> },
  { path: '/usuarios/perfis', title: "Perfis de acesso", section: "Administração", element: <AccessProfiles /> },
  { path: '/usuarios/:id/editar', title: "Editar usuário", section: "Administração", element: <UserForm key="users-edit" editing /> },
  { path: '/usuarios/:id', title: "Detalhes de usuário", section: "Administração", element: <UserDetail /> },
  { path: '/integradores', title: "Integradores", section: "Plataforma", element: <EntityList key="integrators" collection="integrators" /> },
  { path: '/integradores/novo', title: "Novo integrador", section: "Plataforma", element: <EntityForm key="integrators-new" collection="integrators" /> },
  { path: '/integradores/:id/editar', title: "Editar integrador", section: "Plataforma", element: <EntityForm key="integrators-edit" collection="integrators" editing /> },
  { path: '/integradores/:id', title: "Detalhes de integrador", section: "Plataforma", element: <EntityDetail key="integrators" collection="integrators" /> },
  { path: '/ia-telefonica', title: "IA telefônica", section: "Inteligência", element: <PhoneOverview /> },
  { path: '/ia-telefonica/configuracao', title: "Configuração da assistente", section: "Inteligência", element: <PhoneConfig /> },
  { path: '/ia-telefonica/chamadas/:id', title: "Detalhes da chamada", section: "Inteligência", element: <CallDetail /> },
  { path: '/armazenamento', title: "Armazenamento", section: "Equipamentos", element: <StoragePage /> },
  { path: '/servidor', title: "Status do servidor", section: "Equipamentos", element: <ServerPage /> },
  { path: '/email-seguranca', title: "E-mail e segurança", section: "Administração", element: <EmailSecurity /> },
  { path: '/perfil', title: "Meu perfil", section: "Minha conta", element: <ProfilePage /> },
  { path: '/preferencias', title: "Preferências", section: "Minha conta", element: <Preferences /> },
];
