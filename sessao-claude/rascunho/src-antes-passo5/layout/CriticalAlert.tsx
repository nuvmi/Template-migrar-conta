// Pop-up de ocorrência crítica (Passo 3). Abre sozinho quando chega uma ocorrência crítica nova,
// conforme as preferências de aviso da pessoa (tela, som, horário de silêncio, "Não perturbe").
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';
import { api } from '../api';
import { useAlertActions, useCollection, useMyAlertPrefs, useSession } from '../api/hooks';
import type { VmsEvent } from '../api/types';
import { CameraTile } from '../components/CameraTile';
import { useFeedback } from '../components/feedback';
import { Badge, Button, Icon } from '../components/ui';
import { useMyPermissions } from '../hooks/usePermissions';
import { useHiddenCameraIds } from '../hooks/useVisibleEvents';
import { falseReasons } from '../lib/alarmRules';
import { criticalLocked, defaultPrefs, deliveryChannels } from '../lib/alertPrefs';
import { cx } from '../lib/core';
import { brClock, brDate, nowIso } from '../lib/dates';
import { playAlertSound, stopAlertSound } from '../lib/sound';

export function CriticalAlert() {
  const { data: session } = useSession();
  const { data: prefs } = useMyAlertPrefs();
  const { data: policies } = useCollection('alertPolicies');
  const hidden = useHiddenCameraIds();
  const [queue, setQueue] = useState<VmsEvent[]>([]);

  // As preferências mais recentes, lidas na hora em que a ocorrência chega.
  const latest = useRef({ prefs, session, policies, hidden });
  latest.current = { prefs, session, policies, hidden };

  useEffect(() => {
    const off = api.subscribe(message => {
      if (message.type === 'event.updated') {
        const ev = message.event;
        setQueue(q => (ev.status === 'new' ? q.map(x => (x.id === ev.id ? ev : x)) : q.filter(x => x.id !== ev.id)));
        return;
      }
      if (message.type !== 'event.created') return;
      const ev = message.event;
      if (ev.severity !== 'critical' || ev.status !== 'new') return;
      const { prefs: p, session: s, policies: list, hidden: h } = latest.current;
      if (!s?.user || (ev.cameraId && h.has(ev.cameraId))) return;
      const role = s.user.role, policy = list.find(x => x.id === s.user.companyId) ?? null;
      const mine = p ?? defaultPrefs(s.user.id ?? '', role, policy);
      const now = nowIso();
      const reach = deliveryChannels(mine, 'critical', { hhmm: brClock(now), nowIso: now, locked: criticalLocked(policy, role) });
      const screen = reach.includes('screen');
      if (reach.includes('sound')) playAlertSound(mine.sounds.critical, mine.volume, { repeat: screen && mine.repeatUntilOpened });
      if (screen) setQueue(q => (q.some(x => x.id === ev.id) ? q : [...q, ev]));
    });
    return () => { off(); stopAlertSound(); };
  }, []);

  useEffect(() => { if (!queue.length) stopAlertSound(); }, [queue.length]);

  if (!queue.length) return null;
  return createPortal(
    <CriticalDialog key={queue[0].id} event={queue[0]} more={queue.length - 1}
      onDismiss={id => setQueue(q => q.filter(x => x.id !== id))} onDismissAll={() => setQueue([])} />,
    document.body
  );
}

function CriticalDialog({ event, more, onDismiss, onDismissAll }: { event: VmsEvent; more: number; onDismiss: (id: string) => void; onDismissAll: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const { toast } = useFeedback();
  const { can } = useMyPermissions();
  const { classify } = useAlertActions();
  const { data: cameras } = useCollection('cameras');
  const [step, setStep] = useState<'main' | 'reason'>('main');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const camera = cameras.find(c => c.id === event.cameraId);
  const handle = can('events.handle');
  const titleId = `av-critical-title-${event.id}`, descId = `av-critical-desc-${event.id}`;

  // Foco: guarda onde estava, foca o primeiro botão de ação e devolve o foco ao fechar.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    return () => { if (before && document.contains(before) && !document.querySelector('.av-critical')) requestAnimationFrame(() => before.focus({ preventScroll: true })); };
  }, []);
  useEffect(() => {
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(step === 'reason' ? 'input[type=radio]' : '[data-autofocus]')?.focus());
  }, [step]);

  const close = () => { stopAlertSound(); onDismiss(event.id); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
      if (e.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]')].filter(x => x.getClientRects().length);
      const first = items[0], last = items[items.length - 1];
      if (!ref.current.contains(document.activeElement)) { e.preventDefault(); first?.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const go = (to: string) => { close(); navigate(to); };

  async function mark(kind: 'confirmed' | 'false_positive') {
    setBusy(true);
    try {
      await classify(event.id, kind, kind === 'false_positive' ? reason : undefined);
      toast(kind === 'confirmed' ? 'Ocorrência confirmada.' : `Marcada como falso positivo (${reason.toLowerCase()}).`, 'success');
      close();
    } catch (error) {
      toast(error instanceof Error && error.message ? error.message : 'Não foi possível classificar. Tente novamente.', 'danger');
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop av-critical-backdrop">
      <section ref={ref} className="modal modal-wide av-critical" role="alertdialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId}
        onPointerDown={stopAlertSound} onKeyDown={stopAlertSound}>
        <header className="av-critical-head">
          <span className="av-critical-icon"><Icon name="alert" size={20} /></span>
          <div className="av-critical-heading">
            <span className="av-critical-eyebrow">Ocorrência crítica{more > 0 && <span className="av-critical-more">+{more} {more === 1 ? 'ocorrência' : 'ocorrências'}</span>}</span>
            <h2 id={titleId}>{event.title}</h2>
          </div>
          <button type="button" className="icon-button" onClick={close} aria-label="Fechar aviso"><Icon name="x" size={20} /></button>
        </header>

        <div className="modal-body av-critical-body">
          {step === 'main' ? (
            <div className="av-critical-grid">
              <div className="av-critical-scene"><CameraTile camera={camera} link={false} compact detection={api.mode === 'mock'} /></div>
              <div className="av-critical-info">
                <dl className="av-critical-facts">
                  <div><dt>Câmera</dt><dd>{camera ? <>{camera.name}<small>{camera.unit}</small></> : 'Câmera não informada'}</dd></div>
                  <div><dt>Hora</dt><dd>{event.time}<small>{brDate(event.date)}</small></dd></div>
                  <div><dt>Prioridade</dt><dd><Badge tone="danger">Crítica</Badge></dd></div>
                  {event.area && <div><dt>Área</dt><dd>{event.area}</dd></div>}
                </dl>
                <p id={descId} className="av-critical-desc">{event.description || 'Ocorrência crítica detectada.'}</p>
                {!handle && <p className="av-critical-note"><Icon name="info" size={14} />Seu perfil não classifica ocorrências. Avise quem trata.</p>}
              </div>
            </div>
          ) : (
            <fieldset className="av-reasons">
              <legend id={descId}>Por que é um falso positivo?</legend>
              <div className="av-reason-grid">
                {falseReasons.map(r => (
                  <label key={r} className={cx('av-reason', reason === r && 'active')}>
                    <input type="radio" name="av-false-reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
                    <span>{r}</span>
                  </label>
                ))}
              </div>
              <p className="av-hint"><Icon name="info" size={14} />O motivo ajuda a ajustar a regra que gerou o disparo.</p>
            </fieldset>
          )}
        </div>

        <footer className="modal-footer av-critical-actions">
          {step === 'main' ? <>
            <span className="av-critical-links">
              <Button icon="video" onClick={() => go(`/ao-vivo?camera=${encodeURIComponent(event.cameraId)}`)} data-autofocus={handle ? undefined : true}>Ver ao vivo</Button>
              <Button variant="ghost" icon="external" onClick={() => go(`/alertas/${event.id}`)}>Abrir ocorrência</Button>
              {more > 0 && <Button variant="ghost" onClick={onDismissAll}>Fechar todas</Button>}
            </span>
            {handle && <span className="av-critical-handle">
              <Button onClick={() => setStep('reason')} disabled={busy}>Falso positivo</Button>
              <Button variant="danger" icon="check" onClick={() => mark('confirmed')} disabled={busy} data-autofocus>Confirmar</Button>
            </span>}
          </> : <>
            <Button variant="ghost" onClick={() => { setStep('main'); setReason(''); }} disabled={busy}>Voltar</Button>
            <Button variant="primary" onClick={() => mark('false_positive')} disabled={!reason || busy}>Marcar como falso positivo</Button>
          </>}
        </footer>
      </section>
    </div>
  );
}
