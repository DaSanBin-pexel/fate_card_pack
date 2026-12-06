import { useState } from 'react';
import { WEDDING_STYLES, WEDDING_VENUES } from '../../game/core/npcEngine';
import type { GameState, NpcInstance } from '../../game/core/types';
import { soundEngine } from '../../game/audio/soundEngine';
import {
  generateCharacterDNA,
  resolveNpcAppearance,
  resolvePlayerSeed,
} from '../../game/pixel/characterDNA';
import { formatExactMoney } from '../uiHelpers';
import { PixelIcon } from '../pixel/PixelIcon';
import {
  PixelCharacterSprite,
  PixelModalShell,
} from '../pixel/PixelComponents';

interface WeddingModalProps {
  state: GameState;
  partner: NpcInstance;
  onConfirmWedding: (npcId: string, styleId: string, venueId: string) => void;
  onClose: () => void;
}

export function WeddingModal({
  state,
  partner,
  onConfirmWedding,
  onClose,
}: WeddingModalProps) {
  const [styleId, setStyleId] = useState<string>(WEDDING_STYLES[1].id);
  const [venueId, setVenueId] = useState<string>(WEDDING_VENUES[0].id);

  const selectedStyle = WEDDING_STYLES.find((s) => s.id === styleId) ?? WEDDING_STYLES[0];
  const selectedVenue = WEDDING_VENUES.find((v) => v.id === venueId) ?? WEDDING_VENUES[0];
  const totalCost = selectedStyle.cost + selectedVenue.cost;
  const canAfford = state.money >= totalCost;
  const hasEnergy = state.energy >= 25;

  const playerDna = generateCharacterDNA(
    resolvePlayerSeed(state.playerName, state.appearanceSeed),
    state.genderStyle ?? 'auto',
  );
  const partnerApp = resolveNpcAppearance(partner);

  return (
    <PixelModalShell
      testId="wedding-modal"
      title={`与「${partner.name}」步入婚姻殿堂`}
      subtitle="挑选婚礼形式与场地，举办属于你们的像素婚礼"
      icon="bubble_heart"
      maxWidthClass="max-w-2xl"
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <div className="text-[#24293d]">
              方案总费用：
              <span
                className={`ml-1 text-sm font-bold tabular-nums ${
                  canAfford ? 'text-[#9a5514]' : 'text-[#da424e]'
                }`}
              >
                {formatExactMoney(totalCost)}
              </span>
              <span className="ml-2 text-[#8a4f10]">精力 -25</span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#5a6584]">
              当前现金：{formatExactMoney(state.money)}
              {selectedStyle.giftCashBack
                ? `（中式婚宴预计随礼回血 +${formatExactMoney(selectedStyle.giftCashBack)}）`
                : ''}
            </div>
          </div>

          <button
            type="button"
            data-testid="btn-confirm-wedding"
            disabled={!canAfford || !hasEnergy}
            onClick={() => onConfirmWedding(partner.id, styleId, venueId)}
            className="pixel-btn pixel-btn-danger px-5 py-2 text-xs"
          >
            <PixelIcon name="heart" size={16} />
            <span>
              {!canAfford
                ? '资金不足'
                : !hasEnergy
                  ? '精力不足 (需25)'
                  : '举行婚礼！'}
            </span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* 像素礼服双人合影台 */}
        <div className="pixel-card flex items-center justify-center gap-6 bg-[#fff3f8] p-4">
          <div className="flex flex-col items-center gap-1">
            <PixelCharacterSprite
              dna={playerDna}
              stage={state.stage === 'child' ? 'adult' : state.stage}
              forceOutfit={playerDna.genderBucket === 'fem' ? 'wedding_dress' : 'adult_suit_tie'}
              scale={3}
            />
            <span className="border border-[#2a2a3a] bg-white px-2 py-0.5 text-[11px] font-bold">
              {state.playerName}
            </span>
          </div>
          <PixelIcon name="bubble_heart" size={28} className="animate-pixel-bob" />
          <div className="flex flex-col items-center gap-1">
            <PixelCharacterSprite
              dna={partnerApp.dna}
              stage={partnerApp.stage === 'child' ? 'adult' : partnerApp.stage}
              forceOutfit={partner.gender === 'male' ? 'adult_suit_tie' : 'wedding_dress'}
              scale={3}
            />
            <span className="border border-[#2a2a3a] bg-white px-2 py-0.5 text-[11px] font-bold">
              {partner.name}
            </span>
          </div>
        </div>

        {/* 1. 婚礼举行方式 */}
        <div>
          <div className="text-xs font-bold text-[#9c245a]">1. 挑选婚礼举行方式</div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {WEDDING_STYLES.map((style) => {
              const active = style.id === styleId;
              return (
                <button
                  key={style.id}
                  type="button"
                  data-testid={`wedding-style-${style.id}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setStyleId(style.id);
                  }}
                  className={`pixel-btn flex flex-col items-stretch p-3 text-left ${
                    active ? 'pixel-btn-gold' : 'pixel-btn-default'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{style.label}</span>
                    <span className="text-xs font-bold tabular-nums">
                      {formatExactMoney(style.cost)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-normal opacity-85">{style.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. 婚礼举办地点 */}
        <div>
          <div className="text-xs font-bold text-[#204c92]">2. 挑选婚礼举办地点</div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {WEDDING_VENUES.map((venue) => {
              const active = venue.id === venueId;
              return (
                <button
                  key={venue.id}
                  type="button"
                  data-testid={`wedding-venue-${venue.id}`}
                  onClick={() => {
                    soundEngine.playClick();
                    setVenueId(venue.id);
                  }}
                  className={`pixel-btn flex flex-col items-stretch p-3 text-left ${
                    active ? 'pixel-btn-primary' : 'pixel-btn-default'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold">{venue.label}</span>
                    <span className="text-xs font-bold tabular-nums">
                      {formatExactMoney(venue.cost)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-normal opacity-90">{venue.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </PixelModalShell>
  );
}
