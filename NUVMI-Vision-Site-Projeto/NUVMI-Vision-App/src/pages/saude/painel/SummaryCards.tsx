// Cards do topo do painel de saúde. Cada um filtra a lista "Precisa de atenção" (?filtro=).
import type { ReactNode } from 'react';
import { Icon } from '../../../components/ui';
import type { HealthSummary } from '../../../lib/health';
import { cx } from '../../../lib/core';
import type { HealthFilter } from './useHealthData';

const fmt = (n: number) => n.toLocaleString('pt-BR');

function HealthCard({ label, value, meta, icon, tone, active, onClick }: {
  label: string; value: number; meta: ReactNode; icon: string; tone: 'ok' | 'danger' | 'warning' | 'muted'; active: boolean; onClick: () => void;
}) {
  return (
    <button type="button" className={cx('hl-card', `hl-card-${tone}`, value > 0 && 'hl-card-on', active && 'hl-card-active')} onClick={onClick} aria-pressed={active}>
      <span className="hl-card-top"><span className="hl-card-label">{label}</span><Icon name={icon} size={17} /></span>
      <strong className="hl-card-value">{fmt(value)}</strong>
      <span className="hl-card-meta">{meta}</span>
    </button>
  );
}

export function SummaryCards({ summary, filter, onFilter }: { summary: HealthSummary; filter: HealthFilter; onFilter: (f: HealthFilter) => void }) {
  const toggle = (f: HealthFilter) => onFilter(filter === f ? '' : f);
  return (
    <div className="hl-cards" aria-label="Situação das câmeras">
      <HealthCard label="Funcionando" value={summary.working} icon="checkCircle" tone="ok" active={false} onClick={() => onFilter('')}
        meta={`${summary.workingPct.toLocaleString('pt-BR')}% de ${fmt(summary.total)} câmeras`} />
      <HealthCard label="Sem sinal" value={summary.noSignal} icon="wifi" tone="danger" active={filter === 'sinal'} onClick={() => toggle('sinal')}
        meta={summary.noSignal ? `${summary.noSignalOverHour} há mais de 1 h` : 'Todas respondendo'} />
      <HealthCard label="Com sinal, mas sem gravar" value={summary.notRecording} icon="film" tone="danger" active={filter === 'gravacao'} onClick={() => toggle('gravacao')}
        meta={summary.notRecording ? 'Perde prova sem ninguém perceber' : 'Todas gravando'} />
      <HealthCard label="Imagem com problema" value={summary.image} icon="eyeoff" tone="warning" active={filter === 'imagem'} onClick={() => toggle('imagem')}
        meta="Tampada, girada, escura ou fora de foco" />
      <HealthCard label="Em manutenção" value={summary.maintenance} icon="tool" tone="muted" active={filter === 'manutencao'} onClick={() => toggle('manutencao')}
        meta="Avisos pausados até o prazo" />
    </div>
  );
}
