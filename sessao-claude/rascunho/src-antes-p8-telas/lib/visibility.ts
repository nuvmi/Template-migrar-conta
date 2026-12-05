// Quais câmeras cada pessoa vê. Usada pelas telas (hook useVisibleCameras), pelos dados de exemplo e pelos testes.
// O servidor real deve aplicar a mesma regra ao responder; aqui ela também esconde o que não é da pessoa.
//
// Regra:
// - equipe NUVMI vê tudo;
// - equipe do parceiro vê as empresas da carteira (revenda) e as que atende (integrador);
// - gerente ou administrador da empresa vê todas as câmeras da empresa;
// - os demais veem as câmeras da própria empresa, menos as de grupos privados de que não são membros;
// - quem tem unidade definida (User.unitId) vê só as câmeras dessa unidade.
import type { Camera, Company, Group, User } from '../api/types';

export type UserLike = Pick<User, 'id' | 'tier' | 'role' | 'companyId' | 'resellerId'> & { unitId?: string | null };
export type CameraLike = Pick<Camera, 'id' | 'companyId'> & { unitId?: string | null };
export type CompanyLike = Pick<Company, 'id' | 'resellerId' | 'integratorId'>;
export type GroupLike = Pick<Group, 'id' | 'companyId' | 'visibility' | 'userIds' | 'cameraIds'>;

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

/** Câmeras que a pessoa vê: grupos privados e, se houver, a unidade dela. */
export function scopeCameras<C extends CameraLike>(user: UserLike, cameras: C[], groups: GroupLike[], companies: CompanyLike[] = []): C[] {
  const byGroups = camerasVisibleTo(user, cameras, groups, companies);
  if (!user.unitId || seesWholeCompany(user, user.companyId, companies)) return byGroups;
  return byGroups.filter(c => !c.unitId || c.unitId === user.unitId);
}
