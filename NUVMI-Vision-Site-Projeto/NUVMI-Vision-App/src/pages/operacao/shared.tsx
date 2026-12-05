// Peças comuns das telas de operação (mapa, ao vivo, gravações, câmeras e mosaicos).
// Conversão dos auxiliares de web/operacao.js e mobile/operacao.js da demonstração.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api } from '../../api';
import type { Camera, VmsEvent } from '../../api/types';
import { CameraTile } from '../../components/CameraTile';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, EmptyState, Icon, PageHeader } from '../../components/ui';
import { useDebouncedQuery, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { useVisibleCameras } from '../../hooks/useVisibleCameras';
import { cx, filterRows } from '../../lib/core';

export const isDemo = () => api.mode === 'mock';

export const MIN_RETENTION = 1;
export const MAX_RETENTION = 365;

export const cameraStatuses: Record<string, { label: string; tone: string }> = {
  online: { label: 'Online', tone: 'success' },
  offline: { label: 'Offline', tone: 'neutral' },
  error: { label: 'Com falha', tone: 'danger' }
};
export const statusKeys = Object.keys(cameraStatuses);
/**
 * Rascunho fica fora de `cameraStatuses` de propósito: Ao vivo e Mapa usam esse mapa (legenda, filtro, pinos)
 * e nunca mostram rascunhos. Só a lista de Câmeras e a ficha da câmera usam este estado.
 */
export const draftStatus = { label: 'Rascunho', tone: 'warning' };

export interface LayoutOption { value: number; label: string }
export const layouts: LayoutOption[] = [
  { value: 4, label: '4 posições · 2 × 2' },
  { value: 6, label: '6 posições · 3 × 2' },
  { value: 9, label: '9 posições · 3 × 3' }
];
export const mobileLayouts: LayoutOption[] = [
  { value: 4, label: '4 posições' },
  { value: 6, label: '6 posições' },
  { value: 9, label: '9 posições' }
];
export const liveLayouts: LayoutOption[] = [{ value: 1, label: '1 posição' }, ...layouts];
export const sceneOptions = [
  { value: '0', label: 'Cena 1' }, { value: '1', label: 'Cena 2' },
  { value: '2', label: 'Cena 3' }, { value: '3', label: 'Cena 4' }
];

export const cameraPath = (id: string) => '/cameras/' + encodeURIComponent(id);
export const mosaicPath = (id: string) => '/mosaicos/' + encodeURIComponent(id);
export const link = (path: string, params?: Record<string, string | number>) =>
  path + (params ? '?' + new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)])).toString() : '');
export const validLayout = (value: unknown, options: LayoutOption[] = layouts, fallback = 4) =>
  options.some(item => item.value === Number(value)) ? Number(value) : fallback;
export const pad2 = (n: number) => String(n).padStart(2, '0');

export function hasLocation(camera: Camera) {
  const lat = camera.lat as unknown, lng = camera.lng as unknown;
  return lat !== null && lat !== undefined && lat !== '' && lng !== null && lng !== undefined && lng !== '' &&
    Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && Math.abs(Number(lat)) <= 90 && Math.abs(Number(lng)) <= 180;
}

export function formatDate(isoDate: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  return isoDate.split('-').reverse().join('/');
}

export function cameraEvents(events: VmsEvent[], cameraId: string) {
  return events.filter(event => event.cameraId === cameraId).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}

export function StatusBadge({ camera }: { camera: Camera }) {
  const state = camera.status === 'draft' ? draftStatus : cameraStatuses[camera.status] || cameraStatuses.offline;
  return <Badge tone={state.tone}>{state.label}</Badge>;
}

/**
 * Câmeras que a pessoa vê e que passam pelos filtros do endereço (q, unit, status).
 * `includeDrafts` só na lista de Câmeras; Ao vivo e Mapa continuam sem rascunhos.
 */
export function useCameraMatches({ includeDrafts = false }: { includeDrafts?: boolean } = {}) {
  const { data: cameras, isLoading, isHidden } = useVisibleCameras({ includeDrafts });
  const [params] = useSearchParams();
  const q = params.get('q') || '', status = params.get('status'), unit = params.get('unit');
  // ?location=missing: só as câmeras sem posição no mapa (link "Corrigir" do /mapa).
  const missing = params.get('location') === 'missing';
  const matches = filterRows(cameras, q, ['name', 'unit', 'location', 'ip', 'model'])
    .filter(camera => (!status || camera.status === status) && (!unit || camera.unit === unit)
      && (!missing || !hasLocation(camera) || (Number(camera.lat) === 0 && Number(camera.lng) === 0)));
  return { cameras, matches, isLoading, isHidden };
}

export interface SelectEntry { value: string; label: string }

export function SelectQuery({ queryKey, label, entries, value: forced }: { queryKey: string; label: string; entries: SelectEntry[]; value?: string }) {
  const current = useQueryParam(queryKey);
  const value = forced ?? current;
  const setQuery = useSetQuery();
  return (
    <label className="op-filter"><span>{label}</span>
      <select className="field-control" value={value} onChange={e => setQuery({ [queryKey]: e.target.value })}>
        {entries.map(entry => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
      </select>
    </label>
  );
}

export function SearchQuery({ placeholder }: { placeholder: string }) {
  const [text, setText] = useDebouncedQuery('q');
  return (
    <label className="op-search"><Icon name="search" size={17} />
      <input className="field-control" type="search" value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

export function unitOptions(cameras: Camera[]): SelectEntry[] {
  const units = [...new Set(cameras.map(camera => camera.unit).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return [{ value: '', label: 'Todas as unidades' }, ...units.map(unit => ({ value: unit, label: unit }))];
}

export function statusOptions({ drafts = false }: { drafts?: boolean } = {}): SelectEntry[] {
  return [
    { value: '', label: 'Todos os estados' },
    ...Object.entries(cameraStatuses).map(([value, item]) => ({ value, label: item.label })),
    ...(drafts ? [{ value: 'draft', label: draftStatus.label }] : [])
  ];
}

export function CameraFilters({ cameras, showSearch = true, drafts = false }: { cameras: Camera[]; showSearch?: boolean; drafts?: boolean }) {
  return (
    <div className="op-filters">
      {showSearch && <SearchQuery placeholder="Buscar câmera, local ou endereço" />}
      <SelectQuery queryKey="unit" label="Unidade" entries={unitOptions(cameras)} />
      <SelectQuery queryKey="status" label="Estado" entries={statusOptions({ drafts })} />
    </div>
  );
}

export function Back({ to, label }: { to: string; label: string }) {
  return <Link className="back-link op-back" to={to}><Icon name="chevronLeft" size={16} />{label}</Link>;
}

export function Missing({ kind, to }: { kind: 'Câmera' | 'Mosaico'; to: string }) {
  const title = kind + ' não encontrad' + (kind === 'Câmera' ? 'a' : 'o');
  return <>
    <PageHeader title={title} description="Confira o endereço ou escolha um registro da lista." />
    <EmptyState title={title} description={isDemo() ? 'O registro solicitado está indisponível nesta demonstração.' : 'O registro solicitado está indisponível.'}
      action={<Button to={to} icon="chevronLeft">Voltar à lista</Button>} />
  </>;
}

/** A câmera existe, mas está num grupo privado ou em outra unidade: não mostra nada dela, nem o nome. */
export function NoAccess({ to, label = 'Voltar às câmeras' }: { to: string; label?: string }) {
  const title = 'Você não tem acesso a esta câmera.';
  return <>
    <PageHeader title="Sem acesso" description="Esta câmera não está liberada para o seu usuário." />
    <EmptyState title={title} description="Ela faz parte de um grupo privado ou de outra unidade. Se precisar dela, peça acesso ao administrador da empresa."
      action={<Button to={to} icon="chevronLeft">{label}</Button>} />
  </>;
}

export function DefinitionList({ fields }: { fields: Array<[string, ReactNode]> }) {
  return (
    <dl className="op-definitions">
      {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === undefined || value === null || value === '' ? '—' : value}</dd></div>)}
    </dl>
  );
}

export function ToggleButton({ label, icon, selected, onClick }: { label: string; icon?: string; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" className={cx('op-toggle', selected && 'active')} aria-pressed={selected} onClick={onClick}>
      {icon && <Icon name={icon} size={16} />}{label}
    </button>
  );
}

export function SimulationNote({ children }: { children: ReactNode }) {
  return <p className="op-visual-note"><Icon name="info" size={16} /><span>{children}</span></p>;
}

function VacantSlot({ index }: { index: number }) {
  return <div className="op-view-empty"><span><Icon name="camera" size={25} /></span><small>Posição {pad2(index + 1)} livre</small></div>;
}

/** Grade de vídeo (ao vivo, mosaicos, prévia). Uma posição só usa o fluxo principal; as demais, o secundário. */
export function VideoGrid({ entries, layout, activeId, inspect = false, detection = false }: {
  entries: Array<Camera | null | undefined>; layout: number; activeId?: string; inspect?: boolean; detection?: boolean;
}) {
  const view = useInspectCamera();
  return (
    <div className={cx('op-feed-grid', `op-feed-layout-${layout}`, !entries.length && 'op-feed-blank')}>
      {Array.from({ length: layout }, (_, index) => {
        const camera = entries[index];
        return (
          <article key={index} className={cx('op-view-slot', camera && camera.id === activeId && 'op-view-active')}>
            {camera
              ? <CameraTile camera={camera} compact={layout !== 1} link={false} quality={layout === 1 ? 'main' : 'sub'} detection={detection && camera.status === 'online'} />
              : <VacantSlot index={index} />}
            {camera && layout !== 1 && <div className="op-feed-caption"><strong>{camera.name}</strong><small>{camera.unit}</small></div>}
            {camera && inspect && (
              <button type="button" className="op-feed-open" onClick={() => view(camera)} aria-label={`Ampliar ${camera.name}`} title="Ampliar imagem">
                <Icon name="maximize" size={17} />
              </button>
            )}
          </article>
        );
      })}
    </div>
  );
}

/** Abre a câmera ampliada (fluxo principal) numa janela. */
export function useInspectCamera() {
  const { openModal, closeModal } = useFeedback();
  const navigate = useNavigate();
  return useCallback(async (camera: Camera) => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    openModal({
      title: camera.name,
      body: <div className="op-inspect-scene"><CameraTile camera={camera} link={false} quality="main" />{isDemo() && <SimulationNote>Cena estática de demonstração.</SimulationNote>}</div>,
      footer: <>
        <Button icon="arrowUpRight" onClick={() => { closeModal(); navigate(cameraPath(camera.id)); }}>Ver detalhes</Button>
        <Button onClick={closeModal}>Fechar</Button>
      </>,
      wide: true
    });
  }, [openModal, closeModal, navigate]);
}

/** Painel com botão de tela cheia (usa a API do navegador; se bloqueada, amplia dentro da página). */
export function FeedPanel({ toolbar, children, showLabel }: { toolbar: (fullscreen: ReactNode) => ReactNode; children: ReactNode; showLabel?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const control = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [native, setNative] = useState(false);

  useEffect(() => {
    const panel = ref.current;
    if (!panel) return;
    const onChange = () => setNative(document.fullscreenElement === panel);
    panel.addEventListener('fullscreenchange', onChange);
    return () => panel.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggle = async () => {
    const panel = ref.current;
    if (!panel) return;
    if (document.fullscreenElement) { await document.exitFullscreen().catch(() => {}); return; }
    if (!expanded && panel.requestFullscreen) {
      try { await panel.requestFullscreen(); return; } catch { /* a página pode bloquear a tela cheia do navegador */ }
    }
    setExpanded(x => !x);
  };

  const button = (
    <button ref={control} type="button" className="op-toggle" onClick={toggle} aria-label="Alternar tela cheia" aria-pressed={native || expanded} title="Tela cheia">
      <Icon name="maximize" size={17} />{showLabel && 'Tela cheia'}
    </button>
  );

  return (
    <section ref={ref} className={cx('card op-live-panel', expanded && 'op-expanded-view')}
      onKeyDown={event => { if (event.key === 'Escape' && expanded) { setExpanded(false); control.current?.focus(); } }}>
      {toolbar(button)}
      {children}
    </section>
  );
}

/** Mensagem de validação no campo do formulário (como formMessage da demonstração). */
export function formMessage(form: HTMLFormElement, name: string, message: string, toast: (m: string, tone?: 'warning') => void) {
  const input = form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | null;
  if (input && 'setCustomValidity' in input) {
    input.setCustomValidity(message);
    form.reportValidity();
    input.setCustomValidity('');
  } else {
    toast(message, 'warning');
  }
}
