import type { JobDefinition, LifeStage } from '../core/types';
import { GAME_DATABASE, type SimpleModuleAction } from './tableLoader';

export type { SimpleModuleAction };

/**
 * 正式职业岗位表：直接绑定 data_tables/07_jobs.csv
 */
export const JOB_CATALOG: readonly JobDefinition[] = GAME_DATABASE.jobs;

/**
 * 日常模块行动表：直接绑定 data_tables/08_module_actions.csv
 */
export const ALL_SIMPLE_ACTIONS: readonly SimpleModuleAction[] = GAME_DATABASE.moduleActions;

export const STUDY_WORK_ACTIONS: readonly SimpleModuleAction[] = ALL_SIMPLE_ACTIONS.filter(
  (a) => a.module === 'study_work',
);

export const ACTIVITY_ACTIONS: readonly SimpleModuleAction[] = ALL_SIMPLE_ACTIONS.filter(
  (a) => a.module === 'activity',
);

export const TRAVEL_ACTIONS: readonly SimpleModuleAction[] = ALL_SIMPLE_ACTIONS.filter(
  (a) => a.module === 'travel',
);

export const MEDICAL_ACTIONS: readonly SimpleModuleAction[] = ALL_SIMPLE_ACTIONS.filter(
  (a) => a.module === 'medical',
);

export interface InvestmentTierConfig {
  id: 'safe' | 'stock' | 'venture';
  name: string;
  minStage: LifeStage;
  minDeposit: number;
  energyCost: number;
  description: string;
}

export const INVESTMENT_CONFIGS: readonly InvestmentTierConfig[] = [
  {
    id: 'safe',
    name: '稳健理财',
    minStage: 'youth',
    minDeposit: 1000,
    energyCost: 5,
    description: '保本稳健，每年结算 +3% ~ +5.5% 收益。',
  },
  {
    id: 'stock',
    name: '股市基金',
    minStage: 'adult',
    minDeposit: 5000,
    energyCost: 5,
    description: '基础 -24% ~ +30%，智力越高收益区间整体上移！',
  },
  {
    id: 'venture',
    name: '高危风投 / 盲盒',
    minStage: 'adult',
    minDeposit: 20000,
    energyCost: 5,
    description: '58% 亏 40%~100%、28% 赚 20%~55%、14% 暴富 120%~280%！',
  },
];
