import { DAILY_CARD_BY_ID } from '../data/dailyCards';
import {
  getLifeStageByAge,
  type ActiveQuest,
  type AssetDefinition,
  type AssetInstance,
  type CharacterMoodState,
  type DailyCardDef,
  type EndingSummary,
  type EndingType,
  type GameState,
  type JobState,
  type LifeStage,
  type NpcInstance,
  type NpcSeed,
  type PassiveModifiers,
  type Rarity,
  type StatDelta,
  type YearLogEntry,
  type YearlyFlags,
} from './types';
import { recordRunCompletionInCodex, type StorageLike } from './storage';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function clampStat(val: number): number {
  return Math.round(clamp(val, 0, 100));
}

export function matchesCardAge(
  card: DailyCardDef,
  age: number,
  stage: LifeStage,
): boolean {
  const stageOk = card.stages === 'all' || card.stages.includes(stage);
  if (!stageOk) return false;
  if (typeof card.minAge === 'number' && age < card.minAge) return false;
  if (typeof card.maxAge === 'number' && age > card.maxAge) return false;
  return true;
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function createEmptyYearlyFlags(): YearlyFlags {
  return {
    changedJobThisYear: false,
    promotedThisYear: false,
    memoirWrittenThisYear: false,
    advisorWorkedThisYear: false,
    confessedThisYear: false,
    borrowedThisYear: false,
    checkupDoneThisYear: false,
    termExamTakenThisYear: false,
  };
}

export function computeMaxEnergy(
  age: number,
  modifiers: PassiveModifiers,
  isSick: boolean,
): number {
  let agePenalty = 0;
  if (age >= 85) agePenalty = -45;
  else if (age >= 75) agePenalty = -30;
  else if (age >= 65) agePenalty = -15;

  const sickPenalty = isSick ? -15 : 0;
  return clamp(100 + modifiers.maxEnergyBonus + agePenalty + sickPenalty, 40, 130);
}

export function syncMaxEnergy(state: GameState): void {
  state.maxEnergy = computeMaxEnergy(state.age, state.modifiers, state.isSick);
  if (state.energy > state.maxEnergy) {
    state.energy = state.maxEnergy;
  }
}

export function getCurrentAnnualSalary(job: JobState | null): number {
  if (!job) return 0;
  const levelFactor = 1 + job.level * 0.15;
  return Math.round(job.baseSalary * levelFactor * job.salaryMultiplier);
}

export function getTotalNetWorth(state: GameState): number {
  const assetsValue = state.assets.reduce((sum, item) => sum + item.sellPrice, 0);
  const investValue =
    state.investments.safe + state.investments.stock + state.investments.venture;
  return Math.round(state.money + assetsValue + investValue);
}

export function getCharacterMoodState(state: GameState): CharacterMoodState {
  if (state.isSick || state.stats.health < 30) return 'sick';
  if (state.age >= 65 && state.stats.health < 60) return 'aging';
  if (state.stats.mood >= 78) return 'happy';
  return 'normal';
}

export function getMoodEfficiencyMultiplier(mood: number): number {
  if (mood >= 75) return 1.2;
  if (mood < 25) return 0.75;
  return 1;
}

export function getBestTravelDiscount(state: GameState): {
  discount: number;
  doubleAdventure: boolean;
} {
  let discount = 0;
  let doubleAdventure = false;
  for (const item of state.assets) {
    if (typeof item.travelDiscount === 'number' && item.travelDiscount > discount) {
      discount = item.travelDiscount;
    }
    if (item.travelDoubleAdventure) {
      doubleAdventure = true;
    }
  }
  return { discount: clamp(discount, 0, 1), doubleAdventure };
}

export function addLog(
  state: GameState,
  category: YearLogEntry['category'],
  text: string,
): void {
  state.logs.unshift({
    age: state.age,
    stage: state.stage,
    category,
    text,
  });
  if (state.logs.length > 300) {
    state.logs.length = 300;
  }
}

const RARITY_RANK: Record<Rarity, number> = {
  N: 1,
  R: 2,
  SR: 3,
  SSR: 4,
  UR: 5,
};

export function recordHighlight(
  state: GameState,
  cardId: string,
  name: string,
  rarity: Rarity,
): void {
  if (RARITY_RANK[rarity] < RARITY_RANK.SR) return;
  if (state.highlightCards.some((h) => h.cardId === cardId)) return;
  state.highlightCards.push({ cardId, name, rarity });
  state.highlightCards.sort((a, b) => RARITY_RANK[b.rarity] - RARITY_RANK[a.rarity]);
  if (state.highlightCards.length > 8) {
    state.highlightCards.length = 8;
  }
}

export function applyStatDelta(state: GameState, delta?: StatDelta): string[] {
  if (!delta) return [];
  const parts: string[] = [];

  if (typeof delta.health === 'number' && delta.health !== 0) {
    state.stats.health = clampStat(state.stats.health + delta.health);
    parts.push(`健康 ${delta.health > 0 ? '+' : ''}${delta.health}`);
  }
  if (typeof delta.mood === 'number' && delta.mood !== 0) {
    state.stats.mood = clampStat(state.stats.mood + delta.mood);
    parts.push(`心情 ${delta.mood > 0 ? '+' : ''}${delta.mood}`);
  }
  if (typeof delta.intellect === 'number' && delta.intellect !== 0) {
    state.stats.intellect = clampStat(state.stats.intellect + delta.intellect);
    parts.push(`智力 ${delta.intellect > 0 ? '+' : ''}${delta.intellect}`);
  }
  if (typeof delta.charm === 'number' && delta.charm !== 0) {
    state.stats.charm = clampStat(state.stats.charm + delta.charm);
    parts.push(`魅力 ${delta.charm > 0 ? '+' : ''}${delta.charm}`);
  }
  if (typeof delta.money === 'number' && delta.money !== 0) {
    const nextMoney = state.money + delta.money;
    if (nextMoney < 0) {
      state.money = 0;
      state.stats.mood = clampStat(state.stats.mood - 5);
      parts.push(`现金归零（不足抵扣 ¥${Math.abs(delta.money).toLocaleString()}，心情 -5）`);
    } else {
      state.money = Math.round(nextMoney);
      parts.push(
        `金钱 ${delta.money > 0 ? '+¥' : '-¥'}${Math.abs(delta.money).toLocaleString()}`,
      );
    }
  }
  if (typeof delta.maxEnergyBonus === 'number' && delta.maxEnergyBonus !== 0) {
    state.modifiers.maxEnergyBonus += delta.maxEnergyBonus;
    syncMaxEnergy(state);
    parts.push(
      `精力上限 ${delta.maxEnergyBonus > 0 ? '+' : ''}${delta.maxEnergyBonus}`,
    );
  }
  if (typeof delta.energy === 'number' && delta.energy !== 0) {
    state.energy = clamp(state.energy + delta.energy, 0, state.maxEnergy + 50);
    parts.push(`精力 ${delta.energy > 0 ? '+' : ''}${delta.energy}`);
  }

  return parts;
}

export function addNpcToState(
  state: GameState,
  seed: NpcSeed,
  cardId?: string,
): { added: boolean; summary: string } {
  const existing = state.npcs.find((n) => n.id === seed.id);
  if (existing) {
    if (!existing.isAlive) {
      state.stats.mood = clampStat(state.stats.mood + 3);
      return {
        added: false,
        summary: `忆起故人「${existing.name}」的旧日点滴，心情 +3`,
      };
    }
    existing.affinity = clampStat(existing.affinity + 10);
    existing.mood = 'happy';
    state.stats.mood = clampStat(state.stats.mood + 4);
    return {
      added: false,
      summary: `与老朋友「${existing.name}」默契加深：好感 +10、心情 +4`,
    };
  }

  const isPartner = seed.role === '伴侣' || seed.role === '恋人' || seed.category === 'partner';
  const inferredCategory =
    seed.category ??
    (isPartner
      ? 'partner'
      : seed.role === '家人' || seed.role === '父亲' || seed.role === '母亲' || seed.role === '亲戚'
        ? 'family'
        : seed.role === '职场' || seed.role === '贵人' || seed.role === '师长'
          ? 'work'
          : 'friend');
  const computedAge = Math.max(
    seed.minBaseAge ?? 1,
    state.age + (seed.ageOffset ?? 0),
  );
  const initialAffinity = clampStat(seed.initialAffinity);

  const npc: NpcInstance = {
    id: seed.id,
    cardId,
    name: seed.name,
    role: seed.role,
    gender: seed.gender ?? 'other',
    age: computedAge,
    mood: seed.initialMood ?? 'calm',
    category: inferredCategory,
    relationStatus: isPartner
      ? 'dating'
      : initialAffinity >= 60
        ? 'friend'
        : 'acquaintance',
    isAlive: true,
    immortal: seed.immortal,
    affinity: initialAffinity,
    isPartner,
    canRomance: Boolean(
      seed.canRomance ||
        seed.role === '伴侣候选' ||
        seed.role === '伴侣' ||
        seed.role === '恋人' ||
        seed.role === '心动对象',
    ),
    wealthTier: seed.wealthTier ?? 'mid',
    perkType: seed.perkType ?? 'mood',
    perkAmount: seed.perkAmount ?? 6,
    metAge: state.age,
  };
  state.npcs.push(npc);
  return {
    added: true,
    summary: `结识「${npc.name}」（${npc.role}，${npc.age} 岁，好感 ${npc.affinity}）`,
  };
}

export function addAssetToState(
  state: GameState,
  assetDef: AssetDefinition,
): { convertedToCash: boolean; summary: string } {
  // 免死道具限持 1 件：防止免死堆叠过量破坏紧张感
  if (assetDef.category === 'shield') {
    const existingShieldIdx = state.assets.findIndex((a) => a.category === 'shield');
    if (existingShieldIdx >= 0) {
      const existingShield = state.assets[existingShieldIdx];
      const newPri = assetDef.shieldPriority ?? 1;
      const oldPri = existingShield.shieldPriority ?? 1;
      if (newPri > oldPri) {
        const oldPayout = Math.max(1500, Math.round(existingShield.sellPrice * 0.45));
        state.assets.splice(existingShieldIdx, 1);
        state.money += oldPayout;
        state.assets.push({
          ...assetDef,
          instanceId: `${assetDef.id}_${state.age}_${state.assets.length + 1}`,
          acquiredAge: state.age,
        });
        return {
          convertedToCash: false,
          summary: `护身升级！换上「${assetDef.name}」，旧「${existingShield.name}」折现 +¥${oldPayout.toLocaleString()}`,
        };
      }
      const payout = Math.max(1500, Math.round(assetDef.sellPrice * 0.4));
      state.money += payout;
      return {
        convertedToCash: true,
        summary: `已持有免死护身（上限 1 件），「${assetDef.name}」自动折现 +¥${payout.toLocaleString()}`,
      };
    }
  }

  const isUniqueCategory =
    assetDef.category === 'property' ||
    assetDef.category === 'vehicle' ||
    assetDef.category === 'pet';

  const duplicate = isUniqueCategory && state.assets.some((a) => a.id === assetDef.id);
  if (duplicate) {
    const payout = Math.max(600, Math.round(assetDef.sellPrice * 0.45));
    state.money += payout;
    return {
      convertedToCash: true,
      summary: `已持有「${assetDef.name}」，自动折现 +¥${payout.toLocaleString()}`,
    };
  }

  const instance: AssetInstance = {
    ...assetDef,
    instanceId: `${assetDef.id}_${state.age}_${state.assets.length + 1}`,
    acquiredAge: state.age,
  };
  state.assets.push(instance);
  return {
    convertedToCash: false,
    summary: `获得物品「${assetDef.name}」`,
  };
}

export function tryTriggerSickness(state: GameState): string | null {
  if (state.isSick) return null;
  if (state.modifiers.autoCureFirstSickness) {
    state.modifiers.autoCureFirstSickness = false;
    state.stats.health = clampStat(state.stats.health + 20);
    // 同步消耗开光红绳（如仍在背包）
    const idx = state.assets.findIndex((a) => a.id === 'asset_birth_red_string');
    if (idx >= 0) {
      state.assets.splice(idx, 1);
    }
    const text = '襁褓平安符发威！首次生病被自动化解并回复健康 +20！';
    addLog(state, 'milestone', text);
    return text;
  }
  state.isSick = true;
  syncMaxEnergy(state);
  return '触发「生病」状态（精力上限 -15，请尽快前往医疗看诊）';
}

export function isQuestSatisfied(state: GameState, quest: ActiveQuest): boolean {
  switch (quest.goalType) {
    case 'intellect_reach':
      return state.stats.intellect >= quest.targetValue;
    case 'cash_reach':
      return state.money >= quest.targetValue;
    case 'health_reach':
      return state.stats.health >= quest.targetValue;
    case 'charm_reach':
      return state.stats.charm >= quest.targetValue;
    case 'intellect_and_job':
      return state.stats.intellect >= quest.targetValue && state.job !== null;
    case 'survive_healthy':
      return !state.isGameOver && state.stats.health >= quest.targetValue;
    case 'net_worth_reach':
      return getTotalNetWorth(state) >= quest.targetValue;
    case 'two_stats_reach': {
      const vals = [
        state.stats.health,
        state.stats.mood,
        state.stats.intellect,
        state.stats.charm,
      ];
      return vals.filter((v) => v >= quest.targetValue).length >= 2;
    }
  }
}

export function evaluateActiveQuests(state: GameState): string[] {
  if (state.isGameOver || state.quests.length === 0) return [];
  const completedLogs: string[] = [];
  const remaining: ActiveQuest[] = [];

  for (const quest of state.quests) {
    if (isQuestSatisfied(state, quest)) {
      const rewardParts = applyStatDelta(state, quest.reward);
      if (quest.reward.salaryBonusRate && state.job) {
        state.job.salaryMultiplier = Number(
          (state.job.salaryMultiplier * (1 + quest.reward.salaryBonusRate)).toFixed(3),
        );
        rewardParts.push(`年薪永久 +${Math.round(quest.reward.salaryBonusRate * 100)}%`);
      }
      if (quest.reward.allNpcAffinity) {
        state.npcs.forEach((npc) => {
          if (npc.isAlive) {
            npc.affinity = clampStat(npc.affinity + quest.reward.allNpcAffinity!);
          }
        });
        rewardParts.push(`全体在世 NPC 好感 +${quest.reward.allNpcAffinity}`);
      }
      if (quest.reward.longevityBuff) {
        state.modifiers.longevityBuff = true;
        rewardParts.push('获得「长寿达人」增益');
      }
      if (quest.reward.grantAssetCardId) {
        const grantCard = DAILY_CARD_BY_ID[quest.reward.grantAssetCardId];
        if (grantCard?.asset) {
          const res = addAssetToState(state, grantCard.asset);
          rewardParts.push(res.summary);
        }
      }
      const msg = `限时任务「${quest.title}」达成！获得：${rewardParts.join('，')}`;
      addLog(state, 'quest', msg);
      completedLogs.push(msg);
    } else {
      remaining.push(quest);
    }
  }

  state.quests = remaining;
  return completedLogs;
}

export function finalizeEnding(
  state: GameState,
  endingType: EndingType,
  title: string,
  cause: string,
  deathCardId?: string,
  storage?: StorageLike | null,
): EndingSummary {
  const finalNetWorth = getTotalNetWorth(state);
  const summary: EndingSummary = {
    endingType,
    title,
    cause,
    finalAge: state.age,
    finalStage: getLifeStageByAge(state.age),
    finalStats: { ...state.stats },
    finalCash: state.money,
    finalNetWorth,
    highlightCards: [...state.highlightCards],
    newCodexCount: state.runNewCodexIds.length,
    deathCardId,
  };

  state.isGameOver = true;
  state.ending = summary;
  state.bubbleText = `【人生落幕】${title}：${cause}`;
  addLog(state, 'ending', `${title} — ${cause}（享年 ${state.age} 岁，总资产 ¥${finalNetWorth.toLocaleString()}）`);
  recordRunCompletionInCodex(state.age, finalNetWorth, endingType, storage);
  return summary;
}

export function checkHealthZeroEnding(
  state: GameState,
  storage?: StorageLike | null,
): boolean {
  if (state.isGameOver) return true;
  if (state.stats.health <= 0) {
    finalizeEnding(
      state,
      'health_zero',
      state.isSick ? '积劳成疾' : '透支猝死',
      state.isSick
        ? '病痛未及时治愈导致健康归零，遗憾告别了命运卡包。'
        : '过度透支身体导致健康归零，倒在了逐梦路上。',
      undefined,
      storage,
    );
    return true;
  }
  return false;
}
