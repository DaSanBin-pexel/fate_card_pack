/**
 * 游戏数据库 CSV 直连加载器（单一数据源：data_tables/*.csv）
 * 边界约定：严禁引入 React 或 Phaser。
 * 当策划或玩家在 Excel / WPS / VS Code 中修改并保存 data_tables/*.csv 时，
 * Vite 会通过 ?raw 依赖追踪触发自动热更新，游戏内所有卡池、物品、职业、行动、卡包与婚礼配置即时生效。
 */
import birthCardsCsv from '../../../data_tables/01_birth_cards.csv?raw';
import birthNpcsCsv from '../../../data_tables/01b_birth_npcs.csv?raw';
import birthAssetsCsv from '../../../data_tables/01c_birth_assets.csv?raw';
import eventCardsCsv from '../../../data_tables/02_event_cards.csv?raw';
import questCardsCsv from '../../../data_tables/03_quest_cards.csv?raw';
import itemCardsCsv from '../../../data_tables/04_item_cards.csv?raw';
import encounterCardsCsv from '../../../data_tables/05_encounter_cards.csv?raw';
import deathCardsCsv from '../../../data_tables/06_death_cards.csv?raw';
import jobsCsv from '../../../data_tables/07_jobs.csv?raw';
import moduleActionsCsv from '../../../data_tables/08_module_actions.csv?raw';
import packsCsv from '../../../data_tables/09_packs.csv?raw';
import weddingsAndMajorsCsv from '../../../data_tables/10_weddings_and_majors.csv?raw';

import type {
  AssetCategory,
  AssetDefinition,
  BirthCardDef,
  BirthSlot,
  CardPolarity,
  DailyCardDef,
  JobDefinition,
  LifeStage,
  NpcCategory,
  NpcGender,
  NpcMood,
  NpcSeed,
  PackDefinition,
  PackTheme,
  PackTier,
  QuestGoalType,
  Rarity,
  SpecialEventBehavior,
  StatDelta,
} from '../core/types';
import { parseCsvMatrix, parseCsvObjects } from './csvParser';

export interface SimpleModuleAction {
  id: string;
  module: 'study_work' | 'activity' | 'travel' | 'medical';
  tab: string;
  name: string;
  stages: LifeStage[] | 'all';
  minAge?: number;
  maxAge?: number;
  energyCost: number;
  moneyCost: number;
  statDelta: StatDelta;
  minIntellect?: number;
  minCharm?: number;
  oncePerYearFlag?: 'memoirWrittenThisYear' | 'advisorWorkedThisYear' | 'checkupDoneThisYear';
  requiresSeniorCareer?: boolean;
  curesSickness?: boolean;
  preventsSicknessThisYear?: boolean;
  allergyRiskChance?: number;
  adventureChance?: number;
  adventureTier?: 'local' | 'domestic' | 'abroad';
  description: string;
}

export interface WeddingStyleOption {
  id: string;
  label: string;
  cost: number;
  moodBonus: number;
  charmBonus: number;
  affinityBonus: number;
  giftCashBack?: number;
  allNpcAffinity?: number;
  description: string;
}

export interface WeddingVenueOption {
  id: string;
  label: string;
  cost: number;
  healthBonus?: number;
  moodBonus?: number;
  intellectBonus?: number;
  charmBonus?: number;
  description: string;
}

export interface CollegeMajorOption {
  id: string;
  label: string;
  desc: string;
  annualBonus: { intellect?: number; charm?: number; health?: number; mood?: number };
}

export interface RawCsvBundle {
  birthCards: string;
  birthNpcs: string;
  birthAssets: string;
  eventCards: string;
  questCards: string;
  itemCards: string;
  encounterCards: string;
  deathCards: string;
  jobs: string;
  moduleActions: string;
  packs: string;
  weddingsAndMajors: string;
}

export interface TableRegistryItem {
  id: keyof RawCsvBundle;
  filename: string;
  title: string;
  category: '卡牌' | '系统配置';
  rawCsv: string;
  headers: string[];
  rows: string[][];
}

export interface LoadedGameDatabase {
  birthCards: BirthCardDef[];
  dailyCards: DailyCardDef[];
  jobs: JobDefinition[];
  moduleActions: SimpleModuleAction[];
  packs: PackDefinition[];
  weddingStyles: WeddingStyleOption[];
  weddingVenues: WeddingVenueOption[];
  collegeMajors: CollegeMajorOption[];
}

function optNum(val: string | undefined): number | undefined {
  if (!val || val.trim() === '') return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function reqNum(val: string | undefined, fallback = 0): number {
  const n = optNum(val);
  return n === undefined ? fallback : n;
}

function optBool(val: string | undefined): boolean | undefined {
  if (!val) return undefined;
  const lower = val.trim().toLowerCase();
  if (lower === 'true' || lower === '1' || lower === 'yes' || lower === '是') return true;
  return undefined;
}

function parseStages(val: string | undefined): LifeStage[] | 'all' {
  const clean = (val ?? '').trim();
  if (!clean || clean === 'all') return 'all';
  return clean
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean) as LifeStage[];
}

function parseThemes(val: string | undefined): PackTheme[] {
  const clean = (val ?? '').trim();
  if (!clean) return [];
  return clean
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean) as PackTheme[];
}

function buildStatDelta(fields: {
  health?: number;
  mood?: number;
  intellect?: number;
  charm?: number;
  money?: number;
  energy?: number;
  maxEnergyBonus?: number;
}): StatDelta | undefined {
  const delta: StatDelta = {};
  let hasAny = false;
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v === 'number') {
      (delta as Record<string, number>)[k] = v;
      hasAny = true;
    }
  }
  return hasAny ? delta : undefined;
}

export function loadDatabaseFromCsvBundle(bundle: RawCsvBundle): LoadedGameDatabase {
  // 1. 解析初生卡关联的初始 NPC 与初始资产
  const birthNpcMap = new Map<string, NpcSeed[]>();
  for (const row of parseCsvObjects(bundle.birthNpcs)) {
    if (!row.birthCardId || !row.id) continue;
    const list = birthNpcMap.get(row.birthCardId) ?? [];
    list.push({
      id: row.id,
      name: row.name,
      role: row.role,
      gender: (row.gender || 'other') as NpcGender,
      ageOffset: optNum(row.ageOffset),
      category: (row.category || 'family') as Exclude<NpcCategory, 'deceased'>,
      initialMood: (row.initialMood || 'calm') as NpcMood,
      initialAffinity: reqNum(row.initialAffinity, 60),
      wealthTier: (row.wealthTier || 'mid') as NpcSeed['wealthTier'],
      perkType: (row.perkType || 'mood') as NpcSeed['perkType'],
      perkAmount: optNum(row.perkAmount),
    });
    birthNpcMap.set(row.birthCardId, list);
  }

  const birthAssetMap = new Map<string, AssetDefinition[]>();
  for (const row of parseCsvObjects(bundle.birthAssets)) {
    if (!row.birthCardId || !row.id) continue;
    const list = birthAssetMap.get(row.birthCardId) ?? [];
    const annualStats = buildStatDelta({
      mood: optNum(row.annualMood),
      charm: optNum(row.annualCharm),
    });
    const useHealth = optNum(row.useHealth);
    const useMood = optNum(row.useMood);
    const useCure = optBool(row.useCureSickness);
    const consumableEffect =
      useHealth !== undefined || useMood !== undefined || useCure
        ? { health: useHealth, mood: useMood, cureSickness: useCure }
        : undefined;

    list.push({
      id: row.id,
      name: row.name,
      category: row.category as AssetCategory,
      rarity: row.rarity as Rarity,
      sellPrice: reqNum(row.sellPrice, 0),
      annualIncome: optNum(row.annualIncome),
      annualStats,
      consumableEffect,
      description: row.description,
    });
    birthAssetMap.set(row.birthCardId, list);
  }

  const birthCards: BirthCardDef[] = parseCsvObjects(bundle.birthCards)
    .filter((r) => Boolean(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      slot: r.slot as BirthSlot,
      rarity: r.rarity as Rarity,
      flavor: r.flavor,
      statDelta: buildStatDelta({
        health: optNum(r.health),
        mood: optNum(r.mood),
        intellect: optNum(r.intellect),
        charm: optNum(r.charm),
        money: optNum(r.money),
        maxEnergyBonus: optNum(r.maxEnergyBonus),
      }),
      annualAllowance: optNum(r.annualAllowance),
      sickChanceMultiplier: optNum(r.sickChanceMultiplier),
      agingDecayMultiplier: optNum(r.agingDecayMultiplier),
      srPlusLuckBonus: optNum(r.srPlusLuckBonus),
      autoCureFirstSickness: optBool(r.autoCureFirstSickness),
      initialNpcs: birthNpcMap.get(r.id),
      initialAssets: birthAssetMap.get(r.id),
    }));

  // 2. 常规/负面事件卡
  const eventCards: DailyCardDef[] = parseCsvObjects(bundle.eventCards)
    .filter((r) => Boolean(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: 'event',
      rarity: r.rarity as Rarity,
      polarity: (r.polarity === 'negative' ? 'negative' : 'positive') as CardPolarity,
      stages: parseStages(r.stages),
      minAge: optNum(r.minAge),
      maxAge: optNum(r.maxAge),
      themes: parseThemes(r.themes),
      flavor: r.flavor,
      statDelta: buildStatDelta({
        health: optNum(r.health),
        mood: optNum(r.mood),
        intellect: optNum(r.intellect),
        charm: optNum(r.charm),
        money: optNum(r.money),
        energy: optNum(r.energy),
        maxEnergyBonus: optNum(r.maxEnergyBonus),
      }),
      specialBehavior: (r.specialBehavior || undefined) as SpecialEventBehavior | undefined,
    }));

  // 3. 限时任务事件卡
  const questCards: DailyCardDef[] = parseCsvObjects(bundle.questCards)
    .filter((r) => Boolean(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: 'event',
      rarity: r.rarity as Rarity,
      polarity: 'positive',
      stages: parseStages(r.stages),
      minAge: optNum(r.minAge),
      maxAge: optNum(r.maxAge),
      themes: parseThemes(r.themes),
      flavor: r.flavor,
      quest: {
        id: r.questId,
        title: r.title,
        description: r.description,
        durationYears: reqNum(r.durationYears, 3),
        goalType: r.goalType as QuestGoalType,
        targetValue: reqNum(r.targetValue, 50),
        rewardText: r.rewardText,
        penaltyText: r.penaltyText,
        reward: {
          ...(buildStatDelta({
            health: optNum(r.rewardHealth),
            mood: optNum(r.rewardMood),
            intellect: optNum(r.rewardIntellect),
            charm: optNum(r.rewardCharm),
            money: optNum(r.rewardMoney),
            maxEnergyBonus: optNum(r.rewardMaxEnergyBonus),
          }) ?? {}),
          salaryBonusRate: optNum(r.rewardSalaryBonusRate),
          allNpcAffinity: optNum(r.rewardAllNpcAffinity),
          grantAssetCardId: r.rewardGrantAssetCardId || undefined,
          longevityBuff: optBool(r.rewardLongevityBuff),
        },
        penalty:
          buildStatDelta({
            health: optNum(r.penaltyHealth),
            mood: optNum(r.penaltyMood),
            money: optNum(r.penaltyMoney),
          }) ?? {},
      },
    }));

  // 4. 物品/资产卡
  const itemCards: DailyCardDef[] = parseCsvObjects(bundle.itemCards)
    .filter((r) => Boolean(r.id))
    .map((r) => {
      const useEnergy = optNum(r.useEnergy);
      const useHealth = optNum(r.useHealth);
      const useMood = optNum(r.useMood);
      const useIntellect = optNum(r.useIntellect);
      const useCharm = optNum(r.useCharm);
      const useCure = optBool(r.useCureSickness);
      const useLuckyDice = optBool(r.useLuckyDice);
      const hasConsumable =
        useEnergy !== undefined ||
        useHealth !== undefined ||
        useMood !== undefined ||
        useIntellect !== undefined ||
        useCharm !== undefined ||
        Boolean(useCure) ||
        Boolean(useLuckyDice);

      return {
        id: r.id,
        name: r.name,
        type: 'item',
        rarity: r.rarity as Rarity,
        polarity: 'positive',
        stages: parseStages(r.stages),
        minAge: optNum(r.minAge),
        maxAge: optNum(r.maxAge),
        themes: parseThemes(r.themes),
        flavor: r.flavor,
        statDelta: buildStatDelta({
          health: optNum(r.drawHealth),
          mood: optNum(r.drawMood),
          intellect: optNum(r.drawIntellect),
          charm: optNum(r.drawCharm),
        }),
        asset: {
          id: r.assetId,
          name: r.name,
          category: r.category as AssetCategory,
          rarity: r.rarity as Rarity,
          sellPrice: reqNum(r.sellPrice, 0),
          annualIncome: optNum(r.annualIncome),
          annualUpkeep: optNum(r.annualUpkeep),
          annualStats: buildStatDelta({
            health: optNum(r.annualHealth),
            mood: optNum(r.annualMood),
            intellect: optNum(r.annualIntellect),
            charm: optNum(r.annualCharm),
          }),
          travelDiscount: optNum(r.travelDiscount),
          travelDoubleAdventure: optBool(r.travelDoubleAdventure),
          shieldPriority: optNum(r.shieldPriority),
          shieldRecoverHealth: optNum(r.shieldRecoverHealth),
          shieldRecoverMood: optNum(r.shieldRecoverMood),
          shieldFullHealth: optBool(r.shieldFullHealth),
          shieldBonusMoney: optNum(r.shieldBonusMoney),
          consumableEffect: hasConsumable
            ? {
                energy: useEnergy,
                health: useHealth,
                mood: useMood,
                intellect: useIntellect,
                charm: useCharm,
                cureSickness: useCure,
                luckyDice: useLuckyDice,
              }
            : undefined,
          description: r.description,
        },
      };
    });

  // 5. 邂逅/NPC卡
  const encounterCards: DailyCardDef[] = parseCsvObjects(bundle.encounterCards)
    .filter((r) => Boolean(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: 'encounter',
      rarity: r.rarity as Rarity,
      polarity: 'positive',
      stages: parseStages(r.stages),
      minAge: optNum(r.minAge),
      maxAge: optNum(r.maxAge),
      themes: parseThemes(r.themes),
      flavor: r.flavor,
      statDelta: buildStatDelta({
        health: optNum(r.drawHealth),
        mood: optNum(r.drawMood),
        intellect: optNum(r.drawIntellect),
        charm: optNum(r.drawCharm),
        money: optNum(r.drawMoney),
      }),
      npc: {
        id: r.npcId,
        name: r.name,
        role: r.role,
        gender: (r.gender || 'other') as NpcGender,
        ageOffset: optNum(r.ageOffset),
        minBaseAge: optNum(r.minBaseAge),
        category: (r.category || 'friend') as Exclude<NpcCategory, 'deceased'>,
        initialMood: (r.initialMood || 'calm') as NpcMood,
        initialAffinity: reqNum(r.initialAffinity, 50),
        canRomance: optBool(r.canRomance),
        immortal: optBool(r.immortal),
        wealthTier: (r.wealthTier || 'mid') as NpcSeed['wealthTier'],
        perkType: (r.perkType || 'mood') as NpcSeed['perkType'],
        perkAmount: optNum(r.perkAmount),
      },
    }));

  // 6. 死亡卡
  const deathCards: DailyCardDef[] = parseCsvObjects(bundle.deathCards)
    .filter((r) => Boolean(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: 'death',
      rarity: r.rarity as Rarity,
      polarity: 'negative',
      stages: parseStages(r.stages),
      minAge: optNum(r.minAge),
      maxAge: optNum(r.maxAge),
      themes: parseThemes(r.themes),
      flavor: r.flavor,
    }));

  // 7. 职业岗位表
  const jobs: JobDefinition[] = parseCsvObjects(bundle.jobs)
    .filter((r) => Boolean(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      minIntellect: optNum(r.minIntellect),
      minCharm: optNum(r.minCharm),
      baseSalary: reqNum(r.baseSalary, 24000),
      maxLevel: reqNum(r.maxLevel, 4),
      isSeniorTier: optBool(r.isSeniorTier),
      description: r.description,
    }));

  // 8. 模块行动表
  const moduleActions: SimpleModuleAction[] = parseCsvObjects(bundle.moduleActions)
    .filter((r) => Boolean(r.id))
    .map((r) => ({
      id: r.id,
      module: r.module as SimpleModuleAction['module'],
      tab: r.tab,
      name: r.name,
      stages: parseStages(r.stages),
      minAge: optNum(r.minAge),
      maxAge: optNum(r.maxAge),
      energyCost: reqNum(r.energyCost, 15),
      moneyCost: reqNum(r.moneyCost, 0),
      statDelta:
        buildStatDelta({
          health: optNum(r.health),
          mood: optNum(r.mood),
          intellect: optNum(r.intellect),
          charm: optNum(r.charm),
        }) ?? {},
      minIntellect: optNum(r.minIntellect),
      minCharm: optNum(r.minCharm),
      oncePerYearFlag: (r.oncePerYearFlag || undefined) as SimpleModuleAction['oncePerYearFlag'],
      requiresSeniorCareer: optBool(r.requiresSeniorCareer),
      curesSickness: optBool(r.curesSickness),
      preventsSicknessThisYear: optBool(r.preventsSicknessThisYear),
      allergyRiskChance: optNum(r.allergyRiskChance),
      adventureChance: optNum(r.adventureChance),
      adventureTier: (r.adventureTier || undefined) as SimpleModuleAction['adventureTier'],
      description: r.description,
    }));

  // 9. 卡包定价与概率表
  const packs: PackDefinition[] = parseCsvObjects(bundle.packs)
    .filter((r) => Boolean(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      isFree: Boolean(optBool(r.isFree)),
      theme: (r.theme || undefined) as PackTheme | undefined,
      tier: (r.tier || undefined) as PackTier | undefined,
      price: reqNum(r.price, 0),
      description: r.description,
      guaranteeSlot: {
        N: reqNum(r.gN, 0),
        R: reqNum(r.gR, 0),
        SR: reqNum(r.gSR, 0),
        SSR: reqNum(r.gSSR, 0),
        UR: reqNum(r.gUR, 0),
      },
      normalSlot: {
        N: reqNum(r.nN, 0),
        R: reqNum(r.nR, 0),
        SR: reqNum(r.nSR, 0),
        SSR: reqNum(r.nSSR, 0),
        UR: reqNum(r.nUR, 0),
      },
      deathRate: reqNum(r.deathRate, 0.02),
      themeWeightMultiplier: reqNum(r.themeWeightMultiplier, 1),
      highRarityBoost: optNum(r.highRarityBoost),
    }));

  // 10. 婚礼方式、婚礼地点、大学专业
  const weddingStyles: WeddingStyleOption[] = [];
  const weddingVenues: WeddingVenueOption[] = [];
  const collegeMajors: CollegeMajorOption[] = [];

  for (const r of parseCsvObjects(bundle.weddingsAndMajors)) {
    if (!r.id) continue;
    if (r.kind === 'wedding_style') {
      weddingStyles.push({
        id: r.id,
        label: r.label,
        cost: reqNum(r.cost, 0),
        moodBonus: reqNum(r.moodBonus, 10),
        charmBonus: reqNum(r.charmBonus, 0),
        affinityBonus: reqNum(r.affinityBonus, 10),
        giftCashBack: optNum(r.giftCashBack),
        allNpcAffinity: optNum(r.allNpcAffinity),
        description: r.description,
      });
    } else if (r.kind === 'wedding_venue') {
      weddingVenues.push({
        id: r.id,
        label: r.label,
        cost: reqNum(r.cost, 0),
        healthBonus: optNum(r.healthBonus),
        moodBonus: optNum(r.moodBonus),
        intellectBonus: optNum(r.intellectBonus),
        charmBonus: optNum(r.charmBonus),
        description: r.description,
      });
    } else if (r.kind === 'college_major') {
      collegeMajors.push({
        id: r.id,
        label: r.label,
        desc: r.description,
        annualBonus: {
          health: optNum(r.healthBonus),
          mood: optNum(r.moodBonus),
          intellect: optNum(r.intellectBonus),
          charm: optNum(r.charmBonus),
        },
      });
    }
  }

  return {
    birthCards,
    dailyCards: [...eventCards, ...questCards, ...itemCards, ...encounterCards, ...deathCards],
    jobs,
    moduleActions,
    packs,
    weddingStyles,
    weddingVenues,
    collegeMajors,
  };
}

export const RAW_CSV_BUNDLE: RawCsvBundle = {
  birthCards: birthCardsCsv,
  birthNpcs: birthNpcsCsv,
  birthAssets: birthAssetsCsv,
  eventCards: eventCardsCsv,
  questCards: questCardsCsv,
  itemCards: itemCardsCsv,
  encounterCards: encounterCardsCsv,
  deathCards: deathCardsCsv,
  jobs: jobsCsv,
  moduleActions: moduleActionsCsv,
  packs: packsCsv,
  weddingsAndMajors: weddingsAndMajorsCsv,
};

function buildRegistryItem(
  id: keyof RawCsvBundle,
  filename: string,
  title: string,
  category: '卡牌' | '系统配置',
  rawCsv: string,
): TableRegistryItem {
  const matrix = parseCsvMatrix(rawCsv);
  const headers = matrix[0] ?? [];
  const rows = matrix.slice(1).filter((r) => !(r[0] ?? '').trim().startsWith('#'));
  return { id, filename, title, category, rawCsv, headers, rows };
}

export const TABLE_REGISTRY: readonly TableRegistryItem[] = [
  buildRegistryItem('birthCards', '01_birth_cards.csv', '0岁初生卡', '卡牌', birthCardsCsv),
  buildRegistryItem('birthNpcs', '01b_birth_npcs.csv', '初生初始家人', '卡牌', birthNpcsCsv),
  buildRegistryItem('birthAssets', '01c_birth_assets.csv', '初生初始资产', '卡牌', birthAssetsCsv),
  buildRegistryItem('eventCards', '02_event_cards.csv', '正负事件卡', '卡牌', eventCardsCsv),
  buildRegistryItem('questCards', '03_quest_cards.csv', '限时任务卡', '卡牌', questCardsCsv),
  buildRegistryItem('itemCards', '04_item_cards.csv', '物品与资产卡', '卡牌', itemCardsCsv),
  buildRegistryItem('encounterCards', '05_encounter_cards.csv', '邂逅与NPC卡', '卡牌', encounterCardsCsv),
  buildRegistryItem('deathCards', '06_death_cards.csv', '死亡卡', '卡牌', deathCardsCsv),
  buildRegistryItem('jobs', '07_jobs.csv', '职业岗位表', '系统配置', jobsCsv),
  buildRegistryItem('moduleActions', '08_module_actions.csv', '日常模块行动表', '系统配置', moduleActionsCsv),
  buildRegistryItem('packs', '09_packs.csv', '卡包定价概率表', '系统配置', packsCsv),
  buildRegistryItem('weddingsAndMajors', '10_weddings_and_majors.csv', '婚礼与专业表', '系统配置', weddingsAndMajorsCsv),
];

export const GAME_DATABASE: LoadedGameDatabase = loadDatabaseFromCsvBundle(RAW_CSV_BUNDLE);
