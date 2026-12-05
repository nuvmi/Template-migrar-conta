// Aba "Serviços": painel, gravação, fila de eventos e indexação, com estado ok, lento ou parado.
import type { VideoServerInfo } from '../../../api/types';
import { Badge, Card, Icon } from '../../../components/ui';
import { Advice } from './parts';

const about: Record<string, [string, string]> = {
  portal: ['layout', 'Telas do aplicativo e acesso das pessoas.'],
  recording: ['film', 'Recebe o vídeo das câmeras e grava no disco.'],
  events: ['bell', 'Recebe as ocorrências dos analíticos.'],
  index: ['folder', 'Organiza as ocorrências para a busca.']
};
const states: Record<VideoServerInfo['services'][number]['status'], [string, string, string]> = {
  ok: ['Funcionando', 'success', 'Respondendo no tempo normal.'],
  slow: ['Lento', 'warning', 'Respondendo, mas acima do tempo normal.'],
  stopped: ['Parado', 'danger', 'Não responde.']
};

export function ServicesTab({ server, stale, lastClock }: { server: VideoServerInfo; stale: boolean; lastClock: string }) {
  const bad = server.services.filter(s => s.status !== 'ok');
  return (
    <div className="section-stack">
      {stale
        ? <Advice tone="danger">O servidor não manda dados desde as {lastClock}. O estado abaixo é dessa hora.</Advice>
        : bad.length ? <Advice tone={bad.some(s => s.status === 'stopped') ? 'danger' : 'warning'}>{bad.length === 1 ? 'Um serviço precisa de atenção.' : `${bad.length} serviços precisam de atenção.`}</Advice> : null}
      <Card title="Serviços do servidor">
        <ul className="sv-services">
          {server.services.map(s => {
            const [icon, text] = about[s.id] ?? ['server', ''];
            const [label, tone, note] = states[s.status];
            return (
              <li key={s.id} className={`is-${stale ? 'unknown' : s.status}`}>
                <span className="sv-service-icon"><Icon name={icon} size={17} /></span>
                <div><strong>{s.name}</strong><small>{stale ? text : s.status === 'ok' ? text : note}</small></div>
                {stale ? <Badge tone="neutral">Às {lastClock}: {label.toLowerCase()}</Badge> : <Badge tone={tone}>{label}</Badge>}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
