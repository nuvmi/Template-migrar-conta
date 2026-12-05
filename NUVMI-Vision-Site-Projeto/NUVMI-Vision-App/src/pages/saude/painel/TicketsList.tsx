// Aba "Chamados": todos os chamados que a pessoa vê, os abertos primeiro.
import { useState } from 'react';
import type { Ticket } from '../../../api/types';
import { Badge, EmptyState } from '../../../components/ui';
import { agoText, ticketStatusLabels } from '../../../lib/health';
import { cx } from '../../../lib/core';
import { shortWhen } from '../shared';
import { ticketTone } from './TicketDetail';
import type { HealthData } from './useHealthData';

const order = { open: 0, on_way: 1, verifying: 2, resolved: 3 } as const;
export const sortTickets = (list: Ticket[]) => [...list].sort((a, b) => order[a.status] - order[b.status] || Date.parse(b.openedAt) - Date.parse(a.openedAt));

export function TicketsList({ data, mobile, onOpen }: { data: HealthData; mobile: boolean; onOpen: (id: string) => void }) {
  const [showClosed, setShowClosed] = useState(false);
  const all = sortTickets(data.tickets);
  const openCount = all.filter(t => t.status !== 'resolved').length;
  const list = showClosed ? all : all.filter(t => t.status !== 'resolved');
  const cams = (t: Ticket) => t.cameraIds.map(id => data.camera(id)?.name ?? id).join(', ');
  return (
    <section className="card hl-list" aria-labelledby="hl-tk-title">
      <div className="card-header hl-list-head">
        <div>
          <h2 className="card-title" id="hl-tk-title">Chamados</h2>
          <p className="card-subtitle">{openCount ? `${openCount} em andamento` : 'Nenhum chamado em andamento'}</p>
        </div>
        <div className="hl-chips" role="group" aria-label="Quais chamados">
          <button type="button" className={cx('hl-chip', !showClosed && 'active')} aria-pressed={!showClosed} onClick={() => setShowClosed(false)}>Em andamento <span>{openCount}</span></button>
          <button type="button" className={cx('hl-chip', showClosed && 'active')} aria-pressed={showClosed} onClick={() => setShowClosed(true)}>Todos <span>{all.length}</span></button>
        </div>
      </div>
      <div className="card-body">
        {!list.length ? <EmptyState title="Nenhum chamado aqui" description="Abra um chamado pela lista &quot;Precisa de atenção&quot;." />
          : mobile ? (
            <ul className="hl-mlist">
              {list.map(t => (
                <li key={t.id} className={cx('hl-mcard', t.status === 'resolved' && 'hl-muted')}>
                  <button type="button" className="hl-mcard-btn" onClick={() => onOpen(t.id)}>
                    <span className="hl-mcard-top"><strong>#{t.number} · {t.title}</strong><Badge tone={ticketTone[t.status]}>{ticketStatusLabels[t.status]}</Badge></span>
                    <span className="muted">{t.assignee.name} · aberto {agoText(t.openedAt, data.now)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="hl-table-wrap">
              <table className="data-table hl-table">
                <thead><tr><th scope="col">Chamado</th><th scope="col">Câmeras</th><th scope="col">Quem cuida</th><th scope="col">Situação</th><th scope="col">Aberto</th><th scope="col">Última nota</th></tr></thead>
                <tbody>
                  {list.map(t => { const last = t.notes[t.notes.length - 1]; return (
                    <tr key={t.id} className={cx('hl-click', t.status === 'resolved' && 'hl-muted')} onClick={() => onOpen(t.id)}>
                      <td><button type="button" className="hl-ticket-link" onClick={e => { e.stopPropagation(); onOpen(t.id); }}><strong>#{t.number}</strong><span>{t.title}</span></button></td>
                      <td className="hl-wrap">{cams(t)}</td>
                      <td>{t.assignee.name}<span className="muted">{t.assignee.kind === 'partner' ? 'Integrador' : 'Técnico'}</span></td>
                      <td><Badge tone={ticketTone[t.status]}>{ticketStatusLabels[t.status]}</Badge></td>
                      <td>{shortWhen(t.openedAt)}<span className="muted">{t.openedByName}</span></td>
                      <td className="hl-wrap hl-lastnote">{last?.text}<span className="muted">{last ? `${last.byName} · ${shortWhen(last.at)}` : ''}</span></td>
                    </tr>
                  ); })}
                </tbody>
              </table>
            </div>
          )}
      </div>
    </section>
  );
}
