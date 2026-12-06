import {
  GAME_DATABASE,
  type WeddingStyleOption,
  type WeddingVenueOption,
} from '../data/tableLoader';
import {
  addLog,
  applyStatDelta,
  clampStat,
  cloneState,
  evaluateActiveQuests,
} from './helpers';
import { defaultRng, type Rng } from './rng';
import { saveGameState, type StorageLike } from './storage';
import type {
  ActionResult,
  GameState,
  NpcInstance,
  NpcMood,
  PendingNpcEvent,
  WeddingInfo,
} from './types';

export type { WeddingStyleOption, WeddingVenueOption };

/**
 * 婚礼举行方式与地点配置表：直接绑定 data_tables/10_weddings_and_majors.csv
 */
export const WEDDING_STYLES: readonly WeddingStyleOption[] = GAME_DATABASE.weddingStyles;

export const WEDDING_VENUES: readonly WeddingVenueOption[] = GAME_DATABASE.weddingVenues;

const MOOD_POOL: readonly NpcMood[] = ['ecstatic', 'happy', 'calm', 'down', 'stressed'];

/**
 * 每年更新全部 NPC 年龄、心情状态，并按概率生成至多 1 条互动式 NPC 随机事件
 * （压岁钱 / 邀请参加婚礼 / 某人逝世 / 好友倾诉 / 职场合作 / 伴侣纪念日）
 */
export function processAnnualNpcLifecycleAndEvents(
  state: GameState,
  rng: Rng = defaultRng,
): string[] {
  const logs: string[] = [];
  const living = state.npcs.filter((n) => n.isAlive);

  // 1. 全体在世 NPC 长大 1 岁 + 心情自然波动
  for (const npc of living) {
    if (!npc.immortal) {
      npc.age += 1;
    }
    if (rng.next() < 0.45) {
      // 好感高的 NPC 更容易保持好心情
      const weights =
        npc.affinity >= 75
          ? [22, 40, 24, 8, 6]
          : npc.affinity >= 45
            ? [10, 30, 35, 14, 11]
            : [5, 15, 35, 25, 20];
      const paired = MOOD_POOL.map((m, idx) => ({ mood: m, weight: weights[idx] }));
      npc.mood = rng.weightedPick(paired, (p) => p.weight).mood;
    }
  }

  // 若已有未处理的事件，先不覆盖
  if (state.pendingNpcEvent) return logs;

  // 2. 优先检查高龄 NPC 自然逝世（72 岁以上，不含时空旅人）
  const agingCandidates = living.filter((n) => !n.immortal && n.age >= 72);
  for (const elder of agingCandidates) {
    const deathProb = elder.age >= 90 ? 0.22 : elder.age >= 82 ? 0.11 : 0.045;
    if (rng.next() < deathProb) {
      elder.isAlive = false;
      elder.deathAge = elder.age;
      elder.category = 'deceased';
      elder.mood = 'calm';

      const inheritance =
        (elder.role === '父亲' || elder.role === '母亲' || elder.relationStatus === 'married') &&
        elder.affinity >= 65
          ? elder.wealthTier === 'tycoon'
            ? 28000
            : elder.wealthTier === 'high'
              ? 12000
              : elder.wealthTier === 'mid'
                ? 5000
                : 1500
          : 0;

      state.pendingNpcEvent = {
        id: `npc_evt_death_${elder.id}_${state.age}`,
        kind: 'npc_passed_away',
        age: state.age,
        npcId: elder.id,
        npcName: elder.name,
        title: `沉痛消息：${elder.name} 仙逝`,
        description: `陪伴你走过许多岁月的「${elder.name}」在 ${elder.age} 岁这一年安详离世。${inheritance > 0 ? `Ta 临终前为你留下一笔 ¥${inheritance.toLocaleString()} 的念想积蓄。` : '往日点滴浮上心头，令人唏嘘。'}`,
        payloadAmount: inheritance,
        choices: [
          {
            id: 'attend_funeral',
            label: '含泪送别最后一程',
            hint: `心情 -12${inheritance > 0 ? `，接收遗赠 +¥${inheritance.toLocaleString()}` : ''}`,
          },
          {
            id: 'write_memory',
            label: '整理合影与信件寄托哀思',
            hint: `心情 -8、智力 +2${inheritance > 0 ? `，接收遗赠 +¥${inheritance.toLocaleString()}` : ''}`,
          },
        ],
      };
      logs.push(`「${elder.name}」安详离世（享年 ${elder.age} 岁）`);
      return logs;
    }
  }

  // 3. 常规随机事件池（每年约 45% 概率触发 1 条，避免刷屏又足够鲜活）
  if (living.length === 0 || rng.next() > 0.45) return logs;

  const eventCandidates: Array<() => PendingNpcEvent | null> = [];

  // (a) 春节给压岁钱（<= 18 岁且有在世家人/亲戚）
  const familyElders = living.filter(
    (n) => n.category === 'family' && n.age >= state.age + 12,
  );
  if (state.age <= 18 && familyElders.length > 0) {
    eventCandidates.push(() => {
      const giver = rng.pick(familyElders);
      const baseRed =
        giver.wealthTier === 'tycoon'
          ? rng.int(1200, 2200)
          : giver.wealthTier === 'high'
            ? rng.int(600, 1200)
            : giver.wealthTier === 'mid'
              ? rng.int(300, 600)
              : rng.int(150, 300);
      return {
        id: `npc_evt_red_${giver.id}_${state.age}`,
        kind: 'red_envelope',
        age: state.age,
        npcId: giver.id,
        npcName: giver.name,
        title: `🧧 ${giver.name} 给你发压岁钱啦！`,
        description: `过年团圆饭上，「${giver.name}」笑眯眯塞给你一个鼓鼓囊囊的红封（¥${baseRed.toLocaleString()}），祝你新岁平安顺遂！`,
        payloadAmount: baseRed,
        choices: [
          {
            id: 'sweet_thanks',
            label: '嘴甜说吉祥话收下',
            hint: `金钱 +¥${baseRed.toLocaleString()}、心情 +6、好感 +6`,
          },
          {
            id: 'save_wisely',
            label: '记账存进小金库',
            hint: `金钱 +¥${baseRed.toLocaleString()}、智力 +2、好感 +4`,
          },
        ],
      };
    });
  }

  // (b) 好友/同事邀请参加婚礼（对方 23~45 岁，非家人非自己伴侣）
  const weddingInvitees = living.filter(
    (n) =>
      (n.category === 'friend' || n.category === 'work') &&
      !n.isPartner &&
      n.age >= 23 &&
      n.age <= 45,
  );
  if (state.age >= 18 && weddingInvitees.length > 0) {
    eventCandidates.push(() => {
      const host = rng.pick(weddingInvitees);
      return {
        id: `npc_evt_wed_${host.id}_${state.age}`,
        kind: 'wedding_invite',
        age: state.age,
        npcId: host.id,
        npcName: host.name,
        title: `💌 ${host.name} 邀请你参加婚礼！`,
        description: `「${host.name}」兴高采烈发来烫金请柬：“我要结婚啦！这周末一定要来喝喜酒呀！”`,
        choices: [
          {
            id: 'attend_generous',
            label: '盛装赴宴随礼 ¥800',
            hint: '好感 +14、心情 +8、魅力 +3',
            costMoney: 800,
          },
          {
            id: 'attend_modest',
            label: '随礼 ¥200 送上祝福',
            hint: '好感 +6、心情 +4',
            costMoney: 200,
          },
          {
            id: 'decline_wedding',
            label: '最近太忙婉拒缺席',
            hint: '好感 -8、心情 -2',
          },
        ],
      };
    });
  }

  // (c) 情绪低落好友找你倾诉
  const downFriends = living.filter((n) => n.mood === 'down' || n.mood === 'stressed');
  if (state.age >= 8 && downFriends.length > 0) {
    eventCandidates.push(() => {
      const friend = rng.pick(downFriends);
      return {
        id: `npc_evt_comfort_${friend.id}_${state.age}`,
        kind: 'comfort_friend',
        age: state.age,
        npcId: friend.id,
        npcName: friend.name,
        title: `🌧️ ${friend.name} 心情低落找你倾诉`,
        description: `「${friend.name}」最近诸事不顺，深夜发消息想找你聊聊心里话。`,
        choices: [
          {
            id: 'comfort_deep',
            label: '耐心陪伴开导（耗 ⚡10）',
            hint: '好感 +15、对方心情转晴、魅力 +2',
            costEnergy: 10,
          },
          {
            id: 'comfort_brief',
            label: '发几个安慰表情包',
            hint: '好感 +3',
          },
        ],
      };
    });
  }

  // (d) 职场/贵人分享合作副业机会
  const workMentors = living.filter(
    (n) => n.category === 'work' && n.affinity >= 55 && state.age >= 18,
  );
  if (workMentors.length > 0) {
    eventCandidates.push(() => {
      const mentor = rng.pick(workMentors);
      const reward = mentor.wealthTier === 'tycoon' ? 4500 : mentor.wealthTier === 'high' ? 2800 : 1500;
      return {
        id: `npc_evt_collab_${mentor.id}_${state.age}`,
        kind: 'work_collab',
        age: state.age,
        npcId: mentor.id,
        npcName: mentor.name,
        title: `🤝 ${mentor.name} 邀你合作外快项目`,
        description: `「${mentor.name}」手里有个急活，想请你周末搭把手，报酬 ¥${reward.toLocaleString()}。`,
        payloadAmount: reward,
        choices: [
          {
            id: 'join_collab',
            label: '爽快接单（耗 ⚡15）',
            hint: `金钱 +¥${reward.toLocaleString()}、智力 +2、好感 +10`,
            costEnergy: 15,
          },
          {
            id: 'pass_collab',
            label: '礼貌婉拒在家休息',
            hint: '健康 +3、心情 +3',
          },
        ],
      };
    });
  }

  // (e) 伴侣纪念日惊喜
  const partners = living.filter((n) => n.isPartner);
  if (partners.length > 0) {
    eventCandidates.push(() => {
      const partner = rng.pick(partners);
      return {
        id: `npc_evt_anniv_${partner.id}_${state.age}`,
        kind: 'partner_anniversary',
        age: state.age,
        npcId: partner.id,
        npcName: partner.name,
        title: `💕 与 ${partner.name} 的甜蜜纪念日`,
        description: `不知不觉又携手走过一年！「${partner.name}」正期待着今天的约会安排。`,
        choices: [
          {
            id: 'romantic_dinner',
            label: '准备烛光晚餐与礼物（¥1,000）',
            hint: '好感 +16、心情 +14、对方欣喜',
            costMoney: 1000,
          },
          {
            id: 'home_cooking',
            label: '亲手下厨看老电影',
            hint: '好感 +8、心情 +10、健康 +3',
          },
        ],
      };
    });
  }

  if (eventCandidates.length > 0) {
    const pickedEvent = rng.pick(eventCandidates)();
    if (pickedEvent) {
      state.pendingNpcEvent = pickedEvent;
      logs.push(`人际事件：${pickedEvent.title}`);
    }
  }

  return logs;
}

/**
 * 结算待处理的 NPC 随机事件选项
 */
export function resolveNpcEvent(
  inputState: GameState,
  choiceId: string,
  storage?: StorageLike | null,
): ActionResult {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  const evt = inputState.pendingNpcEvent;
  if (!evt) {
    return { ok: false, message: '当前没有待处理的人际事件。', state: inputState };
  }
  const choice = evt.choices.find((c) => c.id === choiceId);
  if (!choice) {
    return { ok: false, message: '无效的事件选项。', state: inputState };
  }
  if (choice.costMoney && inputState.money < choice.costMoney) {
    return { ok: false, message: `现金不足（需要 ¥${choice.costMoney.toLocaleString()}）。`, state: inputState };
  }
  if (choice.costEnergy && inputState.energy < choice.costEnergy) {
    return { ok: false, message: `精力不足（需要 ${choice.costEnergy} 精力）。`, state: inputState };
  }

  const state = cloneState(inputState);
  const npc = state.npcs.find((n) => n.id === evt.npcId);
  if (choice.costMoney) state.money -= choice.costMoney;
  if (choice.costEnergy) state.energy -= choice.costEnergy;
  state.pendingNpcEvent = null;

  let msg = '';

  switch (evt.kind) {
    case 'red_envelope': {
      const cash = evt.payloadAmount ?? 300;
      if (choiceId === 'sweet_thanks') {
        applyStatDelta(state, { money: cash, mood: 6 });
        if (npc) {
          npc.affinity = clampStat(npc.affinity + 6);
          npc.mood = 'happy';
        }
        msg = `收到「${evt.npcName}」压岁钱 +¥${cash.toLocaleString()}，哄得长辈乐开花（心情 +6、好感 +6）！`;
      } else {
        applyStatDelta(state, { money: cash, intellect: 2 });
        if (npc) npc.affinity = clampStat(npc.affinity + 4);
        msg = `将「${evt.npcName}」给的 ¥${cash.toLocaleString()} 压岁钱存入小金库（智力 +2、好感 +4）。`;
      }
      break;
    }
    case 'wedding_invite': {
      if (choiceId === 'attend_generous') {
        applyStatDelta(state, { mood: 8, charm: 3 });
        if (npc) {
          npc.affinity = clampStat(npc.affinity + 14);
          npc.mood = 'ecstatic';
        }
        msg = `盛装出席「${evt.npcName}」的婚礼并随礼 ¥800，宾主尽欢（好感 +14、心情 +8、魅力 +3）！`;
      } else if (choiceId === 'attend_modest') {
        applyStatDelta(state, { mood: 4 });
        if (npc) {
          npc.affinity = clampStat(npc.affinity + 6);
          npc.mood = 'happy';
        }
        msg = `随礼 ¥200 参加「${evt.npcName}」的婚礼，分享喜气（好感 +6、心情 +4）。`;
      } else {
        applyStatDelta(state, { mood: -2 });
        if (npc) npc.affinity = clampStat(npc.affinity - 8);
        msg = `婉拒了「${evt.npcName}」的婚礼邀请（好感 -8、心情 -2）。`;
      }
      break;
    }
    case 'npc_passed_away': {
      const inheritance = evt.payloadAmount ?? 0;
      if (inheritance > 0) state.money += inheritance;
      if (choiceId === 'attend_funeral') {
        applyStatDelta(state, { mood: -12 });
        msg = `送别故人「${evt.npcName}」最后一程（心情 -12${inheritance > 0 ? `，接收念想遗赠 +¥${inheritance.toLocaleString()}` : ''}）。`;
      } else {
        applyStatDelta(state, { mood: -8, intellect: 2 });
        msg = `整理与「${evt.npcName}」的旧日回忆（心情 -8、智力 +2${inheritance > 0 ? `，接收遗赠 +¥${inheritance.toLocaleString()}` : ''}）。`;
      }
      break;
    }
    case 'comfort_friend': {
      if (choiceId === 'comfort_deep') {
        applyStatDelta(state, { charm: 2, mood: 3 });
        if (npc) {
          npc.affinity = clampStat(npc.affinity + 15);
          npc.mood = 'happy';
        }
        msg = `深夜暖心开导「${evt.npcName}」，对方破涕为笑（好感 +15、魅力 +2）！`;
      } else {
        if (npc) npc.affinity = clampStat(npc.affinity + 3);
        msg = `给「${evt.npcName}」发去暖心表情包打气（好感 +3）。`;
      }
      break;
    }
    case 'work_collab': {
      const pay = evt.payloadAmount ?? 2000;
      if (choiceId === 'join_collab') {
        applyStatDelta(state, { money: pay, intellect: 2 });
        if (npc) {
          npc.affinity = clampStat(npc.affinity + 10);
          npc.mood = 'happy';
        }
        msg = `与「${evt.npcName}」顺利完成合作项目，收获 +¥${pay.toLocaleString()}、智力 +2、好感 +10！`;
      } else {
        applyStatDelta(state, { health: 3, mood: 3 });
        msg = `婉拒了周末加班，在家惬意休整（健康 +3、心情 +3）。`;
      }
      break;
    }
    case 'partner_anniversary': {
      if (choiceId === 'romantic_dinner') {
        applyStatDelta(state, { mood: 14, charm: 2 });
        if (npc) {
          npc.affinity = clampStat(npc.affinity + 16);
          npc.mood = 'ecstatic';
        }
        msg = `和「${evt.npcName}」度过浪漫烛光纪念日（好感 +16、心情 +14）！`;
      } else {
        applyStatDelta(state, { mood: 10, health: 3 });
        if (npc) {
          npc.affinity = clampStat(npc.affinity + 8);
          npc.mood = 'happy';
        }
        msg = `与「${evt.npcName}」在家温馨做饭重温电影（好感 +8、心情 +10、健康 +3）。`;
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
 * 结婚系统：向在世恋人求婚并自选「婚礼举行方式」与「婚礼举办地点」
 */
export function marryNpc(
  inputState: GameState,
  npcId: string,
  styleId: string,
  venueId: string,
  storage?: StorageLike | null,
): ActionResult<WeddingInfo> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  if (inputState.age < 22) {
    return { ok: false, message: '需年满 22 岁才可登记结婚并筹办婚礼。', state: inputState };
  }
  const existingSpouse = inputState.npcs.find(
    (n) => n.isAlive && n.relationStatus === 'married',
  );
  if (existingSpouse) {
    return {
      ok: false,
      message: `你已经与「${existingSpouse.name}」喜结连理啦！`,
      state: inputState,
    };
  }

  const target: NpcInstance | undefined = inputState.npcs.find((n) => n.id === npcId);
  if (!target || !target.isAlive) {
    return { ok: false, message: '未找到可结婚的在世对象。', state: inputState };
  }
  if (target.relationStatus !== 'dating' && !target.isPartner) {
    return { ok: false, message: '需先表白成为恋人，才能进一步求婚筹办婚礼！', state: inputState };
  }
  if (target.affinity < 80) {
    return {
      ok: false,
      message: `好感度达到 80 才可步入婚姻殿堂（当前 ${target.affinity}/80）。`,
      state: inputState,
    };
  }

  const style = WEDDING_STYLES.find((s) => s.id === styleId);
  const venue = WEDDING_VENUES.find((v) => v.id === venueId);
  if (!style || !venue) {
    return { ok: false, message: '请选择有效的婚礼方式与举办地点。', state: inputState };
  }

  const totalCost = style.cost + venue.cost;
  if (inputState.money < totalCost) {
    return {
      ok: false,
      message: `资金不足！该婚礼方案总计需要 ¥${totalCost.toLocaleString()}，当前仅有 ¥${inputState.money.toLocaleString()}。`,
      state: inputState,
    };
  }
  if (inputState.energy < 25) {
    return { ok: false, message: '精力不足（筹办婚礼需要 25 精力）。', state: inputState };
  }

  const state = cloneState(inputState);
  const npc = state.npcs.find((n) => n.id === npcId)!;
  state.energy -= 25;
  state.money -= totalCost;

  const weddingInfo: WeddingInfo = {
    styleId: style.id,
    styleLabel: style.label,
    venueId: venue.id,
    venueLabel: venue.label,
    marriedAge: state.age,
    cost: totalCost,
  };

  npc.relationStatus = 'married';
  npc.isPartner = true;
  npc.category = 'partner';
  npc.role = '配偶';
  npc.mood = 'ecstatic';
  npc.affinity = clampStat(npc.affinity + style.affinityBonus);
  npc.weddingInfo = weddingInfo;

  const bonusParts = applyStatDelta(state, {
    mood: style.moodBonus + (venue.moodBonus ?? 0),
    charm: style.charmBonus + (venue.charmBonus ?? 0),
    health: venue.healthBonus,
    intellect: venue.intellectBonus,
    money: style.giftCashBack,
  });

  if (style.allNpcAffinity) {
    state.npcs.forEach((n) => {
      if (n.isAlive && n.id !== npc.id) {
        n.affinity = clampStat(n.affinity + style.allNpcAffinity!);
      }
    });
    bonusParts.push(`全体亲友好感 +${style.allNpcAffinity}`);
  }

  evaluateActiveQuests(state);
  const msg = `💍 喜结连理！在「${venue.label}」为「${npc.name}」举办了「${style.label}」（总花费 ¥${totalCost.toLocaleString()}），获得：${bonusParts.join('，')}！`;
  state.bubbleText = msg;
  addLog(state, 'milestone', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state, data: weddingInfo };
}
