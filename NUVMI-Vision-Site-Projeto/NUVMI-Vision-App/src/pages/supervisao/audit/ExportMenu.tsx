// Menu "Exportar": CSV (planilha) e PDF assinado. Na demonstração o PDF vem como página pronta para imprimir.
import { useEffect, useRef, useState } from 'react';
import { api } from '../../../api';
import { useAuditActions } from '../../../api/hooks';
import type { AuditExportFilter } from '../../../api/client';
import { useFeedback } from '../../../components/feedback';
import { Button, Icon } from '../../../components/ui';
import { errorText } from './shared';

function download(content: string, mime: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function ExportMenu({ filter, count }: { filter: AuditExportFilter; count: number }) {
  const actions = useAuditActions();
  const { toast } = useFeedback();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const run = async (format: 'csv' | 'pdf') => {
    setOpen(false); setBusy(true);
    try {
      const out = await actions.exportFile(format, filter);
      const short = out.hash.slice(0, 12);
      if (format === 'csv') {
        download(out.content, out.mime, out.filename);
        toast(`Planilha baixada: ${out.rows} ${out.rows === 1 ? 'registro' : 'registros'}. Resumo ${short}…`, 'success');
      } else if (out.mime.startsWith('text/html')) {
        // Demonstração: abre a página pronta para imprimir (ou baixa, se o navegador bloquear a janela).
        const url = URL.createObjectURL(new Blob([out.content], { type: out.mime }));
        const win = window.open(url, '_blank');
        if (win) win.opener = null;
        if (!win) download(out.content, out.mime, out.filename);
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
        toast(`Página pronta para imprimir (${out.rows} registros). O servidor real entrega o PDF assinado. Resumo ${short}…`, 'info');
      } else {
        download(out.content, out.mime, out.filename);
        toast(`PDF assinado baixado. Resumo ${short}…`, 'success');
      }
    } catch (err) {
      toast(errorText(err, 'Não deu para exportar o registro.'), 'danger');
    } finally { setBusy(false); }
  };

  return (
    <div className="sv-menu" ref={ref}>
      <Button icon="download" aria-haspopup="menu" aria-expanded={open} disabled={busy || !count} onClick={() => setOpen(o => !o)}>
        {busy ? 'Exportando…' : 'Exportar'}
      </Button>
      {open && (
        <div className="sv-menu-list" role="menu">
          <button type="button" role="menuitem" onClick={() => void run('csv')}><Icon name="file" size={17} /><span><strong>Planilha (CSV)</strong><small>{count} registros com os filtros atuais</small></span></button>
          <button type="button" role="menuitem" onClick={() => void run('pdf')}><Icon name="receipt" size={17} /><span><strong>PDF assinado</strong><small>{api.mode === 'mock' ? 'Na demonstração: página para imprimir' : 'Com o resumo de integridade'}</small></span></button>
        </div>
      )}
    </div>
  );
}
