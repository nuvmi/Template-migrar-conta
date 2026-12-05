import { describe, expect, it } from 'vitest';
import { seedCollections } from '../../../api/seed';
import type { Group } from '../../../api/types';
import {
  camerasVisibleTo, companiesInScope, coordinatorCandidates, groupImpact, groupProblem, groupsOfCamera, groupsOfUser,
  privateCameraIds, seesWholeCompany, type GroupDraft
} from './rules';

const { users, cameras, groups, companies } = seedCollections;
const user = (id: string) => users.find(u => u.id === id)!;
const ids = (list: Array<{ id: string }>) => list.map(x => x.id).sort();
const camerasOf = (companyId: string) => cameras.filter(c => c.companyId === companyId);

describe('camerasVisibleTo', () => {
  it('equipe NUVMI vê todas as câmeras', () => {
    expect(camerasVisibleTo(user('usr-01'), cameras, groups, companies)).toHaveLength(cameras.length);
  });

  it('equipe do parceiro vê tudo das empresas do parceiro e nada das outras', () => {
    const seen = camerasVisibleTo(user('usr-07'), cameras, groups, companies); // rev-01: emp-01 e emp-02
    const expected = cameras.filter(c => companies.find(x => x.id === c.companyId && (x.resellerId === 'rev-01' || x.integratorId === 'rev-01')));
    expect(ids(seen)).toEqual(ids(expected));
    expect(seen.some(c => c.companyId === 'emp-03')).toBe(companies.find(c => c.id === 'emp-03')!.integratorId === 'rev-01');
  });

  it('gerente vê todas as câmeras da própria empresa, mesmo as de grupo privado', () => {
    const seen = camerasVisibleTo(user('usr-05'), cameras, groups, companies); // gerente emp-02
    expect(ids(seen)).toEqual(ids(camerasOf('emp-02')));
  });

  it('membro de grupo privado vê as câmeras do grupo e as que não estão em grupo privado', () => {
    // usr-02 (operador, emp-01) é membro de grp-01.
    expect(ids(camerasVisibleTo(user('usr-02'), cameras, groups, companies))).toEqual(ids(camerasOf('emp-01')));
  });

  it('quem não é membro deixa de ver as câmeras de grupo privado', () => {
    const outsider = { ...user('usr-02'), id: 'usr-x' };
    const seen = ids(camerasVisibleTo(outsider, cameras, groups, companies));
    expect(seen).not.toContain('cam-01');
    expect(seen).not.toContain('cam-05');
    // cam-12 está só no grupo público grp-02: continua visível.
    expect(seen).toContain('cam-12');
    expect(seen).toEqual(['cam-12']);
  });

  it('grupo público não restringe', () => {
    const allPublic = groups.map(g => ({ ...g, visibility: 'public' as const }));
    const outsider = { ...user('usr-02'), id: 'usr-x' };
    expect(ids(camerasVisibleTo(outsider, cameras, allPublic, companies))).toEqual(ids(camerasOf('emp-01')));
  });

  it('usuário de uma empresa não vê câmeras de outra', () => {
    const seen = camerasVisibleTo(user('usr-03'), cameras, groups, companies);
    expect(seen.every(c => c.companyId === 'emp-02')).toBe(true);
  });

  it('câmera em dois grupos privados: basta ser membro de um', () => {
    const extra: Group = { id: 'grp-x', companyId: 'emp-01', name: 'Extra', description: '', visibility: 'private', alerts: false, coordinatorId: null, userIds: ['usr-x'], cameraIds: ['cam-01'] };
    const outsider = { ...user('usr-02'), id: 'usr-x' };
    const seen = ids(camerasVisibleTo(outsider, cameras, [...groups, extra], companies));
    expect(seen).toContain('cam-01');
    expect(seen).not.toContain('cam-02');
  });
});

describe('groupProblem', () => {
  const base: GroupDraft = { companyId: 'emp-01', name: 'Novo grupo', visibility: 'private', coordinatorId: 'usr-06', userIds: ['usr-02'], cameraIds: ['cam-01'] };

  it('aceita um grupo válido', () => {
    expect(groupProblem(base, groups, users, cameras)).toBeNull();
  });

  it('exige empresa e nome', () => {
    expect(groupProblem({ ...base, companyId: '' }, groups, users, cameras)?.field).toBe('companyId');
    expect(groupProblem({ ...base, name: '   ' }, groups, users, cameras)?.field).toBe('name');
  });

  it('não aceita nome repetido na mesma empresa, sem diferenciar acentos e maiúsculas', () => {
    expect(groupProblem({ ...base, name: 'areas COMUNS' }, groups, users, cameras)?.message).toMatch(/Já existe/);
    // Mesmo nome em outra empresa pode.
    expect(groupProblem({ ...base, companyId: 'emp-02', coordinatorId: null, userIds: [], cameraIds: [], name: 'Áreas comuns' }, groups, users, cameras)).toBeNull();
    // Ao editar, o próprio grupo não conta.
    expect(groupProblem({ ...base, id: 'grp-02', name: 'Áreas comuns' }, groups, users, cameras)).toBeNull();
  });

  it('membros e câmeras precisam ser da mesma empresa', () => {
    expect(groupProblem({ ...base, userIds: ['usr-02', 'usr-03'] }, groups, users, cameras)?.field).toBe('userIds');
    expect(groupProblem({ ...base, cameraIds: ['cam-01', 'cam-03'] }, groups, users, cameras)?.field).toBe('cameraIds');
    expect(groupProblem({ ...base, userIds: ['nao-existe'] }, groups, users, cameras)?.field).toBe('userIds');
  });

  it('coordenador precisa ser da empresa e ser coordenador ou gerente', () => {
    expect(groupProblem({ ...base, coordinatorId: 'usr-05' }, groups, users, cameras)?.field).toBe('coordinatorId'); // gerente de outra empresa
    expect(groupProblem({ ...base, coordinatorId: 'usr-02' }, groups, users, cameras)?.message).toMatch(/coordenador ou gerente/); // operador
    expect(groupProblem({ ...base, companyId: 'emp-02', coordinatorId: 'usr-05', userIds: [], cameraIds: [] }, groups, users, cameras)).toBeNull();
    expect(groupProblem({ ...base, coordinatorId: null }, groups, users, cameras)).toBeNull();
  });
});

describe('consultas', () => {
  it('groupsOfUser e groupsOfCamera', () => {
    expect(ids(groupsOfUser('usr-06', groups))).toEqual(['grp-01']);
    expect(groupsOfUser('usr-01', groups)).toHaveLength(0);
    expect(ids(groupsOfCamera('cam-12', groups))).toEqual(['grp-02']);
    expect(ids(groupsOfCamera('cam-03', groups))).toEqual(['grp-03']);
  });

  it('câmeras em grupos privados', () => {
    expect([...privateCameraIds(groups)].sort()).toEqual(['cam-01', 'cam-02', 'cam-03', 'cam-05', 'cam-06', 'cam-09', 'cam-13']);
  });

  it('candidatos a coordenador e quem vê a empresa toda', () => {
    expect(ids(coordinatorCandidates('emp-01', users))).toEqual(['usr-06']);
    expect(ids(coordinatorCandidates('emp-02', users))).toEqual(['usr-05']);
    expect(seesWholeCompany(user('usr-05'), 'emp-02', companies)).toBe(true);
    expect(seesWholeCompany(user('usr-03'), 'emp-02', companies)).toBe(false);
    expect(seesWholeCompany(user('usr-07'), 'emp-01', companies)).toBe(true);
  });

  it('empresas que cada pessoa administra', () => {
    expect(companiesInScope(user('usr-01'), companies)).toHaveLength(companies.length);
    expect(ids(companiesInScope(user('usr-05'), companies))).toEqual(['emp-02']);
    expect(companiesInScope(user('usr-07'), companies).every(c => c.resellerId === 'rev-01' || c.integratorId === 'rev-01')).toBe(true);
  });

  it('resumo do efeito: quem vê e quem perde acesso', () => {
    const grp01 = groups.find(g => g.id === 'grp-01')!;
    // emp-01: usr-06 e usr-02 são membros; nenhum outro usuário da empresa perde acesso.
    expect(groupImpact(grp01, users, groups, companies)).toMatchObject({ private: true, members: 2, cameras: 5, losing: 0 });
    // Sem usr-02, ele deixa de ver as câmeras.
    expect(groupImpact({ ...grp01, userIds: ['usr-06'] }, users, groups, companies)).toMatchObject({ members: 1, losing: 1 });
    expect(groupImpact({ ...grp01, visibility: 'public' }, users, groups, companies)).toMatchObject({ private: false, losing: 0 });
  });
});
