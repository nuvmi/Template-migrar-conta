// Peças da saúde das câmeras usadas no painel (/saude) e na ficha da câmera: selo do problema,
// quem pode fazer o quê, e as janelas "Pôr em manutenção" e "Abrir chamado".
import { useMemo, useState } from 'react';
import { useCollection, useHealthActions, useSession } from '../../api/hooks';
import type { Camera, CameraProblem, HealthCheck, HealthSeverity, Maintenance, MaintenanceReason } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, SelectField, TextAreaField, TextField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { brDay, brIso, nowIso } from '../../lib/dates';
import { checkCatalog, clockBr, maintenanceProblem, maintenanceReasons, ticketAssignees } from '../../lib/health';

export const severityTone: Record<HealthSeverity, 'danger' | 'warning' | 'info'> = { critical: 'danger', warning: 'warning', info: 'info' };

/** Selo do problema: "Sem gravar" em vermelho, "Posição alterada" em amarelo… */
export function ProblemBadge({ check, severity, muted }: { check: HealthCheck; severity: HealthSeverity; muted?: boolean }) {
  return <Badge tone={muted ? 'neutral' : severityTone[severity]}>{checkCatalog[check].short}</Badge>;
}

/** "Em manutenção" com o prazo. */
export function MaintenanceBadge({ m }: { m: Maintenance }) {
  return <Badge tone="info">Em manutenção até {shortWhen(m.until)}</Badge>;
}

/** "hoje 18:00", "02/12 18:00". */
export function shortWhen(iso: string) {
  const day = brDay(iso), today = brDay(nowIso());
  return day === today ? `hoje ${clockBr(iso)}` : `${day.slice(8, 10)}/${day.slice(5, 7)} ${clockBr(iso)}`;
}

/**
 * O que a pessoa pode fazer na saúde de uma câmera. O servidor confere de novo; aqui só some o botão.
 * - Manutenção e chamado: com a permissão, ou o integrador responsável pela empresa.
 * - Desligar verificação: administrador com "health.checks" (ou equipe NUVMI).
 */
export function useHealthAbilities() {
  const { data: session } = useSession();
  const { can } = useMyPermissions();
  const { data: companies } = useCollection('companies');
  const u = session?.user;
  return useMemo(() => {
    const platform = u?.tier === 'plataforma';
    const integrates = (camera: Pick<Camera, 'companyId'>) => u?.tier === 'revenda' && !!u.resellerId && companies.find(c => c.id === camera.companyId)?.integratorId === u.resellerId;
    return {
      maintain: (camera: Pick<Camera, 'companyId'>) => platform || integrates(camera) || can('health.maintenance'),
      ticket: (camera: Pick<Camera, 'companyId'>) => platform || integrates(camera) || can('health.tickets'),
      checks: platform || (can('health.checks') && u?.role === 'admin'),
      report: platform || can('health.report'),
      moveServer: platform
    };
  }, [u, can, companies]);
}

/** Abre as janelas de manutenção e chamado. */
export function useHealthDialogs() {
  const { openModal, confirm, toast } = useFeedback();
  const { endMaintenance } = useHealthActions();
  return {
    maintenance(camera: Camera) {
      openModal({ title: `Pôr em manutenção · ${camera.name}`, body: <MaintenanceForm camera={camera} /> });
    },
    ticket(cameras: Camera[], problems: CameraProblem[]) {
      openModal({ title: cameras.length > 1 ? `Abrir chamado · ${cameras.length} câmeras` : `Abrir chamado · ${cameras[0]?.name ?? ''}`, body: <TicketForm cameras={cameras} problems={problems} />, wide: true });
    },
    endMaintenance(m: Maintenance, cameraName: string) {
      confirm({
        title: 'Tirar da manutenção?',
        body: `Os avisos de ${cameraName} voltam na hora. Se a câmera ainda estiver com problema, ele aparece no painel.`,
        label: 'Tirar da manutenção',
        async onConfirm() {
          try { await endMaintenance(m.id); toast('Câmera fora da manutenção.', 'success'); }
          catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível tirar da manutenção.', 'danger'); }
        }
      });
    }
  };
}

/** Valor do campo data e hora: amanhã às 18:00 (Brasília). */
function tomorrowAt18() {
  const today = brDay(nowIso());
  const d = new Date(Date.parse(`${today}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return `${d}T18:00`;
}

function MaintenanceForm({ camera }: { camera: Camera }) {
  const { toast, closeModal } = useFeedback();
  const { setMaintenance } = useHealthActions();
  const [reason, setReason] = useState<MaintenanceReason | ''>('');
  const [note, setNote] = useState('');
  const [until, setUntil] = useState(tomorrowAt18());
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const untilIso = until ? brIso(until.slice(0, 10), until.slice(11, 16)) : '';
    const problem = maintenanceProblem({ reason, note, until: untilIso }, nowIso());
    if (problem) { toast(problem[1], 'warning'); document.getElementById(problem[0])?.focus(); return; }
    setBusy(true);
    try {
      await setMaintenance(camera.id, { reason: reason as MaintenanceReason, note, until: untilIso });
      toast(`${camera.name} em manutenção até ${shortWhen(untilIso)}. Os avisos dela pausam até lá.`, 'success');
      closeModal();
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível pôr em manutenção.', 'danger'); }
    finally { setBusy(false); }
  };
  return (
    <div className="section-stack">
      <p className="muted">Durante o prazo os avisos desta câmera pausam e ela vai para o fim da lista, em cinza. Se o prazo vencer e a câmera continuar com problema, o aviso volta com a nota "manutenção vencida".</p>
      <div className="form-grid">
        <SelectField id="mt-reason" label="Motivo" value={reason} onChange={e => setReason(e.target.value as MaintenanceReason)} required
          options={[{ value: '', label: 'Escolha…' }, ...(Object.keys(maintenanceReasons) as MaintenanceReason[]).map(value => ({ value, label: maintenanceReasons[value] }))]} />
        <TextField id="mt-until" label="Até quando" type="datetime-local" value={until} onChange={e => setUntil(e.target.value)} required />
      </div>
      <TextAreaField id="mt-note" label={reason === 'other' ? 'Explique o motivo' : 'Observação (opcional)'} value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={300}
        placeholder="Ex.: troca pela Integradora Horizonte" />
      <div className="pl-form-actions hl-form-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="primary" icon="tool" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Pôr em manutenção'}</Button>
      </div>
    </div>
  );
}

function TicketForm({ cameras, problems }: { cameras: Camera[]; problems: CameraProblem[] }) {
  const { toast, closeModal } = useFeedback();
  const { openTicket } = useHealthActions();
  const { data: companies } = useCollection('companies');
  const { data: resellers } = useCollection('resellers');
  const { data: users } = useCollection('users');
  const company = companies.find(c => c.id === cameras[0]?.companyId);
  const options = ticketAssignees(company, resellers, users);
  // As listas de parceiros e técnicos podem chegar depois da janela abrir: sem escolha, vale a primeira opção.
  const [picked, setAssignee] = useState('');
  const assignee = picked || (options[0] ? `${options[0].kind}:${options[0].id}` : '');
  const first = [...problems].sort((a, b) => Date.parse(a.since) - Date.parse(b.since))[0];
  const [note, setNote] = useState(first ? `${checkCatalog[first.check].label} desde ${shortWhen(first.since)}. ${first.detail}.` : '');
  const [busy, setBusy] = useState(false);
  const lastGood = first ? new Date(Date.parse(first.since) - 60_000).toISOString() : null;
  const send = async () => {
    const [kind, id] = assignee.split(':');
    if (!id) { toast('Escolha para quem vai o chamado.', 'warning'); document.getElementById('tk-assignee')?.focus(); return; }
    setBusy(true);
    try {
      const t = await openTicket({ cameraIds: cameras.map(c => c.id), problemIds: problems.map(p => p.id), assignee: { kind: kind as 'partner' | 'tech', id }, note });
      toast(`Chamado #${t.number} aberto para ${t.assignee.name}.`, 'success');
      closeModal();
    } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível abrir o chamado.', 'danger'); }
    finally { setBusy(false); }
  };
  return (
    <div className="section-stack">
      <dl className="hl-ticket-facts">
        <div><dt>{cameras.length > 1 ? 'Câmeras' : 'Câmera'}</dt><dd>{cameras.map(c => c.name).join(', ')}</dd></div>
        {first && <div><dt>Problema</dt><dd><ProblemBadge check={first.check} severity={first.severity} /> desde {shortWhen(first.since)}</dd></div>}
        {lastGood && <div><dt>Última imagem boa</dt><dd>{shortWhen(lastGood)} (vai anexada ao chamado)</dd></div>}
      </dl>
      {options.length ? (
        <SelectField id="tk-assignee" label="Para quem vai" value={assignee} onChange={e => setAssignee(e.target.value)} required
          options={options.map(o => ({ value: `${o.kind}:${o.id}`, label: `${o.name} · ${o.hint}` }))} />
      ) : <p className="callout callout-warning">Esta empresa não tem integrador nem técnico cadastrado. Cadastre o integrador na ficha da empresa.</p>}
      <TextAreaField id="tk-note" label="O que está acontecendo" value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={600} />
      <p className="muted">O chamado passa por aberto, técnico a caminho e resolvido. "Resolvido" só fecha de verdade quando a verificação da câmera passar.</p>
      <div className="pl-form-actions hl-form-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="primary" icon="send" disabled={busy || !options.length} onClick={send}>{busy ? 'Abrindo…' : 'Abrir chamado'}</Button>
      </div>
    </div>
  );
}
