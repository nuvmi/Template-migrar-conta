// Preferências deste navegador (tema, perfil de acesso simulado, lembrar e-mail). Não vão para o servidor.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Role } from '../api/types';
import { validateEmail } from '../lib/core';

export interface Prefs { theme: 'light' | 'dark'; role: Role; rememberEmail: boolean; loginEmail: string }

const KEY = 'nuvmi-vision-prefs';
const DEFAULTS: Prefs = { theme: 'light', role: 'admin', rememberEmail: false, loginEmail: '' };

function load(): Prefs {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Prefs>;
    const remember = !!(saved.rememberEmail && validateEmail(saved.loginEmail));
    return {
      theme: saved.theme === 'dark' ? 'dark' : 'light',
      role: (['coordinator', 'operator', 'viewer', 'resident', 'technician'] as const).find(r => r === saved.role) ?? 'admin',
      rememberEmail: remember,
      loginEmail: remember ? String(saved.loginEmail) : ''
    };
  } catch { return DEFAULTS; }
}

const PrefsContext = createContext<{ prefs: Prefs; setPrefs: (patch: Partial<Prefs>) => void } | null>(null);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, set] = useState(load);
  useEffect(() => {
    document.documentElement.dataset.theme = prefs.theme;
    try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* sem armazenamento */ }
  }, [prefs]);
  const value = useMemo(() => ({ prefs, setPrefs: (patch: Partial<Prefs>) => set(p => ({ ...p, ...patch })) }), [prefs]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  const value = useContext(PrefsContext);
  if (!value) throw new Error('usePrefs precisa estar dentro de <PrefsProvider>.');
  return value;
}

export function useTheme() {
  const { prefs, setPrefs } = usePrefs();
  return { theme: prefs.theme, toggle: () => setPrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' }) };
}
