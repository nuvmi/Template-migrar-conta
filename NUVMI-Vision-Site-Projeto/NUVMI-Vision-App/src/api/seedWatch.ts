// Dados de exemplo das listas de alerta (Passo 6). Tudo fictício: placas inventadas, pessoas sem foto real
// (as fotos são figuras genéricas), locais e números de B.O. de exemplo. "Agora" = 01/12/2026 15:45 (Brasília).
import type { PlateClone, PlateRead, VmsEvent, WatchEntry, WatchHit, WatchPhoto } from './types';

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00-03:00`).toISOString();
const TODAY = '2026-12-01';
const plusDays = (n: number) => { const d = new Date(Date.parse(`${TODAY}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10); return new Date(`${d}T23:59:00-03:00`).toISOString(); };
const GOOD = { face: true, frontal: true, sharp: true };
const photo = (id: string, src: string): WatchPhoto => ({ id, src, quality: GOOD });

const base = {
  categoryNote: '', basis: '', attachments: [] as string[], plate: null, features: null, behavior: null, person: null,
  where: { unitIds: [] as string[], cameraIds: [] as string[], windows: [] },
  notify: { groupIds: [] as string[], userIds: [] as string[], central: false, clip: false },
  share: 'company' as const, origin: null, status: 'active' as const, reminders: { week: false, day: false }, closedAt: null, closedReason: ''
};

export const seedWatchEntries: WatchEntry[] = [
  { ...base, id: 'wl-01', companyId: 'emp-01', number: 'LST-2026-0038', kind: 'plate', category: 'theft', priority: 'critical',
    reason: 'B.O. 4821/2026 · furto na Rua 7, Setor Exemplo', plate: { text: 'QWE4R56', format: 'mercosul', exactOnly: false },
    notify: { groupIds: ['grp-01'], userIds: [], central: true, clip: true }, validUntil: plusDays(62),
    createdById: 'usr-06', createdByName: 'Bruno Alves', createdAt: at('2026-10-01', '09:12'), updatedAt: at('2026-10-01', '09:12') },
  { ...base, id: 'wl-02', companyId: 'emp-01', number: 'LST-2026-0039', kind: 'plate', category: 'suspect', priority: 'warning',
    reason: 'Rondou a portaria três noites seguidas (relato do porteiro, 02/09)', plate: { text: 'RTY2B34', format: 'mercosul', exactOnly: false },
    notify: { groupIds: ['grp-01'], userIds: [], central: false, clip: true }, share: 'groups', validUntil: plusDays(3),
    createdById: 'usr-06', createdByName: 'Bruno Alves', createdAt: at('2026-09-03', '08:40'), updatedAt: at('2026-09-03', '08:40') },
  { ...base, id: 'wl-03', companyId: 'emp-01', number: 'LST-2026-0040', kind: 'features', category: 'theft', priority: 'critical',
    reason: 'Testemunha viu uma Hilux branca, placa começando com NUV · B.O. 5002/2026',
    features: { fragment: 'NUV?M4?', models: ['Hilux'], colors: ['Branca'], types: [] },
    notify: { groupIds: ['grp-01'], userIds: [], central: true, clip: true }, validUntil: plusDays(80),
    createdById: 'usr-01', createdByName: 'Carlos Mendes', createdAt: at('2026-11-20', '10:05'), updatedAt: at('2026-11-20', '10:05') },
  { ...base, id: 'wl-04', companyId: 'emp-03', number: 'LST-2026-0041', kind: 'behavior', category: 'behavior', priority: 'warning',
    reason: 'Veículos rondando o perímetro de madrugada (pedido do síndico)', behavior: { passes: 3, minutes: 20 },
    where: { unitIds: ['un-07', 'un-08'], cameraIds: [], windows: [{ days: [0, 1, 2, 3, 4, 5, 6], from: '22:00', to: '05:00' }] },
    notify: { groupIds: [], userIds: ['usr-08'], central: false, clip: true }, validUntil: plusDays(45),
    createdById: 'usr-01', createdByName: 'Carlos Mendes', createdAt: at('2026-11-15', '18:30'), updatedAt: at('2026-11-15', '18:30') },
  { ...base, id: 'wl-05', companyId: 'emp-01', number: 'LST-2026-0042', kind: 'person', category: 'missing', priority: 'critical',
    reason: 'Morador idoso saiu e não voltou. Família pediu ajuda à administração.', basis: 'Pedido da família · B.O. 5120/2026',
    person: { reference: 'PES-0007', name: 'J. S. (nome fictício)', photos: [photo('ph-01', 'face:1'), photo('ph-02', 'face:2')], photosDeletedAt: null },
    notify: { groupIds: ['grp-01'], userIds: [], central: true, clip: true }, validUntil: plusDays(40),
    createdById: 'usr-01', createdByName: 'Carlos Mendes', createdAt: at('2026-11-28', '07:50'), updatedAt: at('2026-11-28', '07:50') },
  // Vence ontem: ao abrir, o sistema marca como vencido, apaga as fotos e registra "fotos apagadas por vencimento".
  { ...base, id: 'wl-06', companyId: 'emp-01', number: 'LST-2026-0035', kind: 'person', category: 'banned', priority: 'warning',
    reason: 'Ex-prestador com entrada proibida por decisão da administração.', basis: 'Decisão da administração (ata de 02/09)',
    person: { reference: 'PES-0006', name: '', photos: [photo('ph-03', 'face:3')], photosDeletedAt: null },
    notify: { groupIds: ['grp-01'], userIds: [], central: false, clip: false }, validUntil: plusDays(-1),
    createdById: 'usr-01', createdByName: 'Carlos Mendes', createdAt: at('2026-09-01', '14:00'), updatedAt: at('2026-09-01', '14:00') },
  { ...base, id: 'wl-07', companyId: 'emp-02', number: 'LST-2026-0012', kind: 'plate', category: 'theft', priority: 'critical',
    reason: 'Veículo roubado · B.O. 7310/2026', plate: { text: 'JKL3M45', format: 'mercosul', exactOnly: false },
    origin: { kind: 'agency', name: 'Polícia Civil · 4º DP' }, notify: { groupIds: ['grp-03'], userIds: [], central: true, clip: true }, validUntil: plusDays(30),
    createdById: 'ext-pc', createdByName: 'Polícia Civil · 4º DP', createdAt: at('2026-11-25', '16:20'), updatedAt: at('2026-11-25', '16:20') },
  { ...base, id: 'wl-08', companyId: 'emp-02', number: 'LST-2026-0010', kind: 'plate', category: 'cloned', priority: 'critical',
    reason: 'Placa clonada confirmada em 12/11', plate: { text: 'MNB7C81', format: 'mercosul', exactOnly: false },
    status: 'closed', closedAt: at('2026-11-18', '11:00'), closedReason: 'Veículo já recuperado', validUntil: plusDays(70),
    createdById: 'usr-05', createdByName: 'Sofia Ribeiro', createdAt: at('2026-11-12', '09:30'), updatedAt: at('2026-11-18', '11:00') },
  { ...base, id: 'wl-09', companyId: 'emp-01', number: 'LST-2026-0037', kind: 'plate', category: 'banned', priority: 'info',
    reason: 'Entregador com entrada proibida após ocorrência na garagem (ata 14/08)', plate: { text: 'HGF2041', format: 'old', exactOnly: true },
    where: { unitIds: ['un-02'], cameraIds: [], windows: [] }, notify: { groupIds: ['grp-01'], userIds: [], central: false, clip: false }, validUntil: plusDays(200),
    createdById: 'usr-06', createdByName: 'Bruno Alves', createdAt: at('2026-08-14', '17:45'), updatedAt: at('2026-08-14', '17:45') },
  // Passo 7: SUV furtado hoje na garagem. A pesquisa "Andaram juntos" com esta placa acha a moto que o seguia.
  { ...base, id: 'wl-10', companyId: 'emp-01', number: 'LST-2026-0043', kind: 'plate', category: 'theft', priority: 'critical',
    reason: 'SUV cinza furtado na garagem hoje às 13:20 · B.O. 2026/47110 (exemplo)', plate: { text: 'ABC1D23', format: 'mercosul', exactOnly: false },
    notify: { groupIds: ['grp-01'], userIds: [], central: true, clip: true }, validUntil: plusDays(90),
    createdById: 'usr-06', createdByName: 'Bruno Alves', createdAt: at(TODAY, '13:42'), updatedAt: at(TODAY, '13:42') }
];

const V = (model: string, color: string, type = 'Carro') => ({ model, color, type });

export const seedWatchHits: WatchHit[] = [
  { id: 'wh-01', companyId: 'emp-01', entryId: 'wl-01', eventId: 'evt-020', cameraId: 'cam-01', at: at(TODAY, '15:31'), match: 'exact', severity: 'critical',
    read: { text: 'QWE4R56', listed: 'QWE4R56', confidence: 97, diffs: [] }, similarity: null, vehicle: V('Onix', 'Prata'),
    passes: [{ cameraId: 'cam-01', at: at(TODAY, '15:31'), plate: 'QWE4R56' }, { cameraId: 'cam-05', at: at(TODAY, '15:36'), plate: 'QWE4R56' }, { cameraId: 'cam-02', at: at(TODAY, '15:40'), plate: 'QWE4R56' }],
    status: 'pending', answer: null, actions: null },
  { id: 'wh-02', companyId: 'emp-01', entryId: 'wl-02', eventId: 'evt-021', cameraId: 'cam-05', at: at(TODAY, '14:58'), match: 'similar', severity: 'warning',
    read: { text: 'RTY2834', listed: 'RTY2B34', confidence: 81, diffs: [4] }, similarity: null, vehicle: V('HB20', 'Preta'),
    passes: [{ cameraId: 'cam-05', at: at(TODAY, '14:58'), plate: 'RTY2834' }], status: 'pending', answer: null, actions: null },
  { id: 'wh-03', companyId: 'emp-01', entryId: 'wl-05', eventId: 'evt-022', cameraId: 'cam-01', at: at(TODAY, '13:10'), match: 'face', severity: 'critical',
    read: null, similarity: 0.87, vehicle: null, passes: [{ cameraId: 'cam-02', at: at(TODAY, '13:10'), plate: '' }], status: 'pending', answer: null, actions: null },
  { id: 'wh-04', companyId: 'emp-01', entryId: 'wl-03', eventId: 'evt-023', cameraId: 'cam-06', at: at('2026-11-30', '19:20'), match: 'features', severity: 'critical',
    read: { text: 'NUV7M41', listed: 'NUV?M4?', confidence: 94, diffs: [] }, similarity: null, vehicle: V('Hilux', 'Branca', 'Caminhonete'),
    passes: [{ cameraId: 'cam-06', at: at('2026-11-30', '19:20'), plate: 'NUV7M41' }], status: 'confirmed',
    answer: { byId: 'usr-06', byName: 'Bruno Alves', at: at('2026-11-30', '19:24'), reason: null, note: 'Mesma Hilux da testemunha. Polícia avisada.' },
    actions: { central: true, clipId: null, notified: ['Portaria e garagem'] } },
  { id: 'wh-05', companyId: 'emp-03', entryId: 'wl-04', eventId: 'evt-024', cameraId: 'cam-08', at: at('2026-11-30', '23:40'), match: 'behavior', severity: 'warning',
    read: { text: 'PQR5S67', listed: 'PQR5S67', confidence: 95, diffs: [] }, similarity: null, vehicle: V('Strada', 'Vermelha', 'Caminhonete'),
    passes: [{ cameraId: 'cam-04', at: at('2026-11-30', '23:22'), plate: 'PQR5S67' }, { cameraId: 'cam-08', at: at('2026-11-30', '23:31'), plate: 'PQR5S67' }, { cameraId: 'cam-08', at: at('2026-11-30', '23:40'), plate: 'PQR5S67' }],
    status: 'dismissed', answer: { byId: 'usr-01', byName: 'Carlos Mendes', at: at('2026-12-01', '07:15'), reason: 'other', note: 'Morador novo procurando vaga.' }, actions: null },
  { id: 'wh-06', companyId: 'emp-01', entryId: 'wl-01', eventId: 'evt-025', cameraId: 'cam-05', at: at('2026-11-20', '08:12'), match: 'similar', severity: 'warning',
    read: { text: 'QWE4R5S', listed: 'QWE4R56', confidence: 72, diffs: [6] }, similarity: null, vehicle: V('Kwid', 'Branca'),
    passes: [{ cameraId: 'cam-05', at: at('2026-11-20', '08:12'), plate: 'QWE4R5S' }], status: 'dismissed',
    answer: { byId: 'usr-02', byName: 'Ana Martins', at: at('2026-11-20', '08:15'), reason: 'misread', note: '' }, actions: null }
];

const ev = (id: string, cameraId: string, day: string, time: string, title: string, severity: VmsEvent['severity'], status: VmsEvent['status'], watchHitId: string, extra: Partial<VmsEvent> = {}): VmsEvent => ({
  id, type: 'plate', title, cameraId, time, date: day, confidence: 95, severity, status, description: 'Alerta de lista de exemplo (dados fictícios).', watchHitId, ...extra
});
export const seedWatchEvents: VmsEvent[] = [
  ev('evt-020', 'cam-01', TODAY, '15:31', 'Lista · Furto ou roubo · QWE4R56', 'critical', 'new', 'wh-01', { plate: 'QWE4R56', confidence: 97, area: 'Entrada de veículos', description: 'Placa da lista de alerta LST-2026-0038 passou por 3 câmeras em 9 minutos.' }),
  ev('evt-021', 'cam-05', TODAY, '14:58', 'Lista · Placa parecida · RTY2834', 'warning', 'new', 'wh-02', { plate: 'RTY2834', confidence: 81, description: 'Leitura com um caractere diferente da placa RTY2B34 (8 ↔ B). Confira a imagem.' }),
  ev('evt-022', 'cam-01', TODAY, '13:10', 'Lista · Possível correspondência · Desaparecido', 'critical', 'new', 'wh-03', { type: 'face', confidence: 87, description: 'Possível correspondência (87%) com a pessoa de interesse PES-0007. Nada é enviado para fora antes da conferência.' }),
  ev('evt-023', 'cam-06', '2026-11-30', '19:20', 'Lista · Furto ou roubo · NUV7M41', 'critical', 'resolved', 'wh-04', { plate: 'NUV7M41', confidence: 94, classification: 'confirmed', description: 'Hilux branca com placa compatível com NUV?M4?.' }),
  ev('evt-024', 'cam-08', '2026-11-30', '23:40', 'Lista · Comportamento · PQR5S67', 'warning', 'resolved', 'wh-05', { plate: 'PQR5S67', classification: 'false_positive', falseReason: 'Outro', description: '3 passagens em 18 minutos durante a madrugada.' }),
  ev('evt-025', 'cam-05', '2026-11-20', '08:12', 'Lista · Placa parecida · QWE4R5S', 'warning', 'resolved', 'wh-06', { plate: 'QWE4R5S', confidence: 72, classification: 'false_positive', falseReason: 'Outro' })
];

export const seedPlateClones: PlateClone[] = [
  { id: 'pc-01', companyId: 'emp-01', plate: 'ZXC9V12', distanceKm: 120.1, minutes: 20, speedKmh: 360, status: 'pending', answer: null,
    a: { cameraId: 'cam-01', place: 'Portaria · Entrada', city: 'Goiânia', lat: -16.68, lng: -49.27, at: at(TODAY, '14:50'), vehicle: V('Onix', 'Prata') },
    b: { cameraId: null, place: 'Rodovia de exemplo · km 112 (rede parceira)', city: 'Interior de Goiás', lat: -15.6, lng: -49.25, at: at(TODAY, '15:10'), vehicle: V('Onix', 'Preta') } },
  { id: 'pc-02', companyId: 'emp-02', plate: 'LKJ4H32', distanceKm: 173.4, minutes: 45, speedKmh: 231, status: 'not',
    answer: { byId: 'usr-05', byName: 'Sofia Ribeiro', at: at('2026-11-29', '10:02'), note: 'Erro de leitura: a outra placa era LKJ4H82.', entryIds: [] },
    a: { cameraId: 'cam-09', place: 'Acesso · Serviço', city: 'Goiânia', lat: -16.68, lng: -49.252, at: at('2026-11-29', '08:10'), vehicle: V('Corolla', 'Cinza') },
    b: { cameraId: null, place: 'Ponto de exemplo (rede parceira)', city: 'Brasília', lat: -15.79, lng: -47.88, at: at('2026-11-29', '08:55'), vehicle: V('Corolla', 'Cinza') } }
];

/* Leituras das últimas 24 h (para "por onde passou", comportamento e clones). Geradas de forma fixa. */
const MODELS = [V('Onix', 'Prata'), V('HB20', 'Branca'), V('Corolla', 'Preta'), V('Strada', 'Branca', 'Caminhonete'), V('Gol', 'Prata'), V('Compass', 'Cinza'), V('Kwid', 'Vermelha'), V('Toro', 'Preta', 'Caminhonete'), V('CG 160', 'Vermelha', 'Moto'), V('S10', 'Prata', 'Caminhonete')];
const CAMS: Array<[string, string]> = [['cam-01', 'emp-01'], ['cam-05', 'emp-01'], ['cam-02', 'emp-01'], ['cam-06', 'emp-01'], ['cam-03', 'emp-02'], ['cam-09', 'emp-02'], ['cam-10', 'emp-02'], ['cam-04', 'emp-03'], ['cam-08', 'emp-03']];
function generated(): PlateRead[] {
  const out: PlateRead[] = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const L = 'ABCEFGHJKLMNPRSTUVWXY';
  for (let i = 0; i < 48; i++) {
    const p = L[Math.floor(rnd() * L.length)] + L[Math.floor(rnd() * L.length)] + L[Math.floor(rnd() * L.length)] + Math.floor(rnd() * 10) + L[Math.floor(rnd() * 10)] + Math.floor(rnd() * 10) + Math.floor(rnd() * 10);
    const [cameraId, companyId] = CAMS[Math.floor(rnd() * CAMS.length)];
    const when = new Date(Date.parse(at(TODAY, '15:40')) - Math.floor(rnd() * 23 * 60) * 60_000).toISOString();
    out.push({ id: `pr-g${String(i).padStart(2, '0')}`, cameraId, companyId, at: when, plate: p, confidence: 85 + Math.floor(rnd() * 15), vehicle: MODELS[Math.floor(rnd() * MODELS.length)] });
  }
  return out;
}
export const seedPlateReads: PlateRead[] = [
  { id: 'pr-01', cameraId: 'cam-01', companyId: 'emp-01', at: at(TODAY, '15:31'), plate: 'QWE4R56', confidence: 97, vehicle: V('Onix', 'Prata') },
  { id: 'pr-02', cameraId: 'cam-05', companyId: 'emp-01', at: at(TODAY, '15:36'), plate: 'QWE4R56', confidence: 95, vehicle: V('Onix', 'Prata') },
  { id: 'pr-03', cameraId: 'cam-02', companyId: 'emp-01', at: at(TODAY, '15:40'), plate: 'QWE4R56', confidence: 96, vehicle: V('Onix', 'Prata') },
  { id: 'pr-04', cameraId: 'cam-01', companyId: 'emp-01', at: at(TODAY, '09:02'), plate: 'QWE4R56', confidence: 93, vehicle: V('Onix', 'Prata') },
  { id: 'pr-05', cameraId: 'cam-05', companyId: 'emp-01', at: at(TODAY, '14:58'), plate: 'RTY2834', confidence: 81, vehicle: V('HB20', 'Preta') },
  { id: 'pr-06', cameraId: 'cam-06', companyId: 'emp-01', at: at('2026-11-30', '19:20'), plate: 'NUV7M41', confidence: 94, vehicle: V('Hilux', 'Branca', 'Caminhonete') },
  { id: 'pr-07', cameraId: 'cam-04', companyId: 'emp-03', at: at('2026-11-30', '23:22'), plate: 'PQR5S67', confidence: 95, vehicle: V('Strada', 'Vermelha', 'Caminhonete') },
  { id: 'pr-08', cameraId: 'cam-08', companyId: 'emp-03', at: at('2026-11-30', '23:31'), plate: 'PQR5S67', confidence: 94, vehicle: V('Strada', 'Vermelha', 'Caminhonete') },
  { id: 'pr-09', cameraId: 'cam-08', companyId: 'emp-03', at: at('2026-11-30', '23:40'), plate: 'PQR5S67', confidence: 95, vehicle: V('Strada', 'Vermelha', 'Caminhonete') },
  { id: 'pr-10', cameraId: 'cam-01', companyId: 'emp-01', at: at(TODAY, '14:50'), plate: 'ZXC9V12', confidence: 96, vehicle: V('Onix', 'Prata') },
  ...generated()
];
