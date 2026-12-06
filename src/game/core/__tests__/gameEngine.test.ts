import { describe, expect, it } from 'vitest';
import { DAILY_CARD_BY_ID } from '../../data/dailyCards';
import { BASIC_FREE_PACK, PACK_BY_ID } from '../../data/packs';
import {
  advanceYear,
  applyForJob,
  createMemoryStorage,
  createNewGame,
  createSeededRng,
  depositInvestment,
  loadCodex,
  loadGameState,
  marryNpc,
  openBirthPack,
  openPack,
  performSimpleAction,
  performSocialAction,
  resolveDailyCard,
  resolveNpcEvent,
  rollDiceAndFinishDraw,
  saveGameState,
  sellAsset,
  takePendingExam,
  takeSemesterExam,
  useConsumableAsset,
  withdrawInvestment,
  workForPromotion,
  type GameState,
} from '../index';

function startAtAge0(seed = 42) {
  const rng = createSeededRng(seed);
  const storage = createMemoryStorage();
  const initial = createNewGame('林小欧', rng, storage);
  return { rng, storage, initial };
}

describe('Phase 2 核心玩法引擎与存档闭环测试', () => {
  it('0 岁开局：开初生包 → 强制门控校验 → 掷骰子定下次开卡年份 → 推进下一年', () => {
    const { rng, storage, initial } = startAtAge0(101);

    // 没开初生包前禁止点下一年
    const blockedBeforeBirth = advanceYear(initial, rng, storage);
    expect(blockedBeforeBirth.ok).toBe(false);

    // 开启 0 岁初生包
    const birthRes = openBirthPack(initial, rng, storage);
    expect(birthRes.ok).toBe(true);
    expect(birthRes.data).toHaveLength(3);
    expect(birthRes.state.drawSession?.freePackOpened).toBe(true);

    // 开了初生包但没掷骰子，仍禁止推进下一年
    const blockedBeforeDice = advanceYear(birthRes.state, rng, storage);
    expect(blockedBeforeDice.ok).toBe(false);

    // 掷 6 面骰子
    const diceRes = rollDiceAndFinishDraw(birthRes.state, rng, storage);
    expect(diceRes.ok).toBe(true);
    expect(diceRes.data!.dice).toBeGreaterThanOrEqual(1);
    expect(diceRes.data!.dice).toBeLessThanOrEqual(6);
    expect(diceRes.state.nextDrawAge).toBe(diceRes.data!.dice);

    // 掷完骰子后顺利进入 1 岁
    const year1 = advanceYear(diceRes.state, rng, storage);
    expect(year1.ok).toBe(true);
    expect(year1.state.age).toBe(1);
  });

  it('开卡年份强制门控 + 加购付费卡包扣款与限购 + 3 卡生效', () => {
    const { rng, storage, initial } = startAtAge0(202);
    let state = rollDiceAndFinishDraw(openBirthPack(initial, rng, storage).state, rng, storage).state;

    // 推进到首次日常开卡年份（若途中遇到随机人际事件或升学考则顺手处理）
    while (state.age < state.nextDrawAge) {
      if (state.education.pendingExam) {
        state = takePendingExam(state, 'steady', undefined, rng, storage).state;
      }
      if (state.pendingNpcEvent) {
        state = resolveNpcEvent(state, state.pendingNpcEvent.choices[0].id, storage).state;
      }
      const next = advanceYear(state, rng, storage);
      expect(next.ok).toBe(true);
      state = next.state;
    }

    expect(state.age).toBe(state.nextDrawAge);
    expect(state.drawSession).not.toBeNull();
    expect(state.drawSession!.offers).toHaveLength(3);

    // 未抽免费基础包时，禁止直接点「下一年」与「掷骰子」
    expect(advanceYear(state, rng, storage).ok).toBe(false);
    expect(rollDiceAndFinishDraw(state, rng, storage).ok).toBe(false);

    // 测试金钱不足时买付费包会被友好拦下
    const targetOffer = state.drawSession!.offers[0];
    const targetPack = PACK_BY_ID[targetOffer.packId];
    state.money = 100;
    const poorBuy = openPack(state, targetPack.id, rng, storage);
    expect(poorBuy.ok).toBe(false);

    // 凑够钱后成功加购付费包，并验证扣款与单包限购
    state.money = targetPack.price + 5000;
    const paidRes = openPack(state, targetPack.id, rng, storage);
    expect(paidRes.ok).toBe(true);
    expect(paidRes.state.drawSession!.offers[0].purchased).toBe(true);

    // 同一付费包不能重复购买
    const dupBuy = openPack(paidRes.state, targetPack.id, rng, storage);
    expect(dupBuy.ok).toBe(false);

    // 再开免费基础包（若前面没暴毙）
    if (!paidRes.state.isGameOver) {
      const freeRes = openPack(paidRes.state, BASIC_FREE_PACK.id, rng, storage);
      expect(freeRes.ok).toBe(true);
      if (!freeRes.state.isGameOver) {
        const diceRes = rollDiceAndFinishDraw(freeRes.state, rng, storage);
        expect(diceRes.ok).toBe(true);
        expect(diceRes.state.nextDrawAge).toBeGreaterThan(state.age);
      }
    }
  });

  it('死亡卡判定、免死限持 1 件与高阶替换规则（玉佩升级怀表 → 消耗 → 真死）', () => {
    const { rng, storage, initial } = startAtAge0(303);
    const state = openBirthPack(initial, rng, storage).state;
    state.stats.health = 50;
    state.money = 1000;

    // 获得 SSR 祖传防身玉佩（免死上限 1 件）
    resolveDailyCard(state, DAILY_CARD_BY_ID.I15, rng, storage);
    expect(state.assets.filter((a) => a.category === 'shield')).toHaveLength(1);

    // 再抽到相同/低阶玉佩：自动折现，仍限持 1 件
    const moneyBeforeDup = state.money;
    resolveDailyCard(state, DAILY_CARD_BY_ID.I15, rng, storage);
    expect(state.assets.filter((a) => a.category === 'shield')).toHaveLength(1);
    expect(state.money).toBeGreaterThan(moneyBeforeDup);

    // 抽到更高阶 UR 时间回溯怀表：自动替换升级，旧玉佩折现，总数仍为 1
    resolveDailyCard(state, DAILY_CARD_BY_ID.I21, rng, storage);
    const shields = state.assets.filter((a) => a.category === 'shield');
    expect(shields).toHaveLength(1);
    expect(shields[0].id).toBe('asset_i21');

    // 第 1 张死亡卡：消耗 UR 时间回溯怀表（回满 100 健康 + ¥10,000）
    state.stats.health = 20;
    const cashBeforeWatch = state.money;
    const out1 = resolveDailyCard(state, DAILY_CARD_BY_ID.D03, rng, storage);
    expect(out1.triggeredDeath).toBe(false);
    expect(out1.shieldTriggered?.shieldName).toBe('时间回溯怀表');
    expect(state.stats.health).toBe(100);
    expect(state.money).toBe(cashBeforeWatch + 10000);
    expect(state.isGameOver).toBe(false);

    // 第 2 张死亡卡：无免死道具，当场去世！且永久图鉴记录死亡卡
    const out2 = resolveDailyCard(state, DAILY_CARD_BY_ID.D10, rng, storage);
    expect(out2.triggeredDeath).toBe(true);
    expect(state.isGameOver).toBe(true);
    expect(state.ending?.endingType).toBe('death_card');
    expect(state.ending?.deathCardId).toBe('D10');

    const codex = loadCodex(storage);
    expect(codex.unlockedDeathIds).toContain('D10');
    expect(codex.totalRuns).toBe(1);
  });

  it('健康归零触发病逝结局（且不可被死亡卡免死道具抵消）', () => {
    const { rng, storage, initial } = startAtAge0(404);
    const state = rollDiceAndFinishDraw(openBirthPack(initial, rng, storage).state, rng, storage).state;
    // 即使身上带着顶级免死怀表，健康归零仍会病逝
    resolveDailyCard(state, DAILY_CARD_BY_ID.I21, rng, storage);
    state.isSick = true;
    state.stats.health = 5;
    state.nextDrawAge = 99;

    const res = advanceYear(state, rng, storage);
    expect(res.ok).toBe(true);
    expect(res.state.isGameOver).toBe(true);
    expect(res.state.ending?.endingType).toBe('health_zero');
  });

  it('撑到 100 岁触发「百岁寿星」圆满结局', () => {
    const { rng, storage, initial } = startAtAge0(505);
    const state = rollDiceAndFinishDraw(openBirthPack(initial, rng, storage).state, rng, storage).state;
    state.age = 99;
    state.stage = 'elder';
    state.nextDrawAge = 105;
    state.stats.health = 100;
    state.stats.mood = 90;

    const res = advanceYear(state, rng, storage);
    expect(res.ok).toBe(true);
    expect(res.state.age).toBe(100);
    expect(res.state.isGameOver).toBe(true);
    expect(res.state.ending?.endingType).toBe('centenarian');
    expect(res.state.ending?.title).toBe('百岁寿星');
  });

  it('跨 5 个阶段成长 + 7 大模块全业务 + 幸运骰子 + 限时任务达成与超时失败', () => {
    const { rng, storage, initial } = startAtAge0(606);
    let state: GameState = rollDiceAndFinishDraw(
      openBirthPack(initial, rng, storage).state,
      rng,
      storage,
    ).state;

    // 1. 0~2 岁婴幼儿期：仅限婴幼儿早教/游泳，小学课与游乐场必须被年龄拦截，投资必须被锁定
    expect(depositInvestment(state, 'safe', 1000, storage).ok).toBe(false);
    expect(performSimpleAction(state, 'sw_child_class', rng, storage).ok).toBe(false);
    expect(performSimpleAction(state, 'act_child_park_ride', rng, storage).ok).toBe(false);
    const infantEdu = performSimpleAction(state, 'sw_infant_lullaby', rng, storage);
    expect(infantEdu.ok).toBe(true);
    state = infantEdu.state;
    state.money = 1000;
    const infantSwim = performSimpleAction(state, 'act_infant_swim', rng, storage);
    expect(infantSwim.ok).toBe(true);
    state = infantSwim.state;

    // 2. 跨入青年期（16 岁）：解锁兼职与稳健理财，但股市仍锁定
    state.age = 15;
    state.nextDrawAge = 99;
    state.pendingNpcEvent = null;
    state = advanceYear(state, rng, storage).state;
    expect(state.age).toBe(16);
    expect(state.stage).toBe('youth');
    state.money = 10000;
    expect(depositInvestment(state, 'stock', 5000, storage).ok).toBe(false);
    const safeDep = depositInvestment(state, 'safe', 5000, storage);
    expect(safeDep.ok).toBe(true);
    state = safeDep.state;
    const partTime = performSimpleAction(state, 'sw_youth_flyer', rng, storage);
    expect(partTime.ok).toBe(true);
    state = partTime.state;

    // 3. 跨入成年期（23 岁）：应聘工作、冲业绩升职、三档投资结算与赎回
    state.age = 22;
    state.pendingNpcEvent = null;
    state.stats.intellect = 75;
    state.stats.charm = 65;
    state.stats.health = 90;
    state.stats.mood = 85;
    state = advanceYear(state, rng, storage).state;
    expect(state.stage).toBe('adult');

    const hired = applyForJob(state, 'job_engineer', storage);
    expect(hired.ok).toBe(true);
    state = hired.state;
    expect(state.job?.jobId).toBe('job_engineer');

    const promo = workForPromotion(state, rng, storage);
    expect(promo.ok).toBe(true);
    state = promo.state;

    // 股市与风投投入 + 年度结算 + 赎回
    state.money = 100000;
    state.pendingNpcEvent = null;
    state = depositInvestment(state, 'stock', 20000, storage).state;
    state = depositInvestment(state, 'venture', 20000, storage).state;
    const afterInvestYear = advanceYear(state, rng, storage);
    expect(afterInvestYear.ok).toBe(true);
    state = afterInvestYear.state;
    expect(state.investments.safe).toBeGreaterThan(5000); // 稳健保本生息
    if (state.investments.safe > 0) {
      const wd = withdrawInvestment(state, 'safe', 1000, storage);
      expect(wd.ok).toBe(true);
      state = wd.state;
    }

    // 4. 人际模块：结识 NPC → 闲聊/借钱/表白/结婚（自选婚礼方式与地点）
    resolveDailyCard(state, DAILY_CARD_BY_ID.N10, rng, storage);
    const lover = state.npcs.find((n) => n.id === 'npc_n10')!;
    expect(lover.gender).toBe('female');
    expect(lover.age).toBeGreaterThan(0);
    expect(lover.mood).toBeTruthy();
    state = performSocialAction(state, lover.id, 'chat', rng, storage).state;
    const beforeBorrow = state.money;
    state = performSocialAction(state, lover.id, 'borrow', rng, storage).state;
    expect(state.money).toBeGreaterThan(beforeBorrow);

    // 5. 资产模块：变卖房产套现 + 使用消耗品「幸运加权骰子」强制下一次掷出 1 点
    resolveDailyCard(state, DAILY_CARD_BY_ID.I06, rng, storage);
    const house = state.assets.find((a) => a.id === 'asset_i06')!;
    const cashBeforeSell = state.money;
    const sold = sellAsset(state, house.instanceId, storage);
    expect(sold.ok).toBe(true);
    expect(sold.state.money).toBe(cashBeforeSell + 26000);
    state = sold.state;

    resolveDailyCard(state, DAILY_CARD_BY_ID.I13, rng, storage);
    const diceItem = state.assets.find((a) => a.id === 'asset_i13')!;
    state = useConsumableAsset(state, diceItem.instanceId, storage).state;
    expect(state.modifiers.luckyDiceActive).toBe(true);

    // 触发一次开卡年并验证幸运骰子强制出 1 点
    state.nextDrawAge = state.age;
    state.drawSession = {
      age: state.age,
      isBirthPack: false,
      freePackOpened: true,
      offers: [],
      drawnPacksHistory: [],
      diceRolled: false,
      diceResult: null,
    };
    const luckyRoll = rollDiceAndFinishDraw(state, rng, storage);
    expect(luckyRoll.ok).toBe(true);
    expect(luckyRoll.data!.dice).toBe(1);
    expect(luckyRoll.data!.usedLuckyDice).toBe(true);
    state = luckyRoll.state;

    // 6. 出行载具打折 + 医疗治愈生病
    resolveDailyCard(state, DAILY_CARD_BY_ID.I17, rng, storage); // 40% 出行打折
    state.money = 50000;
    const moneyBeforeTravel = state.money;
    const trv = performSimpleAction(state, 'trv_domestic', rng, storage); // 原价 6000 -> 折后 3600
    expect(trv.ok).toBe(true);
    // 没触发捡钱奇遇时恰好扣 3600，触发奇遇时可能更高，因此校验不少于 moneyBeforeTravel - 3600
    expect(trv.state.money).toBeGreaterThanOrEqual(moneyBeforeTravel - 3600);
    state = trv.state;

    state.isSick = true;
    const heal = performSimpleAction(state, 'med_clinic', rng, storage);
    expect(heal.ok).toBe(true);
    expect(heal.state.isSick).toBe(false);
    state = heal.state;

    // 7. 限时任务：接取 Q02（现金达 20000 立即达成）、超时失败惩罚与 2 个任务上限溢出
    state.energy = state.maxEnergy;
    state.money = 5000;
    resolveDailyCard(state, DAILY_CARD_BY_ID.Q02, rng, storage);
    expect(state.quests.some((q) => q.id === 'quest_q02')).toBe(true);
    state.money = 25000;
    // 执行任意行动会实时结算达成任务
    const walkRes = performSimpleAction(state, 'act_walk_night', rng, storage);
    expect(walkRes.ok).toBe(true);
    state = walkRes.state;
    expect(state.quests.some((q) => q.id === 'quest_q02')).toBe(false);
    expect(state.money).toBeGreaterThanOrEqual(28600); // 含任务奖金 +3600

    // 验证超时失败与最多 2 个任务溢出转奖金
    state.stats.intellect = 30;
    state.stats.charm = 30;
    state.stats.health = 60;
    resolveDailyCard(state, DAILY_CARD_BY_ID.Q01, rng, storage); // 3 年智力 55
    resolveDailyCard(state, DAILY_CARD_BY_ID.Q04, rng, storage); // 4 年魅力 75
    expect(state.quests).toHaveLength(2);
    const cashBeforeOverflow = state.money;
    resolveDailyCard(state, DAILY_CARD_BY_ID.Q03, rng, storage); // 第 3 个任务溢出转 +500 奖金
    expect(state.quests).toHaveLength(2);
    expect(state.money).toBe(cashBeforeOverflow + 500);

    // 推进 3 年让 Q01 超时失败
    state.nextDrawAge = 99;
    for (let y = 0; y < 3; y += 1) {
      state.pendingNpcEvent = null;
      state = advanceYear(state, rng, storage).state;
    }
    expect(state.quests.some((q) => q.id === 'quest_q01')).toBe(false);

    // 8. 跨入老年期（65 岁）：自动退休领退休金 + 老年顾问返聘
    state.age = 64;
    state.stage = 'middle';
    state.nextDrawAge = 99;
    state.pendingNpcEvent = null;
    state.stats.health = 90;
    const retired = advanceYear(state, rng, storage);
    expect(retired.ok).toBe(true);
    expect(retired.state.stage).toBe('elder');
    expect(retired.state.job).toBeNull();
    expect(retired.data!.incomeSummary).toContain('退休金');
    const advisor = performSimpleAction(retired.state, 'sw_elder_advisor', rng, storage);
    expect(advisor.ok).toBe(true);
  });

  it('升学与考试系统（6岁小学 / 12岁初中 / 15岁高中 / 18岁高考选专业 + 学期期末考 + 学历起薪加成）', () => {
    const { rng, storage, initial } = startAtAge0(909);
    let state = rollDiceAndFinishDraw(
      openBirthPack(initial, rng, storage).state,
      rng,
      storage,
    ).state;
    state.nextDrawAge = 99;
    state.stats.intellect = 88;
    state.stats.mood = 85;

    // 推进至 6 岁触发小学入学考
    state.age = 5;
    state.pendingNpcEvent = null;
    state = advanceYear(state, rng, storage).state;
    expect(state.age).toBe(6);
    expect(state.education.pendingExam?.id).toBe('primary_entry');
    // 未参加升学考前禁止直接进入下一年
    expect(advanceYear(state, rng, storage).ok).toBe(false);
    const primaryRes = takePendingExam(state, 'steady', undefined, rng, storage);
    expect(primaryRes.ok).toBe(true);
    state = primaryRes.state;
    expect(state.education.stage).toBe('primary');

    // 在校期间可参加年度学期期末考
    const termRes = takeSemesterExam(state, rng, storage);
    expect(termRes.ok).toBe(true);
    expect(termRes.data!.score).toBeGreaterThanOrEqual(35);
    state = termRes.state;

    // 12 岁小升初 → 15 岁中考 → 18 岁高考选专业
    for (const targetAge of [12, 15, 18] as const) {
      state.age = targetAge - 1;
      state.pendingNpcEvent = null;
      state = advanceYear(state, rng, storage).state;
      expect(state.education.pendingExam?.age).toBe(targetAge);
      const examRes = takePendingExam(
        state,
        'sprint',
        targetAge === 18 ? 'cs_ai' : undefined,
        rng,
        storage,
      );
      expect(examRes.ok).toBe(true);
      state = examRes.state;
    }

    expect(state.education.stage).toBe('university');
    expect(state.education.major).toBe('计算机与人工智能');
    expect(state.education.examHistory).toHaveLength(4);
    expect(state.education.examHistory[0].maxDisplayScore).toBe(750);

    // 22 岁大学毕业，23 岁求职享有学历起薪加成
    state.age = 21;
    state.pendingNpcEvent = null;
    state = advanceYear(state, rng, storage).state;
    expect(state.education.stage).toBe('graduated');
    state.age = 22;
    state.pendingNpcEvent = null;
    state = advanceYear(state, rng, storage).state;
    const jobRes = applyForJob(state, 'job_engineer', storage);
    expect(jobRes.ok).toBe(true);
    expect(jobRes.state.job!.baseSalary).toBeGreaterThan(96000);
  });

  it('NPC 结婚系统（选择婚礼方式与地点）及高龄 NPC 逝世与事件处理', () => {
    const { rng, storage, initial } = startAtAge0(1010);
    let state = rollDiceAndFinishDraw(
      openBirthPack(initial, rng, storage).state,
      rng,
      storage,
    ).state;
    state.age = 25;
    state.stage = 'adult';
    state.nextDrawAge = 99;
    state.money = 100000;
    state.energy = 100;

    // 结识天降灵魂伴侣（初始为恋人，好感 82）
    resolveDailyCard(state, DAILY_CARD_BY_ID.N12, rng, storage);
    const partner = state.npcs.find((n) => n.id === 'npc_n12')!;
    expect(partner.relationStatus).toBe('dating');

    // 举办中式传统婚礼 @ 江南古镇水乡画舫
    const wedRes = marryNpc(state, partner.id, 'chinese_traditional', 'water_town', storage);
    expect(wedRes.ok).toBe(true);
    state = wedRes.state;
    const spouse = state.npcs.find((n) => n.id === 'npc_n12')!;
    expect(spouse.relationStatus).toBe('married');
    expect(spouse.role).toBe('配偶');
    expect(spouse.weddingInfo?.styleLabel).toBe('传统中式凤冠霞帔');
    expect(spouse.weddingInfo?.venueLabel).toBe('江南古镇水乡画舫');

    // 验证高龄 NPC 逝世事件与献花追思
    const elderNpc = state.npcs[0];
    elderNpc.age = 96;
    elderNpc.immortal = false;
    let passedAwayTriggered = false;
    for (let i = 0; i < 20; i += 1) {
      state.pendingNpcEvent = null;
      state.nextDrawAge = 99;
      const step = advanceYear(state, rng, storage);
      state = step.state;
      if (state.pendingNpcEvent?.kind === 'npc_passed_away') {
        passedAwayTriggered = true;
        const resolved = resolveNpcEvent(state, 'write_memory', storage);
        expect(resolved.ok).toBe(true);
        state = resolved.state;
        const deceased = state.npcs.find((n) => !n.isAlive)!;
        expect(deceased.category).toBe('deceased');
        const memRes = performSocialAction(state, deceased.id, 'memorial', rng, storage);
        expect(memRes.ok).toBe(true);
        break;
      }
    }
    expect(passedAwayTriggered).toBe(true);
  });

  it('高龄自然老死（寿终正寝）可在 75+ 岁正常触发结算', () => {
    const { rng, storage, initial } = startAtAge0(808);
    let oldAgeEndingReached = false;
    // 用确定性 RNG 在 95 岁区间跑若干次年度推进，确保自然辞世概率分支正常命中
    for (let i = 0; i < 40; i += 1) {
      const state = rollDiceAndFinishDraw(
        openBirthPack(initial, rng, storage).state,
        rng,
        storage,
      ).state;
      state.age = 95;
      state.stage = 'elder';
      state.nextDrawAge = 105;
      state.stats.health = 65;
      state.stats.mood = 80;
      const res = advanceYear(state, rng, storage);
      if (res.state.ending?.endingType === 'old_age') {
        oldAgeEndingReached = true;
        expect(res.state.ending.title).toBe('寿终正寝');
        break;
      }
    }
    expect(oldAgeEndingReached).toBe(true);
  });

  it('本地存档读写一致性、损坏容错与跨局永久图鉴保留', () => {
    const { rng, storage, initial } = startAtAge0(707);
    const afterBirth = openBirthPack(initial, rng, storage).state;
    const afterDice = rollDiceAndFinishDraw(afterBirth, rng, storage).state;

    // 读档与内存状态完全一致
    const reloaded = loadGameState(storage);
    expect(reloaded).not.toBeNull();
    expect(reloaded).toEqual(afterDice);

    // 图鉴已跨局永久记录本次开出的 3 张初生卡
    const codexAfterRun1 = loadCodex(storage);
    expect(codexAfterRun1.unlockedCardIds.length).toBeGreaterThanOrEqual(3);

    // 新开第 2 局后，图鉴不会丢失第 1 局解锁记录
    const run2 = createNewGame('第二世', rng, storage);
    expect(loadGameState(storage)?.playerName).toBe('第二世');
    const codexAfterRun2 = loadCodex(storage);
    expect(codexAfterRun2.unlockedCardIds).toEqual(codexAfterRun1.unlockedCardIds);

    // 损坏 JSON 容错：不会崩溃，安全返回 null
    storage.setItem('fate_card_pack_save_v1', '{broken-json');
    expect(loadGameState(storage)).toBeNull();

    // 正常覆盖回写恢复可用
    expect(saveGameState(run2, storage)).toBe(true);
    expect(loadGameState(storage)?.runId).toBe(run2.runId);
  });
});
