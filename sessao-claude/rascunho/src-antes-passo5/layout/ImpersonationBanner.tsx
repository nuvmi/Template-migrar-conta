// Faixa fixa enquanto alguém do suporte está "entrando como" outro usuário: deixa claro de quem é a tela
// e oferece a volta para a própria conta (o fim também fica no histórico).
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuthActions, useSession } from '../api/hooks';
import { useFeedback } from '../components/feedback';
import { Icon } from '../components/ui';
import { detailLink } from '../pages/administracao/shared';

export function ImpersonationBanner() {
  const { data: session } = useSession();
  const { stopImpersonation } = useAuthActions();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState(false);
  const by = session?.impersonator;
  if (!session || !by) return null;
  const target = session.user;

  async function back() {
    setBusy(true);
    try {
      await stopImpersonation();
      if (target.id) navigate(`${detailLink('/usuarios', target.id)}?aba=suporte`);
      toast('Você voltou para a sua conta.', 'success');
    } catch { toast('Não foi possível voltar agora. Tente de novo.', 'danger'); }
    finally { setBusy(false); }
  }

  return (
    <div className="imp-banner" role="status">
      <Icon name="eye" size={16} />
      <p><strong>Você está vendo o sistema como {target.name}.</strong> <span className="imp-banner-reason">Motivo: {by.reason}</span></p>
      <button type="button" className="imp-banner-back" onClick={back} disabled={busy}><Icon name="logout" size={14} /> Voltar para minha conta</button>
    </div>
  );
}
