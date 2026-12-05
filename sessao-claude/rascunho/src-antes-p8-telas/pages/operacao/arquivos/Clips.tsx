// /gravacoes/cortes — "Cortes e timelapses", aba Cortes: lista (padrão) e calendário (mês, semana, dia).
// /gravacoes/cortes/:id — detalhe com player, dados, cadeia de custódia, links e histórico de acessos.
// Filtros no endereço: ?q=&camera=&empresa=&responsavel=&de=&ate=&status=&vista=calendario&escala=&dia=
import { useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { usePlaybackSource, useCollection, useFileProgress } from '../../../api/hooks';
import type { Camera, Clip } from '../../../api/types';
import { Badge, Button, Card, DataTable, EmptyState, Icon, Loading, PageHeader } from '../../../components/ui';
import { VideoSurface } from '../../../components/VideoPlayer';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useDebouncedQuery, useIsMobile, useQueryParam, useSetQuery } from '../../../hooks/useQueryParams';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import { useVisibleEvents } from '../../../hooks/useVisibleEvents';
import { CLIP_SPEEDS, CLIP_STATUS, canDownload, durationSeconds, formatDuration } from '../../../lib/clips';
import { cx, normalize } from '../../../lib/core';
import { brDateTime, brDay, todayIso } from '../../../lib/dates';
import { isDemo } from '../shared';
import { ClipCalendar } from './ClipCalendar';
import { RequestPermissionButton } from '../../supervisao/RequestPermission';
import {
  AccessLogCard, ActionsCard, Facts, FileMissing, FileTabs, IntegrityCard, LinksCard, RowActions, StatusCell, ValidityCell,
  cameraName, expired, filePath, periodLabel, useFileActions
} from './shared';

const FILTER_KEYS = ['q', 'camera', 'empresa', 'responsavel', 'de', 'ate', 'status'];

/* ---------- Filtros ---------- */

export function filterClips(clips: Clip[], params: URLSearchParams, cameras: Camera[]) {
  const q = normalize(params.get('q') ?? '');
  const camera = params.get('camera'), company = params.get('empresa'), owner = params.get('responsavel'), status = params.get('status');
  const from = params.get('de'), to = params.get('ate');
  return clips.filter(c => {
    if (camera && !c.cameraIds.includes(camera)) return false;
    if (company && c.companyId !== company) return false;
    if (owner && c.createdBy !== owner) return false;
    if (status && c.status !== status) return false;
    if (from && brDay(c.end) < from) return false;
    if (to && brDay(c.start) > to) return false;
    if (q) {
      const text = normalize([c.protocol, c.name, ...c.cameraIds.map(id => cameraName(cameras, id))].join(' '));
      if (!text.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => b.start.localeCompare(a.start));
}

function FilterSelect({ queryKey, label, options }: { queryKey: string; label: string; options: Array<{ value: string; label: string }> }) {
  const value = useQueryParam(queryKey);
  const setQuery = useSetQuery();
  return (
    <label className="ar-filter"><span>{label}</span>
      <select className="field-control" value={value} onChange={e => setQuery({ [queryKey]: e.target.value })}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function FilterDate({ queryKey, label }: { queryKey: string; label: string }) {
  const value = useQueryParam(queryKey);
  const setQuery = useSetQuery();
  return (
    <label className="ar-filter ar-filter-date"><span>{label}</span>
      <input className="field-control" type="date" value={value} onChange={e => setQuery({ [queryKey]: e.target.value })} />
    </label>
  );
}

export function SearchBox({ placeholder }: { placeholder: string }) {
  const [text, setText] = useDebouncedQuery('q');
  return (
    <label className="ar-filter ar-search"><span>Buscar</span>
      <span className="ar-search-box"><Icon name="search" size={16} />
        <input className="field-control" type="search" value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      </span>
    </label>
  );
}

/** No celular, os filtros ficam num bloco recolhível. */
export function FilterShell({ mobile, keys, children }: { mobile: boolean; keys: string[]; children: ReactNode }) {
  const [params] = useSearchParams();
  const active = keys.filter(k => params.get(k)).length;
  const setQuery = useSetQuery();
  const clear = active ? <Button variant="ghost" icon="x" className="btn-sm ar-clear" onClick={() => setQuery(Object.fromEntries(keys.map(k => [k, ''])))}>Limpar filtros</Button> : null;
  if (!mobile) return <div className="ar-filters">{children}{clear}</div>;
  return (
    <details className="ar-filter-panel" open={active > 0 || undefined}>
      <summary><Icon name="filter" size={17} /><span>Filtrar</span><small>{active ? `${active} ${active === 1 ? 'ativo' : 'ativos'}` : 'Todos'}</small><Icon name="chevron" size={16} /></summary>
      <div className="ar-filters">{children}{clear}</div>
    </details>
  );
}

/* ---------- Lista ---------- */

export function ClipsPage() {
  const mobile = useIsMobile();
  const [params] = useSearchParams();
  const setQuery = useSetQuery();
  const { data: clips, isLoading } = useFileProgress('clips');
  const { data: cameras } = useVisibleCameras();
  const { data: events } = useVisibleEvents();
  const companies = useCollection('companies');
  const { can } = useMyPermissions();
  const actions = useFileActions(cameras);
  const view = params.get('vista') === 'calendario' ? 'calendar' : 'list';

  const rows = filterClips(clips, params, cameras);
  const companyIds = [...new Set([...clips.map(c => c.companyId), ...cameras.map(c => c.companyId ?? null)].filter((x): x is string => !!x))];
  const owners = [...new Map(clips.map(c => [c.createdBy, c.createdByName])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const cameraOptions = cameras.slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const working = clips.filter(c => c.status === 'queued' || c.status === 'processing').length;

  const headers = ['Protocolo', 'Nome', 'Câmera', 'Período', 'Responsável', 'Situação', 'Validade', mobile ? '' : 'Ações'];
  const table = rows.map(c => {
    const event = c.eventId ? events.find(e => e.id === c.eventId) : undefined;
    return [
      <Link className="mono ar-protocol" to={filePath(c)}>{c.protocol}</Link>,
      <span className="ar-name-cell">
        <Link className="ar-name" to={filePath(c)}>{c.name}</Link>
        {c.eventId && <Link className="ar-sub link" to={`/alertas/${encodeURIComponent(c.eventId)}`}><Icon name="bell" size={12} />{event ? event.title : 'Ocorrência ' + c.eventId}</Link>}
      </span>,
      <span className="ar-cams">{c.cameraIds.map(id => <span key={id}>{cameraName(cameras, id)}</span>)}</span>,
      <span className="ar-period"><span>{periodLabel(c.start, c.end)}</span><small className="muted">{formatDuration(durationSeconds(c.start, c.end))}{c.speed !== 'normal' ? ` · ${c.speed}` : ''}</small></span>,
      c.createdByName,
      <StatusCell item={c} />,
      <ValidityCell item={c} />,
      <RowActions item={c} actions={actions} />
    ];
  });

  const empty = !isLoading && clips.length === 0;
  return (
    <div className="section-stack ar-page">
      <PageHeader title="Cortes e timelapses" description="Trechos copiados das gravações, com protocolo, validade e registro de quem baixou."
        actions={can('recordings.export') ? <Button variant="primary" icon="film" to="/gravacoes">Novo corte</Button> : undefined} />
      <FileTabs active="clips" />
      {isLoading ? <Loading /> : empty ? (
        <EmptyState title="Nenhum corte ainda" description={can('recordings.export') ? 'Abra uma gravação, marque o início e o fim do trecho e clique em "Gerar corte".' : 'Os cortes da sua equipe aparecem aqui.'}
          action={<Button variant="primary" icon="film" to="/gravacoes">Ir para Gravações</Button>} />
      ) : <>
        <div className="ar-toolbar">
          <div className="segmented ar-view" role="group" aria-label="Forma de ver">
            <button type="button" className={cx(view === 'list' && 'active')} aria-pressed={view === 'list'} onClick={() => setQuery({ vista: '' })}><Icon name="menu" size={15} />Lista</button>
            <button type="button" className={cx(view === 'calendar' && 'active')} aria-pressed={view === 'calendar'} onClick={() => setQuery({ vista: 'calendario' })}><Icon name="calendar" size={15} />Calendário</button>
          </div>
          <span className="muted small">{rows.length} de {clips.length} {clips.length === 1 ? 'corte' : 'cortes'}{working ? ` · ${working} gerando` : ''}</span>
        </div>
        <FilterShell mobile={mobile} keys={FILTER_KEYS}>
          <SearchBox placeholder="Protocolo ou nome" />
          <FilterSelect queryKey="camera" label="Câmera" options={[{ value: '', label: 'Todas' }, ...cameraOptions.map(c => ({ value: c.id, label: c.name }))]} />
          {companyIds.length > 1 && <FilterSelect queryKey="empresa" label="Empresa" options={[{ value: '', label: 'Todas' }, ...companyIds.map(id => ({ value: id, label: companies.data.find(c => c.id === id)?.name ?? id }))]} />}
          {owners.length > 1 && <FilterSelect queryKey="responsavel" label="Responsável" options={[{ value: '', label: 'Todos' }, ...owners.map(([id, name]) => ({ value: id, label: name }))]} />}
          <FilterDate queryKey="de" label="De" />
          <FilterDate queryKey="ate" label="Até" />
          <FilterSelect queryKey="status" label="Situação" options={[{ value: '', label: 'Todas' }, ...Object.entries(CLIP_STATUS).map(([value, s]) => ({ value, label: s.label }))]} />
        </FilterShell>
        {view === 'calendar'
          ? <ClipCalendar clips={rows} cameras={cameras} mobile={mobile} />
          : <DataTable headers={headers} rows={table} rowKeys={rows.map(c => c.id)} className="ar-table" empty="Nenhum corte com estes filtros." />}
        <p className="ar-foot muted small"><Icon name="info" size={14} />Cortes vencidos ficam como "Expirado" e não podem mais ser baixados. A validade máxima depende do plano.{isDemo() ? ' Na demonstração, o andamento é simulado.' : ''}</p>
      </>}
    </div>
  );
}

/* ---------- Detalhe ---------- */

function ClipPlayer({ clip, cameras }: { clip: Clip; cameras: Camera[] }) {
  const [cameraId, setCameraId] = useState(clip.cameraIds[0]);
  const camera = cameras.find(c => c.id === cameraId);
  const ready = canDownload(clip, todayIso());
  const { data: source } = usePlaybackSource(ready && camera ? camera.id : undefined, clip.start);
  const demo = isDemo();
  return (
    <section className="card ar-player-card" aria-label="Vídeo do corte">
      <div className="camera-tile ar-player">
        <div className="camera-frame">
          {ready && camera ? <VideoSurface source={source} label={`${clip.protocol} · ${camera.name}`} /> : <div className="camera-scene camera-connecting" aria-hidden="true" />}
          <div className="camera-top"><span className="camera-live camera-live-off"><span />{clip.protocol}</span>{!demo && <span className="camera-resolution">{CLIP_SPEEDS.find(s => s.value === clip.speed)?.label}</span>}</div>
          {!ready && (
            <div className="ar-player-state">
              <Icon name={expired(clip) ? 'lock' : clip.status === 'failed' ? 'alert' : 'loader'} size={26} />
              <strong>{expired(clip) ? 'Corte expirado' : clip.status === 'failed' ? 'Não foi possível gerar' : clip.status === 'queued' ? 'Na fila' : `Processando ${clip.progress}%`}</strong>
              <small>{expired(clip) ? 'O arquivo não está mais disponível.' : clip.status === 'failed' ? clip.failReason ?? '' : 'O vídeo aparece aqui quando ficar pronto.'}</small>
            </div>
          )}
          {clip.options.timestamp && ready && <div className="camera-bottom"><span className="mono">{brDateTime(clip.start)}</span></div>}
          {clip.options.watermark && ready && <span className="ar-watermark" aria-hidden="true">{clip.createdByName} · {clip.protocol}</span>}
          {demo && ready && <span className="camera-demo-label">CENA ILUSTRATIVA</span>}
        </div>
      </div>
      {clip.cameraIds.length > 1 && (
        <div className="chips ar-player-cams" role="group" aria-label="Câmera do corte">
          {clip.cameraIds.map(id => <button key={id} type="button" className={cx('chip', id === cameraId && 'active')} aria-pressed={id === cameraId} onClick={() => setCameraId(id)}>{cameraName(cameras, id)}</button>)}
        </div>
      )}
    </section>
  );
}

export function ClipDetailPage() {
  const { id } = useParams();
  const { data: clips, isLoading } = useFileProgress('clips');
  const { data: cameras } = useVisibleCameras();
  const { data: events } = useVisibleEvents();
  const actions = useFileActions(cameras);
  const { can } = useMyPermissions();
  const clip = clips.find(c => c.id === id);
  if (isLoading) return <Loading />;
  if (!clip) return <FileMissing kind="clips" />;
  const event = clip.eventId ? events.find(e => e.id === clip.eventId) : undefined;
  const seconds = durationSeconds(clip.start, clip.end);
  const options = [clip.options.timestamp && 'Data e hora na imagem', clip.options.watermark && 'Marca d’água com usuário e data do download'].filter(Boolean) as string[];
  const status = CLIP_STATUS[clip.status];

  return (
    <div className="section-stack ar-page">
      <Link className="back-link ar-back" to="/gravacoes/cortes"><Icon name="chevronLeft" size={16} />Cortes</Link>
      <PageHeader eyebrow={<span className="mono">{clip.protocol}</span>} title={clip.name}
        description={<>{clip.cameraIds.map(id => cameraName(cameras, id)).join(', ')} · {periodLabel(clip.start, clip.end)}</>}
        actions={<Badge tone={status.tone}>{status.label}{clip.status === 'processing' ? ` ${clip.progress}%` : ''}</Badge>} />
      {clip.gaps > 0 && <div className="callout callout-warning"><Icon name="alert" size={17} /><span>O trecho contém {clip.gaps} {clip.gaps === 1 ? 'parte' : 'partes'} sem gravação.</span></div>}
      <div className="ar-detail">
        <div className="ar-detail-main">
          <ClipPlayer clip={clip} cameras={cameras} />
          <Card title="Dados do corte">
            <Facts fields={[
              ['Protocolo', <span className="mono">{clip.protocol}</span>],
              ['Câmeras', clip.cameraIds.map(id => cameraName(cameras, id)).join(', ')],
              ['Período', `${brDateTime(clip.start)} → ${brDateTime(clip.end)}`],
              ['Duração', formatDuration(seconds)],
              ['Velocidade', CLIP_SPEEDS.find(s => s.value === clip.speed)?.label ?? clip.speed],
              ['Opções', options.length ? options.join(' · ') : 'Nenhuma'],
              ['Situação', <StatusCell item={clip} />],
              ['Validade', <ValidityCell item={clip} />],
              ['Responsável', clip.createdByName],
              ['Criado em', brDateTime(clip.createdAt)],
              ['Ocorrência', clip.eventId ? <Link className="link" to={`/alertas/${encodeURIComponent(clip.eventId)}`}>{event ? event.title : clip.eventId}</Link> : 'Sem ocorrência vinculada']
            ]} />
          </Card>
          <IntegrityCard files={clip.files} cameras={cameras} onDownload={actions.allowed(clip).download ? cameraId => actions.download(clip, cameraId) : undefined} />
        </div>
        <aside className="ar-detail-side">
          <ActionsCard item={clip} actions={actions} backTo="/gravacoes/cortes" />
          {can('recordings.export') && !can('recordings.share') && !expired(clip) && clip.status !== 'failed' && (
            <div className="callout callout-info at-perm">
              <Icon name="link" size={16} />
              <span>Para mandar este corte por link externo, peça a permissão ao administrador.</span>
              <RequestPermissionButton permission="recordings.share" variant="secondary" />
            </div>
          )}
          <LinksCard item={clip} actions={actions} />
          <AccessLogCard item={clip} />
        </aside>
      </div>
    </div>
  );
}
