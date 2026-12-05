// Peças comuns dos relatórios de placas (Passo 7): moldura com a lista lateral e botões de exportar.
import { useState, type ReactNode } from 'react';
import { NavLink } from 'react-router';
import type { ReportKind } from '../../api/types';
import type { ReportExportInput } from '../../api/client';
import { useReportActions, useReportContext } from '../../api/hooks';
import { Button, Icon, PageHeader } from '../../components/ui';
import { useFeedback } from '../../components/feedback';
import { useMyPermissions } from '../../hooks/usePermissions';
import { visibleReports } from '../../lib/reports';

/** Lista lateral: só os relatórios que a pessoa pode abrir, cada um com uma linha de explicação. */
export function ReportNav({ current, footer }: { current?: ReportKind | null; footer?: ReactNode }) {
  const { can } = useMyPermissions();
  const { data: ctx } = useReportContext();
  const items = visibleReports(can, !!ctx?.heatmapEligible);
  return (
    <nav className="rp-nav" aria-label="Relatórios">
      <div className="rp-nav-title">Relatórios</div>
      <ul>
        {items.map(r => (
          <li key={r.kind}>
            <NavLink to={r.path} className={({ isActive }) => `rp-nav-item${isActive || current === r.kind ? ' active' : ''}`}>
              <span className="rp-nav-name">{r.title}{r.investigation && <Icon name="lock" size={13} />}</span>
              <span className="rp-nav-hint">{r.hint}</span>
            </NavLink>
          </li>
        ))}
      </ul>
      {footer}
    </nav>
  );
}

/**
 * Moldura de uma tela de relatório: cabeçalho (o único h1) e, ao lado, a lista dos relatórios.
 * No celular a lista some (volta-se pela central /relatorios).
 */
export function ReportShell({ kind, title, description, actions, children }: {
  kind: ReportKind | null; title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode;
}) {
  return (
    <div className="rp-shell">
      <aside className="rp-shell-side"><ReportNav current={kind} /></aside>
      <div className="rp-shell-main section-stack">
        <PageHeader eyebrow={kind ? <NavLinkBack /> : undefined} title={title} description={description} actions={actions} />
        {children}
      </div>
    </div>
  );
}

function NavLinkBack() {
  return <NavLink to="/relatorios" className="rp-back"><Icon name="chevronLeft" size={14} />Relatórios</NavLink>;
}

/** Baixa o arquivo devolvido pela exportação (PDF da demo abre como página pronta para imprimir). */
export function saveExport(file: { filename: string; mime: string; content: string }) {
  const blob = new Blob([file.content], { type: file.mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2_000);
}

/** Botões "PDF" e "Planilha". Relatórios com placas levam no rodapé quem exportou e o motivo (o servidor monta). */
export function ExportButtons({ input, disabled }: { input: () => Omit<ReportExportInput, 'format'> | null; disabled?: boolean }) {
  const actions = useReportActions();
  const { toast } = useFeedback();
  const [busy, setBusy] = useState<'pdf' | 'csv' | null>(null);
  const run = async (format: 'pdf' | 'csv') => {
    const base = input();
    if (!base) return;
    setBusy(format);
    try {
      const file = await actions.exportReport({ ...base, format });
      saveExport(file);
      toast(`Arquivo gerado. ${file.footer}`, 'success');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível exportar.', 'danger');
    } finally { setBusy(null); }
  };
  return (
    <div className="rp-export">
      <Button icon="file" variant="secondary" disabled={disabled || !!busy} onClick={() => run('pdf')}>{busy === 'pdf' ? 'Gerando…' : 'PDF'}</Button>
      <Button icon="download" variant="secondary" disabled={disabled || !!busy} onClick={() => run('csv')}>{busy === 'csv' ? 'Gerando…' : 'Planilha'}</Button>
    </div>
  );
}
