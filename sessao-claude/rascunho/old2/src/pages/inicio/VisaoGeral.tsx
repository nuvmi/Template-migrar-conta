// Visão geral (/inicio): a primeira tela, neutra e leve.
// Não busca câmeras, eventos nem relatórios: usa só a sessão, que já foi carregada para abrir o sistema.
// O painel com números e câmeras fica em /painel (Dashboard.tsx).
import { useSession } from '../../api/hooks';
import { Logo } from '../../components/ui';

export function VisaoGeralPage() {
  const { data: session } = useSession();
  const firstName = (session?.user.name || '').trim().split(/\s+/)[0];
  return (
    <section className="welcome-home" aria-labelledby="welcome-title">
      <div className="welcome-home-inner">
        <span className="welcome-home-logo"><Logo /></span>
        <p className="welcome-home-label">Visão geral</p>
        <h1 id="welcome-title" className="welcome-home-title">{firstName ? <>Olá, <span>{firstName}</span>.</> : 'Olá.'}</h1>
        <p className="welcome-home-text">Plataforma de videomonitoramento inteligente em nuvem. Câmeras, eventos e decisões no mesmo lugar.</p>
        <p className="welcome-home-hint">Use o menu para começar</p>
      </div>
    </section>
  );
}
