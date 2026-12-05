// Regras puras dos grupos (sem React). Usadas pelas telas de Grupos e testadas em groups.test.ts.
//
// Regra de visibilidade das câmeras:
// - câmera que não está em nenhum grupo privado: todos os usuários da empresa veem (respeitando as permissões de cada um);
// - câmera em grupo privado: só os membros desse grupo veem (se estiver em vários, basta ser membro de um);
// - gerente/administrador da empresa, equipe do parceiro (revenda ou integrador da empresa) e equipe NUVMI veem tudo da empresa;
// - grupo público só organiza e avisa (alertas): não restringe nada.
import type { Camera, Company, Group, User } from '../../../api/types';
import { normalize } from '../../../lib/core';

export type UserLike = Pick<User, 'id' | 'tier' | 'role' | 'companyId' | 'resellerId'>;
export type CameraLike = Pick<Camera, 'id' | 'companyId'>;
export type CompanyLike = Pick<Company, 'id' | 'resellerId' | 'integratorId'>;
export type GroupLike = Pick<Group, 'id' | 'companyId' | 'visibility' | 'userIds' | 'cameraIds'>;

export const NAME_MAX = 80;
export const DESCRIPTION_MAX = 300;

/** Tiers que podem coordenar um grupo. */
export const COORDINATOR_TIERS = ['coordenador', 'gerente'] as const;

export const visibilityLabels: Record<Group['visibility'], { label: string; tone: string; icon: string; help: string }> = {
  private: {
    label: 'Privado', tone: 'warning', icon: 'lock',
    help: 'Só os membros veem as câmeras do grupo. Gerentes e administradores da empresa, a equipe do parceiro e a equipe NUVMI continuam vendo tudo.'
  },
  public: {
    label: 'Público', tone: 'info', icon: 'eye',
    help: 'Só organiza e avisa: as câmeras continuam visíveis para todos os usuários da empresa, conforme as permissões de cada um.'
  }
};

/** Usuário que vê todas as câmeras de uma empresa, sem depender de grupos. */
export function seesWholeCompany(user: UserLike, companyId: string | null | undefined, companies: CompanyLike[] = []): boolean {
  if (user.tier === 'plataforma') return true;
  if (!companyId) return false;
  if (user.tier === 'revenda') {
    const company = companies.find(c => c.id === companyId);
    return !!company && !!user.resellerId && (company.resellerId === user.resellerId || company.integratorId === user.resellerId);
  }
  return user.companyId === companyId && (user.tier === 'gerente' || user.role === 'admin');
}

/** Câmeras que o usuário vê pela regra dos grupos (permissões e unidade são conferidas à parte). */
export function camerasVisibleTo<C extends CameraLike>(user: UserLike, cameras: C[], groups: GroupLike[], companies: CompanyLike[] = []): C[] {
  return cameras.filter(camera => {
    if (seesWholeCompany(user, camera.companyId, companies)) return true;
    if (!camera.companyId || user.companyId !== camera.companyId) return false;
    const privateGroups = groups.filter(g => g.visibility === 'private' && g.companyId === camera.companyId && g.cameraIds.includes(camera.id));
    return !privateGroups.length || privateGroups.some(g => g.userIds.includes(user.id));
  });
}

/** Câmeras que estão em pelo menos um grupo privado. */
export function privateCameraIds(groups: GroupLike[]): Set<string> {
  return new Set(groups.filter(g => g.visibility === 'private').flatMap(g => g.cameraIds));
}

export const groupsOfUser = <G extends GroupLike>(userId: string, groups: G[]): G[] => groups.filter(g => g.userIds.includes(userId));
export const groupsOfCamera = <G extends GroupLike>(cameraId: string, groups: G[]): G[] => groups.filter(g => g.cameraIds.includes(cameraId));

/** Usuários que podem ser coordenadores na empresa (coordenador ou gerente). */
export function coordinatorCandidates<U extends UserLike>(companyId: string, users: U[]): U[] {
  return users.filter(u => !!companyId && u.companyId === companyId && (COORDINATOR_TIERS as readonly string[]).includes(u.tier));
}

/** Empresas que a pessoa pode administrar: NUVMI vê todas; parceiro, as suas; o restante, a própria. */
export function companiesInScope<C extends CompanyLike>(user: UserLike | null | undefined, companies: C[]): C[] {
  if (!user || user.tier === 'plataforma') return companies;
  if (user.tier === 'revenda') return companies.filter(c => !!user.resellerId && (c.resellerId === user.resellerId || c.integratorId === user.resellerId));
  return companies.filter(c => c.id === user.companyId);
}

export interface GroupDraft {
  id?: string;
  companyId: string;
  name: string;
  visibility: Group['visibility'];
  coordinatorId: string | null;
  userIds: string[];
  cameraIds: string[];
  description?: string;
}

export type GroupField = 'companyId' | 'name' | 'description' | 'coordinatorId' | 'userIds' | 'cameraIds';
export interface GroupProblem { field: GroupField; message: string }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Primeiro problema do grupo (ou null). `field` indica o campo que deve receber o foco. */
export function groupProblem(draft: GroupDraft, groups: Array<Pick<Group, 'id' | 'companyId' | 'name'>>, users: UserLike[], cameras: CameraLike[]): GroupProblem | null {
  if (!draft.companyId) return { field: 'companyId', message: 'Escolha a empresa do grupo.' };
  const name = draft.name.trim();
  if (!name) return { field: 'name', message: 'Preencha o nome do grupo.' };
  if (name.length > NAME_MAX) return { field: 'name', message: `O nome pode ter até ${NAME_MAX} caracteres.` };
  if (groups.some(g => g.id !== draft.id && g.companyId === draft.companyId && normalize(g.name) === normalize(name))) {
    return { field: 'name', message: 'Já existe um grupo com este nome nesta empresa.' };
  }
  if ((draft.description ?? '').trim().length > DESCRIPTION_MAX) return { field: 'description', message: `A descrição pode ter até ${DESCRIPTION_MAX} caracteres.` };
  if (draft.visibility !== 'private' && draft.visibility !== 'public') return { field: 'name', message: 'Escolha se o grupo é privado ou público.' };
  if (draft.coordinatorId) {
    const coordinator = users.find(u => u.id === draft.coordinatorId);
    if (!coordinator || coordinator.companyId !== draft.companyId) return { field: 'coordinatorId', message: 'O coordenador precisa ser um usuário desta empresa.' };
    if (!(COORDINATOR_TIERS as readonly string[]).includes(coordinator.tier)) return { field: 'coordinatorId', message: 'O coordenador precisa ser um coordenador ou gerente da empresa.' };
  }
  const outsiders = draft.userIds.filter(id => users.find(u => u.id === id)?.companyId !== draft.companyId);
  if (outsiders.length) return { field: 'userIds', message: `${plural(outsiders.length, 'membro não é', 'membros não são')} desta empresa. Remova antes de salvar.` };
  const foreign = draft.cameraIds.filter(id => cameras.find(c => c.id === id)?.companyId !== draft.companyId);
  if (foreign.length) return { field: 'cameraIds', message: `${plural(foreign.length, 'câmera não é', 'câmeras não são')} desta empresa. Remova antes de salvar.` };
  return null;
}

/** Resumo do efeito do grupo, mostrado antes de salvar. */
export function groupImpact(draft: Pick<GroupDraft, 'id' | 'companyId' | 'visibility' | 'userIds' | 'cameraIds'>, users: UserLike[], groups: GroupLike[], companies: CompanyLike[] = []) {
  const companyUsers = users.filter(u => u.companyId === draft.companyId);
  const members = new Set(draft.userIds);
  const wholeCompany = companyUsers.filter(u => seesWholeCompany(u, draft.companyId, companies)).length;
  if (draft.visibility !== 'private') return { private: false, members: members.size, cameras: draft.cameraIds.length, wholeCompany, losing: 0 };
  // Usuários da empresa que deixam de ver alguma câmera do grupo por não serem membros (com os outros grupos já salvos).
  const others = groups.filter(g => g.id !== draft.id);
  const next = [...others, { id: draft.id ?? '__novo__', companyId: draft.companyId, visibility: 'private' as const, userIds: draft.userIds, cameraIds: draft.cameraIds }];
  const cameras = draft.cameraIds.map(id => ({ id, companyId: draft.companyId }));
  const losing = companyUsers.filter(u => !members.has(u.id) && camerasVisibleTo(u, cameras, next, companies).length < cameras.length).length;
  return { private: true, members: members.size, cameras: draft.cameraIds.length, wholeCompany, losing };
}
