// Dados de exemplo do Passo 4 (fictícios): registro de atividades, avisos de segurança e pedidos de acesso.
// O registro é montado com a mesma função do servidor de demonstração, então a corrente de integridade confere.
import type { AccessRequest, AuditChange, AuditEntry, AuditObjectKind, SecurityAlert } from './types';
import { actionCategory, sealEntry } from '../lib/audit';

/** Cidade aproximada dos endereços de exemplo (faixas reservadas para documentação). */
export const demoCities: Record<string, string> = {
  '203.0.113.10': 'Goiânia', '203.0.113.11': 'Goiânia', '203.0.113.24': 'Goiânia', '198.51.100.7': 'Goiânia',
  '198.51.100.30': 'Goiânia', '198.51.100.31': 'Goiânia', '198.51.100.40': 'Aparecida de Goiânia', '198.51.100.77': 'Recife',
  '192.0.2.88': 'Goiânia', '192.0.2.120': 'Anápolis', '192.0.2.61': 'São Paulo'
};

interface Actor { id: string; name: string; role: string; companyId: string | null }
const A: Record<string, Actor> = {
  carlos: { id: 'usr-01', name: 'Carlos Mendes', role: 'Equipe NUVMI', companyId: null },
  ana: { id: 'usr-02', name: 'Ana Martins', role: 'Operadora', companyId: 'emp-01' },
  bruno: { id: 'usr-06', name: 'Bruno Alves', role: 'Coordenador', companyId: 'emp-01' },
  sofia: { id: 'usr-05', name: 'Sofia Ribeiro', role: 'Gerente', companyId: 'emp-02' },
  pedro: { id: 'usr-03', name: 'Pedro Lima', role: 'Operador', companyId: 'emp-02' },
  marcos: { id: 'usr-10', name: 'Marcos Teixeira', role: 'Operador', companyId: 'emp-02' },
  helena: { id: 'usr-08', name: 'Helena Duarte', role: 'Moradora', companyId: 'emp-03' },
  pm: { id: 'ext-pm-01', name: 'Sgt. R. Lima', role: 'Polícia Militar · 2º BPM', companyId: null },
  claudia: { id: 'ext-cr-01', name: 'Cláudia Ramos', role: 'Pedido de conta', companyId: null },
  system: { id: 'system', name: 'Sistema NUVMI', role: 'Automático', companyId: null }
};
const W: Record<string, { ip: string; device: string; app: AuditEntry['origin']['app']; sessionId: string }> = {
  carlos: { ip: '203.0.113.10', device: 'Chrome · Windows', app: 'web', sessionId: 'ses-01' },
  ana: { ip: '198.51.100.7', device: 'Edge · Windows', app: 'web', sessionId: 'ses-03' },
  bruno: { ip: '203.0.113.24', device: 'Chrome · Windows', app: 'web', sessionId: 'ses-06' },
  sofia: { ip: '198.51.100.30', device: 'Safari · macOS', app: 'web', sessionId: 'ses-04' },
  pedro: { ip: '198.51.100.40', device: 'Chrome · Android', app: 'android', sessionId: 'ses-07' },
  marcos: { ip: '198.51.100.77', device: 'Firefox · Linux', app: 'web', sessionId: 'ses-08' },
  helena: { ip: '192.0.2.120', device: 'App NUVMI · iOS', app: 'ios', sessionId: 'ses-09' },
  pm: { ip: '192.0.2.88', device: 'Chrome · Windows', app: 'web', sessionId: 'ext-01' },
  claudia: { ip: '192.0.2.61', device: 'Safari · iOS', app: 'web', sessionId: 'pub-01' },
  system: { ip: '—', device: 'Servidor NUVMI', app: 'api', sessionId: 'sistema' }
};

interface Row {
  id: string; at: string; who: keyof typeof A; action: string; text: string;
  target?: [string, string, AuditObjectKind | null]; companyId: string | null; reason?: string; changes?: AuditChange[];
  video?: AuditEntry['video']; result?: AuditEntry['result']; rows?: number; via?: keyof typeof A; snapshot?: string;
}

const t = (day: string, hhmm: string) => `2026-${day}T${hhmm}:00-03:00`;
const rows: Row[] = [
  { id: 'aud-01', at: t('11-27', '14:05'), who: 'carlos', action: 'impersonation.start', text: 'Entrou como Ana Martins', target: ['usr-02', 'Ana Martins', 'user'], companyId: 'emp-01', reason: 'Conferir por que a câmera da garagem não aparece no mosaico.' },
  { id: 'aud-02', at: t('11-27', '14:12'), who: 'carlos', action: 'impersonation.end', text: 'Voltou para a própria conta', target: ['usr-02', 'Ana Martins', 'user'], companyId: 'emp-01', reason: 'Conferir por que a câmera da garagem não aparece no mosaico.' },
  { id: 'aud-03', at: t('11-28', '09:58'), who: 'sofia', action: 'request.seen', text: 'Abriu o pedido SOL-2026-0090', target: ['req-04', 'SOL-2026-0090', 'request'], companyId: 'emp-02' },
  { id: 'aud-04', at: t('11-28', '10:20'), who: 'sofia', action: 'request.approve', text: 'Liberou a câmera Acesso · Serviço para Guarda Civil Municipal', target: ['req-04', 'SOL-2026-0090', 'request'], companyId: 'emp-02', reason: 'Só a gravação do período pedido · 7 dias' },
  { id: 'aud-05', at: t('11-29', '08:30'), who: 'bruno', action: 'request.approve', text: 'Liberou a câmera Hall · Elevadores para Administradora Prime', target: ['req-08', 'SOL-2026-0091', 'request'], companyId: 'emp-01', reason: 'Só a gravação do período pedido · até revogar' },
  { id: 'aud-06', at: t('11-30', '17:05'), who: 'bruno', action: 'request.revoke', text: 'Revogou o acesso de Administradora Prime', target: ['req-08', 'SOL-2026-0091', 'request'], companyId: 'emp-01' },
  { id: 'aud-07', at: t('11-30', '18:10'), who: 'system', action: 'request.expire', text: 'O pedido SOL-2026-0089 expirou sem resposta', target: ['req-07', 'SOL-2026-0089', 'request'], companyId: 'emp-02' },
  { id: 'aud-08', at: t('11-30', '22:40'), who: 'bruno', action: 'request.reject', text: 'Recusou o pedido de Ricardo Prado', target: ['req-06', 'SOL-2026-0092', 'request'], companyId: 'emp-01', reason: 'Câmera interna da garagem. Peça à administração um corte do horário.' },
  { id: 'aud-09', at: t('12-01', '06:40'), who: 'ana', action: 'auth.denied', text: 'Tentou entrar fora do horário permitido (seg. a sex., 07:00–19:00)', target: ['usr-02', 'Ana Martins', 'user'], companyId: 'emp-01', result: 'denied' },
  { id: 'aud-10', at: t('12-01', '07:01'), who: 'ana', action: 'auth.login', text: 'Entrou', target: ['usr-02', 'Ana Martins', 'user'], companyId: 'emp-01' },
  { id: 'aud-11', at: t('12-01', '07:05'), who: 'ana', action: 'video.live', text: 'Assistiu ao vivo a câmera Portaria · Entrada', target: ['cam-01', 'Portaria · Entrada', 'camera'], companyId: 'emp-01', video: { cameraId: 'cam-01', mode: 'live', start: t('12-01', '07:05'), end: t('12-01', '07:31'), watchedSeconds: 1560 } },
  { id: 'aud-12', at: t('12-01', '08:02'), who: 'carlos', action: 'auth.login', text: 'Entrou', target: ['usr-01', 'Carlos Mendes', 'user'], companyId: null },
  { id: 'aud-13', at: t('12-01', '08:15'), who: 'bruno', action: 'auth.login', text: 'Entrou', target: ['usr-06', 'Bruno Alves', 'user'], companyId: 'emp-01' },
  { id: 'aud-14', at: t('12-01', '08:20'), who: 'helena', action: 'video.live', text: 'Assistiu ao vivo a câmera Alameda · Jardim', target: ['cam-04', 'Alameda · Jardim', 'camera'], companyId: 'emp-03', video: { cameraId: 'cam-04', mode: 'live', start: t('12-01', '08:20'), end: t('12-01', '08:23'), watchedSeconds: 180 } },
  { id: 'aud-15', at: t('12-01', '09:10'), who: 'sofia', action: 'auth.login', text: 'Entrou', target: ['usr-05', 'Sofia Ribeiro', 'user'], companyId: 'emp-02' },
  { id: 'aud-16', at: t('12-01', '09:12'), who: 'sofia', action: 'video.recording', text: 'Assistiu gravação da câmera Recepção · Torre 1 (30/11 18:00–18:20)', target: ['cam-03', 'Recepção · Torre 1', 'camera'], companyId: 'emp-02', video: { cameraId: 'cam-03', mode: 'recording', start: '2026-11-30T18:00:00-03:00', end: '2026-11-30T18:20:00-03:00', watchedSeconds: 240 } },
  { id: 'aud-17', at: t('12-01', '10:40'), who: 'bruno', action: 'group.update', text: 'Liberou a câmera Garagem · Bloco B para o grupo Portaria e garagem', target: ['grp-01', 'Portaria e garagem', 'group'], companyId: 'emp-01', changes: [{ field: 'Câmeras', key: 'cameraIds', before: 'Portaria · Entrada, Garagem · Bloco A, Portaria · Saída', after: 'Portaria · Entrada, Garagem · Bloco A, Portaria · Saída, Garagem · Bloco B' }] },
  { id: 'aud-18', at: t('12-01', '12:14'), who: 'pm', action: 'request.create', text: 'Pediu gravações de 2 câmeras do Residencial Aurora', target: ['req-01', 'SOL-2026-0093', 'request'], companyId: 'emp-01', reason: 'Furto de veículo na via em frente ao condomínio. Ocorrência nº 2026/48113.' },
  { id: 'aud-19', at: t('12-01', '13:00'), who: 'pedro', action: 'auth.failed', text: 'Senha errada (1ª tentativa)', target: ['usr-03', 'Pedro Lima', 'user'], companyId: 'emp-02', result: 'failed' },
  { id: 'aud-20', at: t('12-01', '13:01'), who: 'pedro', action: 'auth.locked', text: '5 senhas erradas: conta travada por 30 minutos', target: ['usr-03', 'Pedro Lima', 'user'], companyId: 'emp-02', result: 'denied' },
  { id: 'aud-21', at: t('12-01', '13:10'), who: 'sofia', action: 'auth.unlock', text: 'Desbloqueou a conta de Pedro Lima', target: ['usr-03', 'Pedro Lima', 'user'], companyId: 'emp-02', reason: 'Confirmado por telefone com o próprio Pedro.' },
  { id: 'aud-22', at: t('12-01', '13:12'), who: 'pedro', action: 'auth.login', text: 'Entrou pelo aplicativo', target: ['usr-03', 'Pedro Lima', 'user'], companyId: 'emp-02' },
  { id: 'aud-23', at: t('12-01', '13:31'), who: 'bruno', action: 'clip.create', text: 'Gerou o corte CRT-2026-000141 (2 câmeras)', target: ['crt-01', 'CRT-2026-000141', 'clip'], companyId: 'emp-01', reason: 'Entrada de veículo suspeito' },
  { id: 'aud-24', at: t('12-01', '13:45'), who: 'claudia', action: 'request.create', text: 'Pediu uma conta de síndica do Bloco B', target: ['req-03', 'SOL-2026-0094', 'request'], companyId: 'emp-01' },
  { id: 'aud-25', at: t('12-01', '14:20'), who: 'marcos', action: 'auth.login', text: 'Login de local novo (Recife)', target: ['usr-10', 'Marcos Teixeira', 'user'], companyId: 'emp-02' },
  { id: 'aud-26', at: t('12-01', '14:31'), who: 'carlos', action: 'camera.rtsp.view', text: 'Mostrou o endereço RTSP da câmera Alameda · Jardim', target: ['cam-04', 'Alameda · Jardim', 'camera'], companyId: 'emp-03' },
  { id: 'aud-27', at: t('12-01', '14:52'), who: 'ana', action: 'video.recording', text: 'Assistiu gravação da câmera Garagem · Bloco A (30/11 18:00–18:20)', target: ['cam-02', 'Garagem · Bloco A', 'camera'], companyId: 'emp-01', video: { cameraId: 'cam-02', mode: 'recording', start: '2026-11-30T18:00:00-03:00', end: '2026-11-30T18:20:00-03:00', watchedSeconds: 1200 } },
  { id: 'aud-28', at: t('12-01', '15:02'), who: 'sofia', action: 'clip.create', text: 'Gerou o corte CRT-2026-000057', target: ['crt-05', 'CRT-2026-000057', 'clip'], companyId: 'emp-02', reason: 'Recepção · visitante sem crachá' },
  { id: 'aud-29', at: t('12-01', '15:04'), who: 'sofia', action: 'file.link', text: 'Criou link de 7 dias do corte CRT-2026-000057', target: ['crt-05', 'CRT-2026-000057', 'clip'], companyId: 'emp-02', reason: 'Link de 168 h com senha.' },
  { id: 'aud-30', at: t('12-01', '15:20'), who: 'bruno', action: 'timelapse.create', text: 'Gerou o timelapse TLP-2026-000012', target: ['tlp-02', 'TLP-2026-000012', 'timelapse'], companyId: 'emp-01', reason: 'Fluxo da garagem · sábado' },
  { id: 'aud-31', at: t('12-01', '15:25'), who: 'ana', action: 'request.create', text: 'Pediu a permissão "Compartilhar vídeo com link externo"', target: ['req-02', 'SOL-2026-0095', 'request'], companyId: 'emp-01', reason: 'Preciso enviar cortes à administradora.' },
  { id: 'aud-32', at: t('12-01', '15:40'), who: 'ana', action: 'clip.create', text: 'Gerou o corte CRT-2026-000142', target: ['crt-02', 'CRT-2026-000142', 'clip'], companyId: 'emp-01', reason: 'Movimentação garagem' },
  { id: 'aud-33', at: t('12-01', '15:42'), who: 'bruno', action: 'rule.update', text: 'Alterou a regra Entrada de veículos', target: ['per-02', 'Entrada de veículos', 'rule'], companyId: 'emp-01', changes: [{ field: 'Sensibilidade', key: 'sensitivity', before: 'Média', after: 'Alta' }, { field: 'Quando vale', key: 'windows', before: '22:00 → 06:00', after: '20:00 → 06:00' }] }
];

const actorOf = (k: keyof typeof A) => A[k];

/** Registro de exemplo, com números e corrente por empresa. Guardado do mais novo para o mais velho. */
export const seedAudit: AuditEntry[] = (() => {
  const out: AuditEntry[] = [];
  for (const r of rows) {
    const who = actorOf(r.who), w = W[r.who];
    const [targetId, targetName, targetKind] = r.target ?? ['', '', null];
    out.unshift(sealEntry(out, {
      id: r.id, at: new Date(r.at).toISOString(), actorId: who.id, actorName: who.name, actorRole: who.role, actorCompanyId: who.companyId,
      viaSupport: r.via ? { id: A[r.via].id, name: A[r.via].name } : null, action: r.action, category: actionCategory(r.action), text: r.text,
      targetId, targetName, targetKind, companyId: r.companyId, reason: r.reason ?? '', changes: r.changes ?? [], snapshot: r.snapshot ?? null,
      video: r.video ? { ...r.video, start: new Date(r.video.start).toISOString(), end: new Date(r.video.end).toISOString() } : null, rows: r.rows ?? null,
      origin: { ip: w.ip, city: demoCities[w.ip] ?? '', device: w.device, app: w.app, sessionId: w.sessionId }, result: r.result ?? 'ok'
    }));
  }
  return out;
})();

/** O que dá para desfazer nos registros de exemplo (fica só no servidor). */
export const seedUndo: Record<string, { collection: 'perimeters' | 'groups'; id: string; before: Record<string, unknown>; after: Record<string, unknown> }> = {
  'aud-33': {
    collection: 'perimeters', id: 'per-02',
    before: { sensitivity: 3, windows: [{ days: [0, 1, 2, 3, 4, 5, 6], from: '22:00', to: '06:00' }] },
    after: { sensitivity: 4, windows: [{ days: [0, 1, 2, 3, 4, 5, 6], from: '20:00', to: '06:00' }] }
  },
  'aud-17': { collection: 'groups', id: 'grp-01', before: { cameraIds: ['cam-01', 'cam-02', 'cam-05'] }, after: { cameraIds: ['cam-01', 'cam-02', 'cam-05', 'cam-06'] } }
};

const iso = (s: string) => new Date(s).toISOString();

export const seedSecurityAlerts: SecurityAlert[] = [
  { id: 'sal-01', userId: 'usr-10', userName: 'Marcos Teixeira', companyId: 'emp-02', at: iso(t('12-01', '14:20')), kind: 'new_location', text: 'Login de um endereço novo: 198.51.100.77 (Recife, aprox.) · Firefox · Linux', entryIds: ['aud-25'], status: 'open', resolvedBy: null, resolvedAt: null, note: '' },
  { id: 'sal-02', userId: 'usr-03', userName: 'Pedro Lima', companyId: 'emp-02', at: iso(t('12-01', '13:01')), kind: 'failed_logins', text: '5 senhas erradas seguidas: conta travada por 30 minutos', entryIds: ['aud-19', 'aud-20'], status: 'resolved', resolvedBy: 'Sofia Ribeiro', resolvedAt: iso(t('12-01', '13:10')), note: 'Confirmado por telefone com o próprio Pedro.' },
  { id: 'sal-03', userId: 'usr-02', userName: 'Ana Martins', companyId: 'emp-01', at: iso(t('12-01', '06:40')), kind: 'off_hours', text: 'Tentou entrar às 06:40, fora do horário permitido (07:00–19:00)', entryIds: ['aud-09'], status: 'seen', resolvedBy: null, resolvedAt: null, note: '' }
];

const req = (r: Partial<AccessRequest> & Pick<AccessRequest, 'id' | 'number' | 'kind' | 'requester' | 'companyId' | 'status' | 'createdAt' | 'expiresAt' | 'reason'>): AccessRequest => ({
  cameraIds: [], wants: [], period: null, permission: null, account: null, retention: null, attachments: [], desiredHours: null, seenAt: null, decision: null, revoked: null, ...r
});
const decision = (d: Partial<NonNullable<AccessRequest['decision']>> & Pick<NonNullable<AccessRequest['decision']>, 'byId' | 'byName' | 'at' | 'outcome'>): NonNullable<AccessRequest['decision']> => ({
  note: '', granted: [], accessUntil: null, clipId: null, role: null, groupId: null, ...d
});

export const seedAccessRequests: AccessRequest[] = [
  req({
    id: 'req-01', number: 'SOL-2026-0093', kind: 'camera', companyId: 'emp-01', status: 'pending',
    requester: { userId: null, name: 'Sgt. R. Lima', organization: 'Polícia Militar · 2º BPM', verified: true, email: 'r.lima@pm.exemplo.test', phone: '(62) 3201-0000' },
    cameraIds: ['cam-01', 'cam-05'], wants: ['recording'], period: { start: iso('2026-11-30T18:00:00-03:00'), end: iso('2026-11-30T22:00:00-03:00') },
    reason: 'Furto de veículo na via em frente ao condomínio. Ocorrência nº 2026/48113.', attachments: [{ name: 'boletim-ocorrencia.pdf', bytes: 184_320 }],
    desiredHours: 168, createdAt: iso(t('12-01', '12:14')), expiresAt: iso(t('12-01', '18:14'))
  }),
  req({
    id: 'req-02', number: 'SOL-2026-0095', kind: 'permission', companyId: 'emp-01', status: 'pending',
    requester: { userId: 'usr-02', name: 'Ana Martins', organization: 'Residencial Aurora', verified: false, email: 'ana@exemplo.test', phone: '' },
    permission: 'recordings.share', reason: 'Preciso enviar cortes à administradora.', createdAt: iso(t('12-01', '15:25')), expiresAt: iso(t('12-01', '21:25'))
  }),
  req({
    id: 'req-03', number: 'SOL-2026-0094', kind: 'account', companyId: 'emp-01', status: 'pending',
    requester: { userId: null, name: 'Cláudia Ramos', organization: 'Residencial Aurora', verified: false, email: 'claudia@exemplo.test', phone: '(62) 99876-0000' },
    account: { unitId: null, role: 'Síndica do Bloco B' }, reason: 'Assumi a sindicância do Bloco B em novembro.',
    createdAt: iso(t('12-01', '13:45')), expiresAt: iso(t('12-02', '13:45'))
  }),
  req({
    id: 'req-04', number: 'SOL-2026-0090', kind: 'camera', companyId: 'emp-02', status: 'approved',
    requester: { userId: null, name: 'Insp. T. Rocha', organization: 'Guarda Civil Municipal', verified: true, email: 't.rocha@gcm.exemplo.test', phone: '' },
    cameraIds: ['cam-09'], wants: ['recording', 'download'], period: { start: iso('2026-11-28T02:00:00-03:00'), end: iso('2026-11-28T04:00:00-03:00') },
    reason: 'Dano ao portão de serviço na madrugada. Registro GCM 0815/2026.', desiredHours: 168, attachments: [{ name: 'oficio-gcm-0815-2026.pdf', bytes: 182400 }],
    createdAt: iso(t('11-28', '09:40')), expiresAt: iso(t('11-28', '15:40')), seenAt: iso(t('11-28', '09:58')),
    decision: decision({ byId: 'usr-05', byName: 'Sofia Ribeiro', at: iso(t('11-28', '10:20')), outcome: 'access', granted: ['recording'], accessUntil: iso(t('12-05', '10:20')), note: 'Baixar não liberado: se precisar do arquivo, pedimos um corte.' })
  }),
  req({
    id: 'req-05', number: 'SOL-2026-0088', kind: 'camera', companyId: 'emp-01', status: 'approved',
    requester: { userId: null, name: 'Esc. A. Prado', organization: 'Polícia Civil · 4º DP', verified: true, email: 'a.prado@pc.exemplo.test', phone: '' },
    cameraIds: ['cam-02'], wants: ['recording', 'download'], period: { start: iso('2026-11-26T19:00:00-03:00'), end: iso('2026-11-26T19:30:00-03:00') },
    reason: 'Inquérito 311/2026. Movimentação na garagem.', createdAt: iso(t('11-26', '21:00')), expiresAt: iso(t('11-27', '03:00')), seenAt: iso(t('11-26', '21:10')),
    decision: decision({ byId: 'usr-06', byName: 'Bruno Alves', at: iso(t('11-26', '21:30')), outcome: 'clip', clipId: 'crt-04', note: 'Enviado só o corte, com protocolo e código de integridade.' })
  }),
  req({
    id: 'req-06', number: 'SOL-2026-0092', kind: 'camera', companyId: 'emp-01', status: 'rejected',
    requester: { userId: null, name: 'Ricardo Prado', organization: 'Vizinho · Rua das Acácias, 120', verified: false, email: 'ricardo@exemplo.test', phone: '' },
    cameraIds: ['cam-06'], wants: ['live'], reason: 'Quero acompanhar a rua à noite.', createdAt: iso(t('11-30', '20:15')), expiresAt: iso(t('12-01', '02:15')), seenAt: iso(t('11-30', '22:35')),
    decision: decision({ byId: 'usr-06', byName: 'Bruno Alves', at: iso(t('11-30', '22:40')), outcome: 'reject', note: 'Câmera interna da garagem. Peça à administração um corte do horário.' })
  }),
  req({
    id: 'req-07', number: 'SOL-2026-0089', kind: 'camera', companyId: 'emp-02', status: 'expired',
    requester: { userId: null, name: 'Administradora Prime', organization: 'Administradora Prime', verified: false, email: 'contato@prime.exemplo.test', phone: '' },
    cameraIds: ['cam-03'], wants: ['recording'], period: { start: iso('2026-11-29T08:00:00-03:00'), end: iso('2026-11-29T12:00:00-03:00') },
    reason: 'Conferir entrega de material na recepção.', createdAt: iso(t('11-30', '12:10')), expiresAt: iso(t('11-30', '18:10'))
  }),
  req({
    id: 'req-08', number: 'SOL-2026-0091', kind: 'camera', companyId: 'emp-01', status: 'revoked',
    requester: { userId: null, name: 'Administradora Prime', organization: 'Administradora Prime', verified: false, email: 'contato@prime.exemplo.test', phone: '' },
    cameraIds: ['cam-12'], wants: ['recording'], period: { start: iso('2026-11-28T08:00:00-03:00'), end: iso('2026-11-28T18:00:00-03:00') },
    reason: 'Vistoria da reforma do hall.', createdAt: iso(t('11-29', '08:05')), expiresAt: iso(t('11-29', '14:05')), seenAt: iso(t('11-29', '08:20')),
    decision: decision({ byId: 'usr-06', byName: 'Bruno Alves', at: iso(t('11-29', '08:30')), outcome: 'access', granted: ['recording'], accessUntil: null }),
    revoked: { byId: 'usr-06', byName: 'Bruno Alves', at: iso(t('11-30', '17:05')) }
  }),
  req({
    id: 'req-09', number: 'SOL-2026-0096', kind: 'retention', companyId: 'emp-02', status: 'pending',
    requester: { userId: 'usr-05', name: 'Sofia Ribeiro', organization: 'Centro Empresarial', verified: false, email: 'sofia@exemplo.test', phone: '' },
    cameraIds: ['cam-09'], retention: { days: 90, planDays: 60 },
    reason: 'A seguradora pede 90 dias de gravação da doca de serviço.', createdAt: iso(t('12-01', '10:30')), expiresAt: iso(t('12-03', '10:30'))
  })
];
