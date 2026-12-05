// Veículos frequentes (Passo 7, seção 3.3): as placas que mais aparecem, com destaque para as não cadastradas.
// Lista de placas: só com reports.frequent; no envio agendado vai como link que pede login.
import { useMemo, useState, type FormEvent } from 'react';
import type { FrequentQuery, FrequentRow, RegisteredVehicle, VehicleSituation } from '../../api/types';
import { ApiError } from '../../api/client';
import { useFrequentReport, useReportActions } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, DataTable, EmptyState, Loading, SelectField, TextField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useQueryParam } from '../../hooks/useQueryParams';
import { brDateTime, nowIso } from '../../lib/dates';
import { PlateTag } from '../listas/shared';
import { ExportButtons, ReportShell } from './shared';
import { ScheduleButton } from './Agendar';
import { ReportFilterBar, filtersText, useReportFilters } from './Movimento';

const PAGE = 30;
const shortWhen = (iso: string) => brDateTime(iso).replace(/\/\d{4}/, '');
const situationTone: Record<VehicleSituation, string> = { resident: 'success', provider: 'info', visitor: 'info', unregistered: 'warning', watch: 'danger' };
const minDaysOptions = [2, 3, 5, 10, 15];

function RegisterForm({ row, companyId, residentLabel, onDone }: { row: FrequentRow; companyId: string; residentLabel: string; onDone: () => void }) {
  const actions = useReportActions();
  const { toast } = useFeedback();
  const singular = residentLabel.replace(/s$/, '');
  const [kind, setKind] = useState<RegisteredVehicle['kind']>('provider');
  const [label, setLabel] = useState('');
  const [model, setModel] = useState(row.vehicle.model);
  const [color, setColor] = useState(row.vehicle.color);
  const [type, setType] = useState(row.vehicle.type);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const examples: Record<RegisteredVehicle['kind'], string> = { resident: `${singular} · bloco A 12`, provider: 'Prestador · entregas', visitor: 'Visitante · parente do apto 31' };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (label.trim().length < 3) { setError('Descreva o cadastro (ex.: ' + examples[kind] + ').'); document.getElementById('rv-label')?.focus(); return; }
    setBusy(true);
    try {
      await actions.registerVehicle({ companyId, plate: row.plate, kind, label: label.trim(), vehicle: { model: model.trim() || row.vehicle.model, color: color.trim() || row.vehicle.color, type: type.trim() || row.vehicle.type } });
      toast(`Placa ${row.plate} cadastrada na portaria (${label.trim()}).`, 'success');
      onDone();
    } catch (err) {
      setError(err instanceof ApiError || err instanceof Error ? err.message : 'Não foi possível cadastrar.');
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="rp-reg-head"><PlateTag text={row.plate} size="md" /><span>{row.passages} passagens em {row.days} dias · {row.typical}</span></div>
      <div className="form-grid">
        <SelectField id="rv-kind" label="Tipo" value={kind} onChange={e => setKind(e.target.value as RegisteredVehicle['kind'])}
          options={[{ value: 'resident', label: singular }, { value: 'provider', label: 'Prestador' }, { value: 'visitor', label: 'Visitante frequente' }]} />
        <TextField id="rv-label" label="Descrição" required value={label} maxLength={60} placeholder={examples[kind]}
          onChange={e => { setLabel(e.target.value); setError(null); }} help="Aparece como situação nos relatórios." />
        <TextField id="rv-model" label="Modelo" value={model} onChange={e => setModel(e.target.value)} />
        <div className="rp-reg-pair">
          <TextField id="rv-color" label="Cor" value={color} onChange={e => setColor(e.target.value)} />
          <TextField id="rv-type" label="Tipo de veículo" value={type} onChange={e => setType(e.target.value)} />
        </div>
      </div>
      {error && <p className="error-message rp-form-error" role="alert">{error}</p>}
      <div className="form-actions">
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary" icon="check" disabled={busy}>{busy ? 'Cadastrando…' : 'Cadastrar na portaria'}</Button>
      </div>
    </form>
  );
}

export function FrequentPage() {
  const { can } = useMyPermissions();
  const { openModal, closeModal } = useFeedback();
  const f = useReportFilters('30d');
  const onlyUnregistered = useQueryParam('nao-cadastrados') === '1';
  const minDays = Number(useQueryParam('dias')) || 0;
  const nightOnly = useQueryParam('noite') === '1';
  const [shown, setShown] = useState(PAGE);

  const query = useMemo<FrequentQuery | null>(() => (f.filter && can('reports.frequent') ? {
    companyId: f.filter.companyId, unitIds: f.filter.unitIds, cameraIds: f.filter.cameraIds, from: f.filter.from, to: f.filter.to,
    onlyUnregistered: onlyUnregistered || undefined, minDays: minDays || undefined, nightOnly: nightOnly || undefined
  } : null), [f.filter, can, onlyUnregistered, minDays, nightOnly]);
  const { data: rows = [], isLoading, error } = useFrequentReport(query);

  if (!can('reports.frequent')) {
    return (
      <ReportShell kind="frequent" title="Veículos frequentes">
        <EmptyState title="Sem acesso a este relatório" description="A lista de placas frequentes é só para administradores e coordenadores. O Movimento de veículos mostra os números sem placas." />
      </ReportShell>
    );
  }

  const ctx = f.ctx;
  const toWhen = f.range.to < nowIso() ? f.range.to : nowIso();
  const quick = [onlyUnregistered && 'só não cadastrados', minDays && `em ${minDays} dias ou mais`, nightOnly && 'só à noite (22h–05h)'].filter(Boolean) as string[];
  const register = (row: FrequentRow) => openModal({
    title: 'Cadastrar na portaria',
    body: <RegisterForm row={row} companyId={ctx!.companyId} residentLabel={ctx!.residentLabel} onDone={closeModal} />
  });
  const listReason = (row: FrequentRow) => `${row.situationLabel}: ${row.passages} passagens em ${row.days} dias (${row.typical})`;

  const act = (label: string) => <span className="rp-act-label">{label}</span>;
  const tableRows = rows.slice(0, shown).map(row => [
    <PlateTag key="p" text={row.plate} size="sm" />,
    <span key="v">{row.vehicle.type} · {row.vehicle.color}<span className="muted">{row.vehicle.model}</span></span>,
    <span key="n"><strong>{row.passages.toLocaleString('pt-BR')}</strong><span className="muted">em {row.days} {row.days === 1 ? 'dia' : 'dias'}</span></span>,
    <span key="d">{shortWhen(row.lastAt)}<span className="muted">desde {shortWhen(row.firstAt)}</span></span>,
    row.typical,
    <Badge key="s" tone={situationTone[row.situation]}>{row.situationLabel}</Badge>,
    <div key="a" className="rp-row-actions">
      {row.situation === 'unregistered' && <Button variant="ghost" icon="plus" title="Cadastrar na portaria" aria-label={`Cadastrar ${row.plate} na portaria`} onClick={() => register(row)}>{act('Cadastrar na portaria')}</Button>}
      {can('plates.lists') && row.situation !== 'watch' && (
        <span title="Pôr em lista de alerta"><Button variant="ghost" icon="bell" aria-label={`Pôr ${row.plate} em lista de alerta`} to={`/listas-alerta/novo?placa=${encodeURIComponent(row.plate)}&motivo=${encodeURIComponent(listReason(row))}`}>{act('Pôr em lista')}</Button></span>
      )}
      {can('plates.view') && (
        <span title="Ver passagens"><Button variant="ghost" icon="eye" aria-label={`Ver passagens de ${row.plate}`} to={`/ocr-lpr?placa=${encodeURIComponent(row.plate)}&de=${encodeURIComponent(f.range.from)}&ate=${encodeURIComponent(toWhen)}&cameras=${row.cameraIds.join(',')}`}>{act('Ver passagens')}</Button></span>
      )}
    </div>
  ]);

  return (
    <ReportShell kind="frequent" title="Veículos frequentes"
      description="As placas que mais aparecem nas câmeras. Um carro não cadastrado que entra todo dia pode ser um prestador sem cadastro."
      actions={<>
        <ExportButtons disabled={!query} input={() => (query ? { kind: 'frequent', params: query, title: 'Veículos frequentes', filtersText: filtersText(f, quick.map(q => q.charAt(0).toUpperCase() + q.slice(1))) } : null)} />
        {ctx && <ScheduleButton kind="frequent" unitIds={f.filter?.unitIds ?? []} cameraIds={f.cameraIds} companyId={ctx.companyId} />}
      </>}>
      {f.loading ? <Loading /> : !ctx ? (
        <EmptyState title="Nenhuma câmera de placa" description={f.error instanceof Error ? f.error.message : 'Não há câmeras de placa disponíveis para este relatório.'} />
      ) : (
        <>
          <div className="rp-toolbar">
            <ReportFilterBar f={f} />
          </div>
          <div className="rp-quick" role="group" aria-label="Filtros rápidos">
            <button type="button" className={`chip${onlyUnregistered ? ' active' : ''}`} aria-pressed={onlyUnregistered}
              onClick={() => { f.set({ 'nao-cadastrados': onlyUnregistered ? null : '1' }); setShown(PAGE); }}>Só não cadastrados</button>
            <label className={`chip rp-chip-select${minDays ? ' active' : ''}`}>
              <span>Em</span>
              <select aria-label="Apareceu em pelo menos quantos dias" value={minDays} onChange={e => { f.set({ dias: Number(e.target.value) || null }); setShown(PAGE); }}>
                <option value={0}>qualquer nº de</option>
                {minDaysOptions.map(n => <option key={n} value={n}>{n} ou mais</option>)}
              </select>
              <span>dias</span>
            </label>
            <button type="button" className={`chip${nightOnly ? ' active' : ''}`} aria-pressed={nightOnly}
              onClick={() => { f.set({ noite: nightOnly ? null : '1' }); setShown(PAGE); }}>Só à noite (22h–05h)</button>
          </div>
          {error ? <EmptyState title="Não foi possível gerar o relatório" description={error instanceof Error ? error.message : 'Tente novamente.'} />
            : isLoading ? <Loading label="Procurando os veículos frequentes…" /> : (
              <>
                <p className="rp-count" aria-live="polite">
                  {rows.length ? <><strong>{rows.length.toLocaleString('pt-BR')}</strong> {rows.length === 1 ? 'veículo' : 'veículos'} com 2 ou mais passagens{rows.length >= 200 ? ' (os 200 mais frequentes)' : ''}.</> : null}
                  {' '}Ordenados por dias diferentes em que apareceram.
                </p>
                <DataTable className="rp-freq-table" rowKeys={rows.slice(0, shown).map(r => r.plate)}
                  headers={['Placa', 'Veículo', 'Passagens', 'Última e primeira vez', 'Horário típico', 'Situação', 'Ações']}
                  rows={tableRows}
                  empty={onlyUnregistered ? 'Nenhum veículo não cadastrado apareceu 2 vezes ou mais neste período.' : 'Nenhum veículo apareceu 2 vezes ou mais neste período.'} />
                {rows.length > shown && (
                  <div className="rp-more"><Button onClick={() => setShown(s => s + PAGE)}>Mostrar mais {Math.min(PAGE, rows.length - shown)}</Button></div>
                )}
              </>
            )}
        </>
      )}
    </ReportShell>
  );
}
