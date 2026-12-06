import { generateRandomPlayerName } from '../data/names';
import { createInitialEducationState } from './educationEngine';
import { createEmptyYearlyFlags, getTotalNetWorth, getCharacterMoodState, getCurrentAnnualSalary } from './helpers';
import { createBirthDrawSession } from './packEngine';
import { defaultRng, type Rng } from './rng';
import { CURRENT_SAVE_VERSION, saveGameState, type StorageLike } from './storage';
import type { GameState, GenderStyle } from './types';

export interface NewGameAppearanceOptions {
  appearanceSeed?: number;
  genderStyle?: GenderStyle;
}

/**
 * 开启一局全新的 0 岁命运人生，并自动写入本地存档
 */
export function createNewGame(
  playerName?: string,
  rng: Rng = defaultRng,
  storage?: StorageLike | null,
  appearance?: NewGameAppearanceOptions,
): GameState {
  const cleanName = playerName?.trim() || generateRandomPlayerName(rng);
  const runId = `run_${Date.now()}_${rng.int(1000, 9999)}`;
  const appearanceSeed =
    typeof appearance?.appearanceSeed === 'number'
      ? appearance.appearanceSeed
      : rng.int(1, 999999);
  const genderStyle: GenderStyle = appearance?.genderStyle ?? 'auto';

  const state: GameState = {
    version: CURRENT_SAVE_VERSION,
    runId,
    playerName: cleanName,
    appearanceSeed,
    genderStyle,
    age: 0,
    stage: 'child',
    nextDrawAge: 0,
    stats: {
      health: 70,
      mood: 70,
      intellect: 30,
      charm: 30,
    },
    energy: 100,
    maxEnergy: 100,
    money: 0,
    annualAllowance: 500,
    isSick: false,
    job: null,
    education: createInitialEducationState(),
    highestSalaryAchieved: 0,
    reachedSeniorJob: false,
    npcs: [],
    pendingNpcEvent: null,
    assets: [],
    investments: {
      safe: 0,
      stock: 0,
      venture: 0,
    },
    quests: [],
    modifiers: {
      maxEnergyBonus: 0,
      sickChanceMultiplier: 1,
      agingDecayMultiplier: 1,
      srPlusLuckBonus: 0,
      autoCureFirstSickness: false,
      freeMedicalPass: false,
      luckyDiceActive: false,
      longevityBuff: false,
    },
    yearlyFlags: createEmptyYearlyFlags(),
    drawSession: createBirthDrawSession(),
    bubbleText: `你好，${cleanName}！快撕开属于你的「0 岁初生命运包」吧！`,
    logs: [
      {
        age: 0,
        stage: 'child',
        category: 'birth',
        text: `${cleanName} 降生于命运卡包的世界！等待开启 0 岁初生命运包。`,
      },
    ],
    highlightCards: [],
    runNewCodexIds: [],
    isGameOver: false,
    ending: null,
  };

  saveGameState(state, storage);
  return state;
}

export { getTotalNetWorth, getCharacterMoodState, getCurrentAnnualSalary };
