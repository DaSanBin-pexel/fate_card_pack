import {
  getCharacterMoodState,
  getCurrentAnnualSalary,
  getTotalNetWorth,
} from '../../game/core/helpers';
import { getEducationStageLabel } from '../../game/core/educationEngine';
import {
  LIFE_STAGE_META,
  type GameState,
  type RenderStyle,
} from '../../game/core/types';
import { soundEngine } from '../../game/audio/soundEngine';
import type { RoomSceneKey } from '../../game/assets/manifest';
import { resolvePlayerSeed } from '../../game/pixel/characterDNA';
import { PhaserStageHost } from '../PhaserStageHost';
import {
  formatMoney,
  getStudyWorkModuleLabel,
  MODULE_META,
  type ModuleId,
} from '../uiHelpers';
import { AgeClockBadge } from './AgeClockBadge';
import { PixelIcon } from '../pixel/PixelIcon';
import { PixelPortrait, PixelStatBar } from '../pixel/PixelComponents';

interface MainGameViewProps {
  state: GameState;
  renderStyle: RenderStyle;
  onAdvanceYear: () => void;
  onOpenModule: (moduleId: ModuleId) => void;
  onOpenDrawModal: () => void;
  onOpenExamModal: () => void;
  onOpenNpcEventModal: () => void;
  onOpenLog: () => void;
  onOpenCodex: () => void;
  onOpenSettings: () => void;
}

export function resolveHomeRoomKey(state: GameState): RoomSceneKey {
  const properties = state.assets.filter((a) => a.category === 'property');
  const maxPropValue = properties.reduce((m, a) => Math.max(m, a.sellPrice), 0);
  if (maxPropValue >= 800_000 || getTotalNetWorth(state) >= 1_500_000) {
    return 'room_japanese';
  }
  if (properties.length > 0 || state.money >= 150_000) {
    return 'room_condo';
  }
  return 'room_home';
}

export function MainGameView({
  state,
  renderStyle,
  onAdvanceYear,
  onOpenModule,
  onOpenDrawModal,
  onOpenExamModal,
  onOpenNpcEventModal,
  onOpenLog,
  onOpenCodex,
  onOpenSettings,
}: MainGameViewProps) {
  const isDrawYear = state.age === state.nextDrawAge && !state.isGameOver;
  const drawPending =
    isDrawYear && (!state.drawSession?.freePackOpened || !state.drawSession?.diceRolled);
  const examPending = Boolean(state.education.pendingExam);
  const npcEventPending = Boolean(state.pendingNpcEvent);
  const yearsUntilDraw = Math.max(0, state.nextDrawAge - state.age);
  const shieldCount = state.assets.filter((a) => a.category === 'shield').length;
  const livingNpcCount = state.npcs.filter((n) => n.isAlive).length;
  const isInfant = state.age < 3;
  const totalInvest =
    state.investments.safe + state.investments.stock + state.investments.venture;

  const playerSeed = resolvePlayerSeed(state.playerName, state.appearanceSeed);
  const genderStyle = state.genderStyle ?? 'auto';
  const homeRoomKey = resolveHomeRoomKey(state);
  const homeRoomLabel =
    homeRoomKey === 'room_japanese'
      ? '豪华和风大宅'
      : homeRoomKey === 'room_condo'
        ? '城市精装公寓'
        : '温馨成长小屋';

  const moduleCards: Array<{
    id: ModuleId;
    title: string;
    badge: string;
    highlight?: boolean;
    locked?: boolean;
  }> = [
    {
      id: 'study_work',
      title: isInfant ? '早教启蒙' : getStudyWorkModuleLabel(state.stage),
      badge: examPending
        ? `待考：${state.education.pendingExam!.title}`
        : state.job
          ? `${state.job.jobName.split(' ')[0]} · ${formatMoney(getCurrentAnnualSalary(state.job))}/年`
          : state.stage === 'elder'
            ? '退休金自动发放'
            : isInfant
              ? '黑白卡 / 感统早教'
              : state.age < 6
                ? '幼儿园启蒙'
                : state.stage === 'child'
                  ? `${state.education.schoolName} · 备战升学`
                  : state.stage === 'youth'
                    ? `${state.education.schoolName} / 兼职`
                    : '待应聘工作',
      highlight: examPending,
    },
    {
      id: 'social',
      title: '人际',
      badge: npcEventPending
        ? `新事件：${state.pendingNpcEvent!.npcName}`
        : livingNpcCount > 0
          ? `在世人脉 ${livingNpcCount} 人`
          : '暂无人脉',
      highlight: npcEventPending,
    },
    {
      id: 'assets',
      title: '资产',
      badge:
        shieldCount > 0
          ? `${state.assets.length} 件 · 免死护身×${shieldCount}`
          : `${state.assets.length} 件资产`,
    },
    {
      id: 'activity',
      title: '活动',
      badge: isInfant
        ? '婴幼儿游泳 / 爬行 / 推车'
        : state.stage === 'child'
          ? '游乐场 / 绘本馆 / 公园'
          : state.stage === 'elder'
            ? '太极 / 棋牌 / 广场舞'
            : '健身 / 读书 / 散步',
    },
    {
      id: 'travel',
      title: '出行',
      badge: isInfant ? '亲子推车逛植物园' : '周边 / 国内 / 出国游',
    },
    {
      id: 'medical',
      title: '医疗',
      badge: state.isSick
        ? '生病中！请尽快看诊'
        : state.modifiers.freeMedicalPass
          ? '持有免费看诊券'
          : isInfant
            ? '看病 / 宝宝儿保体检'
            : '看病 / 体检 / 医美',
      highlight: state.isSick,
    },
    {
      id: 'invest',
      title: '投资',
      badge:
        state.stage === 'child'
          ? '13 岁解锁'
          : totalInvest > 0
            ? `持仓 ${formatMoney(totalInvest)}`
            : state.stage === 'youth'
              ? '稳健理财已解锁'
              : '理财 / 股市 / 风投',
      locked: state.stage === 'child',
    },
  ];

  return (
    <div className="pixel-viewport-shell flex min-h-screen flex-col p-2 sm:p-3">
      <div className="pixel-window flex flex-1 flex-col overflow-hidden md:min-h-0">
        {/* 顶部像素控制栏（对齐草图 2：设置 + 头像姓名金钱 + 履历图鉴 + 下一年 + 电子表年龄框） */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b-2 border-[#2a2a3a] bg-[#dce4f2] px-3 py-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-testid="btn-settings"
              onClick={() => {
                soundEngine.playClick();
                onOpenSettings();
              }}
              title="设定"
              className="pixel-btn pixel-btn-default h-10 w-10 p-0"
            >
              <PixelIcon name="gear" size={20} />
            </button>

            <PixelPortrait
              seed={playerSeed}
              genderStyle={genderStyle}
              stage={state.stage}
              isSick={state.isSick}
              size={44}
            />

            <div>
              <div className="flex flex-wrap items-center gap-1.5 border-b-2 border-[#b2bfd8] pb-0.5">
                <span data-testid="player-name" className="text-base font-bold text-[#24293d]">
                  {state.playerName}
                </span>
                <span className="border border-[#2a2a3a] bg-[#dceeff] px-1.5 py-0.5 text-[11px] font-bold text-[#254b8a]">
                  {LIFE_STAGE_META[state.stage].label}
                </span>
                <span className="border border-[#2a2a3a] bg-[#f0e8fd] px-1.5 py-0.5 text-[11px] font-bold text-[#4e2d8a]">
                  {state.education.stage === 'graduated'
                    ? state.education.highestDegree
                    : state.education.schoolName || getEducationStageLabel(state.education.stage)}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                <span
                  data-testid="hud-money"
                  className="inline-flex items-center gap-1 font-bold tabular-nums text-[#9a5514]"
                >
                  <PixelIcon name="coin" size={14} />
                  {formatMoney(state.money)}
                </span>
                <span className="text-[#8e9bb8]">|</span>
                <span className="text-[#4c5674] tabular-nums">
                  净资产 {formatMoney(getTotalNetWorth(state))}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pl-1">
              <button
                type="button"
                data-testid="btn-open-log"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenLog();
                }}
                className="pixel-btn pixel-btn-default px-2.5 py-1.5 text-xs"
              >
                <PixelIcon name="clock" size={14} />
                <span>履历</span>
              </button>
              <button
                type="button"
                data-testid="btn-open-codex"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenCodex();
                }}
                className="pixel-btn pixel-btn-default px-2.5 py-1.5 text-xs"
              >
                <PixelIcon name="book" size={14} />
                <span>图鉴</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="btn-next-year"
              onClick={onAdvanceYear}
              className={`pixel-btn px-4 py-2.5 text-sm ${
                examPending || npcEventPending || drawPending
                  ? 'pixel-btn-gold'
                  : 'pixel-btn-green'
              }`}
            >
              {examPending
                ? '去参加考试 ▶'
                : npcEventPending
                  ? '处理人际事件 ▶'
                  : drawPending
                    ? '今年需先开卡 ▶'
                    : '下一年 ▶'}
            </button>

            <AgeClockBadge
              age={state.age}
              nextDrawAge={state.nextDrawAge}
              freePackOpenedThisYear={Boolean(state.drawSession?.freePackOpened)}
            />
          </div>
        </header>

        {/* 主体两栏布局（桌面端严格填满整窗高度，消除底部空旷留白） */}
        <main className="grid flex-1 grid-cols-1 gap-3 p-3 md:min-h-0 md:grid-cols-12 md:overflow-hidden">
          {/* 左侧栏：像素气泡 + 自适应满高 Phaser 4 小家舞台 + 待办/任务 + 底部四维 & 精力条 */}
          <section className="flex flex-col gap-2.5 md:col-span-5 md:min-h-0">
            {/* 像素对话气泡 */}
            <div
              data-testid="speech-bubble"
              className="pixel-card relative flex shrink-0 items-start gap-2 px-3 py-2 text-xs leading-relaxed text-[#24293d]"
            >
              <PixelIcon name="bubble_spark" size={16} className="mt-0.5" />
              <span className="flex-1">{state.bubbleText}</span>
              {/* 像素气泡下尖角 */}
              <span className="pointer-events-none absolute -bottom-2 left-8 h-2.5 w-2.5 rotate-45 border-r-2 border-b-2 border-[#2a2a3a] bg-white" />
            </div>

            {/* Phaser 4 主角小家像素舞台（桌面端 flex-1 自适应撑满剩余高度） */}
            <div className="relative flex min-h-[220px] flex-1">
              <PhaserStageHost
                initialStage={state.stage}
                initialMood={getCharacterMoodState(state)}
                initialAge={state.age}
                renderStyle={renderStyle}
                appearanceSeed={playerSeed}
                genderStyle={genderStyle}
                isSick={state.isSick}
                homeRoomKey={homeRoomKey}
                className="h-56 md:h-full"
              />
              {/* 左上像素状态徽章 */}
              <div className="pointer-events-none absolute top-2 left-2 flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 border-2 border-[#2a2a3a] bg-[#f4f6fc]/95 px-2 py-0.5 text-[10px] font-bold text-[#24293d]">
                  <PixelIcon name="home" size={12} />
                  {homeRoomLabel}
                </span>
                {state.isSick && (
                  <span className="inline-flex items-center gap-1 border-2 border-[#2a2a3a] bg-[#da424e] px-2 py-0.5 text-[10px] font-bold text-white">
                    <PixelIcon name="bubble_sweat" size={12} />
                    生病中(精力-15)
                  </span>
                )}
                {shieldCount > 0 && (
                  <span className="inline-flex items-center gap-1 border-2 border-[#2a2a3a] bg-[#fef5d4] px-2 py-0.5 text-[10px] font-bold text-[#7a4510]">
                    <PixelIcon name="shield" size={12} />
                    免死×{shieldCount}
                  </span>
                )}
                {state.modifiers.luckyDiceActive && (
                  <span className="inline-flex items-center gap-1 border-2 border-[#2a2a3a] bg-[#f0e8fd] px-2 py-0.5 text-[10px] font-bold text-[#4e2d8a]">
                    <PixelIcon name="dice" size={12} />
                    幸运骰子
                  </span>
                )}
              </div>
              <div className="pointer-events-none absolute right-2 bottom-2 border border-[#2a2a3a] bg-[#242c42]/85 px-1.5 py-0.5 text-[10px] text-[#dce5f5]">
                点小人互动
              </div>
            </div>

            {/* 待办重要事项横幅 */}
            {examPending && state.education.pendingExam && (
              <button
                type="button"
                data-testid="banner-pending-exam"
                onClick={onOpenExamModal}
                className="pixel-btn pixel-btn-primary w-full justify-between px-3 py-2 text-left text-xs"
              >
                <span className="flex items-center gap-1.5">
                  <PixelIcon name="book" size={16} />
                  待考：{state.education.pendingExam.title}
                </span>
                <span className="border border-[#2a2a3a] bg-[#fef5d4] px-1.5 py-0.5 text-[10px] text-[#2a2216]">
                  进考场 ▶
                </span>
              </button>
            )}
            {npcEventPending && state.pendingNpcEvent && (
              <button
                type="button"
                data-testid="banner-pending-npc-event"
                onClick={onOpenNpcEventModal}
                className="pixel-btn pixel-btn-gold w-full justify-between px-3 py-2 text-left text-xs"
              >
                <span className="flex items-center gap-1.5">
                  <PixelIcon name="bubble_mail" size={16} />
                  待处理：{state.pendingNpcEvent.title}
                </span>
                <span className="border border-[#2a2a3a] bg-white px-1.5 py-0.5 text-[10px] text-[#24293d]">
                  查看 ▶
                </span>
              </button>
            )}

            {/* 限时任务像素便签 */}
            {state.quests.length > 0 && (
              <div className="shrink-0 space-y-1.5">
                {state.quests.map((q) => (
                  <div
                    key={q.id}
                    data-testid={`quest-note-${q.id}`}
                    className="border-2 border-[#2a2a3a] bg-[#fef9e2] px-2.5 py-2 text-xs shadow-[inset_2px_2px_0_#ffffff,2px_2px_0_rgba(42,42,58,0.2)]"
                  >
                    <div className="flex items-center justify-between gap-2 font-bold text-[#7a4510]">
                      <span className="flex items-center gap-1">
                        <PixelIcon name="bubble_alert" size={16} />
                        限时任务：{q.title}
                      </span>
                      <span className="border border-[#2a2a3a] bg-[#ecac30] px-1.5 py-0.5 text-[10px] text-[#2a2216]">
                        剩 {q.remainingYears} 年
                      </span>
                    </div>
                    <div className="mt-0.5 text-[#3a4258]">{q.description}</div>
                    <div className="mt-0.5 text-[11px] text-[#66708a]">
                      奖励：{q.rewardText} ｜ 失败：{q.penaltyText}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* 四维像素进度条 + 精力条（紧贴左下底边，对齐图 2） */}
            <div className="pixel-panel shrink-0 space-y-2 p-3">
              <PixelStatBar
                icon="heart"
                label="健康"
                value={state.stats.health}
                fillColor="#da424e"
                hiColor="#fc98a2"
                darkColor="#882434"
                labelColor="text-[#9e2534]"
              />
              <PixelStatBar
                icon="mood"
                label="心情"
                value={state.stats.mood}
                fillColor="#ec9030"
                hiColor="#fdd28c"
                darkColor="#a45418"
                labelColor="text-[#a45418]"
              />
              <PixelStatBar
                icon="brain"
                label="智力"
                value={state.stats.intellect}
                fillColor="#52b25e"
                hiColor="#a6e892"
                darkColor="#2e764e"
                labelColor="text-[#266942]"
              />
              <PixelStatBar
                icon="charm"
                label="魅力"
                value={state.stats.charm}
                fillColor="#4488e0"
                hiColor="#92d4fa"
                darkColor="#2e56a8"
                labelColor="text-[#235096]"
              />
              <div className="border-t-2 border-[#c2cde0] pt-2">
                <PixelStatBar
                  icon="energy"
                  label="精力"
                  value={state.energy}
                  max={state.maxEnergy}
                  fillColor="#ecac30"
                  hiColor="#feea84"
                  darkColor="#a46222"
                  labelColor="text-[#8a4f10]"
                />
              </div>
            </div>
          </section>

          {/* 右侧栏：2 × 4 像素网格（桌面端 grid-rows-4 等高铺满全栏，与左侧完全齐平） */}
          <section className="grid grid-cols-2 gap-3 md:col-span-7 md:h-full md:grid-rows-4">
            {moduleCards.map((card) => {
              const meta = MODULE_META[card.id];
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`module-btn-${card.id}`}
                  onClick={() => {
                    soundEngine.playClick();
                    onOpenModule(card.id);
                  }}
                  className={`pixel-btn group flex min-h-28 flex-col items-stretch justify-between p-3.5 text-left md:h-full md:min-h-0 ${
                    card.highlight
                      ? 'bg-[#fde4e8] text-[#7c1d28] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d88c96,3px_3px_0_#882434]'
                      : card.locked
                        ? 'bg-[#d8e0ee] text-[#6a7490] shadow-[inset_2px_2px_0_#edf1f8,inset_-2px_-2px_0_#aeb9cf,2px_2px_0_#2a2a3a]'
                        : 'pixel-btn-default'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center border-2 border-[#2a2a3a] ${
                        card.locked ? 'bg-[#cbd4e6]' : meta.accentBg
                      }`}
                    >
                      <PixelIcon name={card.locked ? 'lock' : meta.icon} size={16} />
                    </span>
                    <span className="border border-[#2a2a3a] bg-[#dce5f5] px-2 py-0.5 text-[11px] font-bold text-[#3a4562] group-hover:bg-[#4488e0] group-hover:text-white">
                      进入 ▶
                    </span>
                  </div>
                  <div className="w-full pt-2">
                    <div className="text-base font-bold text-[#24293d]">{card.title}</div>
                    <div
                      className={`mt-0.5 truncate text-xs font-normal ${
                        card.highlight ? 'font-bold text-[#b82838]' : 'text-[#5a6584]'
                      }`}
                    >
                      {card.badge}
                    </div>
                  </div>
                </button>
              );
            })}

            {/* 右下角第 8 格：草图 2 标志性「开卡」像素卡包大按钮 */}
            <button
              type="button"
              data-testid="btn-open-pack-main"
              onClick={() => {
                soundEngine.playClick();
                onOpenDrawModal();
              }}
              className={`pixel-btn relative flex min-h-28 flex-col items-stretch justify-between overflow-hidden p-3.5 text-left md:h-full md:min-h-0 ${
                drawPending
                  ? 'pixel-btn-gold'
                  : 'bg-[#dde4f2] text-[#4c5674] shadow-[inset_2px_2px_0_#f4f7fc,inset_-2px_-2px_0_#a3afc7,2px_2px_0_#2a2a3a] hover:bg-[#e8eef8]'
              }`}
            >
              <div className="flex w-full items-start justify-between">
                <img
                  src={
                    state.drawSession?.isBirthPack
                      ? './assets/pixel/packs/pack_birth.png'
                      : './assets/pixel/packs/pack_basic.png'
                  }
                  alt="命运卡包"
                  className={`game-sprite pixelated h-[40px] w-[32px] shrink-0 ${
                    drawPending ? 'animate-pixel-bob' : 'opacity-80'
                  }`}
                />
                {drawPending && (
                  <span className="border-2 border-[#2a2a3a] bg-[#da424e] px-2 py-0.5 text-[10px] font-bold text-white animate-pixel-blink">
                    可开包!
                  </span>
                )}
              </div>
              <div className="w-full pt-1">
                <div className="text-lg font-bold text-[#24293d]">开卡</div>
                <div
                  className={`mt-0.5 text-[11px] font-normal ${
                    drawPending ? 'font-bold text-[#5c3208]' : 'text-[#5a6584]'
                  }`}
                >
                  {drawPending
                    ? state.drawSession?.isBirthPack
                      ? '开启 0 岁初生命运包'
                      : state.drawSession?.freePackOpened
                        ? '可加购付费包或掷骰子'
                        : '免费包 + 3 随机付费包已就绪'
                    : yearsUntilDraw === 0
                      ? '今年已抽完，请点下一年'
                      : `距离下次开卡还有 ${yearsUntilDraw} 年`}
                </div>
              </div>
            </button>
          </section>
        </main>
      </div>
    </div>
  );
}
