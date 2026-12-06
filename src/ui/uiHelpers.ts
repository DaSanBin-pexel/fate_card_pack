import type { LifeStage, Rarity } from '../game/core/types';
import type { PixelIconName } from './pixel/PixelIcon';

export type ModuleId =
  | 'study_work'
  | 'social'
  | 'assets'
  | 'activity'
  | 'travel'
  | 'medical'
  | 'invest';

export function formatMoney(amount: number): string {
  const abs = Math.abs(amount);
  const prefix = amount < 0 ? '-¥' : '¥';
  if (abs >= 100_000_000) {
    return `${prefix}${(abs / 100_000_000).toFixed(2)}亿`;
  }
  if (abs >= 100_000) {
    return `${prefix}${(abs / 10_000).toFixed(1)}万`;
  }
  return `${prefix}${Math.round(abs).toLocaleString('zh-CN')}`;
}

export function formatExactMoney(amount: number): string {
  const prefix = amount < 0 ? '-¥' : '¥';
  return `${prefix}${Math.round(Math.abs(amount)).toLocaleString('zh-CN')}`;
}

export const RARITY_STYLE: Record<
  Rarity,
  { badge: string; border: string; cardBg: string; label: string; accentHex: string }
> = {
  N: {
    badge: 'bg-[#dde4f0] text-[#3a4258] border-[#6a7291]',
    border: 'border-[#6a7291]',
    cardBg: 'bg-[#f4f6fc]',
    label: 'N 普通',
    accentHex: '#6a7291',
  },
  R: {
    badge: 'bg-[#dceeff] text-[#1f4d9e] border-[#4488e0]',
    border: 'border-[#4488e0]',
    cardBg: 'bg-[#edf6ff]',
    label: 'R 稀有',
    accentHex: '#4488e0',
  },
  SR: {
    badge: 'bg-[#efe6ff] text-[#4e2d8a] border-[#865cce]',
    border: 'border-[#865cce]',
    cardBg: 'bg-[#f6f0ff]',
    label: 'SR 史诗',
    accentHex: '#865cce',
  },
  SSR: {
    badge: 'bg-[#fef2c2] text-[#8c4f14] border-[#ecac30]',
    border: 'border-[#d68c1c]',
    cardBg: 'bg-[#fffbeb]',
    label: 'SSR 传奇',
    accentHex: '#ecac30',
  },
  UR: {
    badge: 'bg-[#fde2ee] text-[#9c1d4c] border-[#da424e] font-bold',
    border: 'border-[#da424e]',
    cardBg: 'bg-[#fff0f6]',
    label: 'UR 神话',
    accentHex: '#da424e',
  },
};

export function getStudyWorkModuleLabel(stage: LifeStage): string {
  if (stage === 'child') return '学习';
  if (stage === 'youth') return '学习 / 兼职';
  if (stage === 'elder') return '退休生活';
  return '工作';
}

export const MODULE_META: Record<
  ModuleId,
  {
    icon: PixelIconName;
    defaultTitle: string;
    roomHint: string;
    subtitle: string;
    accentBg: string;
  }
> = {
  study_work: {
    icon: 'book',
    defaultTitle: '学习 / 工作',
    roomHint: '教室 / 写字楼 / 退休茶室',
    subtitle: '积累智力、打工赚钱或冲刺高薪晋升',
    accentBg: 'bg-[#dceeff]',
  },
  social: {
    icon: 'people',
    defaultTitle: '人际',
    roomHint: '温馨客厅 / 冰激凌约会角',
    subtitle: '经营家人、挚友、伴侣与贵人关系',
    accentBg: 'bg-[#fde4ee]',
  },
  assets: {
    icon: 'home',
    defaultTitle: '资产',
    roomHint: '自宅小屋 / 精装公寓 / 日式大宅',
    subtitle: '查看租金分红、一键变卖套现或使用道具',
    accentBg: 'bg-[#fef5d4]',
  },
  activity: {
    icon: 'bulb',
    defaultTitle: '活动',
    roomHint: '像素健身房 / 书房 / 阳光公园',
    subtitle: '花精力稳定刷高健康、心情、智力与魅力',
    accentBg: 'bg-[#e2f6e6]',
  },
  travel: {
    icon: 'plant',
    defaultTitle: '出行',
    roomHint: '阳光庭院 / 博物馆 / 日式旅馆',
    subtitle: '恢复大量心情，并有机会触发奇遇与邂逅',
    accentBg: 'bg-[#e0f4fa]',
  },
  medical: {
    icon: 'heart',
    defaultTitle: '医疗',
    roomHint: '现代像素医院诊室',
    subtitle: '看病治愈、年度体检防病与医美提魅力',
    accentBg: 'bg-[#fde4e8]',
  },
  invest: {
    icon: 'monitor',
    defaultTitle: '投资',
    roomHint: '金融交易演播大厅',
    subtitle: '稳健生息、智力炒股或高危风投搏暴富',
    accentBg: 'bg-[#f0e8fd]',
  },
};
