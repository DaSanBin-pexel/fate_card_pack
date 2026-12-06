import { BIRTH_RARITY_WEIGHTS, getBirthCardsBySlot } from '../data/birthCards';
import { DEATH_CARDS, NON_DEATH_DAILY_CARDS } from '../data/dailyCards';
import {
  BASIC_FREE_PACK,
  PACK_BY_ID,
  PAID_PACKS,
  STAGE_OFFER_TIERS,
} from '../data/packs';
import {
  addAssetToState,
  addLog,
  addNpcToState,
  applyStatDelta,
  checkHealthZeroEnding,
  clampStat,
  cloneState,
  evaluateActiveQuests,
  finalizeEnding,
  matchesCardAge,
  recordHighlight,
  syncMaxEnergy,
  tryTriggerSickness,
} from './helpers';
import { defaultRng, type Rng } from './rng';
import {
  recordCardUnlockInCodex,
  saveGameState,
  type StorageLike,
} from './storage';
import type {
  ActionResult,
  BirthCardDef,
  BirthSlot,
  DailyCardDef,
  DrawSession,
  DrawnCardOutcome,
  GameState,
  LifeStage,
  PackDefinition,
  PackProbabilityTable,
  PackTheme,
  Rarity,
} from './types';

const RARITY_ORDER: readonly Rarity[] = ['N', 'R', 'SR', 'SSR', 'UR'];

export function createBirthDrawSession(): DrawSession {
  return {
    age: 0,
    isBirthPack: true,
    freePackOpened: false,
    offers: [],
    drawnPacksHistory: [],
    diceRolled: false,
    diceResult: null,
  };
}

export function createYearDrawSession(state: GameState, rng: Rng = defaultRng): DrawSession {
  const tiers = STAGE_OFFER_TIERS[state.stage];
  const themes: PackTheme[] = [
    'wealth',
    'encounter',
    'miracle',
    'gambler',
    'wellness',
    'growth',
  ];
  const chosenThemes: PackTheme[] = [];
  const pool = [...themes];
  while (chosenThemes.length < 3 && pool.length > 0) {
    const picked = rng.pick(pool);
    chosenThemes.push(picked);
    pool.splice(pool.indexOf(picked), 1);
  }

  const offers = tiers.map((tier, idx) => {
    const theme = chosenThemes[idx];
    const pack = PAID_PACKS.find((p) => p.theme === theme && p.tier === tier)!;
    return {
      packId: pack.id,
      purchased: false,
    };
  });

  return {
    age: state.age,
    isBirthPack: false,
    freePackOpened: false,
    offers,
    drawnPacksHistory: [],
    diceRolled: false,
    diceResult: null,
  };
}

function pickRarityFromTable(
  table: PackProbabilityTable,
  rng: Rng,
  highRarityBoost = 1,
  srPlusLuckBonus = 0,
): Rarity {
  const weights: Array<{ rarity: Rarity; weight: number }> = RARITY_ORDER.map((rarity) => {
    let w = table[rarity];
    if (w > 0 && (rarity === 'SR' || rarity === 'SSR' || rarity === 'UR')) {
      w = w * highRarityBoost + srPlusLuckBonus * 100;
    }
    return { rarity, weight: w };
  });
  return rng.weightedPick(weights, (item) => item.weight).rarity;
}

function drawBirthCardForSlot(slot: BirthSlot, rng: Rng): BirthCardDef {
  const candidates = getBirthCardsBySlot(slot);
  const targetRarity = pickRarityFromTable(BIRTH_RARITY_WEIGHTS, rng);
  const exact = candidates.filter((c) => c.rarity === targetRarity);
  if (exact.length > 0) {
    return rng.pick(exact);
  }
  return rng.pick(candidates);
}

function applyBirthCard(
  state: GameState,
  card: BirthCardDef,
  storage?: StorageLike | null,
): DrawnCardOutcome {
  const parts = applyStatDelta(state, card.statDelta);

  if (typeof card.annualAllowance === 'number') {
    state.annualAllowance = card.annualAllowance;
    parts.push(`年度零花钱 ¥${card.annualAllowance.toLocaleString()}`);
  }
  if (typeof card.sickChanceMultiplier === 'number') {
    state.modifiers.sickChanceMultiplier *= card.sickChanceMultiplier;
    parts.push('抗病能力提升');
  }
  if (typeof card.agingDecayMultiplier === 'number') {
    state.modifiers.agingDecayMultiplier *= card.agingDecayMultiplier;
    parts.push('中老年健康衰减减半');
  }
  if (typeof card.srPlusLuckBonus === 'number') {
    state.modifiers.srPlusLuckBonus += card.srPlusLuckBonus;
    parts.push('SR+ 幸运微调 +3%');
  }
  if (card.autoCureFirstSickness) {
    state.modifiers.autoCureFirstSickness = true;
    parts.push('首次生病自动痊愈');
  }
  if (card.initialNpcs) {
    card.initialNpcs.forEach((npc) => {
      const res = addNpcToState(state, npc, card.id);
      parts.push(res.summary);
    });
  }
  if (card.initialAssets) {
    card.initialAssets.forEach((asset) => {
      const res = addAssetToState(state, asset);
      parts.push(res.summary);
    });
  }

  syncMaxEnergy(state);
  state.energy = state.maxEnergy;

  recordHighlight(state, card.id, card.name, card.rarity);
  const { isNew } = recordCardUnlockInCodex(card.id, false, storage);
  if (isNew && !state.runNewCodexIds.includes(card.id)) {
    state.runNewCodexIds.push(card.id);
  }

  const summary = parts.length > 0 ? parts.join('，') : '平稳开局';
  addLog(state, 'birth', `0 岁初生抽到【${card.rarity}】${card.name}：${summary}`);

  return {
    cardId: card.id,
    cardName: card.name,
    rarity: card.rarity,
    cardType: 'birth',
    birthSlot: card.slot,
    flavor: card.flavor,
    summary,
    isDeathCard: false,
    triggeredDeath: false,
    isNewCodex: isNew,
  };
}

/**
 * 开启 0 岁独立初生命运包（1 体质 + 1 身世 + 1 补充，0 死亡卡）
 */
export function openBirthPack(
  inputState: GameState,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult<DrawnCardOutcome[]> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  if (!inputState.drawSession?.isBirthPack) {
    return { ok: false, message: '当前不在 0 岁初生开包阶段。', state: inputState };
  }
  if (inputState.drawSession.freePackOpened) {
    return { ok: false, message: '0 岁初生命运包已经开启过了，请掷骰子决定下次开卡年份。', state: inputState };
  }

  const state = cloneState(inputState);
  const cards: BirthCardDef[] = [
    drawBirthCardForSlot('constitution', rng),
    drawBirthCardForSlot('origin', rng),
    drawBirthCardForSlot('supplement', rng),
  ];

  const outcomes = cards.map((card) => applyBirthCard(state, card, storage));

  state.drawSession!.freePackOpened = true;
  state.drawSession!.drawnPacksHistory.push({
    packId: 'pack_birth',
    packName: '0 岁初生命运包',
    outcomes,
  });
  state.bubbleText = `来到这个世界啦！获得了「${cards.map((c) => c.name).join(' + ')}」，快掷骰子吧！`;

  saveGameState(state, storage);
  return {
    ok: true,
    message: '成功开启 0 岁初生命运包！',
    state,
    data: outcomes,
  };
}

function pickCardForPackSlot(
  pack: PackDefinition,
  age: number,
  stage: LifeStage,
  isGuaranteeSlot: boolean,
  excludedIds: Set<string>,
  srPlusLuckBonus: number,
  rng: Rng,
): DailyCardDef {
  // 1. 独立死亡卡判定（付费包第 1 槽严格兑现稀有度保底，不抢占保底槽；儿童期额外 0.5x 保护）
  const effectiveDeathRate = stage === 'child' ? pack.deathRate * 0.5 : pack.deathRate;
  const ageDeathPool = DEATH_CARDS.filter(
    (c) => matchesCardAge(c, age, stage) && !excludedIds.has(c.id),
  );
  if (!isGuaranteeSlot && ageDeathPool.length > 0 && rng.next() < effectiveDeathRate) {
    return rng.pick(ageDeathPool);
  }

  // 2. 非死亡卡池按精确年龄段与阶段过滤
  const agePool = NON_DEATH_DAILY_CARDS.filter(
    (c) => matchesCardAge(c, age, stage) && !excludedIds.has(c.id),
  );
  const stagePool =
    agePool.length > 0
      ? agePool
      : NON_DEATH_DAILY_CARDS.filter(
          (c) => (c.stages === 'all' || c.stages.includes(stage)) && !excludedIds.has(c.id),
        );

  const probTable = isGuaranteeSlot ? pack.guaranteeSlot : pack.normalSlot;
  const targetRarity = pickRarityFromTable(
    probTable,
    rng,
    pack.highRarityBoost ?? 1,
    srPlusLuckBonus,
  );

  // 3. 在目标稀有度内筛选；若因极端去重为空，向下再向上寻找最近可用稀有度
  let bucket = stagePool.filter((c) => c.rarity === targetRarity);
  if (bucket.length === 0) {
    const idx = RARITY_ORDER.indexOf(targetRarity);
    for (let offset = 1; offset < RARITY_ORDER.length && bucket.length === 0; offset += 1) {
      if (idx - offset >= 0) {
        bucket = stagePool.filter((c) => c.rarity === RARITY_ORDER[idx - offset]);
      }
      if (bucket.length === 0 && idx + offset < RARITY_ORDER.length) {
        bucket = stagePool.filter((c) => c.rarity === RARITY_ORDER[idx + offset]);
      }
    }
  }
  if (bucket.length === 0) {
    bucket = stagePool.length > 0 ? stagePool : [...NON_DEATH_DAILY_CARDS];
  }

  // 4. 主题加权（×4.5）；免死道具额外施加稀缺权重压制，防止泛滥
  return rng.weightedPick(bucket, (card) => {
    const isShield = card.asset?.category === 'shield';
    if (isShield) {
      return pack.theme && card.themes.includes(pack.theme) ? 0.55 : 0.35;
    }
    if (pack.theme && card.themes.includes(pack.theme)) {
      return pack.themeWeightMultiplier;
    }
    return 1;
  });
}

function tryConsumeDeathShield(
  state: GameState,
): { shieldName: string; effectText: string } | null {
  const shields = state.assets
    .filter((a) => a.category === 'shield')
    .sort((a, b) => (a.shieldPriority ?? 99) - (b.shieldPriority ?? 99));

  if (shields.length === 0) return null;

  const chosen = shields[0];
  const idx = state.assets.findIndex((a) => a.instanceId === chosen.instanceId);
  if (idx >= 0) {
    state.assets.splice(idx, 1);
  }

  const effects: string[] = [];
  if (chosen.shieldFullHealth) {
    state.stats.health = 100;
    effects.push('健康回满至 100');
  } else if (chosen.shieldRecoverHealth) {
    state.stats.health = clampStat(
      Math.max(state.stats.health, 0) + chosen.shieldRecoverHealth,
    );
    if (state.stats.health < 15) state.stats.health = 15;
    effects.push(`健康恢复至 ${state.stats.health}`);
  }
  if (chosen.shieldRecoverMood) {
    state.stats.mood = clampStat(state.stats.mood + chosen.shieldRecoverMood);
    effects.push(`心情 +${chosen.shieldRecoverMood}`);
  }
  if (chosen.shieldBonusMoney) {
    state.money += chosen.shieldBonusMoney;
    effects.push(`额外补偿 +¥${chosen.shieldBonusMoney.toLocaleString()}`);
  }

  const effectText = `「${chosen.name}」碎裂替死！${effects.join('，')}`;
  addLog(state, 'milestone', effectText);
  return { shieldName: chosen.name, effectText };
}

/**
 * 将单张日常/主题卡的效果强制结算到游戏状态（也供自动化测试直接注入指定卡牌验证）
 */
export function resolveDailyCard(
  state: GameState,
  card: DailyCardDef,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): DrawnCardOutcome {
  const isDeath = card.type === 'death';
  const { isNew } = recordCardUnlockInCodex(card.id, isDeath, storage);
  if (isNew && !state.runNewCodexIds.includes(card.id)) {
    state.runNewCodexIds.push(card.id);
  }
  recordHighlight(state, card.id, card.name, card.rarity);

  // 死亡卡处理
  if (isDeath) {
    const shieldResult = tryConsumeDeathShield(state);
    if (shieldResult) {
      return {
        cardId: card.id,
        cardName: card.name,
        rarity: card.rarity,
        cardType: card.type,
        flavor: card.flavor,
        summary: `险遭「${card.name}」，但${shieldResult.effectText}`,
        isDeathCard: true,
        shieldTriggered: shieldResult,
        triggeredDeath: false,
        isNewCodex: isNew,
      };
    }

    finalizeEnding(
      state,
      'death_card',
      `死于「${card.name}」`,
      card.flavor,
      card.id,
      storage,
    );
    return {
      cardId: card.id,
      cardName: card.name,
      rarity: card.rarity,
      cardType: card.type,
      flavor: card.flavor,
      summary: `触发死亡卡，当场去世！`,
      isDeathCard: true,
      triggeredDeath: true,
      isNewCodex: isNew,
    };
  }

  const parts = applyStatDelta(state, card.statDelta);

  // 特殊事件脚本
  switch (card.specialBehavior) {
    case 'trigger_sickness': {
      const sickMsg = tryTriggerSickness(state);
      if (sickMsg) parts.push(sickMsg);
      break;
    }
    case 'cure_sickness': {
      if (state.isSick) {
        state.isSick = false;
        syncMaxEnergy(state);
        parts.push('治愈「生病」状态');
      }
      break;
    }
    case 'free_medical_pass': {
      state.modifiers.freeMedicalPass = true;
      parts.push('获得「下一次看病/体检免费」警醒券');
      break;
    }
    case 'all_npc_affinity_8': {
      const living = state.npcs.filter((n) => n.isAlive);
      living.forEach((n) => {
        n.affinity = clampStat(n.affinity + 4);
      });
      if (living.length > 0) parts.push('全体在世 NPC 好感 +4');
      break;
    }
    case 'gamble_crypto_e28': {
      if (rng.next() < 0.48) {
        parts.push(...applyStatDelta(state, { money: 11000, mood: 6 }));
      } else {
        parts.push(...applyStatDelta(state, { money: -15000, mood: -12 }));
      }
      break;
    }
    case 'anti_scam_e32': {
      if (state.stats.intellect >= 60) {
        parts.push(...applyStatDelta(state, { money: 3000, mood: 4 }));
        parts.push('高智力识破骗局反拿悬赏！');
      } else {
        parts.push(...applyStatDelta(state, { money: -16000, mood: -15 }));
        parts.push('一时大意中了圈套！');
      }
      break;
    }
    case 'full_health_and_energy_e35': {
      state.stats.health = clampStat(state.stats.health + 45);
      state.isSick = false;
      state.modifiers.maxEnergyBonus += 5;
      syncMaxEnergy(state);
      state.energy = Math.min(state.maxEnergy + 50, state.energy + 30);
      parts.push('健康 +45、治愈生病、精力 +30、精力上限永久 +5');
      break;
    }
    case 'darknet_bet_e36': {
      if (rng.next() < 0.55) {
        parts.push(...applyStatDelta(state, { money: 65000, mood: 10 }));
      } else {
        const lost = Math.round(state.money * 0.5);
        state.money = Math.max(0, state.money - lost);
        state.stats.health = clampStat(state.stats.health - 15);
        parts.push(`赌局失利损失 ¥${lost.toLocaleString()}，健康 -15`);
      }
      break;
    }
    case 'miracle_all_e38': {
      state.isSick = false;
      syncMaxEnergy(state);
      parts.push(
        ...applyStatDelta(state, {
          health: 10,
          mood: 10,
          intellect: 10,
          charm: 10,
          money: 35000,
        }),
      );
      break;
    }
  }

  // 限时任务卡
  if (card.quest) {
    const alreadyHas = state.quests.some((q) => q.id === card.quest!.id);
    if (state.quests.length >= 2 || alreadyHas) {
      parts.push(...applyStatDelta(state, { money: 500, mood: 4 }));
      parts.push('（任务槽已满，转为即时鼓励奖励）');
    } else {
      state.quests.push({
        ...card.quest,
        remainingYears: card.quest.durationYears,
        startedAge: state.age,
        sourceCardId: card.id,
      });
      parts.push(`接取限时任务「${card.quest.title}」（${card.quest.description}）`);
    }
  }

  // 物品卡
  if (card.asset) {
    const res = addAssetToState(state, card.asset);
    parts.push(res.summary);
  }

  // 邂逅卡
  if (card.npc) {
    const res = addNpcToState(state, card.npc, card.id);
    parts.push(res.summary);
  }

  // 检查是否因为扣血导致健康归零
  const diedFromHealth = checkHealthZeroEnding(state, storage);
  if (!diedFromHealth) {
    const questDone = evaluateActiveQuests(state);
    if (questDone.length > 0) {
      parts.push(...questDone);
    }
  }

  const summary = parts.length > 0 ? parts.join('；') : '无事发生';
  addLog(state, 'draw', `抽到【${card.rarity}】${card.name}：${summary}`);

  return {
    cardId: card.id,
    cardName: card.name,
    rarity: card.rarity,
    cardType: card.type,
    flavor: card.flavor,
    summary,
    isDeathCard: false,
    triggeredDeath: diedFromHealth,
    isNewCodex: isNew,
  };
}

/**
 * 在开卡年份开启免费基础包或加购付费卡包（固定 3 张卡依次翻开并强制生效）
 */
export function openPack(
  inputState: GameState,
  packId: string,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult<DrawnCardOutcome[]> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  if (inputState.age !== inputState.nextDrawAge) {
    return {
      ok: false,
      message: `距离下次开卡还有 ${inputState.nextDrawAge - inputState.age} 年。`,
      state: inputState,
    };
  }
  if (inputState.drawSession?.isBirthPack) {
    return openBirthPack(inputState, rng, storage);
  }

  const pack = PACK_BY_ID[packId];
  if (!pack) {
    return { ok: false, message: `未知的卡包编号：${packId}`, state: inputState };
  }

  const state = cloneState(inputState);
  if (!state.drawSession) {
    state.drawSession = createYearDrawSession(state, rng);
  }
  if (state.drawSession.diceRolled) {
    return { ok: false, message: '本年开卡环节已掷骰子结束，请点击「下一年」推进。', state: inputState };
  }

  if (pack.isFree) {
    if (state.drawSession.freePackOpened) {
      return { ok: false, message: '本年免费「基础命运包」已经抽过了。', state: inputState };
    }
    state.drawSession.freePackOpened = true;
  } else {
    const offer = state.drawSession.offers.find((o) => o.packId === packId);
    if (!offer) {
      return { ok: false, message: '该付费卡包不在本年刷新列表中。', state: inputState };
    }
    if (offer.purchased) {
      return { ok: false, message: '该付费卡包本年已购买过，每包限购 1 次。', state: inputState };
    }
    if (state.money < pack.price) {
      return {
        ok: false,
        message: `金钱不足！需要 ¥${pack.price.toLocaleString()}，当前仅有 ¥${state.money.toLocaleString()}（可先去打工或变卖资产凑钱）。`,
        state: inputState,
      };
    }
    state.money -= pack.price;
    offer.purchased = true;
    addLog(state, 'draw', `花费 ¥${pack.price.toLocaleString()} 加购「${pack.name}」`);
  }

  // 连续抽取 3 张不重复卡，并依次强制生效（若某张导致真实死亡则立刻停止后续结算）
  const excludedIds = new Set<string>();
  const outcomes: DrawnCardOutcome[] = [];
  for (let slotIdx = 0; slotIdx < 3; slotIdx += 1) {
    const card = pickCardForPackSlot(
      pack,
      state.age,
      state.stage,
      slotIdx === 0 && !pack.isFree,
      excludedIds,
      state.modifiers.srPlusLuckBonus,
      rng,
    );
    excludedIds.add(card.id);

    const outcome = resolveDailyCard(state, card, rng, storage);
    outcomes.push(outcome);
    if (state.isGameOver) {
      break;
    }
  }

  state.drawSession.drawnPacksHistory.push({
    packId: pack.id,
    packName: pack.name,
    outcomes,
  });

  if (!state.isGameOver) {
    state.bubbleText = `拆开「${pack.name}」，抽到了 ${outcomes.map((o) => `【${o.rarity}】${o.cardName}`).join('、')}！`;
  }

  saveGameState(state, storage);
  return {
    ok: true,
    message: `已开启「${pack.name}」`,
    state,
    data: outcomes,
  };
}

/**
 * 结束本年开卡环节并掷 1 次 6 面骰子，确定下一次可开卡年份
 */
export function rollDiceAndFinishDraw(
  inputState: GameState,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult<{ dice: number; nextDrawAge: number; usedLuckyDice: boolean }> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  if (!inputState.drawSession) {
    return { ok: false, message: '当前年份不是开卡年份。', state: inputState };
  }
  if (!inputState.drawSession.freePackOpened) {
    return {
      ok: false,
      message: inputState.drawSession.isBirthPack
        ? '请先开启「0 岁初生命运包」，再掷骰子。'
        : '本年必须先开启免费的「基础命运包」，才能掷骰子结束开卡。',
      state: inputState,
    };
  }
  if (inputState.drawSession.diceRolled) {
    return { ok: false, message: '本年已经掷过骰子啦。', state: inputState };
  }

  const state = cloneState(inputState);
  let usedLuckyDice = false;
  let dice: number;
  if (state.modifiers.luckyDiceActive) {
    usedLuckyDice = true;
    state.modifiers.luckyDiceActive = false;
    dice = 1;
  } else {
    dice = rng.int(1, 6);
  }

  state.nextDrawAge = state.age + dice;
  state.drawSession!.diceRolled = true;
  state.drawSession!.diceResult = dice;

  const msg = usedLuckyDice
    ? `幸运加权骰子生效！必出 1 点，下一次开卡就在 ${state.nextDrawAge} 岁！`
    : `掷出 ${dice} 点！距离下一次开卡间隔 ${dice} 年（${state.nextDrawAge} 岁开启）。`;
  state.bubbleText = msg;
  addLog(state, 'draw', msg);

  saveGameState(state, storage);
  return {
    ok: true,
    message: msg,
    state,
    data: { dice, nextDrawAge: state.nextDrawAge, usedLuckyDice },
  };
}

export function ensureDrawSessionForCurrentYear(
  inputState: GameState,
  rng: Rng = defaultRng,
): GameState {
  if (inputState.isGameOver) return inputState;
  if (inputState.age !== inputState.nextDrawAge) return inputState;
  if (inputState.drawSession && inputState.drawSession.age === inputState.age) {
    return inputState;
  }
  const state = cloneState(inputState);
  state.drawSession = createYearDrawSession(state, rng);
  return state;
}

export { BASIC_FREE_PACK };
