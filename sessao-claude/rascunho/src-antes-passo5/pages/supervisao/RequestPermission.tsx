// Botão "Pedir permissão": aparece onde uma ação está bloqueada pelo perfil. Abre uma janela com o motivo
// e manda o pedido ao administrador da empresa (Solicitações de acesso → "Que pedi").
import { useState } from 'react';
import { useRequestActions, useSession } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Button, TextAreaField } from '../../components/ui';
import { allPermissions } from '../../lib/permissions';

export function RequestPermissionButton({ permission, label = 'Pedir permissão', variant = 'ghost' }: { permission: string; label?: string; variant?: 'ghost' | 'secondary' }) {
  const { openModal } = useFeedback();
  const { data: session } = useSession();
  // Sem empresa (equipe NUVMI ou parceiro) não há a quem pedir pela tela.
  if (!session?.user.companyId) return null;
  const perm = allPermissions.find(p => p.id === permission);
  return (
    <Button variant={variant} icon="key" onClick={() => openModal({ title: 'Pedir permissão', body: <RequestForm permission={permission} label={perm?.label ?? permission} help={perm?.help} /> })}>
      {label}
    </Button>
  );
}

function RequestForm({ permission, label, help }: { permission: string; label: string; help?: string }) {
  const { toast, closeModal } = useFeedback();
  const { createPermission } = useRequestActions();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (reason.trim().length < 5) { toast('Explique em poucas palavras para que você precisa.', 'warning'); document.getElementById('rp-reason')?.focus(); return; }
    setBusy(true);
    try {
      const r = await createPermission(permission, reason);
      toast(`Pedido ${r.number} enviado ao administrador.`, 'success');
      closeModal();
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível enviar o pedido.', 'danger'); }
    finally { setBusy(false); }
  };
  return (
    <div className="section-stack">
      <p><strong>{label}</strong>{help ? <><br /><span className="muted">{help}</span></> : null}</p>
      <TextAreaField id="rp-reason" label="Para que você precisa?" value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={500}
        placeholder="Ex.: preciso enviar cortes à administradora" required />
      <p className="muted">O administrador da empresa decide. O pedido e a resposta ficam no registro de atividades.</p>
      <div className="pl-form-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="primary" icon="send" disabled={busy} onClick={send}>{busy ? 'Enviando…' : 'Enviar pedido'}</Button>
      </div>
    </div>
  );
}
