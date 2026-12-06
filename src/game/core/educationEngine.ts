import {
  GAME_DATABASE,
  type CollegeMajorOption,
} from '../data/tableLoader';
import {
  addLog,
  applyStatDelta,
  clamp,
  clampStat,
  cloneState,
  evaluateActiveQuests,
} from './helpers';
import { defaultRng, type Rng } from './rng';
import { saveGameState, type StorageLike } from './storage';
import type {
  ActionResult,
  EducationState,
  ExamId,
  ExamRecord,
  GameState,
  PendingExam,
  SchoolTier,
} from './types';

export type ExamStrategy = 'steady' | 'sprint' | 'relax';
export type { CollegeMajorOption };

/**
 * 大学专业配置表：直接绑定 data_tables/10_weddings_and_majors.csv
 */
export const COLLEGE_MAJORS: readonly CollegeMajorOption[] = GAME_DATABASE.collegeMajors;

export function createInitialEducationState(): EducationState {
  return {
    stage: 'infant',
    schoolName: '居家早教',
    schoolTier: 'none',
    highestDegree: '无',
    examHistory: [],
    pendingExam: null,
  };
}

/**
 * 学历带来的求职年薪起薪加成（鼓励认真准备升学与高考）
 */
export function getEducationSalaryBonusRate(education: EducationState): number {
  switch (education.highestDegree) {
    case '顶尖名校':
      return 0.16;
    case '重点本科':
      return 0.1;
    case '本科':
      return 0.05;
    case '大专':
      return 0.02;
    default:
      return 0;
  }
}

export function getEducationStageLabel(stage: EducationState['stage']): string {
  switch (stage) {
    case 'infant':
      return '婴幼儿早教';
    case 'kindergarten':
      return '幼儿园';
    case 'primary':
      return '小学在读';
    case 'middle':
      return '初中在读';
    case 'high':
      return '高中在读';
    case 'university':
      return '大学在读';
    case 'graduated':
      return '已毕业';
  }
}

/**
 * 年度推进时检查 3/6/12/15/18/22 岁教育里程碑与在校年度加成
 */
export function processAnnualEducationTick(state: GameState): string[] {
  const events: string[] = [];
  const edu = state.education;

  // 在校年度成长微加成（好学校与所选专业提供持续正向收益）
  if (
    edu.stage === 'primary' ||
    edu.stage === 'middle' ||
    edu.stage === 'high' ||
    edu.stage === 'university'
  ) {
    const tierIntBonus =
      edu.schoolTier === 'elite' ? 3 : edu.schoolTier === 'key' ? 2 : 1;
    state.stats.intellect = clampStat(state.stats.intellect + tierIntBonus);
    events.push(`在「${edu.schoolName}」就读，年度智力 +${tierIntBonus}`);

    if (edu.stage === 'university' && edu.major) {
      const majorCfg = COLLEGE_MAJORS.find((m) => m.label === edu.major || m.id === edu.major);
      if (majorCfg) {
        const majorParts = applyStatDelta(state, majorCfg.annualBonus);
        if (majorParts.length > 0) {
          events.push(`大学主修「${majorCfg.label}」成长：${majorParts.join('，')}`);
        }
      }
    }
  }

  // 关键升学节点
  if (state.age === 3 && edu.stage === 'infant') {
    edu.stage = 'kindergarten';
    edu.schoolName = '向阳幼儿园';
    edu.schoolTier = 'ordinary';
    const msg = '满 3 岁入读「向阳幼儿园」，解锁更多儿童活动与兴趣班！';
    events.push(msg);
    addLog(state, 'milestone', msg);
  } else if (state.age === 6) {
    edu.pendingExam = {
      id: 'primary_entry',
      age: 6,
      title: '6 岁 · 小学入学摸底考',
      targetStage: 'primary',
      description: '即将背上书包步入小学校园！参加入学能力测评，成绩决定录入小学档次。',
      maxDisplayScore: 100,
    };
    events.push('6 岁啦！迎来「小学入学摸底考」，请参加升学测评。');
  } else if (state.age === 12) {
    edu.pendingExam = {
      id: 'middle_entry',
      age: 12,
      title: '12 岁 · 小升初选拔考试',
      targetStage: 'middle',
      description: '小学毕业！冲刺重点初中可获得更高的在校智力成长与奖学金。',
      maxDisplayScore: 100,
    };
    events.push('12 岁迎来「小升初选拔考试」，准备冲击重点初中！');
  } else if (state.age === 15) {
    edu.pendingExam = {
      id: 'high_entry',
      age: 15,
      title: '15 岁 · 全市中考',
      targetStage: 'high',
      description: '人生第一场关键分流考！成绩决定进入顶尖重点高中、重点高中或普通/职高。',
      maxDisplayScore: 100,
    };
    events.push('15 岁迎来「全市中考」，快去查收考场安排！');
  } else if (state.age === 18) {
    edu.pendingExam = {
      id: 'college_entry',
      age: 18,
      title: '18 岁 · 全国高考（750 分制）',
      targetStage: 'university',
      description: '寒窗十二载在此一搏！高考分数将决定录取院校档次，并可自选大学专业方向。',
      maxDisplayScore: 750,
    };
    events.push('18 岁迎来「全国高考」！金榜题名就在今朝。');
  } else if (state.age === 22 && edu.stage === 'university') {
    edu.stage = 'graduated';
    const bonusPct = Math.round(getEducationSalaryBonusRate(edu) * 100);
    const gradMsg = `22 岁从「${edu.schoolName}」（${edu.major ?? '通识方向'}）顺利毕业！最高学历：${edu.highestDegree}${bonusPct > 0 ? `（正式求职享 +${bonusPct}% 学历起薪加成）` : ''}。`;
    events.push(gradMsg);
    addLog(state, 'milestone', gradMsg);
  }

  return events;
}

/**
 * 参加待考升学考试（6岁小学 / 12岁初中 / 15岁高中 / 18岁高考）
 */
export function takePendingExam(
  inputState: GameState,
  strategy: ExamStrategy = 'steady',
  majorId?: string,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult<ExamRecord> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  const pending: PendingExam | null = inputState.education.pendingExam;
  if (!pending) {
    return { ok: false, message: '当前没有待参加的升学考试。', state: inputState };
  }
  if (strategy === 'sprint' && inputState.energy < 15) {
    return { ok: false, message: '精力不足（临阵冲刺需要 15 精力），可改选稳扎稳打。', state: inputState };
  }

  const state = cloneState(inputState);
  let strategyBonus = 0;
  if (strategy === 'sprint') {
    state.energy -= 15;
    state.stats.mood = clampStat(state.stats.mood - 4);
    strategyBonus = 7;
  } else if (strategy === 'relax') {
    state.stats.mood = clampStat(state.stats.mood + 5);
    strategyBonus = -2;
  }

  // 根据考试难度与主角智力、心情状态、临场发挥算 0~100 综合考分
  const moodOffset = state.stats.mood >= 75 ? 4 : state.stats.mood < 30 ? -6 : 0;
  const sickOffset = state.isSick ? -8 : 0;
  const schoolBaseOffset =
    state.education.schoolTier === 'elite'
      ? 5
      : state.education.schoolTier === 'key'
        ? 2
        : 0;
  const randomVariance = rng.int(-6, 7);

  // 不同年龄段智力期望值逐级递增
  const difficultyOffset: Record<ExamId, number> = {
    primary_entry: 22,
    middle_entry: 12,
    high_entry: 4,
    college_entry: -2,
  };

  const normalizedScore = clamp(
    Math.round(
      state.stats.intellect * 0.92 +
        difficultyOffset[pending.id] +
        strategyBonus +
        moodOffset +
        sickOffset +
        schoolBaseOffset +
        randomVariance,
    ),
    28,
    100,
  );

  const displayScore =
    pending.maxDisplayScore === 750
      ? clamp(Math.round(280 + normalizedScore * 4.55), 310, 738)
      : normalizedScore;

  let grade: ExamRecord['grade'];
  let tier: SchoolTier;
  if (normalizedScore >= 85) {
    grade = 'S';
    tier = 'elite';
  } else if (normalizedScore >= 70) {
    grade = 'A';
    tier = 'key';
  } else if (normalizedScore >= 52) {
    grade = 'B';
    tier = 'ordinary';
  } else {
    grade = 'C';
    tier = 'ordinary';
  }

  let admittedSchool = '';
  let rewardParts: string[] = [];

  if (pending.id === 'primary_entry') {
    admittedSchool =
      tier === 'elite'
        ? '市顶尖实验小学'
        : tier === 'key'
          ? '区重点小学'
          : '社区阳光小学';
    state.education.highestDegree = '小学';
    if (tier === 'elite') {
      rewardParts = applyStatDelta(state, { intellect: 4, mood: 8, money: 500 });
    } else if (tier === 'key') {
      rewardParts = applyStatDelta(state, { intellect: 2, mood: 5, money: 200 });
    } else {
      rewardParts = applyStatDelta(state, { mood: 3 });
    }
  } else if (pending.id === 'middle_entry') {
    admittedSchool =
      tier === 'elite'
        ? '省重点实验中学（初中部）'
        : tier === 'key'
          ? '市重点初中'
          : '片区普通初中';
    state.education.highestDegree = '初中';
    if (tier === 'elite') {
      rewardParts = applyStatDelta(state, { intellect: 5, charm: 3, mood: 10, money: 1200 });
    } else if (tier === 'key') {
      rewardParts = applyStatDelta(state, { intellect: 3, mood: 6, money: 600 });
    } else {
      rewardParts = applyStatDelta(state, { mood: grade === 'C' ? -4 : 2 });
    }
  } else if (pending.id === 'high_entry') {
    admittedSchool =
      tier === 'elite'
        ? '省示范顶尖高中'
        : tier === 'key'
          ? '市重点高级中学'
          : grade === 'B'
            ? '普通高级中学'
            : '实用职业技术高中';
    state.education.highestDegree = '高中';
    if (tier === 'elite') {
      rewardParts = applyStatDelta(state, { intellect: 6, charm: 4, mood: 12, money: 2500 });
    } else if (tier === 'key') {
      rewardParts = applyStatDelta(state, { intellect: 4, mood: 8, money: 1200 });
    } else if (grade === 'B') {
      rewardParts = applyStatDelta(state, { intellect: 2, mood: 3 });
    } else {
      rewardParts = applyStatDelta(state, { charm: 2, mood: -5 });
    }
  } else {
    // 18 岁高考
    if (displayScore >= 650) {
      tier = 'elite';
      grade = 'S';
      admittedSchool = '清北级顶尖双一流名校';
      state.education.highestDegree = '顶尖名校';
      rewardParts = applyStatDelta(state, { intellect: 8, charm: 8, mood: 18, money: 6000 });
    } else if (displayScore >= 560) {
      tier = 'key';
      grade = 'A';
      admittedSchool = '985 / 211 重点大学';
      state.education.highestDegree = '重点本科';
      rewardParts = applyStatDelta(state, { intellect: 5, charm: 5, mood: 12, money: 3000 });
    } else if (displayScore >= 460) {
      tier = 'ordinary';
      grade = 'B';
      admittedSchool = '全日制普通本科院校';
      state.education.highestDegree = '本科';
      rewardParts = applyStatDelta(state, { intellect: 3, mood: 6, money: 1000 });
    } else {
      tier = 'ordinary';
      grade = 'C';
      admittedSchool = '高职专科技术学院';
      state.education.highestDegree = '大专';
      rewardParts = applyStatDelta(state, { charm: 3, mood: -4 });
    }

    const pickedMajor =
      COLLEGE_MAJORS.find((m) => m.id === majorId) ?? COLLEGE_MAJORS[0];
    state.education.major = pickedMajor.label;
  }

  state.education.stage = pending.targetStage;
  state.education.schoolName = admittedSchool;
  state.education.schoolTier = tier;
  state.education.pendingExam = null;

  const record: ExamRecord = {
    age: state.age,
    examId: pending.id,
    examName: pending.title,
    score: displayScore,
    maxDisplayScore: pending.maxDisplayScore,
    grade,
    admittedSchool,
    tier,
    major: pending.id === 'college_entry' ? state.education.major : undefined,
    rewardSummary: rewardParts.join('，') || '顺利入学',
  };
  state.education.examHistory.unshift(record);

  evaluateActiveQuests(state);
  const scoreLabel = `${displayScore}/${pending.maxDisplayScore}（${grade} 级）`;
  const msg = `${pending.title}放榜！考出 ${scoreLabel}，录取「${admittedSchool}」${record.major ? `（${record.major}）` : ''}！${record.rewardSummary}`;
  state.bubbleText = msg;
  addLog(state, 'milestone', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state, data: record };
}

/**
 * 6~21 岁在读期间：每年可参加 1 次学期期末考试，检验当前学业并赢取奖学金
 */
export function takeSemesterExam(
  inputState: GameState,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
): ActionResult<{ score: number; grade: 'S' | 'A' | 'B' | 'C'; scholarship: number }> {
  if (inputState.isGameOver) {
    return { ok: false, message: '本局人生已结束。', state: inputState };
  }
  if (inputState.age < 6 || inputState.age > 21) {
    return { ok: false, message: '仅在 6~21 岁在校就读期间可参加学期期末考试。', state: inputState };
  }
  if (inputState.yearlyFlags.termExamTakenThisYear) {
    return { ok: false, message: '今年已经参加过学期期末考试啦。', state: inputState };
  }
  if (inputState.energy < 20) {
    return { ok: false, message: '精力不足（期末考试需要 20 精力）。', state: inputState };
  }

  const state = cloneState(inputState);
  state.energy -= 20;
  state.yearlyFlags.termExamTakenThisYear = true;

  const moodBonus = state.stats.mood >= 70 ? 4 : state.stats.mood < 30 ? -6 : 0;
  const score = clamp(
    Math.round(state.stats.intellect * 0.95 + 14 + moodBonus + rng.int(-7, 7)),
    35,
    100,
  );

  let grade: 'S' | 'A' | 'B' | 'C';
  let scholarship = 0;
  let msg = '';
  if (score >= 90) {
    grade = 'S';
    scholarship = state.age >= 18 ? 1800 : state.age >= 12 ? 900 : 400;
    applyStatDelta(state, { intellect: 4, mood: 10, charm: 2, money: scholarship });
    msg = `期末考夺得 ${score} 分（年级学霸 S）！获得奖学金 +¥${scholarship.toLocaleString()}、智力 +4、心情 +10！`;
  } else if (score >= 76) {
    grade = 'A';
    scholarship = state.age >= 18 ? 800 : state.age >= 12 ? 400 : 200;
    applyStatDelta(state, { intellect: 3, mood: 6, money: scholarship });
    msg = `期末考发挥稳健，拿下 ${score} 分（优秀 A）！获得奖励 +¥${scholarship.toLocaleString()}、智力 +3、心情 +6。`;
  } else if (score >= 60) {
    grade = 'B';
    applyStatDelta(state, { intellect: 2, mood: 1 });
    msg = `期末考顺利过关（${score} 分 · 良好 B），智力 +2，再接再厉！`;
  } else {
    grade = 'C';
    applyStatDelta(state, { mood: -8, intellect: 1 });
    msg = `期末考亮起红灯（${score} 分 · 需补考），心情 -8，快去刷题补习吧！`;
  }

  evaluateActiveQuests(state);
  state.bubbleText = msg;
  addLog(state, 'action', msg);
  saveGameState(state, storage);

  return { ok: true, message: msg, state, data: { score, grade, scholarship } };
}
