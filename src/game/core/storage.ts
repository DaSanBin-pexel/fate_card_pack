import type {
  CodexData,
  EducationState,
  EndingType,
  GameSettings,
  GameState,
  NpcCategory,
  NpcInstance,
} from './types';

function inferNpcCategory(role: string, isPartner: boolean): NpcCategory {
  if (isPartner || role === '伴侣' || role === '恋人' || role === '配偶') return 'partner';
  if (role === '家人' || role === '亲戚') return 'family';
  if (role === '职场' || role === '贵人' || role === '师长' || role.includes('贵人')) return 'work';
  return 'friend';
}

function createFallbackEducation(age: number): EducationState {
  if (age < 3) {
    return {
      stage: 'infant',
      schoolName: '居家早教',
      schoolTier: 'none',
      highestDegree: '无',
      examHistory: [],
      pendingExam: null,
    };
  }
  if (age < 6) {
    return {
      stage: 'kindergarten',
      schoolName: '阳光幼儿园',
      schoolTier: 'ordinary',
      highestDegree: '无',
      examHistory: [],
      pendingExam: null,
    };
  }
  if (age < 12) {
    return {
      stage: 'primary',
      schoolName: '社区小学',
      schoolTier: 'ordinary',
      highestDegree: '小学',
      examHistory: [],
      pendingExam: null,
    };
  }
  if (age < 15) {
    return {
      stage: 'middle',
      schoolName: '普通初中',
      schoolTier: 'ordinary',
      highestDegree: '初中',
      examHistory: [],
      pendingExam: null,
    };
  }
  if (age < 18) {
    return {
      stage: 'high',
      schoolName: '普通高中',
      schoolTier: 'ordinary',
      highestDegree: '高中',
      examHistory: [],
      pendingExam: null,
    };
  }
  if (age < 22) {
    return {
      stage: 'university',
      schoolName: '普通本科院校',
      schoolTier: 'ordinary',
      highestDegree: '本科',
      examHistory: [],
      pendingExam: null,
    };
  }
  return {
    stage: 'graduated',
    schoolName: '已毕业',
    schoolTier: 'ordinary',
    highestDegree: '本科',
    examHistory: [],
    pendingExam: null,
  };
}

function normalizeLoadedState(parsed: Partial<GameState>): GameState {
  const age = parsed.age ?? 0;
  const rawNpcs = Array.isArray(parsed.npcs) ? parsed.npcs : [];
  const normalizedNpcs: NpcInstance[] = rawNpcs.map((n) => {
    const partial = n as Partial<NpcInstance>;
    const isAlive = typeof partial.isAlive === 'boolean' ? partial.isAlive : true;
    const isPartner = Boolean(partial.isPartner);
    const role = partial.role ?? '好友';
    return {
      id: partial.id ?? 'npc_unknown',
      cardId: partial.cardId,
      name: partial.name ?? '神秘人',
      role,
      gender: partial.gender ?? 'other',
      age: typeof partial.age === 'number' ? partial.age : Math.max(1, age + 2),
      mood: partial.mood ?? 'calm',
      category: isAlive ? partial.category ?? inferNpcCategory(role, isPartner) : 'deceased',
      relationStatus:
        partial.relationStatus ?? (isPartner ? 'dating' : (partial.affinity ?? 50) >= 60 ? 'friend' : 'acquaintance'),
      isAlive,
      deathAge: partial.deathAge,
      immortal: partial.immortal,
      affinity: typeof partial.affinity === 'number' ? partial.affinity : 50,
      isPartner,
      canRomance: Boolean(partial.canRomance),
      weddingInfo: partial.weddingInfo,
      wealthTier: partial.wealthTier ?? 'mid',
      perkType: partial.perkType ?? 'mood',
      perkAmount: typeof partial.perkAmount === 'number' ? partial.perkAmount : 6,
      metAge: typeof partial.metAge === 'number' ? partial.metAge : 0,
    };
  });

  const normalizedYearlyFlags = {
    changedJobThisYear: Boolean(parsed.yearlyFlags?.changedJobThisYear),
    promotedThisYear: Boolean(parsed.yearlyFlags?.promotedThisYear),
    memoirWrittenThisYear: Boolean(parsed.yearlyFlags?.memoirWrittenThisYear),
    advisorWorkedThisYear: Boolean(parsed.yearlyFlags?.advisorWorkedThisYear),
    confessedThisYear: Boolean(parsed.yearlyFlags?.confessedThisYear),
    borrowedThisYear: Boolean(parsed.yearlyFlags?.borrowedThisYear),
    checkupDoneThisYear: Boolean(parsed.yearlyFlags?.checkupDoneThisYear),
    termExamTakenThisYear: Boolean(parsed.yearlyFlags?.termExamTakenThisYear),
  };

  return {
    ...(parsed as GameState),
    education: parsed.education ?? createFallbackEducation(age),
    npcs: normalizedNpcs,
    pendingNpcEvent: parsed.pendingNpcEvent ?? null,
    yearlyFlags: normalizedYearlyFlags,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_STORAGE_KEY = 'fate_card_pack_save_v1';
export const CODEX_STORAGE_KEY = 'fate_card_pack_codex_v1';
export const SETTINGS_STORAGE_KEY = 'fate_card_pack_settings_v1';
export const CURRENT_SAVE_VERSION = 1;

function getDefaultStorage(): StorageLike | null {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
    try {
      return globalThis.localStorage;
    } catch {
      return null;
    }
  }
  return null;
}

export function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

export function createEmptyCodex(): CodexData {
  return {
    version: CURRENT_SAVE_VERSION,
    unlockedCardIds: [],
    unlockedDeathIds: [],
    totalRuns: 0,
    bestAge: 0,
    richestNetWorth: 0,
    endingsAchieved: [],
  };
}

export function createDefaultSettings(): GameSettings {
  return {
    soundEnabled: true,
    animSpeed: 'normal',
    renderStyle: 'pixel',
  };
}

export function saveGameState(state: GameState, storage?: StorageLike | null): boolean {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadGameState(storage?: StorageLike | null): GameState | null {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (
      !parsed ||
      parsed.version !== CURRENT_SAVE_VERSION ||
      typeof parsed.playerName !== 'string' ||
      typeof parsed.age !== 'number' ||
      !parsed.stats
    ) {
      return null;
    }
    return normalizeLoadedState(parsed);
  } catch {
    return null;
  }
}

export function clearGameState(storage?: StorageLike | null): void {
  const target = storage === undefined ? getDefaultStorage() : storage;
  target?.removeItem(SAVE_STORAGE_KEY);
}

export function loadCodex(storage?: StorageLike | null): CodexData {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return createEmptyCodex();
  try {
    const raw = target.getItem(CODEX_STORAGE_KEY);
    if (!raw) return createEmptyCodex();
    const parsed = JSON.parse(raw) as Partial<CodexData>;
    if (!parsed || !Array.isArray(parsed.unlockedCardIds)) {
      return createEmptyCodex();
    }
    return {
      version: CURRENT_SAVE_VERSION,
      unlockedCardIds: Array.from(new Set(parsed.unlockedCardIds)),
      unlockedDeathIds: Array.isArray(parsed.unlockedDeathIds)
        ? Array.from(new Set(parsed.unlockedDeathIds))
        : [],
      totalRuns: typeof parsed.totalRuns === 'number' ? parsed.totalRuns : 0,
      bestAge: typeof parsed.bestAge === 'number' ? parsed.bestAge : 0,
      richestNetWorth: typeof parsed.richestNetWorth === 'number' ? parsed.richestNetWorth : 0,
      endingsAchieved: Array.isArray(parsed.endingsAchieved)
        ? (Array.from(new Set(parsed.endingsAchieved)) as EndingType[])
        : [],
    };
  } catch {
    return createEmptyCodex();
  }
}

export function saveCodex(codex: CodexData, storage?: StorageLike | null): boolean {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(CODEX_STORAGE_KEY, JSON.stringify(codex));
    return true;
  } catch {
    return false;
  }
}

export function recordCardUnlockInCodex(
  cardId: string,
  isDeathCard: boolean,
  storage?: StorageLike | null,
): { codex: CodexData; isNew: boolean } {
  const codex = loadCodex(storage);
  const isNew = !codex.unlockedCardIds.includes(cardId);
  if (isNew) {
    codex.unlockedCardIds = [...codex.unlockedCardIds, cardId];
  }
  if (isDeathCard && !codex.unlockedDeathIds.includes(cardId)) {
    codex.unlockedDeathIds = [...codex.unlockedDeathIds, cardId];
  }
  saveCodex(codex, storage);
  return { codex, isNew };
}

export function recordRunCompletionInCodex(
  finalAge: number,
  finalNetWorth: number,
  endingType: EndingType,
  storage?: StorageLike | null,
): CodexData {
  const codex = loadCodex(storage);
  codex.totalRuns += 1;
  codex.bestAge = Math.max(codex.bestAge, finalAge);
  codex.richestNetWorth = Math.max(codex.richestNetWorth, finalNetWorth);
  if (!codex.endingsAchieved.includes(endingType)) {
    codex.endingsAchieved = [...codex.endingsAchieved, endingType];
  }
  saveCodex(codex, storage);
  return codex;
}

export function clearCodex(storage?: StorageLike | null): CodexData {
  const empty = createEmptyCodex();
  saveCodex(empty, storage);
  return empty;
}

export function loadSettings(storage?: StorageLike | null): GameSettings {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return createDefaultSettings();
  try {
    const raw = target.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultSettings();
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      animSpeed: parsed.animSpeed === 'fast' ? 'fast' : 'normal',
      renderStyle: parsed.renderStyle === 'smooth' ? 'smooth' : 'pixel',
    };
  } catch {
    return createDefaultSettings();
  }
}

export function saveSettings(settings: GameSettings, storage?: StorageLike | null): boolean {
  const target = storage === undefined ? getDefaultStorage() : storage;
  if (!target) return false;
  try {
    target.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}
