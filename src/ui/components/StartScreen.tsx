import { useState } from 'react';
import { generateRandomPlayerName } from '../../game/data/names';
import { soundEngine } from '../../game/audio/soundEngine';
import type { CodexData, GameState, GenderStyle } from '../../game/core/types';
import {
  generateCharacterDNA,
  resolvePlayerSeed,
} from '../../game/pixel/characterDNA';
import { formatMoney } from '../uiHelpers';
import { PixelIcon } from '../pixel/PixelIcon';
import {
  PixelCharacterSprite,
  PixelModalShell,
  PixelPortrait,
} from '../pixel/PixelComponents';

interface StartScreenProps {
  savedRun: GameState | null;
  codex: CodexData;
  totalCardCount: number;
  onStartNewRun: (
    playerName: string,
    appearance?: { appearanceSeed: number; genderStyle: GenderStyle },
  ) => void;
  onContinueRun: () => void;
  onOpenCodex: () => void;
  onOpenDatabase: () => void;
  onOpenSettings: () => void;
}

const ARCH_TITLE = [
  { char: '命', offset: 'translate-y-3 -rotate-6' },
  { char: '运', offset: '-translate-y-1 -rotate-2' },
  { char: '卡', offset: '-translate-y-1 rotate-2' },
  { char: '包', offset: 'translate-y-3 rotate-6' },
];

const SHOWCASE_PACKS = [
  './assets/pixel/packs/pack_birth.png',
  './assets/pixel/packs/pack_wealth_legendary.png',
  './assets/pixel/packs/pack_encounter_epic.png',
  './assets/pixel/packs/pack_miracle_legendary.png',
];

function randomAppearanceSeed(): number {
  return Math.floor(Math.random() * 899999) + 100000;
}

export function StartScreen({
  savedRun,
  codex,
  totalCardCount,
  onStartNewRun,
  onContinueRun,
  onOpenCodex,
  onOpenDatabase,
  onOpenSettings,
}: StartScreenProps) {
  const [showNameModal, setShowNameModal] = useState(false);
  const [nameInput, setNameInput] = useState(() => generateRandomPlayerName());
  const [appearanceSeed, setAppearanceSeed] = useState<number>(() => randomAppearanceSeed());
  const [genderStyle, setGenderStyle] = useState<GenderStyle>('auto');
  const [previewStage, setPreviewStage] = useState<'child' | 'youth' | 'adult' | 'elder'>('adult');

  const handleOpenNewModal = () => {
    soundEngine.playClick();
    setNameInput(generateRandomPlayerName());
    setAppearanceSeed(randomAppearanceSeed());
    setGenderStyle('auto');
    setPreviewStage('adult');
    setShowNameModal(true);
  };

  const handleConfirmNew = (e: React.FormEvent) => {
    e.preventDefault();
    soundEngine.playSuccess();
    setShowNameModal(false);
    onStartNewRun(nameInput.trim() || generateRandomPlayerName(), {
      appearanceSeed,
      genderStyle,
    });
  };

  const hasResumableSave = Boolean(savedRun && !savedRun.isGameOver);
  const previewDna = generateCharacterDNA(appearanceSeed, genderStyle);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-8">
      {/* 角落漂浮像素卡包点缀 */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden opacity-25">
        <img
          src={SHOWCASE_PACKS[0]}
          alt=""
          className="pixelated animate-pixel-bob absolute top-10 left-[8%] h-20 w-16"
        />
        <img
          src={SHOWCASE_PACKS[1]}
          alt=""
          className="pixelated animate-pixel-bob absolute top-16 right-[10%] h-20 w-16"
          style={{ animationDelay: '0.3s' }}
        />
        <img
          src={SHOWCASE_PACKS[2]}
          alt=""
          className="pixelated animate-pixel-bob absolute bottom-12 left-[12%] h-20 w-16"
          style={{ animationDelay: '0.6s' }}
        />
        <img
          src={SHOWCASE_PACKS[3]}
          alt=""
          className="pixelated animate-pixel-bob absolute bottom-14 right-[12%] h-20 w-16"
          style={{ animationDelay: '0.9s' }}
        />
      </div>

      {/* 主像素窗体 */}
      <div className="pixel-window relative z-10 w-full max-w-md overflow-hidden">
        <div className="pixel-titlebar flex items-center justify-between px-3 py-1.5 text-xs">
          <span className="flex items-center gap-1.5 font-bold">
            <PixelIcon name="pack" size={16} />
            FATE CARD PACK · 像素人生模拟器
          </span>
          <span className="text-[11px] text-[#cfd8ee]">16×16 PIXEL ED.</span>
        </div>

        <div className="flex flex-col items-center px-5 pt-7 pb-6">
          {/* 草图 1 经典弧形排布像素牌匾大标题 */}
          <div className="mb-6 flex items-center justify-center gap-3 sm:gap-4 select-none">
            {ARCH_TITLE.map((item) => (
              <span
                key={item.char}
                className={`inline-flex h-16 w-16 sm:h-[72px] sm:w-[72px] items-center justify-center border-2 border-[#2a2a3a] bg-[#fef5d4] text-4xl font-bold text-[#2a2a3a] shadow-[inset_3px_3px_0_#ffffff,inset_-3px_-3px_0_#d8a53c,4px_4px_0_#2a2a3a] ${item.offset}`}
              >
                {item.char}
              </span>
            ))}
          </div>

          <div className="pixel-inset mb-6 w-full px-3 py-2 text-center text-xs text-[#3b4562]">
            撕开卡包决定命运 · 掷骰子定抽卡间隔 · 攒钱冲刺传奇卡包
          </div>

          {/* 中央像素主按钮栈 */}
          <div className="flex w-full max-w-xs flex-col gap-2.5">
            {hasResumableSave && savedRun && (
              <button
                type="button"
                data-testid="btn-continue-game"
                onClick={() => {
                  soundEngine.playClick();
                  onContinueRun();
                }}
                className="pixel-btn pixel-btn-green w-full justify-start px-3.5 py-2.5 text-left"
              >
                <PixelPortrait
                  seed={resolvePlayerSeed(savedRun.playerName, savedRun.appearanceSeed)}
                  genderStyle={savedRun.genderStyle ?? 'auto'}
                  stage={savedRun.stage}
                  isSick={savedRun.isSick}
                  size={40}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-base font-bold text-white">继续人生</div>
                  <div className="truncate text-[11px] text-[#e6fbe9]">
                    {savedRun.playerName} · {savedRun.age} 岁 · {formatMoney(savedRun.money)}
                  </div>
                </div>
              </button>
            )}

            <button
              type="button"
              data-testid="btn-start-new"
              onClick={handleOpenNewModal}
              className="pixel-btn pixel-btn-gold w-full px-5 py-3 text-base"
            >
              <PixelIcon name="pack" size={20} />
              <span>开始新人生</span>
            </button>

            <button
              type="button"
              data-testid="btn-open-codex-start"
              onClick={() => {
                soundEngine.playClick();
                onOpenCodex();
              }}
              className="pixel-btn pixel-btn-default w-full justify-between px-4 py-2.5 text-sm"
            >
              <span className="flex items-center gap-2">
                <PixelIcon name="book" size={18} />
                <span>卡牌图鉴</span>
              </span>
              <span className="border-2 border-[#2a2a3a] bg-[#fef5d4] px-2 py-0.5 text-xs font-bold text-[#8c4f14]">
                {codex.unlockedCardIds.length} / {totalCardCount}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="btn-open-database-start"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenDatabase();
                }}
                className="pixel-btn pixel-btn-default px-3 py-2.5 text-xs"
              >
                <PixelIcon name="monitor" size={16} />
                <span>数据总表</span>
              </button>
              <button
                type="button"
                data-testid="btn-open-settings-start"
                onClick={() => {
                  soundEngine.playClick();
                  onOpenSettings();
                }}
                className="pixel-btn pixel-btn-default px-3 py-2.5 text-xs"
              >
                <PixelIcon name="gear" size={16} />
                <span>设定</span>
              </button>
            </div>
          </div>

          {/* 底部永久档案栏 */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2 border-t-2 border-[#b4bfd6] pt-3 text-[11px] text-[#5a6584]">
            <span>自动存档已开启</span>
            <span>|</span>
            <span>累计局数：{codex.totalRuns}</span>
            {codex.bestAge > 0 && (
              <>
                <span>|</span>
                <span>最高寿命：{codex.bestAge} 岁</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 开局起名 & 程序化随机小人预览弹窗 */}
      {showNameModal && (
        <PixelModalShell
          title="开启新人生 · 定制像素形象"
          subtitle="系统将按随机 DNA 让同一位主角从 0 岁自然长大至银发老年"
          icon="people"
          maxWidthClass="max-w-md"
          onClose={() => setShowNameModal(false)}
        >
          <form onSubmit={handleConfirmNew} className="space-y-4">
            {/* 程序化小人实时预览区 */}
            <div className="pixel-panel flex items-center gap-4 p-3">
              <div className="relative flex flex-col items-center gap-1.5">
                <div
                  className="pixel-inset flex h-28 w-24 items-end justify-center overflow-hidden bg-cover bg-center pb-2"
                  style={{ backgroundImage: 'url(./assets/pixel/rooms/room_home.png)' }}
                >
                  <PixelCharacterSprite
                    dna={previewDna}
                    stage={previewStage}
                    scale={3}
                  />
                </div>
                <div className="flex gap-1">
                  {(
                    [
                      { id: 'child', label: '童' },
                      { id: 'youth', label: '青' },
                      { id: 'adult', label: '成' },
                      { id: 'elder', label: '老' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setPreviewStage(st.id);
                      }}
                      className={`border-2 border-[#2a2a3a] px-1.5 py-0.5 text-[10px] font-bold ${
                        previewStage === st.id
                          ? 'bg-[#4488e0] text-white'
                          : 'bg-[#eef2f9] text-[#3a4258]'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-1 flex-col gap-2">
                <div className="flex items-center gap-2.5">
                  <PixelPortrait dna={previewDna} stage={previewStage} size={48} />
                  <div className="text-xs">
                    <div className="font-bold text-[#24293d]">程序化随机立绘</div>
                    <div className="text-[11px] text-[#5a6584]">
                      DNA #{appearanceSeed}
                    </div>
                  </div>
                </div>

                {/* 风格倾向 */}
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'auto', label: '随机' },
                      { id: 'masc', label: '偏男' },
                      { id: 'fem', label: '偏女' },
                    ] as const
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setGenderStyle(g.id);
                      }}
                      className={`pixel-btn px-2 py-1 text-[11px] ${
                        genderStyle === g.id ? 'pixel-btn-primary' : 'pixel-btn-default'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  data-testid="btn-reroll-avatar"
                  onClick={() => {
                    soundEngine.playClick();
                    setAppearanceSeed(randomAppearanceSeed());
                  }}
                  className="pixel-btn pixel-btn-default w-full px-3 py-1.5 text-xs"
                >
                  <PixelIcon name="dice" size={16} />
                  <span>随机换个长相</span>
                </button>
              </div>
            </div>

            {/* 姓名输入 */}
            <div>
              <label className="mb-1 block text-xs font-bold text-[#24293d]">
                角色姓名
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  data-testid="input-player-name"
                  maxLength={12}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="输入角色姓名"
                  autoFocus
                  className="pixel-input flex-1 px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    setNameInput(generateRandomPlayerName());
                  }}
                  className="pixel-btn pixel-btn-default px-3 py-2 text-xs"
                >
                  <PixelIcon name="dice" size={16} />
                  <span>随机名</span>
                </button>
              </div>
              {hasResumableSave && (
                <p className="mt-1.5 text-[11px] text-[#a45218]">
                  提示：开新局将覆盖当前未完成的本地进度，永久图鉴不受影响。
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowNameModal(false)}
                className="pixel-btn pixel-btn-default px-4 py-2 text-xs"
              >
                取消
              </button>
              <button
                type="submit"
                data-testid="btn-confirm-start"
                className="pixel-btn pixel-btn-gold px-5 py-2 text-xs"
              >
                <PixelIcon name="pack" size={16} />
                <span>降生并抽 0 岁初生包！</span>
              </button>
            </div>
          </form>
        </PixelModalShell>
      )}
    </div>
  );
}
