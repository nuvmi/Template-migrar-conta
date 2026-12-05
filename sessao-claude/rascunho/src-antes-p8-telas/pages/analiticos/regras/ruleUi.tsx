// Peças pequenas das telas de regras de alarme.
import type { Camera, Company, Group, Perimeter, Severity } from '../../../api/types';
import { Badge, Icon } from '../../../components/ui';
import { priorityLabels, ruleObjects, triggerOptions } from '../../../lib/alarmRules';

export const priorityTone: Record<Severity, string> = { critical: 'danger', warning: 'warning', info: 'info' };

export function PriorityBadge({ value }: { value: Severity }) {
  return <Badge tone={priorityTone[value] ?? 'neutral'}>{priorityLabels[value] ?? value}</Badge>;
}

export function RuleStateBadge({ rule }: { rule: Perimeter }) {
  return rule.active ? <Badge tone="success">Ativa</Badge> : <Badge tone="neutral">Pausada</Badge>;
}

export const triggerLabel = (rule: Perimeter) =>
  rule.kind === 'panic' ? 'Acionamento manual' : triggerOptions.find(t => t.value === rule.trigger)?.label ?? rule.trigger;

export const objectNames = (ids: string[]) => ids.map(id => ruleObjects.find(o => o.id === id)?.label ?? id);

export function objectsText(rule: Perimeter) {
  if (rule.kind === 'panic') return 'App, botão físico ou API';
  const names = objectNames(rule.objects);
  if (!names.length) return 'Nenhum objeto';
  const text = names.slice(0, 3).join(', ') + (names.length > 3 ? ` +${names.length - 3}` : '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Empresa da regra: a da câmera; no botão de pânico, a dos grupos ou do botão de ação escolhido. */
export function ruleCompanyId(rule: Perimeter, cameras: Camera[], groups: Group[]) {
  if (rule.companyId) return rule.companyId;
  if (rule.cameraId) return cameras.find(c => c.id === rule.cameraId)?.companyId ?? null;
  const byGroup = groups.find(g => rule.notify.groupIds.includes(g.id))?.companyId;
  if (byGroup) return byGroup;
  const byAction = cameras.find(c => c.actions?.some(a => a.id === rule.responses.actionId))?.companyId;
  return byAction ?? null;
}

export const companyName = (companies: Company[], id: string | null | undefined) => companies.find(c => c.id === id)?.name ?? '';

export function PanicScene() {
  return (
    <div className="rg-panic-scene">
      <span className="rg-panic-icon"><Icon name="alert" size={30} /></span>
      <strong>Botão de pânico</strong>
      <span>Sem câmera de detecção e sem desenho.</span>
      <ul>
        <li><Icon name="phone" size={15} />Aplicativo NUVMI</li>
        <li><Icon name="power" size={15} />Botão físico</li>
        <li><Icon name="link" size={15} />API</li>
      </ul>
    </div>
  );
}

const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const weekdayName = (d: number) => WEEK[d] ?? '';
export const weekdayInitials = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
export const weekdayLong = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
