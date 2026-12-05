// Estado compartilhado pelas etapas do cadastro de câmera (um rascunho só para as 8 etapas).
import type { Camera, CameraConnection, CameraPoint, Company, Group, Plan, Region } from '../../../api/types';
import type { CameraDraft, PlanImpact, StepKey, StepProblem } from '../../../lib/cameraSetup';

/**
 * O que foi DIGITADO agora (nunca vem do servidor e nunca vai para o registro da câmera).
 * Valores dos cabeçalhos: { [idDoBotão]: [valor do 1º cabeçalho, do 2º…] }, na mesma ordem de `headerNames`.
 */
export interface LocalSecrets {
  password: string;
  verificationCode: string;
  headerValues: Record<string, string[]>;
}

export const emptySecrets = (): LocalSecrets => ({ password: '', verificationCode: '', headerValues: {} });

export interface WizardModel {
  draft: CameraDraft;
  update: (patch: Partial<CameraDraft>) => void;
  updateConnection: (patch: Partial<Record<string, unknown>>) => void;
  setConnection: (connection: CameraConnection) => void;
  secrets: LocalSecrets;
  setSecrets: (fn: (s: LocalSecrets) => LocalSecrets) => void;
  /** Mensagem do problema do campo (só depois que a etapa foi visitada). */
  error: (field: string) => string | undefined;
  problems: Record<StepKey, StepProblem[]>;
  goTo: (step: StepKey, field?: string) => void;
  companies: Company[];
  company: Company | null;
  lockedCompany: boolean;
  plan: Plan | null;
  impact: PlanImpact;
  groups: Group[];
  selectedGroups: string[];
  toggleGroup: (groupId: string) => void;
  agreements: string[];
  canPublic: boolean;
  /** Câmera já existe no servidor (há senha/código guardados). */
  existingId: string | null;
  /** Ids de botões que já existiam (os valores dos cabeçalhos estão guardados no servidor). */
  storedActions: Record<string, string[]>;
  /** Pontos e regiões que a pessoa vê (etapa Localização) e as câmeras da empresa escolhida. */
  points: CameraPoint[];
  regions: Region[];
  companyCameras: Camera[];
}

/** Props de campo: id para pular até ele, marca de inválido e a mensagem. */
export function fieldProps(m: WizardModel, field: string) {
  const message = m.error(field);
  return { id: `cw-${field}`, 'aria-invalid': message ? true : undefined, message };
}
