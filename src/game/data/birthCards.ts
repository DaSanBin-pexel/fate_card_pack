import type { BirthCardDef, BirthSlot, PackProbabilityTable } from '../core/types';
import { GAME_DATABASE } from './tableLoader';

export const BIRTH_RARITY_WEIGHTS: PackProbabilityTable = {
  N: 38,
  R: 30,
  SR: 18,
  SSR: 10,
  UR: 4,
};

/**
 * 0 岁初生命运包卡池：直接绑定 data_tables/01_birth_cards.csv（+ 01b / 01c 附表）
 */
export const BIRTH_CARDS: readonly BirthCardDef[] = GAME_DATABASE.birthCards;

export function getBirthCardsBySlot(slot: BirthSlot): BirthCardDef[] {
  return BIRTH_CARDS.filter((c) => c.slot === slot);
}
