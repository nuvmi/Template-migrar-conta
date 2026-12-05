// "Entrar como este usuário" (suporte) e o histórico de quem entrou como a pessoa.
// A regra de quem pode entrar como quem fica em lib/impersonation.ts.
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useAuthActions, useCollection, useSession } from '../../../api/hooks';
import type { AuditEntry, User } from '../../../api/types';
import { ApiError } from '../../../api/client';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, EmptyState } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { HOME } from '../../../layout/navigation';
import { REASON_MAX, impersonationBlock, reasonProblem } from '../../../lib/impersonation';
import { isDemo } from '../shared';
import { Hint } from './common';

function ReasonForm({ user, onDone }: { user: User; onDone: () => void }) {
  const { impersonate } = useAuthActions();
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function go(e: React.FormEvent) {
    e.preventDefault();
    const problem = reasonProblem(reason);
    if (problem) { setError(problem); document.getElementById('imp-reason')?.focus(); return; }
    setBusy(true);
    try {
      await impersonate(user.id, reason.trim());
      onDone();
      navigate(HOME);
      toast(`Você está vendo o sistema como ${user.name}.`, 'success');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível entrar como este usuário. Tente novamente.');
    } finally { setBusy(false); }
  }

  return (
    <form className="us-imp-form" onSubmit={go} noValidate>
      <p>Você vai ver o sistema exatamente como <strong>{user.name}</strong> vê: as mesmas telas, câmeras e permissões. Tudo o que fizer fica registrado em seu nome e no histórico de suporte.</p>
      <div className="field">
        <label className="field-label" htmlFor="imp-reason">Motivo <span className="required">*</span></label>
        <textarea id="imp-reason" className="field-control" value={reason} maxLength={REASON_MAX} autoFocus
          aria-invalid={!!error} aria-describedby="imp-reason-help"
          onChange={e => { setReason(e.target.value); setError(null); }} placeholder="Ex.: conferir por que a câmera da garagem não aparece no mosaico." />
        <p id="imp-reason-help" className="field-help">{error ? <span className="us-error" role="alert">{error}</span> : 'Fica no histórico e é visto por quem administra a conta.'}</p>
      </div>
      {isDemo() && <Hint>Nos dados de exemplo a troca vale só neste navegador.</Hint>}
      <div className="form-actions">
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary" icon="user" disabled={busy}>Entrar como {user.name.split(' ')[0]}</Button>
      </div>
    </form>
  );
}

/** Botão da ficha do usuário. Some para quem não tem a permissão; fica desligado (com o motivo) quando a regra não deixa. */
export function ImpersonateButton({ user }: { user: User }) {
  const me = useMyPermissions();
  const { data: session } = useSession();
  const { data: companies } = useCollection('companies');
  const { openModal, closeModal } = useFeedback();
  if (!me.can('users.impersonate') || !session || me.userId === user.id) return null;
  const s = session.user;
  const block = impersonationBlock({ id: s.id ?? '', tier: s.tier ?? 'plataforma', companyId: s.companyId, resellerId: s.resellerId, permissions: me.list }, user, companies, !!session.impersonator);
  return (
    <Button icon="user" disabled={!!block} title={block ?? undefined} aria-describedby={block ? 'imp-block' : undefined}
      onClick={() => openModal({ title: `Entrar como ${user.name}`, body: <ReasonForm user={user} onDone={closeModal} /> })}>
      Entrar como este usuário
      {block && <span id="imp-block" className="sr-only">: {block}</span>}
    </Button>
  );
}

const fmt = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
const actionLabel: Record<string, { label: string; tone: 'info' | 'neutral' }> = {
  'impersonation.start': { label: 'Entrou como', tone: 'info' },
  'impersonation.end': { label: 'Voltou', tone: 'neutral' }
};

/** Quem entrou como a pessoa (ou como quem a pessoa entrou), do mais recente ao mais antigo. */
export function SupportHistory({ user }: { user: User }) {
  const { data: audit, isLoading } = useCollection('audit');
  const rows = audit.filter(a => a.targetId === user.id || a.actorId === user.id)
    .sort((a, b) => b.at.localeCompare(a.at));
  if (isLoading) return null;
  if (!rows.length) return <EmptyState title="Nenhum acesso de suporte" description={`Ninguém entrou como ${user.name} até agora.`} />;
  return (
    <div className="table-wrap">
      <table className="data-table">
        <caption className="sr-only">Histórico de suporte de {user.name}</caption>
        <thead><tr><th scope="col">Quando</th><th scope="col">O quê</th><th scope="col">Quem</th><th scope="col">Motivo</th></tr></thead>
        <tbody>
          {rows.map((a: AuditEntry) => {
            const meta = actionLabel[a.action] ?? { label: a.action, tone: 'neutral' as const };
            return (
              <tr key={a.id}>
                <td>{fmt(a.at)}</td>
                <td><Badge tone={meta.tone}>{meta.label}</Badge></td>
                <td>{a.actorId === user.id ? <>{user.name} → {a.targetName}</> : <>{a.actorName} → {a.targetName}</>}</td>
                <td className="us-imp-reason">{a.reason}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
