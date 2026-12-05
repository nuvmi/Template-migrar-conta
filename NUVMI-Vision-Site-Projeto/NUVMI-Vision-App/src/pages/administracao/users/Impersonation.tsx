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
import { ActivityFeed } from '../../supervisao/ActivityFeed';
import { brDateTime } from '../../../lib/dates';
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

const fmt = (iso: string) => brDateTime(iso);
const kinds: Record<string, { label: string; tone: 'info' | 'neutral' }> = {
  'impersonation.start': { label: 'Início', tone: 'info' },
  'impersonation.end': { label: 'Fim', tone: 'neutral' }
};
const minutesBetween = (a: string, b: string) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 60_000));

/**
 * Quem entrou como a pessoa (ou como quem a pessoa entrou), do mais recente ao mais antigo,
 * e o que foi feito "pelo suporte" na conta dela (registros com viaSupport).
 */
export function SupportHistory({ user }: { user: User }) {
  const { data: audit, isLoading } = useCollection('audit');
  if (isLoading) return null;
  const rows = audit.filter(a => a.category === 'support' && (a.targetId === user.id || a.actorId === user.id))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.seq - a.seq);
  const bySupport = audit.filter(a => a.viaSupport && a.actorId === user.id);
  /** Para o "Fim": quanto tempo durou, pelo "Início" anterior da mesma pessoa no mesmo usuário. */
  const duration = (end: AuditEntry) => {
    const start = rows.find(r => r.action === 'impersonation.start' && r.actorId === end.actorId && r.targetId === end.targetId && Date.parse(r.at) <= Date.parse(end.at));
    return start ? ` · ${minutesBetween(start.at, end.at)} min` : '';
  };
  return (
    <div className="at-support">
      {rows.length ? (
        <div className="table-wrap">
          <table className="data-table">
            <caption className="sr-only">Entradas do suporte na conta de {user.name}</caption>
            <thead><tr><th scope="col">Quando</th><th scope="col">O quê</th><th scope="col">Quem → como quem</th><th scope="col">Motivo</th></tr></thead>
            <tbody>
              {rows.map((a: AuditEntry) => {
                const meta = kinds[a.action] ?? { label: a.text, tone: 'neutral' as const };
                return (
                  <tr key={a.id}>
                    <td className="mono">{fmt(a.at)}</td>
                    <td><Badge tone={meta.tone}>{meta.label}</Badge>{a.action === 'impersonation.end' && <small className="muted">{' '}{duration(a).replace(' · ', 'durou ')}</small>}</td>
                    <td>{a.actorName} → {a.targetName}</td>
                    <td className="us-imp-reason">{a.reason || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="Nenhum acesso de suporte" description={`Ninguém entrou como ${user.name} até agora.`} />}
      <section>
        <h3>Feito pelo suporte na conta de {user.name.split(' ')[0]}</h3>
        <ActivityFeed entries={bySupport} limit={10} label={`Feito pelo suporte como ${user.name}`}
          emptyTitle="Nada feito pelo suporte" emptyText="Enquanto o suporte estiver na conta, cada ação aparece aqui com o selo “pelo suporte”." />
      </section>
    </div>
  );
}
