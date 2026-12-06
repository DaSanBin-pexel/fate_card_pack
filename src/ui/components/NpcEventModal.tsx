import type { GameState } from '../../game/core/types';
import { resolveNpcAppearance } from '../../game/pixel/characterDNA';
import { formatExactMoney } from '../uiHelpers';
import { PixelIcon } from '../pixel/PixelIcon';
import { PixelModalShell, PixelPortrait } from '../pixel/PixelComponents';

interface NpcEventModalProps {
  state: GameState;
  onChoose: (choiceId: string) => void;
}

export function NpcEventModal({ state, onChoose }: NpcEventModalProps) {
  const evt = state.pendingNpcEvent;
  if (!evt) return null;

  const isSad = evt.kind === 'npc_passed_away';
  const targetNpc = state.npcs.find((n) => n.id === evt.npcId);
  const npcApp = targetNpc ? resolveNpcAppearance(targetNpc) : null;

  return (
    <PixelModalShell
      testId="npc-event-modal"
      title={evt.title}
      subtitle={`${evt.age} 岁 · 人际随机事件 · ${evt.npcName}`}
      icon={isSad ? 'bubble_sweat' : 'bubble_mail'}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="pixel-card flex items-start gap-3 p-3.5">
          {npcApp && (
            <PixelPortrait
              dna={npcApp.dna}
              stage={npcApp.stage}
              size={56}
              animated={!isSad}
              grayscale={isSad}
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="mb-1 inline-block border border-[#2a2a3a] bg-[#dceeff] px-2 py-0.5 text-[11px] font-bold text-[#204c92]">
              {evt.npcName}
            </div>
            <p className="text-xs leading-relaxed text-[#24293d]">{evt.description}</p>
          </div>
        </div>

        <div className="space-y-2.5">
          {evt.choices.map((choice) => {
            const lackMoney = Boolean(choice.costMoney && state.money < choice.costMoney);
            const lackEnergy = Boolean(choice.costEnergy && state.energy < choice.costEnergy);
            const disabled = lackMoney || lackEnergy;

            return (
              <button
                key={choice.id}
                type="button"
                data-testid={`npc-event-choice-${choice.id}`}
                disabled={disabled}
                onClick={() => onChoose(choice.id)}
                className="pixel-btn pixel-btn-default flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left"
              >
                <div>
                  <div className="text-xs font-bold text-[#24293d]">{choice.label}</div>
                  <div className="mt-0.5 text-[11px] font-normal text-[#5a6584]">
                    {choice.hint}
                  </div>
                </div>
                <div className="shrink-0 text-right text-xs tabular-nums">
                  {choice.costMoney ? (
                    <div className={lackMoney ? 'text-[#da424e]' : 'text-[#9a5514]'}>
                      -{formatExactMoney(choice.costMoney)}
                    </div>
                  ) : null}
                  {choice.costEnergy ? (
                    <div className={`inline-flex items-center gap-0.5 ${lackEnergy ? 'text-[#da424e]' : 'text-[#8a4f10]'}`}>
                      <PixelIcon name="energy" size={12} />-{choice.costEnergy}
                    </div>
                  ) : null}
                  {!choice.costMoney && !choice.costEnergy && (
                    <span className="font-bold text-[#246840]">选择 ▶</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </PixelModalShell>
  );
}
