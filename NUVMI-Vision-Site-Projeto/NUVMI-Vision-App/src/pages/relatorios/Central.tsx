// Central de relatórios (Passo 7, seção 3.1): os relatórios que a pessoa pode abrir e os envios agendados dela.
import { Link } from 'react-router';
import type { ReportSchedule } from '../../api/types';
import { useCollection, useReportActions, useReportContext, useSession } from '../../api/hooks';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, EmptyState, Icon, Loading } from '../../components/ui';
import { useMyPermissions } from '../../hooks/usePermissions';
import { deliveryFor, nextRun, reportInfo, schedulePeriodLabels, scheduleText, visibleReports } from '../../lib/reports';
import { brDateTime, nowIso } from '../../lib/dates';
import { api } from '../../api';
import { ReportShell } from './shared';
import { useScheduleForm } from './Agendar';

const reportIcon: Record<string, string> = {
  movement: 'chart', frequent: 'plate', convoy: 'route', same_points: 'target', heatmap: 'map', reads_fix: 'edit', availability: 'activity', scene_count: 'users'
};

function ScheduleItem({ s }: { s: ReportSchedule }) {
  const { data: users } = useCollection('users');
  const { data: session } = useSession();
  const { can } = useMyPermissions();
  const actions = useReportActions();
  const { toast, confirm } = useFeedback();
  const info = reportInfo(s.report);
  const delivery = deliveryFor(s.report);
  const next = s.active ? nextRun(s, nowIso()) : null;
  const names = s.recipients.userIds.map(id => users.find(u => u.id === id)?.name ?? 'Usuário removido');
  const recipients = [...names, ...s.recipients.emails];
  const mine = s.createdById === session?.user.id;
  const isAdmin = session?.user.tier === 'plataforma' || session?.user.role === 'admin';
  const canEdit = can('reports.schedule') && (mine || isAdmin);
  const run = async (p: Promise<unknown>, ok: string) => {
    try { await p; toast(ok, 'success'); } catch (e) { toast(e instanceof Error ? e.message : 'Não foi possível concluir.', 'danger'); }
  };
  const format = delivery === 'link' ? 'link que pede login' : s.format === 'xlsx' ? 'planilha anexa' : 'PDF anexo';

  return (
    <li className={`rp-send${s.active ? '' : ' paused'}`}>
      <div className="rp-send-head">
        <div className="rp-send-title">
          <strong>{s.name}</strong>
          <span>{info.title} · {scheduleText(s)} · {schedulePeriodLabels[s.filter.period]}</span>
        </div>
        {s.active ? <Badge tone="success">Ativo</Badge> : <Badge>Pausado</Badge>}
      </div>
      <dl className="rp-send-meta">
        <div><dt>Próximo envio</dt><dd>{next ? brDateTime(next) : s.active ? '—' : 'pausado'}</dd></div>
        <div><dt>Para</dt><dd>{recipients.length ? recipients.join(', ') : '—'}</dd></div>
        <div><dt>Entrega</dt><dd className="rp-send-delivery"><Icon name={delivery === 'link' ? 'lock' : 'file'} size={14} />{format}</dd></div>
        {!mine && <div><dt>Criado por</dt><dd>{s.createdByName}</dd></div>}
      </dl>
      <div className="rp-send-history">
        <span className="rp-send-sub">Histórico</span>
        {s.history.length ? (
          <ul>
            {s.history.slice(0, 4).map(h => (
              <li key={h.at}>
                <Icon name={h.ok ? 'checkCircle' : 'alert'} size={14} />
                <span>{h.ok ? 'Enviado' : 'Falhou'} {brDateTime(h.at)} para {h.to} {h.to === 1 ? 'pessoa' : 'pessoas'}{h.delivery === 'link' ? ' (link)' : ''}</span>
                {!h.ok && <Badge tone="danger">falhou</Badge>}
              </li>
            ))}
          </ul>
        ) : <p className="rp-muted">Ainda não foi enviado.</p>}
      </div>
      {canEdit && (
        <div className="rp-send-actions">
          <Button variant="ghost" icon={s.active ? 'pause' : 'play'}
            onClick={() => run(actions.updateSchedule(s.id, { active: !s.active }), s.active ? `Envio "${s.name}" pausado.` : `Envio "${s.name}" retomado.`)}>
            {s.active ? 'Pausar' : 'Retomar'}
          </Button>
          {actions.sendNow && (
            <Button variant="ghost" icon="send" title="Só na demonstração"
              onClick={() => run(actions.sendNow!(s.id), delivery === 'link' ? 'Enviado agora como link que pede login (demonstração).' : 'Enviado agora com o arquivo anexo (demonstração).')}>
              Enviar agora
            </Button>
          )}
          <Button variant="ghost" icon="trash" onClick={() => confirm({
            title: 'Excluir este envio?', body: `"${s.name}" deixa de ser enviado. O histórico também some desta lista.`, label: 'Excluir', danger: true,
            onConfirm: () => run(actions.removeSchedule(s.id), `Envio "${s.name}" excluído.`)
          })}>Excluir</Button>
        </div>
      )}
    </li>
  );
}

export function ReportsHome() {
  const { can } = useMyPermissions();
  const { data: ctx } = useReportContext();
  const { data: schedules, isLoading } = useCollection('reportSchedules');
  const openSchedule = useScheduleForm();
  const items = visibleReports(can, !!ctx?.heatmapEligible);

  if (!items.length) {
    return (
      <ReportShell kind={null} title="Relatórios">
        <EmptyState title="Nenhum relatório disponível" description="Seu perfil não tem acesso a relatórios. Peça ao administrador da sua empresa se precisar." />
      </ReportShell>
    );
  }

  const canSchedule = can('reports.schedule');
  return (
    <ReportShell kind={null} title="Relatórios" description="Movimento, placas frequentes, contagem de pessoas e veículos, pesquisas e os envios agendados."
      actions={canSchedule ? <Button icon="plus" variant="primary" onClick={() => openSchedule()}>Novo envio</Button> : undefined}>
      <ul className="rp-cards" aria-label="Relatórios disponíveis">
        {items.map(r => (
          <li key={r.kind}>
            <Link to={r.path} className="rp-card">
              <span className="rp-card-icon"><Icon name={reportIcon[r.kind] ?? 'file'} size={20} /></span>
              <span className="rp-card-text">
                <strong>{r.title}{r.investigation && <Icon name="lock" size={13} />}</strong>
                <span>{r.hint.charAt(0).toUpperCase() + r.hint.slice(1)}</span>
              </span>
              <Icon name="chevronRight" size={16} />
            </Link>
          </li>
        ))}
      </ul>
      {items.some(r => r.investigation) && (
        <p className="rp-note"><Icon name="lock" size={14} /> Pesquisas por placa pedem um motivo e ficam no registro de atividades. Elas não podem ser agendadas.</p>
      )}

      <Card title="Seus envios" action={schedules.length ? <span className="count">{schedules.length}</span> : undefined}>
        {isLoading ? <Loading /> : schedules.length ? (
          <ul className="rp-sends">{schedules.map(s => <ScheduleItem key={s.id} s={s} />)}</ul>
        ) : (
          <EmptyState title="Nenhum envio agendado"
            description={canSchedule ? 'Agende um relatório para chegar por e-mail toda semana ou todo mês.' : 'Você não tem envios agendados.'}
            action={canSchedule ? <Button icon="plus" onClick={() => openSchedule()}>Novo envio</Button> : undefined} />
        )}
        {schedules.length > 0 && <p className="rp-muted rp-send-rule">Movimento, Mapa de calor e Disponibilidade vão anexados. Veículos frequentes vai como link que pede login.{api.mode === 'mock' ? ' Na demonstração, "Enviar agora" simula o envio.' : ''}</p>}
      </Card>
    </ReportShell>
  );
}
