// Relatório de disponibilidade enviado todo mês por e-mail (Company.healthReport).
// Quem tem "Gerar relatório" e "Editar dados da empresa" liga, desliga e escolhe os e-mails.
import { useState } from 'react';
import { useCollection, useCollectionActions } from '../../../api/hooks';
import type { Company } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon, SelectField, TextAreaField } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const parseEmails = (text: string) => [...new Set(text.split(/[\s,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean))];

export function useCanConfigureReport() {
  const { can } = useMyPermissions();
  return can('health.report') && (can('company.manage') || can('companies.manage'));
}

/** Linha curta com o estado do envio mensal e o botão "Ajustar". */
export function MonthlyReportLine({ companies }: { companies: Company[] }) {
  const { openModal } = useFeedback();
  const allowed = useCanConfigureReport();
  if (!allowed || !companies.length) return null;
  const on = companies.filter(c => c.healthReport?.monthly);
  const text = companies.length === 1
    ? (on.length ? `Todo dia 1º para ${on[0].healthReport.emails.length} ${on[0].healthReport.emails.length === 1 ? 'e-mail' : 'e-mails'}` : 'Desligado')
    : `Ligado em ${on.length} de ${companies.length} empresas`;
  return (
    <div className="hl-monthly">
      <Icon name="mail" size={16} />
      <span><strong>Relatório mensal por e-mail</strong><small>{text}</small></span>
      <Button className="btn-sm" variant="ghost" onClick={() => openModal({ title: 'Relatório mensal por e-mail', body: <ReportSettingsForm companyIds={companies.map(c => c.id)} /> })}>Ajustar</Button>
    </div>
  );
}

export function ReportSettingsForm({ companyIds, inline }: { companyIds: string[]; inline?: boolean }) {
  const { data: companies } = useCollection('companies');
  const { update } = useCollectionActions('companies');
  const { toast, closeModal } = useFeedback();
  const list = companies.filter(c => companyIds.includes(c.id));
  const [companyId, setCompanyId] = useState(companyIds[0] ?? '');
  const company = list.find(c => c.id === companyId);
  return company ? (
    <div className="section-stack">
      {list.length > 1 && <SelectField id="hl-rep-company" label="Empresa" value={companyId} onChange={e => setCompanyId(e.target.value)} options={list.map(c => ({ value: c.id, label: c.name }))} />}
      <CompanyReportFields key={company.id} company={company} inline={inline} onCancel={inline ? undefined : closeModal}
        onSave={async (monthly, emails) => {
          try {
            await update(company.id, { healthReport: { monthly, emails } });
            toast(monthly ? `Relatório de ${company.name} vai todo dia 1º para ${emails.length} ${emails.length === 1 ? 'e-mail' : 'e-mails'}.` : `Envio mensal de ${company.name} desligado.`, 'success');
            if (!inline) closeModal();
          } catch (err) { toast(err instanceof Error ? err.message : 'Não foi possível salvar.', 'danger'); }
        }} />
    </div>
  ) : <p className="muted">Nenhuma empresa para configurar.</p>;
}

function CompanyReportFields({ company, onSave, onCancel, inline }: { company: Company; onSave: (monthly: boolean, emails: string[]) => Promise<void>; onCancel?: () => void; inline?: boolean }) {
  const { toast } = useFeedback();
  const [monthly, setMonthly] = useState(!!company.healthReport?.monthly);
  const [text, setText] = useState((company.healthReport?.emails ?? []).join('\n'));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const emails = parseEmails(text);
    const bad = emails.find(e => !EMAIL.test(e));
    if (bad) { toast(`E-mail inválido: ${bad}`, 'warning'); document.getElementById('hl-rep-emails')?.focus(); return; }
    if (monthly && !emails.length) { toast('Informe pelo menos um e-mail.', 'warning'); document.getElementById('hl-rep-emails')?.focus(); return; }
    if (emails.length > 10) { toast('Use no máximo 10 e-mails.', 'warning'); return; }
    setBusy(true);
    try { await onSave(monthly, emails); } finally { setBusy(false); }
  };
  return (
    <>
      <label className="hl-check">
        <input type="checkbox" checked={monthly} onChange={e => setMonthly(e.target.checked)} />
        <span><strong>Enviar todo mês</strong><small>No dia 1º sai o relatório do mês anterior, por unidade e por câmera, em PDF.</small></span>
      </label>
      <TextAreaField id="hl-rep-emails" label="Para quem vai" value={text} onChange={e => setText(e.target.value)} rows={3}
        placeholder={'sindico@exemplo.test\nadministradora@exemplo.test'} help="Um por linha ou separados por vírgula. Até 10." />
      <div className="hl-form-actions">
        {onCancel && <Button onClick={onCancel}>Cancelar</Button>}
        <Button variant={inline ? 'secondary' : 'primary'} icon="save" disabled={busy} onClick={save}>{busy ? 'Salvando…' : 'Salvar'}</Button>
      </div>
    </>
  );
}
