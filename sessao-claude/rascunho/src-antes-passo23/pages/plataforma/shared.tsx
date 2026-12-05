// Peças comuns das telas de Plataforma: status, barras de uso, filtros no endereço, seções de formulário,
// campos e prévia da marca. As regras puras ficam em ./rules.ts.
import { useId, useRef, type ChangeEvent, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import type { AnalyticKey, Brand } from '../../api/types';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Icon, SelectField, TextAreaField, TextField } from '../../components/ui';
import { useDebouncedQuery, useIsMobile, useQueryParam, useSetQuery } from '../../hooks/useQueryParams';
import { cx } from '../../lib/core';
import { brDate, todayIso } from '../../lib/dates';
import { analyticLabels } from '../../lib/permissions';
import { isDemo } from '../administracao/shared';
import {
  MAX_LOGO_BYTES, isHexColor, number, renderWatermark, termsLabels, unknownVariables, usageTone, type Usage
} from './rules';

export function PStatus({ map, status }: { map: Record<string, [string, string]>; status: string }) {
  const entry = map[status];
  return entry ? <Badge tone={entry[1]}>{entry[0]}</Badge> : <Badge>Indefinido</Badge>;
}

/** "8 de 20 câmeras do plano" com barra de progresso. Sem limite: só o total. */
export function UsageBar({ label, value, noun, compact }: { label?: ReactNode; value: Usage; noun: string; compact?: boolean }) {
  const tone = usageTone(value);
  const text = value.limit
    ? `${number.format(value.used)} de ${number.format(value.limit)} ${noun}`
    : `${number.format(value.used)} ${noun} · sem limite definido`;
  return (
    <div className={cx('pl-usage', compact && 'pl-usage-compact', `pl-usage-${tone}`)}>
      {label && <div className="pl-usage-head"><span>{label}</span>{value.limit > 0 && <strong>{value.percent}%</strong>}</div>}
      <div className="progress pl-progress" role="progressbar" aria-label={typeof label === 'string' ? label : noun}
        aria-valuemin={0} aria-valuemax={value.limit || value.used || 1} aria-valuenow={value.used}>
        <span style={{ width: `${value.limit ? Math.min(100, value.percent) : 0}%` }} />
      </div>
      <small className="pl-usage-text">{text}{value.over && <b> · acima do limite</b>}</small>
    </div>
  );
}

export function AnalyticBadges({ keys, empty = 'Nenhum analítico' }: { keys: AnalyticKey[]; empty?: string }) {
  if (!keys.length) return <span className="muted">{empty}</span>;
  return <span className="pl-badges">{keys.map(k => <Badge key={k} tone="info">{analyticLabels[k] ?? k}</Badge>)}</span>;
}

export interface FilterSpec { key: string; label: string; all: string; options: Array<{ value: string; label: string }> }

/** Busca (?q=) e filtros em selects, todos no endereço. No celular os selects ficam recolhidos. */
export function PlatformFilters({ placeholder, searchLabel, filters }: { placeholder: string; searchLabel: string; filters: FilterSpec[] }) {
  const mobile = useIsMobile();
  const [q, setQ] = useDebouncedQuery('q');
  const setQuery = useSetQuery();
  const [search] = useSearchParams();
  const params = Object.fromEntries(filters.map(f => [f.key, search.get(f.key) ?? '']));
  const active = filters.filter(f => params[f.key] && f.options.some(o => o.value === params[f.key]));
  const selects = filters.map(f => (
    <label key={f.key} className="ad-filter pl-filter">
      {mobile ? <span className="field-label">{f.label}</span> : <><Icon name="filter" size={16} /><span className="ad-visually-hidden">{f.label}</span></>}
      <select className="field-control" value={f.options.some(o => o.value === params[f.key]) ? params[f.key] : ''} onChange={e => setQuery({ [f.key]: e.target.value })}>
        <option value="">{f.all}</option>
        {f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  ));
  return (
    <div className="ad-list-controls">
      <label className="search-field ad-search"><Icon name="search" size={18} /><span className="ad-visually-hidden">{searchLabel}</span>
        <input type="search" autoComplete="off" enterKeyHint={mobile ? 'search' : undefined} value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} />
      </label>
      {mobile ? (
        <details className="ad-disclosure ad-filter-options" open={active.length ? true : undefined}>
          <summary><span><Icon name="filter" size={18} /><span>Filtros{active.length ? ` · ${active.length} ${active.length === 1 ? 'ativo' : 'ativos'}` : ''}</span></span><Icon name="chevron" size={18} /></summary>
          <div className="pl-filter-stack">{selects}</div>
        </details>
      ) : selects}
    </div>
  );
}

/** Seção de formulário: título, explicação curta e campos. */
export function FormSection({ title, description, icon, children, action }: { title: string; description?: string; icon?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="card pl-section">
      <div className="card-header pl-section-header">
        <div className="pl-section-title">
          {icon && <span className="pl-section-icon"><Icon name={icon} size={18} /></span>}
          <div><h2 className="card-title">{title}</h2>{description && <p className="pl-section-help">{description}</p>}</div>
        </div>
        {action}
      </div>
      <div className="card-body">{children}</div>
    </section>
  );
}

export function FormActions({ cancel, submit, disabled }: { cancel: string; submit: string; disabled?: boolean }) {
  const mobile = useIsMobile();
  const cancelButton = <Button to={cancel}>Cancelar</Button>;
  const submitButton = <Button icon="save" type="submit" variant="primary" disabled={disabled}>{submit}</Button>;
  return <div className="form-actions ad-form-actions pl-form-actions">{mobile ? <>{submitButton}{cancelButton}</> : <>{cancelButton}{submitButton}</>}</div>;
}

/** Fatos em lista de definição (mesmo visual de .ad-facts). */
export function Facts({ items, single }: { items: Array<[string, ReactNode]>; single?: boolean }) {
  return (
    <dl className={cx('ad-facts', single && 'ad-facts-single')}>
      {items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value === '' || value === null || value === undefined ? '—' : value}</dd></div>)}
    </dl>
  );
}

export const sampleWatermarkValues = () => ({ id: 'usr-0042', nome: 'Usuário exemplo', email: 'usuario@exemplo.test', data: brDate(todayIso()) });

/** Campos da marca (revenda ou empresa). Controlado: recebe a marca e devolve a nova. */
export function BrandFields({ value, onChange, owner }: { value: Brand; onChange: (brand: Brand) => void; owner: string }) {
  const { toast } = useFeedback();
  const fileRef = useRef<HTMLInputElement>(null);
  const colorId = useId();
  const set = (patch: Partial<Brand>) => onChange({ ...value, ...patch });
  const unknown = unknownVariables(value.watermark);

  function pickLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { toast('Use uma imagem PNG, JPG, WebP ou SVG.', 'warning'); return; }
    if (file.size > MAX_LOGO_BYTES) { toast(`A imagem tem ${Math.round(file.size / 1024)} KB. O limite é ${MAX_LOGO_BYTES / 1024} KB.`, 'warning'); return; }
    const reader = new FileReader();
    reader.onload = () => set({ logo: String(reader.result || '') });
    reader.onerror = () => toast('Não foi possível ler a imagem. Tente outra.', 'danger');
    reader.readAsDataURL(file);
  }

  return (
    <div className="pl-brand-fields">
      <div className="form-grid ad-form-grid">
        <div className="field">
          <span className="field-label">Logotipo</span>
          <div className="pl-logo-picker">
            <span className="pl-logo-thumb" style={{ background: value.logo ? 'var(--surface)' : value.color }}>
              {value.logo ? <img src={value.logo} alt={`Logotipo de ${owner || 'exemplo'}`} /> : <span aria-hidden="true">{(owner || 'N').trim().charAt(0).toUpperCase()}</span>}
            </span>
            <div className="pl-logo-actions">
              <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={pickLogo} aria-label="Enviar logotipo" name="logoFile" />
              <Button icon="download" onClick={() => fileRef.current?.click()}>{value.logo ? 'Trocar imagem' : 'Enviar imagem'}</Button>
              {value.logo && <Button variant="ghost" icon="trash" onClick={() => set({ logo: '' })}>Remover</Button>}
            </div>
          </div>
          <p className="field-help">PNG, JPG, WebP ou SVG de até {MAX_LOGO_BYTES / 1024} KB. Fundo transparente fica melhor.</p>
        </div>
        <div className="field">
          <label className="field-label" htmlFor={colorId}>Cor principal</label>
          <div className="pl-color">
            <input type="color" value={isHexColor(value.color) ? value.color : '#00776B'} onChange={e => set({ color: e.target.value.toUpperCase() })} aria-label="Escolher cor" />
            <input id={colorId} name="brandColor" className="field-control mono" value={value.color} maxLength={7} onChange={e => set({ color: e.target.value })} placeholder="#00776B" spellCheck={false} />
          </div>
          <p className="field-help">Usada no login, nos botões e na faixa das capturas.</p>
        </div>
        <TextField full label="Marca d'água das capturas" name="watermark" value={value.watermark} maxLength={120} onChange={e => set({ watermark: e.target.value })}
          placeholder="{nome} · {data}" help={<>Variáveis: <code>{'{id}'}</code> <code>{'{nome}'}</code> <code>{'{email}'}</code> <code>{'{data}'}</code> — trocadas pelos dados de quem fez a captura.</>} />
        <div className="field full-width">
          <span className="field-label">Prévia do texto</span>
          <div className="pl-watermark-preview mono" aria-live="polite">{renderWatermark(value.watermark, sampleWatermarkValues()) || 'Sem marca d’água'}</div>
          {unknown.length > 0 && <p className="field-help pl-warn">Variável não reconhecida: {unknown.map(v => `{${v}}`).join(', ')}. Ela aparecerá como texto.</p>}
        </div>
        <SelectField label="Termo de uso aceito no primeiro acesso" name="terms" value={value.terms} onChange={e => set({ terms: e.target.value as Brand['terms'] })}
          options={(Object.keys(termsLabels) as Brand['terms'][]).map(k => ({ value: k, label: termsLabels[k] }))} />
        {value.terms !== 'system' && (
          <TextAreaField full label="Texto do termo próprio" name="termsText" required value={value.termsText} maxLength={5000} onChange={e => set({ termsText: e.target.value })}
            placeholder="Escreva o termo de uso que as pessoas vão aceitar." />
        )}
      </div>
    </div>
  );
}

/** Como a marca aparece numa captura de câmera: logotipo, faixa na cor e marca d'água. */
export function BrandPreview({ brand, owner, scene = 1, caption }: { brand: Brand | null; owner: string; scene?: number; caption?: ReactNode }) {
  const color = brand && isHexColor(brand.color) ? brand.color : '#00776B';
  const text = brand ? renderWatermark(brand.watermark, sampleWatermarkValues()) : '';
  return (
    <figure className="pl-brand-preview">
      <div className="camera-frame pl-capture">
        <div className={`camera-scene scene-${scene % 4}`} role="img" aria-label="Imagem ilustrativa de uma captura" />
        {text && <div className="pl-watermark-layer" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <span key={i}>{text}</span>)}</div>}
        <div className="pl-capture-logo">
          {brand?.logo ? <img src={brand.logo} alt={`Logotipo de ${owner}`} /> : <span className="pl-capture-mark" style={{ background: color }}>{brand ? owner.trim().charAt(0).toUpperCase() : 'N'}</span>}
          <strong>{brand ? owner : 'NUVMI Vision'}</strong>
        </div>
        <div className="pl-capture-bar" style={{ background: color }}>
          <span className="mono">CAPTURA · {sampleWatermarkValues().data}</span>
          {text && <span className="mono pl-capture-text">{text}</span>}
        </div>
        {isDemo() && <span className="camera-demo-label">CENA ILUSTRATIVA</span>}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Aba atual da ficha (?aba=), validada. */
export function useTab<T extends string>(valid: readonly T[], fallback: T): T {
  const tab = useQueryParam('aba') as T;
  return valid.includes(tab) ? tab : fallback;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="pl-empty muted">{children}</p>;
}
