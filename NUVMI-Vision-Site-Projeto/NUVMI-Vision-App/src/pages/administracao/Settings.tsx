// E-mail e segurança, Meu perfil e Preferências.
import { Link } from 'react-router';
import type { FormEvent } from 'react';
import { useCollection, useProfile, useSession, useSettings } from '../../api/hooks';
import { ActivityFeed } from '../supervisao/ActivityFeed';
import { useFeedback } from '../../components/feedback';
import { Badge, Button, Card, Icon, Loading, PageHeader, SelectField, TextField } from '../../components/ui';
import type { Role } from '../../api/types';
import { roleOptions, rolePresets } from '../../lib/permissions';
import { usePrefs } from '../../hooks/prefs';
import { validateEmail } from '../../lib/core';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useUserContext } from './users/common';
import { MfaPanel } from './users/MfaPanel';
import { SessionsTable, currentSessionOf } from './users/SessionsTable';
import { BackLink, Info, SwitchField, formValues, initials, integerWithin, isDemo, roles, saved, useValidation } from './shared';

const failed = 'Não foi possível salvar. Tente novamente.';

export function EmailSecurity() {
  const { toast } = useFeedback();
  const fail = useValidation();
  const { data: settings, update } = useSettings();
  if (!settings) return <Loading />;

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = formValues(form);
    const email = String(values.email || '').trim();
    const smtpHost = String(values.smtpHost || '').trim();
    if (!validateEmail(email)) return fail('Informe um e-mail de destino válido.', form, 'email');
    if (smtpHost && !/^[a-z\d](?:[a-z\d-]*[a-z\d])?(?:\.[a-z\d](?:[a-z\d-]*[a-z\d])?)*\.?$/i.test(smtpHost)) {
      return fail('Informe apenas o nome do servidor SMTP, como smtp.exemplo.test.', form, 'smtpHost');
    }
    if (!integerWithin(values.smtpPort, 1, 65535)) return fail('Informe uma porta inteira entre 1 e 65.535.', form, 'smtpPort');
    try {
      await update({ notifications: values.notifications === 'on', email, smtpHost, smtpPort: String(Number(values.smtpPort)) });
      toast(saved('Preferências de e-mail salvas na demonstração.', 'Preferências de e-mail salvas.'), 'success');
    } catch { toast(failed, 'danger'); }
  }

  async function submitSecurity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    try {
      await update({ twoFactor: values.twoFactor === 'on' });
      toast(saved('Política salva na demonstração.', 'Política salva.'), 'success');
    } catch { toast(failed, 'danger'); }
  }

  return (
    <div className="ad-page">
      <PageHeader title="E-mail e segurança" description={isDemo()
        ? 'Ajuste as configurações de avisos e a política de acesso do ambiente de demonstração.'
        : 'Ajuste as configurações de avisos e a política de acesso do ambiente.'} />
      <div className="grid-2 ad-settings-grid">
        <Card title="Notificações por e-mail" action={<Icon name="mail" size={19} />} className="ad-settings-card">
          <form onSubmit={submitEmail}>
            <SwitchField name="notifications" title="Habilitar avisos por e-mail" description="Define a preferência de notificações no cenário." defaultChecked={settings.notifications} />
            <div className="form-grid ad-form-grid">
              <TextField label="E-mail de destino" name="email" defaultValue={settings.email} type="email" required placeholder="operacao@exemplo.test"
                maxLength={254} inputMode="email" autoCapitalize="none" spellCheck={false} full />
              <TextField label="Servidor SMTP" name="smtpHost" defaultValue={settings.smtpHost} placeholder="smtp.exemplo.test" maxLength={253} autoCapitalize="none" spellCheck={false} />
              <TextField label="Porta SMTP" name="smtpPort" defaultValue={settings.smtpPort} type="number" required min={1} max={65535} step={1} inputMode="numeric" />
            </div>
            <div className="form-actions ad-form-actions"><Button icon="save" type="submit" variant="primary">Salvar notificações</Button></div>
          </form>
        </Card>
        <Card title="Política de segurança" action={<Icon name="lock" size={19} />} className="ad-settings-card">
          <form onSubmit={submitSecurity}>
            <SwitchField name="twoFactor" title="Exigir verificação em duas etapas" description="Registra a preferência de política no cenário." defaultChecked={settings.twoFactor} />
            <dl className="ad-facts ad-facts-single">
              <div><dt>{isDemo() ? 'Política na demonstração' : 'Política atual'}</dt><dd>{settings.twoFactor ? <Badge tone="info">Duas etapas exigidas</Badge> : <Badge tone="neutral">Duas etapas opcionais</Badge>}</dd></div>
            </dl>
            <div className="form-actions ad-form-actions"><Button icon="save" type="submit" variant="primary">Salvar política</Button></div>
          </form>
        </Card>
      </div>
      {isDemo() && <Info>Use endereços de exemplo. O painel registra os parâmetros de e-mail e de verificação em duas etapas para simulação.</Info>}
    </div>
  );
}

export function ProfilePage() {
  const { toast } = useFeedback();
  const fail = useValidation();
  const { prefs } = usePrefs();
  const { data: profile, update } = useProfile();
  const { data: session } = useSession();
  if (!profile) return <Loading />;
  const myId = session?.user.id ?? null;
  const role = rolePresets[prefs.role]?.label || roles[prefs.role]?.[0] || 'Conta de demonstração';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const values = formValues(form);
    const name = String(values.name || '').trim();
    const email = String(values.email || '').trim();
    if (!name) return fail('Informe seu nome.', form, 'name');
    if (!validateEmail(email)) return fail('Informe um e-mail válido.', form, 'email');
    try {
      await update({ name, email, company: String(values.company || '').trim(), phone: String(values.phone || '').trim() });
      toast(saved('Perfil salvo neste navegador.', 'Perfil salvo.'), 'success');
    } catch { toast(failed, 'danger'); }
  }

  return (
    <div className="ad-page">
      <PageHeader title="Meu perfil" description={isDemo() ? 'Atualize seu cartão de identificação no ambiente de demonstração.' : 'Atualize seu cartão de identificação.'} />
      <div className="ad-service-banner ad-profile-banner">
        <span className="ad-service-icon ad-profile-initials" aria-hidden="true">{initials(profile.name)}</span>
        <div><small>{profile.company || (isDemo() ? 'CONTA DEMONSTRATIVA' : '')}</small><strong>{profile.name}</strong><p>{profile.email}</p></div>
        <Badge tone="info">{role}</Badge>
      </div>
      <div className="ad-split">
        <Card title="Dados pessoais">
          <form onSubmit={submit}>
            <div className="form-grid ad-form-grid">
              <TextField label="Nome completo" name="name" defaultValue={profile.name} required maxLength={100} autoComplete="name" />
              <TextField label="E-mail" name="email" defaultValue={profile.email} type="email" required maxLength={254} autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} />
              <TextField label="Empresa" name="company" defaultValue={profile.company} maxLength={100} autoComplete="organization" />
              <TextField label="Telefone" name="phone" defaultValue={profile.phone} type="tel" maxLength={40} autoComplete="tel" placeholder="(00) 00000-0000" />
            </div>
            <div className="form-actions ad-form-actions"><Button icon="save" type="submit" variant="primary">Salvar perfil</Button></div>
          </form>
        </Card>
        <Card title="Aparência da interface" className="ad-aside">
          <div className="ad-aside-icon"><Icon name="sliders" size={21} /></div>
          <p className="ad-aside-copy">Escolha o tema usado ao navegar pelo NUVMI Vision neste navegador.</p>
          <Button to="/preferencias" icon="chevronRight">Ver preferências</Button>
        </Card>
      </div>
      <AccountSecurity />
      {myId && (
        <Card title="Minha atividade">
          <p className="at-note"><Icon name="lock" size={14} /><span>Só você vê isto aqui. IP e localização são dados pessoais (LGPD).</span></p>
          <ActivityFeed filter={{ actorId: myId }} mine limit={10} label="Minha atividade" emptyText="O que você fizer no sistema (entrar, assistir, alterar) aparece aqui." />
        </Card>
      )}
    </div>
  );
}

/** Segurança da conta de quem está logado: autenticador e sessões abertas. */
function AccountSecurity() {
  const { userId } = useMyPermissions();
  const ctx = useUserContext();
  const { data: sessions } = useCollection('sessions');
  const me = ctx.user(userId);
  if (ctx.isLoading) return <Loading />;
  if (!me) return null;
  return (
    <Card title="Segurança da conta" action={<Icon name="lock" size={19} />} className="us-account-security">
      <MfaPanel user={me} policy={ctx.policy(me.companyId)} self />
      <h3 className="us-section-title us-section-gap">Sessões abertas</h3>
      <p className="muted us-card-intro">Encerre o que você não reconhece. A sessão deste navegador não pode ser encerrada daqui: use “Sair”.</p>
      <SessionsTable userId={me.id} userName={me.name} canManage currentSessionId={currentSessionOf(sessions, me.id)} />
    </Card>
  );
}

function ThemeOption({ theme, name, icon, current }: { theme: 'light' | 'dark'; name: string; icon: string; current: string }) {
  return (
    <label className="ad-theme-option">
      <input type="radio" name="theme" value={theme} defaultChecked={current === theme} />
      <span className={`ad-theme-sample ad-theme-${theme}`} aria-hidden="true"><span /><span><i /><i /><i /><i /></span></span>
      <span className="ad-theme-label"><Icon name={icon} size={19} /><strong>{name}</strong><span className="ad-theme-selected" aria-hidden="true"><Icon name="checkCircle" size={17} /></span></span>
    </label>
  );
}

export function Preferences() {
  const { toast } = useFeedback();
  const { prefs, setPrefs } = usePrefs();
  const current = prefs.theme === 'dark' ? 'dark' : 'light';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const theme = new FormData(event.currentTarget).get('theme');
    if (theme !== 'dark' && theme !== 'light') return;
    setPrefs({ theme });
    toast('Tema aplicado neste navegador.', 'success');
  }

  return (
    <div className="ad-page">
      <BackLink to="/perfil" label="Meu perfil" />
      <PageHeader title="Preferências" description="Personalize a aparência do NUVMI Vision neste navegador." />
      <Card title="Tema da interface" action={<Badge tone="info">{current === 'dark' ? 'Tema escuro ativo' : 'Tema claro ativo'}</Badge>} className="ad-preferences-card">
        <form onSubmit={submit}>
          <fieldset className="ad-theme-fieldset"><legend>Escolha um tema</legend>
            <div className="ad-theme-options">
              <ThemeOption theme="light" name="Claro" icon="sun" current={current} />
              <ThemeOption theme="dark" name="Escuro" icon="moon" current={current} />
            </div>
          </fieldset>
          <div className="form-actions ad-form-actions"><Button icon="check" type="submit" variant="primary">Aplicar tema</Button></div>
        </form>
      </Card>
      <Card title="Avisos e alertas" action={<Badge tone="info">Só para a sua conta</Badge>} className="ad-preferences-card">
        <p className="ad-aside-copy">Escolha o que chega até você e por onde (tela, som, celular, e-mail, WhatsApp), os sons de cada prioridade, o horário de silêncio e o "Não perturbe".</p>
        <div className="form-actions ad-form-actions"><Button icon="bell" to="/preferencias/avisos" variant="primary">Configurar avisos</Button></div>
      </Card>
      {isDemo() && (
        <Card title="Ver o sistema como (demonstração)" className="ad-preferences-card">
          <p className="ad-aside-copy">Simule outro perfil de acesso para conferir as travas de permissão: quem edita um usuário não consegue liberar o que não tem.</p>
          <p className="ad-aside-copy">Para ver as câmeras, grupos e unidade de uma pessoa de verdade, abra a ficha dela em <Link className="link" to="/usuarios">Usuários</Link> e use <strong>Entrar como este usuário</strong>.</p>
          <div className="form-grid ad-form-grid">
            <SelectField label="Perfil simulado" name="demo-role" value={prefs.role}
              onChange={event => { setPrefs({ role: event.target.value as Role }); toast(`Agora você vê o sistema como ${rolePresets[event.target.value as Role].label}.`, 'success'); }}
              options={roleOptions} />
          </div>
        </Card>
      )}
    </div>
  );
}
