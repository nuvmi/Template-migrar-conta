// Aba "Visão geral": números de agora e gráficos das últimas 24 h e dos últimos 30 dias.
import type { VideoServerInfo } from '../../../api/types';
import { Card } from '../../../components/ui';
import { clockBr } from '../../../lib/health';
import { LineChart } from './charts';
import { DASH, Figure, daysText, decimal, integer, serverFacts } from './parts';

type Facts = ReturnType<typeof serverFacts>;

const dayLabel = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

export function OverviewTab({ server, facts, threshold }: { server: VideoServerInfo; facts: Facts; threshold: number }) {
  const hours = server.history.hours;
  const days = server.history.days;
  const hourTicks = [0, Math.floor((hours.length - 1) / 2), hours.length - 1];
  const dayTicks = [0, Math.floor((days.length - 1) / 2), days.length - 1];
  const hourPoints = (key: 'cpu' | 'memory' | 'disk' | 'network') => hours.map(h => ({ label: clockBr(h.at), value: h[key] }));
  const cams = days.map(d => d.cameras);
  const camMin = Math.max(0, Math.floor((Math.min(...cams) - 5) / 10) * 10);
  const camMax = Math.min(server.cameraLimit, Math.ceil((Math.max(...cams) + 5) / 10) * 10);
  const s = facts.stale;

  return (
    <div className="section-stack">
      <div className="sv-figures sv-figures-wide">
        <Figure value={daysText(facts.days)} label="gravação garantida com as câmeras de hoje" muted={s} />
        <Figure value={`${decimal.format(server.medianGbDay)} GB`} label="por câmera ao dia (mediana)" muted={s} />
        <Figure value={facts.slots > 0 ? integer.format(facts.slots) : 'Nenhuma'} label={`câmeras ainda cabem (limite ${integer.format(server.cameraLimit)})`} muted={s} />
        <Figure value={s ? DASH : facts.full !== null ? `~${daysText(facts.full)}` : 'Estável'} label={s ? 'previsão de disco cheio (sem dados)' : facts.full !== null ? 'até o disco encher' : 'disco não está enchendo'} muted={s} />
      </div>

      <Card title="Últimas 24 horas" action={<span className="sv-card-note">de hora em hora{s ? ` · último dado às ${facts.lastClock}` : ''}</span>}>
        <div className="sv-chart-grid">
          <LineChart title="Processador" points={hourPoints('cpu')} ticks={hourTicks} />
          <LineChart title="Memória" points={hourPoints('memory')} ticks={hourTicks} />
          <LineChart title="Disco de vídeo" points={hourPoints('disk')} ticks={hourTicks} threshold={threshold} thresholdLabel={`aviso ${threshold}%`} />
          <LineChart title="Rede de entrada" points={hourPoints('network')} ticks={hourTicks} />
        </div>
      </Card>

      <Card title="Últimos 30 dias" action={<span className="sv-card-note">um ponto por dia</span>}>
        <div className="sv-chart-grid sv-chart-grid-2">
          <LineChart title="Disco de vídeo" points={days.map(d => ({ label: dayLabel(d.day), value: d.disk }))} ticks={dayTicks}
            threshold={threshold} thresholdLabel={`aviso ${threshold}%`} format={v => decimal.format(v)} />
          <LineChart title="Câmeras no servidor" points={days.map(d => ({ label: dayLabel(d.day), value: d.cameras }))} ticks={dayTicks}
            unit="" min={camMin} max={camMax} format={v => integer.format(v)} />
        </div>
      </Card>
    </div>
  );
}
