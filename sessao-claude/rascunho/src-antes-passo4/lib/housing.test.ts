import { describe, expect, it } from 'vitest';
import type { HousingConfig } from '../api/types';
import {
  HOUSING_LIMITS, apartmentCount, apartmentLabel, apartmentNumbers, blockNames, defaultHousingConfig, generateHousing, hasApartment, housingProblem, housingSummary
} from './housing';

const cfg = (patch: Partial<HousingConfig> = {}): HousingConfig => ({ ...defaultHousingConfig(), ...patch });

describe('blockNames', () => {
  it('letras em ordem, aceitando minúsculas e espaços', () => {
    expect(blockNames({ naming: 'letters', start: 'A', end: 'D' })).toEqual(['A', 'B', 'C', 'D']);
    expect(blockNames({ naming: 'letters', start: ' b ', end: 'c' })).toEqual(['B', 'C']);
    expect(blockNames({ naming: 'letters', start: 'C', end: 'C' })).toEqual(['C']);
  });
  it('números em ordem, sem zeros à esquerda no nome', () => {
    expect(blockNames({ naming: 'numbers', start: '1', end: '3' })).toEqual(['1', '2', '3']);
    expect(blockNames({ naming: 'numbers', start: '09', end: '11' })).toEqual(['9', '10', '11']);
  });
  it('faixa inválida dá lista vazia', () => {
    expect(blockNames({ naming: 'letters', start: 'D', end: 'A' })).toEqual([]);
    expect(blockNames({ naming: 'letters', start: 'AA', end: 'B' })).toEqual([]);
    expect(blockNames({ naming: 'letters', start: '1', end: '3' })).toEqual([]);
    expect(blockNames({ naming: 'letters', start: '', end: 'B' })).toEqual([]);
    expect(blockNames({ naming: 'numbers', start: '5', end: '2' })).toEqual([]);
    expect(blockNames({ naming: 'numbers', start: 'A', end: 'B' })).toEqual([]);
    expect(blockNames({ naming: 'numbers', start: '1', end: '1000' })).toEqual([]);
    expect(blockNames({ naming: 'numbers', start: '-1', end: '2' })).toEqual([]);
  });
});

describe('apartmentNumbers', () => {
  it('andar + posição', () => {
    expect(apartmentNumbers(2, 3)).toEqual(['101', '102', '103', '201', '202', '203']);
    expect(apartmentNumbers(1, 1)).toEqual(['101']);
    expect(apartmentNumbers(0, 4)).toEqual([]);
  });
});

describe('generateHousing', () => {
  it('letras com o nome do bloco no número', () => {
    const h = generateHousing(cfg({ naming: 'letters', start: 'A', end: 'B', prefixBlock: true, floors: 2, perFloor: 2 }));
    expect(h.blocks.map(b => [b.id, b.name])).toEqual([['blk-a', 'Bloco A'], ['blk-b', 'Bloco B']]);
    expect(h.blocks[0].apartments).toEqual(['A-101', 'A-102', 'A-201', 'A-202']);
    expect(h.blocks[1].apartments[0]).toBe('B-101');
    expect(apartmentCount(h)).toBe(8);
  });
  it('números sem prefixo', () => {
    const h = generateHousing(cfg({ naming: 'numbers', start: '1', end: '3', prefixBlock: false, floors: 3, perFloor: 2 }));
    expect(h.blocks.map(b => b.id)).toEqual(['blk-1', 'blk-2', 'blk-3']);
    expect(h.blocks[1]).toMatchObject({ name: 'Bloco 2', apartments: ['101', '102', '201', '202', '301', '302'] });
    expect(apartmentCount(h)).toBe(18);
  });
  it('números com prefixo', () => {
    const h = generateHousing(cfg({ naming: 'numbers', start: '10', end: '10', prefixBlock: true, floors: 1, perFloor: 2 }));
    expect(h.blocks[0].apartments).toEqual(['10-101', '10-102']);
  });
  it('guarda a configuração normalizada', () => {
    const h = generateHousing(cfg({ start: ' a', end: 'c ' }));
    expect(h.config).toMatchObject({ start: 'A', end: 'C' });
  });
  it('configuração inválida lança erro com a mesma mensagem de housingProblem', () => {
    const bad = cfg({ start: 'C', end: 'A' });
    expect(housingProblem(bad)).toMatch(/letra/);
    expect(() => generateHousing(bad)).toThrow(housingProblem(bad)!);
    expect(housingProblem(cfg({ naming: 'numbers', start: '3', end: '1' }))).toMatch(/números/);
  });
});

describe('housingProblem: limites', () => {
  it('aceita a configuração padrão', () => { expect(housingProblem(defaultHousingConfig())).toBeNull(); });
  it('andares e apartamentos por andar', () => {
    expect(housingProblem(cfg({ floors: 0 }))).toMatch(/andares/);
    expect(housingProblem(cfg({ floors: HOUSING_LIMITS.floors + 1 }))).toMatch(/andares/);
    expect(housingProblem(cfg({ floors: 2.5 }))).toMatch(/andares/);
    expect(housingProblem(cfg({ floors: Number.NaN }))).toMatch(/andares/);
    expect(housingProblem(cfg({ perFloor: 0 }))).toMatch(/por andar/);
    expect(housingProblem(cfg({ perFloor: HOUSING_LIMITS.perFloor + 1 }))).toMatch(/por andar/);
    expect(housingProblem(cfg({ floors: HOUSING_LIMITS.floors, perFloor: HOUSING_LIMITS.perFloor, start: 'A', end: 'D' }))).toBeNull();
  });
  it('número de blocos', () => {
    expect(housingProblem(cfg({ naming: 'numbers', start: '1', end: String(HOUSING_LIMITS.blocks), floors: 1, perFloor: 1 }))).toBeNull();
    expect(housingProblem(cfg({ naming: 'numbers', start: '1', end: String(HOUSING_LIMITS.blocks + 1), floors: 1, perFloor: 1 }))).toMatch(/blocos/);
  });
  it('total de apartamentos', () => {
    // 26 blocos × 60 andares × 4 = 6.240, acima do limite total.
    expect(housingProblem(cfg({ start: 'A', end: 'Z', floors: 60, perFloor: 4 }))).toMatch(/limite/);
  });
});

describe('rótulos e consultas', () => {
  const h = generateHousing(cfg({ naming: 'letters', start: 'A', end: 'B', prefixBlock: true, floors: 1, perFloor: 2 }));
  it('apartmentLabel', () => {
    expect(apartmentLabel(h, { blockId: 'blk-a', number: 'A-101' })).toBe('Bloco A · A-101');
    expect(apartmentLabel(h, { blockId: 'blk-x', number: 'X-101' })).toBe('X-101');
    expect(apartmentLabel(null, { blockId: 'blk-a', number: 'A-101' })).toBe('A-101');
    expect(apartmentLabel(h, null)).toBe('—');
  });
  it('hasApartment confere bloco e número juntos', () => {
    expect(hasApartment(h, { blockId: 'blk-b', number: 'B-102' })).toBe(true);
    expect(hasApartment(h, { blockId: 'blk-a', number: 'B-102' })).toBe(false);
    expect(hasApartment(null, { blockId: 'blk-a', number: 'A-101' })).toBe(false);
    expect(hasApartment(h, null)).toBe(false);
  });
  it('contagem e resumo', () => {
    expect(apartmentCount(null)).toBe(0);
    expect(housingSummary(h)).toBe('4 apartamentos em 2 blocos');
    expect(housingSummary(null)).toBe('');
  });
});
