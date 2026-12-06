import { DAILY_CARDS } from '../data/dailyCards';
import {
  ALL_SIMPLE_ACTIONS,
  INVESTMENT_CONFIGS,
  JOB_CATALOG,
} from '../data/modules';
import { getEducationSalaryBonusRate } from './educationEngine';
import {
  addLog,
  addNpcToState,
  applyStatDelta,
  checkHealthZeroEnding,
  clamp,
  clampStat,
  cloneState,
  evaluateActiveQuests,
  getBestTravelDiscount,
  getCurrentAnnualSalary,
  getMoodEfficiencyMultiplier,
  matchesCardAge,
  syncMaxEnergy,
} from './helpers';
import { defaultRng, type Rng } from './rng';
import { saveGameState, type StorageLike } from './storage';
import type { ActionResult, GameState, LifeStage, StatDelta } from './types';

const STAGE_ORDER: Record<LifeStage, number> = {
  child: 0,
  youth: 1,
  adult: 2,
  middle: 3,
  elder: 4,
};

function scalePositiveStatDelta(delta: StatDelta, multiplier: number): StatDelta {
  if (multiplier === 1) return delta;
  const scale = (val?: number) => {
    if (typeof val !== 'number') return undefined;
    return val > 0 ? Math.max(1, Math.round(val * multiplier)) : val;
  };
  return {
    health: scale(delta.health),
    mood: scale(delta.mood),
    intellect: scale(delta.intellect),
    charm: scale(delta.charm),
    money: scale(delta.money),
    energy: delta.energy,
    maxEnergyBonus: delta.maxEnergyBonus,
  };
}

/**
 * 执行 学习/兼职/退休、活动、出行、医疗 的通用选项卡片动作
 */
export function performSimpleAction(
  inputState: GameState,
  actionId: string,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  const action = ALL_SIMPLE_ACTIONS.find((a) => a.id === actionId);
  if (!action) {
    return { ok: false, message: `未知行动：${actionId}`, state: inputState };
  }
  if (action.stages !== 'all' && !action.stages.includes(inputState.stage)) {
    return { ok: false, message: '当前人生阶段暂不可执行此行动。', state: inputState };
  }
  if (typeof action.minAge === 'number' && inputState.age < action.minAge) {
    return {
      ok: false,
      message: `需年满 ${action.minAge} 岁才可进行「${action.name}」。`,
      state: inputState,
    };
  }
  if (typeof action.maxAge === 'number' && inputState.age > action.maxAge) {
    return {
      ok: false,
      message: `「${action.name}」仅限 ${action.maxAge} 岁及以下执行。`,
      state: inputState,
    };
  }
  if (action.oncePerYearFlag && inputState.yearlyFlags[action.oncePerYearFlag]) {
    return { ok: false, message: `「${action.name}」每年仅可执行 1 次。`, state: inputState };
  }
  if (action.requiresSeniorCareer && !inputState.reachedSeniorJob) {
    return { ok: false, message: '需要退休前达到中高级岗位才可受聘顾问。', state: inputState };
  }
  if (action.minIntellect && inputState.stats.intellect < action.minIntellect) {
    return {
      ok: false,
      message: `智力不足（需要 ${action.minIntellect}，当前 ${inputState.stats.intellect}）。`,
      state: inputState,
    };
  }
  if (action.minCharm && inputState.stats.charm < action.minCharm) {
    return {
      ok: false,
      message: `魅力不足（需要 ${action.minCharm}，当前 ${inputState.stats.charm}）。`,
      state: inputState,
    };
  }
  if (inputState.energy < action.energyCost) {
    return {
      ok: false,
      message: `精力不足（需要 ${action.energyCost}，当前 ${inputState.energy}）。`,
      state: inputState,
    };
  }

  // 计算实际费用（含出行载具折扣 / 医疗免费警醒券 / 退休回忆录智力翻倍版税）
  let effectiveMoneyCost = action.moneyCost;
  let usedFreeMedicalPass = false;
  if (action.module === 'travel' && effectiveMoneyCost > 0) {
    const { discount } = getBestTravelDiscount(inputState);
    effectiveMoneyCost = Math.round(effectiveMoneyCost * (1 - discount));
  }
  if (
    action.module === 'medical' &&
    (action.tab === '门诊看病' || action.tab === '健康体检') &&
    inputState.modifiers.freeMedicalPass
  ) {
    effectiveMoneyCost = 0;
    usedFreeMedicalPass = true;
  }
  if (action.id === 'sw_elder_memoir' && inputState.stats.intellect >= 70) {
    effectiveMoneyCost = -3500;
  }

  if (effectiveMoneyCost > 0 && inputState.money < effectiveMoneyCost) {
    return {
      ok: false,
      message: `金钱不足（需要 ¥${effectiveMoneyCost.toLocaleString()}，当前 ¥${inputState.money.toLocaleString()}）。`,
      state: inputState,
    };
  }

  const state = cloneState(inputState);
  state.energy -= action.energyCost;

  if (usedFreeMedicalPass) {
    state.modifiers.freeMedicalPass = false;
  }

  // 心情效率加成（学习/兼职类收益受高/低心情影响）
  const moodMult =
    action.module === 'study_work' ? getMoodEfficiencyMultiplier(state.stats.mood) : 1;

  if (effectiveMoneyCost > 0) {
    state.money -= effectiveMoneyCost;
  } else if (effectiveMoneyCost < 0) {
    const earned = Math.round(Math.abs(effectiveMoneyCost) * moodMult);
    state.money += earned;
  }

  const scaledDelta =
    action.module === 'study_work'
      ? scalePositiveStatDelta(action.statDelta, moodMult)
      : action.statDelta;
  const parts = applyStatDelta(state, scaledDelta);

  if (effectiveMoneyCost < 0) {
    parts.unshift(`赚取 +¥${Math.round(Math.abs(effectiveMoneyCost) * moodMult).toLocaleString()}`);
  } else if (usedFreeMedicalPass) {
    parts.push('使用「亚健康警醒券」本次免费！');
  }

  if (action.oncePerYearFlag) {
    state.yearlyFlags[action.oncePerYearFlag] = true;
  }

  if (action.curesSickness && state.isSick) {
    state.isSick = false;
    syncMaxEnergy(state);
    parts.push('已治愈「生病」状态');
  }

  if (action.preventsSicknessThisYear) {
    parts.push('本年度生病概率已清零');
  }

  if (action.allergyRiskChance && rng.next() < action.allergyRiskChance) {
    state.stats.health = clampStat(state.stats.health - 6);
    parts.push('轻微过敏，健康 -6');
  }

  // 出行奇遇与额外 NPC 邂逅
  if (action.module === 'travel' && action.adventureChance) {
    const { doubleAdventure } = getBestTravelDiscount(state);
    const chance = Math.min(0.95, action.adventureChance * (doubleAdventure ? 2 : 1));
    if (rng.next() < chance) {
      const tier = action.adventureTier ?? 'local';
      // 45% 概率结识尚未认识的合法 NPC，55% 概率触发旅途财物/属性奇遇
      const allowedRarities =
        tier === 'local'
          ? ['N', 'R']
          : tier === 'domestic'
            ? ['R', 'SR']
            : ['SR', 'SSR'];
      const availableEncounterCards = DAILY_CARDS.filter(
        (c) =>
          c.type === 'encounter' &&
          c.npc &&
          allowedRarities.includes(c.rarity) &&
          matchesCardAge(c, state.age, state.stage) &&
          !state.npcs.some((n) => n.id === c.npc!.id),
      );

      if (availableEncounterCards.length > 0 && rng.next() < 0.45) {
        const picked = rng.pick(availableEncounterCards);
        const npcRes = addNpcToState(state, picked.npc!, picked.id);
        parts.push(`旅途奇遇！${npcRes.summary}`);
      } else {
        const bonusMoney =
          tier === 'local'
            ? rng.int(180, 480)
            : tier === 'domestic'
              ? rng.int(800, 2400)
              : rng.int(3200, 9000);
        state.money += bonusMoney;
        state.stats.mood = clampStat(state.stats.mood + 3);
        parts.push(`旅途奇遇捡漏赚了 +¥${bonusMoney.toLocaleString()}，心情 +3！`);
      }
    }
  }

  const died = checkHealthZeroEnding(state, storage);
  if (!died) {
    const questDone = evaluateActiveQuests(state);
    if (questDone.length > 0) parts.push(...questDone);
  }

  const msg = `完成「${action.name}」：${parts.join('，')}`;
  if (!state.isGameOver) {
    state.bubbleText = msg;
  }
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state };
}

/**
 * 成年/中年期：应聘或跳槽到正式岗位
 */
export function applyForJob(
  inputState: GameState,
  jobId: string,
  storage?: StorageLike | null,
): ActionResult {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  if (inputState.stage !== 'adult' && inputState.stage !== 'middle') {
    return { ok: false, message: '正式工作仅在成年期与中年期（23~64 岁）开放应聘。', state: inputState };
  }
  if (inputState.yearlyFlags.changedJobThisYear) {
    return { ok: false, message: '今年已经换过工作了，明年再来应聘吧。', state: inputState };
  }
  const jobDef = JOB_CATALOG.find((j) => j.id === jobId);
  if (!jobDef) {
    return { ok: false, message: `未知岗位：${jobId}`, state: inputState };
  }
  if (inputState.job?.jobId === jobDef.id) {
    return { ok: false, message: `你已经在担任「${jobDef.name}」啦。`, state: inputState };
  }
  if (jobDef.minIntellect && inputState.stats.intellect < jobDef.minIntellect) {
    return {
      ok: false,
      message: `智力未达门槛（需要 ${jobDef.minIntellect}，当前 ${inputState.stats.intellect}）。`,
      state: inputState,
    };
  }
  if (jobDef.minCharm && inputState.stats.charm < jobDef.minCharm) {
    return {
      ok: false,
      message: `魅力未达门槛（需要 ${jobDef.minCharm}，当前 ${inputState.stats.charm}）。`,
      state: inputState,
    };
  }
  if (inputState.energy < 20) {
    return { ok: false, message: '精力不足（应聘需要 20 精力）。', state: inputState };
  }

  const state = cloneState(inputState);
  state.energy -= 20;
  state.yearlyFlags.changedJobThisYear = true;
  const keepMultiplier = state.job?.salaryMultiplier ?? 1;
  const degreeBonus = getEducationSalaryBonusRate(state.education);
  const effectiveBaseSalary = Math.round(jobDef.baseSalary * (1 + degreeBonus));
  state.job = {
    jobId: jobDef.id,
    jobName: jobDef.name,
    level: 0,
    baseSalary: effectiveBaseSalary,
    salaryMultiplier: keepMultiplier,
    yearsWorked: 0,
  };
  const annual = getCurrentAnnualSalary(state.job);
  state.highestSalaryAchieved = Math.max(state.highestSalaryAchieved, annual);
  if (jobDef.isSeniorTier) {
    state.reachedSeniorJob = true;
  }

  evaluateActiveQuests(state);
  const degreeNote =
    degreeBonus > 0 ? `（含「${state.education.highestDegree}」+${Math.round(degreeBonus * 100)}% 起薪红利）` : '';
  const msg = `成功入职「${jobDef.name}」${degreeNote}，当前年薪 ¥${annual.toLocaleString()}（点下一年自动发薪）！`;
  state.bubbleText = msg;
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state };
}

/**
 * 成年/中年期在职行动：拼命冲业绩（拿奖金 + 概率升职）
 */
export function workForPromotion(
  inputState: GameState,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult<{ promoted: boolean; bonus: number }> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  if (!inputState.job) {
    return { ok: false, message: '当前没有在职工作，请先应聘一个岗位！', state: inputState };
  }
  if (inputState.yearlyFlags.promotedThisYear) {
    return { ok: false, message: '今年已经冲过一次业绩了，注意劳逸结合！', state: inputState };
  }
  if (inputState.energy < 40) {
    return { ok: false, message: '精力不足（冲业绩需要 40 精力）。', state: inputState };
  }

  const state = cloneState(inputState);
  state.energy -= 40;
  state.yearlyFlags.promotedThisYear = true;

  const jobDef = JOB_CATALOG.find((j) => j.id === state.job!.jobId);
  const maxLevel = jobDef?.maxLevel ?? 4;
  const moodMult = getMoodEfficiencyMultiplier(state.stats.mood);
  const baseBonus = Math.round(getCurrentAnnualSalary(state.job!) * 0.05);
  const bonus = Math.round(clamp(baseBonus, 2000, 10000) * moodMult);

  state.money += bonus;
  state.stats.health = clampStat(state.stats.health - 5);
  state.stats.mood = clampStat(state.stats.mood - 5);

  const promoteChance = clamp(
    0.35 + (state.stats.intellect - 50) * 0.005 + (state.stats.mood - 50) * 0.003,
    0.15,
    0.85,
  );
  let promoted = false;
  if (state.job!.level < maxLevel && rng.next() < promoteChance) {
    state.job!.level += 1;
    promoted = true;
    const newSalary = getCurrentAnnualSalary(state.job!);
    state.highestSalaryAchieved = Math.max(state.highestSalaryAchieved, newSalary);
    if (state.job!.level >= 2) {
      state.reachedSeniorJob = true;
    }
  }

  const died = checkHealthZeroEnding(state, storage);
  if (!died) {
    evaluateActiveQuests(state);
  }

  const msg = promoted
    ? `业绩爆表！获得奖金 +¥${bonus.toLocaleString()}，并成功升职至 Lv.${state.job!.level + 1}（年薪涨至 ¥${getCurrentAnnualSalary(state.job!).toLocaleString()}）！`
    : `拼命冲业绩拿到奖金 +¥${bonus.toLocaleString()}（健康 -5、心情 -5），距离升职还差临门一脚。`;

  if (!state.isGameOver) {
    state.bubbleText = msg;
  }
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state, data: { promoted, bonus } };
}

export type SocialActionType = 'chat' | 'gift' | 'date' | 'confess' | 'borrow' | 'memorial';

/**
 * 模块二：人际互动（闲聊 / 送礼 / 约会 / 表白 / 借钱求助 / 追思已故亲友）
 */
export function performSocialAction(
  inputState: GameState,
  npcId: string,
  actionType: SocialActionType,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  const target = inputState.npcs.find((n) => n.id === npcId);
  if (!target) {
    return { ok: false, message: '未找到该 NPC。', state: inputState };
  }

  // 已故 NPC 仅支持「献花追思」
  if (!target.isAlive) {
    if (actionType !== 'memorial') {
      return { ok: false, message: `「${target.name}」已仙逝，仅可进行献花追思。`, state: inputState };
    }
    if (inputState.energy < 5) {
      return { ok: false, message: '精力不足（献花追思需要 5 精力）。', state: inputState };
    }
    const state = cloneState(inputState);
    state.energy -= 5;
    state.stats.mood = clampStat(state.stats.mood + 2);
    const msg = `为故人「${target.name}」献上一束白菊追思，怀念往昔温情（心情 +2）。`;
    state.bubbleText = msg;
    addLog(state, 'action', msg);
    saveGameState(state, storage);
    return { ok: true, message: msg, state };
  }

  if (actionType === 'memorial') {
    return { ok: false, message: `「${target.name}」健在安好呢！`, state: inputState };
  }

  const spec: Record<
    Exclude<SocialActionType, 'memorial'>,
    { label: string; energy: number; money: number; minAge: number }
  > = {
    chat: {
      label: inputState.age < 3 ? '牙牙学语撒娇' : '闲聊叙旧',
      energy: 10,
      money: 0,
      minAge: 0,
    },
    gift: { label: '赠送精致礼物', energy: 10, money: 800, minAge: 6 },
    date: { label: '浪漫约会 / 请吃大餐', energy: 20, money: 2000, minAge: 16 },
    confess: { label: '深情表白', energy: 20, money: 2200, minAge: 16 },
    borrow: { label: '开口求助 / 借钱', energy: 15, money: 0, minAge: 10 },
  };
  const cfg = spec[actionType];

  if (inputState.age < cfg.minAge) {
    return { ok: false, message: `「${cfg.label}」将在 ${cfg.minAge} 岁后解锁。`, state: inputState };
  }
  if (actionType === 'confess') {
    if (inputState.yearlyFlags.confessedThisYear) {
      return { ok: false, message: '今年已经表白过一次了，明年再鼓起勇气吧。', state: inputState };
    }
    if (!target.canRomance || target.isPartner) {
      return {
        ok: false,
        message: target.isPartner ? `「${target.name}」已经是你的恋人/配偶啦！` : `「${target.name}」不是恋爱对象。`,
        state: inputState,
      };
    }
  }
  if (actionType === 'borrow' && inputState.yearlyFlags.borrowedThisYear) {
    return { ok: false, message: '每年最多向亲友求助借钱 1 次。', state: inputState };
  }
  if (inputState.energy < cfg.energy) {
    return { ok: false, message: `精力不足（需要 ${cfg.energy} 精力）。`, state: inputState };
  }
  if (inputState.money < cfg.money) {
    return { ok: false, message: `金钱不足（需要 ¥${cfg.money.toLocaleString()}）。`, state: inputState };
  }

  const state = cloneState(inputState);
  const npc = state.npcs.find((n) => n.id === npcId)!;
  state.energy -= cfg.energy;
  state.money -= cfg.money;

  const charmBonus = Math.round(state.stats.charm / 25);
  let msg = '';

  switch (actionType) {
    case 'chat': {
      const gain = clamp(6 + charmBonus, 6, 10);
      npc.affinity = clampStat(npc.affinity + gain);
      if (npc.affinity >= 60 && npc.relationStatus === 'acquaintance') {
        npc.relationStatus = 'friend';
      }
      if (npc.mood === 'down' || npc.mood === 'stressed') npc.mood = 'calm';
      else if (npc.mood === 'calm') npc.mood = 'happy';
      state.stats.mood = clampStat(state.stats.mood + 2);
      msg =
        state.age < 3
          ? `向「${npc.name}」伸手撒娇咯咯笑：好感 +${gain}，心情 +2。`
          : `和「${npc.name}」愉快叙旧：好感 +${gain}，心情 +2。`;
      break;
    }
    case 'gift': {
      const gain = clamp(16 + charmBonus, 16, 22);
      npc.affinity = clampStat(npc.affinity + gain);
      if (npc.affinity >= 60 && npc.relationStatus === 'acquaintance') {
        npc.relationStatus = 'friend';
      }
      npc.mood = npc.affinity >= 80 ? 'ecstatic' : 'happy';
      state.stats.mood = clampStat(state.stats.mood + 2);
      msg = `送给「${npc.name}」精致礼物：好感 +${gain}，对方开心极了！`;
      break;
    }
    case 'date': {
      npc.affinity = clampStat(npc.affinity + 22);
      npc.mood = 'ecstatic';
      state.stats.mood = clampStat(state.stats.mood + 5);
      state.stats.charm = clampStat(state.stats.charm + 1);
      msg = `与「${npc.name}」共进大餐：好感 +22，心情 +5，魅力 +1！`;
      break;
    }
    case 'confess': {
      state.yearlyFlags.confessedThisYear = true;
      const moodFactor = npc.mood === 'ecstatic' || npc.mood === 'happy' ? 0.08 : npc.mood === 'down' ? -0.08 : 0;
      const prob = clamp((npc.affinity - 30) / 100 + state.stats.charm * 0.004 + moodFactor, 0.05, 0.98);
      if (rng.next() < prob) {
        npc.isPartner = true;
        npc.relationStatus = 'dating';
        npc.category = 'partner';
        npc.role = '恋人';
        npc.mood = 'ecstatic';
        npc.affinity = clampStat(npc.affinity + 15);
        state.stats.mood = clampStat(state.stats.mood + 10);
        msg = `表白大成功！「${npc.name}」正式成为你的恋人（满 22 岁且好感≥80 可筹办婚礼），心情 +10！`;
      } else {
        npc.affinity = clampStat(npc.affinity - 6);
        npc.mood = 'calm';
        state.stats.mood = clampStat(state.stats.mood - 8);
        msg = `「${npc.name}」委婉发了张好人卡（好感 -6、心情 -8），提升魅力与好感再来！`;
      }
      break;
    }
    case 'borrow': {
      state.yearlyFlags.borrowedThisYear = true;
      if (npc.affinity < 70) {
        npc.affinity = clampStat(npc.affinity - 5);
        npc.mood = 'stressed';
        msg = `「${npc.name}」觉得交情还不够（需要好感 >= 70），婉拒了借钱请求。`;
      } else {
        const tierMoney: Record<typeof npc.wealthTier, number> = {
          low: 750,
          mid: 2250,
          high: 6000,
          tycoon: 12000,
        };
        const loan = tierMoney[npc.wealthTier];
        state.money += loan;
        npc.affinity = clampStat(npc.affinity - 15);
        msg = `「${npc.name}」仗义解囊相助 +¥${loan.toLocaleString()}！（好感 -15）`;
      }
      break;
    }
  }

  evaluateActiveQuests(state);
  state.bubbleText = msg;
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state };
}

/**
 * 模块三：一键变卖资产套现（0 精力消耗，方便开卡年凑钱买付费包）
 */
export function sellAsset(
  inputState: GameState,
  instanceId: string,
  storage?: StorageLike | null,
): ActionResult<{ cashReceived: number }> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  const idx = inputState.assets.findIndex((a) => a.instanceId === instanceId);
  if (idx < 0) {
    return { ok: false, message: '未找到该资产。', state: inputState };
  }
  const item = inputState.assets[idx];
  if (item.sellPrice <= 0) {
    return { ok: false, message: `「${item.name}」是不可变卖的挚爱伙伴！`, state: inputState };
  }

  const state = cloneState(inputState);
  state.assets.splice(idx, 1);
  state.money += item.sellPrice;

  evaluateActiveQuests(state);
  const msg = `变卖「${item.name}」套现 +¥${item.sellPrice.toLocaleString()}！`;
  state.bubbleText = msg;
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state, data: { cashReceived: item.sellPrice } };
}

/**
 * 模块三：主动使用功能消耗品（0 精力消耗）
 */
export function useConsumableAsset(
  inputState: GameState,
  instanceId: string,
  storage?: StorageLike | null,
): ActionResult {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  const idx = inputState.assets.findIndex((a) => a.instanceId === instanceId);
  if (idx < 0) {
    return { ok: false, message: '未找到该消耗品。', state: inputState };
  }
  const item = inputState.assets[idx];
  if (item.category !== 'consumable' || !item.consumableEffect) {
    return { ok: false, message: `「${item.name}」不是可主动使用的消耗品。`, state: inputState };
  }

  const state = cloneState(inputState);
  state.assets.splice(idx, 1);
  const eff = item.consumableEffect;
  const parts = applyStatDelta(state, {
    health: eff.health,
    mood: eff.mood,
    intellect: eff.intellect,
    charm: eff.charm,
    energy: eff.energy,
  });

  if (eff.cureSickness && state.isSick) {
    state.isSick = false;
    syncMaxEnergy(state);
    parts.push('治愈「生病」状态');
  }
  if (eff.luckyDice) {
    state.modifiers.luckyDiceActive = true;
    parts.push('下一次开卡掷骰子必出 1 点！');
  }

  const died = checkHealthZeroEnding(state, storage);
  if (!died) {
    evaluateActiveQuests(state);
  }

  const msg = `使用「${item.name}」：${parts.join('，')}`;
  if (!state.isGameOver) {
    state.bubbleText = msg;
  }
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state };
}

/**
 * 模块七：投资投入（稳健理财 / 股市基金 / 高危风投）
 */
export function depositInvestment(
  inputState: GameState,
  tier: 'safe' | 'stock' | 'venture',
  amount: number,
  storage?: StorageLike | null,
): ActionResult {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  const cfg = INVESTMENT_CONFIGS.find((c) => c.id === tier)!;
  if (STAGE_ORDER[inputState.stage] < STAGE_ORDER[cfg.minStage]) {
    return {
      ok: false,
      message:
        cfg.minStage === 'youth'
          ? '儿童期暂未开放投资，13 岁后解锁「稳健理财」。'
          : `「${cfg.name}」将在成年期（23 岁+）开放。`,
      state: inputState,
    };
  }
  const rounded = Math.floor(amount);
  if (rounded < cfg.minDeposit) {
    return {
      ok: false,
      message: `「${cfg.name}」单次起投金额为 ¥${cfg.minDeposit.toLocaleString()}。`,
      state: inputState,
    };
  }
  if (inputState.energy < cfg.energyCost) {
    return { ok: false, message: `精力不足（需要 ${cfg.energyCost} 精力）。`, state: inputState };
  }
  if (inputState.money < rounded) {
    return { ok: false, message: '手头现金不足。', state: inputState };
  }

  const state = cloneState(inputState);
  state.energy -= cfg.energyCost;
  state.money -= rounded;
  state.investments[tier] += rounded;

  const msg = `向「${cfg.name}」投入 ¥${rounded.toLocaleString()}（当前持仓 ¥${state.investments[tier].toLocaleString()}）。`;
  state.bubbleText = msg;
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state };
}

/**
 * 模块七：投资赎回（随时变现，方便开卡年买包）
 */
export function withdrawInvestment(
  inputState: GameState,
  tier: 'safe' | 'stock' | 'venture',
  amount: number,
  storage?: StorageLike | null,
): ActionResult {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  const cfg = INVESTMENT_CONFIGS.find((c) => c.id === tier)!;
  const holding = inputState.investments[tier];
  if (holding <= 0) {
    return { ok: false, message: `「${cfg.name}」当前没有可赎回的持仓。`, state: inputState };
  }
  if (inputState.energy < cfg.energyCost) {
    return { ok: false, message: `精力不足（需要 ${cfg.energyCost} 精力）。`, state: inputState };
  }
  const take = Math.min(holding, Math.max(1, Math.floor(amount)));

  const state = cloneState(inputState);
  state.energy -= cfg.energyCost;
  state.investments[tier] -= take;
  state.money += take;

  evaluateActiveQuests(state);
  const msg = `从「${cfg.name}」赎回 ¥${take.toLocaleString()} 现金！`;
  state.bubbleText = msg;
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state };
}
