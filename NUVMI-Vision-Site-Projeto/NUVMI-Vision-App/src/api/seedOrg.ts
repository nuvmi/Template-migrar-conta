// Dados de exemplo do Passo 9: pontos e regiões (vindos dos textos livres de hoje, pela regra de passagem do PDF),
// webhooks com envios, chaves de API e avisos do sistema. Tudo fictício: endereços exemplo.test e IPs de documentação.
import type { ApiKey, Camera, CameraPoint, Company, CompanyWebhook, HookDelivery, IntegrationNotice, Region } from './types';
import { migrateFreeText } from '../lib/organization';
import { N8N_BASE, nuvmiV1, sampleData } from '../lib/integrations';

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00-03:00`).toISOString();
const CREATED = at('2026-11-20', '09:00');

/** Pontos e regiões da demonstração, com ids estáveis (pt-01…, rg-01…), e o ponto de cada câmera. */
export function seedOrganization(cameras: Camera[], companies: Company[]) {
  let p = 0, r = 0;
  const result = migrateFreeText(cameras, companies, {
    now: CREATED, byName: 'Passagem dos dados (Passo 9)',
    newId: prefix => (prefix === 'pt' ? `pt-${String(++p).padStart(2, '0')}` : `rg-${String(++r).padStart(2, '0')}`)
  });
  const uf = (city: string) => (/goi[aâ]nia/i.test(city) ? 'GO' : '');
  for (const pt of result.points) pt.address.uf = uf(pt.address.city);
  // Fotos ilustrativas e observações em alguns pontos.
  const note: Record<string, string> = { 'Acesso principal': 'Poste do lado esquerdo do portão, a 3 m de altura.', 'Pavimento térreo': 'Na coluna da rampa, virada para a cancela.' };
  for (const pt of result.points) { pt.note = note[pt.name] ?? ''; pt.photoUrl = pt.name === 'Acesso principal' ? 'scene:0' : null; }
  const points: CameraPoint[] = result.points;
  const regions: Region[] = result.regions;
  const patched = cameras.map(c => ({ ...c, pointId: result.cameras[c.id]?.pointId ?? null, fineTune: result.cameras[c.id]?.fineTune ?? false }));
  return { points, regions, cameras: patched };
}

const hook = (h: Partial<CompanyWebhook> & Pick<CompanyWebhook, 'id' | 'companyId' | 'name' | 'events' | 'url'>): CompanyWebhook => ({
  active: true, pausedByFailure: false, filters: { pointIds: [], cameraIds: [], listIds: [], categories: [] }, method: 'POST', headers: [],
  format: 'nuvmi_v1', template: null, preset: null, secretEnd: 'k9Qz', imagesAsLinks: true, includeFaces: false, failures: 0,
  lastDeliveryAt: null, lastStatus: null, createdById: 'usr-01', createdByName: 'Carlos Mendes', createdAt: CREATED, updatedAt: CREATED, ...h
});

export const seedWebhooks: CompanyWebhook[] = [
  hook({
    id: 'wh-n8n-placa', companyId: 'emp-01', name: 'n8n da NUVMI · placas de lista', preset: 'n8n', events: ['lista.placa.detectada'],
    url: `${N8N_BASE}/placa-alerta`, secretEnd: 'a7Lq', lastDeliveryAt: at('2026-12-01', '13:42'), lastStatus: 200,
    filters: { pointIds: [], cameraIds: [], listIds: [], categories: ['theft'] }
  }),
  hook({
    id: 'wh-n8n-alarme', companyId: 'emp-01', name: 'n8n da NUVMI · alarmes', preset: 'n8n', events: ['regra.disparada', 'camera.offline', 'camera.online'],
    url: `${N8N_BASE}/alarme`, secretEnd: 'P2mx', lastDeliveryAt: at('2026-12-01', '15:20'), lastStatus: 200
  }),
  hook({
    id: 'wh-portaria', companyId: 'emp-01', name: 'Sistema da portaria (exemplo)', preset: 'generic', events: ['lista.placa.detectada', 'ocorrencia.confirmada'],
    url: 'https://portaria.aurora.exemplo.test/api/nuvmi', format: 'template',
    template: '{\n  "tipo": "{{evento}}",\n  "camera": "{{camera.nome}}",\n  "placa": "{{placa.texto}}",\n  "quando": "{{quando}}"\n}',
    headers: [{ name: 'Authorization', valueEnd: 'x81Z' }], secretEnd: 'Hh3v', failures: 3, lastDeliveryAt: at('2026-12-01', '14:52'), lastStatus: 503,
    createdById: 'usr-06', createdByName: 'Bruno Alves'
  }),
  hook({
    id: 'wh-erp', companyId: 'emp-02', name: 'ERP do Centro Empresarial (exemplo)', preset: 'generic', events: ['camera.offline', 'camera.online', 'corte.pronto'],
    url: 'https://erp.centro.exemplo.test/hooks/cftv', active: false, pausedByFailure: true, failures: 20, secretEnd: 'Mm0d',
    lastDeliveryAt: at('2026-11-30', '22:10'), lastStatus: null, createdById: 'usr-05', createdByName: 'Sofia Ribeiro'
  })
];

function delivery(id: string, webhookId: string, companyId: string, event: CompanyWebhook['events'][number], when: string, status: number | null, extra: Partial<HookDelivery> = {}): HookDelivery {
  const eventId = extra.eventId ?? `evt_${id}`;
  const body = nuvmiV1(event, eventId, when, sampleData(event, when), companyId);
  return {
    id, webhookId, companyId, eventId, event, at: when, attempt: 1, kind: 'event', status, ms: status ? 180 + (id.length * 37) % 400 : null,
    error: status == null ? 'Sem resposta em 10 s' : status >= 400 ? `HTTP ${status}` : null, body,
    response: status == null ? null : status < 300 ? '{"ok":true}' : '{"erro":"serviço indisponível"}', nextRetryAt: null,
    signature: `t=${Math.floor(Date.parse(when) / 1000)},v1=${'0'.repeat(8)}…`, ...extra
  };
}

export const seedHookDeliveries: HookDelivery[] = [
  delivery('hd-01', 'wh-n8n-placa', 'emp-01', 'lista.placa.detectada', at('2026-12-01', '13:42'), 200, { eventId: 'evt_wh01_1342' }),
  delivery('hd-02', 'wh-n8n-placa', 'emp-01', 'lista.placa.detectada', at('2026-11-30', '22:05'), 200),
  delivery('hd-03', 'wh-n8n-alarme', 'emp-01', 'regra.disparada', at('2026-12-01', '15:20'), 200),
  delivery('hd-04', 'wh-n8n-alarme', 'emp-01', 'camera.offline', at('2026-11-30', '09:41'), 200),
  delivery('hd-05', 'wh-portaria', 'emp-01', 'lista.placa.detectada', at('2026-12-01', '13:42'), 503, { eventId: 'evt_wh01_1342', attempt: 1 }),
  delivery('hd-06', 'wh-portaria', 'emp-01', 'lista.placa.detectada', at('2026-12-01', '13:43'), 503, { eventId: 'evt_wh01_1342', attempt: 2 }),
  delivery('hd-07', 'wh-portaria', 'emp-01', 'lista.placa.detectada', at('2026-12-01', '13:48'), null, { eventId: 'evt_wh01_1342', attempt: 3, nextRetryAt: at('2026-12-01', '14:18') }),
  delivery('hd-08', 'wh-portaria', 'emp-01', 'ocorrencia.confirmada', at('2026-12-01', '14:52'), 503, { nextRetryAt: at('2026-12-01', '14:53') }),
  delivery('hd-09', 'wh-erp', 'emp-02', 'camera.offline', at('2026-11-30', '22:10'), null, { attempt: 5 })
];

export const seedApiKeys: ApiKey[] = [
  {
    id: 'ak-01', companyId: 'emp-01', name: 'Portaria remota (exemplo)', prefix: 'nvm_live_4fQ2', end: 'u8Kc', scopes: ['cameras.read', 'events.read'],
    expiresAt: at('2027-02-28', '23:59'), lastUse: { at: at('2026-12-01', '15:31'), ip: '203.0.113.45' }, revokedAt: null,
    createdAt: at('2026-11-28', '10:05'), createdByName: 'Carlos Mendes'
  },
  {
    id: 'ak-02', companyId: 'emp-01', name: 'Teste antigo do integrador', prefix: 'nvm_live_Zx81', end: 'p0Aa', scopes: ['plates.read'],
    expiresAt: null, lastUse: { at: at('2026-11-10', '08:12'), ip: '198.51.100.23' }, revokedAt: at('2026-11-15', '17:40'),
    createdAt: at('2026-10-02', '14:00'), createdByName: 'Bruno Alves'
  },
  {
    id: 'ak-03', companyId: 'emp-02', name: 'Alarme de terceiros (exemplo)', prefix: 'nvm_live_Qm7T', end: '3sWd', scopes: ['events.create'],
    expiresAt: at('2026-12-20', '23:59'), lastUse: null, revokedAt: null, createdAt: at('2026-11-20', '16:30'), createdByName: 'Sofia Ribeiro'
  }
];

export const seedIntegrationNotices: IntegrationNotice[] = [
  {
    id: 'in-01', at: at('2026-11-30', '22:10'), companyId: 'emp-02', webhookId: 'wh-erp', recipients: ['usr-05'], readBy: [], emailed: true,
    text: 'O webhook "ERP do Centro Empresarial (exemplo)" falhou 20 vezes seguidas e foi pausado. Confira o endereço e ligue de novo.'
  }
];
