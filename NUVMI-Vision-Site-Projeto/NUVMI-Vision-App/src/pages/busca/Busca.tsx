// Buscar nas gravações (/busca, Passo 8): busca por descrição em português e por foto.
// Campo com sugestões, filtros em pílulas, faixa "Entendi assim", resultados agrupados (carrega mais ao rolar),
// detalhe à direita (folha no celular), buscas salvas com "Avisar quando aparecer" e ajuda "O que a busca entende".
// Endereço: ?q=<texto> (já busca), ?busca=<id> (repete a busca guardada), ?camera=<id> (pré-escolhe a câmera).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ApiError } from '../../api';
import { useSearchActions, useSearchContext, useSearchDescribe, useSearchHistory } from '../../api/hooks';
import type { DayPart, DescriptionHit, DescriptionSearchResult, PhotoQuery, SearchDescribeResult, SearchRecord, SearchUnderstanding } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Button, EmptyState, Icon, Loading, PageHeader } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useIsMobile, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { brDay, nowIso } from '../../lib/dates';
import { emptyUnderstanding, readParams, suggestionsFor, type DescriptionParams } from '../../lib/search';
import { RequestPermissionButton } from '../supervisao/RequestPermission';
import { HitDetail } from './descricao/Detail';
import { HelpBody, ReasonDialog, SaveSearchDialog, SavedSearches } from './descricao/Dialogs';
import { FilterBar } from './descricao/FilterBar';
import { defaultFilters, isDemo, periodOf, type AutoMarks, type Filters, type PhotoSearch, type SearchInput } from './descricao/model';
import { PhotoSearchModal, type PhotoMode } from './descricao/PhotoSearch';
import { ResultGrid, ResultsHeader } from './descricao/Results';
import { PhotoStrip, UnderstandingStrip } from './descricao/Understanding';

const TITLE = 'Buscar nas gravações';

export function SearchPage() {
  const { can } = useMyPermissions();
  if (!can('search.description')) {
    return (
      <div className="section-stack">
        <PageHeader title={TITLE} />
        <EmptyState title="Busca nas gravações não liberada"
          description="Seu perfil não pode buscar nas gravações por descrição ou por foto. Se precisa para o trabalho, peça ao administrador da empresa."
          action={<RequestPermissionButton permission="search.description" variant="secondary" />} />
      </div>
    );
  }
  return <DescriptionSearch />;
}

/** Busca feita: a entrada (para carregar mais), a primeira resposta e os resultados já recebidos. */
interface Run { input: SearchInput; result: DescriptionSearchResult; hits: DescriptionHit[]; photo: PhotoSearch | null }
type Outcome = 'done' | 'reason';
type RepeatParams = DescriptionParams & { dayPart?: DayPart | null; photo?: PhotoQuery | null; companyId?: string | null };

function DescriptionSearch() {
  const { can } = useMyPermissions();
  const { openModal, closeModal, toast } = useFeedback();
  const actions = useSearchActions();
  const navigate = useNavigate();
  const mobile = useIsMobile();
  const setQuery = useSetQuery();
  const [params] = useSearchParams();
  const qParam = params.get('q') ?? '', buscaParam = params.get('busca') ?? '', cameraParam = params.get('camera') ?? '';

  const [companyId, setCompanyId] = useState<string | null>(null);
  const ctxQ = useSearchContext(companyId);
  const ctx = ctxQ.data;
  const visible = useVisibleCameras();
  const history = useSearchHistory();
  const cameras = useMemo(() => (ctx ? visible.data.filter(c => ctx.cameras.some(x => x.id === c.id)) : []), [ctx, visible.data]);

  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [edit, setEdit] = useState<{ text: string; understood: SearchUnderstanding } | null>(null);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [auto, setAuto] = useState<AutoMarks>({ period: false, cameras: false, dayPart: false });
  const [photo, setPhoto] = useState<PhotoSearch | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [pending, setPending] = useState(0);
  const [searching, setSearching] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<DescriptionHit | null>(null);
  const [savedNote, setSavedNote] = useState<SearchRecord | null>(null);

  // "Entendi assim": entende o texto enquanto a pessoa digita (com espera).
  useEffect(() => { const t = setTimeout(() => setDebounced(text), 350); return () => clearTimeout(t); }, [text]);
  const typed = debounced.trim();
  const describe = useSearchDescribe(debounced, ctx?.companyId);
  const describeFor: SearchDescribeResult | null = describe.data && describe.data.text.trim() === typed ? describe.data : null;
  const [shownDescribe, setShownDescribe] = useState<SearchDescribeResult | null>(null);
  useEffect(() => { if (describeFor) setShownDescribe(describeFor); else if (!typed) setShownDescribe(null); }, [describeFor, typed]);
  const understood = edit && edit.text === typed ? edit.understood : describeFor?.understood ?? null;
  const shownUnderstood = edit && edit.text === typed ? edit.understood : shownDescribe?.understood ?? null;

  // Lugar e hora ditos no texto preenchem os filtros (só quando mudam no texto; mudança à mão vale até o texto mudar).
  const autoRef = useRef(auto);
  autoRef.current = auto;
  const applied = useRef<{ place: string | null; preset: string | null; dayPart: string | null }>({ place: null, preset: null, dayPart: null });
  const skipAuto = useRef<string | null>(null);
  const [appliedText, setAppliedText] = useState<string | null>(null);
  useEffect(() => {
    const d = describeFor;
    if (!d) return;
    const key = { place: d.place?.word ?? null, preset: d.preset, dayPart: d.dayPart };
    const prev = applied.current;
    applied.current = key;
    if (skipAuto.current !== null && skipAuto.current === d.text.trim()) { skipAuto.current = null; setAppliedText(d.text.trim()); return; }
    const a = autoRef.current;
    const patch: Partial<Filters> = {}, marks: Partial<AutoMarks> = {};
    if (key.place !== prev.place) {
      if (d.place) { patch.cameraIds = d.place.cameraIds; marks.cameras = d.place.cameraIds.length > 0; }
      else if (a.cameras) { patch.cameraIds = []; marks.cameras = false; }
    }
    if (key.preset !== prev.preset) {
      if (d.preset) { patch.preset = d.preset; marks.period = true; }
      else if (a.period) { patch.preset = 'today'; marks.period = false; }
    }
    if (key.dayPart !== prev.dayPart) { patch.dayPart = d.dayPart; marks.dayPart = !!d.dayPart; }
    if (Object.keys(patch).length) setFilters(f => ({ ...f, ...patch }));
    if (Object.keys(marks).length) setAuto(x => ({ ...x, ...marks }));
    setAppliedText(d.text.trim());
  }, [describeFor]);

  const placeWarning = shownDescribe?.place && !shownDescribe.place.cameraIds.length && !photo
    ? `Nenhuma câmera de ${shownDescribe.place.word} aqui: buscando em todas.` : null;

  const buildInput = useCallback((ps: PhotoSearch | null): SearchInput | null => {
    if (!ctx) return null;
    const { from, to } = periodOf(filters, ctx.retentionDays);
    return {
      companyId: ctx.companyId, text: ps ? '' : text.trim(), understood: ps ? emptyUnderstanding() : understood ?? emptyUnderstanding(), from, to, dayPart: filters.dayPart,
      unitIds: [], cameraIds: filters.cameraIds, group: filters.group, onlyWithPlate: filters.onlyWithPlate, order: filters.order, photo: ps?.query ?? null, preset: filters.preset
    };
  }, [ctx, filters, text, understood]);

  const applyResult = useCallback((input: SearchInput, r: DescriptionSearchResult, ps: PhotoSearch | null) => {
    setRun({ input, result: r, hits: r.hits, photo: ps });
    setPhoto(ps);
    setSelected(mobile ? null : r.hits[0] ?? null);
    setError(null);
  }, [mobile]);

  /** Primeira página de uma busca. Pessoa sem motivo na sessão (428): abre a janela do motivo e repete. */
  const runNew = useCallback(async (input: SearchInput, ps: PhotoSearch | null): Promise<Outcome> => {
    setSearching(true);
    try {
      const r = await actions.description(input);
      applyResult(input, r, ps);
      return 'done';
    } catch (e) {
      if (e instanceof ApiError && e.status === 428) {
        openModal({
          title: 'Motivo da busca de pessoas',
          body: <ReasonDialog onCancel={closeModal} onSubmit={async reason => {
            const r = await actions.description({ ...input, reason });
            applyResult(input, r, ps);
            closeModal();
          }} />
        });
        return 'reason';
      }
      throw e;
    } finally { setSearching(false); }
  }, [actions, applyResult, openModal, closeModal]);

  // Busca pedida (botão, sugestão, endereço, pílula ou filtro): espera o "Entendi assim" do texto atual.
  const lastQ = useRef<string | null>(null);
  useEffect(() => {
    if (!pending || !ctx || (companyId && ctx.companyId !== companyId)) return;
    if (!photo && typed.length >= 2 && !describe.isError) {
      if (!describeFor || describe.isFetching || appliedText !== typed) return;
    }
    if (!photo && typed !== text.trim()) return;
    setPending(0);
    const input = buildInput(photo);
    if (!input) return;
    if (!photo) { lastQ.current = input.text; setQuery({ q: input.text, busca: '' }); }
    runNew(input, photo).catch(e => setError(e instanceof ApiError ? e.message : 'Não deu para buscar agora. Tente de novo.'));
  }, [pending, ctx, companyId, photo, typed, text, describe.isError, describe.isFetching, describeFor, appliedText, buildInput, runNew, setQuery]);

  const searchText = (value: string) => {
    const v = value.trim();
    skipAuto.current = null;
    setText(value); setDebounced(value); setPhoto(null); setSavedNote(null);
    if (!v) { setError('Escreva o que você procura, por exemplo “SUV escuro”.'); return; }
    setError(null);
    setPending(n => n + 1);
  };

  // Endereço: ?q= e ?camera= (uma vez por valor).
  useEffect(() => {
    if (!qParam || qParam === lastQ.current) return;
    lastQ.current = qParam;
    setEdit(null);
    searchText(qParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qParam]);
  const cameraDone = useRef<string | null>(null);
  useEffect(() => {
    if (!cameraParam || cameraDone.current === cameraParam || visible.isLoading) return;
    const cam = visible.data.find(c => c.id === cameraParam);
    cameraDone.current = cameraParam;
    if (!cam) return;
    if (cam.companyId) setCompanyId(cam.companyId);
    setFilters(f => ({ ...f, cameraIds: [cam.id] }));
  }, [cameraParam, visible.data, visible.isLoading]);

  // ?busca=<id>: repete a busca guardada (os filtros guardados valem mais que o que o texto diz).
  const repeat = useCallback((rec: SearchRecord) => {
    if (rec.kind === 'plates') { navigate(`/ocr-lpr/busca?busca=${encodeURIComponent(rec.id)}`); return; }
    const p = readParams<RepeatParams>(rec.params);
    if (rec.kind === 'photo' && p.photo?.source !== 'crop') { toast('Busca por foto enviada ou “Mais como este” não se repete daqui. Faça a busca por foto de novo.', 'warning'); return; }
    if (rec.companyId) setCompanyId(rec.companyId);
    const t = (p.text ?? '').trim();
    const today = brDay(nowIso());
    const preset = p.preset && p.preset !== 'custom' ? p.preset : p.from && p.to ? 'custom' : 'today';
    setFilters({
      preset, fromDay: p.from ? brDay(p.from) : today, toDay: p.to ? brDay(p.to) : today, cameraIds: p.cameraIds ?? [], dayPart: p.dayPart ?? null,
      group: p.group ?? true, onlyWithPlate: p.onlyWithPlate ?? false, order: p.order ?? 'best'
    });
    setAuto({ period: false, cameras: false, dayPart: !!p.dayPart });
    setSavedNote(null); setError(null);
    if (rec.kind === 'photo' && p.photo) {
      const cam = ctx?.cameras.find(c => c.id === p.photo!.cameraId);
      setPhoto({ query: p.photo, preview: { kind: 'scene', scene: cam?.scene ?? 0, box: p.photo.box, caption: `recorte de ${cam?.name ?? 'câmera'}` } });
      setPending(n => n + 1);
      return;
    }
    skipAuto.current = p.cameraIds !== undefined ? t : null;
    setEdit(p.understood ? { text: t, understood: p.understood } : null);
    setPhoto(null);
    setText(t); setDebounced(t);
    lastQ.current = t;
    setPending(n => n + 1);
  }, [ctx, navigate, toast]);
  const buscaDone = useRef<string | null>(null);
  useEffect(() => {
    if (!buscaParam || buscaDone.current === buscaParam || history.isLoading || !ctx) return;
    buscaDone.current = buscaParam;
    const rec = history.data?.find(r => r.id === buscaParam);
    if (!rec) { setError('Busca guardada não encontrada. Ela pode ter sido apagada.'); return; }
    repeat(rec);
  }, [buscaParam, history.isLoading, history.data, ctx, repeat]);

  const rerun = () => { if (run) setPending(n => n + 1); };
  const changeFilters = (patch: Partial<Filters>, touched?: keyof AutoMarks) => {
    setFilters(f => ({ ...f, ...patch }));
    if (touched) setAuto(a => ({ ...a, [touched]: false }));
    rerun();
  };
  const changeUnderstood = (next: SearchUnderstanding) => {
    setEdit({ text: typed, understood: next });
    if (run && !run.photo) setPending(n => n + 1);
  };
  const changeCompany = (id: string) => {
    setCompanyId(id); setRun(null); setSelected(null); setPhoto(null); setSavedNote(null);
    setFilters(f => ({ ...f, cameraIds: [] })); setAuto(a => ({ ...a, cameras: false }));
    applied.current = { ...applied.current, place: null };
  };

  const loadMore = async () => {
    if (!run || run.result.nextCursor == null || loadingMore) return;
    setLoadingMore(true);
    const id = run.result.searchId;
    try {
      const r = await actions.description({ ...run.input, cursor: run.result.nextCursor, searchId: id });
      setRun(cur => (cur && cur.result.searchId === id ? { ...cur, result: { ...cur.result, nextCursor: r.nextCursor }, hits: [...cur.hits, ...r.hits.filter(h => !cur.hits.some(x => x.id === h.id))] } : cur));
    } catch (e) { toast(e instanceof ApiError ? e.message : 'Não deu para carregar mais.', 'danger'); }
    finally { setLoadingMore(false); }
  };

  // Revoga a prévia local da foto enviada quando ela sai de cena.
  useEffect(() => () => { if (photo?.preview.kind === 'image') URL.revokeObjectURL(photo.preview.url); }, [photo]);

  const openPhoto = (mode: PhotoMode, hit?: DescriptionHit | null) => {
    if (!ctx) return;
    openModal({
      title: mode === 'result' ? 'Mais como este' : 'Buscar por foto', wide: true,
      body: <PhotoSearchModal initialMode={mode} hit={hit} cameras={ctx.cameras} companyId={ctx.companyId} initialCameraId={filters.cameraIds[0] ?? cameraParam}
        onCancel={closeModal}
        onSearch={async ps => {
          const input = buildInput(ps);
          if (!input) return 'done';
          const outcome = await runNew(input, ps);
          if (outcome === 'done') { closeModal(); setSavedNote(null); }
          return outcome;
        }} />
    });
  };

  const onRated = (hit: DescriptionHit) => {
    setRun(cur => (cur ? { ...cur, hits: cur.hits.map(h => (h.id === hit.id ? hit : h)) } : cur));
    setSelected(hit);
  };

  const openSave = () => {
    if (!run || run.photo || !ctx) return;
    const i = run.input;
    const p: RepeatParams = { text: i.text, preset: i.preset, from: i.from, to: i.to, cameraIds: i.cameraIds, group: i.group, onlyWithPlate: i.onlyWithPlate, order: i.order, understood: run.result.understood, dayPart: i.dayPart ?? null };
    openModal({
      title: 'Salvar busca',
      body: <SaveSearchDialog text={i.text} label={i.text} params={JSON.stringify(p)} companyId={ctx.companyId} understood={run.result.understood} canNotify={can('plates.lists')}
        onCancel={closeModal}
        onSaved={rec => { closeModal(); setSavedNote(rec); toast(rec.watchEntryId ? `Busca “${rec.name}” salva. O alerta foi criado na lista de alerta.` : `Busca “${rec.name}” salva.`, 'success'); }} />
    });
  };
  const openSaved = () => openModal({ title: 'Minhas buscas salvas', wide: true, body: <SavedSearches onRepeat={rec => { closeModal(); buscaDone.current = rec.id; setQuery({ busca: rec.id, q: '' }); repeat(rec); }} /> });
  const openHelp = () => openModal({ title: 'O que a busca entende', wide: true, body: <HelpBody /> });

  const headerActions = (
    <>
      {ctx && ctx.companies.length > 1 && (
        <label className="bu-company">
          <span className="sr-only">Empresa</span>
          <Icon name="building" size={15} />
          <select className="field-control" value={ctx.companyId} onChange={e => changeCompany(e.target.value)} aria-label="Empresa">
            {ctx.companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <Button variant="ghost" icon="help" onClick={openHelp}>O que a busca entende</Button>
      <Button variant="secondary" icon="folder" onClick={openSaved}>Minhas buscas salvas</Button>
    </>
  );

  if (ctxQ.isLoading || (visible.isLoading && !ctx)) return <div className="section-stack"><PageHeader title={TITLE} /><Loading /></div>;
  if (!ctx) {
    return (
      <div className="section-stack">
        <PageHeader title={TITLE} />
        <EmptyState title="Nenhuma câmera para buscar" description={ctxQ.error instanceof Error ? ctxQ.error.message : 'Não há câmeras disponíveis para a busca.'} />
      </div>
    );
  }

  const suggestions = suggestionsFor(ctx.companyType);
  const recent = (history.data ?? []).filter(r => r.kind === 'description').slice(0, 5);
  const result = run?.result ?? null;
  const showDetail = !!(result && run!.hits.length && selected);
  const detail = selected && result ? (
    <HitDetail key={selected.id} hit={selected} searchId={result.searchId} canCut={can('recordings.export')} canPlates={can('plates.view')}
      onMoreLikeThis={h => openPhoto('result', h)} onRated={onRated} onClose={mobile ? () => setSelected(null) : undefined} />
  ) : null;

  return (
    <div className="section-stack bu-page">
      <PageHeader title={TITLE} description="Descreva o que procura, em português. A IA procura nas imagens guardadas das câmeras." actions={headerActions} />

      <div className="bu-top">
        <form className="bu-search" role="search" onSubmit={e => { e.preventDefault(); setEdit(edit && edit.text === text.trim() ? edit : null); searchText(text); }}>
          <Icon name="search" size={20} />
          <input className="bu-search-input" value={text} onChange={e => { setText(e.target.value); if (photo) setPhoto(null); }} placeholder="Ex.: SUV escuro, pessoa de camisa branca no jardim" aria-label="O que você procura" enterKeyHint="search" />
          {text && <button type="button" className="icon-button bu-search-clear" aria-label="Limpar texto" onClick={() => { setText(''); setDebounced(''); setEdit(null); }}><Icon name="x" size={16} /></button>}
          <div className="bu-search-actions">
            <Button variant="secondary" icon="camera" onClick={() => openPhoto('upload')}>Buscar por foto</Button>
            <Button variant="primary" type="submit" icon={searching ? 'loader' : undefined} disabled={searching}>{searching ? 'Buscando…' : 'Buscar'}</Button>
          </div>
        </form>
        <div className="bu-suggest">
          <span>Experimente:</span>
          {suggestions.map(s => <button key={s} type="button" className="bu-chip soft" onClick={() => { setEdit(null); searchText(s); }}>{s}</button>)}
        </div>
        <FilterBar filters={filters} auto={auto} cameras={cameras} retentionDays={ctx.retentionDays} onChange={changeFilters} />
        {photo ? (
          <PhotoStrip photo={photo} seen={result?.photo ?? null}
            onEdit={() => openPhoto(photo.query.source === 'upload' ? 'upload' : photo.query.source === 'crop' ? 'crop' : 'result', photo.hit)}
            onClear={() => { setPhoto(null); setRun(null); setSelected(null); }} />
        ) : (typed || shownUnderstood) ? (
          <UnderstandingStrip understood={shownUnderstood} loading={describe.isFetching} empty={!!describeFor?.empty && !edit} placeWarning={placeWarning}
            sensitiveOff={!ctx.sensitive?.on} onChange={changeUnderstood} />
        ) : null}
      </div>

      {error && <p className="error-message bu-error" role="alert">{error}</p>}
      {savedNote && (
        <p className="callout bu-saved-callout">
          <Icon name="checkCircle" size={16} />
          <span>Busca salva como “{savedNote.name}”. Ela fica em Minhas buscas salvas.{savedNote.watchEntryId && <> O aviso foi criado: <Link className="bu-link" to={`/listas-alerta/${encodeURIComponent(savedNote.watchEntryId)}`}>ver o alerta na lista</Link>.</>}</span>
          <button type="button" className="icon-button" aria-label="Dispensar" onClick={() => setSavedNote(null)}><Icon name="x" size={14} /></button>
        </p>
      )}

      {searching && !run ? <Loading label="Buscando nas imagens…" /> : !result ? (
        <div className="bu-intro card">
          <EmptyState title="O que você procura?"
            description="Escreva como contaria para alguém: “moto parada na calçada”, “portão aberto à noite”. Também dá para buscar por foto. Toda busca fica no registro de atividades."
            action={recent.length ? (
              <div className="bu-recent"><span>Buscas recentes:</span>{recent.map(r => <button key={r.id} type="button" className="bu-chip soft" onClick={() => repeat(r)}><Icon name="clock" size={12} />{r.label}</button>)}</div>
            ) : undefined} />
        </div>
      ) : (
        <div className={`bu-layout${showDetail && !mobile ? ' with-detail' : ''}`}>
          <section className={`bu-results${searching ? ' is-busy' : ''}`} aria-label="Resultados" aria-busy={searching}>
            {result.notice ? (
              <div className="card bu-notice">
                <EmptyState title={result.understood.sensitive ? 'Termo sensível' : 'Nada para mostrar'} description={result.notice}
                  action={<div className="bu-recent">{suggestions.slice(0, 4).map(s => <button key={s} type="button" className="bu-chip soft" onClick={() => { setEdit(null); searchText(s); }}>{s}</button>)}</div>} />
              </div>
            ) : (
              <>
                <div className="bu-results-bar">
                  <ResultsHeader result={result} group={run!.input.group} order={run!.input.order} />
                  {!run!.photo && <Button variant="ghost" icon="save" className="btn-sm" onClick={openSave}>Salvar busca</Button>}
                </div>
                {result.clamped && <p className="callout callout-info"><Icon name="info" size={15} /><span>O período foi cortado: a busca vai até onde o plano guarda as imagens ({result.retentionDays} dias).</span></p>}
                {run!.hits.length ? (
                  <ResultGrid hits={run!.hits} selectedId={selected?.id ?? null} onSelect={setSelected} canLoadMore={result.nextCursor != null} loadingMore={loadingMore} onLoadMore={loadMore} />
                ) : (
                  <div className="card bu-notice">
                    <EmptyState title="Nenhum resultado" description="Tente outro período, busque em todas as câmeras ou tire uma pílula do “Entendi assim”." />
                  </div>
                )}
              </>
            )}
            <p className="bu-foot">
              {isDemo() && <><Icon name="info" size={13} />Imagens ilustrativas. </>}
              Fotos seguidas do mesmo veículo viram um resultado só. A busca usa as imagens guardadas pela IA a cada passagem; no seu plano, são {result.retentionDays} dias.
            </p>
          </section>
          {showDetail && !mobile && <aside className="bu-aside card" aria-label="Detalhe do resultado">{detail}</aside>}
        </div>
      )}

      {showDetail && mobile && (
        <div className="bu-sheet-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null); }}>
          <section className="bu-sheet" role="dialog" aria-modal="true" aria-label="Detalhe do resultado">{detail}</section>
        </div>
      )}
    </div>
  );
}
