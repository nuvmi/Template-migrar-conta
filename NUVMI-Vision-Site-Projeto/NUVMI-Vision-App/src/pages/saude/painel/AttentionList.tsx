// Lista "Precisa de atenção": problema, desde quando, por que importa e quem cuida, em ordem de urgência.
// Quedas do mesmo local viram uma linha só; câmeras em manutenção ficam no fim, em cinza. No celular vira cartões.
import { Fragment, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { Camera, CameraProblem, Maintenance, Ticket } from '../../../api/types';
import { Badge, EmptyState, Icon } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { agoText, checkCatalog, maintenanceReasons, problemImpact, ticketStatusLabels } from '../../../lib/health';
import { cx } from '../../../lib/core';
import { ProblemBadge, shortWhen, useHealthAbilities, useHealthDialogs } from '../shared';
import { filterLabels, rowMatches, type HealthData, type HealthFilter, type PanelRow } from './useHealthData';

const cameraHref = (id: string) => `/cameras/${encodeURIComponent(id)}?aba=saude`;
const liveHref = (id: string) => `/ao-vivo?camera=${encodeURIComponent(id)}`;

interface RowView { key: string; muted: boolean; camera: ReactNode; problem: ReactNode; since: ReactNode; impact: ReactNode; owner: ReactNode; extra?: ReactNode }

function TicketLink({ ticket, onOpen }: { ticket: Ticket; onOpen: (id: string) => void }) {
  return (
    <button type="button" className="hl-ticket-link" onClick={() => onOpen(ticket.id)}>
      <strong>Chamado #{ticket.number}</strong>
      <span>{ticketStatusLabels[ticket.status]} · {ticket.assignee.name}</span>
    </button>
  );
}

function SinceCell({ since, now, until }: { since: string; now: string; until?: string }) {
  return <div className="hl-since"><strong>{agoText(since, now)}</strong><span>{shortWhen(since)}{until ? ` · até ${shortWhen(until)}` : ''}</span></div>;
}

function useRowViews(data: HealthData, onOpenTicket: (id: string) => void) {
  const abilities = useHealthAbilities();
  const dialogs = useHealthDialogs();
  const { can } = useMyPermissions();
  const [openSites, setOpenSites] = useState<Set<string>>(new Set());
  const { now, ctx } = data;

  const camHead = (cam: Camera | undefined, fallbackId: string) => (
    <div className="hl-cam">
      {cam ? <Link to={cameraHref(cam.id)} className="hl-cam-name">{cam.name}</Link> : <strong className="hl-cam-name">{fallbackId}</strong>}
      <span>{cam ? data.placeOf(cam) : 'Câmera fora da sua lista'}</span>
    </div>
  );

  const maintenanceOwner = (m: Maintenance, cam: Camera | undefined, ticket: Ticket | undefined) => (
    <div className="hl-owner">
      {ticket && ticket.status !== 'resolved' ? <TicketLink ticket={ticket} onOpen={onOpenTicket} /> : <span className="hl-owner-text">Por {m.byName}</span>}
      {cam && abilities.maintain(cam) && (
        <div className="hl-acts"><button type="button" className="hl-act" onClick={() => dialogs.endMaintenance(m, cam.name)}>Tirar da manutenção</button></div>
      )}
    </div>
  );

  const actions = (cams: Camera[], problems: CameraProblem[], single?: Camera) => {
    const canTicket = cams.length > 0 && cams.every(c => abilities.ticket(c));
    return (
      <div className="hl-acts">
        {canTicket && <button type="button" className="hl-act hl-act-main" onClick={() => dialogs.ticket(cams, problems)}><Icon name="send" size={14} />{cams.length > 1 ? `Abrir chamado para as ${cams.length}` : 'Abrir chamado'}</button>}
        {single && can('live.view') && <Link className="hl-act" to={liveHref(single.id)}><Icon name="video" size={14} />Ver ao vivo</Link>}
        {single && abilities.maintain(single) && <button type="button" className="hl-act" onClick={() => dialogs.maintenance(single)}><Icon name="tool" size={14} />Pôr em manutenção</button>}
      </div>
    );
  };

  const view = (row: PanelRow): RowView => {
    if (row.kind === 'maintenance') {
      const m = row.maintenance, cam = data.camera(m.cameraId);
      return {
        key: row.id, muted: true, camera: camHead(cam, m.cameraId),
        problem: <div className="hl-prob"><Badge tone="neutral">Em manutenção</Badge><span>{maintenanceReasons[m.reason]}{m.note ? ` · ${m.note}` : ''}</span></div>,
        since: <SinceCell since={m.start} now={now} until={m.until} />,
        impact: <div className="hl-impact"><strong>Avisos pausados até {shortWhen(m.until)}</strong><span>Sem problema aberto agora</span></div>,
        owner: maintenanceOwner(m, cam, undefined)
      };
    }
    if (row.kind === 'site') {
      const cams = row.problems.map(p => data.camera(p.cameraId)).filter((c): c is Camera => !!c);
      const company = data.company(row.companyId);
      const ticket = row.problems.map(p => data.ticket(p.ticketId)).find(t => t && t.status !== 'resolved');
      const expanded = openSites.has(row.id);
      const toggle = () => setOpenSites(s => { const n = new Set(s); if (n.has(row.id)) n.delete(row.id); else n.add(row.id); return n; });
      const impact = problemImpact(row.problems[0], ctx);
      return {
        key: row.id, muted: row.rank === 9,
        camera: (
          <div className="hl-cam">
            <button type="button" className="hl-site-toggle" onClick={toggle} aria-expanded={expanded}>
              <Icon name="building" size={15} /><strong>Rede do local caiu: {row.problems.length} câmeras</strong><span className="hl-chev"><Icon name="chevron" size={14} /></span>
            </button>
            <span>{company?.name ?? 'Mesmo local'}</span>
          </div>
        ),
        problem: <div className="hl-prob"><ProblemBadge check="no_signal" severity="critical" /><span>Caíram juntas: provável rede ou energia do local</span></div>,
        since: <SinceCell since={row.since} now={now} />,
        impact: <div className="hl-impact"><strong>{impact.title}</strong><span>{row.problems.length} câmeras do mesmo local sem imagem</span></div>,
        owner: ticket ? <div className="hl-owner"><TicketLink ticket={ticket} onOpen={onOpenTicket} /></div> : <div className="hl-owner">{actions(cams, row.problems)}</div>,
        extra: expanded ? (
          <ul className="hl-site-list">
            {row.problems.map(p => { const c = data.camera(p.cameraId); return (
              <li key={p.id}>
                {c ? <Link to={cameraHref(c.id)}>{c.name}</Link> : <span>{p.cameraId}</span>}
                <span className="muted">{c ? data.unitName(c) : ''} · {p.detail} · {agoText(p.since, now)}</span>
                {c && can('live.view') && <Link className="hl-act" to={liveHref(c.id)}>Ver ao vivo</Link>}
              </li>
            ); })}
          </ul>
        ) : null
      };
    }
    const p = row.problem, cam = data.camera(p.cameraId);
    const maint = data.inMaintenance(p.cameraId);
    const overdue = !maint ? data.overdue(p.cameraId) : null;
    const ticket = data.ticket(p.ticketId);
    const impact = problemImpact(p, ctx);
    return {
      key: row.id, muted: !!maint,
      camera: camHead(cam, p.cameraId),
      problem: (
        <div className="hl-prob">
          <span className="hl-badges"><ProblemBadge check={p.check} severity={p.severity} muted={!!maint} />{maint && <Badge tone="neutral">Em manutenção</Badge>}{overdue && <Badge tone="danger">Manutenção vencida</Badge>}</span>
          <span>{p.detail}</span>
          {overdue && <span className="hl-overdue">O prazo acabou em {shortWhen(overdue.until)} e a câmera continua com problema. Os avisos voltaram.</span>}
        </div>
      ),
      since: <SinceCell since={p.since} now={now} />,
      impact: (
        <div className="hl-impact">
          <strong>{maint ? `Avisos pausados até ${shortWhen(maint.until)}` : impact.title}</strong>
          <span>{maint ? `${maintenanceReasons[maint.reason]}${maint.note ? ` · ${maint.note}` : ''}` : impact.detail}</span>
          {p.eventId && !maint && <Link className="hl-act" to={`/alertas/${encodeURIComponent(p.eventId)}`}>Ver ocorrência</Link>}
        </div>
      ),
      owner: maint ? maintenanceOwner(maint, cam, ticket)
        : ticket && ticket.status !== 'resolved' ? (
          <div className="hl-owner"><TicketLink ticket={ticket} onOpen={onOpenTicket} />
            {cam && can('live.view') && <div className="hl-acts"><Link className="hl-act" to={liveHref(cam.id)}><Icon name="video" size={14} />Ver ao vivo</Link></div>}
          </div>
        ) : <div className="hl-owner">{cam ? actions([cam], data.open.filter(x => x.cameraId === cam.id), cam) : null}</div>
    };
  };
  return view;
}

const chipOrder: Array<Exclude<HealthFilter, ''>> = ['sinal', 'gravacao', 'imagem', 'ia', 'outros', 'manutencao'];

export function AttentionList({ data, filter, unit, unitName, mobile, onFilter, onClearUnit, onOpenTicket }: {
  data: HealthData; filter: HealthFilter; unit: string; unitName: string | null; mobile: boolean;
  onFilter: (f: HealthFilter) => void; onClearUnit: () => void; onOpenTicket: (id: string) => void;
}) {
  const view = useRowViews(data, onOpenTicket);
  const byUnit = data.rows.filter(r => rowMatches(r, '', unit, data));
  const shown = byUnit.filter(r => rowMatches(r, filter, '', data));
  const counts = Object.fromEntries(chipOrder.map(f => [f, byUnit.filter(r => rowMatches(r, f, '', data)).length])) as Record<Exclude<HealthFilter, ''>, number>;
  const views = shown.map(view);
  const urgentCams = new Set(byUnit.flatMap(r => r.kind === 'problem' ? [r.problem.cameraId] : r.kind === 'site' ? r.problems.map(p => p.cameraId) : [])
    .filter(id => !data.inMaintenance(id))).size;

  return (
    <section className="card hl-list" aria-labelledby="hl-list-title">
      <div className="card-header hl-list-head">
        <div>
          <h2 className="card-title" id="hl-list-title">Precisa de atenção</h2>
          <p className="card-subtitle">{urgentCams ? `${urgentCams} ${urgentCams === 1 ? 'câmera' : 'câmeras'} com problema, as mais urgentes primeiro` : 'Nenhuma câmera com problema agora'}</p>
        </div>
        <div className="hl-chips" role="group" aria-label="Filtrar a lista">
          <button type="button" className={cx('hl-chip', !filter && 'active')} aria-pressed={!filter} onClick={() => onFilter('')}>Todos <span>{byUnit.length}</span></button>
          {chipOrder.filter(f => counts[f] > 0 || filter === f).map(f => (
            <button key={f} type="button" className={cx('hl-chip', filter === f && 'active')} aria-pressed={filter === f} onClick={() => onFilter(filter === f ? '' : f)}>{filterLabels[f]} <span>{counts[f]}</span></button>
          ))}
        </div>
      </div>
      {unitName && (
        <div className="hl-unit-filter"><Icon name="filter" size={14} />Só {unitName}<button type="button" className="icon-button" aria-label="Tirar o filtro de unidade" onClick={onClearUnit}><Icon name="x" size={14} /></button></div>
      )}
      <div className="card-body">
        {data.loading ? <p className="muted hl-pad">Carregando…</p>
          : !views.length ? (
            <EmptyState title={filter || unit ? 'Nada com este filtro' : 'Tudo funcionando'}
              description={filter || unit ? 'Nenhuma câmera com este tipo de problema agora.' : 'Nenhuma câmera fora do ar, sem gravar ou com imagem ruim.'} />
          ) : mobile ? (
            <ul className="hl-mlist">
              {views.map(v => (
                <li key={v.key} className={cx('hl-mcard', v.muted && 'hl-muted')}>
                  <div className="hl-mcard-top">{v.camera}{v.since}</div>
                  {v.problem}
                  {v.impact}
                  {v.owner}
                  {v.extra}
                </li>
              ))}
            </ul>
          ) : (
            <div className="hl-table-wrap">
              <table className="data-table hl-table">
                <thead><tr><th scope="col">Câmera</th><th scope="col">Problema</th><th scope="col">Desde</th><th scope="col">Por que importa</th><th scope="col">Quem cuida</th></tr></thead>
                <tbody>
                  {views.map(v => (
                    <Fragment key={v.key}>
                      <tr className={cx(v.muted && 'hl-muted')}>
                        <td>{v.camera}</td><td>{v.problem}</td><td>{v.since}</td><td>{v.impact}</td><td>{v.owner}</td>
                      </tr>
                      {v.extra && <tr className="hl-extra"><td colSpan={5}>{v.extra}</td></tr>}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
      {!data.loading && checkLegend(shown)}
    </section>
  );
}

function checkLegend(rows: PanelRow[]) {
  const info = rows.filter(r => r.kind === 'problem' && r.problem.severity === 'info').length;
  if (!info) return null;
  return <p className="hl-foot">As informativas ({checkCatalog.blurry.short.toLowerCase()}, imagem escura, FPS baixo) não geram aviso na hora: vão no resumo.</p>;
}
