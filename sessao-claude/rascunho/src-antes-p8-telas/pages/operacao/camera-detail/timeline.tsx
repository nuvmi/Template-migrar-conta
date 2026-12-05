// Ficha da câmera, aba Histórico: quedas e problemas, manutenções e chamados numa linha do tempo, do mais novo ao mais antigo.
import { useMemo, type ReactNode } from 'react';
import { useCollection } from '../../../api/hooks';
import type { Camera } from '../../../api/types';
import { Badge, Card, Icon, Loading, type IconName } from '../../../components/ui';
import { cx } from '../../../lib/core';
import { brDateTime, nowIso } from '../../../lib/dates';
import { checkCatalog, durationText, maintenanceReasons, ticketStatusLabels } from '../../../lib/health';
import { ProblemBadge } from '../../saude/shared';

type Kind = 'problem' | 'maintenance' | 'ticket';
interface Item { key: string; at: string; kind: Kind; icon: IconName; tone: 'danger' | 'warning' | 'info' | 'neutral' | 'success'; title: ReactNode; meta: ReactNode; side?: ReactNode }

const kindLabels: Record<Kind | 'all', string> = { all: 'Tudo', problem: 'Quedas e problemas', maintenance: 'Manutenções', ticket: 'Chamados' };

export function HealthTimeline({ camera }: { camera: Camera }) {
  const problems = useCollection('cameraProblems');
  const maints = useCollection('maintenances');
  const tickets = useCollection('tickets');
  const now = nowIso();
  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    for (const p of problems.data.filter(x => x.cameraId === camera.id)) {
      const open = !p.until;
      const span = durationText(Date.parse(p.until ?? now) - Date.parse(p.since));
      out.push({
        key: p.id, at: p.since, kind: 'problem', icon: p.check === 'no_signal' || p.check === 'unstable' ? 'wifi' : p.check === 'not_recording' || p.check === 'choppy' ? 'film' : 'alert',
        tone: open ? (p.severity === 'critical' ? 'danger' : p.severity === 'warning' ? 'warning' : 'info') : 'neutral',
        title: <><ProblemBadge check={p.check} severity={p.severity} muted={!open} /> <span>{checkCatalog[p.check].label}</span></>,
        meta: <>{brDateTime(p.since)}{p.until ? ` até ${brDateTime(p.until)}` : ''} · {p.detail}</>,
        side: open ? <Badge tone="danger">Em aberto · {span}</Badge> : <span className="hc-tl-dur">durou {span}</span>
      });
    }
    for (const m of maints.data.filter(x => x.cameraId === camera.id)) {
      const ended = m.endedAt ?? (Date.parse(m.until) <= Date.parse(now) ? m.until : null);
      out.push({
        key: m.id, at: m.start, kind: 'maintenance', icon: 'tool', tone: ended ? 'neutral' : 'info',
        title: <>Manutenção: {maintenanceReasons[m.reason] ?? m.reason}</>,
        meta: <>{brDateTime(m.start)} · prazo {brDateTime(m.until)} · por {m.byName}{m.note ? ` · ${m.note}` : ''}</>,
        side: m.endedAt ? <span className="hc-tl-dur">tirada em {brDateTime(m.endedAt)}</span>
          : ended ? <Badge tone="warning">Prazo vencido</Badge> : <Badge tone="info">Valendo</Badge>
      });
    }
    for (const t of tickets.data.filter(x => x.cameraIds.includes(camera.id))) {
      const last = t.notes[t.notes.length - 1];
      out.push({
        key: t.id, at: t.openedAt, kind: 'ticket', icon: 'send', tone: t.status === 'resolved' ? 'neutral' : 'warning',
        title: <>Chamado #{t.number} · {t.title}</>,
        meta: <>Aberto em {brDateTime(t.openedAt)} por {t.openedByName} para {t.assignee.name}
          {t.resolvedAt ? ` · resolvido em ${brDateTime(t.resolvedAt)}` : ''}{last ? ` · última nota: "${last.text}"` : ''}</>,
        side: <Badge tone={t.status === 'resolved' ? 'success' : t.status === 'open' ? 'warning' : 'info'}>{ticketStatusLabels[t.status]}</Badge>
      });
    }
    return out.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  }, [problems.data, maints.data, tickets.data, camera.id, now]);

  const counts = { problem: 0, maintenance: 0, ticket: 0 } as Record<Kind, number>;
  for (const i of items) counts[i.kind]++;
  const loading = problems.isLoading || maints.isLoading || tickets.isLoading;

  return (
    <Card title="Quedas, manutenções e chamados" className="hc-timeline-card">
      <p className="hc-tl-summary">
        {(['problem', 'maintenance', 'ticket'] as Kind[]).map(k => <span key={k}><strong>{counts[k]}</strong> {kindLabels[k].toLowerCase()}</span>)}
      </p>
      {loading ? <Loading /> : items.length ? (
        <ol className="hc-timeline">
          {items.map(i => (
            <li key={i.key} className={cx('hc-tl-item', `k-${i.kind}`)}>
              <span className={cx('hc-tl-mark', `is-${i.tone}`)} aria-hidden="true"><Icon name={i.icon} size={14} /></span>
              <div className="hc-tl-body">
                <div className="hc-tl-title">{i.title}</div>
                <small className="hc-tl-meta">{i.meta}</small>
              </div>
              {i.side && <div className="hc-tl-side">{i.side}</div>}
            </li>
          ))}
        </ol>
      ) : <p className="muted">Nenhuma queda, manutenção ou chamado registrado nesta câmera.</p>}
    </Card>
  );
}
