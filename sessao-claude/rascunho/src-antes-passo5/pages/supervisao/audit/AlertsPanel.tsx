// Acessos fora do padrão: avisos abertos e vistos primeiro, resolvidos recolhidos.
import { forwardRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { api } from '../../../api';
import { useAuditActions, useCollection } from '../../../api/hooks';
import type { SecurityAlert, SecurityAlertKind } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Icon, TextAreaField } from '../../../components/ui';
import { securityAlertLabels } from '../../../lib/audit';
import { cx } from '../../../lib/core';
import { brClock, nowIso } from '../../../lib/dates';
import { errorText, whenText } from './shared';

type SimKind = Extract<SecurityAlertKind, 'new_location' | 'failed_logins' | 'off_hours' | 'many_downloads'>;
const simulations: Array<{ id: SimKind; label: string; hint: string }> = [
  { id: 'new_location', label: 'Login de local novo', hint: 'Marcos entra de uma cidade onde nunca entrou.' },
  { id: 'failed_logins', label: '5 senhas erradas', hint: 'Pedro erra a senha 5 vezes e a conta trava.' },
  { id: 'off_hours', label: 'Fora do horário', hint: 'Ana tenta entrar fora do horário permitido.' },
  { id: 'many_downloads', label: 'Muitos downloads', hint: 'Ana baixa mais cortes do que o limite por hora.' }
];

const statusOrder: Record<SecurityAlert['status'], number> = { open: 0, seen: 1, resolved: 2 };

function ReasonForm({ id, label, help, required, onSubmit }: { id: string; label: string; help: string; required?: boolean; onSubmit: (text: string) => void }) {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = String(new FormData(e.currentTarget).get('text') ?? '').trim();
    if (required && !text) return;
    onSubmit(text);
  };
  return <form id={id} onSubmit={submit}><TextAreaField name="text" label={label} help={help} required={required} rows={3} maxLength={500} /></form>;
}

export const AlertsPanel = forwardRef<HTMLDetailsElement, { open: boolean; onToggle: (open: boolean) => void; onPerson: (userId: string) => void }>(
  function AlertsPanel({ open, onToggle, onPerson }, ref) {
    const { data: alerts, isLoading } = useCollection('securityAlerts');
    const { data: users } = useCollection('users');
    const actions = useAuditActions();
    const { toast, openModal, closeModal } = useFeedback();
    const [busy, setBusy] = useState('');

    const sorted = [...alerts].sort((a, b) => statusOrder[a.status] - statusOrder[b.status] || Date.parse(b.at) - Date.parse(a.at));
    const active = sorted.filter(a => a.status !== 'resolved'), resolved = sorted.filter(a => a.status === 'resolved');
    const openCount = alerts.filter(a => a.status === 'open').length;
    const now = Date.parse(nowIso());
    const locked = (userId: string) => { const u = users.find(x => x.id === userId); return !!u?.lockedUntil && Date.parse(u.lockedUntil) > now ? u.lockedUntil : null; };

    const run = async (key: string, fn: () => Promise<unknown>, ok: string, fail: string) => {
      setBusy(key);
      try { await fn(); toast(ok, 'success'); } catch (err) { toast(errorText(err, fail), 'danger'); } finally { setBusy(''); }
    };

    const resolve = (a: SecurityAlert) => openModal({
      title: 'Resolver aviso',
      body: <><p className="sv-modal-lead">{securityAlertLabels[a.kind]} · {a.userName}<br /><span className="sv-muted">{a.text}</span></p>
        <ReasonForm id="sv-resolve-form" label="Observação" help="O que foi verificado. Fica guardado no registro." onSubmit={note => { closeModal(); void run(a.id, () => actions.setAlert(a.id, 'resolved', note), 'Aviso resolvido.', 'Não deu para resolver o aviso.'); }} /></>,
      footer: <><Button onClick={closeModal}>Cancelar</Button><Button variant="primary" type="submit" form="sv-resolve-form" icon="check">Resolver</Button></>
    });

    const unlock = (a: SecurityAlert) => openModal({
      title: `Destravar a conta de ${a.userName}`,
      body: <ReasonForm id="sv-unlock-form" label="Motivo" required help="Ex.: confirmei por telefone que foi a própria pessoa. Fica registrado quem destravou."
        onSubmit={reason => { closeModal(); void run(a.id, () => actions.unlock(a.userId, reason), 'Conta destravada.', 'Não deu para destravar a conta.'); }} />,
      footer: <><Button onClick={closeModal}>Cancelar</Button><Button variant="primary" type="submit" form="sv-unlock-form" icon="lock">Destravar conta</Button></>
    });

    const simulate = () => openModal({
      title: 'Simular acesso fora do padrão',
      body: <div className="sv-sim-list">
        <p className="sv-muted">Só na demonstração: gera os registros e o aviso, como aconteceria de verdade.</p>
        {simulations.map(s => (
          <button key={s.id} type="button" className="sv-sim" onClick={() => { closeModal(); void run('sim', () => actions.simulate!(s.id), 'Acesso simulado. O aviso apareceu na lista.', 'Não deu para simular.'); }}>
            <Icon name="alert" size={17} /><span><strong>{s.label}</strong><small>{s.hint}</small></span>
          </button>
        ))}
      </div>,
      footer: <Button onClick={closeModal}>Fechar</Button>
    });

    const renderItem = (a: SecurityAlert) => {
      const until = a.kind === 'failed_logins' && a.status !== 'resolved' ? locked(a.userId) : null;
      return (
        <li key={a.id} className={cx('sv-alert', `sv-alert-${a.status}`)}>
          <span className="sv-alert-icon"><Icon name={a.status === 'resolved' ? 'checkCircle' : 'alert'} size={18} /></span>
          <div className="sv-alert-body">
            <div className="sv-alert-top">
              <Badge tone={a.status === 'open' ? 'danger' : a.status === 'seen' ? 'warning' : 'neutral'}>{securityAlertLabels[a.kind] ?? a.kind}</Badge>
              <Link to={`/usuarios/${encodeURIComponent(a.userId)}`} className="sv-alert-person">{a.userName}</Link>
              <span className="sv-muted">{whenText(a.at)}{a.status === 'seen' && ' · visto'}</span>
            </div>
            <p>{a.text}</p>
            {until && <p className="sv-alert-lock"><Icon name="lock" size={14} />Conta travada até {brClock(until)}</p>}
            {a.status === 'resolved' && <p className="sv-muted">Resolvido por {a.resolvedBy ?? '—'}{a.resolvedAt && ` às ${whenText(a.resolvedAt)}`}{a.note && ` · “${a.note}”`}</p>}
            <div className="sv-alert-actions">
              <Button className="btn-sm" icon="search" onClick={() => onPerson(a.userId)}>Ver registros</Button>
              {a.status === 'open' && <Button className="btn-sm" variant="ghost" icon="eye" disabled={busy === a.id}
                onClick={() => void run(a.id, () => actions.setAlert(a.id, 'seen'), 'Marcado como visto.', 'Não deu para marcar.')}>Marcar como visto</Button>}
              {until && <Button className="btn-sm" icon="lock" disabled={busy === a.id} onClick={() => unlock(a)}>Destravar conta</Button>}
              {a.status !== 'resolved' && <Button className="btn-sm" variant="primary" icon="check" disabled={busy === a.id} onClick={() => resolve(a)}>Resolver</Button>}
            </div>
          </div>
        </li>
      );
    };

    return (
      <details ref={ref} id="sv-alerts" className="card sv-alerts" open={open} onToggle={e => onToggle(e.currentTarget.open)}>
        <summary className="card-header">
          <span className="sv-alerts-head">
            <h2 className="card-title"><Icon name="shield" size={18} />Acessos fora do padrão</h2>
            {!open && active[0] && <span className="sv-alerts-peek">{active[0].userName} · {securityAlertLabels[active[0].kind]}{active.length > 1 && ` e mais ${active.length - 1}`}</span>}
          </span>
          <span className="sv-alerts-sum">
            {openCount > 0 ? <Badge tone="danger">{openCount} {openCount === 1 ? 'aberto' : 'abertos'}</Badge> : active.length ? <Badge tone="warning">{active.length} {active.length === 1 ? 'visto' : 'vistos'}, sem resolver</Badge> : <Badge tone="success">Nada aberto</Badge>}
            <Icon name="chevron" size={17} />
          </span>
        </summary>
        <div className="card-body">
          <p className="sv-muted sv-alerts-intro">Login de local novo, senhas erradas, muitos downloads, fora do horário, dois lugares ao mesmo tempo e muitas câmeras abertas avisam o administrador.</p>
          {isLoading ? <p className="sv-muted">Carregando avisos…</p> : active.length ? <ul className="sv-alert-list">{active.map(renderItem)}</ul>
            : <p className="sv-alerts-none"><Icon name="checkCircle" size={17} />Nenhum aviso aberto.</p>}
          {resolved.length > 0 && (
            <details className="sv-resolved">
              <summary>Resolvidos ({resolved.length})</summary>
              <ul className="sv-alert-list">{resolved.map(renderItem)}</ul>
            </details>
          )}
          {api.mode === 'mock' && actions.simulate && (
            <div className="sv-sim-row"><Button variant="ghost" className="btn-sm" icon="play" disabled={busy === 'sim'} onClick={simulate}>Simular acesso fora do padrão</Button><span className="sv-muted">Demonstração</span></div>
          )}
        </div>
      </details>
    );
  });
