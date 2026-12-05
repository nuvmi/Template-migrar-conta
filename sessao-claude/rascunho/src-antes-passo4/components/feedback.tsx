// Janelas (modal), confirmações e avisos (toast). Mesma marcação da demonstração.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router';
import { Button, Icon } from './ui';

export type ToastTone = 'info' | 'success' | 'warning' | 'danger';

export interface ModalOptions { title: string; body: ReactNode; footer?: ReactNode; wide?: boolean }
export interface ConfirmOptions { title: string; body: string; label?: string; danger?: boolean; onConfirm: () => void | Promise<void> }

interface Feedback {
  toast(message: string, tone?: ToastTone): void;
  openModal(options: ModalOptions): void;
  closeModal(): void;
  confirm(options: ConfirmOptions): void;
}

const FeedbackContext = createContext<Feedback | null>(null);

export function useFeedback() {
  const value = useContext(FeedbackContext);
  if (!value) throw new Error('useFeedback precisa estar dentro de <FeedbackProvider>.');
  return value;
}

interface ToastItem { id: number; message: string; tone: ToastTone }

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [modal, setModal] = useState<ModalOptions | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const lastFocus = useRef<HTMLElement | null>(null);
  const counter = useRef(0);
  const location = useLocation();

  const closeModal = useCallback(() => {
    setModal(null);
    const target = lastFocus.current;
    lastFocus.current = null;
    if (target && document.contains(target)) requestAnimationFrame(() => target.focus({ preventScroll: true }));
  }, []);

  const value = useMemo<Feedback>(() => ({
    toast(message, tone = 'info') {
      const id = ++counter.current;
      setToasts(list => [...list, { id, message, tone }]);
      setTimeout(() => setToasts(list => list.filter(t => t.id !== id)), 6500);
    },
    openModal(options) {
      if (!lastFocus.current) lastFocus.current = document.activeElement as HTMLElement | null;
      setModal(options);
    },
    closeModal,
    confirm({ title, body, label = 'Confirmar', danger = false, onConfirm }) {
      if (!lastFocus.current) lastFocus.current = document.activeElement as HTMLElement | null;
      setModal({
        title,
        body: <p>{body}</p>,
        footer: <>
          <Button onClick={closeModal}>Cancelar</Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={() => { closeModal(); void onConfirm(); }}>{label}</Button>
        </>
      });
    }
  }), [closeModal]);

  // Fecha a janela ao trocar de tela.
  useEffect(() => { setModal(null); lastFocus.current = null; }, [location.pathname]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {modal && createPortal(<ModalView options={modal} onClose={closeModal} />, document.body)}
      {createPortal(
        <div className="toast-stack" aria-live="polite">
          {toasts.map(t => (
            <div key={t.id} className={`toast toast-${t.tone}`} role="status">
              <Icon name={t.tone === 'danger' ? 'alert' : t.tone === 'success' ? 'checkCircle' : 'info'} size={18} />
              <span>{t.message}</span>
              <button className="icon-button" aria-label="Dispensar notificação" onClick={() => setToasts(list => list.filter(x => x.id !== t.id))}><Icon name="x" size={14} /></button>
            </div>
          ))}
        </div>,
        document.body
      )}
    </FeedbackContext.Provider>
  );
}

function ModalView({ options, onClose }: { options: ModalOptions; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    const first = ref.current?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea,button');
    requestAnimationFrame(() => first?.focus());
    return () => { document.body.style.overflow = ''; };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { onClose(); return; }
      if (event.key !== 'Tab' || !ref.current) return;
      const items = [...ref.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]')]
        .filter(x => x.getClientRects().length);
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={ref} className={`modal ${options.wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <header className="modal-header">
          <h2 id="modal-title">{options.title}</h2>
          <button className="icon-button" onClick={onClose} aria-label="Fechar janela"><Icon name="x" size={20} /></button>
        </header>
        <div className="modal-body">{options.body}</div>
        <footer className="modal-footer">{options.footer}</footer>
      </section>
    </div>
  );
}
