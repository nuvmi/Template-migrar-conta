// Rótulos e ícones de eventos usados por várias telas.
import type { IconName } from '../../components/ui';
import type { EventStatus, EventType } from '../../api/types';

const KIND_ICON: Record<string, IconName> = { person: 'users', face: 'face', plate: 'plate', vehicle: 'plate', object: 'box', loss: 'shield' };

export const eventIcon = (type: EventType | string): IconName => KIND_ICON[type] || 'box';

export const eventStatusLabel = (status: EventStatus | string) =>
  status === 'new' ? 'Novo evento' : status === 'reviewing' ? 'Em análise' : 'Registrado';
