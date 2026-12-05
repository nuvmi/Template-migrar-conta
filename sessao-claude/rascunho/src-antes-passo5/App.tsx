import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, useEffect, type ReactNode } from 'react';
import { createHashRouter, Navigate, Outlet, RouterProvider, useNavigate, useParams, useRouteError } from 'react-router';
import { useRealtime, useSession } from './api/hooks';
import { FeedbackProvider } from './components/feedback';
import { Button, Icon, Loading } from './components/ui';
import { PrefsProvider } from './hooks/prefs';
import { AppLayout } from './layout/AppLayout';
import { appRoutes } from './routes';
import { HOME } from './layout/navigation';
import { UnavailablePage } from './pages/acesso/StatePages';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false } }
});

/** Define o título da aba. Mostra "Carregando…" enquanto o código da tela chega (cada tela é um arquivo separado). */
function Titled({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => { document.title = `${title} · NUVMI Vision`; }, [title]);
  return <Suspense fallback={<Loading />}>{children}</Suspense>;
}

/** Endereços antigos de revendas e integradores: hoje é um cadastro só, Parceiros. */
function OldPartnerLink({ kind }: { kind?: string }) {
  const { id, rest } = useParams();
  const to = id ? `/parceiros/${encodeURIComponent(id)}${rest === 'editar' ? '/editar' : ''}` : `/parceiros${kind ? `?tipo=${kind}` : ''}`;
  return <Navigate to={to} replace />;
}

/** Telas internas exigem login. Também leva para "Sessão expirada" quando o servidor responde 401. */
function RequireSession() {
  const { data: session, isLoading, isError } = useSession();
  const navigate = useNavigate();
  useEffect(() => {
    const expired = () => navigate('/sessao-expirada');
    window.addEventListener('nuvmi:session-expired', expired);
    return () => window.removeEventListener('nuvmi:session-expired', expired);
  }, [navigate]);
  if (isLoading) return <Loading label="Conectando…" />;
  if (isError) return <Titled title="Serviço indisponível"><UnavailablePage /></Titled>;
  if (!session) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function Providers() {
  return <PrefsProvider><FeedbackProvider><Realtime /><Outlet /></FeedbackProvider></PrefsProvider>;
}

function Realtime() { useRealtime(); return null; }

function RouteError() {
  const error = useRouteError();
  console.error('Falha ao abrir a tela', error);
  return (
    <div className="error-page">
      <Icon name="alert" size={44} />
      <h1>Não foi possível abrir esta tela.</h1>
      <p>Volte à visão geral ou tente novamente.</p>
      <Button to={HOME} variant="primary">Voltar</Button>
    </div>
  );
}

const wrap = (r: (typeof appRoutes)[number]) => ({ path: r.path, element: <Titled title={r.title}>{r.element}</Titled> });
const notFound = appRoutes.find(r => r.path === '/404');

const router = createHashRouter([{
  element: <Providers />,
  errorElement: <RouteError />,
  children: [
    { index: true, element: <Navigate to={HOME} replace /> },
    // Endereço antigo do painel.
    { path: '/dashboard', element: <Navigate to="/painel" replace /> },
    { path: '/revendas', element: <OldPartnerLink kind="revenda" /> },
    { path: '/revendas/nova', element: <Navigate to="/parceiros/novo" replace /> },
    { path: '/revendas/:id/:rest?', element: <OldPartnerLink /> },
    { path: '/integradores', element: <OldPartnerLink kind="integrador" /> },
    { path: '/integradores/novo', element: <Navigate to="/parceiros/novo" replace /> },
    ...appRoutes.filter(r => r.auth || r.public).map(wrap),
    {
      element: <RequireSession />,
      children: [{
        element: <AppLayout />,
        errorElement: <RouteError />,
        children: appRoutes.filter(r => !r.auth && !r.public).map(wrap)
      }]
    },
    { path: '*', element: notFound ? <Titled title={notFound.title}>{notFound.element}</Titled> : <Navigate to={HOME} replace /> }
  ]
}]);

export function App() {
  return <QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>;
}
