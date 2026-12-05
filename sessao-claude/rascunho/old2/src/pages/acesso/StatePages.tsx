// Estados de interface (403, indisponível, 404). Conversão de shared/acesso.js da demonstração.
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { api } from '../../api';
import { useFeedback } from '../../components/feedback';
import { Button, Icon } from '../../components/ui';

const demo = api.mode === 'mock';

export function AccessDeniedPage() {
  return (
    <div className="error-page">
      <span className="error-code">403</span>
      <h1>Este acesso é restrito.</h1>
      <p>O perfil selecionado não tem acesso a esta área. Consulte um administrador para revisar suas permissões.</p>
      <Button to="/inicio" variant="primary">Voltar à visão geral</Button>
      {demo && <span className="muted small">Estado de interface para demonstração.</span>}
    </div>
  );
}

export function UnavailablePage() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const { toast } = useFeedback();
  const retry = async () => {
    await client.invalidateQueries();
    navigate('/inicio');
    toast(demo ? 'Visualização da demonstração restaurada.' : 'Conexão restabelecida.', 'success');
  };
  return (
    <div className="error-page">
      <span className="error-code"><Icon name="cloud" size={64} /></span>
      <h1>Vamos reconectar.</h1>
      <p>Não foi possível atualizar as informações. Tente novamente em instantes.</p>
      <Button variant="primary" icon="refresh" onClick={() => void retry()}>Tentar novamente</Button>
      {demo && <span className="muted small">Estado de falha simulado para revisão da experiência.</span>}
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="error-page">
      <span className="error-code">404</span>
      <h1>Esse caminho não foi encontrado.</h1>
      <p>Use o menu ou o mapa de telas para continuar explorando a plataforma.</p>
      <div className="inline">
        <Button to="/inicio" variant="primary">Visão geral</Button>
        <Button to="/mapa-de-telas">Mapa de telas</Button>
      </div>
    </div>
  );
}
