// Formulário da Busca de placas, do mais usado ao menos usado: placas, deixar de fora, período, onde, sentido, veículo e leituras parecidas.
import type { FormEvent } from 'react';
import type { Camera, PlateExcludeGroup, PlateKind } from '../../../api/types';
import type { SearchContext } from '../../../api/client';
import { Button, Icon, SelectField, TextField } from '../../../components/ui';
import { WherePicker } from '../../../components/WherePicker';
import { cx } from '../../../lib/core';
import {
  colorInfo, colorKeys, confusionsText, excludeGroupLabels, hasFragment, PLATE_FRAGMENT_DAYS, plateKindLabels, searchPeriodLabels, senseLabels, typeInfo, vehicleTypeKeys
} from '../../../lib/search';
import { ChipInput } from './ChipInput';
import { periodOf, platePresets, toLocalInput, type PlateFormState } from './state';

export function PlateForm({ ctx, cameras, form, onChange, errors, onSearch, onClear, busy, senseAvailable, onCompany }: {
  ctx: SearchContext;
  /** Câmeras da empresa que a pessoa vê (o WherePicker mostra só as de placa). */
  cameras: Camera[];
  form: PlateFormState;
  onChange: (patch: Partial<PlateFormState>, field?: string) => void;
  errors: Record<string, string>;
  onSearch: () => void;
  onClear: () => void;
  busy: boolean;
  senseAvailable: boolean;
  onCompany: (id: string) => void;
}) {
  const groupLabels = excludeGroupLabels(ctx.residentLabel);
  const days = ctx.plateRetentionDays;
  const fragment = hasFragment(form.plates);
  const submit = (e: FormEvent) => { e.preventDefault(); onSearch(); };
  const toggleGroup = (g: PlateExcludeGroup) => onChange({ groups: form.groups.includes(g) ? form.groups.filter(x => x !== g) : [...form.groups, g] });
  const pickPreset = (p: PlateFormState['preset']) => {
    if (p === 'custom' && form.preset !== 'custom') {
      const r = periodOf(form, days);
      onChange({ preset: p, from: toLocalInput(r.from), to: toLocalInput(r.to) }, 'ps-period');
    } else onChange({ preset: p }, 'ps-period');
  };

  return (
    <form className="bp-form" onSubmit={submit} noValidate aria-label="Filtros da busca de placas">
      {ctx.companies.length > 1 && (
        <SelectField label="Empresa" value={ctx.companyId} onChange={e => onCompany(e.target.value)} options={ctx.companies.map(c => ({ value: c.id, label: c.name }))} />
      )}

      <div className="bp-field">
        <label className="field-label" htmlFor="ps-plates">Placas</label>
        <ChipInput id="ps-plates" label="Placas pedidas" values={form.plates} onChange={plates => onChange({ plates }, 'ps-plates')}
          placeholder="Digite e aperte Enter" error={!!errors['ps-plates']} describedBy="ps-plates-help ps-plates-err" />
        <p className="bp-help" id="ps-plates-help"><b>?</b> = uma letra ou número que não se sabe · <b>*</b> = o resto. Dá para colar uma lista.</p>
        {errors['ps-plates'] && <p className="bp-error" id="ps-plates-err" role="alert">{errors['ps-plates']}</p>}
      </div>

      <div className="bp-field">
        <label className="field-label" htmlFor="ps-exclude">Deixar de fora</label>
        <ChipInput id="ps-exclude" label="Placas deixadas de fora" tone="danger" values={form.excludePlates} onChange={excludePlates => onChange({ excludePlates })}
          placeholder="Placas ou pedaços" extras={form.groups.map(g => ({ key: g, label: groupLabels[g], onRemove: () => toggleGroup(g) }))} />
        <div className="bp-groups" role="group" aria-label="Grupos do cadastro para deixar de fora">
          {(Object.keys(groupLabels) as PlateExcludeGroup[]).map(g => (
            <button key={g} type="button" className={cx('chip', 'bp-group', form.groups.includes(g) && 'active')} aria-pressed={form.groups.includes(g)} onClick={() => toggleGroup(g)}>
              <Icon name={form.groups.includes(g) ? 'check' : 'plus'} size={12} />{groupLabels[g]}
            </button>
          ))}
        </div>
      </div>

      <fieldset className="bp-field bp-fieldset" aria-describedby="ps-period-help ps-period-err">
        <legend className="field-label">Período</legend>
        <div className="bp-presets" role="group" aria-label="Atalhos de período">
          {platePresets.map(p => (
            <button key={p} type="button" id={form.preset === p ? 'ps-period' : undefined} className={cx('chip', form.preset === p && 'active')} aria-pressed={form.preset === p} onClick={() => pickPreset(p)}>
              {p === 'retention' ? `${searchPeriodLabels.retention} (${days} dias)` : searchPeriodLabels[p]}
            </button>
          ))}
        </div>
        {form.preset === 'custom' && (
          <div className="bp-range">
            <TextField label="De" type="datetime-local" id="ps-period-from" value={form.from} aria-invalid={!!errors['ps-period'] || undefined}
              onChange={e => onChange({ from: e.target.value }, 'ps-period')} />
            <TextField label="Até" type="datetime-local" id="ps-period-to" value={form.to} aria-invalid={!!errors['ps-period'] || undefined}
              onChange={e => onChange({ to: e.target.value }, 'ps-period')} />
          </div>
        )}
        <p className={cx('bp-help', fragment && 'is-on')} id="ps-period-help">
          Com pedaço de placa, até {PLATE_FRAGMENT_DAYS} dias por busca. Placa inteira, até o fim da guarda ({days} dias).
        </p>
        {errors['ps-period'] && <p className="bp-error" id="ps-period-err" role="alert">{errors['ps-period']}</p>}
      </fieldset>

      <div className="bp-field">
        <span className="field-label" id="ps-where-label">Onde</span>
        <WherePicker cameras={cameras} value={form.cameraIds} onChange={cameraIds => onChange({ cameraIds })} only="plates" allLabel="Todas as câmeras de placa" />
      </div>

      <fieldset className="bp-field bp-fieldset">
        <legend className="field-label">Sentido</legend>
        <div className={cx('segmented', 'bp-sense', !senseAvailable && 'is-off')} role="group" aria-label="Sentido da passagem" aria-describedby={senseAvailable ? undefined : 'ps-sense-help'}>
          {(['all', 'in', 'out'] as const).map(s => {
            const active = (senseAvailable ? form.sense : 'all') === s;
            return (
              <button key={s} type="button" className={cx(active && 'active')} aria-pressed={active} disabled={!senseAvailable && s !== 'all'} onClick={() => onChange({ sense: s })}>{senseLabels[s]}</button>
            );
          })}
        </div>
        {!senseAvailable && <p className="bp-help" id="ps-sense-help">Entrando e saindo precisam do sentido no cadastro da câmera. Nenhuma câmera escolhida tem esse campo.</p>}
      </fieldset>

      <fieldset className="bp-field bp-fieldset">
        <legend className="field-label">Veículo</legend>
        <div className="bp-vehicle">
          <SelectField label="Tipo" value={form.type} onChange={e => onChange({ type: e.target.value })}
            options={[{ value: '', label: 'Todos' }, ...vehicleTypeKeys.map(k => ({ value: k, label: cap(typeInfo[k].label) }))]} />
          <SelectField label="Cor" value={form.color} onChange={e => onChange({ color: e.target.value })}
            options={[{ value: '', label: 'Todas' }, ...colorKeys.map(k => ({ value: k, label: cap(colorInfo[k].label) }))]} />
          <TextField label="Modelo" value={form.model} placeholder="Qualquer" onChange={e => onChange({ model: e.target.value })} />
          <SelectField label="Tipo de placa" value={form.plateKind} onChange={e => onChange({ plateKind: e.target.value as PlateKind | '' })}
            options={[{ value: '', label: 'Todas' }, ...(Object.keys(plateKindLabels) as PlateKind[]).map(k => ({ value: k, label: plateKindLabels[k] }))]} />
        </div>
      </fieldset>

      <div className="bp-switches">
        <label className="bp-switch">
          <input type="checkbox" className="switch" checked={form.similar} onChange={e => onChange({ similar: e.target.checked })} />
          <span><strong>Incluir leituras parecidas</strong><small>{confusionsText}</small></span>
        </label>
        <label className="bp-switch">
          <input type="checkbox" className="switch" checked={form.onlyFull} onChange={e => onChange({ onlyFull: e.target.checked })} />
          <span><strong>Só placas lidas inteiras</strong><small>Tira as leituras pela metade.</small></span>
        </label>
      </div>

      <div className="bp-form-actions">
        <Button type="submit" variant="primary" icon="search" disabled={busy}>{busy ? 'Buscando…' : 'Buscar'}</Button>
        <Button type="button" variant="secondary" onClick={onClear} disabled={busy}>Limpar</Button>
      </div>
    </form>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** No celular, depois de buscar: o formulário vira um resumo com "Mudar a busca" (o resultado fica logo abaixo). */
export function FormSummary({ form, retentionDays, groupNames, onEdit }: { form: PlateFormState; retentionDays: number; groupNames: string[]; onEdit: () => void }) {
  const period = form.preset === 'custom' ? 'Período personalizado' : form.preset === 'retention' ? `Até o fim da guarda (${retentionDays} dias)` : searchPeriodLabels[form.preset];
  const extra = [form.type && cap(typeInfo[form.type]?.label ?? form.type), form.color && colorInfo[form.color]?.label, form.model.trim(), form.plateKind && plateKindLabels[form.plateKind],
    form.sense !== 'all' && senseLabels[form.sense], form.cameraIds.length && `${form.cameraIds.length} ${form.cameraIds.length === 1 ? 'câmera' : 'câmeras'}`].filter(Boolean) as string[];
  return (
    <div className="bp-summary">
      <div className="bp-summary-main">
        <span className="bp-summary-plates">{form.plates.length ? form.plates.map(p => <b key={p} className="mono">{p}</b>) : <b>Só características do veículo</b>}</span>
        <span className="muted small">{[period, ...extra, ...(form.excludePlates.length || groupNames.length ? [`sem ${[...form.excludePlates, ...groupNames.map(g => g.toLowerCase())].join(', ')}`] : [])].join(' · ')}</span>
      </div>
      <Button variant="secondary" icon="sliders" onClick={onEdit}>Mudar a busca</Button>
    </div>
  );
}
