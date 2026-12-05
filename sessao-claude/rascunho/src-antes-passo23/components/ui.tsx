// Componentes básicos. Mesma marcação e classes CSS da demonstração (src/web/ui.js),
// para que o visual fique idêntico.
import { useId, type ReactNode, type SelectHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cx } from '../lib/core';
import { iconPaths, type IconName } from './icon-paths';

export type { IconName };

export function Icon({ name, size = 18 }: { name: IconName | string; size?: number }) {
  const paths = (iconPaths as Record<string, string>)[name] ?? iconPaths.box;
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.65}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: paths }} />
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | string;

interface ButtonBase { children: ReactNode; variant?: ButtonVariant; icon?: IconName | string; className?: string }

/** Botão ou link com aparência de botão. Com `to` vira link de navegação. */
export function Button(props: ButtonBase & ({ to: LinkProps['to']; onClick?: () => void; 'aria-label'?: string } | ({ to?: undefined } & React.ButtonHTMLAttributes<HTMLButtonElement>))) {
  const { children, variant = 'secondary', icon, className, ...rest } = props;
  const cls = cx('btn', `btn-${variant}`, className);
  if ('to' in rest && rest.to !== undefined) {
    const { to, onClick, 'aria-label': ariaLabel } = rest as { to: LinkProps['to']; onClick?: () => void; 'aria-label'?: string };
    return <Link className={cls} to={to} onClick={onClick} aria-label={ariaLabel}>{icon && <Icon name={icon} />}{children}</Link>;
  }
  const buttonProps = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return <button type="button" {...buttonProps} className={cls}>{icon && <Icon name={icon} />}{children}</button>;
}

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | string;

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function PageHeader({ title, description, actions, eyebrow }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-subtitle">{description}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Card({ title, action, className, children }: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cx('card', className)}>
      {title && <div className="card-header"><h2 className="card-title">{title}</h2>{action}</div>}
      <div className="card-body">{children}</div>
    </section>
  );
}

export function Stat({ label, value, meta, icon = 'activity', tone }: { label: ReactNode; value: ReactNode; meta?: ReactNode; icon?: IconName | string; tone?: string }) {
  return (
    <div className={cx('stat', tone)}>
      <div className="stat-top"><span className="stat-label">{label}</span><span className="stat-icon"><Icon name={icon} size={19} /></span></div>
      <strong className="stat-value">{value}</strong>
      <div className="stat-meta">{meta}</div>
    </div>
  );
}

/** Tabela de dados. Cada linha é uma lista de células; `key` opcional por linha. */
export function DataTable({ headers, rows, empty = 'Nenhum registro encontrado.', className, rowKeys }: {
  headers: string[]; rows: ReactNode[][]; empty?: string; className?: string; rowKeys?: string[];
}) {
  return (
    <div className={cx('table-wrap', className)}>
      <table className="data-table">
        <thead><tr>{headers.map(h => <th scope="col" key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((row, r) => (
            <tr key={rowKeys?.[r] ?? r}>{row.map((cell, i) => <td key={i} data-label={headers[i] || ''}>{cell}</td>)}</tr>
          )) : <tr><td colSpan={headers.length} className="table-empty">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

interface FieldShell { label: ReactNode; help?: ReactNode; full?: boolean; required?: boolean }

function FieldWrap({ id, label, help, full, required, children }: FieldShell & { id: string; children: ReactNode }) {
  return (
    <div className={cx('field', full && 'full-width')}>
      <label className="field-label" htmlFor={id}>{label}{required && <> <span className="required">*</span></>}</label>
      {children}
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

/** Campo de texto. Funciona controlado (value/onChange) ou não controlado (defaultValue + FormData). */
export function TextField({ label, help, full, id, ...input }: FieldShell & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId(), fieldId = id || `f-${input.name || auto}`;
  return <FieldWrap id={fieldId} label={label} help={help} full={full} required={input.required}><input type="text" {...input} id={fieldId} className={cx('field-control', input.className)} /></FieldWrap>;
}

export type Option = string | { value: string; label: string };

export function SelectField({ label, help, full, id, options, ...select }: FieldShell & SelectHTMLAttributes<HTMLSelectElement> & { options: Option[] }) {
  const auto = useId(), fieldId = id || `f-${select.name || auto}`;
  return (
    <FieldWrap id={fieldId} label={label} help={help} full={full} required={select.required}>
      <select {...select} id={fieldId} className={cx('field-control', select.className)}>
        {options.map(o => typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </FieldWrap>
  );
}

export function TextAreaField({ label, help, full, id, ...area }: FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId(), fieldId = id || `f-${area.name || auto}`;
  return <FieldWrap id={fieldId} label={label} help={help} full={full} required={area.required}><textarea rows={4} {...area} id={fieldId} className={cx('field-control', area.className)} /></FieldWrap>;
}

export function EmptyState({ title, description, action }: { title: ReactNode; description: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name="search" size={28} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Tabs({ items }: { items: Array<{ label: string; to: string; active?: boolean }> }) {
  return (
    <nav className="tabs" aria-label="Seções">
      {items.map(x => <Link key={x.to} className={cx('tab', x.active && 'active')} to={x.to} aria-current={x.active ? 'page' : undefined}>{x.label}</Link>)}
    </nav>
  );
}

export function Sparkline({ values, height = 80, color = 'var(--primary)' }: { values: number[]; height?: number; color?: string }) {
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const pts = values.map((v, i) => `${(i / (values.length - 1 || 1)) * 300},${height - 5 - ((v - min) / (max - min || 1)) * (height - 10)}`);
  return (
    <svg className="sparkline" viewBox={`0 0 300 ${height}`} role="img" aria-label="Tendência demonstrativa">
      <path d={`M${pts.join(' L')} L300,${height} L0,${height} Z`} fill={color} opacity=".07" />
      <path d={`M${pts.join(' L')}`} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo() {
  return <><span className="brand-cloud" role="img" aria-label="Nuvem NUVMI" /><span className="brand-wordmark"><strong>NUVMI</strong><span>VISION</span></span></>;
}

export function Loading({ label = 'Carregando…' }: { label?: string }) {
  return <div className="empty-state" role="status"><span className="empty-icon"><Icon name="loader" size={28} /></span><p>{label}</p></div>;
}
