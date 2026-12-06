import { useEffect, useState } from 'react';
import { BASIC_FREE_PACK, PACK_BY_ID } from '../../game/data/packs';
import { soundEngine } from '../../game/audio/soundEngine';
import {
  CARD_BACK_URL,
  getPackSpriteUrl,
} from '../../game/assets/manifest';
import { gameEventBus, type PackShowTier } from '../../game/bridge/eventBus';
import type {
  AnimationSpeed,
  DrawnCardOutcome,
  GameState,
  RenderStyle,
} from '../../game/core/types';
import { PhaserDrawShowHost } from '../PhaserDrawShowHost';
import { formatExactMoney, RARITY_STYLE } from '../uiHelpers';
import { PixelIcon } from '../pixel/PixelIcon';
import { PixelModalShell } from '../pixel/PixelComponents';

interface DrawPackModalProps {
  state: GameState;
  animSpeed: AnimationSpeed;
  renderStyle: RenderStyle;
  latestOutcomes: {
    packId: string;
    packName: string;
    outcomes: DrawnCardOutcome[];
  } | null;
  lastDiceUsedLucky: boolean;
  onOpenPack: (packId: string) => void;
  onRollDice: () => void;
  onDismissOutcomes: () => void;
  onClose: () => void;
}

const BIRTH_SLOT_LABEL: Record<string, string> = {
  constitution: '第1张 · 体质',
  origin: '第2张 · 身世',
  supplement: '第3张 · 补充',
};

const CARD_TYPE_LABEL: Record<string, string> = {
  event: '事件卡',
  item: '物品卡',
  encounter: '邂逅卡',
  death: '死亡卡',
  birth: '初生卡',
};

function resolvePackShowTier(packId: string): PackShowTier {
  if (packId === 'pack_birth') return 'birth';
  if (packId === BASIC_FREE_PACK.id) return 'free';
  return PACK_BY_ID[packId]?.tier ?? 'rare';
}

export function DrawPackModal({
  state,
  animSpeed,
  renderStyle,
  latestOutcomes,
  lastDiceUsedLucky,
  onOpenPack,
  onRollDice,
  onDismissOutcomes,
  onClose,
}: DrawPackModalProps) {
  const session = state.drawSession;
  const [revealedCount, setRevealedCount] = useState(0);
  const [diceSettled, setDiceSettled] = useState(false);

  useEffect(() => {
    if (!latestOutcomes) {
      setRevealedCount(0);
      return;
    }

    const tearDelayMs = animSpeed === 'fast' ? 160 : 480;
    const stepMs = animSpeed === 'fast' ? 150 : 480;
    setRevealedCount(0);

    gameEventBus.emit('drawStage:playPackTear', {
      packId: latestOutcomes.packId,
      packName: latestOutcomes.packName,
      tier: resolvePackShowTier(latestOutcomes.packId),
      animSpeed,
    });

    const timers: number[] = [];
    latestOutcomes.outcomes.forEach((outcome, idx) => {
      const id = window.setTimeout(() => {
        setRevealedCount(idx + 1);
        gameEventBus.emit('drawStage:playCardReveal', {
          rarity: outcome.rarity,
          cardName: outcome.cardName,
          isDeath: outcome.isDeathCard,
          shieldTriggered: Boolean(outcome.shieldTriggered),
          shieldName: outcome.shieldTriggered?.shieldName,
          animSpeed,
        });
        if (outcome.triggeredDeath) {
          soundEngine.playDeath();
        } else if (outcome.shieldTriggered) {
          soundEngine.playShieldSave();
        } else {
          soundEngine.playCardFlip(outcome.rarity);
        }
      }, tearDelayMs + stepMs * idx);
      timers.push(id);
    });

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [latestOutcomes, animSpeed]);

  useEffect(() => {
    if (!session?.diceRolled || session.diceResult === null) {
      setDiceSettled(false);
      return;
    }

    setDiceSettled(false);
    const finalVal = session.diceResult;

    const offSettled = gameEventBus.on('drawStage:diceSettled', () => {
      setDiceSettled(true);
    });

    const emitTimer = window.setTimeout(() => {
      gameEventBus.emit('drawStage:playDiceRoll', {
        finalValue: finalVal,
        usedLuckyDice: lastDiceUsedLucky,
        animSpeed,
      });
    }, 30);

    const fallbackMs = animSpeed === 'fast' ? 850 : 1500;
    const fallbackTimer = window.setTimeout(() => {
      setDiceSettled(true);
    }, fallbackMs);

    return () => {
      offSettled();
      window.clearTimeout(emitTimer);
      window.clearTimeout(fallbackTimer);
    };
  }, [session?.diceRolled, session?.diceResult, lastDiceUsedLucky, animSpeed]);

  if (!session) {
    return (
      <PixelModalShell
        title="命运卡包 · 尚未到开卡年份"
        icon="pack"
        maxWidthClass="max-w-md"
        onClose={onClose}
      >
        <div className="flex flex-col items-center py-4 text-center">
          <img
            src={getPackSpriteUrl('pack_basic')}
            alt="命运卡包"
            className="game-sprite pixelated h-20 w-16"
          />
          <p className="mt-3 text-xs leading-relaxed text-[#3a4258]">
            当前 {state.age} 岁，距离下一次开启命运卡包（{state.nextDrawAge} 岁）还有{' '}
            <strong className="text-[#9a5514]">
              {Math.max(0, state.nextDrawAge - state.age)} 年
            </strong>
            。趁现在多攒钱、刷属性，届时就能豪冲高档主题包！
          </p>
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn pixel-btn-gold mt-5 px-5 py-2 text-xs"
          >
            先去经营人生
          </button>
        </div>
      </PixelModalShell>
    );
  }

  const allRevealed = latestOutcomes
    ? revealedCount >= latestOutcomes.outcomes.length
    : true;

  return (
    <PixelModalShell
      testId="draw-pack-modal"
      title={
        session.isBirthPack
          ? '0 岁初生命运包'
          : `${state.age} 岁 · 命运开卡年`
      }
      subtitle={
        session.isBirthPack
          ? '独立卡池（0 死亡卡）：固定开出 1 体质 + 1 身世 + 1 补充，随后掷骰子决定间隔。'
          : '每包 3 张卡全部翻开并强制生效；可先回去筹钱再来加购付费主题包！'
      }
      icon="pack"
      maxWidthClass="max-w-3xl"
      headerRight={
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 border-2 border-[#2a2a3a] bg-[#fef5d4] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[#8c4f14]">
            <PixelIcon name="coin" size={14} />
            {formatExactMoney(state.money)}
          </span>
          {!session.isBirthPack && !latestOutcomes && (
            <button
              type="button"
              data-testid="btn-close-draw-modal"
              onClick={onClose}
              className="pixel-btn pixel-btn-default px-2.5 py-1 text-[11px]"
            >
              {session.diceRolled ? '返回主界面' : '先去筹钱'}
            </button>
          )}
        </div>
      }
    >
      {/* Phaser 4 像素牌桌演出舞台 */}
      <div className="pixel-inset overflow-hidden">
        <PhaserDrawShowHost renderStyle={renderStyle} className="h-36 sm:h-40" />
      </div>

      {/* 场景 A：翻开 3 张卡 */}
      {latestOutcomes ? (
        <div className="mt-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-[#24293d]">
              已撕开「{latestOutcomes.packName}」—— 全部卡牌强制生效：
            </div>
            {!allRevealed && (
              <button
                type="button"
                data-testid="btn-skip-reveal"
                onClick={() => setRevealedCount(latestOutcomes.outcomes.length)}
                className="pixel-btn pixel-btn-default px-2.5 py-1 text-[11px]"
              >
                跳过翻面动画
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {latestOutcomes.outcomes.map((card, idx) => {
              const flipped = idx < revealedCount;
              const style = RARITY_STYLE[card.rarity];
              const isDeathStyle = card.isDeathCard;

              if (!flipped) {
                return (
                  <div
                    key={`${card.cardId}-${idx}`}
                    className="pixel-panel flex min-h-52 flex-col items-center justify-center p-4 text-center"
                  >
                    <img
                      src={CARD_BACK_URL}
                      alt="卡背"
                      className="game-sprite pixelated animate-pixel-bob h-[128px] w-[96px]"
                    />
                    <span className="mt-2 text-xs text-[#5a6584]">
                      正在翻开第 {idx + 1} 张...
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={`${card.cardId}-${idx}`}
                  data-testid={`drawn-card-${idx}`}
                  className={`animate-card-flip flex min-h-52 flex-col justify-between border-2 p-3.5 shadow-[inset_2px_2px_0_rgba(255,255,255,0.85),3px_3px_0_#2a2a3a] ${
                    isDeathStyle
                      ? 'border-[#882434] bg-[#421822] text-[#fde4e8]'
                      : `${style.border} ${style.cardBg} text-[#24293d]`
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className={`border px-1.5 py-0.5 text-[10px] font-bold ${style.badge}`}>
                        {card.rarity}
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          isDeathStyle ? 'text-[#fc98a2]' : 'text-[#5a6584]'
                        }`}
                      >
                        {card.birthSlot
                          ? BIRTH_SLOT_LABEL[card.birthSlot]
                          : CARD_TYPE_LABEL[card.cardType]}
                      </span>
                    </div>

                    <div className="mt-2 flex items-center gap-1.5">
                      {isDeathStyle && <PixelIcon name="bubble_skull" size={16} />}
                      <h3
                        className={`text-sm font-bold ${
                          isDeathStyle ? 'text-white' : 'text-[#24293d]'
                        }`}
                      >
                        {card.cardName}
                      </h3>
                      {card.isNewCodex && (
                        <span className="border border-[#2a2a3a] bg-[#52b25e] px-1 py-0.5 text-[9px] font-bold text-white">
                          NEW
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-2 text-xs leading-relaxed ${
                        isDeathStyle ? 'text-[#f8cfd4]' : 'text-[#4c5674]'
                      }`}
                    >
                      “{card.flavor}”
                    </p>
                  </div>

                  <div
                    className={`mt-3 space-y-1.5 border-t-2 pt-2 ${
                      isDeathStyle ? 'border-[#882434]' : 'border-[#cbd4e6]'
                    }`}
                  >
                    {card.shieldTriggered && (
                      <div className="flex items-center gap-1.5 border border-[#2e764e] bg-[#e2f6e6] px-2 py-1 text-[11px] font-bold text-[#246840]">
                        <PixelIcon name="shield" size={14} />
                        <span>{card.shieldTriggered.effectText}</span>
                      </div>
                    )}
                    <div
                      className={`text-xs font-bold ${
                        card.triggeredDeath
                          ? 'text-[#fc98a2]'
                          : isDeathStyle
                            ? 'text-[#feea84]'
                            : 'text-[#9a5514]'
                      }`}
                    >
                      {card.summary}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {allRevealed && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                data-testid="btn-confirm-drawn-cards"
                onClick={() => {
                  soundEngine.playClick();
                  onDismissOutcomes();
                }}
                className="pixel-btn pixel-btn-gold px-6 py-2.5 text-sm"
              >
                {state.isGameOver ? '查看人生结算单 ▶' : '收下命运结果'}
              </button>
            </div>
          )}
        </div>
      ) : session.diceRolled && session.diceResult !== null ? (
        /* 场景 B：已掷骰子 */
        <div className="mt-4 flex flex-col items-center text-center">
          <div
            data-testid="dice-result-box"
            className={`inline-flex items-center gap-2 border-2 border-[#2a2a3a] px-5 py-2 text-base font-bold ${
              diceSettled
                ? 'bg-[#fef5d4] text-[#8c4f14]'
                : 'bg-[#dde4f2] text-[#4c5674]'
            }`}
          >
            <PixelIcon name="dice" size={20} />
            <span>
              {diceSettled ? `最终点数：${session.diceResult} 点` : '像素骰子滚动定格中...'}
            </span>
          </div>
          <p className="mt-2 text-xs text-[#3a4258]">
            距离下一次开启命运卡包间隔{' '}
            <strong className="text-[#9a5514]">{session.diceResult}</strong> 年，将在{' '}
            <strong className="text-[#204c92]">{state.nextDrawAge} 岁</strong> 开启！
          </p>
          <button
            type="button"
            data-testid="btn-finish-draw-session"
            onClick={() => {
              soundEngine.playClick();
              onClose();
            }}
            className="pixel-btn pixel-btn-green mt-4 px-6 py-2.5 text-sm"
          >
            回到主界面继续人生 ▶
          </button>
        </div>
      ) : (
        /* 场景 C：选择卡包开拆 & 掷骰子结束 */
        <div className="mt-4 space-y-3.5">
          {session.isBirthPack ? (
            <div className="pixel-card flex flex-col items-center p-5 text-center">
              <img
                src={getPackSpriteUrl('pack_birth')}
                alt="初生命运包"
                className="game-sprite pixelated animate-pixel-bob h-20 w-16"
              />
              <h3 className="mt-2 text-base font-bold text-[#24293d]">
                0 岁初生命运包已就绪
              </h3>
              <p className="mt-1 text-xs text-[#5a6584]">
                内含 1 张体质卡 + 1 张身世卡 + 1 张补充卡，免费必开！
              </p>
              {!session.freePackOpened ? (
                <button
                  type="button"
                  data-testid="btn-open-birth-pack"
                  onClick={() => {
                    soundEngine.playPackTear();
                    onOpenPack('pack_birth');
                  }}
                  className="pixel-btn pixel-btn-gold mt-4 px-6 py-2.5 text-sm"
                >
                  <PixelIcon name="pack" size={18} />
                  <span>撕开初生命运包！</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="btn-roll-dice"
                  onClick={() => {
                    soundEngine.playDiceRoll();
                    onRollDice();
                  }}
                  className="pixel-btn pixel-btn-primary mt-4 px-6 py-2.5 text-sm"
                >
                  <PixelIcon name="dice" size={18} />
                  <span>掷 6 面骰子决定下次开卡年龄</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* 1. 必抽免费基础包 */}
              <div className="pixel-card flex flex-wrap items-center justify-between gap-3 bg-[#f2fbf4] p-3.5">
                <div className="flex items-center gap-3">
                  <img
                    src={getPackSpriteUrl(BASIC_FREE_PACK.id)}
                    alt="基础命运包"
                    className="game-sprite pixelated h-[40px] w-[32px] shrink-0"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="border border-[#2e764e] bg-[#52b25e] px-1.5 py-0.5 text-[10px] font-bold text-white">
                        必抽免费
                      </span>
                      <span className="text-sm font-bold text-[#24293d]">
                        {BASIC_FREE_PACK.name}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#4c5674]">{BASIC_FREE_PACK.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="btn-open-free-pack"
                  disabled={session.freePackOpened}
                  onClick={() => {
                    soundEngine.playPackTear();
                    onOpenPack(BASIC_FREE_PACK.id);
                  }}
                  className={`pixel-btn px-5 py-2 text-xs ${
                    session.freePackOpened ? 'pixel-btn-default' : 'pixel-btn-green'
                  }`}
                >
                  {session.freePackOpened ? '已开启' : '免费撕包！'}
                </button>
              </div>

              {/* 2. 随机刷新的 3 种主题付费包 */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#24293d]">
                    本年限定付费主题包（可选加购 0~3 个）
                  </span>
                  <span className="text-[#5a6584]">每包限购 1 次</span>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {session.offers.map((offer) => {
                    const pack = PACK_BY_ID[offer.packId];
                    if (!pack) return null;
                    const canAfford = state.money >= pack.price;
                    const disabled = offer.purchased || !canAfford;

                    const tierBg =
                      pack.tier === 'legendary'
                        ? 'bg-[#fffbeb] border-[#d68c1c]'
                        : pack.tier === 'epic'
                          ? 'bg-[#f6f0ff] border-[#865cce]'
                          : 'bg-[#edf6ff] border-[#4488e0]';

                    return (
                      <div
                        key={pack.id}
                        data-testid={`paid-pack-${pack.id}`}
                        className={`flex flex-col justify-between border-2 p-3 shadow-[inset_2px_2px_0_#ffffff,3px_3px_0_rgba(42,42,58,0.2)] ${tierBg}`}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <img
                              src={getPackSpriteUrl(pack.id, pack.theme, pack.tier)}
                              alt={pack.name}
                              className="game-sprite pixelated h-[40px] w-[32px] shrink-0"
                            />
                            <span className="inline-flex items-center gap-1 border border-[#2a2a3a] bg-[#fef5d4] px-2 py-0.5 text-xs font-bold tabular-nums text-[#8c4f14]">
                              <PixelIcon name="coin" size={12} />
                              {formatExactMoney(pack.price)}
                            </span>
                          </div>
                          <div className="mt-2 text-xs font-bold text-[#24293d]">
                            {pack.name}
                          </div>
                          <p className="mt-1 text-[11px] leading-relaxed text-[#5a6584]">
                            {pack.description}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            soundEngine.playPackTear();
                            onOpenPack(pack.id);
                          }}
                          className={`pixel-btn mt-3 w-full py-1.5 text-xs ${
                            disabled ? 'pixel-btn-default' : 'pixel-btn-gold'
                          }`}
                        >
                          {offer.purchased
                            ? '已购买'
                            : !canAfford
                              ? '余额不足'
                              : '购买并撕包'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. 底部统一掷骰子按钮 */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#c2cde0] pt-3">
                <div className="text-xs text-[#4c5674]">
                  {session.freePackOpened
                    ? state.modifiers.luckyDiceActive
                      ? '幸运加权骰子生效中：本次掷骰子必出 1 点！'
                      : '加购完想买的包后，点击右侧掷骰子结束本年开卡。'
                    : '提示：请先开启上方免费的「基础命运包」，才可掷骰子结束本年开卡。'}
                </div>
                <button
                  type="button"
                  data-testid="btn-roll-dice"
                  disabled={!session.freePackOpened}
                  onClick={() => {
                    soundEngine.playDiceRoll();
                    onRollDice();
                  }}
                  className={`pixel-btn px-5 py-2 text-xs ${
                    session.freePackOpened ? 'pixel-btn-primary' : 'pixel-btn-default'
                  }`}
                >
                  <PixelIcon name="dice" size={16} />
                  <span>结束开卡并掷骰子</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </PixelModalShell>
  );
}
