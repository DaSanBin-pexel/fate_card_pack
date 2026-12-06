import { useState } from 'react';
import { ALL_CARDS, BIRTH_CARDS, DAILY_CARDS, DEATH_CARDS } from '../../game/data';
import type { BirthCardDef, CodexData, DailyCardDef } from '../../game/core/types';
import { CARD_BACK_URL } from '../../game/assets/manifest';
import { formatMoney, RARITY_STYLE } from '../uiHelpers';
import { PixelIcon } from '../pixel/PixelIcon';
import { PixelModalShell } from '../pixel/PixelComponents';

interface CodexModalProps {
  codex: CodexData;
  onClose: () => void;
}

type CodexFilter = 'all' | 'birth' | 'event' | 'item' | 'encounter' | 'death';

function isDailyCard(card: BirthCardDef | DailyCardDef): card is DailyCardDef {
  return 'type' in card;
}

export function CodexModal({ codex, onClose }: CodexModalProps) {
  const [filter, setFilter] = useState<CodexFilter>('all');
  const unlockedSet = new Set(codex.unlockedCardIds);

  const cards = ALL_CARDS.filter((card) => {
    if (filter === 'all') return true;
    if (filter === 'birth') return !isDailyCard(card);
    return isDailyCard(card) && card.type === filter;
  });

  const unlockedPct = Math.round((codex.unlockedCardIds.length / ALL_CARDS.length) * 100);

  return (
    <PixelModalShell
      testId="codex-modal"
      title="永久卡牌图鉴"
      subtitle={`收集进度 ${codex.unlockedCardIds.length}/${ALL_CARDS.length} (${unlockedPct}%) · 死亡收集 ${codex.unlockedDeathIds.length}/${DEATH_CARDS.length} · 最高寿命 ${codex.bestAge} 岁 · 最高资产 ${formatMoney(codex.richestNetWorth)}`}
      icon="book"
      maxWidthClass="max-w-4xl"
      onClose={onClose}
      closeTestId="btn-close-codex"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: `全部 (${ALL_CARDS.length})` },
              { id: 'birth', label: `0岁初生 (${BIRTH_CARDS.length})` },
              { id: 'event', label: `事件 (${DAILY_CARDS.filter((c) => c.type === 'event').length})` },
              { id: 'item', label: `物品 (${DAILY_CARDS.filter((c) => c.type === 'item').length})` },
              { id: 'encounter', label: `邂逅 (${DAILY_CARDS.filter((c) => c.type === 'encounter').length})` },
              { id: 'death', label: `死亡 (${DEATH_CARDS.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`pixel-btn px-2.5 py-1 text-xs ${
                filter === tab.id ? 'pixel-btn-gold' : 'pixel-btn-default'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="grid max-h-[60vh] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 md:grid-cols-3">
          {cards.map((card) => {
            const unlocked = unlockedSet.has(card.id);
            const style = RARITY_STYLE[card.rarity];
            const isDeath = isDailyCard(card) && card.type === 'death';

            return (
              <div
                key={card.id}
                className={`border-2 p-3 ${
                  unlocked
                    ? isDeath
                      ? 'border-[#882434] bg-[#421822] text-[#fde4e8]'
                      : `${style.border} ${style.cardBg} text-[#24293d]`
                    : 'border-[#98a4be] bg-[#dce3f0] text-[#6a7490]'
                }`}
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className={`border px-1.5 py-0.5 text-[10px] font-bold ${style.badge}`}>
                    {card.rarity}
                  </span>
                  <div className="flex items-center gap-1 text-[10px] opacity-80">
                    {isDailyCard(card) && (card.minAge !== undefined || card.maxAge !== undefined) && (
                      <span className="border border-current/30 px-1 py-0.5">
                        {card.minAge ?? 1}~{card.maxAge ?? 100}岁
                      </span>
                    )}
                    <span>{card.id}</span>
                  </div>
                </div>

                {unlocked ? (
                  <>
                    <div className="mt-1.5 flex items-center gap-1 text-xs font-bold">
                      {isDeath && <PixelIcon name="bubble_skull" size={14} />}
                      <span>{card.name}</span>
                    </div>
                    <p
                      className={`mt-1 text-[11px] leading-relaxed ${
                        isDeath ? 'text-[#f8cfd4]' : 'text-[#5a6584]'
                      }`}
                    >
                      {card.flavor}
                    </p>
                  </>
                ) : (
                  <div className="mt-2 flex items-center gap-2">
                    <img
                      src={CARD_BACK_URL}
                      alt=""
                      className="game-sprite pixelated h-10 w-8 opacity-65"
                    />
                    <div>
                      <div className="text-xs font-bold">？？？</div>
                      <p className="text-[11px]">尚未在命运卡包中抽到此卡</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </PixelModalShell>
  );
}
