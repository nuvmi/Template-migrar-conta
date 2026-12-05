// Permissões de quem está logado. A regra "ninguém dá mais acesso do que tem" usa esta lista.
import { useMemo } from 'react';
import { api } from '../api';
import { useSession } from '../api/hooks';
import { effectivePermissions } from '../lib/permissions';
import { usePrefs } from './prefs';

export function useMyPermissions() {
  const { data: session } = useSession();
  const { prefs } = usePrefs();
  return useMemo(() => {
    const user = session?.user;
    // Nos dados de exemplo dá para "ver o sistema como" outro perfil (Preferências), para testar as travas.
    // Ignorado enquanto o suporte está "entrando como" alguém: aí valem as permissões da pessoa.
    if (user && api.mode === 'mock' && prefs.role !== 'admin' && !session?.impersonator) {
      const list = effectivePermissions({ role: prefs.role });
      return { list, can: (id: string) => list.includes(id), userId: user.id ?? null, tier: user.tier ?? null, impersonating: false };
    }
    const list = user ? (user.permissions ?? effectivePermissions({ role: user.role, publicSecurity: user.publicSecurity })) : [];
    return { list, can: (id: string) => list.includes(id), userId: user?.id ?? null, tier: user?.tier ?? null, impersonating: !!session?.impersonator };
  }, [session, prefs.role]);
}
