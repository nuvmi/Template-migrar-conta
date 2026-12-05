// Resumo do dia no topo: cada cartão filtra a lista (o de "fora do padrão" leva ao painel de avisos).
import type { ReactNode } from 'react';
import { Icon } from '../../../components/ui';
import { cx } from '../../../lib/core';

export interface DaySummary { videos: number; videoPeople: number; downloads: number; shares: number; changes: number; anomalies: number }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function SummaryCard({ label, value, meta, icon, tone, active, onClick, title }: {
  label: string; value: number; meta: ReactNode; icon: string; tone?: string; active?: boolean; onClick: () => void; title: string;
}) {
  return (
    <button type="button" className={cx('stat', 'sv-stat', tone, active && 'sv-stat-active')} onClick={onClick} aria-pressed={active} title={title}>
      <span className="stat-top"><span className="stat-label">{label}</span><span className="stat-icon"><Icon name={icon} size={19} /></span></span>
      <strong className="stat-value">{value}</strong>
      <span className="stat-meta">{meta}</span>
    </button>
  );
}

export function SummaryCards({ summary, active, onCategory, onAlerts, showAlerts }: {
  summary: DaySummary; active: string | null; onCategory: (cat: 'video' | 'download' | 'change') => void; onAlerts: () => void; showAlerts: boolean;
}) {
  return (
    <div className={cx('stats-grid', 'sv-stats', !showAlerts && 'sv-stats-3')} aria-label="Resumo de hoje">
      <SummaryCard label="Vídeos assistidos hoje" value={summary.videos} icon="play" active={active === 'video'} onClick={() => onCategory('video')}
        title="Ver só vídeo de hoje" meta={summary.videos ? `por ${plural(summary.videoPeople, 'pessoa', 'pessoas')}` : 'Ninguém assistiu ainda'} />
      <SummaryCard label="Downloads e cortes" value={summary.downloads} icon="download" active={active === 'download'} onClick={() => onCategory('download')}
        title="Ver só downloads de hoje" meta={summary.shares ? plural(summary.shares, 'link compartilhado', 'links compartilhados') : 'Nenhum link compartilhado'} />
      <SummaryCard label="Alterações" value={summary.changes} icon="edit" active={active === 'change'} onClick={() => onCategory('change')}
        title="Ver só alterações de hoje" meta="Cadastros e regras" />
      {showAlerts && (
        <SummaryCard label="Acessos fora do padrão" value={summary.anomalies} icon="alert" tone={summary.anomalies ? 'sv-stat-danger' : undefined} onClick={onAlerts}
          title="Ir para os avisos" meta={summary.anomalies ? (summary.anomalies === 1 ? 'Aviso aberto: veja abaixo' : 'Avisos abertos: veja abaixo') : 'Nenhum aviso aberto'} />
      )}
    </div>
  );
}
