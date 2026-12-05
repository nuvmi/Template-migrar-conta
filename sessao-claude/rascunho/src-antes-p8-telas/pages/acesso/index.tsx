// Telas do grupo. Cada `element` aponta para o componente da tela.
import type { AppRoute } from '../../routes/types';
import { page } from '../../routes/lazy';
// Telas de estado (404, 403, indisponível) são pequenas e já vêm no pacote inicial (o App usa a de indisponível).
import { AccessDeniedPage, NotFoundPage, UnavailablePage } from './StatePages';
const LoginPage = page(() => import('./AuthPages'), 'LoginPage');
const RecoverPasswordPage = page(() => import('./AuthPages'), 'RecoverPasswordPage');
const ResetPasswordPage = page(() => import('./AuthPages'), 'ResetPasswordPage');
const SessionExpiredPage = page(() => import('./AuthPages'), 'SessionExpiredPage');

export const routes: AppRoute[] = [
  { path: '/login', title: "Entrar", section: "Acesso", element: <LoginPage />, auth: true },
  { path: '/recuperar-senha', title: "Recuperar acesso", section: "Acesso", element: <RecoverPasswordPage />, auth: true },
  { path: '/redefinir-senha', title: "Redefinir senha", section: "Acesso", element: <ResetPasswordPage />, auth: true },
  { path: '/sessao-expirada', title: "Sessão expirada", section: "Acesso", element: <SessionExpiredPage />, auth: true },
  { path: '/acesso-negado', title: "Acesso negado", section: "Estados", element: <AccessDeniedPage /> },
  { path: '/indisponivel', title: "Serviço indisponível", section: "Estados", element: <UnavailablePage /> },
  { path: '/404', title: "Página não encontrada", section: "Estados", element: <NotFoundPage /> },
];
