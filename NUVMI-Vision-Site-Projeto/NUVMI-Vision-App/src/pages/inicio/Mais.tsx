// Página "Mais" (/mais), a quinta aba do celular. Conversão de mobile/navegacao.js da demonstração.
import { Link } from 'react-router';
import { api } from '../../api';
import { useProfile, useSession } from '../../api/hooks';
import { Icon, PageHeader } from '../../components/ui';
import { usePrefs, useTheme } from '../../hooks/prefs';
import { allowedItem, mobileDescriptions, mobilePrimary, panelItem, reportsItem, visibleGroups } from '../../layout/navigation';
import { useMyPermissions } from '../../hooks/usePermissions';
import { useShellActions } from '../../layout/shellActions';
import { initials } from '../../lib/core';
import { rolePresets } from '../../lib/permissions';

const ROLE_LABEL: Record<string, string> = Object.fromEntries(Object.entries(rolePresets).map(([key, preset]) => [key, preset.label]));

function MenuRow({ to, label, icon, description }: { to: string; label: string; icon: string; description?: string }) {
  return (
    <Link className="m-menu-row" to={to}>
      <span className="m-menu-icon"><Icon name={icon} size={21} /></span>
      <span className="m-menu-copy"><strong>{label}</strong>{description && <small>{description}</small>}</span>
      <Icon name="chevronRight" size={17} />
    </Link>
  );
}

export function MaisPage() {
  const { data: profile } = useProfile();
  const { data: session } = useSession();
  const { prefs } = usePrefs();
  const { theme, toggle } = useTheme();
  const { openHelp } = useShellActions();
  const name = profile?.name || '';
  const dark = theme === 'dark';
  const demo = api.mode === 'mock';
  const { can } = useMyPermissions();

  return <>
    <PageHeader title="Tudo em um lugar." description="Acesse os recursos da sua operação." eyebrow="MAIS RECURSOS" />
    <Link className="m-account-card" to="/perfil">
      <span className="avatar">{initials(name)}</span>
      <span><strong>{name}</strong><small>{profile?.company || 'Minha conta'} · {ROLE_LABEL[prefs.role] || 'Administrador'}</small></span>
      <Icon name="chevronRight" size={18} />
    </Link>
    {allowedItem(panelItem, can) && <section className="m-menu-section">
      <h2>Visão geral <span className="m-menu-hint">· Sua operação</span></h2>
      <div className="m-menu-list"><MenuRow to={panelItem.to} label={panelItem.label} icon={panelItem.icon} description="Câmeras, números e últimos eventos" />
        {allowedItem(reportsItem, can) && <MenuRow to={reportsItem.to} label={reportsItem.label} icon={reportsItem.icon} description={mobileDescriptions[reportsItem.to]} />}</div>
    </section>}
    {visibleGroups(session?.user.platformAccess, can).map(group => {
      const items = group.items.filter(x => !mobilePrimary.has(x.to));
      return items.length > 0 && (
        <section key={group.id} className="m-menu-section">
          <h2>{group.label} <span className="m-menu-hint">· {group.hint}</span></h2>
          <div className="m-menu-list">{items.map(x => <MenuRow key={x.to} to={x.to} label={x.label} icon={x.icon} description={mobileDescriptions[x.to]} />)}</div>
        </section>
      );
    })}
    <section className="m-menu-section">
      <h2>Minha experiência</h2>
      <div className="m-menu-list">
        <MenuRow to="/preferencias" label="Preferências" icon="sliders" description="Aparência da interface" />
        <button className="m-menu-row" type="button" onClick={toggle}>
          <span className="m-menu-icon"><Icon name={dark ? 'sun' : 'moon'} size={21} /></span>
          <span className="m-menu-copy"><strong>{dark ? 'Ativar tema claro' : 'Ativar tema escuro'}</strong><small>Personalize sua visualização</small></span>
          <span className="m-theme-indicator" aria-hidden="true" />
        </button>
        <MenuRow to="/mapa-de-telas" label="Todas as telas" icon="layout" description="Explore o projeto completo" />
        <MenuRow to="/design-system" label="Sistema de design" icon="grid" description="Cores, tipografia e componentes" />
        <MenuRow to="/login" label="Tela de acesso" icon="lock" description={demo ? 'Explorar o login demonstrativo' : 'Ver a tela de login'} />
        <button className="m-menu-row" type="button" onClick={() => openHelp(true)}>
          <span className="m-menu-icon"><Icon name="help" size={21} /></span>
          <span className="m-menu-copy"><strong>Ajuda e projeto</strong><small>{demo ? 'Sobre esta demonstração' : 'Sobre este projeto'}</small></span>
          <Icon name="chevronRight" size={17} />
        </button>
      </div>
    </section>
  </>;
}
