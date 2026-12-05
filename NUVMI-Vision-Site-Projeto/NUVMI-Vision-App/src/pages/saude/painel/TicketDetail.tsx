// Janela do chamado (/saude?chamado=<id>): fatos, andamento, histórico de notas e atualização.
// "Resolvido" só fecha de verdade quando a verificação da câmera passa; até lá fica "aguardando verificação".
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useHealthActions } from '../../../api/hooks';
import type { Ticket, TicketStatus } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Icon, SelectField, TextAreaField } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { agoText, ticketIsMine, ticketStatusLabels } from '../../../lib/health';
import { cx } from '../../../lib/core';
import { ProblemBadge, shortWhen } from '../shared';
import type { HealthData } from './useHealthData';

export const ticketTone: Record<TicketStatus, 'warning' | 'info' | 'neutral' | 'success'> = { open: 'warning', on_way: 'info', verifying: 'neutral', resolved: 'success' };

const steps: Array<{ id: TicketStatus; label: string }> = [{ id: 'open', label: 'Aberto' }, { id: 'on_way', label: 'Técnico a caminho' }, { id: 'resolved', label: 'Resolvido' }];
const stepIndex = (s: TicketStatus) => (s === 'open' ? 0 : s === 'on_way' ? 1 : 2);

export function useCanUpdateTicket() {
  const { can, tier } = useMyPermissions();
  return (t: Ticket, me: { id?: string; resellerId?: string | null } | undefined) => tier === 'plataforma' || (!!me && ticketIsMine(t, me)) || can('health.tickets');
}

export function TicketDialog({ id, data, onClose }: { id: string; data: HealthData; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const ticket = data.tickets.find(t => t.id === id);
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('.icon-button')?.focus());
    return () => { document.body.style.overflow = ''; document.removeEventListener('keydown', onKey); };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section ref={ref} className="modal modal-wide hl-ticket" role="dialog" aria-modal="true" aria-labelledby="hl-ticket-title">
        <header className="modal-header">
          <h2 id="hl-ticket-title">{ticket ? `Chamado #${ticket.number}` : 'Chamado'}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Fechar janela"><Icon name="x" size={20} /></button>
        </header>
        <div className="modal-body">
          {ticket ? <TicketBody ticket={ticket} data={data} />
            : <p className="muted">{data.loading ? 'Carregando…' : 'Este chamado não existe ou está fora do que você pode ver.'}</p>}
        </div>
      </section>
    </div>
  );
}

function TicketBody({ ticket: t, data }: { ticket: Ticket; data: HealthData }) {
  const { toast } = useFeedback();
  const { updateTicket } = useHealthActions();
  const canUpdate = useCanUpdateTicket()(t, data.user ?? undefined);
  const [status, setStatus] = useState<TicketStatus | ''>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const problems = data.problems.filter(p => t.problemIds.includes(p.id));
  const company = data.company(t.companyId);
  const current = stepIndex(t.status);

  const save = async () => {
    if (!status && !note.trim()) { toast('Escreva uma observação ou mude a situação.', 'warning'); document.getElementById('hl-tk-note')?.focus(); return; }
    setBusy(true);
    try {
      const out = await updateTicket(t.id, { status: status || undefined, note });
      if (status === 'resolved' && out.status === 'verifying') toast('Marcado como resolvido. Fica "aguardando verificação" e fecha sozinho quando a câmera voltar ao normal.', 'info');
      else toast(`Chamado #${out.number}: ${ticketStatusLabels[out.status].toLowerCase()}.`, 'success');
      setStatus(''); setNote('');
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível atualizar o chamado.', 'danger'); }
    finally { setBusy(false); }
  };

  return (
    <div className="section-stack">
      <div className="hl-tk-head">
        <strong>{t.title}</strong>
        <Badge tone={ticketTone[t.status]}>{ticketStatusLabels[t.status]}</Badge>
      </div>

      <ol className="hl-steps" aria-label="Andamento">
        {steps.map((s, i) => (
          <li key={s.id} className={cx(i < current && 'done', i === current && 'now')}>
            <span className="hl-step-dot">{i < current || t.status === 'resolved' ? <Icon name="check" size={12} /> : i + 1}</span>
            <span>{s.id === 'resolved' && t.status === 'verifying' ? 'Verificando' : s.label}</span>
          </li>
        ))}
      </ol>
      {t.status === 'verifying' && (
        <div className="callout callout-info"><Icon name="clock" size={16} /><p>Marcado como resolvido, mas a verificação da câmera ainda não passou. O chamado fecha sozinho quando a câmera voltar ao normal.</p></div>
      )}

      <dl className="hl-ticket-facts">
        <div><dt>{t.cameraIds.length > 1 ? 'Câmeras' : 'Câmera'}</dt><dd>{t.cameraIds.map((cid, i) => { const c = data.camera(cid); return <span key={cid}>{i > 0 && ', '}{c ? <Link className="link" to={`/cameras/${cid}?aba=saude`}>{c.name}</Link> : cid}</span>; })}{company ? ` · ${company.name}` : ''}</dd></div>
        <div><dt>Problema</dt><dd className="hl-tk-probs">{problems.length ? problems.map(p => (
          <span key={p.id}><ProblemBadge check={p.check} severity={p.severity} muted={!!p.until} /> {p.until ? `voltou ${shortWhen(p.until)}` : `desde ${shortWhen(p.since)}`}</span>
        )) : '—'}</dd></div>
        <div><dt>Para</dt><dd>{t.assignee.name} <span className="muted">({t.assignee.kind === 'partner' ? 'integrador' : 'técnico'})</span></dd></div>
        <div><dt>Aberto</dt><dd>{shortWhen(t.openedAt)} por {t.openedByName} · {agoText(t.openedAt, data.now)}</dd></div>
        {t.lastGoodAt && <div><dt>Última imagem boa</dt><dd>{shortWhen(t.lastGoodAt)} (anexada ao chamado)</dd></div>}
        {t.resolvedAt && <div><dt>Resolvido</dt><dd>{shortWhen(t.resolvedAt)}</dd></div>}
      </dl>

      <div>
        <h3 className="hl-h3">Histórico</h3>
        <ol className="hl-notes">
          {[...t.notes].reverse().map((n, i) => (
            <li key={i}>
              <div className="hl-note-meta"><strong>{n.byName}</strong><span>{shortWhen(n.at)}</span>{n.status && <Badge tone={ticketTone[n.status]}>{ticketStatusLabels[n.status]}</Badge>}</div>
              <p>{n.text}</p>
            </li>
          ))}
        </ol>
      </div>

      {canUpdate && t.status !== 'resolved' && (
        <div className="hl-tk-update">
          <h3 className="hl-h3">Atualizar</h3>
          <SelectField id="hl-tk-status" label="Situação" value={status} onChange={e => setStatus(e.target.value as TicketStatus | '')}
            options={[{ value: '', label: `Manter: ${ticketStatusLabels[t.status]}` },
              ...(['open', 'on_way', 'resolved'] as TicketStatus[]).filter(s => s !== t.status && !(s === 'resolved' && t.status === 'verifying')).map(s => ({ value: s, label: ticketStatusLabels[s] }))]} />
          {status === 'resolved' && <p className="muted hl-small">Se a câmera ainda estiver com problema, o chamado fica "aguardando verificação" e fecha sozinho quando ela voltar.</p>}
          <TextAreaField id="hl-tk-note" label="Nota" value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={600} placeholder="Ex.: técnico chega às 17:00" />
          <div className="hl-form-actions"><Button variant="primary" icon="save" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar'}</Button></div>
        </div>
      )}
      {!canUpdate && t.status !== 'resolved' && <p className="muted hl-small">Só quem cuida do chamado ou tem a permissão "Abrir e atualizar chamados" pode mudar a situação.</p>}
    </div>
  );
}
