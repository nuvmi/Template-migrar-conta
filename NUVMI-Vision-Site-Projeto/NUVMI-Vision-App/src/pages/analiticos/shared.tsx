// Peças comuns das telas de analíticos (web/analiticos.js e mobile/analiticos.js da demonstração).
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api } from '../../api';
import type { Camera, Model, Perimeter, VmsEvent } from '../../api/types';
import { CameraTile } from '../../components/CameraTile';
import { Badge, Button, EmptyState, Icon, PageHeader, type IconName } from '../../components/ui';
import { useDebouncedQuery, useSetQuery } from '../../hooks/useQueryParams';
import { cx } from '../../lib/core';

export const isDemo = () => api.mode === 'mock';

/** Item do histórico de revisão guardado no próprio registro. */
export interface HistoryItem { label: string; date: string; text: string }
// Campos extras que a demonstração guarda nos registros (ainda não fazem parte de api/types.ts).
export type AnEvent = VmsEvent & { history?: HistoryItem[]; perimeterId?: string };
export type AnModel = Model & { history?: HistoryItem[] };
export interface Zone { left: number; top: number; width: number; height: number }
export type AnPerimeter = Perimeter & { zone?: Zone | null };

export const severity: Record<string, [string, string]> = {
  critical: ['Crítica', 'danger'],
  warning: ['Atenção', 'warning'],
  info: ['Informativa', 'info']
};
export const review: Record<string, [string, string]> = {
  new: ['Novo', 'warning'],
  reviewing: ['Em revisão', 'info'],
  resolved: ['Resolvido', 'success']
};
export const eventKinds: Record<string, string> = {
  person: 'Pessoa',
  vehicle: 'Veículo',
  plate: 'Placa',
  face: 'Facial',
  loss: 'Prevenção de perdas',
  object: 'Objeto'
};
export const eventIcons: Record<string, IconName> = { person: 'user', vehicle: 'route', plate: 'plate', face: 'face', loss: 'shield', object: 'box' };

export { modules, type ModuleConfig, type ModuleKey } from './modules';
import { modules } from './modules';

export const modelStates: Record<string, [string, string]> = {
  active: ['Ativo', 'success'],
  testing: ['Em avaliação', 'info'],
  paused: ['Pausado', 'neutral']
};
export const modelTransitions: Record<string, string[]> = { active: ['paused'], testing: ['active', 'paused'], paused: ['testing'] };
export const modelActions: Record<string, string> = { active: 'Ativar na demonstração', testing: 'Retomar avaliação', paused: 'Pausar modelo' };
export const perimeterTypes: Record<string, string> = { person: 'Pessoa', vehicle: 'Veículo', object: 'Objeto' };
export const perimeterModes: Record<string, string> = { alarm: 'Gerar alerta', record: 'Marcar gravação' };
export const defaultZone: Zone = { left: 25, top: 22, width: 49, height: 53 };

export const detailPath = (path: string, id: string) => `${path}/${encodeURIComponent(id)}`;

export function optionEntries(labels: Record<string, string | [string, string]>) {
  return Object.entries(labels).map(([value, label]) => ({ value, label: Array.isArray(label) ? label[0] : label }));
}

export function StateBadge({ labels, value }: { labels: Record<string, [string, string]>; value: string }) {
  const [label, tone] = Object.hasOwn(labels, value) ? labels[value] : ['Sem classificação', 'neutral'];
  return <Badge tone={tone}>{label}</Badge>;
}

export function displayDate(value: string | undefined) {
  const iso = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return iso ? `${iso[3]}/${iso[2]}/${iso[1]}` : value || 'Sem data';
}

export function percent(value: unknown) {
  const number = typeof value === 'number' ? value : Number(String(value ?? '').replace('%', '').replace(',', '.'));
  return value !== '' && value != null && Number.isFinite(number) ? Math.max(0, Math.min(number, 100)) : null;
}

export function Confidence({ value }: { value: unknown }) {
  const number = percent(value);
  if (number === null) return <span className="muted">Sem leitura</span>;
  return <span className="an-confidence"><meter min={0} max={100} value={number} aria-label="Confiança da amostra" /><strong className="mono">{number.toLocaleString('pt-BR')}%</strong></span>;
}

export const kind = (event: VmsEvent) => eventKinds[event.type] ?? 'Ocorrência';

export function DemoCallout({ children }: { children: ReactNode }) {
  return <div className="callout callout-info an-demo"><Icon name="info" size={17} /><span>{children}</span></div>;
}

/** Aviso que só faz sentido com os dados de exemplo. */
export function DemoNotice({ children }: { children: ReactNode }) {
  return isDemo() ? <DemoCallout>{children}</DemoCallout> : null;
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return <Link className="back-link an-back" to={to}><Icon name="chevronLeft" size={16} />{label}</Link>;
}

export function Missing({ path, name }: { path: string; name: string }) {
  return <>
    <PageHeader title={name} description="Verifique o endereço ou volte à lista." />
    <EmptyState title="Registro não encontrado" description="Este registro pode ter sido removido da demonstração."
      action={<Button to={path} icon="chevronLeft">Voltar à lista</Button>} />
  </>;
}

export interface FilterOption { value: string; label: string }

export function SelectFilter({ label, queryKey, options }: { label: string; queryKey: string; options: FilterOption[] }) {
  const [params] = useSearchParams();
  const setQuery = useSetQuery();
  return (
    <label className="an-filter-field"><span>{label}</span>
      <select className="field-control" value={params.get(queryKey) || ''} onChange={e => setQuery({ [queryKey]: e.target.value })}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function SearchFilter({ placeholder }: { placeholder: string }) {
  const [text, setText] = useDebouncedQuery('q');
  return (
    <label className="search-field an-search"><Icon name="search" size={17} />
      <input type="search" value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

export function ClearFilters({ path }: { path: string }) {
  const [params] = useSearchParams();
  return [...params.values()].some(Boolean) ? <Button to={path} variant="ghost" icon="x">Limpar filtros</Button> : null;
}

/** Bloco recolhível da versão de celular. */
export function Disclosure({ label, meta, icon, className, open = false, children }: {
  label: string; meta: string; icon: IconName; className: string; open?: boolean; children: ReactNode;
}) {
  return (
    <details className={cx('an-disclosure', className)} open={open || undefined}>
      <summary>
        <span className="an-disclosure-title"><Icon name={icon} size={18} /><span>{label}</span></span>
        <span className="an-disclosure-meta">{meta}</span>
        <span className="an-disclosure-caret"><Icon name="chevron" size={18} /></span>
      </summary>
      <div className="an-disclosure-body">{children}</div>
    </details>
  );
}

export function FilterPanel({ keys, children }: { keys: string[]; children: ReactNode }) {
  const [params] = useSearchParams();
  const count = keys.filter(key => params.get(key)).length;
  return <Disclosure label="Filtrar resultados" meta={count ? `${count} ${count === 1 ? 'ativo' : 'ativos'}` : 'Todos'} icon="filter" className="an-filter-panel" open={count > 0}>{children}</Disclosure>;
}

/** No celular, envolve os controles no painel "Filtrar resultados". */
export function MaybeFilterPanel({ mobile, keys, children }: { mobile: boolean; keys: string[]; children: ReactNode }) {
  return mobile ? <FilterPanel keys={keys}>{children}</FilterPanel> : <>{children}</>;
}

export function DefinitionList({ entries }: { entries: Array<[string, ReactNode]> }) {
  return <dl className="an-definitions">{entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}

export function HistoryList({ items }: { items: HistoryItem[] }) {
  return (
    <ol className="an-history">
      {items.map((item, i) => <li key={i}><span className="an-history-dot" /><div><strong>{item.label}</strong><time>{item.date}</time><p>{item.text}</p></div></li>)}
    </ol>
  );
}

export const historyEntries = (record: { history?: HistoryItem[] }) =>
  Array.isArray(record.history) ? record.history.filter(item => item && typeof item === 'object') : [];

export function currentStamp() {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export function EventSource({ camera }: { camera: Camera | undefined }) {
  return camera
    ? <><Link className="link" to={detailPath('/cameras', camera.id)}>{camera.name}</Link><span className="an-cell-meta">{camera.unit || camera.location || ''}</span></>
    : <span className="muted">Câmera indisponível</span>;
}

export function CameraMedia({ camera }: { camera: Camera | undefined }) {
  return camera ? <CameraTile camera={camera} link={false} compact live={false} />
    : <div className="an-camera-missing"><Icon name="video" size={27} /><span>Imagem de referência indisponível</span></div>;
}

export function EventMedia({ camera, event }: { camera: Camera | undefined; event: VmsEvent }) {
  const showMarker = camera?.status === 'online' && modules.objects.types!.includes(event.type) && percent(event.confidence) !== null;
  return <>
    <CameraMedia camera={camera} />
    {showMarker && <span className="an-detection" aria-hidden="true"><span>{kind(event)} · amostra</span></span>}
  </>;
}

/** Botão-link com rótulo acessível próprio (o Button comum não repassa aria-label). */
export function LinkButton({ to, icon, variant = 'secondary', label, children }: { to: string; icon: IconName; variant?: string; label?: string; children: ReactNode }) {
  return <Link className={`btn btn-${variant}`} to={to} aria-label={label}><Icon name={icon} />{children}</Link>;
}

/** Mais recentes primeiro (data e hora). */
export const latestFirst = <T extends { date?: string; time?: string }>(rows: T[]) =>
  rows.slice().sort((a, b) => `${b.date ?? ''} ${b.time ?? ''}`.localeCompare(`${a.date ?? ''} ${a.time ?? ''}`));
