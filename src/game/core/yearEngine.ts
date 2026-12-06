import { processAnnualEducationTick } from './educationEngine';
import {
  addLog,
  applyStatDelta,
  checkHealthZeroEnding,
  clampStat,
  cloneState,
  createEmptyYearlyFlags,
  evaluateActiveQuests,
  finalizeEnding,
  getCurrentAnnualSalary,
  syncMaxEnergy,
  tryTriggerSickness,
} from './helpers';
import { processAnnualNpcLifecycleAndEvents } from './npcEngine';
import { createYearDrawSession } from './packEngine';
import { defaultRng, type Rng } from './rng';
import { saveGameState, type StorageLike } from './storage';
import {
  getLifeStageByAge,
  LIFE_STAGE_META,
  type ActionResult,
  type GameState,
} from './types';

export interface YearSettlementReport {
  newAge: number;
  stageChanged: boolean;
  incomeSummary: string;
  investmentDelta: number;
  events: string[];
  isDrawYear: boolean;
}

/**
 * 严格按 Phase 0 规格执行年度 9 步结算（点击「下一年」）
 */
export function advanceYear(
  inputState: GameState,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult<YearSettlementReport> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已经结束。', state: inputState };
  }

  // 步骤 1：开卡年份 / 升学考试 / 待处理人际事件门控检查
  if (inputState.education.pendingExam) {
    return {
      ok: false,
      message: `请先参加「${inputState.education.pendingExam.title}」升学考试，再推进下一年！`,
      state: inputState,
    };
  }
  if (inputState.pendingNpcEvent) {
    return {
      ok: false,
      message: `请先处理人际事件「${inputState.pendingNpcEvent.title}」，再推进下一年！`,
      state: inputState,
    };
  }
  if (inputState.age === inputState.nextDrawAge) {
    if (!inputState.drawSession?.freePackOpened) {
      return {
        ok: false,
        message:
          inputState.age === 0
            ? '请先开启「0 岁初生命运包」并掷骰子后再推进下一年！'
            : '今年是命运开卡年份！必须先开启免费的「基础命运包」并掷骰子，才能进入下一年。',
        state: inputState,
      };
    }
    if (!inputState.drawSession.diceRolled) {
      return {
        ok: false,
        message: '本年开卡尚未掷骰子，请先掷 6 面骰子决定下次开卡年份。',
        state: inputState,
      };
    }
  }

  const state = cloneState(inputState);
  const events: string[] = [];

  // 步骤 2：年龄 +1 与人生阶段切换
  const prevStage = state.stage;
  state.age += 1;
  state.stage = getLifeStageByAge(state.age);
  const stageChanged = state.stage !== prevStage;
  if (stageChanged) {
    const label = LIFE_STAGE_META[state.stage].label;
    const msg = `跨入「${label}」（${state.age} 岁）！日常模块与卡池已更新。`;
    events.push(msg);
    addLog(state, 'milestone', msg);
  }

  // 步骤 3：零花钱 / 年薪 / 退休金入账
  let incomeSummary = '无固定薪资';
  if (state.age <= 22) {
    if (state.annualAllowance > 0) {
      state.money += state.annualAllowance;
      incomeSummary = `收到家庭零花钱 +¥${state.annualAllowance.toLocaleString()}`;
      events.push(incomeSummary);
    }
  } else if (state.age <= 64) {
    if (state.job) {
      const salary = getCurrentAnnualSalary(state.job);
      state.money += salary;
      state.job.yearsWorked += 1;
      state.highestSalaryAchieved = Math.max(state.highestSalaryAchieved, salary);
      incomeSummary = `「${state.job.jobName}」年薪到账 +¥${salary.toLocaleString()}`;
      events.push(incomeSummary);
    }
  } else {
    // 65+ 岁自动退休领退休金
    if (state.job) {
      const retiredSalary = getCurrentAnnualSalary(state.job);
      state.highestSalaryAchieved = Math.max(state.highestSalaryAchieved, retiredSalary);
      events.push(`正式从「${state.job.jobName}」光荣退休！`);
      state.job = null;
    }
    const pension = Math.max(
      12000,
      Math.min(72000, Math.round(state.highestSalaryAchieved * 0.3)),
    );
    state.money += pension;
    incomeSummary = `领取年度退休金 +¥${pension.toLocaleString()}`;
    events.push(incomeSummary);
  }

  // 步骤 4：资产被动收益、属性加成与宠物维护
  let passiveIncomeTotal = 0;
  for (const item of state.assets) {
    if (item.annualIncome && item.annualIncome > 0) {
      passiveIncomeTotal += item.annualIncome;
    }
    if (item.annualUpkeep && item.annualUpkeep > 0) {
      if (state.money >= item.annualUpkeep) {
        state.money -= item.annualUpkeep;
        if (item.annualStats) applyStatDelta(state, item.annualStats);
      } else if (item.annualStats) {
        // 余额不足跳过扣费，但宠物心情加成减半
        applyStatDelta(state, {
          mood: item.annualStats.mood ? Math.ceil(item.annualStats.mood / 2) : undefined,
          health: item.annualStats.health,
        });
      }
    } else if (item.annualStats) {
      applyStatDelta(state, item.annualStats);
    }
  }
  if (passiveIncomeTotal > 0) {
    state.money += passiveIncomeTotal;
    events.push(`资产租金与分红入账 +¥${passiveIncomeTotal.toLocaleString()}`);
  }

  // 步骤 5：三档投资年度结算
  let investmentDelta = 0;
  if (state.investments.safe > 0) {
    const rate = 0.03 + rng.next() * 0.025; // +3% ~ +5.5%
    const profit = Math.round(state.investments.safe * rate);
    state.investments.safe += profit;
    investmentDelta += profit;
    events.push(`稳健理财结算 +¥${profit.toLocaleString()}（+${(rate * 100).toFixed(1)}%）`);
  }
  if (state.investments.stock > 0) {
    const intellectShift = ((state.stats.intellect - 50) / 10) * 0.022;
    const minRate = -0.24 + intellectShift;
    const maxRate = 0.3 + intellectShift;
    const rate = minRate + rng.next() * (maxRate - minRate);
    const delta = Math.round(state.investments.stock * rate);
    state.investments.stock = Math.max(0, state.investments.stock + delta);
    investmentDelta += delta;
    events.push(
      `股市基金结算 ${delta >= 0 ? '+¥' : '-¥'}${Math.abs(delta).toLocaleString()}（${delta >= 0 ? '+' : ''}${(rate * 100).toFixed(1)}%）`,
    );
  }
  if (state.investments.venture > 0) {
    const roll = rng.next();
    let rate: number;
    if (roll < 0.58) {
      rate = -(0.4 + rng.next() * 0.6); // -40% ~ -100%
    } else if (roll < 0.86) {
      rate = 0.2 + rng.next() * 0.35; // +20% ~ +55%
    } else {
      rate = 1.2 + rng.next() * 1.6; // +120% ~ +280%
    }
    const delta = Math.round(state.investments.venture * rate);
    state.investments.venture = Math.max(0, state.investments.venture + delta);
    investmentDelta += delta;
    events.push(
      `高危风投结算 ${delta >= 0 ? '+¥' : '-¥'}${Math.abs(delta).toLocaleString()}（${delta >= 0 ? '+' : ''}${Math.round(rate * 100)}%）`,
    );
  }

  // 步骤 5.5：年度升学教育进度（3岁幼儿园、6岁小学、12岁初中、15岁高中、18岁大学、22岁毕业）
  const eduEvents = processAnnualEducationTick(state);
  events.push(...eduEvents);

  // 步骤 6：NPC 年度成长、心情波动、随机事件（压岁钱/婚礼邀请/故人逝世等）及高好感馈赠
  const npcLifecycleEvents = processAnnualNpcLifecycleAndEvents(state, rng);
  events.push(...npcLifecycleEvents);

  let npcTriggered = 0;
  for (const npc of state.npcs) {
    if (npcTriggered >= 2) break;
    if (!npc.isAlive) continue;
    if (npc.affinity >= 75 && rng.next() < 0.22) {
      npcTriggered += 1;
      switch (npc.perkType) {
        case 'money': {
          state.money += npc.perkAmount;
          events.push(`「${npc.name}」给你发了惊喜红包 +¥${npc.perkAmount.toLocaleString()}`);
          break;
        }
        case 'salary': {
          state.money += npc.perkAmount;
          events.push(`「${npc.name}」为你争取到额外绩效奖金 +¥${npc.perkAmount.toLocaleString()}`);
          break;
        }
        case 'health': {
          state.stats.health = clampStat(state.stats.health + npc.perkAmount);
          events.push(`「${npc.name}」贴心照料你，健康 +${npc.perkAmount}`);
          break;
        }
        case 'intellect': {
          state.stats.intellect = clampStat(state.stats.intellect + npc.perkAmount);
          events.push(`「${npc.name}」倾囊相授，智力 +${npc.perkAmount}`);
          break;
        }
        case 'random': {
          if (rng.next() < 0.5) {
            state.money += npc.perkAmount;
            events.push(`「${npc.name}」送来神秘星光礼盒 +¥${npc.perkAmount.toLocaleString()}`);
          } else {
            applyStatDelta(state, { health: 6, mood: 6, intellect: 6, charm: 6 });
            events.push(`「${npc.name}」送来时空祝福，全四维各 +6！`);
          }
          break;
        }
        default: {
          state.stats.mood = clampStat(state.stats.mood + npc.perkAmount);
          events.push(`「${npc.name}」约你叙旧聊天，心情 +${npc.perkAmount}`);
          break;
        }
      }
    }
  }

  // 步骤 7：限时任务先检达成，再倒计时与失败惩罚
  const earlyDone = evaluateActiveQuests(state);
  events.push(...earlyDone);

  if (state.quests.length > 0) {
    const stillActive = [];
    for (const q of state.quests) {
      q.remainingYears -= 1;
      if (q.remainingYears <= 0) {
        const penParts = applyStatDelta(state, q.penalty);
        const failMsg = `限时任务「${q.title}」到期失败！惩罚：${penParts.join('，') || q.penaltyText}`;
        events.push(failMsg);
        addLog(state, 'quest', failMsg);
      } else {
        stillActive.push(q);
      }
    }
    state.quests = stillActive;
  }

  // 步骤 8：自然衰老、心情过低惩罚、生病触发、健康归零与高龄老死/百岁结局
  let naturalDecay = 0;
  if (state.age >= 80) naturalDecay = rng.int(5, 7);
  else if (state.age >= 65) naturalDecay = rng.int(3, 4);
  else if (state.age >= 45) naturalDecay = rng.int(1, 2);

  if (naturalDecay > 0) {
    const scaledDecay = Math.max(
      1,
      Math.round(
        naturalDecay *
          state.modifiers.agingDecayMultiplier *
          (state.modifiers.longevityBuff ? 0.7 : 1),
      ),
    );
    state.stats.health = clampStat(state.stats.health - scaledDecay);
    events.push(`岁月流逝，健康自然衰减 -${scaledDecay}`);
  }

  if (state.stats.mood < 25 && rng.next() < 0.35) {
    state.stats.health = clampStat(state.stats.health - 4);
    events.push('长期心情低落引发亚健康，健康 -4');
  }

  if (state.isSick) {
    state.stats.health = clampStat(state.stats.health - 8);
    state.stats.mood = clampStat(state.stats.mood - 6);
    events.push('生病未愈持续消耗：健康 -8、心情 -6');
  } else if (!state.yearlyFlags.checkupDoneThisYear) {
    let sickProb = 0;
    if (state.stats.health < 20) sickProb = 0.5;
    else if (state.stats.health < 35) sickProb = 0.25;
    sickProb *= state.modifiers.sickChanceMultiplier;
    if (sickProb > 0 && rng.next() < sickProb) {
      const sickMsg = tryTriggerSickness(state);
      if (sickMsg) events.push(sickMsg);
    }
  }

  // 检查健康归零
  if (checkHealthZeroEnding(state, storage)) {
    saveGameState(state, storage);
    return {
      ok: true,
      message: state.ending!.cause,
      state,
      data: {
        newAge: state.age,
        stageChanged,
        incomeSummary,
        investmentDelta,
        events,
        isDrawYear: false,
      },
    };
  }

  // 检查百岁寿星结局
  if (state.age >= 100) {
    finalizeEnding(
      state,
      'centenarian',
      '百岁寿星',
      '历经整整一个世纪的命运拆包与风云变幻，你笑着迎来百岁圆满人生！',
      undefined,
      storage,
    );
    saveGameState(state, storage);
    return {
      ok: true,
      message: '达成隐藏圆满结局：百岁寿星！',
      state,
      data: {
        newAge: state.age,
        stageChanged,
        incomeSummary,
        investmentDelta,
        events,
        isDrawYear: false,
      },
    };
  }

  // 检查 75+ 岁自然辞世概率
  let oldAgeProb = 0;
  if (state.age >= 95) {
    oldAgeProb = state.stats.health >= 70 ? 0.12 : 0.22;
  } else if (state.age >= 85) {
    oldAgeProb = state.stats.health >= 70 ? 0.05 : 0.1;
  } else if (state.age >= 75) {
    oldAgeProb = state.stats.health >= 75 ? 0.015 : 0.03;
  }
  if (state.modifiers.longevityBuff) {
    oldAgeProb *= 0.6;
  }
  if (oldAgeProb > 0 && rng.next() < oldAgeProb) {
    finalizeEnding(
      state,
      'old_age',
      '寿终正寝',
      `在 ${state.age} 岁这一年，你于睡梦中安详合上人生卡册，无疾而终。`,
      undefined,
      storage,
    );
    saveGameState(state, storage);
    return {
      ok: true,
      message: '寿终正寝，进入人生结算单。',
      state,
      data: {
        newAge: state.age,
        stageChanged,
        incomeSummary,
        investmentDelta,
        events,
        isDrawYear: false,
      },
    };
  }

  // 步骤 9：重置年度标志、回满精力、检查是否进入新开卡年并生成气泡文案
  state.yearlyFlags = createEmptyYearlyFlags();
  syncMaxEnergy(state);
  state.energy = state.maxEnergy;

  const isDrawYear = state.age === state.nextDrawAge;
  if (isDrawYear) {
    state.drawSession = createYearDrawSession(state, rng);
    events.push('今年是命运开卡年份！可先筹钱，再点右下角「开卡」撕包。');
  } else {
    state.drawSession = null;
  }

  const summaryLine =
    events.length > 0 ? events.slice(0, 2).join('；') : `平安度过 ${state.age} 岁，精力已回满！`;
  state.bubbleText = isDrawYear
    ? `今年 ${state.age} 岁到了开卡年份！先看看存款够不够加购主题包吧～`
    : summaryLine;
  addLog(state, 'year', `${state.age} 岁年度结算：${events.join('；') || '平顺度过一年'}`);

  saveGameState(state, storage);
  return {
    ok: true,
    message: `已进入 ${state.age} 岁`,
    state,
    data: {
      newAge: state.age,
      stageChanged,
      incomeSummary,
      investmentDelta,
      events,
      isDrawYear,
    },
  };
}
