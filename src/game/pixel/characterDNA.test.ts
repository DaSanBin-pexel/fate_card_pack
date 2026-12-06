import { describe, expect, it } from 'vitest';
import {
  generateCharacterDNA,
  resolveNpcAppearance,
  resolvePortraitLayers,
  resolveSpriteLayers,
} from './characterDNA';

describe('characterDNA procedural avatar engine', () => {
  it('generates deterministic DNA for the same seed and gender hint', () => {
    const a = generateCharacterDNA(4242, 'auto');
    const b = generateCharacterDNA(4242, 'auto');
    expect(a).toEqual(b);

    const masc = generateCharacterDNA(999, 'masc');
    const fem = generateCharacterDNA(999, 'fem');
    expect(masc.genderBucket).toBe('masc');
    expect(fem.genderBucket).toBe('fem');
  });

  it('keeps continuous identity across all 5 life stages and turns silver-haired in elder stage', () => {
    const dna = generateCharacterDNA(2026, 'fem');
    const child = resolveSpriteLayers(dna, 'child');
    const youth = resolveSpriteLayers(dna, 'youth');
    const adult = resolveSpriteLayers(dna, 'adult');
    const middle = resolveSpriteLayers(dna, 'middle');
    const elder = resolveSpriteLayers(dna, 'elder');

    expect(child.isKid).toBe(true);
    expect(child.height).toBe(96);
    expect(youth.isKid).toBe(false);
    expect(adult.height).toBe(192);
    expect(middle.urls[0]).toBe(adult.urls[0]); // 同肤色
    expect(elder.urls[0]).toBe(adult.urls[0]);  // 同肤色
    // 老年期保持同一发型编号，自动转为银发色 05
    expect(elder.urls[3]).toContain(`hair_${dna.hairStyle}_05.png`);

    const sickAdult = resolveSpriteLayers(dna, 'adult', { isSick: true });
    expect(sickAdult.urls.some((u) => u.endsWith('/mask.png'))).toBe(true);

    const elderPortrait = resolvePortraitLayers(dna, 'elder');
    expect(elderPortrait.urls[2]).toContain(`hair_${dna.hairStyle}_05.png`);
  });

  it('derives distinct procedural appearances for NPCs by id and age', () => {
    const mom = resolveNpcAppearance({
      id: 'npc_mom',
      gender: 'female',
      category: 'family',
      age: 35,
    });
    const grandpa = resolveNpcAppearance({
      id: 'npc_grandpa',
      gender: 'male',
      category: 'family',
      age: 72,
    });
    expect(mom.dna.genderBucket).toBe('fem');
    expect(grandpa.dna.genderBucket).toBe('masc');
    expect(grandpa.stage).toBe('elder');
    expect(mom.dna.seed).not.toBe(grandpa.dna.seed);
  });
});
