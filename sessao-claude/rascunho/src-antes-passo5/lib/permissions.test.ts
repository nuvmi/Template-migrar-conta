import { describe, expect, it } from 'vitest';
import { allPermissions, effectivePermissions, isRestricted, lockReason, mergeGrant, permissionGroups, rolePresets, tiers } from './permissions';
import {
  applyCompanyChange, applyTierChange, blankUser, describeDays, describeSchedule, diffLabel, effectiveSecurity, formatSecret,
  isValidIp, permissionDiff, planAnalyticsFor, qrMatrix, tierLinks, validateDraft, validatePhone
} from '../pages/administracao/users/model';
import type { Company, Plan, User } from '../api/types';

const ALL = allPermissions.map(p => p.id);

describe('catálogo', () => {
  it('não tem permissões repetidas nem rótulos repetidos', () => {
    expect(new Set(ALL).size).toBe(ALL.length);
    expect(new Set(allPermissions.map(p => p.label)).size).toBe(allPermissions.length);
  });
  it('perfis só usam permissões que existem e cada papel sugere um perfil válido', () => {
    for (const preset of Object.values(rolePresets)) for (const id of preset.permissions) expect(ALL).toContain(id);
    for (const tier of Object.values(tiers)) expect(rolePresets[tier.defaultRole]).toBeDefined();
    expect(permissionGroups.length).toBeGreaterThan(0);
  });
});

describe('effectivePermissions', () => {
  it('usa o perfil quando permissions é null', () => {
    const semRestritas = (ids: string[]) => ids.filter(id => !isRestricted(id));
    expect(effectivePermissions({ role: 'viewer', permissions: null })).toEqual(semRestritas(rolePresets.viewer.permissions));
    expect(effectivePermissions({ role: 'operator' })).toEqual(semRestritas(rolePresets.operator.permissions));
    expect(effectivePermissions({ role: 'operator', publicSecurity: true })).toEqual(rolePresets.operator.permissions);
  });
  it('usa a lista personalizada e descarta ids desconhecidos', () => {
    expect(effectivePermissions({ role: 'admin', permissions: ['live.view', 'nao.existe'] })).toEqual(['live.view']);
    expect(effectivePermissions({ role: 'admin', permissions: [] })).toEqual([]);
  });
  it('perfil desconhecido não dá nada', () => {
    expect(effectivePermissions({ role: 'xyz', permissions: null })).toEqual([]);
  });
});

describe('lockReason', () => {
  it('trava o que quem edita não tem', () => {
    expect(lockReason('users.manage', ['live.view'], null)).toMatch(/não tem esta permissão/);
    expect(lockReason('live.view', ['live.view'], null)).toBeNull();
  });
  it('trava analítico fora do plano; sem empresa (null) não trava por plano', () => {
    expect(lockReason('facial.view', ALL, ['plates'])).toMatch(/plano/);
    expect(lockReason('facial.view', ALL, ['facial'])).toBeNull();
    expect(lockReason('facial.view', ALL, null)).toBeNull();
    expect(lockReason('facial.view', ALL, [])).toMatch(/plano/);
  });
});

describe('mergeGrant (regra em cascata)', () => {
  it('itens travados ficam com o valor atual, marcados ou não', () => {
    const editor = ['live.view', 'recordings.view'];
    // pede tudo, mas só pode mexer em live.view e recordings.view
    const result = mergeGrant(ALL, ['users.manage'], editor, null);
    expect(result.sort()).toEqual(['live.view', 'recordings.view', 'users.manage'].sort());
    // pede para tirar users.manage: continua, porque está travado
    expect(mergeGrant([], ['users.manage', 'live.view'], editor, null)).toEqual(['users.manage']);
  });
  it('analítico fora do plano não é liberado, mas também não é tirado de quem já tinha', () => {
    expect(mergeGrant(['facial.view'], [], ALL, ['plates'])).toEqual([]);
    expect(mergeGrant([], ['facial.view'], ALL, ['plates'])).toEqual(['facial.view']);
  });
  it('mantém a ordem do catálogo e ignora ids desconhecidos', () => {
    const r = mergeGrant(['recordings.view', 'live.view', 'nao.existe'], [], ALL, null);
    expect(r).toEqual(['live.view', 'recordings.view']);
  });
});

describe('vínculos por papel', () => {
  it('cada papel mostra só os vínculos que se aplicam', () => {
    expect(tierLinks('plataforma')).toEqual({ company: false, reseller: false, coordinator: false, manager: false });
    expect(tierLinks('revenda').reseller).toBe(true);
    expect(tierLinks('operador')).toMatchObject({ company: true, coordinator: true });
    expect(tierLinks('gerente')).toMatchObject({ coordinator: false, manager: false });
  });
  it('trocar o papel sugere o perfil e limpa (explicando) os vínculos que deixam de valer', () => {
    const draft = { ...blankUser('emp-01'), coordinatorId: 'usr-06', unitId: 'un-01' };
    const { draft: next, notes } = applyTierChange(draft, 'revenda');
    expect(next.role).toBe(tiers.revenda.defaultRole);
    expect(next.companyId).toBeNull();
    expect(next.unitId).toBeNull();
    expect(next.coordinatorId).toBeNull();
    expect(notes.length).toBe(3);
    expect(applyTierChange(draft, 'operador').notes).toEqual([]);
  });
  it('trocar a empresa tira unidade e responsáveis de outra empresa', () => {
    const companies = [{ id: 'a', units: [{ id: 'u1', name: 'U1' }] }, { id: 'b', units: [{ id: 'u2', name: 'U2' }] }] as Company[];
    const users = [{ id: 'c1', companyId: 'a' }, { id: 'c2', companyId: 'b' }] as User[];
    const draft = { ...blankUser('a'), unitId: 'u1', coordinatorId: 'c1' };
    const { draft: next, notes } = applyCompanyChange(draft, 'b', companies, users);
    expect(next).toMatchObject({ companyId: 'b', unitId: null, coordinatorId: null });
    expect(notes).toHaveLength(2);
  });
  it('trocar a empresa ou sair do papel Residencial tira o apartamento', () => {
    const companies = [{ id: 'a', units: [] }, { id: 'b', units: [] }] as unknown as Company[];
    const draft = { ...blankUser('a'), tier: 'residencial' as const, role: tiers.residencial.defaultRole, apartment: { blockId: 'blk-a', number: 'A-101' } };
    const moved = applyCompanyChange(draft, 'b', companies, []);
    expect(moved.draft.apartment).toBeNull();
    expect(moved.notes).toHaveLength(1);
    const retiered = applyTierChange(draft, 'operador');
    expect(retiered.draft.apartment).toBeNull();
    expect(retiered.notes.some(n => n.includes('Apartamento'))).toBe(true);
  });
});

describe('IPs, telefone e horários', () => {
  it('aceita IPv4, IPv6 e faixas', () => {
    for (const ip of ['203.0.113.10', '10.0.0.0/8', '2001:db8::1', '::1', '2001:db8::/32', 'fe80:0:0:0:0:0:0:1']) expect(isValidIp(ip)).toBe(true);
    for (const ip of ['999.1.1.1', '1.2.3', '01.2.3.4', '1.2.3.4/33', '2001:db8:::1', '1::2::3', 'abc', '', '1.2.3.4/24/1', 'gggg::1']) expect(isValidIp(ip)).toBe(false);
  });
  it('telefone com DDD', () => {
    expect(validatePhone('(62) 90000-1234')).toBe(true);
    expect(validatePhone('+55 (62) 0000-0205')).toBe(true);
    expect(validatePhone('1234')).toBe(false);
  });
  it('descreve dias e horários', () => {
    expect(describeDays([1, 2, 3, 4, 5])).toBe('Seg a sex');
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe('Todos os dias');
    expect(describeDays([6, 0])).toBe('Fins de semana');
    expect(describeDays([1, 3, 5])).toBe('Seg, qua, sex');
    expect(describeDays([2])).toBe('Só terça');
    expect(describeSchedule([])).toBe('Qualquer horário');
    expect(describeSchedule([{ days: [1, 2, 3, 4, 5], from: '19:00', to: '07:00' }])).toBe('Seg a sex, 19:00 às 07:00 (termina no dia seguinte)');
  });
});

describe('resumos', () => {
  it('diferença em relação ao perfil', () => {
    const base = rolePresets.operator.permissions;
    const selected = [...base.filter(id => id !== 'ptz.control' && id !== 'map.view'), 'events.export', 'users.view', 'logs.view'];
    expect(permissionDiff(selected, 'operator')).toEqual({ added: ['events.export', 'users.view', 'logs.view'], removed: ['map.view', 'ptz.control'] });
    expect(diffLabel(selected, 'operator')).toBe('3 a mais e 2 a menos que o perfil Operador');
    expect(diffLabel(base, 'operator')).toBe('Igual ao perfil Operador');
    expect(diffLabel([...base, 'users.view'], 'operator')).toBe('1 a mais que o perfil Operador');
  });
  it('plano da empresa', () => {
    const companies = [{ id: 'a', planId: 'p1' }, { id: 'b', planId: null }] as Company[];
    const plans = [{ id: 'p1', analytics: ['plates'] }] as Plan[];
    expect(planAnalyticsFor(null, companies, plans)).toBeNull();
    expect(planAnalyticsFor('a', companies, plans)).toEqual(['plates']);
    expect(planAnalyticsFor('b', companies, plans)).toEqual([]);
  });
  it('segurança efetiva herda da empresa quando o valor é null', () => {
    const access = { ...blankUser().access, lockAfter: 3 };
    const sec = effectiveSecurity(access, { mfa: 'required', maxSessions: 2, lockAfter: 5, idleMinutes: 30 });
    expect(sec).toMatchObject({ mfa: 'required', maxSessions: 2, lockAfter: 3, idleMinutes: 30 });
    expect(sec.inherited).toEqual({ mfa: true, maxSessions: true, lockAfter: false, idleMinutes: true });
  });
  it('chave em grupos de 4 e desenho determinístico', () => {
    expect(formatSecret('nuvmidemousr02xx')).toBe('NUVM IDEM OUSR 02XX');
    expect(qrMatrix('abc')).toEqual(qrMatrix('abc'));
    expect(qrMatrix('abc')).not.toEqual(qrMatrix('abd'));
    expect(qrMatrix('abc', 21)).toHaveLength(21);
  });
});

describe('validateDraft', () => {
  const users = [{ id: 'usr-x', email: 'Ana@Exemplo.test' }] as User[];
  const ok = { ...blankUser('emp-01'), name: 'Nova Pessoa', email: 'nova@exemplo.test' };
  it('aceita um rascunho completo', () => { expect(validateDraft(ok, users)).toBeNull(); });
  it('e-mail único sem diferenciar maiúsculas', () => {
    expect(validateDraft({ ...ok, email: 'ana@exemplo.test' }, users)).toMatchObject({ field: 'email', tab: 'dados' });
    expect(validateDraft({ ...ok, id: 'usr-x', email: 'ana@exemplo.test' }, users)).toBeNull();
  });
  it('SMS/WhatsApp exigem telefone', () => {
    expect(validateDraft({ ...ok, notifications: { ...ok.notifications, whatsapp: true } }, users)).toMatchObject({ field: 'phone' });
  });
  it('papel de empresa exige empresa; revenda exige revenda', () => {
    expect(validateDraft({ ...ok, companyId: null }, users)).toMatchObject({ field: 'companyId' });
    expect(validateDraft({ ...ok, tier: 'revenda', companyId: null }, users)).toMatchObject({ field: 'resellerId' });
  });
  it('regras da aba Acesso e Permissões', () => {
    expect(validateDraft({ ...ok, access: { ...ok.access, ipAllow: ['1.2.3'] } }, users)).toMatchObject({ tab: 'acesso', field: 'ipAllow' });
    expect(validateDraft({ ...ok, access: { ...ok.access, idleMinutes: 0 } }, users)).toMatchObject({ field: 'idleMinutes' });
    expect(validateDraft({ ...ok, access: { ...ok.access, schedule: [{ days: [], from: '08:00', to: '18:00' }] } }, users)).toMatchObject({ field: 'schedule-0' });
    expect(validateDraft({ ...ok, permissions: [] }, users)).toMatchObject({ tab: 'permissoes' });
  });
  it('apartamento opcional, mas precisa existir nos blocos da empresa', () => {
    const companies = [{
      id: 'emp-01', housing: { config: { naming: 'letters', start: 'A', end: 'A', prefixBlock: true, floors: 1, perFloor: 2 }, blocks: [{ id: 'blk-a', name: 'Bloco A', apartments: ['A-101', 'A-102'] }] }
    }] as unknown as Company[];
    const resident = { ...ok, tier: 'residencial' as const, role: tiers.residencial.defaultRole };
    expect(validateDraft(resident, users, companies)).toBeNull();
    expect(validateDraft({ ...resident, apartment: { blockId: 'blk-a', number: 'A-102' } }, users, companies)).toBeNull();
    expect(validateDraft({ ...resident, apartment: { blockId: 'blk-a', number: 'A-201' } }, users, companies)).toMatchObject({ field: 'blockId' });
    expect(validateDraft({ ...resident, apartment: { blockId: 'blk-b', number: 'A-101' } }, users, companies)).toMatchObject({ field: 'blockId' });
    expect(validateDraft({ ...resident, apartment: { blockId: 'blk-a', number: '' } }, users, companies)).toMatchObject({ field: 'apartment' });
    expect(validateDraft({ ...resident, companyId: 'emp-02', apartment: { blockId: 'blk-a', number: 'A-101' } }, users, companies)).toMatchObject({ field: 'blockId' });
    expect(validateDraft({ ...ok, apartment: { blockId: 'blk-a', number: 'A-101' } }, users, companies)).toMatchObject({ field: 'blockId' });
  });
});

describe('permissões restritas (segurança pública)', () => {
  const ALL = allPermissions.map(p => p.id);
  it('só valem para quem é de segurança pública, mesmo marcadas à mão', () => {
    expect(effectivePermissions({ role: 'admin', permissions: ['plates.restricted', 'live.view'] })).toEqual(['live.view']);
    expect(effectivePermissions({ role: 'admin', permissions: ['plates.restricted'], publicSecurity: true })).toEqual(['plates.restricted']);
  });
  it('trava para quem não é de segurança pública', () => {
    expect(lockReason('plates.restricted', ALL, null)).toMatch(/segurança pública/);
    expect(lockReason('plates.restricted', ALL, null, { targetPublicSecurity: true })).toBeNull();
  });
  it('equipe NUVMI libera mesmo sem ter; plano continua valendo', () => {
    expect(lockReason('plates.restricted', ['live.view'], null, { targetPublicSecurity: true })).toMatch(/não tem/);
    expect(lockReason('plates.restricted', ['live.view'], null, { targetPublicSecurity: true, editorIsPlatform: true })).toBeNull();
    expect(lockReason('plates.restricted', ALL, ['facial'], { targetPublicSecurity: true, editorIsPlatform: true })).toMatch(/plano/);
  });
  it('ao desmarcar segurança pública, a restrita sai', () => {
    expect(mergeGrant(['plates.restricted', 'live.view'], ['plates.restricted', 'live.view'], ALL, null)).toEqual(['live.view']);
    expect(mergeGrant(['plates.restricted'], [], ['live.view'], null, { targetPublicSecurity: true, editorIsPlatform: true })).toEqual(['plates.restricted']);
  });
});
