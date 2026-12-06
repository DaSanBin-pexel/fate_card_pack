import type { BirthCardDef, DailyCardDef } from '../core/types';
import { BIRTH_CARDS } from './birthCards';
import { DAILY_CARDS } from './dailyCards';

export * from './csvParser';
export * from './tableLoader';
export * from './birthCards';
export * from './dailyCards';
export * from './packs';
export * from './modules';
export * from './names';

export const DATA_LAYER_VERSION = '2.0.0-csv-bound';

export type AnyCardDef = BirthCardDef | DailyCardDef;

export const ALL_CARDS: readonly AnyCardDef[] = [...BIRTH_CARDS, ...DAILY_CARDS];

export const CARD_BY_ID: Record<string, AnyCardDef> = Object.fromEntries(
  ALL_CARDS.map((card) => [card.id, card]),
);
