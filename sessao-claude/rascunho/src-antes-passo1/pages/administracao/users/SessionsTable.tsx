// Sessões abertas de um usuário, separadas em computador e aplicativo.
import { useCollection, useCollectionActions } from '../../../api/hooks';
import type { UserSession } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, DataTable, Icon, Loading } from '../../../components/ui';
import { brDateTime } from './model';
import { Hint } from './common';

/** A sessão mais recente pelo computador é tratada como "esta sessão" (a de quem está usando a tela). */
export function currentSessionOf(sessions: UserSession[], userId: string | null) {
  return sessions.filter(s => s.userId === userId && s.kind === 'web').sort((a, b) => b.lastActivity.localeCompare(a.lastActivity))[0]?.id ?? null;
}

export function SessionsTable({ userId, userName, canManage, currentSessionId = null }: {
  userId: string; userName: string; canManage: boolean; currentSessionId?: string | null;
}) {
  const { data, isLoading } = useCollection('sessions');
  const actions = useCollectionActions('sessions');
  const { confirm, toast } = useFeedback();
  if (isLoading) return <Loading label="Carregando sessões…" />;
  const mine = data.filter(s => s.userId === userId).sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));
  const endable = mine.filter(s => s.id !== currentSessionId);

  const end = (s: UserSession) => confirm({
    title: 'Encerrar sessão?', danger: true, label: 'Encerrar',
    body: `${s.device} (${s.ip}) será desconectado e precisará entrar de novo.`,
    async onConfirm() {
      try { await actions.remove(s.id); toast('Sessão encerrada.', 'success'); }
      catch { toast('Não foi possível encerrar a sessão. Tente novamente.', 'danger'); }
    }
  });

  const endAll = () => confirm({
    title: currentSessionId ? 'Encerrar as outras sessões?' : 'Encerrar todas as sessões?', danger: true, label: 'Encerrar todas',
    body: currentSessionId
      ? `${endable.length} ${endable.length === 1 ? 'sessão será desconectada' : 'sessões serão desconectadas'}. Esta sessão continua aberta.`
      : `${userName} será desconectado de ${endable.length} ${endable.length === 1 ? 'dispositivo' : 'dispositivos'} e precisará entrar de novo.`,
    async onConfirm() {
      try { await Promise.all(endable.map(s => actions.remove(s.id))); toast('Sessões encerradas.', 'success'); }
      catch { toast('Algumas sessões não foram encerradas. Tente novamente.', 'danger'); }
    }
  });

  const table = (kind: UserSession['kind']) => {
    const rows = mine.filter(s => s.kind === kind);
    const headers = ['Dispositivo', 'IP', 'Início', 'Última atividade', ...(canManage ? [''] : [])];
    return (
      <DataTable headers={headers} rowKeys={rows.map(s => s.id)} className="us-sessions"
        empty={kind === 'web' ? 'Nenhuma sessão aberta no computador.' : 'Nenhuma sessão aberta no aplicativo.'}
        rows={rows.map(s => [
          <span className="ad-list-text"><strong>{s.device}</strong>{s.id === currentSessionId && <small><Badge tone="info">Esta sessão</Badge></small>}</span>,
          <span className="mono">{s.ip}</span>, brDateTime(s.startedAt), brDateTime(s.lastActivity),
          ...(canManage ? [s.id === currentSessionId
            ? <span className="muted">Em uso</span>
            : <Button variant="ghost" icon="logout" onClick={() => end(s)} aria-label={`Encerrar sessão ${s.device}`}>Encerrar</Button>] : [])
        ])} />
    );
  };

  return (
    <div className="us-sessions-wrap">
      <div className="us-sessions-head">
        <p className="muted">{mine.length ? `${mine.length} ${mine.length === 1 ? 'sessão aberta' : 'sessões abertas'}` : 'Nenhuma sessão aberta.'}</p>
        {canManage && endable.length > 0 && <Button variant="danger" icon="logout" onClick={endAll}>{currentSessionId ? 'Encerrar as outras' : 'Encerrar todas'}</Button>}
      </div>
      {!canManage && <Hint icon="lock">Você pode ver as sessões, mas encerrar sessões de outros usuários exige a permissão “Encerrar sessões de outros usuários”.</Hint>}
      <h3 className="us-section-title"><Icon name="layout" size={16} />Computador</h3>
      {table('web')}
      <h3 className="us-section-title"><Icon name="phone" size={16} />Aplicativo</h3>
      {table('app')}
    </div>
  );
}
