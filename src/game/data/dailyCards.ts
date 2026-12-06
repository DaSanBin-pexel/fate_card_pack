import type { CardPolarity, DailyCardDef } from '../core/types';
import { GAME_DATABASE } from './tableLoader';

/**
 * 日常与主题卡池：直接绑定 data_tables/02~06_*.csv（事件/任务/物品/邂逅/死亡卡）
 */
export const DAILY_CARDS: readonly DailyCardDef[] = GAME_DATABASE.dailyCards;

export const DAILY_CARD_BY_ID: Record<string, DailyCardDef> = Object.fromEntries(
  DAILY_CARDS.map((card) => [card.id, card]),
);

export const DEATH_CARDS: readonly DailyCardDef[] = DAILY_CARDS.filter((c) => c.type === 'death');

export const NON_DEATH_DAILY_CARDS: readonly DailyCardDef[] = DAILY_CARDS.filter(
  (c) => c.type !== 'death',
);

export function getCardPolarity(card: DailyCardDef): CardPolarity {
  if (card.polarity) return card.polarity;
  if (card.type === 'death') return 'negative';
  return 'positive';
}
