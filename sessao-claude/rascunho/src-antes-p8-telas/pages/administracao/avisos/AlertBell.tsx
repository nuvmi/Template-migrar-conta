// Sino do topo com "Não perturbe" (Passo 3). Montado no AppLayout.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { api } from '../../../api';
import { useMyAlertPrefs } from '../../../api/hooks';
import type { AlertPrefs } from '../../../api/types';
import { useFeedback } from '../../../components/feedback';
import { Badge, Button, EmptyState, Icon } from '../../../components/ui';
import { useVisibleCameras } from '../../../hooks/useVisibleCameras';
import { useVisibleEvents } from '../../../hooks/useVisibleEvents';
import { dndActive, dndOptions, dndUntilFrom } from '../../../lib/alertPrefs';
import { cx } from '../../../lib/core';
import { brClock, brDay, nowIso } from '../../../lib/dates';
import { stopAlertSound } from '../../../lib/sound';

/** "Agora" que se atualiza sozinho (para o "Não perturbe" acabar na hora certa). */
function useNow(ms = 15_000) {
  const [now, setNow] = useState(nowIso);
  useEffect(() => { const t = setInterval(() => setNow(nowIso()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** "até 16:15", "até amanhã 08:00" ou "até você desligar". */
export function dndLabel(until: AlertPrefs['dndUntil'], now: string) {
  if (until === 'forever') return 'até você desligar';
  if (!until) return '';
  return brDay(until) === brDay(now) ? `até ${brClock(until)}` : `até amanhã, ${brClock(until)}`;
}

/** Estado e ações do "Não perturbe". */
export function useDnd() {
  const { data: prefs, save, isSaving } = useMyAlertPrefs();
  const { toast } = useFeedback();
  const now = useNow();
  const active = !!prefs && dndActive(prefs, now);
  return {
    active, isSaving, label: active ? dndLabel(prefs!.dndUntil, now) : '',
    async turnOn(minutes: number | null) {
      try {
        const next = await save({ dndUntil: dndUntilFrom(nowIso(), minutes) });
        stopAlertSound();
        toast(`Não perturbe ligado ${dndLabel(next.dndUntil, nowIso())}. Pop-ups e sons ficam em silêncio.`, 'success');
      } catch { toast('Não foi possível ligar o Não perturbe.', 'danger'); }
    },
    async turnOff() {
      try { await save({ dndUntil: null }); toast('Não perturbe desligado.', 'success'); }
      catch { toast('Não foi possível desligar o Não perturbe.', 'danger'); }
    }
  };
}

/** Ícone do sino; com "Não perturbe" ativo, leva o alto-falante cortado por cima. */
function BellIcon({ muted, size }: { muted: boolean; size: number }) {
  return (
    <span className={cx('av-bell', muted && 'is-muted')}>
      <Icon name="bell" size={size} />
      {muted && <span className="av-bell-mute"><Icon name="volumeOff" size={11} /></span>}
    </span>
  );
}

/** Botão do sino do topo. Abre a janela de ocorrências com o "Não perturbe" e o link para configurar. */
export function AlertBell({ hasNew, mobile }: { hasNew: boolean; mobile: boolean }) {
  const { openModal } = useFeedback();
  const dnd = useDnd();
  const open = () => openModal({
    title: 'Sua atenção faz a diferença',
    body: <BellPanel />,
    footer: <>
      <Button to="/preferencias/avisos" icon="settings" variant="ghost">Configurar avisos</Button>
      <Button to="/alertas" variant="primary">Ver central de alertas</Button>
    </>
  });
  const label = dnd.active ? `Abrir notificações. Não perturbe ligado ${dnd.label}` : 'Abrir notificações';
  return (
    <button className="icon-button" onClick={open} aria-label={label} title={dnd.active ? `Não perturbe ${dnd.label}` : undefined}>
      <BellIcon muted={dnd.active} size={mobile ? 21 : 19} />
      {hasNew && !dnd.active && <span className="notification-dot" />}
    </button>
  );
}

function BellPanel() {
  const dnd = useDnd();
  const { data: events } = useVisibleEvents();
  const { data: cameras } = useVisibleCameras();
  const open = events.filter(x => x.status !== 'resolved');
  return <>
    <div className={cx('av-dnd-box', dnd.active && 'is-on')}>
      <span className="av-dnd-icon"><Icon name={dnd.active ? 'volumeOff' : 'volume'} size={17} /></span>
      <span className="av-dnd-text">
        <strong>{dnd.active ? `Não perturbe ${dnd.label}` : 'Não perturbe desligado'}</strong>
        <small>{dnd.active ? 'Pop-ups e sons em silêncio. Críticas bloqueadas pelo administrador continuam.' : 'Silencia pop-ups e sons por um tempo.'}</small>
      </span>
      <span className="av-dnd-actions">
        {dnd.active
          ? <Button onClick={dnd.turnOff} disabled={dnd.isSaving}>Desligar</Button>
          : dndOptions.map(o => <Button key={String(o.minutes)} variant="ghost" onClick={() => dnd.turnOn(o.minutes)} disabled={dnd.isSaving}>{o.minutes === null ? 'Até desligar' : o.label.replace('minutos', 'min')}</Button>)}
      </span>
    </div>
    {open.length ? (
      <div className="notification-list">
        {open.map(x => (
          <Link key={x.id} to={`/alertas/${x.id}`}>
            <div className="justify-between"><h3>{x.title}</h3><Badge tone={x.severity === 'critical' ? 'danger' : x.severity === 'warning' ? 'warning' : 'info'}>{x.severity === 'critical' ? 'Crítica' : x.severity === 'warning' ? 'Atenção' : 'Informativa'}</Badge></div>
            <p>{x.time} · {cameras.find(c => c.id === x.cameraId)?.name || 'Câmera'}{api.mode === 'mock' ? ' · Evento demonstrativo' : ''}</p>
          </Link>
        ))}
      </div>
    ) : <EmptyState title="Tudo em dia" description="Nenhum alerta aberto." />}
  </>;
}

/** Controle "Não perturbe" ao lado do sino (computador). */
export function DndControl() {
  const dnd = useDnd();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => { setOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); ref.current?.querySelector<HTMLButtonElement>('.av-dnd-trigger')?.focus(); }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>('.av-dnd-menu [role=menuitem]')?.focus());
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const pick = async (fn: () => Promise<void>) => { setOpen(false); await fn(); };
  return (
    <div className="av-dnd" ref={ref}>
      <button type="button" className={cx('av-dnd-trigger', dnd.active && 'is-on')} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}
        aria-label={dnd.active ? `Não perturbe ligado ${dnd.label}` : 'Não perturbe desligado'}>
        <Icon name={dnd.active ? 'volumeOff' : 'volume'} size={15} />
        <span className="av-dnd-trigger-text">Não perturbe<span> · {dnd.active ? dnd.label.replace('até você desligar', 'ligado') : 'desligado'}</span></span>
      </button>
      {open && (
        <div className="account-popover av-dnd-menu" role="menu" aria-label="Não perturbe">
          <div className="account-popover-head"><strong>Não perturbe</strong><span>Pop-ups e sons em silêncio. As críticas bloqueadas continuam.</span></div>
          {dnd.active && <button type="button" role="menuitem" className="account-popover-item" onClick={() => pick(dnd.turnOff)}><Icon name="volume" size={16} />Desligar agora</button>}
          {dndOptions.map(o => (
            <button key={String(o.minutes)} type="button" role="menuitem" className="account-popover-item" onClick={() => pick(() => dnd.turnOn(o.minutes))}>
              <Icon name={o.minutes === null ? 'volumeOff' : 'clock'} size={16} />{o.minutes === null ? 'Até eu desligar' : `Por ${o.label}`}
            </button>
          ))}
          <Link role="menuitem" className="account-popover-item" to="/preferencias/avisos"><Icon name="settings" size={16} />Configurar avisos</Link>
        </div>
      )}
    </div>
  );
}
