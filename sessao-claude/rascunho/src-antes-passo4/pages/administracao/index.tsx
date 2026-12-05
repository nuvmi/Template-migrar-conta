// Telas do grupo. Cada `element` aponta para o componente da tela.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
const GroupList = page(() => import('./groups/Groups'), 'GroupList');
const GroupForm = page(() => import('./groups/Groups'), 'GroupForm');
const GroupDetail = page(() => import('./groups/Groups'), 'GroupDetail');
const AccessProfiles = page(() => import('./users/Profiles'), 'AccessProfiles');
const UserDetail = page(() => import('./users/UserDetail'), 'UserDetail');
const UserForm = page(() => import('./users/UserForm'), 'UserForm');
const UserList = page(() => import('./users/UserList'), 'UserList');
const StoragePage = page(() => import('./Infra'), 'StoragePage');
const ServerPage = page(() => import('./Infra'), 'ServerPage');
const CallDetail = page(() => import('./Phone'), 'CallDetail');
const PhoneConfig = page(() => import('./Phone'), 'PhoneConfig');
const PhoneOverview = page(() => import('./Phone'), 'PhoneOverview');
const AlertPrefsPage = page(() => import('./avisos/AlertPrefsPage'), 'AlertPrefsPage');
const AlertPolicyPage = page(() => import('./avisos/AlertPolicyPage'), 'AlertPolicyPage');
const EmailSecurity = page(() => import('./Settings'), 'EmailSecurity');
const Preferences = page(() => import('./Settings'), 'Preferences');
const ProfilePage = page(() => import('./Settings'), 'ProfilePage');

export const routes: AppRoute[] = [
  { path: '/usuarios', title: "Usuários", section: "Administração", element: <UserList /> },
  { path: '/usuarios/novo', title: "Novo usuário", section: "Administração", element: <UserForm key="users-new" /> },
  { path: '/usuarios/perfis', title: "Perfis de acesso", section: "Administração", element: <AccessProfiles /> },
  { path: '/usuarios/:id/editar', title: "Editar usuário", section: "Administração", element: <UserForm key="users-edit" editing /> },
  { path: '/usuarios/:id', title: "Detalhes de usuário", section: "Administração", element: <UserDetail /> },
  { path: '/grupos', title: "Grupos", section: "Administração", element: <GroupList /> },
  { path: '/grupos/novo', title: "Novo grupo", section: "Administração", element: <GroupForm key="groups-new" /> },
  { path: '/grupos/:id/editar', title: "Editar grupo", section: "Administração", element: <GroupForm key="groups-edit" editing /> },
  { path: '/grupos/:id', title: "Grupo", section: "Administração", element: <GroupDetail /> },
  { path: '/ia-telefonica', title: "IA telefônica", section: "Inteligência", element: <PhoneOverview /> },
  { path: '/ia-telefonica/configuracao', title: "Configuração da assistente", section: "Inteligência", element: <PhoneConfig /> },
  { path: '/ia-telefonica/chamadas/:id', title: "Detalhes da chamada", section: "Inteligência", element: <CallDetail /> },
  { path: '/armazenamento', title: "Armazenamento", section: "Equipamentos", element: <StoragePage /> },
  { path: '/servidor', title: "Status do servidor", section: "Equipamentos", element: <ServerPage /> },
  { path: '/email-seguranca', title: "E-mail e segurança", section: "Administração", element: <EmailSecurity /> },
  { path: '/perfil', title: "Meu perfil", section: "Minha conta", element: <ProfilePage /> },
  { path: '/preferencias', title: "Preferências", section: "Minha conta", element: <Preferences /> },
  { path: '/preferencias/avisos', title: "Avisos e alertas", section: "Minha conta", element: <AlertPrefsPage /> },
  { path: '/avisos/padroes', title: "Padrões de aviso", section: "Administração", element: <AlertPolicyPage /> },
];
