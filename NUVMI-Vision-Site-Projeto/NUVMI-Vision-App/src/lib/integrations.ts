// Integrações (Passo 9): webhooks da empresa e chaves de API. Regras puras (servidor de demonstração e telas).
// Segurança: só https, nada de rede interna, assinatura HMAC-SHA256, segredo e chave aparecem uma vez só,
// imagens só por link temporário e dados de rosto só com a opção ligada (permissão integrations.faces).
import type { ApiScope, CompanyWebhook, HookEvent } from '../api/types';

export interface HookEventInfo { event: HookEvent; label: string; when: string; faces?: boolean; n8nPath: string }

export const hookEvents: HookEventInfo[] = [
  { event: 'lista.placa.detectada', label: 'Placa de lista apareceu', when: 'Uma placa de lista de alerta foi lida.', n8nPath: '/placa-alerta' },
  { event: 'lista.pessoa.detectada', label: 'Pessoa de lista apareceu', when: 'O reconhecimento facial achou alguém da lista (exige a opção de rosto).', faces: true, n8nPath: '/face-alerta' },
  { event: 'regra.disparada', label: 'Regra disparou', when: 'Uma regra de alarme disparou.', n8nPath: '/alarme' },
  { event: 'camera.offline', label: 'Câmera ficou sem sinal', when: 'A câmera parou de responder.', n8nPath: '/camera' },
  { event: 'camera.online', label: 'Câmera voltou', when: 'A câmera voltou a responder.', n8nPath: '/camera' },
  { event: 'ocorrencia.confirmada', label: 'Ocorrência confirmada', when: 'O operador confirmou a ocorrência.', n8nPath: '/ocorrencia' },
  { event: 'corte.pronto', label: 'Corte pronto', when: 'Terminou um corte ou timelapse.', n8nPath: '/corte' },
  { event: 'solicitacao.criada', label: 'Pedido de acesso', when: 'Chegou um pedido em Solicitações.', n8nPath: '/solicitacao' }
];
export const hookEventInfo = (e: HookEvent) => hookEvents.find(x => x.event === e)!;
export const hookEventLabel = (e: HookEvent) => hookEventInfo(e)?.label ?? e;

/** Endereço base do n8n da NUVMI (configurável; o padrão é fictício e nunca recebe nada na demonstração). */
export const N8N_BASE = ((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_N8N_BASE_URL || 'https://n8n.nuvmi.exemplo.test/webhook').replace(/\/$/, '');

export const hookPresets = {
  n8n: { label: 'n8n da NUVMI', description: 'Um caminho por evento: /placa-alerta, /face-alerta, /alarme…', url: (e: HookEvent) => `${N8N_BASE}${hookEventInfo(e).n8nPath}` },
  generic: { label: 'Genérico (JSON)', description: 'Padrão NUVMI (v1) para qualquer sistema que receba JSON.', url: () => '' }
} as const;

export const MAX_FAILURES = 20;
/** Novas tentativas depois de uma falha: 1 min, 5 min, 30 min e 2 h. */
export const RETRY_MINUTES = [1, 5, 30, 120];
export const DELIVERY_DAYS = 30;
export const TIMEOUT_SECONDS = 10;
export const IMAGE_LINK_HOURS = 24;

/** Próxima tentativa depois da tentativa `attempt` (1 = primeira) que falhou; null = acabou. */
export function nextRetry(attempt: number, at: string): string | null {
  const m = RETRY_MINUTES[attempt - 1];
  return m == null ? null : new Date(Date.parse(at) + m * 60_000).toISOString();
}

export const isSuccess = (status: number | null) => status != null && status >= 200 && status < 300;

/* ---------- Endereço ---------- */

function privateIpv4(host: string) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Problema do endereço do webhook (ou null): só https, nada de localhost ou rede interna. */
export function hookUrlProblem(url: string): string | null {
  const v = (url ?? '').trim();
  if (!v) return 'Informe o endereço que vai receber os avisos.';
  let u: URL;
  try { u = new URL(v); } catch { return 'Endereço inválido. Use o formato https://exemplo.com/caminho.'; }
  if (u.protocol !== 'https:') return 'Use https:// (o aviso leva dados da empresa e precisa ir protegido).';
  if (u.username || u.password) return 'Não coloque usuário e senha no endereço; use um cabeçalho.';
  const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80') || privateIpv4(host) || !host.includes('.'))
    return 'Endereços de rede interna (localhost, 10.x, 172.16 a 31.x, 192.168.x) não são aceitos.';
  return null;
}

/* ---------- Corpo ---------- */

/** Dados de exemplo de cada evento (o "Enviar exemplo" usa estes). Sem CPF; imagens por link temporário. */
export function sampleData(event: HookEvent, nowIso: string, includeFaces = false): Record<string, unknown> {
  const camera = { id: 'cam-01', nome: 'Portaria · Entrada', ponto: 'Acesso principal', empresa: 'Residencial Aurora', lat: -16.70712, lng: -49.26688, direcao: 70, sentido: 'entrando' };
  const image = { url: `https://midia.nuvmi.exemplo.test/t/exemplo.jpg?expira=${IMAGE_LINK_HOURS}h`, expiraEm: new Date(Date.parse(nowIso) + IMAGE_LINK_HOURS * 3_600_000).toISOString() };
  switch (event) {
    case 'lista.placa.detectada': return { camera, placa: { texto: 'ABC1D23', confianca: 97, veiculo: 'SUV cinza' }, lista: { id: 'wl-10', numero: 'LST-2026-0043', categoria: 'Furto ou roubo', prioridade: 'crítica' }, imagem: image };
    case 'lista.pessoa.detectada': return includeFaces
      ? { camera, pessoa: { referencia: 'PES-0007', nome: 'Pessoa desaparecida (exemplo)', semelhanca: 87 }, lista: { id: 'wl-05', categoria: 'Pessoa desaparecida' }, imagem: image }
      : { camera, pessoa: { referencia: 'PES-0007' }, lista: { id: 'wl-05', categoria: 'Pessoa desaparecida' }, aviso: 'Dados de rosto desligados neste webhook.' };
    case 'regra.disparada': return { camera, regra: { id: 'per-01', nome: 'Cerca da garagem', prioridade: 'crítica' }, objeto: 'pessoa', imagem: image };
    case 'camera.offline': return { camera, desde: nowIso, motivo: 'sem resposta' };
    case 'camera.online': return { camera, voltouEm: nowIso, foraDoArMinutos: 12 };
    case 'ocorrencia.confirmada': return { camera, ocorrencia: { id: 'evt-020', titulo: 'Lista · Furto ou roubo · ABC1D23', classificacao: 'confirmada', por: 'Ana Martins' } };
    case 'corte.pronto': return { camera, corte: { id: 'crt-01', nome: 'Andaram juntos · exemplo', duracaoSegundos: 120, link: image.url, expiraEm: image.expiraEm } };
    case 'solicitacao.criada': return { solicitacao: { id: 'req-01', tipo: 'câmera', quem: 'Polícia Militar (exemplo)', cameras: 2 } };
  }
}

/** Corpo "Padrão NUVMI (v1)": igual para todos os eventos, com versão. */
export function nuvmiV1(event: HookEvent, eventId: string, at: string, data: Record<string, unknown>, companyId: string) {
  return JSON.stringify({ versao: 'nuvmi.v1', evento: event, id: eventId, quando: at, empresaId: companyId, dados: data }, null, 2);
}

/** Variáveis que o modelo próprio aceita: {{camera.nome}}, {{placa.texto}}… (caminho dentro dos dados). */
export const templateVariables = ['evento', 'id', 'quando', 'camera.nome', 'camera.ponto', 'camera.empresa', 'camera.lat', 'camera.lng', 'placa.texto', 'placa.confianca', 'lista.categoria', 'lista.numero', 'regra.nome', 'ocorrencia.titulo', 'imagem.url'];

const valueAt = (obj: unknown, path: string): unknown => path.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), obj);

/**
 * Preenche o modelo próprio. Cada {{variável}} vira um valor JSON escapado: dentro de aspas só o texto escapado;
 * fora de aspas o valor JSON (texto entre aspas, número ou null). Assim o JSON nunca quebra por causa do dado.
 */
export function renderTemplate(template: string, context: Record<string, unknown>) {
  return template.replace(/("?)\{\{\s*([\w.]+)\s*\}\}("?)/g, (_m, q1: string, path: string, q2: string) => {
    const v = valueAt(context, path);
    if (q1 && q2) return JSON.stringify(v == null ? '' : String(v));
    const json = JSON.stringify(v ?? null);
    return `${q1}${json}${q2}`;
  });
}

const HTML = /<\s*\/?\s*[a-z][^>]*>/i;

/** Problema do modelo próprio (ou null): precisa virar JSON válido e não pode ter HTML. */
export function templateProblem(template: string | null | undefined): string | null {
  const t = (template ?? '').trim();
  if (!t) return 'Escreva o modelo ou use o Padrão NUVMI (v1).';
  if (HTML.test(t)) return 'O modelo não pode ter HTML (como <b>). Mande só os dados; quem recebe decide como mostrar.';
  const unknown = [...t.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map(m => m[1]).filter(v => !templateVariables.includes(v));
  if (unknown.length) return `Variável desconhecida: {{${unknown[0]}}}.`;
  const rendered = renderTemplate(t, { evento: 'lista.placa.detectada', id: 'evt_exemplo', quando: '2026-12-01T18:45:00.000Z', ...sampleData('lista.placa.detectada', '2026-12-01T18:45:00.000Z') });
  try { JSON.parse(rendered); } catch (e) { return `O modelo não vira um JSON válido: ${(e as Error).message.replace(/^JSON\.parse: /, '')}`; }
  return null;
}

export const DEFAULT_TEMPLATE = `{
  "evento": "{{evento}}",
  "camera": "{{camera.nome}}",
  "placa": "{{placa.texto}}",
  "lista": "{{lista.categoria}}",
  "imagem": "{{imagem.url}}"
}`;

/* ---------- Assinatura ---------- */

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

/** X-Nuvmi-Signature: t=<segundos>,v1=<HMAC-SHA256 de "t.corpo" com o segredo>. */
export async function signBody(secret: string, body: string, atIso: string) {
  const t = Math.floor(Date.parse(atIso) / 1000);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return `t=${t},v1=(calculada pelo servidor)`;
  const key = await subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${body}`));
  return `t=${t},v1=${hex(sig)}`;
}

/** Texto aleatório seguro (segredos e chaves). */
export function randomToken(length: number) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return [...bytes].map(b => alphabet[b % alphabet.length]).join('');
}

export const newHookSecret = () => `whsec_${randomToken(32)}`;
export const newApiKey = () => `nvm_live_${randomToken(32)}`;

/* ---------- Chaves de API ---------- */

export const apiScopes: Record<ApiScope, { label: string; help: string }> = {
  'cameras.read': { label: 'Ler câmeras', help: 'Lista de câmeras, pontos e estado.' },
  'events.read': { label: 'Ler ocorrências', help: 'Ocorrências e alertas, sem imagens dentro.' },
  'plates.read': { label: 'Ler leituras de placa', help: 'Passagens de placa das câmeras da empresa.' },
  'events.create': { label: 'Criar ocorrência', help: 'Outro sistema abre ocorrência no NUVMI (ex.: alarme de terceiros).' }
};
export const apiScopeKeys = Object.keys(apiScopes) as ApiScope[];
export const keyValidityOptions = [
  { value: '30', label: '30 dias' }, { value: '90', label: '90 dias' }, { value: '365', label: '1 ano' }, { value: 'never', label: 'Sem validade (não recomendado)' }
];

/** "nvm_live_ab12…9f3c". */
export const keyText = (k: { prefix: string; end: string }) => `${k.prefix}…${k.end}`;

export function keyStatus(k: { revokedAt: string | null; expiresAt: string | null }, nowIso: string): 'active' | 'expired' | 'revoked' {
  if (k.revokedAt) return 'revoked';
  if (k.expiresAt && Date.parse(k.expiresAt) <= Date.parse(nowIso)) return 'expired';
  return 'active';
}
export const keyStatusLabels = { active: 'Ativa', expired: 'Vencida', revoked: 'Revogada' } as const;

export function apiKeyProblem(d: { name: string; scopes: ApiScope[] }): [string, string] | null {
  if (d.name.trim().length < 3) return ['ak-name', 'Dê um nome que diga quem usa a chave (ex.: Portaria remota).'];
  if (!d.scopes.length) return ['ak-scopes', 'Escolha pelo menos o que a chave pode fazer.'];
  return null;
}

/* ---------- Webhook ---------- */

export function hookStatus(h: Pick<CompanyWebhook, 'active' | 'pausedByFailure' | 'failures' | 'lastStatus'>): 'on' | 'error' | 'paused' | 'off' {
  if (h.pausedByFailure) return 'paused';
  if (!h.active) return 'off';
  if (h.failures > 0 || (h.lastStatus != null && !isSuccess(h.lastStatus))) return 'error';
  return 'on';
}
export const hookStatusLabels = { on: 'Ligado', error: 'Com erro', paused: 'Pausado por falhas', off: 'Desligado' } as const;

export interface HookDraft {
  name: string; events: HookEvent[]; url: string; method: 'POST' | 'PUT'; format: 'nuvmi_v1' | 'template'; template: string;
  includeFaces: boolean; headers: Array<{ name: string; value: string; keep?: boolean }>;
}

/** Problema do webhook ([idDoCampo, mensagem]) ou null. Ids: wh-name, wh-events, wh-url, wh-template, wh-headers, wh-faces. */
export function hookProblem(d: HookDraft, canFaces: boolean): [string, string] | null {
  if (d.name.trim().length < 3) return ['wh-name', 'Dê um nome ao webhook (ex.: n8n · alertas de placa).'];
  if (!d.events.length) return ['wh-events', 'Escolha pelo menos um evento.'];
  const url = hookUrlProblem(d.url);
  if (url) return ['wh-url', url];
  if (d.format === 'template') { const t = templateProblem(d.template); if (t) return ['wh-template', t]; }
  for (const h of d.headers) {
    if (!h.name.trim()) continue;
    if (!/^[A-Za-z0-9-]{1,64}$/.test(h.name.trim())) return ['wh-headers', `Nome de cabeçalho inválido: ${h.name}.`];
    if (/^(host|content-length|x-nuvmi-signature|x-nuvmi-event-id)$/i.test(h.name.trim())) return ['wh-headers', `O cabeçalho ${h.name} é preenchido pelo NUVMI.`];
    if (!h.keep && !h.value.trim()) return ['wh-headers', `Informe o valor do cabeçalho ${h.name}.`];
  }
  if (d.includeFaces && !canFaces) return ['wh-faces', 'Só quem tem a permissão "Enviar dados de rosto" pode ligar esta opção.'];
  return null;
}
