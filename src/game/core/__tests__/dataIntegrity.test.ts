import { describe, expect, it } from 'vitest';
import {
  ALL_CARDS,
  ALL_PACKS,
  BIRTH_CARDS,
  DAILY_CARDS,
  DEATH_CARDS,
  getCardPolarity,
  loadDatabaseFromCsvBundle,
  NON_DEATH_DAILY_CARDS,
  PAID_PACKS,
  RAW_CSV_BUNDLE,
  TABLE_REGISTRY,
} from '../../data';
import {
  createMemoryStorage,
  createNewGame,
  createSeededRng,
  getLifeStageByAge,
  matchesCardAge,
  openBirthPack,
  openPack,
  type LifeStage,
  type PackTheme,
  type Rarity,
} from '../index';

const ALL_STAGES: LifeStage[] = ['child', 'youth', 'adult', 'middle', 'elder'];
const ALL_THEMES: PackTheme[] = [
  'wealth',
  'encounter',
  'miracle',
  'gambler',
  'wellness',
  'growth',
];
const ALL_RARITIES: Rarity[] = ['N', 'R', 'SR', 'SSR', 'UR'];
const RARITY_RANK: Record<Rarity, number> = { N: 1, R: 2, SR: 3, SSR: 4, UR: 5 };

describe('Phase 0 / Phase 2 数据表完整性与防抽空压测', () => {
  it('包含 240 张初生卡 + 1360 张日常/主题卡，无重复 ID，免死保持 2 张，非死亡卡正负比接近 6:4', () => {
    expect(BIRTH_CARDS).toHaveLength(240);
    expect(DAILY_CARDS).toHaveLength(1360);
    expect(ALL_CARDS).toHaveLength(1600);

    const ids = ALL_CARDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(1600);

    // 校验四大类型数量
    const events = DAILY_CARDS.filter((c) => c.type === 'event');
    const quests = events.filter((c) => Boolean(c.quest));
    const items = DAILY_CARDS.filter((c) => c.type === 'item');
    const shields = items.filter((c) => c.asset?.category === 'shield');
    const encounters = DAILY_CARDS.filter((c) => c.type === 'encounter');

    expect(events).toHaveLength(920);
    expect(quests).toHaveLength(100);
    expect(items).toHaveLength(160);
    expect(shields).toHaveLength(2);
    expect(encounters).toHaveLength(180);
    expect(DEATH_CARDS).toHaveLength(100);

    // 校验非死亡日常卡正负比例约为 6:4（允许 57% ~ 63%）
    const positiveCount = NON_DEATH_DAILY_CARDS.filter(
      (c) => getCardPolarity(c) === 'positive',
    ).length;
    const negativeCount = NON_DEATH_DAILY_CARDS.filter(
      (c) => getCardPolarity(c) === 'negative',
    ).length;
    const positiveRatio = positiveCount / NON_DEATH_DAILY_CARDS.length;
    expect(positiveCount + negativeCount).toBe(NON_DEATH_DAILY_CARDS.length);
    expect(positiveRatio).toBeGreaterThanOrEqual(0.57);
    expect(positiveRatio).toBeLessThanOrEqual(0.63);
  });

  it('包含 1 个免费基础包 + 18 种付费卡包（6 主题 × 3 档位）', () => {
    expect(PAID_PACKS).toHaveLength(18);
    expect(ALL_PACKS).toHaveLength(19);
    expect(new Set(ALL_PACKS.map((p) => p.id)).size).toBe(19);
  });

  it('所有 5 个人生阶段与 1~99 岁每一整数年龄在全部稀有度与 6 大主题下均无空池', () => {
    for (const card of DAILY_CARDS) {
      expect(typeof card.minAge, `${card.id} minAge`).toBe('number');
      expect(typeof card.maxAge, `${card.id} maxAge`).toBe('number');
      expect(card.minAge!).toBeGreaterThanOrEqual(1);
      expect(card.maxAge!).toBeLessThanOrEqual(100);
      expect(card.minAge!).toBeLessThanOrEqual(card.maxAge!);
    }

    for (let age = 1; age <= 99; age += 1) {
      const stage = getLifeStageByAge(age);
      const ageCards = NON_DEATH_DAILY_CARDS.filter((c) => matchesCardAge(c, age, stage));
      expect(ageCards.length, `age=${age}`).toBeGreaterThanOrEqual(100);

      for (const rarity of ALL_RARITIES) {
        const count = ageCards.filter((c) => c.rarity === rarity).length;
        expect(count, `age=${age} rarity=${rarity}`).toBeGreaterThanOrEqual(5);
      }

      for (const theme of ALL_THEMES) {
        const count = ageCards.filter((c) => c.themes.includes(theme)).length;
        expect(count, `age=${age} theme=${theme}`).toBeGreaterThanOrEqual(5);
      }

      const ageDeaths = DEATH_CARDS.filter((c) => matchesCardAge(c, age, stage));
      expect(ageDeaths.length, `age=${age} deaths`).toBeGreaterThanOrEqual(5);
    }
  });

  it('压测：500 次 0 岁初生包零死亡，且 19 种卡包在 5 阶段连抽不空池并严格兑现付费保底', () => {
    const rng = createSeededRng(20261205);
    const storage = createMemoryStorage();

    // 500 次 0 岁初生包压测
    for (let i = 0; i < 500; i += 1) {
      const state = createNewGame('测试宝宝', rng, storage);
      const res = openBirthPack(state, rng, storage);
      expect(res.ok).toBe(true);
      expect(res.data).toHaveLength(3);
      expect(res.data!.map((o) => o.birthSlot)).toEqual([
        'constitution',
        'origin',
        'supplement',
      ]);
      expect(res.state.isGameOver).toBe(false);
    }

    // 5 阶段 × 19 卡包 × 10 次 = 950 包抽卡压测
    const stageAges: Record<LifeStage, number> = {
      child: 6,
      youth: 18,
      adult: 30,
      middle: 52,
      elder: 72,
    };

    for (const stage of ALL_STAGES) {
      for (const pack of ALL_PACKS) {
        for (let trial = 0; trial < 10; trial += 1) {
          const base = createNewGame('压测侠', rng, storage);
          base.age = stageAges[stage];
          base.stage = stage;
          base.nextDrawAge = stageAges[stage];
          base.money = 10_000_000;
          base.drawSession = {
            age: base.age,
            isBirthPack: false,
            freePackOpened: false,
            offers: pack.isFree ? [] : [{ packId: pack.id, purchased: false }],
            drawnPacksHistory: [],
            diceRolled: false,
            diceResult: null,
          };

          const res = openPack(base, pack.id, rng, storage);
          expect(res.ok).toBe(true);
          const outcomes = res.data!;
          expect(outcomes.length).toBeGreaterThanOrEqual(1);
          if (!res.state.isGameOver) {
            expect(outcomes).toHaveLength(3);
            expect(new Set(outcomes.map((o) => o.cardId)).size).toBe(3);
          }

          // 校验付费包第 1 槽保底档位
          if (!pack.isFree && pack.tier) {
            const minRank =
              pack.tier === 'rare' ? 2 : pack.tier === 'epic' ? 3 : 4;
            expect(RARITY_RANK[outcomes[0].rarity]).toBeGreaterThanOrEqual(minRank);
          }
        }
      }
    }
  });

  it('CSV 表格绑定热更新验证：修改表格中的卡牌/物品/职业字段会实时更新数据库', () => {
    expect(TABLE_REGISTRY).toHaveLength(12);

    // 模拟策划在 Excel 中修改 04_item_cards.csv（把 I01 二手折叠单车改名并改卖价）与 07_jobs.csv（调高基础年薪）
    const patchedItemsCsv = RAW_CSV_BUNDLE.itemCards.replace(
      'I01,二手折叠单车,N,all,8,70,wealth,,,,,asset_i01,vehicle,400',
      'I01,碳纤维公路车,R,all,12,65,wealth,,,,,asset_i01,vehicle,9999',
    );
    const patchedJobsCsv = RAW_CSV_BUNDLE.jobs.replace(
      'job_clerk,便利店店员 / 外卖骑手,,,24000',
      'job_clerk,便利店金牌店长,,,32000',
    );

    const reloaded = loadDatabaseFromCsvBundle({
      ...RAW_CSV_BUNDLE,
      itemCards: patchedItemsCsv,
      jobs: patchedJobsCsv,
    });

    const updatedI01 = reloaded.dailyCards.find((c) => c.id === 'I01')!;
    expect(updatedI01.name).toBe('碳纤维公路车');
    expect(updatedI01.rarity).toBe('R');
    expect(updatedI01.asset?.sellPrice).toBe(9999);

    const updatedClerk = reloaded.jobs.find((j) => j.id === 'job_clerk')!;
    expect(updatedClerk.name).toBe('便利店金牌店长');
    expect(updatedClerk.baseSalary).toBe(32000);
  });
});
