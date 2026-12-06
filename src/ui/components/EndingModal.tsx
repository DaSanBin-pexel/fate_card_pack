import { LIFE_STAGE_META, type EndingSummary, type GenderStyle } from '../../game/core/types';
import { formatExactMoney, RARITY_STYLE } from '../uiHelpers';
import { PixelIcon } from '../pixel/PixelIcon';
import {
  PixelCharacterSprite,
  PixelModalShell,
} from '../pixel/PixelComponents';

interface EndingModalProps {
  playerName: string;
  appearanceSeed?: number;
  genderStyle?: GenderStyle;
  ending: EndingSummary;
  onOpenCodex: () => void;
  onPlayAgain: () => void;
  onBackToStart: () => void;
}

export function EndingModal({
  playerName,
  appearanceSeed,
  genderStyle = 'auto',
  ending,
  onOpenCodex,
  onPlayAgain,
  onBackToStart,
}: EndingModalProps) {
  const isVictory = ending.endingType === 'centenarian' || ending.endingType === 'old_age';

  return (
    <PixelModalShell
      testId="ending-modal"
      title={`人生结算纪念书 · ${playerName}`}
      subtitle={isVictory ? '功德圆满 · 寿终正寝' : '命运定格 · 尘埃落定'}
      icon={isVictory ? 'charm' : 'bubble_skull'}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        {/* 终局主角像素定格立绘 */}
        <div
          className={`pixel-card flex flex-col items-center p-4 text-center sm:flex-row sm:text-left ${
            isVictory ? 'bg-[#fffbeb]' : 'bg-[#fdeef0]'
          }`}
        >
          <div className="pixel-inset mr-0 mb-3 flex h-28 w-24 shrink-0 items-end justify-center bg-[#dce5f5] pb-2 sm:mr-4 sm:mb-0">
            <PixelCharacterSprite
              seed={appearanceSeed ?? playerName}
              genderStyle={genderStyle}
              stage={ending.finalStage}
              animated={isVictory}
              scale={3}
            />
          </div>
          <div className="flex-1">
            <span
              className={`inline-block border-2 border-[#2a2a3a] px-2 py-0.5 text-[11px] font-bold ${
                isVictory ? 'bg-[#ecac30] text-[#2a2216]' : 'bg-[#da424e] text-white'
              }`}
            >
              {isVictory ? '圆满谢幕' : '人生终章'}
            </span>
            <h2 className="mt-1.5 text-xl font-bold text-[#24293d]">{ending.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4c5674]">{ending.cause}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="pixel-panel p-3 text-center">
            <div className="text-[11px] text-[#5a6584]">存活年龄</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-[#9a5514]">
              {ending.finalAge} 岁
            </div>
            <div className="text-[10px] text-[#6a7490]">
              {LIFE_STAGE_META[ending.finalStage].label}
            </div>
          </div>

          <div className="pixel-panel p-3 text-center">
            <div className="text-[11px] text-[#5a6584]">最终总资产</div>
            <div className="mt-1 text-base font-bold tabular-nums text-[#246840]">
              {formatExactMoney(ending.finalNetWorth)}
            </div>
            <div className="text-[10px] text-[#6a7490]">
              现金 {formatExactMoney(ending.finalCash)}
            </div>
          </div>

          <div className="pixel-panel col-span-2 p-3 text-center sm:col-span-1">
            <div className="text-[11px] text-[#5a6584]">新点亮图鉴</div>
            <div className="mt-1 text-lg font-bold tabular-nums text-[#204c92]">
              +{ending.newCodexCount} 张
            </div>
            <div className="text-[10px] text-[#6a7490]">已永久保存</div>
          </div>
        </div>

        {/* 四维定格 */}
        <div className="pixel-panel grid grid-cols-4 gap-2 p-3 text-center text-xs">
          <div>
            <div className="inline-flex items-center gap-1 font-bold text-[#9e2534]">
              <PixelIcon name="heart" size={14} /> 健康
            </div>
            <div className="mt-0.5 text-base font-bold tabular-nums">{ending.finalStats.health}</div>
          </div>
          <div>
            <div className="inline-flex items-center gap-1 font-bold text-[#a45418]">
              <PixelIcon name="mood" size={14} /> 心情
            </div>
            <div className="mt-0.5 text-base font-bold tabular-nums">{ending.finalStats.mood}</div>
          </div>
          <div>
            <div className="inline-flex items-center gap-1 font-bold text-[#246840]">
              <PixelIcon name="brain" size={14} /> 智力
            </div>
            <div className="mt-0.5 text-base font-bold tabular-nums">{ending.finalStats.intellect}</div>
          </div>
          <div>
            <div className="inline-flex items-center gap-1 font-bold text-[#204c92]">
              <PixelIcon name="charm" size={14} /> 魅力
            </div>
            <div className="mt-0.5 text-base font-bold tabular-nums">{ending.finalStats.charm}</div>
          </div>
        </div>

        {/* 本局高光卡牌 */}
        {ending.highlightCards.length > 0 && (
          <div className="pixel-panel p-3">
            <div className="text-xs font-bold text-[#24293d]">本局高光卡牌（SR 及以上）</div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {ending.highlightCards.map((c) => (
                <span
                  key={c.cardId}
                  className={`border px-2 py-0.5 text-[11px] font-bold ${RARITY_STYLE[c.rarity].badge}`}
                >
                  [{c.rarity}] {c.name}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onOpenCodex}
            className="pixel-btn pixel-btn-default px-4 py-2 text-xs"
          >
            <PixelIcon name="book" size={16} />
            <span>查看图鉴</span>
          </button>
          <button
            type="button"
            onClick={onBackToStart}
            className="pixel-btn pixel-btn-default px-4 py-2 text-xs"
          >
            返回开始页
          </button>
          <button
            type="button"
            data-testid="btn-play-again"
            onClick={onPlayAgain}
            className="pixel-btn pixel-btn-gold px-5 py-2 text-xs"
          >
            <PixelIcon name="pack" size={16} />
            <span>再来一局！</span>
          </button>
        </div>
      </div>
    </PixelModalShell>
  );
}
