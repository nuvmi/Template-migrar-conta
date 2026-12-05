// Dados de exemplo da busca (Passo 8): buscas recentes e uma salva do perfil da demonstração.
// Os resultados não são guardados: a busca roda de novo a partir dos parâmetros (ver src/lib/search.ts).
import type { SearchRecord } from './types';

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00-03:00`).toISOString();

export const seedSearches: SearchRecord[] = [
  { id: 'bs-01', userId: 'usr-01', companyId: 'emp-01', kind: 'description', label: 'SUV escuro', params: JSON.stringify({ text: 'SUV escuro', preset: 'today' }), at: at('2026-12-01', '14:58'), saved: false, name: '', watchEntryId: null },
  { id: 'bs-02', userId: 'usr-01', companyId: 'emp-01', kind: 'plates', label: 'ABC1D23', params: JSON.stringify({ plates: ['ABC1D23'], preset: '7d' }), at: at('2026-12-01', '14:20'), saved: false, name: '', watchEntryId: null },
  { id: 'bs-03', userId: 'usr-01', companyId: 'emp-01', kind: 'description', label: 'portão aberto à noite', params: JSON.stringify({ text: 'portão aberto à noite', preset: '7d' }), at: at('2026-11-30', '08:10'), saved: true, name: 'Portão aberto de madrugada', watchEntryId: null }
];
