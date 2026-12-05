// Dados de exemplo da saúde das câmeras e dos servidores (Passo 5). Tudo fictício.
// "Agora" da demonstração: 01/12/2026 15:45 (Brasília). Os problemas abertos batem com as leituras simuladas
// (seedReadings): assim a verificação automática da demonstração mantém os mesmos problemas ao abrir.
import type { CameraProblem, HealthNotice, Maintenance, Ticket, VideoServerInfo } from './types';
import type { CameraReadings } from '../lib/health';

/** Momento ISO a partir de "AAAA-MM-DD HH:MM" de Brasília. */
const at = (dayTime: string) => new Date(dayTime.replace(' ', 'T') + ':00-03:00').toISOString();
const today = (hhmm: string) => at(`2026-12-01 ${hhmm}`);

/** Leituras diferentes do normal, por câmera (o resto da câmera está saudável). */
export const seedReadings: Record<string, Partial<CameraReadings> & { fixable?: boolean }> = {
  // Sinal ok, mas o disco do servidor recusou a gravação.
  'cam-09': { lastFileAt: today('13:35') },
  // Rede do local caiu (o reinício não resolve).
  'cam-11': { lastSeenAt: today('11:20'), fixable: false },
  // Tampada: imagem quase toda escura de repente, de dia.
  'cam-06': { darkPct: 92, darkSince: today('15:20') },
  // Girada: cena 40% diferente; a leitura de placas parou junto.
  'cam-05': { sceneDiffPct: 40, sceneSince: today('12:45'), ai: [{ key: 'plates', lastResultAt: today('12:45'), busy: true, queueDelayMin: 0 }] },
  // Wi-Fi instável: buracos curtos na gravação.
  'cam-07': { shortGapsLastHour: 11 },
  // Câmera queimada, em troca (manutenção).
  'cam-12': { lastSeenAt: at('2026-11-30 09:40'), fixable: false },
  // Relógio 3 minutos atrasado.
  'cam-03': { clockSkewSec: -180 },
  // Lente suja: nitidez abaixo do normal.
  'cam-02': { sharpnessPct: 59, lowImageSince: today('14:50') }
};

const problem = (p: Partial<CameraProblem> & Pick<CameraProblem, 'id' | 'cameraId' | 'companyId' | 'unitId' | 'check' | 'severity' | 'since' | 'detail'>): CameraProblem => ({
  until: null, algorithm: null, siteGroupId: null, ticketId: null, eventId: null, ...p
});

const openProblems: CameraProblem[] = [
  problem({ id: 'hp-01', cameraId: 'cam-09', companyId: 'emp-02', unitId: 'un-04', check: 'not_recording', severity: 'critical', since: today('13:35'), detail: 'Sinal ok, disco do servidor recusou', ticketId: 'tk-318' }),
  problem({ id: 'hp-02', cameraId: 'cam-11', companyId: 'emp-03', unitId: 'un-08', check: 'no_signal', severity: 'critical', since: today('11:20'), detail: 'Não responde (rede do local)' }),
  problem({ id: 'hp-03', cameraId: 'cam-06', companyId: 'emp-01', unitId: 'un-02', check: 'covered', severity: 'warning', since: today('15:20'), detail: 'Imagem 92% escura de repente', eventId: 'evt-017' }),
  problem({ id: 'hp-04', cameraId: 'cam-05', companyId: 'emp-01', unitId: 'un-01', check: 'moved', severity: 'warning', since: today('12:45'), detail: 'Cena 40% diferente da referência', ticketId: 'tk-317' }),
  problem({ id: 'hp-05', cameraId: 'cam-05', companyId: 'emp-01', unitId: 'un-01', check: 'ai_stalled', severity: 'warning', since: today('12:45'), detail: 'Leitura de placas: nenhum resultado desde 12:45', algorithm: 'plates', ticketId: 'tk-317' }),
  problem({ id: 'hp-06', cameraId: 'cam-07', companyId: 'emp-02', unitId: 'un-05', check: 'choppy', severity: 'warning', since: today('14:55'), detail: '11 falhas curtas na última hora' }),
  problem({ id: 'hp-07', cameraId: 'cam-12', companyId: 'emp-01', unitId: 'un-03', check: 'no_signal', severity: 'critical', since: at('2026-11-30 09:40'), detail: 'Não responde (câmera queimada)', ticketId: 'tk-312' }),
  problem({ id: 'hp-08', cameraId: 'cam-03', companyId: 'emp-02', unitId: 'un-04', check: 'clock', severity: 'warning', since: today('10:12'), detail: 'Relógio atrasado 3 min' }),
  problem({ id: 'hp-09', cameraId: 'cam-02', companyId: 'emp-01', unitId: 'un-02', check: 'blurry', severity: 'info', since: today('14:50'), detail: 'Nitidez 41% abaixo do normal' }),
  problem({ id: 'hp-10', cameraId: 'cam-06', companyId: 'emp-01', unitId: 'un-02', check: 'plate_reads', severity: 'warning', since: at('2026-11-30 15:45'), detail: 'Placas lidas inteiras: 76% (era 95%)', algorithm: 'plates' })
];

/** Câmeras de exemplo: empresa, unidade e se gravam (para o histórico). */
const cams: Array<[string, string, string]> = [
  ['cam-01', 'emp-01', 'un-01'], ['cam-02', 'emp-01', 'un-02'], ['cam-03', 'emp-02', 'un-04'], ['cam-04', 'emp-03', 'un-07'],
  ['cam-05', 'emp-01', 'un-01'], ['cam-06', 'emp-01', 'un-02'], ['cam-07', 'emp-02', 'un-05'], ['cam-08', 'emp-03', 'un-07'],
  ['cam-09', 'emp-02', 'un-04'], ['cam-10', 'emp-02', 'un-06'], ['cam-11', 'emp-03', 'un-08'], ['cam-12', 'emp-01', 'un-03'], ['cam-13', 'emp-01', 'un-01']
];

/** Histórico de novembro: quedas curtas repetíveis, a queda do provedor em 17/11 e um disco cheio em 24/11. */
function history(): CameraProblem[] {
  const out: CameraProblem[] = [];
  cams.forEach(([cameraId, companyId, unitId], i) => {
    for (let k = 0; k < 3; k++) {
      const day = 2 + ((i * 7 + k * 11) % 28);
      if (day === 17) continue;
      const minutes = 8 + ((i * 13 + k * 17) % 48);
      const hour = 1 + ((i * 5 + k * 7) % 21);
      const start = at(`2026-11-${String(day).padStart(2, '0')} ${String(hour).padStart(2, '0')}:${String((i * 11 + k * 23) % 60).padStart(2, '0')}`);
      out.push(problem({ id: `hh-${cameraId}-${k}`, cameraId, companyId, unitId, check: 'no_signal', severity: minutes >= 5 ? 'critical' : 'warning', since: start,
        until: new Date(Date.parse(start) + minutes * 60_000).toISOString(), detail: 'Não respondeu' }));
    }
  });
  // 17/11: o provedor de internet do Parque das Oliveiras caiu (3 câmeras juntas, 2 h 40).
  for (const [cameraId, unitId] of [['cam-04', 'un-07'], ['cam-08', 'un-07'], ['cam-11', 'un-08']]) {
    out.push(problem({ id: `hh-site-${cameraId}`, cameraId, companyId: 'emp-03', unitId, check: 'no_signal', severity: 'critical', since: at('2026-11-17 09:10'), until: at('2026-11-17 11:50'),
      detail: 'Não respondeu (rede do local)', siteGroupId: 'site-1711', ticketId: 'tk-310' }));
  }
  // 24/11: disco do servidor cheio por 1 h 30 (sem gravar, com sinal).
  out.push(problem({ id: 'hh-rec-cam-09', cameraId: 'cam-09', companyId: 'emp-02', unitId: 'un-04', check: 'not_recording', severity: 'critical', since: at('2026-11-24 02:00'), until: at('2026-11-24 03:30'),
    detail: 'Sinal ok, disco do servidor cheio', ticketId: 'tk-311' }));
  out.push(problem({ id: 'hh-moved-cam-04', cameraId: 'cam-04', companyId: 'emp-03', unitId: 'un-07', check: 'moved', severity: 'warning', since: at('2026-11-10 07:30'), until: at('2026-11-10 11:40'), detail: 'Cena 52% diferente da referência' }));
  return out;
}

export const seedProblems: CameraProblem[] = [...openProblems, ...history()];

export const seedMaintenances: Maintenance[] = [
  { id: 'mt-01', cameraId: 'cam-12', companyId: 'emp-01', reason: 'swap', note: 'Câmera queimada depois da chuva. Troca pela Integradora Horizonte.', start: at('2026-11-30 10:00'), until: at('2026-12-02 18:00'),
    byId: 'usr-06', byName: 'Bruno Alves', endedAt: null, overdueNotified: false },
  { id: 'mt-02', cameraId: 'cam-04', companyId: 'emp-03', reason: 'adjust', note: 'Reposicionar depois da poda das árvores.', start: at('2026-11-10 08:00'), until: at('2026-11-10 12:00'),
    byId: 'usr-07', byName: 'Paulo Nunes', endedAt: at('2026-11-10 11:45'), overdueNotified: false }
];

export const seedTickets: Ticket[] = [
  { id: 'tk-318', number: 318, companyId: 'emp-02', cameraIds: ['cam-09'], problemIds: ['hp-01'], title: 'Sem gravar · Acesso · Serviço',
    assignee: { kind: 'partner', id: 'rev-01', name: 'Parceiro Centro-Oeste' }, status: 'on_way', lastGoodAt: today('13:34'), openedAt: today('13:52'), openedById: 'usr-05', openedByName: 'Sofia Ribeiro', resolvedAt: null,
    notes: [
      { at: today('13:52'), byName: 'Sofia Ribeiro', text: 'Câmera da doca sem gravar desde 13:35. Prioridade: a regra da doca está ligada.', status: 'open' },
      { at: today('14:20'), byName: 'Paulo Nunes', text: 'Técnico saindo para o local. Disco do servidor sendo verificado.', status: 'on_way' }
    ] },
  { id: 'tk-317', number: 317, companyId: 'emp-01', cameraIds: ['cam-05'], problemIds: ['hp-04', 'hp-05'], title: 'Posição alterada · Portaria · Saída',
    assignee: { kind: 'tech', id: 'usr-09', name: 'Rafael Souza' }, status: 'open', lastGoodAt: today('12:44'), openedAt: today('13:10'), openedById: 'usr-06', openedByName: 'Bruno Alves', resolvedAt: null,
    notes: [{ at: today('13:10'), byName: 'Bruno Alves', text: 'A câmera foi girada (provável batida de caminhão). A leitura de placas parou junto. Ajustar amanhã cedo.', status: 'open' }] },
  { id: 'tk-312', number: 312, companyId: 'emp-01', cameraIds: ['cam-12'], problemIds: ['hp-07'], title: 'Troca de câmera · Hall · Elevadores',
    assignee: { kind: 'partner', id: 'rev-03', name: 'Integradora Horizonte' }, status: 'on_way', lastGoodAt: at('2026-11-30 09:39'), openedAt: at('2026-11-30 10:02'), openedById: 'usr-06', openedByName: 'Bruno Alves', resolvedAt: null,
    notes: [
      { at: at('2026-11-30 10:02'), byName: 'Bruno Alves', text: 'Câmera não liga depois da chuva.', status: 'open' },
      { at: at('2026-11-30 16:30'), byName: 'Rafael Souza', text: 'Câmera nova encomendada. Troca até 02/12 à tarde.', status: 'on_way' }
    ] },
  { id: 'tk-311', number: 311, companyId: 'emp-02', cameraIds: ['cam-09'], problemIds: ['hh-rec-cam-09'], title: 'Sem gravar · Acesso · Serviço',
    assignee: { kind: 'partner', id: 'rev-01', name: 'Parceiro Centro-Oeste' }, status: 'resolved', lastGoodAt: at('2026-11-24 01:59'), openedAt: at('2026-11-24 02:05'), openedById: 'usr-01', openedByName: 'Carlos Mendes', resolvedAt: at('2026-11-24 03:31'),
    notes: [{ at: at('2026-11-24 03:31'), byName: 'Sistema NUVMI', text: 'Verificação passou: a câmera voltou a gravar.', status: 'resolved' }] },
  { id: 'tk-310', number: 310, companyId: 'emp-03', cameraIds: ['cam-04', 'cam-08', 'cam-11'], problemIds: ['hh-site-cam-04', 'hh-site-cam-08', 'hh-site-cam-11'], title: 'Rede do local caiu · Parque das Oliveiras',
    assignee: { kind: 'partner', id: 'rev-04', name: 'Integradora Litoral' }, status: 'resolved', lastGoodAt: at('2026-11-17 09:09'), openedAt: at('2026-11-17 09:20'), openedById: 'usr-08', openedByName: 'Helena Duarte', resolvedAt: at('2026-11-17 11:51'),
    notes: [{ at: at('2026-11-17 11:51'), byName: 'Sistema NUVMI', text: 'Verificação passou: as 3 câmeras voltaram.', status: 'resolved' }] }
];

export const seedNotices: HealthNotice[] = [
  { id: 'hn-05', at: today('15:21'), companyId: 'emp-01', kind: 'down', severity: 'warning', text: 'Imagem tampada: Garagem · Bloco B (Residencial Aurora)', cameraIds: ['cam-06'], problemIds: ['hp-03'], recipients: ['usr-06', 'usr-02'], delivery: 'digest' },
  { id: 'hn-04', at: today('13:37'), companyId: 'emp-02', kind: 'down', severity: 'critical', text: 'Sem gravar: Acesso · Serviço (Centro Empresarial). Regra crítica "Doca de serviço" ativa.', cameraIds: ['cam-09'], problemIds: ['hp-01'], recipients: ['usr-05', 'usr-03'], delivery: 'now' },
  { id: 'hn-03', at: today('11:25'), companyId: 'emp-03', kind: 'down', severity: 'critical', text: 'Sem sinal: Portão · Fundos (Parque das Oliveiras)', cameraIds: ['cam-11'], problemIds: ['hp-02'], recipients: ['usr-08'], delivery: 'now' },
  { id: 'hn-02', at: at('2026-11-17 11:51'), companyId: 'emp-03', kind: 'back', severity: 'info', text: '3 câmeras do Parque das Oliveiras voltaram depois de 2 h 40', cameraIds: ['cam-04', 'cam-08', 'cam-11'], problemIds: ['hh-site-cam-04', 'hh-site-cam-08', 'hh-site-cam-11'], recipients: ['usr-08'], delivery: 'now' },
  { id: 'hn-01', at: at('2026-11-17 09:15'), companyId: 'emp-03', kind: 'site_down', severity: 'critical', text: '3 câmeras do Parque das Oliveiras sem sinal, provável rede do local', cameraIds: ['cam-04', 'cam-08', 'cam-11'], problemIds: ['hh-site-cam-04', 'hh-site-cam-08', 'hh-site-cam-11'], recipients: ['usr-08'], delivery: 'now' }
];

const services = (index: VideoServerInfo['services'][number]['status'] = 'ok'): VideoServerInfo['services'] => [
  { id: 'portal', name: 'Painel', status: 'ok' }, { id: 'recording', name: 'Gravação', status: 'ok' },
  { id: 'events', name: 'Fila de eventos', status: 'ok' }, { id: 'index', name: 'Indexação', status: index }
];

/** Série repetível em torno de um valor (para os gráficos de 24 h). */
const wave = (base: number, amp: number, seed: number) => (h: number) => Math.max(1, Math.min(99, Math.round(base + amp * Math.sin((h + seed) / 3.2) + ((h * 7 + seed) % 5) - 2)));

function hours(cpu: number, mem: number, disk: number, net: number, seed: number, stopAfter: number | null = null): VideoServerInfo['history']['hours'] {
  const c = wave(cpu, 12, seed), m = wave(mem, 4, seed + 2), n = wave(net, 14, seed + 5);
  return Array.from({ length: 24 }, (_, i) => {
    const hour = (16 + i) % 24;
    const day = i < 8 ? '2026-11-30' : '2026-12-01';
    const iso = at(`${day} ${String(hour).padStart(2, '0')}:00`);
    if (stopAfter !== null && i > stopAfter) return { at: iso, cpu: null, memory: null, disk: null, network: null };
    return { at: iso, cpu: c(i), memory: m(i), disk: Math.round(disk - (23 - i) * 0.05), network: n(i) };
  });
}

function days(diskEnd: number, perDay: number, cameras: number): VideoServerInfo['history']['days'] {
  return Array.from({ length: 30 }, (_, i) => {
    const d = new Date(Date.parse('2026-12-01T12:00:00Z') - (29 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day: d, disk: Math.round((diskEnd - (29 - i) * perDay) * 10) / 10, cameras: cameras - Math.floor((29 - i) / 9) };
  });
}

export const seedServers: VideoServerInfo[] = [
  { id: 'srv-go-01', name: 'Goiânia 1', region: 'Centro-Oeste', ownerResellerId: null, cameraLimit: 300, otherCameras: 206,
    cpuPct: 41, memoryPct: 63, diskPct: 81, networkPct: 52, lastDataAt: today('15:44'), diskTb: 72, medianGbDay: 10.6, growthGbDay: 720,
    services: services(), volumes: [{ name: 'Vídeo A', usedTb: 31.1, totalTb: 36 }, { name: 'Vídeo B', usedTb: 27.2, totalTb: 36 }, { name: 'Sistema', usedTb: 0.4, totalTb: 1 }],
    history: { hours: hours(41, 63, 81, 52, 1), days: days(81, 0.62, 212) } },
  { id: 'srv-go-02', name: 'Goiânia 2', region: 'Centro-Oeste', ownerResellerId: null, cameraLimit: 300, otherCameras: 112,
    cpuPct: 22, memoryPct: 38, diskPct: 44, networkPct: 27, lastDataAt: today('15:44'), diskTb: 64, medianGbDay: 9.8, growthGbDay: 0,
    services: services(), volumes: [{ name: 'Vídeo A', usedTb: 14.2, totalTb: 32 }, { name: 'Vídeo B', usedTb: 14, totalTb: 32 }, { name: 'Sistema', usedTb: 0.3, totalTb: 1 }],
    history: { hours: hours(22, 38, 44, 27, 3), days: days(44, 0.05, 118) } },
  { id: 'srv-sp-01', name: 'São Paulo 1', region: 'Sudeste', ownerResellerId: null, cameraLimit: 300, otherCameras: 274,
    cpuPct: 77, memoryPct: 71, diskPct: 66, networkPct: 69, lastDataAt: today('15:39'), diskTb: 96, medianGbDay: 11.2, growthGbDay: 0,
    services: services(), volumes: [{ name: 'Vídeo A', usedTb: 31.7, totalTb: 48 }, { name: 'Vídeo B', usedTb: 31.6, totalTb: 48 }, { name: 'Sistema', usedTb: 0.5, totalTb: 1 }],
    history: { hours: hours(77, 71, 66, 69, 5, 23), days: days(66, 0.08, 274) } },
  { id: 'srv-sp-02', name: 'São Paulo 2 · Parceiro Sudeste', region: 'Sudeste', ownerResellerId: 'rev-02', cameraLimit: 150, otherCameras: 96,
    cpuPct: 18, memoryPct: 33, diskPct: 37, networkPct: 15, lastDataAt: today('15:44'), diskTb: 36, medianGbDay: 10.1, growthGbDay: 0,
    services: services('slow'), volumes: [{ name: 'Vídeo', usedTb: 13.3, totalTb: 36 }, { name: 'Sistema', usedTb: 0.2, totalTb: 1 }],
    history: { hours: hours(18, 33, 37, 15, 7), days: days(37, 0.02, 96) } }
];
