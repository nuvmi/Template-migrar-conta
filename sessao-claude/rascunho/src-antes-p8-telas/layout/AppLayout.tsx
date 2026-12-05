// Moldura das telas: menu lateral + topo no computador, topo + abas embaixo no celular (até 767 px).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router';
import { api } from '../api';
import { keys, useAfterPaint, useCollection, useAuthActions, useEventSummary, useProfile, useSession, useSettings } from '../api/hooks';
import { useQuery } from '@tanstack/react-query';
import type { CameraProblem, Maintenance } from '../api/types';
import { activeMaintenance } from '../lib/health';
import { nowIso } from '../lib/dates';
import { Icon, Logo } from '../components/ui';
import { usePrefs, useTheme } from '../hooks/prefs';
import { useIsMobile } from '../hooks/useQueryParams';
import { cx, initials } from '../lib/core';
import { accountItems, activeNavItem, allowedItem, allowedPath, HOME, mobileTabs, topItems, tabForPath, visibleGroups, type NavGroup, type NavItem } from './navigation';
import { useMyPermissions } from '../hooks/usePermissions';
import { useRequestsToDecide } from '../hooks/useRequests';
import { Missing } from '../pages/administracao/shared';
import { applyBillingRates } from '../pages/plataforma/commercial';
import { useShellActions } from './shellActions';
import { ImpersonationBanner } from './ImpersonationBanner';
import { rolePresets } from '../lib/permissions';
import { AlertBell, DndControl } from '../pages/administracao/avisos/AlertBell';
import { CriticalAlert } from './CriticalAlert';

const ROLE_LABEL: Record<string, string> = Object.fromEntries(Object.entries(rolePresets).map(([key, preset]) => [key, preset.label]));

export function AppLayout() {
  // Tabela de preços salva pela equipe NUVMI: aplicada antes das telas calcularem cobrança e impacto no plano.
  applyBillingRates(useSettings().data?.billingRates);
  const mobile = useIsMobile();
  const actions = useShellActions();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);

  // Atalho ⌘K / Ctrl+K para a busca.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); actions.openSearch(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [actions]);

  // Volta ao topo ao trocar de tela.
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior }); }, [location.pathname]);

  // Registro de páginas visitadas (Passo 4): só para quem tem a opção ligada no cadastro.
  const { data: who } = useSession();
  const logPages = !!who?.user.logPages;
  useEffect(() => {
    if (!logPages) return;
    const timer = window.setTimeout(() => { api.audit.trackPage(location.pathname, document.title.split(' · ')[0] || location.pathname).catch(() => {}); }, 400);
    return () => window.clearTimeout(timer);
  }, [location.pathname, logPages]);

  // A tela aberta é montada uma vez só, num nó fixo, e esse nó muda de moldura (computador ⇄ celular).
  // Assim, girar o celular ou redimensionar a janela no meio de um formulário não apaga o que foi digitado.
  const [host] = useState(() => { const node = document.createElement('div'); node.className = 'page-host'; return node; });
  // Tela que a pessoa não pode abrir (pelo endereço): mostra o aviso no lugar. O servidor também deve recusar os dados.
  const { data: session } = useSession();
  const me = useMyPermissions();
  const blocked = !!session && !allowedPath(location.pathname, session.user.platformAccess, me.can);
  return <>
    {createPortal(blocked
      ? <Missing title="Sem permissão para esta tela" description="Seu perfil de acesso não libera esta tela. Se precisar dela, fale com o administrador da sua empresa." base={HOME} label="Visão geral" />
      : <Outlet />, host)}
    {mobile
      ? <MobileShell mainRef={mainRef} actions={actions} host={host} />
      : <DesktopShell mainRef={mainRef} actions={actions} host={host} />}
    <CriticalAlert />
  </>;
}

/** Lugar da moldura onde entra a tela aberta. */
function PageSlot({ host }: { host: HTMLElement }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const slot = ref.current;
    if (!slot) return;
    slot.appendChild(host);
    return () => { if (host.parentNode === slot) slot.removeChild(host); };
  }, [host]);
  return <div className="page-slot" ref={ref} />;
}

type Actions = ReturnType<typeof useShellActions>;

const OPEN_KEY = 'nuvmi-vision-menu';

/** Grupos abertos do menu lateral: lembrados neste navegador; o grupo da tela aberta sempre abre. */
function useOpenGroups(groups: NavGroup[], active: string | null) {
  const [open, setOpen] = useState<Set<string>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(OPEN_KEY) || 'null');
      if (Array.isArray(saved)) return new Set(saved.map(String));
    } catch { /* sem armazenamento */ }
    return new Set(groups.filter(g => g.defaultOpen).map(g => g.id));
  });
  const owner = groups.find(g => g.items.some(item => item.to === active))?.id;
  useEffect(() => {
    if (owner) setOpen(current => current.has(owner) ? current : new Set(current).add(owner));
  }, [owner]);
  useEffect(() => {
    try { localStorage.setItem(OPEN_KEY, JSON.stringify([...open])); } catch { /* sem armazenamento */ }
  }, [open]);
  const toggle = (id: string) => setOpen(current => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  return { open, toggle, owner };
}

/** Câmeras da saúde que precisam de atenção (crítico ou atenção), sem as que estão em manutenção. */
function useHealthAttentionCount() {
  const { can } = useMyPermissions();
  const ready = useAfterPaint();
  const enabled = ready && can('health.view');
  const problems = useQuery({ queryKey: keys.collection('cameraProblems'), queryFn: () => api.list('cameraProblems'), enabled });
  const maints = useQuery({ queryKey: keys.collection('maintenances'), queryFn: () => api.list('maintenances'), enabled });
  if (!enabled) return 0;
  const now = nowIso();
  const list = (problems.data ?? []) as CameraProblem[], ms = (maints.data ?? []) as Maintenance[];
  return new Set(list.filter(p => !p.until && p.severity !== 'info' && !activeMaintenance(ms, p.cameraId, now)).map(p => p.cameraId)).size;
}

function NavEntry({ item, active, count }: { item: NavItem; active: boolean; count?: number }) {
  return (
    <NavLink to={item.to} end className={cx('nav-item', active && 'active')} aria-current={active ? 'page' : undefined} title={item.label}>
      <Icon name={item.icon} size={17} /><span>{item.label}</span>
      {!!count && <span className="nav-count">{count}</span>}
    </NavLink>
  );
}

function SidebarNav({ openCount }: { openCount: number }) {
  const location = useLocation();
  const { data: session } = useSession();
  const { can } = useMyPermissions();
  const groups = visibleGroups(session?.user.platformAccess, can);
  const top = topItems.filter(item => allowedItem(item, can));
  const active = activeNavItem(location.pathname, groups);
  const { open, toggle, owner } = useOpenGroups(groups, active);
  const toDecide = useRequestsToDecide().count;
  const healthCount = useHealthAttentionCount();
  return (
    <nav className="nav-scroll" aria-label="Módulos">
      <div className="nav-group nav-home">{top.map(item => <NavEntry key={item.to} item={item} active={active === item.to} />)}</div>
      {groups.map(group => {
        const expanded = open.has(group.id);
        const hasAlerts = group.items.some(item => item.to === '/alertas');
        return (
          <div className={cx('nav-group', 'nav-collapsible', expanded && 'is-open', owner === group.id && 'has-active')} key={group.id}>
            <button type="button" className="nav-group-toggle" aria-expanded={expanded} aria-controls={`nav-${group.id}`} title={group.hint} onClick={event => {
              const opening = !expanded;
              toggle(group.id);
              // Ao abrir um grupo no fim da lista, rola para mostrar os itens.
              if (opening) { const box = event.currentTarget.parentElement; requestAnimationFrame(() => box?.scrollIntoView({ block: 'nearest' })); }
            }}>
              <Icon name={group.icon} size={17} />
              <span className="nav-group-text">{group.label}</span>
              {hasAlerts && openCount > 0 && <span className="nav-count" aria-label={`${openCount} ocorrências em aberto`}>{openCount}</span>}
              <Icon name="chevron" size={14} />
            </button>
            <div className="nav-sub" id={`nav-${group.id}`} hidden={!expanded}>
              {group.items.map(item => (
                <NavEntry key={item.to} item={item} active={active === item.to} count={item.to === '/solicitacoes' ? toDecide : item.to === '/saude' ? healthCount : undefined} />
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

/** Avatar do topo: abre Meu perfil, Preferências e Sair. */
function AccountMenu({ name, initials: letters, role }: { name: string; initials: string; role: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const { logout } = useAuthActions();
  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); ref.current?.querySelector<HTMLButtonElement>('.topbar-profile')?.focus(); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    <div className="account-menu" ref={ref}>
      <button type="button" className="topbar-profile" aria-haspopup="menu" aria-expanded={open} aria-label={`Conta de ${name}`} onClick={() => setOpen(o => !o)}>
        <span className="avatar">{letters}</span>
        <span className="topbar-profile-text">{name}<span>{role}</span></span>
        <Icon name="chevron" size={12} />
      </button>
      {open && (
        <div className="account-popover" role="menu">
          <div className="account-popover-head"><strong>{name}</strong><span>{role}</span></div>
          {accountItems.map(item => (
            <Link key={item.to} to={item.to} role="menuitem" className="account-popover-item"><Icon name={item.icon} size={16} />{item.label}</Link>
          ))}
          <button type="button" role="menuitem" className="account-popover-item" onClick={async () => { setOpen(false); await logout(); navigate('/login'); }}>
            <Icon name="logout" size={16} />Sair
          </button>
        </div>
      )}
    </div>
  );
}

function useHeaderData() {
  const { data: profile } = useProfile();
  const { data: session } = useSession();
  const summary = useEventSummary();
  const { prefs } = usePrefs();
  // Aviso de integração não lido (webhook pausado) também acende o sino.
  const notices = useCollection('integrationNotices').data;
  const unreadNotice = notices.some(n => !n.readBy.includes(session?.user.id ?? ''));
  // Entrando como outro usuário: o topo mostra a pessoa que está sendo vista.
  const seeing = session?.impersonator ? session.user : null;
  const name = seeing?.name || profile?.name || '';
  return {
    name, initials: initials(name), role: seeing ? ROLE_LABEL[seeing.role] || seeing.role : ROLE_LABEL[prefs.role] || 'Administrador',
    company: profile?.company || '',
    open: summary.open,
    hasNew: summary.hasNew || unreadNotice
  };
}

function DesktopShell({ mainRef, actions, host }: { mainRef: React.RefObject<HTMLElement | null>; actions: Actions; host: HTMLElement }) {
  const header = useHeaderData();
  const { theme, toggle } = useTheme();
  const [params] = useSearchParams();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const unit = params.get('unit') || 'Todas as unidades';

  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  useEffect(() => { document.body.classList.toggle('menu-open', menuOpen); return () => document.body.classList.remove('menu-open'); }, [menuOpen]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  // Como na demonstração: mantém o item ativo do menu visível.
  useEffect(() => {
    document.querySelector('.nav-scroll .nav-item.active')?.scrollIntoView({ block: 'nearest' });
  }, [location.pathname]);

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link" onClick={e => { e.preventDefault(); mainRef.current?.focus(); }}>Pular para o conteúdo</a>
      <div className="mobile-backdrop" onClick={() => setMenuOpen(false)} />
      <aside className="sidebar" id="primary-nav" aria-label="Menu principal">
        <Link to={HOME} className="brand" aria-label="NUVMI Vision, visão geral"><Logo /></Link>
        <SidebarNav openCount={header.open} />
        <div className="sidebar-footer">
          <button className="sidebar-help btn-ghost" style={{ border: 0, padding: '5px 0', background: 'transparent' }} onClick={() => actions.openHelp(false)}>
            <Icon name="help" size={17} /><span>Ajuda e projeto</span>
          </button>
          <button className="theme-button" onClick={toggle} aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'} title="Alternar tema">
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
          </button>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button mobile-menu" onClick={() => setMenuOpen(o => !o)} aria-label="Abrir menu principal" aria-controls="primary-nav" aria-expanded={menuOpen}>
              <Icon name="menu" size={20} />
            </button>
            <button className="workspace-select" onClick={actions.selectUnit}><Icon name="building" size={16} /><span>{unit}</span><Icon name="chevron" size={12} /></button>
            {api.mode === 'mock' && <><span className="topbar-divider" /><span className="environment-label">DEMONSTRAÇÃO</span></>}
          </div>
          <div className="topbar-right">
            <button className="global-search-trigger" onClick={actions.openSearch} aria-label="Pesquisar no sistema"><Icon name="search" size={16} /><span>Buscar no sistema</span><kbd>⌘ K</kbd></button>
            <DndControl />
            <AlertBell hasNew={header.hasNew} mobile={false} />
            <span className="topbar-divider" />
            <AccountMenu name={header.name} initials={header.initials} role={header.role} />
          </div>
        </header>
        <ImpersonationBanner />
        <main className="content" id="main" tabIndex={-1} ref={mainRef}>
          <PageSlot host={host} />
          <footer className="app-footer">
            <span>NUVMI Vision © 2026 · Videomonitoramento inteligente em nuvem.</span>
            <span className="app-footer-links"><Link to="/design-system">Sistema de design</Link><Link to="/mapa-de-telas">Mapa de telas</Link></span>
          </footer>
        </main>
      </div>
    </div>
  );
}

function MobileShell({ mainRef, actions, host }: { mainRef: React.RefObject<HTMLElement | null>; actions: Actions; host: HTMLElement }) {
  const header = useHeaderData();
  const location = useLocation();
  const active = tabForPath(location.pathname);
  const { can } = useMyPermissions();
  const tabs = mobileTabs.filter(t => allowedItem(t, can));
  return (
    <div className="mobile-surface">
      <a href="#main" className="skip-link" onClick={e => { e.preventDefault(); mainRef.current?.focus(); }}>Pular para o conteúdo</a>
      <header className="m-topbar">
        <Link className="m-brand" to={HOME} aria-label="NUVMI Vision, início"><Logo /></Link>
        <div className="m-top-actions">
          <button className="icon-button" onClick={actions.openSearch} aria-label="Pesquisar telas e câmeras"><Icon name="search" size={21} /></button>
          <AlertBell hasNew={header.hasNew} mobile />
          <Link className="m-profile-link" to="/perfil" aria-label={`Meu perfil, ${header.name}`}><span className="avatar">{header.initials}</span></Link>
        </div>
      </header>
      <ImpersonationBanner />
      <main className="m-content" id="main" tabIndex={-1} ref={mainRef}>
        <PageSlot host={host} />
        <footer className="m-footer">
          <span>NUVMI Vision Mobile</span>
          <button onClick={() => actions.openHelp(true)}>{api.mode === 'mock' ? 'Demonstração' : 'Ajuda'} <Icon name="info" size={13} /></button>
        </footer>
      </main>
      <nav className="m-bottom-nav" aria-label="Navegação principal">
        {tabs.map(t => (
          <Link key={t.to} to={t.to} className={cx('m-bottom-item', active === t.to && 'is-active')} aria-current={active === t.to ? 'page' : undefined}>
            <span className="m-tab-icon">
              <Icon name={t.icon} size={22} />
              {t.to === '/alertas' && header.open > 0 && <span className="m-tab-count" aria-label={`${header.open} eventos em aberto`}>{header.open > 99 ? '99+' : header.open}</span>}
            </span>
            <span>{t.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
