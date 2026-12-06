import { useMemo, useState } from 'react';
import {
  ACTIVITY_ACTIONS,
  INVESTMENT_CONFIGS,
  JOB_CATALOG,
  MEDICAL_ACTIONS,
  STUDY_WORK_ACTIONS,
  TRAVEL_ACTIONS,
  type SimpleModuleAction,
} from '../../game/data/modules';
import {
  getBestTravelDiscount,
  getCurrentAnnualSalary,
} from '../../game/core/helpers';
import {
  getEducationSalaryBonusRate,
  getEducationStageLabel,
} from '../../game/core/educationEngine';
import type { SocialActionType } from '../../game/core/moduleActions';
import type {
  AssetCategory,
  GameState,
  NpcCategory,
  NpcGender,
  NpcInstance,
  NpcMood,
  Rarity,
} from '../../game/core/types';
import { soundEngine } from '../../game/audio/soundEngine';
import type { RoomSceneKey } from '../../game/assets/manifest';
import { gameEventBus, type RoomEmoteKind } from '../../game/bridge/eventBus';
import {
  resolveNpcAppearance,
  resolvePlayerSeed,
} from '../../game/pixel/characterDNA';
import {
  formatExactMoney,
  formatMoney,
  getStudyWorkModuleLabel,
  MODULE_META,
  RARITY_STYLE,
  type ModuleId,
} from '../uiHelpers';
import { AgeClockBadge } from './AgeClockBadge';
import { resolveHomeRoomKey } from './MainGameView';
import { PhaserRoomHost } from '../PhaserRoomHost';
import { PixelIcon, type PixelIconName } from '../pixel/PixelIcon';
import { PixelPortrait } from '../pixel/PixelComponents';

interface SubModuleViewProps {
  moduleId: ModuleId;
  state: GameState;
  onBack: () => void;
  onSimpleAction: (actionId: string) => void;
  onApplyJob: (jobId: string) => void;
  onPromoteJob: () => void;
  onTakeSemesterExam: () => void;
  onOpenPendingExam: () => void;
  onSocialAction: (npcId: string, actionType: SocialActionType) => void;
  onOpenWeddingModal: (partner: NpcInstance) => void;
  onSellAsset: (instanceId: string) => void;
  onUseConsumable: (instanceId: string) => void;
  onDepositInvest: (tier: 'safe' | 'stock' | 'venture', amount: number) => void;
  onWithdrawInvest: (tier: 'safe' | 'stock' | 'venture', amount: number) => void;
}

type AssetSortKey = 'rarity' | 'value' | 'income' | 'age';

const RARITY_SCORE: Record<Rarity, number> = {
  N: 1,
  R: 2,
  SR: 3,
  SSR: 4,
  UR: 5,
};

const ASSET_CATEGORY_LABEL: Record<
  AssetCategory,
  { icon: PixelIconName; label: string }
> = {
  shield: { icon: 'shield', label: '免死护身' },
  consumable: { icon: 'gift_blue', label: '消耗道具' },
  property: { icon: 'home', label: '房产' },
  vehicle: { icon: 'bag', label: '载具' },
  pet: { icon: 'heart', label: '萌宠' },
  treasure: { icon: 'charm', label: '珍宝藏品' },
};

const NPC_GENDER_BADGE: Record<NpcGender, { label: string; color: string }> = {
  male: { label: '男', color: 'text-[#204c92] bg-[#dceeff] border-[#4488e0]' },
  female: { label: '女', color: 'text-[#9c245a] bg-[#fde4ee] border-[#ec76a6]' },
  other: { label: '神秘', color: 'text-[#4e2d8a] bg-[#f0e8fd] border-[#865cce]' },
};

const NPC_MOOD_BADGE: Record<
  NpcMood,
  { icon: PixelIconName; label: string; color: string }
> = {
  ecstatic: { icon: 'mood', label: '欣喜', color: 'text-[#8c4f14] bg-[#fef5d4]' },
  happy: { icon: 'mood', label: '开心', color: 'text-[#246840] bg-[#e2f6e6]' },
  calm: { icon: 'mood_calm', label: '平静', color: 'text-[#4c5674] bg-[#e6ecf6]' },
  down: { icon: 'mood_down', label: '低落', color: 'text-[#2c4a82] bg-[#dce8fb]' },
  stressed: { icon: 'mood_stressed', label: '疲惫', color: 'text-[#9e2534] bg-[#fde4e8]' },
};

const SOCIAL_TAB_META: ReadonlyArray<{ id: 'all' | NpcCategory; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'family', label: '家人' },
  { id: 'partner', label: '伴侣' },
  { id: 'friend', label: '朋友' },
  { id: 'work', label: '职场与贵人' },
  { id: 'deceased', label: '追思' },
];

function resolveModuleRoom(
  moduleId: ModuleId,
  activeTab: string,
  state: GameState,
): { roomKey: RoomSceneKey; label: string; showDoctorNpc?: boolean } {
  switch (moduleId) {
    case 'study_work':
      if (state.age < 3) return { roomKey: 'room_home', label: '温馨早教房' };
      if (state.stage === 'elder') return { roomKey: 'room_japanese', label: '退休雅致茶室' };
      if (
        state.stage === 'child' ||
        activeTab === '学习' ||
        activeTab === '学业与考试' ||
        activeTab === '学业档案'
      ) {
        return { roomKey: 'room_classroom', label: '阳光教室与图书馆' };
      }
      return { roomKey: 'room_office', label: '现代写字楼工位' };
    case 'social':
      if (activeTab === '家人') return { roomKey: resolveHomeRoomKey(state), label: '温馨家庭客厅' };
      return { roomKey: 'room_cafe', label: '街角甜品约会角' };
    case 'assets': {
      const k = resolveHomeRoomKey(state);
      return {
        roomKey: k,
        label:
          k === 'room_japanese'
            ? '豪华和风宅邸'
            : k === 'room_condo'
              ? '精装都市公寓'
              : '温馨个人小家',
      };
    }
    case 'activity':
      if (activeTab === '健身') return { roomKey: 'room_gym', label: '像素健身房' };
      if (activeTab === '读书' || activeTab === '绘本馆') {
        return { roomKey: 'room_classroom', label: '静谧图书阅览室' };
      }
      if (activeTab === '棋牌室') return { roomKey: 'room_japanese', label: '老年棋牌茶室' };
      return { roomKey: 'room_park', label: '阳光公园小庭院' };
    case 'travel':
      if (activeTab === '出国游') return { roomKey: 'room_japanese', label: '海外温泉旅馆' };
      if (activeTab === '国内游') return { roomKey: 'room_museum', label: '城市艺术博物馆' };
      return { roomKey: 'room_park', label: '近郊阳光休闲园' };
    case 'medical':
      return { roomKey: 'room_hospital', label: '现代像素医院诊室', showDoctorNpc: true };
    case 'invest':
      return { roomKey: 'room_invest', label: '金融行情交易大厅' };
  }
}

export function SubModuleView({
  moduleId,
  state,
  onBack,
  onSimpleAction,
  onApplyJob,
  onPromoteJob,
  onTakeSemesterExam,
  onOpenPendingExam,
  onSocialAction,
  onOpenWeddingModal,
  onSellAsset,
  onUseConsumable,
  onDepositInvest,
  onWithdrawInvest,
}: SubModuleViewProps) {
  const isInfant = state.age < 3;
  const meta = MODULE_META[moduleId];
  const moduleTitle =
    moduleId === 'study_work'
      ? isInfant
        ? '早教启蒙'
        : getStudyWorkModuleLabel(state.stage)
      : meta.defaultTitle;

  const tabs = useMemo<string[]>(() => {
    switch (moduleId) {
      case 'study_work': {
        if (isInfant) return ['婴幼儿早教'];
        if (state.stage === 'child') {
          return state.age >= 6 ? ['学习', '学业与考试'] : ['学习', '学业档案'];
        }
        if (state.stage === 'youth') return ['学习', '兼职', '学业与考试'];
        if (state.stage === 'elder') return ['退休生活', '学历履历'];
        return ['当前工作', '应聘 / 跳槽', '职场进修', '学历履历'];
      }
      case 'social':
        return SOCIAL_TAB_META.map((t) => t.label);
      case 'assets':
        return ['全部', '护身与消耗', '房产', '载具', '萌宠', '珍宝藏品'];
      case 'activity': {
        if (isInfant) return ['婴幼儿游泳', '早教爬行', '户外推车'];
        if (state.stage === 'child') return ['游乐场', '绘本馆', '公园'];
        if (state.stage === 'elder') return ['公园太极', '棋牌室', '广场舞'];
        return ['健身', '读书', '散步'];
      }
      case 'travel':
        return isInfant ? ['周边游'] : ['周边游', '国内游', '出国游'];
      case 'medical':
        return state.age < 18
          ? ['门诊看病', '健康体检']
          : ['门诊看病', '健康体检', '医美理疗'];
      case 'invest':
        return ['稳健理财', '股市基金', '高危风投'];
    }
  }, [moduleId, state.stage, state.age, isInfant]);

  const [selectedTab, setSelectedTab] = useState<string>(tabs[0]);
  const [assetSortKey, setAssetSortKey] = useState<AssetSortKey>('rarity');
  const [assetSortDesc, setAssetSortDesc] = useState<boolean>(true);
  const activeTab = tabs.includes(selectedTab) ? selectedTab : tabs[0];

  const { discount: travelDiscount } = getBestTravelDiscount(state);
  const roomConfig = resolveModuleRoom(moduleId, activeTab, state);
  const playerSeed = resolvePlayerSeed(state.playerName, state.appearanceSeed);

  // 决定房间里现身的真实 NPC（人际界面优先展示当前分类在世 NPC；其他界面可由伴侣/家人陪同）
  const roomNpcs = useMemo(() => {
    const living = state.npcs.filter((n) => n.isAlive);
    if (moduleId === 'social') {
      const cat = SOCIAL_TAB_META.find((t) => t.label === activeTab)?.id ?? 'all';
      const subset =
        cat === 'all' || cat === 'deceased'
          ? living
          : living.filter((n) => n.category === cat);
      return [...subset]
        .sort((a, b) => b.affinity - a.affinity)
        .slice(0, 3)
        .map((n) => ({
          id: n.id,
          name: n.name,
          role: n.role,
          gender: n.gender,
          category: n.category,
          age: n.age,
          affinity: n.affinity,
          relationStatus: n.relationStatus,
        }));
    }
    const partnerOrFav = [...living]
      .sort((a, b) => {
        if (a.relationStatus === 'married' && b.relationStatus !== 'married') return -1;
        return b.affinity - a.affinity;
      })
      .slice(0, moduleId === 'medical' ? 0 : 1);
    return partnerOrFav.map((n) => ({
      id: n.id,
      name: n.name,
      role: n.role,
      gender: n.gender,
      category: n.category,
      age: n.age,
      affinity: n.affinity,
      relationStatus: n.relationStatus,
    }));
  }, [state.npcs, moduleId, activeTab]);

  const emitRoomFeedback = (
    emote: RoomEmoteKind,
    bubbleText: string,
    celebrate = false,
  ) => {
    gameEventBus.emit('roomStage:playFeedback', { emote, bubbleText, celebrate });
  };

  const getTabCount = (tabLabel: string): number | null => {
    if (moduleId === 'social') {
      const target = SOCIAL_TAB_META.find((t) => t.label === tabLabel);
      if (!target) return null;
      if (target.id === 'all') return state.npcs.filter((n) => n.isAlive).length;
      if (target.id === 'deceased') return state.npcs.filter((n) => !n.isAlive).length;
      return state.npcs.filter((n) => n.isAlive && n.category === target.id).length;
    }
    if (moduleId === 'assets') {
      const catFilter: Record<string, AssetCategory[] | null> = {
        全部: null,
        护身与消耗: ['shield', 'consumable'],
        房产: ['property'],
        载具: ['vehicle'],
        萌宠: ['pet'],
        珍宝藏品: ['treasure'],
      };
      const allowed = catFilter[tabLabel];
      if (!allowed) return state.assets.length;
      return state.assets.filter((a) => allowed.includes(a.category)).length;
    }
    return null;
  };

  const renderSimpleCards = (actions: readonly SimpleModuleAction[]) => {
    const filtered = actions.filter((a) => {
      if (a.tab !== activeTab) return false;
      if (a.stages !== 'all' && !a.stages.includes(state.stage)) return false;
      if (typeof a.maxAge === 'number' && state.age > a.maxAge) return false;
      if (isInfant && typeof a.minAge === 'number' && a.minAge > 2) return false;
      return true;
    });

    if (filtered.length === 0) {
      return (
        <div className="pixel-panel p-6 text-center text-xs text-[#5a6584]">
          当前年龄段（{state.age} 岁）暂未开放该分类行动。
        </div>
      );
    }

    return (
      <div className="space-y-2.5">
        {filtered.map((action) => {
          let displayCost = action.moneyCost;
          if (action.module === 'travel' && displayCost > 0) {
            displayCost = Math.round(displayCost * (1 - travelDiscount));
          }
          if (
            action.module === 'medical' &&
            (action.tab === '门诊看病' || action.tab === '健康体检') &&
            state.modifiers.freeMedicalPass
          ) {
            displayCost = 0;
          }
          if (action.id === 'sw_elder_memoir' && state.stats.intellect >= 70) {
            displayCost = -7000;
          }

          const usedUp = Boolean(
            action.oncePerYearFlag && state.yearlyFlags[action.oncePerYearFlag],
          );
          const lackAge = Boolean(
            typeof action.minAge === 'number' && state.age < action.minAge,
          );
          const lackInt = Boolean(
            action.minIntellect && state.stats.intellect < action.minIntellect,
          );
          const lackCharm = Boolean(
            action.minCharm && state.stats.charm < action.minCharm,
          );
          const lackCareer = Boolean(
            action.requiresSeniorCareer && !state.reachedSeniorJob,
          );
          const lackEnergy = state.energy < action.energyCost;
          const lackMoney = displayCost > 0 && state.money < displayCost;
          const disabled =
            usedUp || lackAge || lackInt || lackCharm || lackCareer || lackEnergy || lackMoney;

          let disabledReason = '';
          if (usedUp) disabledReason = '今年已执行';
          else if (lackAge) disabledReason = `需满 ${action.minAge} 岁`;
          else if (lackCareer) disabledReason = '需退休前中高级岗位';
          else if (lackInt) disabledReason = `需智力 ${action.minIntellect}`;
          else if (lackCharm) disabledReason = `需魅力 ${action.minCharm}`;
          else if (lackEnergy) disabledReason = '精力不足';
          else if (lackMoney) disabledReason = '金钱不足';

          return (
            <button
              key={action.id}
              type="button"
              data-testid={`action-card-${action.id}`}
              disabled={disabled}
              onClick={() => {
                onSimpleAction(action.id);
                const emote: RoomEmoteKind =
                  action.module === 'medical'
                    ? 'heart'
                    : displayCost < 0
                      ? 'coin'
                      : action.module === 'travel'
                        ? 'music'
                        : 'spark';
                emitRoomFeedback(emote, `完成：${action.name}`, true);
              }}
              className={`pixel-btn flex w-full items-center justify-between gap-3 p-3.5 text-left ${
                disabled ? 'pixel-btn-default' : 'pixel-btn-default hover:bg-[#f7fbff]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-bold text-[#24293d]">{action.name}</span>
                  {action.module === 'travel' && travelDiscount > 0 && (
                    <span className="border border-[#2e764e] bg-[#e2f6e6] px-1.5 py-0.5 text-[10px] font-bold text-[#246840]">
                      载具折减 {Math.round(travelDiscount * 100)}%
                    </span>
                  )}
                  {disabledReason && (
                    <span className="border border-[#882434] bg-[#fde4e8] px-1.5 py-0.5 text-[10px] font-bold text-[#9e2534]">
                      {disabledReason}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs font-normal text-[#5a6584]">
                  {action.description}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1 text-xs tabular-nums">
                <span className="inline-flex items-center gap-1 border border-[#2a2a3a] bg-[#fef5d4] px-2 py-0.5 text-[#8a4f10]">
                  <PixelIcon name="energy" size={12} />-{action.energyCost}
                </span>
                <span
                  className={`inline-flex items-center gap-1 border border-[#2a2a3a] px-2 py-0.5 font-bold ${
                    displayCost < 0
                      ? 'bg-[#e2f6e6] text-[#246840]'
                      : displayCost === 0
                        ? 'bg-[#e6ecf6] text-[#4c5674]'
                        : 'bg-[#fff2d6] text-[#9a5514]'
                  }`}
                >
                  {displayCost < 0
                    ? `+${formatExactMoney(Math.abs(displayCost))}`
                    : displayCost === 0
                      ? '免费'
                      : `-${formatExactMoney(displayCost)}`}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const renderEducationPanel = () => {
    const edu = state.education;
    const bonusPct = Math.round(getEducationSalaryBonusRate(edu) * 100);
    const canTakeTermExam =
      state.age >= 6 &&
      state.age <= 21 &&
      !state.yearlyFlags.termExamTakenThisYear &&
      state.energy >= 20;

    return (
      <div className="space-y-3">
        <div className="pixel-card p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold text-[#4e2d8a]">
                学业档案 · {getEducationStageLabel(edu.stage)}
              </div>
              <div className="mt-0.5 text-base font-bold text-[#24293d]">
                {edu.schoolName}
                {edu.major && (
                  <span className="ml-2 border border-[#4488e0] bg-[#dceeff] px-1.5 py-0.5 text-xs text-[#204c92]">
                    {edu.major}
                  </span>
                )}
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="text-[#5a6584]">当前最高学历</div>
              <div className="mt-0.5 font-bold text-[#9a5514]">
                {edu.highestDegree}
                {bonusPct > 0 && (
                  <span className="ml-1 text-[11px] text-[#246840]">
                    (起薪+{bonusPct}%)
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5 border-t-2 border-[#d4dceb] pt-2 text-[11px] text-[#6a7490]">
            <span className={state.age >= 6 ? 'font-bold text-[#246840]' : ''}>6岁小学</span>
            <span>▶</span>
            <span className={state.age >= 12 ? 'font-bold text-[#246840]' : ''}>12岁初中</span>
            <span>▶</span>
            <span className={state.age >= 15 ? 'font-bold text-[#246840]' : ''}>15岁高中</span>
            <span>▶</span>
            <span className={state.age >= 18 ? 'font-bold text-[#246840]' : ''}>18岁高考</span>
            <span>▶</span>
            <span className={state.age >= 22 ? 'font-bold text-[#246840]' : ''}>22岁毕业</span>
          </div>
        </div>

        {edu.pendingExam && (
          <button
            type="button"
            data-testid="btn-open-pending-exam"
            onClick={onOpenPendingExam}
            className="pixel-btn pixel-btn-gold flex w-full items-center justify-between p-3.5 text-left"
          >
            <div>
              <div className="text-sm font-bold text-[#2a2216]">
                立即参加：{edu.pendingExam.title}
              </div>
              <p className="mt-0.5 text-xs font-normal text-[#5c3208]">
                {edu.pendingExam.description}
              </p>
            </div>
            <span className="border-2 border-[#2a2a3a] bg-white px-2.5 py-1 text-xs font-bold text-[#24293d]">
              进考场 ▶
            </span>
          </button>
        )}

        {state.age >= 6 && state.age <= 21 && (
          <button
            type="button"
            data-testid="btn-take-semester-exam"
            disabled={!canTakeTermExam}
            onClick={() => {
              onTakeSemesterExam();
              emitRoomFeedback('spark', '参加学期期末考试！', true);
            }}
            className="pixel-btn pixel-btn-default flex w-full items-center justify-between p-3.5 text-left"
          >
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#24293d]">
                <PixelIcon name="book" size={16} />
                <span>参加本年度学期期末考试</span>
                {state.yearlyFlags.termExamTakenThisYear && (
                  <span className="border border-[#6a7291] bg-[#e6ecf6] px-1.5 py-0.5 text-[10px] text-[#4c5674]">
                    今年已考
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-normal text-[#5a6584]">
                依据智力与心情评定 S/A/B/C 成绩，高分赢取奖学金与智力提升（每年限 1 次）。
              </p>
            </div>
            <span className="inline-flex items-center gap-1 border border-[#2a2a3a] bg-[#fef5d4] px-2 py-0.5 text-xs text-[#8a4f10]">
              <PixelIcon name="energy" size={12} />-20
            </span>
          </button>
        )}

        <div className="pixel-panel p-3.5">
          <div className="text-xs font-bold text-[#24293d]">历次升学大考成绩单</div>
          {edu.examHistory.length === 0 ? (
            <p className="mt-2 text-xs text-[#5a6584]">
              暂无升学考试记录，将在 6 岁、12 岁、15 岁、18 岁依次迎来重要升学考！
            </p>
          ) : (
            <div className="mt-2 space-y-2">
              {edu.examHistory.map((rec) => (
                <div
                  key={`${rec.examId}_${rec.age}`}
                  className="pixel-card flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#24293d]">
                      {rec.examName} ▶ <span className="text-[#246840]">{rec.admittedSchool}</span>
                      {rec.major && <span className="ml-1 text-[#204c92]">（{rec.major}）</span>}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#5a6584]">{rec.rewardSummary}</div>
                  </div>
                  <div className="border border-[#2a2a3a] bg-[#fef5d4] px-2 py-0.5 font-bold text-[#8c4f14]">
                    {rec.score}/{rec.maxDisplayScore} ({rec.grade})
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderBody = () => {
    if (moduleId === 'study_work') {
      if (activeTab === '学业与考试' || activeTab === '学业档案' || activeTab === '学历履历') {
        return renderEducationPanel();
      }
      if (activeTab === '当前工作') {
        return (
          <div className="space-y-3">
            {state.job ? (
              <>
                <div className="pixel-card p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-[#246840]">当前在职岗位</div>
                      <div className="mt-0.5 text-base font-bold text-[#24293d]">
                        {state.job.jobName}
                        <span className="ml-2 border border-[#2e764e] bg-[#e2f6e6] px-1.5 py-0.5 text-xs text-[#246840]">
                          Lv.{state.job.level + 1}
                        </span>
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="text-[11px] text-[#5a6584]">年度自动发放年薪</div>
                      <div className="text-lg font-bold text-[#9a5514]">
                        {formatExactMoney(getCurrentAnnualSalary(state.job))}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="btn-work-promote"
                  disabled={state.yearlyFlags.promotedThisYear || state.energy < 40}
                  onClick={() => {
                    onPromoteJob();
                    emitRoomFeedback('coin', '拼命冲业绩，争取升职加薪！', true);
                  }}
                  className="pixel-btn pixel-btn-gold flex w-full items-center justify-between p-3.5 text-left"
                >
                  <div>
                    <div className="text-sm font-bold text-[#2a2216]">
                      拼命冲业绩（拿奖金 + 争取升职）
                    </div>
                    <p className="mt-1 text-xs font-normal text-[#5c3208]">
                      立刻获 ¥4,000~¥20,000 奖金，概率升职加薪 15%（健康 -5、心情 -5，每年限 1 次）。
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 border border-[#2a2a3a] bg-white px-2 py-0.5 text-xs text-[#8a4f10]">
                    <PixelIcon name="energy" size={12} />-40
                  </span>
                </button>
              </>
            ) : (
              <div className="pixel-panel p-6 text-center">
                <p className="text-xs text-[#4c5674]">你目前还没有正式工作，年薪为 ¥0！</p>
                <button
                  type="button"
                  onClick={() => setSelectedTab('应聘 / 跳槽')}
                  className="pixel-btn pixel-btn-gold mt-3 px-4 py-2 text-xs"
                >
                  去「应聘 / 跳槽」挑份工作 ▶
                </button>
              </div>
            )}
          </div>
        );
      }

      if (activeTab === '应聘 / 跳槽') {
        const degreeBonus = getEducationSalaryBonusRate(state.education);
        return (
          <div className="space-y-2.5">
            {degreeBonus > 0 && (
              <div className="border-2 border-[#4e2d8a] bg-[#f0e8fd] px-3 py-2 text-xs text-[#4e2d8a]">
                学历加成生效：「{state.education.highestDegree}」使所有正式岗位起薪提升{' '}
                <strong>+{Math.round(degreeBonus * 100)}%</strong>！
              </div>
            )}
            {JOB_CATALOG.map((job) => {
              const isCurrent = state.job?.jobId === job.id;
              const lackInt = Boolean(
                job.minIntellect && state.stats.intellect < job.minIntellect,
              );
              const lackCharm = Boolean(
                job.minCharm && state.stats.charm < job.minCharm,
              );
              const disabled =
                isCurrent ||
                state.yearlyFlags.changedJobThisYear ||
                lackInt ||
                lackCharm ||
                state.energy < 20;
              const effectiveSalary = Math.round(job.baseSalary * (1 + degreeBonus));

              return (
                <button
                  key={job.id}
                  type="button"
                  data-testid={`job-card-${job.id}`}
                  disabled={disabled}
                  onClick={() => {
                    onApplyJob(job.id);
                    emitRoomFeedback('spark', `入职：${job.name}！`, true);
                  }}
                  className={`pixel-btn flex w-full items-center justify-between gap-3 p-3.5 text-left ${
                    isCurrent ? 'pixel-btn-green' : 'pixel-btn-default'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-sm font-bold ${isCurrent ? 'text-white' : 'text-[#24293d]'}`}>
                        {job.name}
                      </span>
                      {isCurrent && (
                        <span className="border border-[#2a2a3a] bg-white px-1.5 py-0.5 text-[10px] text-[#246840]">
                          当前在职
                        </span>
                      )}
                      {job.minIntellect && (
                        <span
                          className={`border px-1.5 py-0.5 text-[10px] ${
                            lackInt
                              ? 'border-[#882434] bg-[#fde4e8] text-[#9e2534]'
                              : 'border-[#2e764e] bg-[#e2f6e6] text-[#246840]'
                          }`}
                        >
                          智力≥{job.minIntellect}
                        </span>
                      )}
                      {job.minCharm && (
                        <span
                          className={`border px-1.5 py-0.5 text-[10px] ${
                            lackCharm
                              ? 'border-[#882434] bg-[#fde4e8] text-[#9e2534]'
                              : 'border-[#2e56a8] bg-[#dceeff] text-[#204c92]'
                          }`}
                        >
                          魅力≥{job.minCharm}
                        </span>
                      )}
                    </div>
                    <p className={`mt-1 text-xs font-normal ${isCurrent ? 'text-[#e6fbe9]' : 'text-[#5a6584]'}`}>
                      {job.description}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <div className={`text-sm font-bold ${isCurrent ? 'text-[#fef5d4]' : 'text-[#9a5514]'}`}>
                      {formatMoney(effectiveSalary)}/年
                    </div>
                    <div className={`mt-0.5 text-[11px] ${isCurrent ? 'text-white' : 'text-[#8a4f10]'}`}>
                      精力 -20
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        );
      }

      return renderSimpleCards(STUDY_WORK_ACTIONS);
    }

    if (moduleId === 'activity') return renderSimpleCards(ACTIVITY_ACTIONS);
    if (moduleId === 'travel') return renderSimpleCards(TRAVEL_ACTIONS);
    if (moduleId === 'medical') return renderSimpleCards(MEDICAL_ACTIONS);

    if (moduleId === 'social') {
      const activeCat =
        SOCIAL_TAB_META.find((t) => t.label === activeTab)?.id ?? 'all';
      const filteredNpcs = state.npcs
        .filter((npc) => {
          if (activeCat === 'all') return npc.isAlive;
          if (activeCat === 'deceased') return !npc.isAlive;
          return npc.isAlive && npc.category === activeCat;
        })
        .sort((a, b) => {
          if (a.relationStatus === 'married' && b.relationStatus !== 'married') return -1;
          if (b.relationStatus === 'married' && a.relationStatus !== 'married') return 1;
          return b.affinity - a.affinity;
        });

      const alreadyMarried = state.npcs.some(
        (n) => n.isAlive && n.relationStatus === 'married',
      );

      if (filteredNpcs.length === 0) {
        return (
          <div className="pixel-panel p-8 text-center text-xs text-[#5a6584]">
            {activeCat === 'deceased'
              ? '目前所有亲友均安康在世。'
              : '该分类下暂无人脉，撕开「邂逅卡包」或外出旅行即可结识更多有缘人！'}
          </div>
        );
      }

      return (
        <div className="space-y-3">
          {filteredNpcs.map((npc) => {
            const genderMeta = NPC_GENDER_BADGE[npc.gender];
            const moodMeta = NPC_MOOD_BADGE[npc.mood];
            const npcApp = resolveNpcAppearance(npc);
            const canMarryNow =
              npc.isAlive &&
              npc.relationStatus === 'dating' &&
              !alreadyMarried &&
              state.age >= 22 &&
              npc.affinity >= 80;

            return (
              <div
                key={npc.id}
                data-testid={`npc-card-${npc.id}`}
                className={`pixel-card p-3.5 ${
                  !npc.isAlive
                    ? 'bg-[#e6eaf2] opacity-85'
                    : npc.relationStatus === 'married'
                      ? 'bg-[#fff3f8]'
                      : 'bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* 程序化 NPC 动态像素大头贴 */}
                  <PixelPortrait
                    dna={npcApp.dna}
                    stage={npcApp.stage}
                    size={52}
                    animated={npc.isAlive}
                    grayscale={!npc.isAlive}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-bold text-[#24293d]">{npc.name}</span>
                        <span className={`border px-1.5 py-0.5 text-[10px] font-bold ${genderMeta.color}`}>
                          {genderMeta.label}
                        </span>
                        <span className="border border-[#8e9bb8] bg-[#eef2f9] px-1.5 py-0.5 text-[10px] text-[#3a4258] tabular-nums">
                          {npc.isAlive ? `${npc.age} 岁` : `享年 ${npc.deathAge ?? npc.age} 岁`}
                        </span>
                        <span className="border border-[#4488e0] bg-[#dceeff] px-1.5 py-0.5 text-[10px] font-bold text-[#204c92]">
                          {npc.relationStatus === 'married'
                            ? '配偶'
                            : npc.isPartner
                              ? '恋人'
                              : npc.role}
                        </span>
                        {npc.isAlive && (
                          <span className={`inline-flex items-center gap-1 border border-[#2a2a3a]/30 px-1.5 py-0.5 text-[10px] ${moodMeta.color}`}>
                            <PixelIcon name={moodMeta.icon} size={12} />
                            {moodMeta.label}
                          </span>
                        )}
                        {npc.isAlive && npc.affinity >= 75 && (
                          <span className="border border-[#ecac30] bg-[#fef5d4] px-1.5 py-0.5 text-[10px] font-bold text-[#8c4f14]">
                            年馈赠
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#b82858] tabular-nums">
                        <PixelIcon name="heart" size={14} />
                        {npc.affinity}/100
                      </span>
                    </div>

                    {npc.weddingInfo && (
                      <div className="mt-1.5 border border-[#ec76a6] bg-[#fde4ee] px-2 py-0.5 text-[11px] text-[#8a1e4d]">
                        {npc.weddingInfo.marriedAge} 岁喜结连理 · {npc.weddingInfo.styleLabel} @{' '}
                        {npc.weddingInfo.venueLabel}
                      </div>
                    )}

                    {/* 好感度像素进度条 */}
                    <div className="mt-2 h-2.5 w-full border border-[#2a2a3a] bg-[#dce3f0]">
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${npc.affinity}%`,
                          backgroundColor: npc.isAlive ? '#ec76a6' : '#8e9bb8',
                        }}
                      />
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {!npc.isAlive ? (
                        <button
                          type="button"
                          disabled={state.energy < 5}
                          onClick={() => {
                            onSocialAction(npc.id, 'memorial');
                            emitRoomFeedback('heart', `献花追思 ${npc.name}`);
                          }}
                          className="pixel-btn pixel-btn-default px-2.5 py-1 text-[11px]"
                        >
                          <PixelIcon name="plant" size={12} />
                          献花追思 (精力5 / 心情+4)
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={state.energy < 10}
                            onClick={() => {
                              onSocialAction(npc.id, 'chat');
                              emitRoomFeedback('music', `和 ${npc.name} 聊得很开心`);
                            }}
                            className="pixel-btn pixel-btn-default px-2.5 py-1 text-[11px]"
                          >
                            {isInfant ? '撒娇互动 (精力10)' : '闲聊 (精力10)'}
                          </button>

                          {state.age >= 6 && (
                            <button
                              type="button"
                              disabled={state.energy < 10 || state.money < 800}
                              onClick={() => {
                                onSocialAction(npc.id, 'gift');
                                emitRoomFeedback('heart', `送给 ${npc.name} 了一份礼物！`, true);
                              }}
                              className="pixel-btn pixel-btn-default px-2.5 py-1 text-[11px]"
                            >
                              <PixelIcon name="gift" size={12} />
                              送礼 (¥800)
                            </button>
                          )}

                          {state.age >= 16 && (
                            <button
                              type="button"
                              disabled={state.energy < 20 || state.money < 2000}
                              onClick={() => {
                                onSocialAction(npc.id, 'date');
                                emitRoomFeedback('heart', `与 ${npc.name} 甜蜜约会！`, true);
                              }}
                              className="pixel-btn pixel-btn-default px-2.5 py-1 text-[11px]"
                            >
                              约会 (¥2,000)
                            </button>
                          )}

                          {state.age >= 16 && npc.canRomance && !npc.isPartner && (
                            <button
                              type="button"
                              disabled={
                                state.yearlyFlags.confessedThisYear ||
                                state.energy < 20 ||
                                state.money < 2200
                              }
                              onClick={() => {
                                onSocialAction(npc.id, 'confess');
                                emitRoomFeedback('heart', `向 ${npc.name} 鼓起勇气表白！`, true);
                              }}
                              className="pixel-btn pixel-btn-danger px-2.5 py-1 text-[11px]"
                            >
                              <PixelIcon name="heart" size={12} />
                              表白 (¥2,200)
                            </button>
                          )}

                          {npc.relationStatus === 'dating' && !alreadyMarried && (
                            <button
                              type="button"
                              data-testid={`btn-marry-${npc.id}`}
                              disabled={!canMarryNow}
                              onClick={() => onOpenWeddingModal(npc)}
                              className="pixel-btn pixel-btn-gold px-2.5 py-1 text-[11px]"
                            >
                              {state.age < 22
                                ? '筹办婚礼 (22岁解锁)'
                                : npc.affinity < 80
                                  ? '筹办婚礼 (需好感≥80)'
                                  : '筹办婚礼'}
                            </button>
                          )}

                          {state.age >= 10 && (
                            <button
                              type="button"
                              disabled={state.yearlyFlags.borrowedThisYear || state.energy < 15}
                              onClick={() => {
                                onSocialAction(npc.id, 'borrow');
                                emitRoomFeedback('coin', `向 ${npc.name} 求助周转`);
                              }}
                              className="pixel-btn pixel-btn-green px-2.5 py-1 text-[11px]"
                            >
                              求助借钱 (好感≥70)
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }

    if (moduleId === 'assets') {
      const catFilter: Record<string, AssetCategory[] | null> = {
        全部: null,
        护身与消耗: ['shield', 'consumable'],
        房产: ['property'],
        载具: ['vehicle'],
        萌宠: ['pet'],
        珍宝藏品: ['treasure'],
      };
      const allowed = catFilter[activeTab];
      const filteredAssets = (
        allowed ? state.assets.filter((a) => allowed.includes(a.category)) : [...state.assets]
      ).sort((a, b) => {
        let diff = 0;
        if (assetSortKey === 'rarity') {
          diff = RARITY_SCORE[a.rarity] - RARITY_SCORE[b.rarity];
        } else if (assetSortKey === 'value') {
          diff = a.sellPrice - b.sellPrice;
        } else if (assetSortKey === 'income') {
          diff = (a.annualIncome ?? 0) - (b.annualIncome ?? 0);
        } else {
          diff = a.acquiredAge - b.acquiredAge;
        }
        return assetSortDesc ? -diff : diff;
      });

      const totalSellValue = filteredAssets.reduce((s, a) => s + a.sellPrice, 0);
      const totalAnnualNet = filteredAssets.reduce(
        (s, a) => s + (a.annualIncome ?? 0) - (a.annualUpkeep ?? 0),
        0,
      );

      if (state.assets.length === 0) {
        return (
          <div className="pixel-panel p-8 text-center text-xs text-[#5a6584]">
            你的资产栏空空如也。去撕开命运卡包（尤其是「财富卡包 / 养生安康包」）收集房产、载具、萌宠与免死神器吧！
          </div>
        );
      }

      return (
        <div className="space-y-3">
          {/* 资产汇总与排序条 */}
          <div className="pixel-panel flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 text-[#3a4258]">
              <span>
                共 <strong>{filteredAssets.length}</strong> 件
              </span>
              <span>
                估值 <strong className="text-[#9a5514]">{formatMoney(totalSellValue)}</strong>
              </span>
              <span>
                年净收益{' '}
                <strong className={totalAnnualNet >= 0 ? 'text-[#246840]' : 'text-[#9e2534]'}>
                  {totalAnnualNet >= 0 ? '+' : ''}
                  {formatMoney(totalAnnualNet)}/年
                </strong>
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'rarity', label: '稀有度' },
                  { id: 'value', label: '估值' },
                  { id: 'income', label: '年收益' },
                  { id: 'age', label: '获得年龄' },
                ] as const
              ).map((s) => {
                const active = assetSortKey === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    data-testid={`asset-sort-${s.id}`}
                    onClick={() => {
                      soundEngine.playClick();
                      if (active) setAssetSortDesc((d) => !d);
                      else {
                        setAssetSortKey(s.id);
                        setAssetSortDesc(true);
                      }
                    }}
                    className={`border-2 border-[#2a2a3a] px-2 py-0.5 text-[11px] font-bold ${
                      active ? 'bg-[#4488e0] text-white' : 'bg-[#eef2f9] text-[#3a4258]'
                    }`}
                  >
                    {s.label}
                    {active ? (assetSortDesc ? ' ↓' : ' ↑') : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {filteredAssets.length === 0 ? (
            <div className="pixel-panel p-6 text-center text-xs text-[#5a6584]">
              当前分类暂无资产条目。
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredAssets.map((asset) => {
                const rStyle = RARITY_STYLE[asset.rarity];
                const catMeta = ASSET_CATEGORY_LABEL[asset.category];
                return (
                  <div
                    key={asset.instanceId}
                    data-testid={`asset-card-${asset.instanceId}`}
                    className={`pixel-card flex flex-wrap items-center justify-between gap-3 p-3.5 ${rStyle.cardBg}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <PixelIcon name={catMeta.icon} size={18} />
                        <span className="text-sm font-bold text-[#24293d]">{asset.name}</span>
                        <span className={`border px-1.5 py-0.5 text-[10px] font-bold ${rStyle.badge}`}>
                          {asset.rarity}
                        </span>
                        <span className="border border-[#8e9bb8] bg-white px-1.5 py-0.5 text-[10px] text-[#4c5674]">
                          {catMeta.label}
                        </span>
                        <span className="text-[11px] text-[#6a7490]">{asset.acquiredAge}岁获得</span>
                      </div>
                      <p className="mt-1 text-xs text-[#5a6584]">{asset.description}</p>
                      <div className="mt-1 flex flex-wrap gap-2 text-[11px]">
                        {asset.annualIncome && (
                          <span className="font-bold text-[#246840]">
                            年收益 +{formatExactMoney(asset.annualIncome)}
                          </span>
                        )}
                        {asset.annualUpkeep && (
                          <span className="font-bold text-[#9e2534]">
                            年维护 -{formatExactMoney(asset.annualUpkeep)}
                          </span>
                        )}
                        {asset.travelDiscount && (
                          <span className="font-bold text-[#204c92]">
                            出行省 {Math.round(asset.travelDiscount * 100)}%
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {asset.category === 'consumable' && (
                        <button
                          type="button"
                          data-testid={`btn-use-${asset.instanceId}`}
                          onClick={() => {
                            onUseConsumable(asset.instanceId);
                            emitRoomFeedback('spark', `使用了 ${asset.name}！`, true);
                          }}
                          className="pixel-btn pixel-btn-primary px-3 py-1.5 text-xs"
                        >
                          使用
                        </button>
                      )}
                      {asset.sellPrice > 0 && (
                        <button
                          type="button"
                          data-testid={`btn-sell-${asset.instanceId}`}
                          onClick={() => {
                            onSellAsset(asset.instanceId);
                            emitRoomFeedback('coin', `变卖获 ${formatMoney(asset.sellPrice)}`, true);
                          }}
                          className="pixel-btn pixel-btn-gold px-3 py-1.5 text-xs"
                        >
                          变卖 {formatMoney(asset.sellPrice)}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      );
    }

    // 投资模块
    const tierMap: Record<string, 'safe' | 'stock' | 'venture'> = {
      稳健理财: 'safe',
      股市基金: 'stock',
      高危风投: 'venture',
    };
    const activeTier = tierMap[activeTab] ?? 'safe';
    const cfg =
      INVESTMENT_CONFIGS.find((item) => item.id === activeTier) ??
      INVESTMENT_CONFIGS[0];
    const holding = state.investments[activeTier];
    const locked =
      state.stage === 'child' || (state.stage === 'youth' && activeTier !== 'safe');

    if (locked) {
      return (
        <div className="pixel-panel flex flex-col items-center gap-2 p-8 text-center text-xs text-[#5a6584]">
          <PixelIcon name="lock" size={28} />
          <p className="font-bold text-[#24293d]">
            {state.stage === 'child'
              ? '儿童期暂未开放投资，13 岁起解锁稳健理财！'
              : '青年期仅开放「稳健理财」，23 岁成年后解锁股市基金与高危风投！'}
          </p>
        </div>
      );
    }

    const presets = [cfg.minDeposit, cfg.minDeposit * 5, cfg.minDeposit * 20];

    return (
      <div className="space-y-3">
        <div className="pixel-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-base font-bold text-[#24293d]">{cfg.name}</div>
              <p className="mt-0.5 text-xs text-[#5a6584]">{cfg.description}</p>
            </div>
            <div className="text-right tabular-nums">
              <div className="text-[11px] text-[#5a6584]">当前持仓</div>
              <div className="text-xl font-bold text-[#9a5514]">
                {formatExactMoney(holding)}
              </div>
            </div>
          </div>

          <div className="mt-4 border-t-2 border-[#d4dceb] pt-3">
            <div className="text-xs font-bold text-[#24293d]">
              追加投入（每次耗精力 {cfg.energyCost}，起投 {formatExactMoney(cfg.minDeposit)}）
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {presets.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  disabled={state.energy < cfg.energyCost || state.money < amt}
                  onClick={() => {
                    onDepositInvest(activeTier, amt);
                    emitRoomFeedback('coin', `投入 ${formatMoney(amt)}`, true);
                  }}
                  className="pixel-btn pixel-btn-gold px-3 py-1.5 text-xs"
                >
                  投入 {formatMoney(amt)}
                </button>
              ))}
              {state.money >= cfg.minDeposit && (
                <button
                  type="button"
                  disabled={state.energy < cfg.energyCost}
                  onClick={() => {
                    onDepositInvest(activeTier, state.money);
                    emitRoomFeedback('alert', '全仓投入，祝好运！', true);
                  }}
                  className="pixel-btn pixel-btn-primary px-3 py-1.5 text-xs"
                >
                  全部梭哈 ({formatMoney(state.money)})
                </button>
              )}
            </div>
          </div>

          {holding > 0 && (
            <div className="mt-4 border-t-2 border-[#d4dceb] pt-3">
              <div className="text-xs font-bold text-[#24293d]">
                随时赎回套现（每次耗精力 {cfg.energyCost}，方便开卡年买包）
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={state.energy < cfg.energyCost}
                  onClick={() => {
                    onWithdrawInvest(activeTier, Math.ceil(holding / 2));
                    emitRoomFeedback('coin', '赎回一半资金到账');
                  }}
                  className="pixel-btn pixel-btn-default px-3 py-1.5 text-xs"
                >
                  赎回一半 ({formatMoney(Math.ceil(holding / 2))})
                </button>
                <button
                  type="button"
                  disabled={state.energy < cfg.energyCost}
                  onClick={() => {
                    onWithdrawInvest(activeTier, holding);
                    emitRoomFeedback('coin', '全部赎回套现！', true);
                  }}
                  className="pixel-btn pixel-btn-green px-3 py-1.5 text-xs"
                >
                  全部赎回 ({formatMoney(holding)})
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="pixel-viewport-shell flex min-h-screen flex-col p-2 sm:p-3">
      <div className="pixel-window flex flex-1 flex-col overflow-hidden md:min-h-0">
        {/* 顶部栏（还原草图 3：返回按钮 + 横向文件夹式子标签 + 右上角电子表年龄框） */}
        <header className="flex shrink-0 flex-wrap items-end justify-between gap-2.5 border-b-2 border-[#2a2a3a] bg-[#d4dceb] px-3 pt-2.5 pb-0">
          <div className="flex flex-wrap items-end gap-2">
            <button
              type="button"
              data-testid="btn-submodule-back"
              onClick={() => {
                soundEngine.playClick();
                onBack();
              }}
              className="pixel-btn pixel-btn-default mb-2 px-3 py-2 text-xs sm:text-sm"
            >
              <span>◀</span>
              <PixelIcon name={meta.icon} size={16} />
              <span>{moduleTitle}</span>
            </button>

            {/* 文件夹式像素页签 */}
            <div className="flex flex-wrap gap-1">
              {tabs.map((tab) => {
                const active = tab === activeTab;
                const count = getTabCount(tab);
                return (
                  <button
                    key={tab}
                    type="button"
                    data-testid={`subtab-${tab}`}
                    onClick={() => {
                      soundEngine.playClick();
                      setSelectedTab(tab);
                    }}
                    className={`relative -mb-[2px] border-x-2 border-t-2 border-[#2a2a3a] px-3 py-2 text-xs font-bold ${
                      active
                        ? 'z-10 bg-[#e4eaf4] text-[#204c92] shadow-[inset_0_2px_0_#ffffff]'
                        : 'bg-[#c5d0e3] text-[#4c5674] hover:bg-[#dce4f2]'
                    }`}
                  >
                    {tab}
                    {count !== null && (
                      <span className="ml-1 text-[11px] opacity-80">({count})</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-2">
            <AgeClockBadge
              age={state.age}
              nextDrawAge={state.nextDrawAge}
              freePackOpenedThisYear={Boolean(state.drawSession?.freePackOpened)}
            />
          </div>
        </header>

        {/* 主体双栏（草图 3：左侧满高 Phaser 4 俯视角动态小房间 + 右侧滚动选项列表 & 底部金钱） */}
        <main className="grid flex-1 grid-cols-1 gap-3.5 p-3 md:min-h-0 md:grid-cols-12 md:overflow-hidden">
          <aside
            data-testid="v2-room-stage-slot"
            className="pixel-panel flex flex-col justify-between gap-2.5 p-3 md:col-span-5 md:min-h-0"
          >
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="mb-2 flex shrink-0 items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#24293d]">
                  <PixelIcon name={meta.icon} size={16} />
                  {roomConfig.label}
                </span>
                <span className="border border-[#2a2a3a] bg-[#dceeff] px-1.5 py-0.5 text-[10px] font-bold text-[#204c92]">
                  点小人互动
                </span>
              </div>

              <PhaserRoomHost
                data={{
                  roomKey: roomConfig.roomKey,
                  roomLabel: roomConfig.label,
                  stage: state.stage,
                  age: state.age,
                  isSick: state.isSick,
                  appearanceSeed: playerSeed,
                  genderStyle: state.genderStyle ?? 'auto',
                  npcs: roomNpcs,
                  showDoctorNpc: roomConfig.showDoctorNpc,
                }}
                className="h-56 min-h-[220px] md:h-auto md:flex-1"
              />
              <p className="mt-2 shrink-0 text-[11px] text-[#5a6584]">{meta.subtitle}</p>
            </div>

            {/* 底部精力与四维像素速览 */}
            <div className="pixel-card shrink-0 space-y-2 p-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 font-bold text-[#8a4f10]">
                  <PixelIcon name="energy" size={16} />
                  当前精力
                </span>
                <span className="font-bold tabular-nums text-[#24293d]">
                  {state.energy} / {state.maxEnergy}
                </span>
              </div>
              <div className="h-3 border-2 border-[#2a2a3a] bg-[#cfd8e8]">
                <div
                  className="h-full bg-[#ecac30] transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((state.energy / Math.max(1, state.maxEnergy)) * 100))}%`,
                    boxShadow: 'inset 0 2px 0 #feea84',
                  }}
                />
              </div>
              <div className="grid grid-cols-4 gap-1 pt-0.5 text-center text-[11px] font-bold tabular-nums">
                <span className="border border-[#2a2a3a]/25 bg-[#fde4e8] py-0.5 text-[#9e2534]">
                  健 {state.stats.health}
                </span>
                <span className="border border-[#2a2a3a]/25 bg-[#fff2dc] py-0.5 text-[#a45418]">
                  心 {state.stats.mood}
                </span>
                <span className="border border-[#2a2a3a]/25 bg-[#e2f6e6] py-0.5 text-[#246840]">
                  智 {state.stats.intellect}
                </span>
                <span className="border border-[#2a2a3a]/25 bg-[#dceeff] py-0.5 text-[#204c92]">
                  魅 {state.stats.charm}
                </span>
              </div>
            </div>
          </aside>

          <section className="flex flex-col justify-between md:col-span-7 md:min-h-0">
            <div className="md:flex-1 md:overflow-y-auto md:pr-1">{renderBody()}</div>

            {/* 草图 3 右下角醒目像素金钱余额 */}
            <div className="mt-3 flex shrink-0 justify-end">
              <div
                data-testid="submodule-money"
                className="inline-flex items-center gap-2 border-2 border-[#2a2a3a] bg-[#fef5d4] px-4 py-2 text-base font-bold tabular-nums text-[#8c4f14] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d8a53c,3px_3px_0_#2a2a3a]"
              >
                <PixelIcon name="coin" size={16} />
                <span>{formatExactMoney(state.money)}</span>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
