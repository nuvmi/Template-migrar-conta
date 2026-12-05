// Filtros em pílulas: Período, Onde, Mostrar, Só com placa lida e Ordem. O que veio do texto leva "pelo texto".
import { useState } from 'react';
import type { Camera, SearchPeriodPreset } from '../../../api/types';
import { Icon } from '../../../components/ui';
import { WherePicker } from '../../../components/WherePicker';
import { brDay, nowIso } from '../../../lib/dates';
import { dayPartLabels, searchPeriodLabels } from '../../../lib/search';
import { MenuOption, PillMenu } from './Popover';
import { periodSummary, type AutoMarks, type Filters } from './model';

const PRESETS: SearchPeriodPreset[] = ['last_hour', 'today', 'yesterday', '7d', 'retention'];

export function FilterBar({ filters, auto, cameras, retentionDays, onChange }: {
  filters: Filters; auto: AutoMarks; cameras: Camera[]; retentionDays: number;
  /** Mudança feita à mão (tira a marquinha "pelo texto" daquele filtro). */
  onChange: (patch: Partial<Filters>, touched?: keyof AutoMarks) => void;
}) {
  return (
    <div className="bu-filters" role="group" aria-label="Filtros da busca">
      <PillMenu label="Período" value={periodSummary(filters, retentionDays)} auto={auto.period}>
        {close => <PeriodMenu filters={filters} retentionDays={retentionDays} onPick={(patch) => { onChange(patch, 'period'); close(); }} />}
      </PillMenu>
      <div className="bu-where">
        <WherePicker cameras={cameras} value={filters.cameraIds} onChange={ids => onChange({ cameraIds: ids }, 'cameras')} allLabel="Todas as câmeras" />
        {auto.cameras && <span className="bu-auto">pelo texto</span>}
      </div>
      {filters.dayPart && (
        <span className="bu-pill bu-pill-static">
          <span className="bu-pill-label">Hora:</span><strong>{dayPartLabels[filters.dayPart]}</strong>
          {auto.dayPart && <span className="bu-auto">pelo texto</span>}
          <button type="button" className="bu-pill-x" aria-label={`Tirar ${dayPartLabels[filters.dayPart]}`} onClick={() => onChange({ dayPart: null }, 'dayPart')}><Icon name="x" size={12} /></button>
        </span>
      )}
      <PillMenu label="Mostrar" value={filters.group ? 'um resultado por veículo ou pessoa' : 'todas as imagens'}>
        {close => (
          <div role="menu">
            <MenuOption selected={filters.group} onClick={() => { onChange({ group: true }); close(); }} hint="Fotos seguidas do mesmo veículo viram um resultado.">Um resultado por veículo ou pessoa</MenuOption>
            <MenuOption selected={!filters.group} onClick={() => { onChange({ group: false }); close(); }} hint="Cada foto aparece separada.">Todas as imagens</MenuOption>
          </div>
        )}
      </PillMenu>
      <button type="button" className={`bu-pill bu-toggle${filters.onlyWithPlate ? ' on' : ''}`} aria-pressed={filters.onlyWithPlate} onClick={() => onChange({ onlyWithPlate: !filters.onlyWithPlate })}>
        {filters.onlyWithPlate && <Icon name="check" size={13} />}Só com placa lida
      </button>
      <PillMenu label="Ordem" value={filters.order === 'best' ? 'mais parecidos' : 'mais recentes'} alignRight>
        {close => (
          <div role="menu">
            <MenuOption selected={filters.order === 'best'} onClick={() => { onChange({ order: 'best' }); close(); }}>Mais parecidos primeiro</MenuOption>
            <MenuOption selected={filters.order === 'recent'} onClick={() => { onChange({ order: 'recent' }); close(); }}>Mais recentes primeiro</MenuOption>
          </div>
        )}
      </PillMenu>
    </div>
  );
}

function PeriodMenu({ filters, retentionDays, onPick }: { filters: Filters; retentionDays: number; onPick: (patch: Partial<Filters>) => void }) {
  const today = brDay(nowIso());
  const oldest = brDay(new Date(Date.parse(nowIso()) - (retentionDays - 1) * 86_400_000).toISOString());
  const [from, setFrom] = useState(filters.preset === 'custom' ? filters.fromDay : today);
  const [to, setTo] = useState(filters.preset === 'custom' ? filters.toDay : today);
  const bad = !from || !to || from > to;
  return (
    <div className="bu-period" role="menu">
      {PRESETS.map(p => (
        <MenuOption key={p} selected={filters.preset === p} onClick={() => onPick({ preset: p })} hint={p === 'retention' ? `Últimos ${retentionDays} dias, o que o plano guarda.` : undefined}>
          {searchPeriodLabels[p]}
        </MenuOption>
      ))}
      <div className="bu-period-custom">
        <span className="bu-period-title">{searchPeriodLabels.custom}</span>
        <div className="bu-period-days">
          <label>De<input type="date" className="field-control" value={from} min={oldest} max={today} onChange={e => setFrom(e.target.value)} /></label>
          <label>Até<input type="date" className="field-control" value={to} min={oldest} max={today} onChange={e => setTo(e.target.value)} /></label>
        </div>
        {from > to && <small className="bu-err">A data de início vem antes do fim.</small>}
        <button type="button" className="btn btn-secondary btn-sm" disabled={bad} onClick={() => onPick({ preset: 'custom', fromDay: from, toDay: to })}>Usar estas datas</button>
      </div>
    </div>
  );
}
