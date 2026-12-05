// Janela "Importar planilha" (só administrador): baixar o modelo, colar ou escolher o .csv, prévia com os erros por linha
// e importar só as linhas válidas.
import { useMemo, useState, type ChangeEvent } from 'react';
import { useWatchActions } from '../../../api/hooks';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Icon } from '../../../components/ui';
import { priorityLabels } from '../../../lib/alarmRules';
import { IMPORT_TEMPLATE, displayPlate, parseImport, watchCategories } from '../../../lib/watchlists';
import { brDayText } from './common';

export function ImportPlates({ now, existingPlates, companyName }: { now: string; existingPlates: string[]; companyName?: string }) {
  const { toast, closeModal } = useFeedback();
  const { importPlates } = useWatchActions();
  const [text, setText] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => parseImport(text, now, existingPlates), [text, now, existingPlates]);
  const valid = rows.filter(r => !r.errors.length);

  const download = () => {
    const url = URL.createObjectURL(new Blob(['﻿' + IMPORT_TEMPLATE], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'modelo-alertas-de-placa.csv'; a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const pick = (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0];
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { toast('Escolha um arquivo .csv (salve a planilha como CSV).', 'warning'); return; }
    const reader = new FileReader();
    reader.onload = () => { setText(String(reader.result ?? '').replace(/^﻿/, '')); setFileName(file.name); };
    reader.readAsText(file, 'utf-8');
  };
  const run = async () => {
    if (!valid.length) return;
    setBusy(true);
    try {
      const r = await importPlates(valid.map(x => ({ plate: x.plate, category: x.category!, reason: x.reason, validUntil: x.validUntil, priority: x.priority! })));
      toast(`${r.created} ${r.created === 1 ? 'alerta importado' : 'alertas importados'}.`, 'success');
      closeModal();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Não foi possível importar.', 'danger');
      setBusy(false);
    }
  };

  return (
    <div className="wl-import">
      <ol className="wl-import-steps">
        <li><strong>Baixe o modelo</strong> e preencha uma placa por linha: placa, categoria, motivo, validade e prioridade.
          <div><Button icon="download" onClick={download}>Baixar modelo (.csv)</Button></div></li>
        <li><strong>Cole o conteúdo</strong> ou escolha o arquivo salvo como CSV.
          <div className="wl-import-pick">
            <label className="btn btn-secondary wl-file"><Icon name="file" />Escolher arquivo<input type="file" accept=".csv,text/csv" onChange={pick} /></label>
            {fileName && <span className="wl-muted">{fileName}</span>}
          </div>
          <textarea className="field-control wl-import-text" rows={5} value={text} aria-label="Conteúdo da planilha"
            placeholder={'placa;categoria;motivo;validade;prioridade\nABC1D23;Furto ou roubo;B.O. 1234/2026;2027-03-01;critica'}
            onChange={e => { setText(e.target.value); setFileName(''); }} />
        </li>
      </ol>
      {rows.length > 0 && (
        <div className="wl-import-preview">
          <div className="wl-import-summary">
            <Badge tone="success">{valid.length} {valid.length === 1 ? 'válida' : 'válidas'}</Badge>
            {rows.length - valid.length > 0 && <Badge tone="danger">{rows.length - valid.length} com erro</Badge>}
            <span className="wl-muted">As linhas com erro ficam de fora. Corrija e cole de novo, se quiser.</span>
          </div>
          <ul className="wl-import-rows">
            {rows.map(r => (
              <li key={r.line} className={r.errors.length ? 'bad' : ''}>
                <span className="wl-import-line">Linha {r.line}</span>
                <strong className="wl-mono">{r.plate ? displayPlate(r.plate) : '—'}</strong>
                <span>{r.category ? watchCategories[r.category].label : '—'} · {r.priority ? priorityLabels[r.priority] : '—'} · {r.validUntil ? `até ${brDayText(r.validUntil)}` : 'sem validade'}</span>
                {r.errors.length ? <span className="wl-import-err"><Icon name="alert" size={14} />{r.errors.join(', ')}</span> : <span className="wl-import-ok"><Icon name="check" size={14} />ok</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {companyName && <p className="wl-muted">Os alertas entram em <strong>{companyName}</strong>, compartilhados com a empresa toda, com corte automático ligado.</p>}
      <div className="wl-modal-actions">
        <Button onClick={closeModal}>Cancelar</Button>
        <Button variant="primary" icon="check" disabled={!valid.length || busy} onClick={() => void run()}>
          {busy ? 'Importando…' : `Importar ${valid.length} ${valid.length === 1 ? 'válida' : 'válidas'}`}</Button>
      </div>
    </div>
  );
}
