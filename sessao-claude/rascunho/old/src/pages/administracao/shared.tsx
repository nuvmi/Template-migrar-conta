// Peças comuns das telas de administração (web/administracao.js e mobile/administracao.js da demonstração).
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { api } from '../../api';
import { Badge, Card, EmptyState, Icon } from '../../components/ui';
import { useFeedback } from '../../components/feedback';
import { useDebouncedQuery, useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { filterRows } from '../../lib/core';

export const number = new Intl.NumberFormat('pt-BR');
export const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export const roles: Record<string, [string, string, string]> = {
  admin: ['Administrador', 'Configura o ambiente, gerencia acessos e acompanha a operação.', 'shield'],
  operator: ['Operador', 'Monitora câmeras, verifica gravações e acompanha ocorrências.', 'activity'],
  viewer: ['Visualizador', 'Consulta as áreas de monitoramento disponíveis para seu perfil.', 'eye']
};

export const statuses: Record<string, [string, string]> = {
  active: ['Ativo', 'success'], invited: ['Convite pendente', 'info'], disabled: ['Suspenso', 'neutral'],
  trial: ['Em avaliação', 'info'], inactive: ['Inativo', 'neutral'],
  completed: ['Concluída', 'success'], missed: ['Perdida', 'warning'], ongoing: ['Em andamento', 'info']
};

export const isDemo = () => api.mode === 'mock';

export const statusOptions = (values: string[]) => values.map(value => ({ value, label: statuses[value][0] }));

export function StatusBadge({ status }: { status: string }) {
  return Object.hasOwn(statuses, status) ? <Badge tone={statuses[status][1]}>{statuses[status][0]}</Badge> : <Badge>Indefinido</Badge>;
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return <Link className="back-link" to={to}><Icon name="chevronLeft" size={16} />{label}</Link>;
}

export function Missing({ title, description, base, label }: { title: string; description: string; base: string; label: string }) {
  return <div className="ad-page"><h1 className="sr-only">{title}</h1><BackLink to={base} label={label} /><Card><EmptyState title={title} description={description} /></Card></div>;
}

export function Info({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' }) {
  return <div className={`callout callout-${tone} ad-callout`}><Icon name={tone === 'warning' ? 'alert' : 'info'} size={18} /><p>{children}</p></div>;
}

export function initials(name: string) {
  return String(name || '').trim().split(/\s+/).slice(0, 2).map(word => word[0] || '').join('').toLocaleUpperCase('pt-BR');
}

export const detailLink = (base: string, id: string) => `${base}/${encodeURIComponent(id)}`;

export function LinkedName({ name, to, subtitle, icon }: { name: string; to: string; subtitle?: string; icon?: string }) {
  return (
    <Link className="ad-linked-name" to={to}>
      <span className="avatar avatar-sm ad-avatar" aria-hidden="true">{icon ? <Icon name={icon} size={18} /> : initials(name)}</span>
      <span className="ad-name-text"><strong>{name}</strong>{subtitle && <small>{subtitle}</small>}</span>
    </Link>
  );
}

export function RowAction({ to, name }: { to: string; name: string }) {
  const mobile = useIsMobile();
  return mobile
    ? <Link className="btn btn-secondary ad-row-action" to={to} aria-label={`Ver detalhes de ${name}`}><span>Ver detalhes</span><Icon name="chevronRight" size={17} /></Link>
    : <Link className="icon-button ad-row-action" to={to} aria-label={`Abrir ${name}`} title={`Abrir ${name}`}><Icon name="chevronRight" size={17} /></Link>;
}

/** Busca (?q=) e filtro de status (?status=) da lista. */
export function ListFilters({ placeholder, validStatuses, queryLabel }: { placeholder: string; validStatuses: string[]; queryLabel: string }) {
  const mobile = useIsMobile();
  const [q, setQ] = useDebouncedQuery('q');
  const selected = useQueryParam('status');
  const setQuery = useSetQuery();
  const current = mobile ? (validStatuses.includes(selected) ? selected : '') : selected;
  const select = (
    <select className="field-control" value={current} onChange={e => setQuery({ status: e.target.value })}>
      <option value="">Todos os status</option>
      {statusOptions(validStatuses).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  return (
    <div className="ad-list-controls">
      <label className="search-field ad-search"><Icon name="search" size={18} /><span className="ad-visually-hidden">{queryLabel}</span>
        <input type="search" autoComplete="off" enterKeyHint={mobile ? 'search' : undefined} value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} />
      </label>
      {mobile ? (
        <details className="ad-disclosure ad-filter-options" open={current ? true : undefined}>
          <summary><span><Icon name="filter" size={18} /><span>Filtros{current ? ` · ${statuses[current][0]}` : ''}</span></span><Icon name="chevron" size={18} /></summary>
          <label className="ad-filter"><span className="field-label">Status</span>{select}</label>
        </details>
      ) : (
        <label className="ad-filter"><Icon name="filter" size={16} /><span className="ad-visually-hidden">Filtrar por status</span>{select}</label>
      )}
    </div>
  );
}

/** Linhas filtradas pela busca e pelo status do endereço. */
export function useSubset<T extends { status: string }>(rows: T[], fields: Array<keyof T>, allowed: string[]) {
  const q = useQueryParam('q');
  const selected = useQueryParam('status');
  const searched = filterRows(rows, q, fields);
  return allowed.includes(selected) ? searched.filter(row => row.status === selected) : searched;
}

export function CountLabel({ filtered, total }: { filtered: number; total: number }) {
  return <span className="ad-count" aria-live="polite">{number.format(filtered)} de {number.format(total)} registros</span>;
}

/** Indicadores: grade na web; no celular ficam recolhidos num resumo. */
export function StatBlock({ summary, children }: { summary: string; children: ReactNode }) {
  const mobile = useIsMobile();
  if (!mobile) return <>{children}</>;
  return (
    <details className="ad-disclosure ad-stat-disclosure">
      <summary><span><Icon name="chart" size={18} /><strong>{summary}</strong></span><Icon name="chevron" size={18} /></summary>
      <div className="stats-grid ad-stats">{children}</div>
    </details>
  );
}

export function SwitchField({ name, title, description, defaultChecked }: { name: string; title: string; description: string; defaultChecked: boolean }) {
  return (
    <label className="ad-setting-switch">
      <span><strong>{title}</strong><small>{description}</small></span>
      <input type="checkbox" name={name} value="on" defaultChecked={defaultChecked} />
    </label>
  );
}

export function integerWithin(value: unknown, min: number, max: number) {
  const converted = Number(value);
  return !!String(value ?? '').trim() && Number.isInteger(converted) && converted >= min && converted <= max;
}

/** Aviso de validação (toast) e foco no campo, como na demonstração. */
export function useValidation() {
  const { toast } = useFeedback();
  return (message: string, form: HTMLFormElement | null, field: string) => {
    toast(message, 'warning');
    (form?.elements.namedItem(field) as HTMLElement | null)?.focus?.();
    return false;
  };
}

/** Texto de confirmação: menciona a demonstração só com os dados de exemplo. */
export const saved = (demo: string, real: string) => (isDemo() ? demo : real);

export const formValues = (form: HTMLFormElement) => Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
