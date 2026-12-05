// Pedido aberto: dados do pedido e, conforme quem olha, a decisão (aprovar, só um corte, recusar),
// a decisão já tomada (com "Revogar") ou a situação para quem pediu (com "Cancelar pedido").
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useCollection, useRequestActions } from '../../../api/hooks';
import type { AccessMode, AccessRequest, Camera, Group } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon, SelectField, TextAreaField } from '../../../components/ui';
import { brDateTime } from '../../../lib/dates';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { faceRequestEligible } from '../../../lib/search';
import { rolePresets } from '../../../lib/permissions';
import { accessDurations, effectiveStatus, grantState, kindLabels, modeLabels, desiredDurations } from '../../../lib/requests';
import {
  Facts, whoText, StatusBadge, ToggleGroup, VerifiedBadge, askText, bytesText, fullDateTime, hoursText, isDemo, modesText, periodText, permissionInfo, whenText
} from './shared';

const errText = (err: unknown, fallback: string) => (err instanceof Error && err.message ? err.message : fallback);

export function RequestDetail({ r, now, decides, meId, cameras, groups, onBack }: {
  r: AccessRequest; now: string; decides: boolean; meId: string; cameras: Camera[]; groups: Group[]; onBack?: () => void;
}) {
  const { markSeen } = useRequestActions();
  const status = effectiveStatus(r, now);
  const mine = r.requester.userId === meId;
  const seenOnce = useRef('');

  // Abrir um pedido pendente que eu decido marca como visto (some o "nova").
  useEffect(() => {
    if (decides && status === 'pending' && !r.seenAt && seenOnce.current !== r.id) {
      seenOnce.current = r.id;
      markSeen(r.id).catch(() => { /* não trava a tela */ });
    }
  }, [decides, status, r.id, r.seenAt, markSeen]);

  const { can } = useMyPermissions();
  // Passo 8: pedido de autoridade aprovado, verificado e com documento permite buscar a pessoa por foto (só com a permissão).
  const faceSearch = faceRequestEligible(r) && can('search.faces');
  const camName = (id: string) => cameras.find(c => c.id === id)?.name ?? id;
  const desired = r.desiredHours === null ? null : desiredDurations.find(d => d.hours === r.desiredHours)?.label ?? hoursText(r.desiredHours);

  return (
    <article className="sl-detail" aria-labelledby="sl-detail-title">
      {onBack && <button type="button" className="back-link sl-back" onClick={onBack}><Icon name="chevronLeft" size={15} /> Voltar para a lista</button>}
      <header className="sl-detail-head">
        <div className="sl-detail-eyebrow"><span className="mono">PEDIDO Nº {r.number}</span><span>{kindLabels[r.kind]}</span></div>
        <div className="sl-detail-title-row">
          <h2 id="sl-detail-title">{r.requester.name} <span>{askText(r)}</span></h2>
          <StatusBadge r={r} now={now} />
        </div>
        <p className="sl-detail-sub">
          Enviado {whenText(r.createdAt, now)} por {r.requester.name}{r.requester.organization && r.requester.organization !== r.requester.name ? ` (${r.requester.organization})` : ''}
          {status === 'pending' && <> · sem resposta o pedido expira {whenText(r.expiresAt, now).replace(/^hoje /, '')}</>}
        </p>
        {r.requester.verified && <VerifiedBadge />}
      </header>

      <section className="sl-block" aria-label="O que foi pedido">
        {r.kind === 'camera' && (
          <Facts items={[
            ['Câmeras', <ul className="sl-chips">{r.cameraIds.map(id => <li key={id}><Icon name="camera" size={13} />{camName(id)}</li>)}</ul>],
            ['O que quer', r.wants.map(w => modeLabels[w]).join(', ')],
            !!r.period && ['Período', `${brDateTime(r.period.start)} até ${brDateTime(r.period.end)}`],
            ['Motivo', r.reason],
            !!r.attachments.length && ['Anexo', <ul className="sl-files">{r.attachments.map(a => <li key={a.name}><Icon name="file" size={14} />{a.name} <small>{bytesText(a.bytes)}</small></li>)}</ul>],
            ['Prazo desejado', desired ?? 'Não informou']
          ]} />
        )}
        {r.kind === 'permission' && (
          <Facts items={[
            ['Permissão', <><strong>{permissionInfo(r.permission)?.label ?? r.permission}</strong>{permissionInfo(r.permission)?.help && <span className="sl-help">{permissionInfo(r.permission)!.help}</span>}</>],
            ['Quem pede', whoText(r)],
            ['Motivo', r.reason || 'Não informou']
          ]} />
        )}
        {r.kind === 'account' && (
          <Facts items={[
            ['Nome', r.requester.name],
            ['E-mail', r.requester.email],
            ['Telefone', r.requester.phone || 'Não informou'],
            ['Quem é', r.account?.role || '—'],
            ['Empresa', r.requester.organization],
            ['Motivo', r.reason || 'Não informou']
          ]} />
        )}
        {r.kind === 'retention' && (
          <Facts items={[
            ['Câmera', <ul className="sl-chips">{r.cameraIds.map(id => <li key={id}><Icon name="camera" size={13} />{camName(id)}</li>)}</ul>],
            ['Dias pedidos', r.retention ? <><strong>{r.retention.days} dias</strong> de gravação guardada</> : '—'],
            ['Plano', r.retention ? `${r.retention.planDays} dias (${r.retention.days - r.retention.planDays} dias acima)` : '—'],
            ['Quem pediu', `${whoText(r)}${r.requester.email ? ` · ${r.requester.email}` : ''}`],
            ['Motivo', r.reason || 'Não informou']
          ]} />
        )}
        {r.kind === 'retention' && status === 'pending' && <p className="sl-note">Até a aprovação, a câmera guarda os dias do plano. Quem decide é o parceiro que atende a empresa (ou a NUVMI).</p>}
        {isDemo() && !!r.attachments.length && <p className="sl-note">Na demonstração o anexo é só ilustrativo: nenhum arquivo foi enviado.</p>}
      </section>

      {mine ? <MinePanel r={r} now={now} />
        : decides && status === 'pending' ? <DecidePanel r={r} groups={groups} />
          : r.decision || r.revoked ? <DecisionView r={r} now={now} decides={decides} />
            : status === 'expired' ? <p className="sl-note">Este pedido expirou sem resposta. Quem pediu pode enviar outro.</p>
              : <p className="sl-note">Aguardando a decisão de quem cuida destas câmeras.</p>}
      {faceSearch && (
        <section className="sl-block br-request-face" aria-label="Busca de pessoa por foto">
          <p className="sl-note">O pedido tem documento anexado e foi aprovado: dá para buscar a pessoa do pedido por foto, com motivo e registro.</p>
          <div className="sl-actions">
            <Button icon="face" to={`/busca/rosto?pedido=${encodeURIComponent(r.id)}`}>Buscar pessoa por foto</Button>
          </div>
        </section>
      )}
    </article>
  );
}

/* ---------- Decidir ---------- */

function nearestDuration(desired: number | null): number | null {
  if (desired === null) return 168;
  const numeric = accessDurations.filter(d => d.hours !== null) as Array<{ hours: number }>;
  return numeric.reduce((best, d) => (Math.abs(d.hours - desired) < Math.abs(best - desired) ? d.hours : best), numeric[0].hours);
}

function DecidePanel({ r, groups }: { r: AccessRequest; groups: Group[] }) {
  if (r.kind === 'camera') return <CameraDecision r={r} />;
  if (r.kind === 'permission') return <SimpleDecision r={r} approveLabel="Aprovar permissão" note="A permissão entra no perfil da pessoa na hora. Dá para tirar depois em Usuários." />;
  if (r.kind === 'retention') return <SimpleDecision r={r} approveLabel={r.retention ? `Aprovar ${r.retention.days} dias` : 'Aprovar'}
    success={`${r.retention?.days ?? ''} dias aprovados. A câmera já guarda esse tempo.`}
    note={`A câmera passa a guardar ${r.retention?.days ?? ''} dias na hora. Os dias acima do plano (${r.retention?.planDays ?? ''}) entram na cobrança do parceiro.`} />;
  return <AccountDecision r={r} groups={groups.filter(g => g.companyId === r.companyId)} />;
}

function useReject(r: AccessRequest) {
  const { openModal } = useFeedback();
  return () => openModal({ title: `Recusar o pedido ${r.number}`, body: <RejectForm r={r} /> });
}

function RejectForm({ r }: { r: AccessRequest }) {
  const { closeModal, toast } = useFeedback();
  const { decide } = useRequestActions();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (note.trim().length < 5) { setError('Escreva o motivo da recusa: quem pediu vai ver.'); document.getElementById('sl-reject-note')?.focus(); return; }
    setBusy(true);
    try {
      await decide(r.id, { outcome: 'reject', granted: [], hours: null, note });
      toast(`Pedido ${r.number} recusado. ${r.requester.name} vê o motivo.`, 'success');
      closeModal();
    } catch (err) { setError(errText(err, 'Não foi possível recusar.')); }
    finally { setBusy(false); }
  };
  return (
    <div className="section-stack">
      <TextAreaField id="sl-reject-note" label="Motivo da recusa" required rows={3} maxLength={500} value={note}
        onChange={e => { setNote(e.target.value); setError(''); }} aria-invalid={!!error} aria-describedby="sl-reject-err"
        placeholder="Ex.: câmera interna; peça à administração um corte do horário" />
      <p id="sl-reject-err" className="sl-error" role="alert">{error}</p>
      <p className="muted">Quem pediu vê este motivo. A recusa fica no Registro de atividades.</p>
      <div className="sl-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="danger" icon="x" disabled={busy} onClick={send}>{busy ? 'Recusando…' : 'Recusar pedido'}</Button>
      </div>
    </div>
  );
}

function CameraDecision({ r }: { r: AccessRequest }) {
  const { decide } = useRequestActions();
  const { toast, confirm } = useFeedback();
  const reject = useReject(r);
  const hasPeriod = !!r.period;
  const initial = (): AccessMode[] => {
    const wanted = r.wants.filter(m => m !== 'download' && (m === 'live' || hasPeriod));
    return wanted.length ? wanted : [hasPeriod ? 'recording' : 'live'];
  };
  const [granted, setGranted] = useState<AccessMode[]>(initial);
  const [hours, setHours] = useState<number | null>(() => nearestDuration(r.desiredHours));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const scope: Array<{ value: AccessMode; label: string; disabled?: boolean; hint?: string }> = [
    ...(hasPeriod ? [{ value: 'recording' as const, label: 'Só o período pedido' }] : []),
    { value: 'live', label: hasPeriod ? 'Ao vivo também' : 'Ao vivo' },
    ...(hasPeriod ? [{ value: 'download' as const, label: 'Permitir baixar' }] : [])
  ];
  const toggle = (m: AccessMode) => setGranted(g => {
    const next = g.includes(m) ? g.filter(x => x !== m) : [...g, m];
    // Baixar só faz sentido com a gravação do período.
    if (m === 'download' && !g.includes('download') && !next.includes('recording')) next.push('recording');
    if (m === 'recording' && g.includes('recording')) return next.filter(x => x !== 'download');
    return next;
  });

  const approve = async () => {
    if (!granted.length) { toast('Escolha o que liberar.', 'warning'); return; }
    setBusy(true);
    try {
      await decide(r.id, { outcome: 'access', granted, hours, note });
      toast(`Acesso liberado para ${r.requester.name}${hours === null ? ' até você revogar' : ` por ${hoursText(hours)}`}.`, 'success');
    } catch (err) { toast(errText(err, 'Não foi possível aprovar.'), 'danger'); }
    finally { setBusy(false); }
  };
  const clipOnly = () => confirm({
    title: 'Enviar só um corte?',
    body: `Geramos um corte de ${periodText(r.period)} das câmeras pedidas, com protocolo e código de integridade, e enviamos a ${r.requester.name}. A pessoa não recebe acesso às câmeras.`,
    label: 'Gerar e enviar corte',
    onConfirm: async () => {
      try {
        await decide(r.id, { outcome: 'clip', granted: [], hours: null, note });
        toast(`Corte gerado e enviado a ${r.requester.name}.`, 'success');
      } catch (err) { toast(errText(err, 'Não foi possível gerar o corte.'), 'danger'); }
    }
  });

  return (
    <section className="sl-block sl-decide" aria-labelledby="sl-decide-title">
      <h3 id="sl-decide-title">Se aprovar, liberar</h3>
      <div className="sl-choice">
        <span className="sl-choice-label" id="sl-scope-label">O que liberar</span>
        <ToggleGroup label="O que liberar" options={scope} isOn={m => granted.includes(m)} onToggle={toggle} />
      </div>
      <div className="sl-choice">
        <span className="sl-choice-label">Por quanto tempo</span>
        <ToggleGroup label="Por quanto tempo" options={accessDurations.map(d => ({ value: d.hours, label: d.label }))} isOn={h => h === hours} onToggle={setHours} single />
      </div>
      <TextAreaField id="sl-approve-note" label="Recado para quem pediu (opcional)" rows={2} className="sl-short-area" maxLength={300} value={note} onChange={e => setNote(e.target.value)} />
      <p className="sl-explain"><Icon name="lock" size={15} />A pessoa recebe um link que só abre essas câmeras e esse período. Tudo o que ela assistir entra no Registro de atividades.</p>
      <div className="sl-actions sl-actions-main">
        <Button variant="primary" icon="check" disabled={busy || !granted.length} onClick={approve}>{busy ? 'Aprovando…' : 'Aprovar com estas condições'}</Button>
        {hasPeriod && <Button icon="film" onClick={clipOnly}>Enviar só um corte</Button>}
        <Button variant="ghost" icon="x" className="sl-reject" onClick={reject}>Recusar com motivo</Button>
      </div>
      {hasPeriod && <p className="sl-note"><strong>Enviar só um corte</strong> é a opção mais segura para a polícia: gera o vídeo do período com protocolo e código de integridade, sem dar acesso às câmeras.</p>}
    </section>
  );
}

function SimpleDecision({ r, approveLabel, note, success }: { r: AccessRequest; approveLabel: string; note: string; success?: string }) {
  const { decide } = useRequestActions();
  const { toast } = useFeedback();
  const reject = useReject(r);
  const [busy, setBusy] = useState(false);
  const approve = async () => {
    setBusy(true);
    try { await decide(r.id, { outcome: 'access', granted: [], hours: null, note: '' }); toast(success ?? `Permissão liberada para ${r.requester.name}.`, 'success'); }
    catch (err) { toast(errText(err, 'Não foi possível aprovar.'), 'danger'); }
    finally { setBusy(false); }
  };
  return (
    <section className="sl-block sl-decide" aria-labelledby="sl-decide-title">
      <h3 id="sl-decide-title">Decidir</h3>
      <p className="sl-explain"><Icon name="info" size={15} />{note}</p>
      <div className="sl-actions sl-actions-main">
        <Button variant="primary" icon="check" disabled={busy} onClick={approve}>{busy ? 'Aprovando…' : approveLabel}</Button>
        <Button variant="ghost" icon="x" className="sl-reject" onClick={reject}>Recusar com motivo</Button>
      </div>
    </section>
  );
}

const accountRoles = ['resident', 'viewer', 'operator', 'coordinator'] as const;

function AccountDecision({ r, groups }: { r: AccessRequest; groups: Group[] }) {
  const { decide } = useRequestActions();
  const { toast } = useFeedback();
  const reject = useReject(r);
  const [role, setRole] = useState<string>('resident');
  const [groupId, setGroupId] = useState('');
  const [busy, setBusy] = useState(false);
  const approve = async () => {
    setBusy(true);
    try {
      await decide(r.id, { outcome: 'access', granted: [], hours: null, note: '', role, groupId: groupId || null });
      toast(`Conta aprovada. ${r.requester.name} recebe o convite em ${r.requester.email}.`, 'success');
    } catch (err) { toast(errText(err, 'Não foi possível aprovar.'), 'danger'); }
    finally { setBusy(false); }
  };
  return (
    <section className="sl-block sl-decide" aria-labelledby="sl-decide-title">
      <h3 id="sl-decide-title">Se aprovar</h3>
      <div className="form-grid sl-grid">
        <SelectField id="sl-role" label="Perfil" value={role} onChange={e => setRole(e.target.value)}
          options={accountRoles.map(v => ({ value: v, label: rolePresets[v].label }))} help={rolePresets[role as keyof typeof rolePresets]?.description} />
        <SelectField id="sl-group" label="Grupo (opcional)" value={groupId} onChange={e => setGroupId(e.target.value)}
          options={[{ value: '', label: 'Sem grupo' }, ...groups.map(g => ({ value: g.id, label: g.name }))]} help="Define quais câmeras a pessoa vê." />
      </div>
      <p className="sl-explain"><Icon name="mail" size={15} />A pessoa recebe o convite por e-mail{isDemo() ? ' (na demonstração nenhum e-mail é enviado)' : ''}.</p>
      <div className="sl-actions sl-actions-main">
        <Button variant="primary" icon="check" disabled={busy} onClick={approve}>{busy ? 'Aprovando…' : 'Aprovar e enviar convite'}</Button>
        <Button variant="ghost" icon="x" className="sl-reject" onClick={reject}>Recusar com motivo</Button>
      </div>
    </section>
  );
}

/* ---------- Decisão tomada ---------- */

function grantUntilText(r: AccessRequest) {
  const until = r.decision?.accessUntil;
  return until ? `até ${fullDateTime(until)}` : 'até ser revogado';
}

function DecisionView({ r, now, decides }: { r: AccessRequest; now: string; decides: boolean }) {
  const d = r.decision;
  const { revoke } = useRequestActions();
  const { confirm, toast } = useFeedback();
  const { data: clips } = useCollection('clips');
  const { data: groups } = useCollection('groups');
  const state = grantState(r, now);
  const clip = d?.clipId ? clips.find(c => c.id === d.clipId) : undefined;
  const cancelled = d?.outcome === 'reject' && d.byId === r.requester.userId;

  const doRevoke = () => confirm({
    title: 'Revogar este acesso?',
    body: `${r.requester.name} perde o acesso na hora, mesmo se estiver assistindo. O que já foi visto continua no Registro de atividades.`,
    label: 'Revogar agora', danger: true,
    onConfirm: async () => {
      try { await revoke(r.id); toast('Acesso revogado.', 'success'); }
      catch (err) { toast(errText(err, 'Não foi possível revogar.'), 'danger'); }
    }
  });

  const outcome = !d ? '' : cancelled ? 'Cancelado por quem pediu'
    : d.outcome === 'reject' ? 'Recusado'
      : d.outcome === 'clip' ? 'Enviado só um corte (sem acesso às câmeras)'
        : r.kind === 'camera' ? 'Acesso liberado'
          : r.kind === 'permission' ? 'Permissão liberada'
            : r.kind === 'retention' ? `${r.retention?.days ?? ''} dias de gravação aprovados` : 'Conta aprovada · convite enviado';

  return (
    <section className={`sl-block sl-decision sl-decision-${state === 'active' ? 'active' : d?.outcome === 'reject' || state === 'revoked' ? 'off' : 'done'}`} aria-labelledby="sl-decision-title">
      <h3 id="sl-decision-title">Decisão</h3>
      {d && (
        <Facts items={[
          ['Resultado', <strong>{outcome}</strong>],
          [cancelled ? 'Quando' : 'Quem decidiu', cancelled ? fullDateTime(d.at) : `${d.byName} · ${fullDateTime(d.at)}`],
          r.kind === 'camera' && d.outcome === 'access' && ['Condições', `${modesText(d.granted)} · ${grantUntilText(r)}`],
          r.kind === 'account' && d.outcome === 'access' && !!d.role && ['Perfil', `${rolePresets[d.role as keyof typeof rolePresets]?.label ?? d.role}${d.groupId ? ` · grupo ${groups.find(g => g.id === d.groupId)?.name ?? d.groupId}` : ''}`],
          !!d.note && !cancelled && [d.outcome === 'reject' ? 'Motivo' : 'Recado', d.note],
          d.outcome === 'clip' && ['Corte', d.clipId ? <Link className="link" to={`/gravacoes/cortes/${encodeURIComponent(d.clipId)}`}>{clip ? `${clip.protocol} · ${clip.name}` : 'Abrir corte'}</Link> : '—']
        ]} />
      )}
      {r.revoked && <p className="sl-state sl-state-off"><Icon name="lock" size={15} />Revogado por {r.revoked.byName} em {fullDateTime(r.revoked.at)}.</p>}
      {state === 'expired' && <p className="sl-state"><Icon name="clock" size={15} />O prazo do acesso terminou.</p>}
      {state === 'active' && (
        <div className="sl-active-row">
          <span className="sl-state sl-state-on"><Icon name="eye" size={15} />Acesso ativo {grantUntilText(r)}.</span>
          {decides && <Button variant="danger" icon="lock" onClick={doRevoke}>Revogar</Button>}
        </div>
      )}
    </section>
  );
}

/* ---------- Para quem pediu ---------- */

function MinePanel({ r, now }: { r: AccessRequest; now: string }) {
  const { cancel } = useRequestActions();
  const { confirm, toast } = useFeedback();
  const status = effectiveStatus(r, now);
  const state = grantState(r, now);
  const d = r.decision;

  const doCancel = () => confirm({
    title: 'Cancelar este pedido?', body: 'O pedido deixa de aguardar resposta. Se precisar, você pode pedir de novo.', label: 'Cancelar pedido', danger: true,
    onConfirm: async () => {
      try { await cancel(r.id); toast(`Pedido ${r.number} cancelado.`, 'success'); }
      catch (err) { toast(errText(err, 'Não foi possível cancelar.'), 'danger'); }
    }
  });

  let text: string;
  if (status === 'pending') text = `Aguardando resposta. Sem resposta, o pedido expira ${whenText(r.expiresAt, now)}.${r.kind === 'retention' && r.retention ? ` Até lá, a câmera guarda os ${r.retention.planDays} dias do plano.` : ''}`;
  else if (status === 'expired') text = 'O pedido expirou sem resposta. Você pode enviar outro.';
  else if (d?.outcome === 'reject') text = d.byId === r.requester.userId ? 'Você cancelou este pedido.' : `${d.byName} recusou o pedido.`;
  else if (d?.outcome === 'clip') text = `${d.byName} enviou só um corte do período, com protocolo e código de integridade.`;
  else if (r.kind === 'camera') text = state === 'revoked' ? 'O acesso foi revogado.' : state === 'expired' ? 'O prazo do acesso terminou.' : `Acesso liberado por ${d?.byName}: ${modesText(d?.granted ?? [])}, ${grantUntilText(r)}.`;
  else if (r.kind === 'permission') text = `${d?.byName} liberou a permissão. Ela já vale no seu perfil.`;
  else if (r.kind === 'retention') text = `${d?.byName} aprovou ${r.retention?.days ?? ''} dias de gravação. Já valem na câmera.`;
  else text = 'Conta aprovada. O convite foi enviado por e-mail.';

  return (
    <section className="sl-block sl-decision" aria-labelledby="sl-mine-title">
      <h3 id="sl-mine-title">Situação</h3>
      <p className="sl-state">{text}</p>
      {d && d.outcome !== 'clip' && !!d.note && d.byId !== r.requester.userId && <Facts items={[[d.outcome === 'reject' ? 'Motivo' : 'Recado', d.note], ['Respondido', fullDateTime(d.at)]]} />}
      <div className="sl-actions sl-actions-main">
        {r.kind === 'camera' && d?.outcome === 'access' && <Button variant={state === 'active' ? 'primary' : 'secondary'} icon="eye" to={`/acesso-liberado/${encodeURIComponent(r.id)}`}>Abrir acesso liberado</Button>}
        {status === 'pending' && <Button variant="ghost" icon="x" className="sl-reject" onClick={doCancel}>Cancelar pedido</Button>}
      </div>
      {status === 'pending' && <p className="sl-note">Você é avisado quando houver resposta.</p>}
    </section>
  );
}
