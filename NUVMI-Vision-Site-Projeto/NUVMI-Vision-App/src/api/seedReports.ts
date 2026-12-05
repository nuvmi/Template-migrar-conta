// Dados de exemplo dos relatórios (Passo 7): envios agendados. As passagens de placa são geradas em src/lib/plateTraffic.ts.
import type { ReportSchedule } from './types';

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00-03:00`).toISOString();

export const seedReportSchedules: ReportSchedule[] = [
  {
    id: 'rs-01', companyId: 'emp-01', report: 'movement', name: 'Resumo semanal da portaria',
    filter: { unitIds: ['un-01'], cameraIds: [], period: 'last_week' }, frequency: 'weekly', day: 1, time: '07:00',
    recipients: { userIds: ['usr-06', 'usr-02'], emails: [] }, format: 'pdf', active: true,
    createdById: 'usr-06', createdByName: 'Bruno Alves', createdAt: at('2026-10-20', '10:15'),
    history: [
      { at: at('2026-11-30', '07:00'), to: 2, ok: true, delivery: 'attachment' },
      { at: at('2026-11-23', '07:00'), to: 2, ok: true, delivery: 'attachment' }
    ]
  },
  {
    id: 'rs-02', companyId: 'emp-01', report: 'movement', name: 'Movimento do mês · síndico',
    filter: { unitIds: [], cameraIds: [], period: 'last_month' }, frequency: 'monthly', day: 1, time: '08:00',
    recipients: { userIds: [], emails: ['sindico@aurora.exemplo.test'] }, format: 'pdf', active: true,
    createdById: 'usr-01', createdByName: 'Carlos Mendes', createdAt: at('2026-09-02', '16:40'),
    history: [{ at: at('2026-12-01', '08:00'), to: 1, ok: true, delivery: 'attachment' }]
  }
];
