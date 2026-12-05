// /ocr-lpr/busca — Busca de placas (Passo 8, seção 4). Formulário à esquerda e passagens à direita (no celular, um embaixo do outro).
// Várias placas de uma vez, pedaços com ? e *, o que deixar de fora, período com limite, onde, sentido, veículo e leituras parecidas.
// Endereço: ?placa=ABC1D23[,NUV?M4?] preenche e já busca; ?busca=<id> repete uma busca do histórico.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { PlateSearchQuery, PlateSearchRow } from '../../api/types';
import { useSearchActions, useSearchContext, useSearchHistory } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Button, Card, EmptyState, Icon, Loading, PageHeader, TextField } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { excludeGroupLabels, plateSearchProblem, readParams, senseOf, type PlateParams } from '../../lib/search';
import { saveExport } from '../relatorios/shared';
import { FixRead } from './placas/FixRead';
import { FormSummary, PlateForm } from './placas/PlateForm';
import { PlateMap, whenText } from './placas/PlateMap';
import { PlateResults, type ResultState } from './placas/PlateResults';
import { PlateTabs } from './placas/PlateTabs';
import { emptyForm, fromParams, isDemo, queryLabel, splitTerms, toParams, toQuery, type PlateFormState } from './placas/state';

export function PlateSearchPage() {
  const { can } = useMyPermissions();
  const allowed = can('plates.view');
  const header = (
    <PageHeader title="Busca de placas" description="Várias placas de uma vez, pedaço da placa, características do veículo e o que deixar de fora." />
  );
  if (!allowed) {
    return <div className="section-stack bp-page">{header}<Card><EmptyState title="Sem acesso à busca de placas" description="A busca de placas é para administradores, coordenadores e operadores. Peça a permissão ao administrador." /></Card></div>;
  }
  return <PlateSearch header={header} />;
}

function PlateSearch({ header }: { header: React.ReactNode }) {
  const { can } = useMyPermissions();
  const mobile = useIsMobile();
  const [params] = useSearchParams();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const context = useSearchContext(companyId);
  const ctx = context.data;
  const history = useSearchHistory();
  const { data: visible } = useVisibleCameras();
  const actions = useSearchActions();
  const { toast, openModal, closeModal } = useFeedback();

  const [form, setForm] = useState<PlateFormState>(emptyForm);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<(ResultState & { query: PlateSearchQuery; preset: PlateFormState['preset'] }) | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [grouped, setGrouped] = useState(false);
  const [corrected, setCorrected] = useState<Record<string, string>>({});
  /** Celular: depois de buscar, o formulário vira um resumo. */
  const [editing, setEditing] = useState(true);
  const resultsRef = useRef<HTMLDivElement>(null);

  const cameras = useMemo(() => {
    const ids = new Set((ctx?.cameras ?? []).map(c => c.id));
    return visible.filter(c => ids.has(c.id));
  }, [visible, ctx]);
  const senseAvailable = useMemo(() => (ctx?.cameras ?? [])
    .filter(c => c.plates && (!form.cameraIds.length || form.cameraIds.includes(c.id)))
    .some(c => !!senseOf(c.sense)), [ctx, form.cameraIds]);

  const focusField = (id: string) => setTimeout(() => {
    const el = document.getElementById(id);
    el?.focus();
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 0);

  const run = useCallback(async (f: PlateFormState) => {
    if (!ctx) return;
    const sense = ctx.cameras.filter(c => c.plates && (!f.cameraIds.length || f.cameraIds.includes(c.id))).some(c => !!senseOf(c.sense));
    const query = toQuery(f, ctx.companyId, ctx.plateRetentionDays, sense);
    const problem = plateSearchProblem(query);
    if (problem) { setErrors({ [problem[0]]: problem[1] }); focusField(problem[0]); return; }
    setErrors({}); setFailure(null); setBusy(true);
    try {
      const r = await actions.plates(query);
      setResult({ meta: r, rows: r.rows, query, preset: f.preset });
      setCorrected({});
      if (mobile) { setEditing(false); setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Não foi possível buscar.';
      if (/per[ií]odo/i.test(msg)) { setErrors({ 'ps-period': msg }); focusField('ps-period'); } else setFailure(msg);
    } finally { setBusy(false); }
  }, [actions, ctx, mobile]);

  // ?placa=… e ?busca=<id>: preenchem e já buscam (uma vez por endereço).
  const applied = useRef('');
  const pendingRun = useRef<PlateFormState | null>(null);
  const placa = params.get('placa') ?? '';
  const busca = params.get('busca') ?? '';
  useEffect(() => {
    if (!ctx) return;
    const key = `${placa}|${busca}`;
    if (key === '|' || applied.current === key) return;
    if (busca) {
      if (history.isLoading) return;
      applied.current = key;
      const rec = history.data?.find(r => r.id === busca && r.kind === 'plates');
      if (!rec) { toast('Busca guardada não encontrada.', 'warning'); return; }
      const next = fromParams(readParams<PlateParams>(rec.params), ctx.plateRetentionDays);
      setForm(next);
      if (rec.companyId && rec.companyId !== ctx.companyId && ctx.companies.some(c => c.id === rec.companyId)) {
        pendingRun.current = next; setCompanyId(rec.companyId);
      } else void run(next);
      return;
    }
    applied.current = key;
    const next = { ...emptyForm(), plates: [...new Set(placa.split(',').flatMap(splitTerms))] };
    setForm(next);
    void run(next);
  }, [ctx, placa, busca, history.isLoading, history.data, run, toast]);
  // Busca guardada de outra empresa: espera o contexto da empresa certa.
  useEffect(() => {
    if (ctx && pendingRun.current && (!companyId || ctx.companyId === companyId)) { const f = pendingRun.current; pendingRun.current = null; void run(f); }
  }, [ctx, companyId, run]);

  const onChange = (patch: Partial<PlateFormState>, field?: string) => {
    setForm(f => ({ ...f, ...patch }));
    if (field && errors[field]) setErrors(e => { const n = { ...e }; delete n[field]; return n; });
  };
  const clear = () => { setForm(emptyForm()); setErrors({}); setResult(null); setFailure(null); setGrouped(false); };
  const changeCompany = (id: string) => { setCompanyId(id); setForm(f => ({ ...f, cameraIds: [] })); setResult(null); };

  const loadMore = useCallback(async () => {
    if (!result || result.meta.nextCursor === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const r = await actions.plates({ ...result.query, cursor: result.meta.nextCursor, searchId: result.meta.searchId });
      setResult(prev => prev && prev.meta.searchId === result.meta.searchId
        ? { ...prev, rows: [...prev.rows, ...r.rows.filter(x => !prev.rows.some(y => y.id === x.id))], meta: { ...prev.meta, nextCursor: r.nextCursor } } : prev);
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Não foi possível carregar mais.', 'danger');
    } finally { setLoadingMore(false); }
  }, [actions, result, loadingMore, toast]);

  if (context.isLoading) return <div className="section-stack bp-page">{header}<PlateTabs current="search" /><Loading /></div>;
  if (context.error || !ctx) {
    return <div className="section-stack bp-page">{header}<PlateTabs current="search" /><Card><EmptyState title="Busca indisponível" description={context.error instanceof Error ? context.error.message : 'Não foi possível abrir a busca.'} /></Card></div>;
  }

  const groupLabels = excludeGroupLabels(ctx.residentLabel);
  const excludedText = (() => {
    if (!result) return '';
    const q = result.query, parts = [...q.exclude.plates, ...q.exclude.groups.map(g => (q.exclude.plates.length ? groupLabels[g].toLowerCase() : `os ${groupLabels[g].toLowerCase()}`))];
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0] ?? '';
    const n = result.meta.excluded;
    return `${n === 1 ? '1 passagem ficou' : `${n} passagens ficaram`} de fora${list ? ` (${list})` : ''}.`;
  })();
  const cameraLine = (r: PlateSearchRow) => `${r.cameraName} · ${whenText(r.at)}`;
  const openFix = (row: PlateSearchRow) => openModal({
    title: `Corrigir a leitura ${row.plate}`,
    body: <FixRead row={row} cameraLine={cameraLine(row)} onDone={v => setCorrected(c => ({ ...c, [row.id]: v }))} />
  });
  const openMap = () => result && openModal({ title: 'Passagens no mapa', wide: true, body: <PlateMap rows={result.rows} ctx={ctx} /> });
  const exportAs = async (format: 'pdf' | 'csv') => {
    if (!result) return;
    try {
      const file = await actions.exportPlates(result.query, format);
      saveExport(file);
      closeModal();
      toast(`Arquivo gerado. ${file.footer}`, 'success');
    } catch (e) { toast(e instanceof Error ? e.message : 'Não foi possível exportar.', 'danger'); }
  };
  const openExport = () => result && openModal({
    title: 'Exportar a busca',
    body: <div className="bp-export">
      <p>{result.meta.total === 1 ? '1 passagem' : `${result.meta.total} passagens`} de “{queryLabel(result.query)}”. O arquivo leva o seu nome e a hora em que foi gerado, e a exportação entra no registro de atividades.</p>
      <div className="bp-export-options">
        <button type="button" className="bp-export-option" onClick={() => void exportAs('pdf')}><Icon name="file" size={20} /><span><strong>PDF</strong><small>Pronto para imprimir</small></span></button>
        <button type="button" className="bp-export-option" onClick={() => void exportAs('csv')}><Icon name="download" size={20} /><span><strong>Planilha</strong><small>Abre no Excel ou similar</small></span></button>
      </div>
    </div>
  });
  const openSave = () => result && openModal({
    title: 'Salvar busca',
    body: <SaveSearch label={queryLabel(result.query)} onSave={async name => {
      await actions.save({ kind: 'plates', name, label: queryLabel(result.query), params: JSON.stringify(toParams(result.query, result.preset)), companyId: ctx.companyId });
      closeModal();
      toast('Busca salva. Ela aparece na lupa do topo para repetir.', 'success');
    }} />
  });

  return (
    <div className="section-stack bp-page">
      <PageHeader title="Busca de placas" description="Várias placas de uma vez, pedaço da placa, características do veículo e o que deixar de fora."
        actions={<>
          <Button variant="secondary" icon="map" disabled={!result?.rows.length} onClick={openMap}>Ver no mapa</Button>
          <Button variant="secondary" icon="download" disabled={!result?.rows.length} onClick={openExport}>Exportar</Button>
          <Button variant="secondary" icon="save" disabled={!result} onClick={openSave}>Salvar busca</Button>
        </>} />
      <PlateTabs current="search" />
      <div className="bp-layout">
        <aside className="card bp-side">
          {mobile && result && !editing
            ? <FormSummary form={form} retentionDays={ctx.plateRetentionDays} groupNames={form.groups.map(g => groupLabels[g])} onEdit={() => setEditing(true)} />
            : <PlateForm ctx={ctx} cameras={cameras} form={form} onChange={onChange} errors={errors} onSearch={() => void run(form)} onClear={clear} busy={busy}
              senseAvailable={senseAvailable} onCompany={changeCompany} />}
        </aside>
        <div className="bp-main" ref={resultsRef}>
          {failure && <p className="callout callout-warning" role="alert"><Icon name="alert" size={16} /><span>{failure}</span></p>}
          {busy && !result ? <Card><Loading label="Buscando passagens…" /></Card>
            : result ? (
              <PlateResults ctx={ctx} result={result} grouped={grouped} onGroup={setGrouped} loadingMore={loadingMore} onMore={() => void loadMore()}
                canFix={can('reads.fix')} corrected={corrected} onFix={openFix} excludedText={excludedText} demo={isDemo()} />
            ) : <Intro />}
        </div>
      </div>
    </div>
  );
}

function Intro() {
  return (
    <section className="card bp-intro" aria-label="Como buscar">
      <span className="bp-intro-icon"><Icon name="plate" size={26} /></span>
      <h2>Digite uma ou mais placas</h2>
      <p>Use <b className="mono">?</b> para uma letra ou número que não se sabe e <b className="mono">*</b> para o resto. Exemplos:</p>
      <ul>
        <li><span className="mono">ABC1D23</span> placa inteira, até o fim da guarda</li>
        <li><span className="mono">NUV?M4?</span> dois caracteres que não se sabe</li>
        <li><span className="mono">QWE*</span> começa com QWE</li>
      </ul>
      <p>Também dá para buscar só pelo veículo (tipo, cor, modelo), sem placa, em até 7 dias.</p>
    </section>
  );
}

function SaveSearch({ label, onSave }: { label: string; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(label);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError('Dê um nome para a busca.'); document.getElementById('bp-save-name')?.focus(); return; }
    setBusy(true);
    try { await onSave(name.trim()); } catch (err) { setError(err instanceof Error ? err.message : 'Não foi possível salvar.'); } finally { setBusy(false); }
  };
  return (
    <form className="bp-save" onSubmit={submit} noValidate>
      <TextField id="bp-save-name" label="Nome" value={name} maxLength={80} autoFocus onChange={e => { setName(e.target.value); setError(null); }}
        help="A busca guarda as placas e os filtros. O período é refeito a partir de agora quando você repete." aria-invalid={!!error || undefined} />
      {error && <p className="bp-error" role="alert">{error}</p>}
      <div className="bp-fix-actions"><Button type="submit" variant="primary" icon="save" disabled={busy}>{busy ? 'Salvando…' : 'Salvar busca'}</Button></div>
    </form>
  );
}
