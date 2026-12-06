import type { LifeStage, PackDefinition, PackTheme, PackTier } from '../core/types';
import { GAME_DATABASE } from './tableLoader';

export const PACK_THEME_META: Record<
  PackTheme,
  { label: string; icon: string; tagline: string }
> = {
  wealth: { label: '财富卡包', icon: '💰', tagline: '房产、载具、暴富与商战事件权重 ×4.5' },
  encounter: { label: '邂逅卡包', icon: '💞', tagline: '伴侣、挚友、贵人与萌宠权重 ×4.5' },
  miracle: { label: '奇迹高爆包', icon: '✨', tagline: '高稀有度综合权重额外 +30%，冲刺神卡首选' },
  gambler: { label: '高危赌徒包', icon: '🎲', tagline: '6.5 折低价高爆，但单卡死亡率翻倍至 6%！' },
  wellness: { label: '养生安康包', icon: '🍵', tagline: '健康、延寿与免死道具权重 ×4.5，死亡率压低至 0.5%' },
  growth: { label: '成长进阶包', icon: '📚', tagline: '智力/魅力飞跃、升职与限时成长任务权重 ×4.5' },
};

export const PACK_TIER_META: Record<
  PackTier,
  { label: string; guaranteeLabel: string; basePrice: number }
> = {
  rare: { label: '稀有', guaranteeLabel: '保底 R+', basePrice: 3000 },
  epic: { label: '史诗', guaranteeLabel: '保底 SR+', basePrice: 30000 },
  legendary: { label: '传奇', guaranteeLabel: '保底 SSR+', basePrice: 200000 },
};

/**
 * 卡包配置表：直接绑定 data_tables/09_packs.csv（1 免费包 + 18 付费主题包）
 */
export const ALL_PACKS: readonly PackDefinition[] = GAME_DATABASE.packs;

export const BASIC_FREE_PACK: PackDefinition =
  ALL_PACKS.find((p) => p.isFree) ?? ALL_PACKS[0];

export const PAID_PACKS: readonly PackDefinition[] = ALL_PACKS.filter((p) => !p.isFree);

export const PACK_BY_ID: Record<string, PackDefinition> = Object.fromEntries(
  ALL_PACKS.map((p) => [p.id, p]),
);

/**
 * 按人生阶段智能配档：确保前期买得起稀有包、中后期能爽冲史诗与传奇包
 */
export const STAGE_OFFER_TIERS: Record<LifeStage, [PackTier, PackTier, PackTier]> = {
  child: ['rare', 'rare', 'epic'],
  youth: ['rare', 'epic', 'epic'],
  adult: ['rare', 'epic', 'legendary'],
  middle: ['epic', 'legendary', 'legendary'],
  elder: ['epic', 'legendary', 'legendary'],
};
