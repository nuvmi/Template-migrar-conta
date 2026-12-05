// Envio agendado de relatórios (Passo 7, seção 6): botão "Agendar envio" e o formulário.
// Agregados (Movimento, Mapa de calor, Disponibilidade) vão anexados; Veículos frequentes vai como link que pede login.
// Pesquisas de investigação nunca podem ser agendadas.
import { useMemo, useState, type FormEvent } from 'react';
import type { ReportKind, ReportSchedule, SchedulePeriod } from '../../api/types';
import { ApiError } from '../../api/client';
import { useCollection, useReportActions, useReportContext, useSession } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Button, Icon, SelectField, TextField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import {
  canSchedule, deliveryFor, frequencyLabels, reportInfo, schedulableReports, scheduleProblem, schedulePeriodLabels, scheduleText,
  weekdayNames, nextRun, type ScheduleDraft
} from '../../lib/reports';
import { brDateTime, nowIso } from '../../lib/dates';

export type SchedulableKind = ReportSchedule['report'];

const defaultPeriod: Record<ScheduleDraft['frequency'], SchedulePeriod> = { daily: 'yesterday', weekly: 'last_week', monthly: 'last_month' };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Botão "Agendar envio". Some para quem não pode agendar e para relatórios que não podem ser agendados. */
export function ScheduleButton({ kind, unitIds, cameraIds, companyId }: {
  kind: 'movement' | 'frequent' | 'heatmap' | 'availability'; unitIds: string[]; cameraIds: string[]; companyId?: string | null;
}) {
  const { can } = useMyPermissions();
  const open = useScheduleForm();
  if (!can('reports.schedule') || !canSchedule(kind as ReportKind) || !can(reportInfo(kind).permission)) return null;
  return <Button icon="send" variant="primary" onClick={() => open({ kind, unitIds, cameraIds, companyId })}>Agendar envio</Button>;
}

/** Abre o formulário de novo envio numa janela. */
export function useScheduleForm() {
  const { openModal, closeModal } = useFeedback();
  return (initial: { kind?: SchedulableKind; unitIds?: string[]; cameraIds?: string[]; companyId?: string | null } = {}) =>
    openModal({ title: 'Agendar envio', wide: true, body: <ScheduleForm {...initial} onDone={closeModal} /> });
}

/** Formulário de envio agendado (ids rs-* usados por scheduleProblem para o foco). */
export function ScheduleForm({ kind, unitIds = [], cameraIds = [], companyId, onDone }: {
  kind?: SchedulableKind; unitIds?: string[]; cameraIds?: string[]; companyId?: string | null; onDone: () => void;
}) {
  const { can } = useMyPermissions();
  const { data: ctx } = useReportContext(companyId);
  const { data: session } = useSession();
  const { data: users } = useCollection('users');
  const actions = useReportActions();
  const { toast } = useFeedback();

  const options = useMemo(() => (schedulableReports as readonly SchedulableKind[]).filter(k => can(reportInfo(k).permission) && (k !== 'heatmap' || !!ctx?.heatmapEligible)), [can, ctx?.heatmapEligible]);
  const [report, setReport] = useState<SchedulableKind>(kind && options.includes(kind) ? kind : options[0] ?? 'movement');
  const [name, setName] = useState(kind ? `${reportInfo(kind).title} · semanal` : '');
  const [nameTouched, setNameTouched] = useState(false);
  const [frequency, setFrequency] = useState<ScheduleDraft['frequency']>('weekly');
  const [day, setDay] = useState<number>(1);
  const [time, setTime] = useState('07:00');
  const [period, setPeriod] = useState<SchedulePeriod>('last_week');
  const [userIds, setUserIds] = useState<string[]>(() => (session?.user.id ? [session.user.id] : []));
  const [emails, setEmails] = useState<string[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [format, setFormat] = useState<'pdf' | 'xlsx'>('pdf');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const targetCompany = ctx?.companyId ?? companyId ?? null;
  const companyUsers = users.filter(u => u.companyId === targetCompany && u.status !== 'disabled');
  const approved = ctx?.approvedEmails ?? [];
  const isAdmin = session?.user.tier === 'plataforma' || session?.user.role === 'admin';
  const link = deliveryFor(report) === 'link';
  const extraEmails = emails.filter(e => !approved.includes(e));

  const autoName = (r: SchedulableKind, f: ScheduleDraft['frequency']) => `${reportInfo(r).title} · ${frequencyLabels[f].toLowerCase()}`;
  const changeReport = (r: SchedulableKind) => { setReport(r); if (!nameTouched) setName(autoName(r, frequency)); };
  const changeFrequency = (f: ScheduleDraft['frequency']) => {
    setFrequency(f); setPeriod(defaultPeriod[f]); setDay(1);
    if (!nameTouched) setName(autoName(report, f));
  };
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter(x => x !== item) : [...list, item]);

  const addEmail = () => {
    const e = newEmail.trim().toLowerCase();
    if (!e) return;
    if (!EMAIL_RE.test(e)) { setError('E-mail inválido.'); document.getElementById('rs-new-email')?.focus(); return; }
    if (!emails.includes(e)) setEmails([...emails, e]);
    setNewEmail(''); setError(null);
  };

  const draft: ScheduleDraft = {
    report, name, frequency, day: frequency === 'daily' ? null : day, time,
    recipients: { userIds, emails }, format: link ? 'link' : format
  };
  const next = scheduleProblem(draft) ? null : nextRun(draft, nowIso());

  async function submit(e: FormEvent) {
    e.preventDefault();
    const problem = scheduleProblem(draft);
    if (problem) { setError(problem[1]); document.getElementById(problem[0])?.focus(); return; }
    setBusy(true);
    try {
      await actions.createSchedule({
        companyId: targetCompany, report, name: name.trim(), filter: { unitIds, cameraIds, period }, frequency,
        day: frequency === 'daily' ? null : day, time, recipients: { userIds, emails }, format: link ? 'link' : format
      });
      toast(`Envio "${name.trim()}" agendado: ${scheduleText(draft)}.`, 'success');
      onDone();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Não foi possível agendar. Tente novamente.');
    } finally { setBusy(false); }
  }

  if (!options.length) return <p>Você não tem relatórios que possam ser agendados.</p>;

  return (
    <form className="rp-sched-form" onSubmit={submit} noValidate>
      <div className="form-grid">
        <TextField id="rs-name" label="Nome do envio" required value={name} maxLength={80}
          onChange={e => { setName(e.target.value); setNameTouched(true); setError(null); }} placeholder="Ex.: Resumo semanal da portaria" />
        <SelectField id="rs-report" label="Relatório" value={report} onChange={e => changeReport(e.target.value as SchedulableKind)}
          options={options.map(k => ({ value: k, label: reportInfo(k).title }))}
          help="Andaram juntos e Passaram nos mesmos pontos não podem ser agendados." />
        <div className="field">
          <span className="field-label" id="rs-frequency-label">Frequência</span>
          <div className="segmented" role="radiogroup" aria-labelledby="rs-frequency-label">
            {(Object.keys(frequencyLabels) as ScheduleDraft['frequency'][]).map(f => (
              <button key={f} type="button" role="radio" aria-checked={frequency === f} className={frequency === f ? 'active' : ''} onClick={() => changeFrequency(f)}>{frequencyLabels[f]}</button>
            ))}
          </div>
        </div>
        <div className="rp-sched-when">
          {frequency === 'weekly' && (
            <SelectField id="rs-day" label="Dia" value={String(day)} onChange={e => setDay(Number(e.target.value))}
              options={weekdayNames.map((w, i) => ({ value: String(i), label: w.charAt(0).toUpperCase() + w.slice(1) }))} />
          )}
          {frequency === 'monthly' && (
            <SelectField id="rs-day" label="Dia do mês" value={String(day)} onChange={e => setDay(Number(e.target.value))}
              options={Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: `Dia ${i + 1}` }))} />
          )}
          <TextField id="rs-time" label="Hora" type="time" required value={time} onChange={e => { setTime(e.target.value); setError(null); }} />
        </div>
        <SelectField id="rs-period" label="Período do relatório" value={period} onChange={e => setPeriod(e.target.value as SchedulePeriod)}
          options={(Object.keys(schedulePeriodLabels) as SchedulePeriod[]).map(p => ({ value: p, label: schedulePeriodLabels[p].charAt(0).toUpperCase() + schedulePeriodLabels[p].slice(1) }))} />
        <div className="field">
          <span className="field-label" id="rs-format-label">Formato</span>
          {link ? (
            <p className="rp-sched-link"><Icon name="lock" size={15} /><span>Vai como <strong>link que pede login</strong>. Listas de placas não vão anexadas no e-mail.</span></p>
          ) : (
            <div className="segmented" role="radiogroup" aria-labelledby="rs-format-label">
              {([['pdf', 'PDF'], ['xlsx', 'Planilha']] as const).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={format === v} className={format === v ? 'active' : ''} onClick={() => setFormat(v)}>{l}</button>
              ))}
            </div>
          )}
        </div>

        <fieldset className="field full-width rp-sched-recipients" id="rs-recipients" tabIndex={-1} aria-describedby="rs-recipients-help">
          <legend className="field-label">Destinatários <span className="required">*</span></legend>
          {companyUsers.length > 0 && (
            <div className="rp-sched-group">
              <span className="rp-sched-sub">Usuários da empresa</span>
              <div className="rp-sched-checks">
                {companyUsers.map(u => (
                  <label key={u.id} className="rp-check">
                    <input type="checkbox" checked={userIds.includes(u.id)} onChange={() => { setUserIds(toggle(userIds, u.id)); setError(null); }} />
                    <span>{u.name}<small>{u.email}</small></span>
                  </label>
                ))}
              </div>
            </div>
          )}
          {(approved.length > 0 || extraEmails.length > 0) && (
            <div className="rp-sched-group">
              <span className="rp-sched-sub">E-mails aprovados</span>
              <div className="rp-sched-checks">
                {[...approved, ...extraEmails].map(e => (
                  <label key={e} className="rp-check">
                    <input type="checkbox" checked={emails.includes(e)} onChange={() => { setEmails(toggle(emails, e)); setError(null); }} />
                    <span>{e}{!approved.includes(e) && <small>novo · aprovado ao salvar</small>}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          {isAdmin ? (
            <div className="rp-sched-add">
              <label className="sr-only" htmlFor="rs-new-email">Adicionar e-mail de fora</label>
              <input id="rs-new-email" className="field-control" type="email" placeholder="Adicionar e-mail (ex.: sindico@exemplo.test)" value={newEmail}
                onChange={e => setNewEmail(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addEmail(); } }} />
              <Button icon="plus" onClick={addEmail}>Adicionar</Button>
            </div>
          ) : null}
          <p id="rs-recipients-help" className="field-help">
            {isAdmin ? 'E-mails de fora da empresa precisam de aprovação do administrador. Como administrador, ao salvar você aprova os novos.'
              : 'Só usuários da empresa ou e-mails já aprovados pelo administrador. E-mails de fora precisam de aprovação do administrador.'}
          </p>
        </fieldset>
      </div>

      <div className="rp-sched-summary" aria-live="polite">
        <Icon name="calendar" size={16} />
        <span>
          Envia {scheduleText(draft)}, com o {schedulePeriodLabels[period]}
          {next && <> · próximo envio {brDateTime(next)}</>}
          {' · '}{link ? 'link que pede login' : `${format === 'pdf' ? 'PDF' : 'planilha'} anexo`}
        </span>
      </div>
      {error && <p className="error-message" role="alert">{error}</p>}
      <div className="form-actions">
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary" icon="send" disabled={busy}>{busy ? 'Agendando…' : 'Agendar envio'}</Button>
      </div>
    </form>
  );
}
