// Regras de alarme (Passo 3): o que dispara, quando vale, a frase "Dispara quando…", validação,
// estatística de falso positivo e o envio à central. Funções puras, usadas pelas telas e pelo mock.
import type { AlertChannel, CentralDispatch, EventClassification, MonitoringCentral, Perimeter, RuleShape, RuleTrigger, Severity, TimeWindow, VmsEvent, Zone } from '../api/types';

export const ruleObjects: Array<{ id: string; label: string; plural: string; group: 'pessoas' | 'veiculos' | 'objetos'; feminine?: boolean }> = [
  { id: 'person', label: 'pessoa', plural: 'pessoas', group: 'pessoas', feminine: true },
  { id: 'person-fallen', label: 'pessoa caída', plural: 'pessoas caídas', group: 'pessoas', feminine: true },
  { id: 'car', label: 'carro', plural: 'carros', group: 'veiculos' },
  { id: 'motorcycle', label: 'moto', plural: 'motos', group: 'veiculos', feminine: true },
  { id: 'bicycle', label: 'bicicleta', plural: 'bicicletas', group: 'veiculos', feminine: true },
  { id: 'truck', label: 'caminhão', plural: 'caminhões', group: 'veiculos' },
  { id: 'bus', label: 'ônibus', plural: 'ônibus', group: 'veiculos' },
  { id: 'backpack', label: 'mochila', plural: 'mochilas', group: 'objetos', feminine: true },
  { id: 'suitcase', label: 'mala', plural: 'malas', group: 'objetos', feminine: true },
  { id: 'helmet', label: 'capacete', plural: 'capacetes', group: 'objetos' },
  { id: 'dog', label: 'cachorro', plural: 'cachorros', group: 'objetos' },
  { id: 'cart', label: 'carrinho de compras', plural: 'carrinhos de compras', group: 'objetos' },
  { id: 'object', label: 'objeto deixado', plural: 'objetos deixados', group: 'objetos' }
];
const objectLabel = (id: string) => ruleObjects.find(o => o.id === id)?.label ?? id;

export const triggerOptions: Array<{ value: RuleTrigger; label: string; help: string }> = [
  { value: 'enter', label: 'Entrar na área', help: 'Dispara quando algo entra no desenho.' },
  { value: 'leave', label: 'Sair da área', help: 'Dispara quando algo sai do desenho.' },
  { value: 'dwell', label: 'Ficar na área', help: 'Dispara quando algo fica mais que o tempo escolhido.' },
  { value: 'cross', label: 'Cruzar a linha', help: 'Use com a linha de passagem e o sentido.' },
  { value: 'count', label: 'Só contar', help: 'Não gera alerta: alimenta os relatórios de fluxo.' }
];

export const channelLabels: Record<AlertChannel, string> = {
  screen: 'Tela e som', sound: 'Som', push: 'Celular', email: 'E-mail', whatsapp: 'WhatsApp', telegram: 'Telegram', central: 'Central de monitoramento'
};

export const priorityLabels: Record<Severity, string> = { critical: 'Crítica', warning: 'Atenção', info: 'Informativa' };

export const falseReasons = ['Sombra', 'Animal', 'Chuva ou vento', 'Reflexo ou farol', 'Outro'];

export const classificationLabels: Record<EventClassification, string> = { confirmed: 'Confirmado', false_positive: 'Falso positivo', test: 'Teste' };

export const centralKinds: Array<{ value: MonitoringCentral['kind']; label: string; defaultPort: number | null }> = [
  { value: 'sigma', label: 'Sigma', defaultPort: 9000 },
  { value: 'sigmaweb', label: 'SigmaWeb', defaultPort: 443 },
  { value: 'moni', label: 'Moni', defaultPort: 443 },
  { value: 'vigisoft', label: 'Vigisoft', defaultPort: 7700 },
  { value: 'contactid', label: 'Outro (Contact ID)', defaultPort: 9100 }
];

export const dispatchLabels: Record<CentralDispatch['status'], { label: string; tone: 'neutral' | 'info' | 'success' | 'danger' | 'warning' }> = {
  waiting: { label: 'Aguardando confirmação', tone: 'warning' },
  sent: { label: 'Enviado à central', tone: 'info' },
  received: { label: 'Recebido pela central', tone: 'success' },
  failed: { label: 'Falhou', tone: 'danger' },
  cancelled: { label: 'Não enviado', tone: 'neutral' }
};

const DAY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const mins = (hhmm: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };

/** Janela atravessa a meia-noite (início maior que o fim). */
export const crossesMidnight = (w: TimeWindow) => mins(w.from) > mins(w.to);

/** "Todos os dias", "seg a sex", "sáb e dom", "seg, qua e sex". */
export function daysLabel(days: number[]) {
  const d = [...new Set(days)].sort();
  if (d.length === 7 || d.length === 0) return 'Todos os dias';
  if (d.join() === '1,2,3,4,5') return 'Seg a sex';
  if (d.join() === '0,6') return 'Sáb e dom';
  const names = d.map(x => DAY[x]);
  const text = names.length > 1 ? names.slice(0, -1).join(', ') + ' e ' + names[names.length - 1] : names[0];
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Todos os dias · 20:00 → 06:00 (atravessa a meia-noite)". */
export function windowLabel(w: TimeWindow) {
  if (w.from === '00:00' && (w.to === '23:59' || w.to === '24:00')) return `${daysLabel(w.days)} · dia inteiro`;
  return `${daysLabel(w.days)} · ${w.from} → ${w.to}${crossesMidnight(w) ? ' (atravessa a meia-noite)' : ''}`;
}

export function scheduleSummary(windows: TimeWindow[], outsideBusinessHours = false) {
  const parts = windows.map(windowLabel);
  if (outsideBusinessHours) parts.push('Fora do horário comercial');
  return parts.length ? parts.join(' + ') : 'Sempre';
}

/**
 * A janela vale neste momento? `weekday` 0 = domingo; `hhmm` do momento.
 * Atravessando a meia-noite, a parte depois da meia-noite pertence ao dia em que a janela começou.
 */
export function windowActive(w: TimeWindow, weekday: number, hhmm: string) {
  const now = mins(hhmm), from = mins(w.from), to = mins(w.to);
  const all = w.days.length === 0;
  const on = (day: number) => all || w.days.includes(day);
  if (from === to) return on(weekday);
  if (from < to) return on(weekday) && now >= from && now < to;
  // atravessa a meia-noite
  if (now >= from) return on(weekday);
  if (now < to) return on((weekday + 6) % 7);
  return false;
}

export function ruleActiveAt(rule: Pick<Perimeter, 'active' | 'windows' | 'outsideBusinessHours'>, weekday: number, hhmm: string, businessHours: TimeWindow[] = []) {
  if (!rule.active) return false;
  const inWindows = rule.windows.some(w => windowActive(w, weekday, hhmm));
  const outsideBusiness = rule.outsideBusinessHours && !businessHours.some(w => windowActive(w, weekday, hhmm));
  if (!rule.windows.length && !rule.outsideBusinessHours) return true;
  return inWindows || outsideBusiness;
}

function list(words: string[], joiner = 'ou') {
  if (words.length <= 1) return words[0] ?? '';
  return words.slice(0, -1).join(', ') + ` ${joiner} ` + words[words.length - 1];
}

/** Frase em português que explica a regra: "Dispara quando pelo menos uma pessoa ou moto entrar na área…". */
export function ruleSentence(rule: Pick<Perimeter, 'kind' | 'objects' | 'trigger' | 'dwellSeconds' | 'shape' | 'minConfidence'>) {
  if (rule.kind === 'panic') return 'Dispara quando alguém aperta o botão de pânico (aplicativo, botão físico ou API). Sempre crítica.';
  const fem = ruleObjects.find(o => o.id === rule.objects[0])?.feminine;
  const what = rule.objects.length ? `pelo menos ${fem ? 'uma' : 'um'} ${list(rule.objects.map(objectLabel))}` : 'qualquer objeto';
  const line = rule.shape?.kind === 'line';
  const direction = rule.shape?.kind === 'line' ? { ab: ' no sentido A → B', ba: ' no sentido B → A', both: ' em qualquer sentido' }[rule.shape.direction] : '';
  const confidence = rule.minConfidence ? ` (confiança de ${rule.minConfidence}% ou mais)` : '';
  switch (rule.trigger) {
    case 'enter': return `Dispara quando ${what} entrar na área${confidence}.`;
    case 'leave': return `Dispara quando ${what} sair da área${confidence}.`;
    case 'dwell': return `Dispara quando ${what} ficar na área por mais de ${rule.dwellSeconds} s${confidence}.`;
    case 'cross': return `Dispara quando ${what} cruzar a linha${direction}${confidence}.`;
    case 'count': return `Não dispara alerta: conta ${rule.objects.length ? list(rule.objects.map(o => ruleObjects.find(x => x.id === o)?.plural ?? o), 'e') : 'objetos'} que ${line ? `cruzam a linha${direction}` : 'entram na área'}, para os relatórios de fluxo.`;
  }
}

const area = (pts: Array<[number, number]>) => Math.abs(pts.reduce((s, [x, y], i) => { const [nx, ny] = pts[(i + 1) % pts.length]; return s + x * ny - nx * y; }, 0) / 2);

export function shapeProblem(shape: RuleShape | null, trigger: RuleTrigger) {
  if (!shape) return 'Desenhe a área ou a linha sobre a imagem.';
  if (shape.kind === 'polygon') {
    if (shape.points.length < 3) return 'A área precisa de pelo menos 3 pontos.';
    if (shape.points.some(([x, y]) => x < 0 || x > 1 || y < 0 || y > 1)) return 'Os pontos precisam ficar dentro da imagem.';
    if (area(shape.points) < 0.002) return 'A área está pequena demais.';
    if (trigger === 'cross') return 'Para "cruzar a linha", desenhe uma linha de passagem.';
  } else {
    const [ax, ay] = shape.a, [bx, by] = shape.b;
    if (Math.hypot(ax - bx, ay - by) < 0.03) return 'A linha está curta demais.';
    if (trigger === 'enter' || trigger === 'leave' || trigger === 'dwell') return 'Com a linha de passagem, use "cruzar a linha" ou "só contar".';
  }
  return null;
}

/** Problemas da regra (vazio = pode salvar). */
export function ruleProblems(rule: Perimeter) {
  const out: string[] = [];
  if (!rule.name.trim()) out.push('Dê um nome à regra.');
  if (rule.kind === 'detection') {
    if (!rule.cameraId) out.push('Escolha a câmera.');
    const s = shapeProblem(rule.shape, rule.trigger);
    if (s) out.push(s);
    if (!rule.objects.length) out.push('Escolha pelo menos um objeto.');
    if (rule.trigger === 'dwell' && !(rule.dwellSeconds >= 1)) out.push('Informe por quantos segundos.');
    if (rule.sensitivity < 1 || rule.sensitivity > 5) out.push('A sensibilidade vai de 1 a 5.');
    if (rule.minConfidence < 0 || rule.minConfidence > 100) out.push('A confiança mínima vai de 0 a 100%.');
  }
  rule.windows.forEach((w, i) => {
    if (Number.isNaN(mins(w.from)) || Number.isNaN(mins(w.to))) out.push(`Horário ${i + 1}: informe início e fim.`);
    else if (w.from === w.to) out.push(`Horário ${i + 1}: início e fim iguais. Para o dia inteiro, use 00:00 → 23:59.`);
    if (!w.days.length) out.push(`Horário ${i + 1}: escolha pelo menos um dia.`);
  });
  if (rule.trigger !== 'count' && rule.responses.alert && !rule.notify.groupIds.length && !rule.notify.userIds.length) out.push('Escolha quem é avisado (grupo ou usuário).');
  if (rule.responses.central && !rule.responses.central.zone.trim()) out.push('Informe a zona da central de monitoramento.');
  return out;
}

/** Disparos e falsos positivos de uma regra nos últimos `days` dias, até `today` (AAAA-MM-DD). */
export function ruleStats(events: VmsEvent[], ruleId: string, today: string, days = 7) {
  const from = new Date(today + 'T12:00:00Z'); from.setUTCDate(from.getUTCDate() - (days - 1));
  const start = from.toISOString().slice(0, 10);
  const mine = events.filter(e => e.perimeterId === ruleId && e.date >= start && e.date <= today);
  const falsePositives = mine.filter(e => e.classification === 'false_positive').length;
  const classified = mine.filter(e => e.classification).length;
  return { fired: mine.length, falsePositives, rate: classified ? Math.round((100 * falsePositives) / classified) : 0 };
}

/** Converte a regra para os campos antigos (para telas e integrações que ainda os leem). */
export function legacyFields(rule: Perimeter): Pick<Perimeter, 'mode' | 'schedule' | 'type' | 'zone'> {
  const veh = ['car', 'motorcycle', 'bicycle', 'truck', 'bus'];
  const type = rule.objects.some(o => o.startsWith('person')) ? 'person' : rule.objects.some(o => veh.includes(o)) ? 'vehicle' : 'object';
  let zone: Zone | null = null;
  if (rule.shape?.kind === 'polygon' && rule.shape.points.length) {
    const xs = rule.shape.points.map(p => p[0] * 100), ys = rule.shape.points.map(p => p[1] * 100);
    const left = Math.min(...xs), top = Math.min(...ys);
    zone = { left: Math.round(left), top: Math.round(top), width: Math.round(Math.max(...xs) - left), height: Math.round(Math.max(...ys) - top) };
  }
  return { mode: rule.responses.alert ? 'alarm' : 'record', schedule: scheduleSummary(rule.windows, rule.outsideBusinessHours), type, zone };
}

/** Estado inicial do envio à central quando a ocorrência é criada. */
export function dispatchOnCreate(centralId: string, onlyAfterConfirm: boolean, atIso: string): CentralDispatch {
  return onlyAfterConfirm
    ? { centralId, status: 'waiting', history: [{ at: atIso, status: 'waiting', text: 'Aguardando o operador confirmar.' }] }
    : { centralId, status: 'sent', history: [{ at: atIso, status: 'sent', text: 'Enviado à central.' }] };
}

/** Depois da classificação: confirmado envia (se aguardava); falso positivo cancela o que ainda não foi. */
export function dispatchOnClassify(d: CentralDispatch, classification: EventClassification, atIso: string): CentralDispatch {
  if (d.status !== 'waiting') return d;
  if (classification === 'confirmed') return { ...d, status: 'sent', history: [...d.history, { at: atIso, status: 'sent', text: 'Confirmado pelo operador e enviado à central.' }] };
  return { ...d, status: 'cancelled', history: [...d.history, { at: atIso, status: 'cancelled', text: classification === 'test' ? 'Marcado como teste: não enviado.' : 'Falso positivo: não enviado.' }] };
}

/** Regra nova (formulário). */
export function blankRule(cameraId = '', companyId: string | null = null): Perimeter {
  const rule: Perimeter = {
    id: '', name: '', cameraId, companyId, active: true, kind: 'detection', priority: 'warning',
    shape: null, objects: ['person'], trigger: 'enter', dwellSeconds: 5, sensitivity: 3, minConfidence: 70,
    windows: [], outsideBusinessHours: false,
    notify: { groupIds: [], userIds: [], channels: ['screen', 'push'] },
    responses: { alert: true, markRecording: true, autoClip: false, actionId: null, central: null },
    mode: 'alarm', schedule: 'Sempre', type: 'person', zone: null
  };
  return rule;
}
