// /usuarios/novo e /usuarios/:id/editar — abas Dados | Acesso | Permissões, com um só Salvar.
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useCollectionActions, useSecurityActions } from '../../../api/hooks';
import type { User, UserAccess, UserTier } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, Card, Icon, Loading, PageHeader } from '../../../components/ui';
import { useMyPermissions } from '../../../hooks/usePermissions';
import { useIsMobile } from '../../../hooks/useQueryParams';
import { cx } from '../../../lib/core';
import { apartmentCount } from '../../../lib/housing';
import { effectivePermissions, isRestricted, mergeGrant, rolePresets, roleOptions, tierOptions, tiers } from '../../../lib/permissions';
import type { Role } from '../../../api/types';
import { BackLink, Info, Missing, detailLink, isDemo } from '../shared';
import { AccessForm, Switch } from './AccessForm';
import { Hint, roleLabel, tierLabel, useUserContext, type UserContext } from './common';
import { kindLabel, usesHousing } from '../../plataforma/rules';
import { applyCompanyChange, applyTierChange, blankUser, tierLinkHelp, tierLinks, validateDraft, validatePhone, type UserDraft } from './model';
import { PermissionEditor } from './PermissionEditor';

type Tab = 'dados' | 'acesso' | 'permissoes';
const tabLabels: Record<Tab, string> = { dados: 'Dados', acesso: 'Acesso', permissoes: 'Permissões' };

export function UserForm({ editing = false }: { editing?: boolean }) {
  const { id } = useParams();
  const [params] = useSearchParams();
  const ctx = useUserContext();
  if (ctx.isLoading) return <Loading />;
  const item = editing ? ctx.user(id ?? null) : null;
  if (editing && !item) return <Missing title="Usuário não encontrado" description="Confira o endereço ou volte à lista para escolher outro usuário." base="/usuarios" label="Usuários" />;
  const prefill = ctx.company(params.get('empresa'))?.id ?? null;
  const partner = ctx.reseller(params.get('parceiro'))?.id ?? null;
  return <UserFormBody key={item?.id ?? `new-${prefill}-${partner}`} item={item} ctx={ctx} prefill={prefill} partner={partner} />;
}

function Section({ title, children, hint }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return <section className="us-form-section"><h3 className="us-section-title">{title}</h3>{hint}{children}</section>;
}

function Select({ id, label, value, onChange, options, help, required, disabled, empty }: {
  id: string; label: string; value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }>;
  help?: ReactNode; required?: boolean; disabled?: boolean; empty?: string;
}) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={`uf-${id}`}>{label}{required && <> <span className="required">*</span></>}</label>
      <select id={`uf-${id}`} className="field-control" value={value} disabled={disabled} onChange={e => onChange(e.target.value)}>
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

function Input({ id, label, value, onChange, help, required, ...rest }: {
  id: string; label: string; value: string; onChange: (v: string) => void; help?: ReactNode; required?: boolean;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'id'>) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={`uf-${id}`}>{label}{required && <> <span className="required">*</span></>}</label>
      <input id={`uf-${id}`} className="field-control" value={value} onChange={e => onChange(e.target.value)} {...rest} />
      {help && <p className="field-help">{help}</p>}
    </div>
  );
}

function UserFormBody({ item, ctx, prefill, partner = null }: { item: User | null; ctx: UserContext; prefill: string | null; partner?: string | null }) {
  const navigate = useNavigate();
  const mobile = useIsMobile();
  const { toast } = useFeedback();
  const actions = useCollectionActions('users');
  const security = useSecurityActions();
  const me = useMyPermissions();
  const mine = me.list;
  /** Só a equipe NUVMI marca ou desmarca "segurança pública". */
  const canSetPublicSecurity = me.tier === 'plataforma';
  const [draft, setDraft] = useState<UserDraft>(() => (item ? structuredClone(item) : partner ? { ...blankUser(null), tier: 'revenda', role: 'admin', resellerId: partner } : blankUser(prefill)));
  const [tab, setTab] = useState<Tab>('dados');
  const [notes, setNotes] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const baseline = item ? effectivePermissions(item) : [];
  const links = tierLinks(draft.tier);
  const company = ctx.company(draft.companyId);
  const planAnalytics = ctx.planAnalytics(draft.companyId);
  const policy = ctx.policy(draft.companyId);
  const set = (patch: Partial<UserDraft>) => setDraft(d => ({ ...d, ...patch }));
  const setAccess = (patch: Partial<UserAccess>) => setDraft(d => ({ ...d, access: { ...d.access, ...patch } }));
  const needsPhone = draft.notifications.sms || draft.notifications.whatsapp;
  const sameCompany = (tier: UserTier) => ctx.users.filter(u => u.tier === tier && u.companyId === draft.companyId && u.id !== draft.id).map(u => ({ value: u.id, label: u.name }));
  const coordinators = sameCompany('coordenador'), managers = sameCompany('gerente');
  // Morador: bloco e apartamento vêm dos blocos gerados na ficha do condomínio.
  const resident = draft.tier === 'residencial';
  const housing = resident ? company?.housing ?? null : null;
  const block = housing?.blocks.find(b => b.id === draft.apartment?.blockId) ?? null;
  const cancel = item ? detailLink('/usuarios', item.id) : prefill ? `/usuarios?empresa=${encodeURIComponent(prefill)}` : '/usuarios';

  function changeTier(tier: UserTier) {
    const result = applyTierChange(draft, tier);
    setDraft(result.draft); setNotes(result.notes);
  }
  function changeCompany(companyId: string) {
    const result = applyCompanyChange(draft, companyId || null, ctx.companies, ctx.users);
    setDraft(result.draft); setNotes(result.notes);
  }

  function focusField(field: string) {
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(`uf-${field}`)?.focus()));
  }

  async function save(sendPassword: boolean) {
    const problem = validateDraft(draft, ctx.users, ctx.companies);
    if (problem) { setTab(problem.tab); toast(problem.message, 'warning'); focusField(problem.field); return; }
    // Ninguém dá mais acesso do que tem: um perfil novo não pode ter permissões que quem edita não tem.
    if (draft.permissions === null && draft.role !== item?.role) {
      const extra = (rolePresets[draft.role as keyof typeof rolePresets]?.permissions ?? []).filter(id => !mine.includes(id) && !isRestricted(id));
      if (extra.length) {
        setTab('dados');
        toast(`O perfil ${rolePresets[draft.role as keyof typeof rolePresets].label} tem ${extra.length} permissões que você não tem. Escolha outro perfil ou personalize as permissões.`, 'warning');
        focusField('role');
        return;
      }
    }
    const unitName = ctx.unitName(draft.companyId, draft.unitId);
    const { id: _id, lastAccess: _last, ...rest } = draft;
    const payload = {
      ...rest,
      name: draft.name.trim(), email: draft.email.trim(), phone: draft.phone.trim(),
      permissions: Array.isArray(draft.permissions) ? mergeGrant(draft.permissions, baseline, mine, planAnalytics, { targetPublicSecurity: draft.publicSecurity, editorIsPlatform: canSetPublicSecurity }) : null,
      // Quem não é da equipe NUVMI não muda a marcação (o servidor real deve recusar também).
      publicSecurity: canSetPublicSecurity ? draft.publicSecurity : item?.publicSecurity ?? false,
      unit: unitName ?? (company ? 'Todas as unidades' : ctx.reseller(draft.resellerId)?.name ?? 'Todas as unidades')
    };
    setSaving(true);
    try {
      let savedId: string;
      if (item) { await actions.update(item.id, payload); savedId = item.id; }
      else { savedId = (await actions.create({ ...payload, status: 'invited', lastAccess: 'Aguardando acesso' })).id; }
      if (sendPassword) {
        try {
          await security.sendNewPassword(savedId);
          toast(`Usuário salvo. Nova senha enviada para ${payload.email}${isDemo() ? ' (nos dados de exemplo nenhum e-mail é enviado)' : ''}.`, 'success');
        } catch { toast('Usuário salvo, mas a nova senha não foi enviada. Tente pela ficha do usuário.', 'warning'); }
      } else toast(item ? 'Alterações salvas.' : 'Usuário criado com convite pendente.', 'success');
      navigate(detailLink('/usuarios', savedId));
    } catch { toast('Não foi possível salvar. Revise os dados e tente novamente.', 'danger'); }
    finally { setSaving(false); }
  }

  const suggested = tiers[draft.tier as UserTier]?.defaultRole;

  const dados = (
    <Card>
      <Section title="Identificação">
        <div className="form-grid ad-form-grid">
          <Input id="name" label="Nome completo" value={draft.name} onChange={name => set({ name })} required maxLength={100} placeholder="Nome e sobrenome" autoComplete="off" />
          <Input id="email" label="E-mail" type="email" value={draft.email} onChange={email => set({ email })} required maxLength={254} placeholder="pessoa@exemplo.test"
            inputMode="email" autoCapitalize="none" spellCheck={false} help={item ? 'É o login do usuário.' : 'É o login. O convite e a senha são enviados para este e-mail.'} />
          <Input id="phone" label="Telefone" type="tel" value={draft.phone} onChange={phone => set({ phone })} maxLength={40} placeholder="(00) 00000-0000"
            required={needsPhone}
            help={needsPhone && !draft.phone.trim() ? <span className="us-error">Obrigatório porque SMS ou WhatsApp está ligado.</span>
              : draft.phone.trim() && !validatePhone(draft.phone) ? <span className="us-error">Informe com DDD, como (11) 90000-0000.</span>
              : 'Usado para avisos por SMS e WhatsApp.'} />
        </div>
      </Section>
      <Section title="Papel e perfil de acesso" hint={<Hint>São duas coisas separadas: o <strong>papel</strong> diz a quem a pessoa pertence e responde; o <strong>perfil</strong> diz o que ela pode fazer.</Hint>}>
        <div className="form-grid ad-form-grid">
          <Select id="tier" label="Papel na hierarquia" value={draft.tier} onChange={v => changeTier(v as UserTier)} options={tierOptions} required
            help={tiers[draft.tier as UserTier]?.description} />
          <Select id="role" label="Perfil de acesso" value={draft.role} onChange={role => set({ role })} options={roleOptions} required
            help={<>{rolePresets[draft.role as Role]?.description}{suggested && suggested !== draft.role ? ` Sugerido para ${tierLabel(draft.tier)}: ${rolePresets[suggested].label}.` : ''}</>} />
        </div>
        {notes.length > 0 && (
          <div className="callout callout-info us-notes" role="status">
            <Icon name="info" size={18} />
            <div><strong>O que mudou</strong><ul>{notes.map(n => <li key={n}>{n}</li>)}</ul></div>
            <button type="button" className="icon-button" aria-label="Dispensar aviso" onClick={() => setNotes([])}><Icon name="x" size={14} /></button>
          </div>
        )}
      </Section>
      <Section title="Vínculos" hint={<Hint>{tierLinkHelp(draft.tier)}</Hint>}>
        <div className="form-grid ad-form-grid">
          {links.reseller && <Select id="resellerId" label="Parceiro" value={draft.resellerId ?? ''} onChange={v => set({ resellerId: v || null })} empty="Escolha o parceiro" required
            options={ctx.resellers.map(r => ({ value: r.id, label: `${r.name} (${kindLabel(r.kind)})` }))} />}
          {links.company && <Select id="companyId" label="Empresa" value={draft.companyId ?? ''} onChange={changeCompany} empty="Escolha a empresa" required
            options={ctx.companies.map(c => ({ value: c.id, label: c.name }))}
            help={prefill && draft.companyId === prefill && !item ? 'Preenchida a partir da empresa que você estava vendo.' : 'Ao trocar a empresa, unidade, coordenador e gerente de outra empresa são removidos.'} />}
          {links.company && <Select id="unitId" label="Unidade" value={draft.unitId ?? ''} onChange={v => set({ unitId: v || null })} empty="Todas as unidades"
            disabled={!company} options={company?.units.map(u => ({ value: u.id, label: u.name })) ?? []}
            help={company ? 'Vazio = vê todas as unidades da empresa.' : 'Escolha a empresa primeiro.'} />}
          {links.coordinator && <Select id="coordinatorId" label="Coordenador" value={draft.coordinatorId ?? ''} onChange={v => set({ coordinatorId: v || null })} empty="Sem coordenador"
            disabled={!company} options={coordinators}
            help={!company ? 'Escolha a empresa primeiro.' : coordinators.length ? 'Usuários com papel Coordenador nesta empresa.' : 'Nenhum usuário com papel Coordenador nesta empresa ainda.'} />}
          {links.manager && <Select id="managerId" label="Gerente" value={draft.managerId ?? ''} onChange={v => set({ managerId: v || null })} empty="Sem gerente"
            disabled={!company} options={managers}
            help={!company ? 'Escolha a empresa primeiro.' : managers.length ? 'Usuários com papel Gerente nesta empresa.' : 'Nenhum usuário com papel Gerente nesta empresa ainda.'} />}
          {housing && apartmentCount(housing) > 0 && <>
            <Select id="blockId" label="Bloco" value={draft.apartment?.blockId ?? ''} empty="Sem apartamento"
              onChange={v => set({ apartment: v ? { blockId: v, number: '' } : null })}
              options={housing.blocks.map(b => ({ value: b.id, label: b.name }))} help="Opcional. Liga o morador a um apartamento." />
            <Select id="apartment" label="Apartamento" value={draft.apartment?.number ?? ''} empty={block ? 'Escolha o apartamento' : 'Escolha o bloco primeiro'}
              disabled={!block} onChange={v => block && set({ apartment: { blockId: block.id, number: v } })}
              options={block?.apartments.map(n => ({ value: n, label: n })) ?? []} />
          </>}
        </div>
        {resident && company && usesHousing(company.type) && !apartmentCount(housing) && (
          <p className="field-help us-housing-hint">
            <Icon name="info" size={14} /> {company.name} ainda não tem blocos e apartamentos.{' '}
            <Link className="link" to={`/empresas/${encodeURIComponent(company.id)}?aba=blocos`}>Ver a empresa</Link>
          </p>
        )}
      </Section>
      {(canSetPublicSecurity || draft.publicSecurity) && (
        <Section title="Segurança pública" hint={<Hint icon="shield">Para polícia, guarda municipal e outros órgãos públicos. Libera as permissões restritas, como alertas de placas com restrição. Só a equipe NUVMI marca ou desmarca.</Hint>}>
          {canSetPublicSecurity
            ? <Switch id="uf-public-security" title="Usuário de segurança pública" description="Confirme o vínculo com o órgão antes de marcar. Ao desmarcar, as permissões restritas saem na hora." checked={draft.publicSecurity} onChange={publicSecurity => set({ publicSecurity })} />
            : <p className="us-public-security"><Badge tone="info"><Icon name="shield" size={12} /> Segurança pública</Badge> <span className="muted">Marcado pela equipe NUVMI.</span></p>}
        </Section>
      )}
      <Section title="Notificações" hint={<Hint>Por onde o usuário recebe alertas de ocorrências e avisos da conta.</Hint>}>
        <div className="us-switches us-switches-2">
          <Switch id="uf-n-email" title="E-mail" description="Alertas e avisos da conta no e-mail cadastrado." checked={draft.notifications.email} onChange={email => set({ notifications: { ...draft.notifications, email } })} />
          <Switch id="uf-n-sms" title="SMS" description="Mensagem curta no celular. Precisa de telefone." checked={draft.notifications.sms} onChange={sms => set({ notifications: { ...draft.notifications, sms } })} />
          <Switch id="uf-n-whatsapp" title="WhatsApp" description="Alerta com a imagem da ocorrência. Precisa de telefone." checked={draft.notifications.whatsapp} onChange={whatsapp => set({ notifications: { ...draft.notifications, whatsapp } })} />
          <Switch id="uf-n-telegram" title="Telegram" description="Alertas pelo robô da NUVMI; a pessoa vincula a conta no primeiro acesso." checked={draft.notifications.telegram} onChange={telegram => set({ notifications: { ...draft.notifications, telegram } })} />
        </div>
      </Section>
    </Card>
  );

  return (
    <div className="ad-page us-edit">
      <BackLink to={cancel} label={item ? 'Voltar à ficha' : 'Usuários'} />
      <PageHeader title={item ? `Editar ${item.name}` : 'Novo usuário'}
        description={item ? `${tierLabel(draft.tier)} · perfil ${roleLabel(draft.role)}${Array.isArray(draft.permissions) ? ' (personalizado)' : ''}` : 'O usuário recebe um convite por e-mail e fica com “convite pendente” até o primeiro acesso.'} />
      <div className="tabs us-tabs" role="tablist" aria-label="Seções do cadastro">
        {(Object.keys(tabLabels) as Tab[]).map(t => (
          <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={tab === t} aria-controls={`panel-${t}`} className={cx('tab', tab === t && 'active')} onClick={() => setTab(t)}>
            {tabLabels[t]}{t === 'permissoes' && Array.isArray(draft.permissions) && <span className="us-dot" aria-label="(personalizado)" />}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === 'dados' && dados}
        {tab === 'acesso' && <Card><AccessForm access={draft.access} onChange={setAccess} policy={policy.policy} source={policy.source} lastAccess={item?.lastAccess} /></Card>}
        {tab === 'permissoes' && (
          <Card>
            {planAnalytics && <Hint icon="layers">Plano da empresa: <strong>{ctx.planName(draft.companyId) ?? 'sem plano'}</strong>. Analíticos fora do plano não podem ser liberados.</Hint>}
            <PermissionEditor role={draft.role} permissions={draft.permissions} baseline={baseline} planAnalytics={planAnalytics} publicSecurity={draft.publicSecurity} onChange={permissions => set({ permissions })} />
          </Card>
        )}
      </div>
      {isDemo() && !item && <Info>Use nomes e e-mails fictícios. Nos dados de exemplo nenhum convite é enviado de verdade.</Info>}
      <div className="us-footer">
        {!mobile && <span className="muted us-footer-note">{tab !== 'dados' ? 'As outras abas continuam preenchidas: um só Salvar grava tudo.' : 'Revise as abas Acesso e Permissões antes de salvar.'}</span>}
        {!mobile && <Button to={cancel}>Cancelar</Button>}
        <Button icon="send" onClick={() => save(true)} disabled={saving}>Salvar e enviar nova senha</Button>
        <Button icon="save" variant="primary" onClick={() => save(false)} disabled={saving}>Salvar</Button>
      </div>
    </div>
  );
}
