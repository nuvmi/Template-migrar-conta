// Blocos e apartamentos do condomínio, gerados a partir de poucas escolhas (sem React, testado em housing.test.ts).
import type { Block, Housing, HousingConfig } from '../api/types';

export const HOUSING_LIMITS = { blocks: 60, floors: 60, perFloor: 20, apartments: 5000 } as const;

export const defaultHousingConfig = (): HousingConfig => ({ naming: 'letters', start: 'A', end: 'B', prefixBlock: true, floors: 4, perFloor: 4 });

const isLetter = (v: string) => /^[A-Z]$/.test(v);
const isNumber = (v: string) => /^\d{1,3}$/.test(v);

/** Nomes dos blocos, do primeiro ao último ("A" a "D" → A, B, C, D). Vazio se a configuração for inválida. */
export function blockNames(config: Pick<HousingConfig, 'naming' | 'start' | 'end'>): string[] {
  const start = config.start.trim().toUpperCase(), end = config.end.trim().toUpperCase();
  if (config.naming === 'letters') {
    if (!isLetter(start) || !isLetter(end) || start > end) return [];
    return Array.from({ length: end.charCodeAt(0) - start.charCodeAt(0) + 1 }, (_, i) => String.fromCharCode(start.charCodeAt(0) + i));
  }
  if (!isNumber(start) || !isNumber(end) || Number(start) > Number(end)) return [];
  return Array.from({ length: Number(end) - Number(start) + 1 }, (_, i) => String(Number(start) + i));
}

/** Números dos apartamentos: andar + posição (101, 102… 201…). */
export function apartmentNumbers(floors: number, perFloor: number): string[] {
  const out: string[] = [];
  for (let f = 1; f <= floors; f++) for (let a = 1; a <= perFloor; a++) out.push(String(f * 100 + a));
  return out;
}

/** O que está errado na configuração (ou null). */
export function housingProblem(config: HousingConfig): string | null {
  const names = blockNames(config);
  if (!names.length) return config.naming === 'letters'
    ? 'Use uma letra de A a Z no primeiro e no último bloco, em ordem.'
    : 'Use números de 0 a 999 no primeiro e no último bloco, em ordem.';
  if (names.length > HOUSING_LIMITS.blocks) return `No máximo ${HOUSING_LIMITS.blocks} blocos.`;
  if (!Number.isInteger(config.floors) || config.floors < 1 || config.floors > HOUSING_LIMITS.floors) return `Informe de 1 a ${HOUSING_LIMITS.floors} andares.`;
  if (!Number.isInteger(config.perFloor) || config.perFloor < 1 || config.perFloor > HOUSING_LIMITS.perFloor) return `Informe de 1 a ${HOUSING_LIMITS.perFloor} apartamentos por andar.`;
  const total = names.length * config.floors * config.perFloor;
  if (total > HOUSING_LIMITS.apartments) return `Seriam ${total} apartamentos; o limite é ${HOUSING_LIMITS.apartments}.`;
  return null;
}

/** Gera os blocos e apartamentos. Lança erro se a configuração for inválida (confira antes com housingProblem). */
export function generateHousing(config: HousingConfig): Housing {
  const problem = housingProblem(config);
  if (problem) throw new Error(problem);
  const numbers = apartmentNumbers(config.floors, config.perFloor);
  const blocks: Block[] = blockNames(config).map(name => ({
    id: `blk-${name.toLowerCase()}`,
    name: `Bloco ${name}`,
    apartments: numbers.map(n => (config.prefixBlock ? `${name}-${n}` : n))
  }));
  return { config: { ...config, start: config.start.trim().toUpperCase(), end: config.end.trim().toUpperCase() }, blocks };
}

export const apartmentCount = (housing: Housing | null | undefined) => housing?.blocks.reduce((t, b) => t + b.apartments.length, 0) ?? 0;

/** "Bloco A · A-101" (ou "—"). */
export function apartmentLabel(housing: Housing | null | undefined, apartment: { blockId: string; number: string } | null | undefined) {
  if (!apartment) return '—';
  const block = housing?.blocks.find(b => b.id === apartment.blockId);
  return block ? `${block.name} · ${apartment.number}` : apartment.number;
}

/** O apartamento existe nos blocos do condomínio? */
export function hasApartment(housing: Housing | null | undefined, apartment: { blockId: string; number: string } | null | undefined) {
  if (!apartment) return false;
  return !!housing?.blocks.some(b => b.id === apartment.blockId && b.apartments.includes(apartment.number));
}

/** "32 apartamentos em 2 blocos" (ou "" sem blocos). */
export function housingSummary(housing: Housing | null | undefined) {
  const blocks = housing?.blocks.length ?? 0;
  if (!blocks) return '';
  const total = apartmentCount(housing);
  return `${total.toLocaleString('pt-BR')} ${total === 1 ? 'apartamento' : 'apartamentos'} em ${blocks} ${blocks === 1 ? 'bloco' : 'blocos'}`;
}
