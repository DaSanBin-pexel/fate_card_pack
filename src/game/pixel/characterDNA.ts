import type { GenderStyle, LifeStage, NpcCategory, NpcGender } from '../core/types';
import { getLifeStageByAge } from '../core/types';

export type SkinId = '01' | '02' | '03' | '04';
export type EyeId = '01' | '02' | '03' | '04';
export type HairColorId = '01' | '03' | '04' | '07';
export type AccessoryId = 'none' | 'glasses' | 'beanie' | 'cap' | 'mustache';

export interface CharacterDNA {
  seed: number;
  genderBucket: 'masc' | 'fem';
  skin: SkinId;
  eyes: EyeId;
  hairStyle: string;
  hairColor: HairColorId;
  kidHairStyle: number; // 1..6
  kidHairColor: number; // 1..5
  kidOutfit: number; // 1..5
  youthOutfit: string;
  adultOutfit: string;
  middleOutfit: string;
  elderOutfit: string;
  accessory: AccessoryId;
}

export interface SpriteLayerPlan {
  isKid: boolean;
  width: number;
  height: number;
  frameWidth: number;
  frameHeight: number;
  cacheKey: string;
  urls: string[];
}

export interface PortraitLayerPlan {
  width: number;
  height: number;
  frameWidth: number;
  frameHeight: number;
  cacheKey: string;
  urls: string[];
}

const CHAR_BASE = './assets/pixel/char_parts';

const SKINS: readonly SkinId[] = ['02', '03', '01', '04'];
const EYES: readonly EyeId[] = ['01', '02', '03', '04'];
const MASC_HAIRS = ['01', '02', '06', '08', '12', '24'] as const;
const FEM_HAIRS = ['04', '07', '10', '11', '15', '22'] as const;
const HAIR_COLORS: readonly HairColorId[] = ['04', '03', '01', '07'];

const YOUTH_OUTFITS_M = ['youth_school_m', 'youth_casual_1', 'youth_casual_2', 'youth_casual_3'] as const;
const YOUTH_OUTFITS_F = ['youth_school_f', 'youth_casual_1', 'youth_casual_2', 'youth_casual_3'] as const;
const ADULT_OUTFITS_M = ['adult_suit_navy', 'adult_suit_tie', 'adult_jacket', 'adult_smart', 'adult_blazer'] as const;
const ADULT_OUTFITS_F = ['adult_blazer', 'adult_smart', 'adult_jacket', 'adult_suit_navy', 'youth_casual_3'] as const;
const MIDDLE_OUTFITS = ['middle_coat', 'adult_suit_tie', 'adult_blazer', 'adult_smart'] as const;
const ELDER_OUTFITS = ['elder_warm', 'elder_lounge', 'middle_coat'] as const;

export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h === 0 ? 1337 : h;
}

function nextRand(state: { v: number }): number {
  // Mulberry32 单步确定性伪随机
  state.v = (state.v + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state.v ^ (state.v >>> 15), 1 | state.v);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function pick<T>(arr: readonly T[], rng: { v: number }): T {
  const idx = Math.floor(nextRand(rng) * arr.length) % arr.length;
  return arr[idx];
}

/**
 * 将玩家/NPC 种子转为稳定且跨人生 5 阶段连续的像素角色 DNA
 */
export function generateCharacterDNA(
  seedInput: number | string,
  genderStyle: GenderStyle = 'auto',
): CharacterDNA {
  const numericSeed =
    typeof seedInput === 'number' && Number.isFinite(seedInput)
      ? Math.abs(Math.floor(seedInput)) || 1024
      : hashString(String(seedInput || '命运旅人'));
  const rng = { v: numericSeed >>> 0 };

  const genderBucket: 'masc' | 'fem' =
    genderStyle === 'masc'
      ? 'masc'
      : genderStyle === 'fem'
        ? 'fem'
        : nextRand(rng) < 0.5
          ? 'masc'
          : 'fem';

  // 偏常见东亚/自然肤色权重更高，同时保留全部 4 肤色随机可能
  const skinRoll = nextRand(rng);
  const skin: SkinId =
    skinRoll < 0.42 ? '02' : skinRoll < 0.78 ? '03' : skinRoll < 0.91 ? '01' : '04';
  const eyes = pick(EYES, rng);
  const hairStyle =
    genderBucket === 'masc' ? pick(MASC_HAIRS, rng) : pick(FEM_HAIRS, rng);

  // 发色偏黑/深棕为主，小概率栗棕/冷蓝黑
  const hairRoll = nextRand(rng);
  const hairColor: HairColorId =
    hairRoll < 0.48 ? '04' : hairRoll < 0.74 ? '03' : hairRoll < 0.9 ? '01' : '07';

  // 儿童发型与色系与成年保持协调
  const kidHairStyle =
    genderBucket === 'masc'
      ? pick([1, 2, 3] as const, rng)
      : pick([4, 5, 6] as const, rng);
  const kidHairColor =
    hairColor === '04' ? 4 : hairColor === '03' ? 3 : hairColor === '01' ? 1 : 5;
  const kidOutfit = Math.floor(nextRand(rng) * 5) + 1;

  const youthOutfit =
    genderBucket === 'masc' ? pick(YOUTH_OUTFITS_M, rng) : pick(YOUTH_OUTFITS_F, rng);
  const adultOutfit =
    genderBucket === 'masc' ? pick(ADULT_OUTFITS_M, rng) : pick(ADULT_OUTFITS_F, rng);
  const middleOutfit = pick(MIDDLE_OUTFITS, rng);
  const elderOutfit = pick(ELDER_OUTFITS, rng);

  const accRoll = nextRand(rng);
  let accessory: AccessoryId = 'none';
  if (accRoll < 0.24) accessory = 'glasses';
  else if (accRoll < 0.31) accessory = 'cap';
  else if (accRoll < 0.37) accessory = 'beanie';
  else if (genderBucket === 'masc' && accRoll < 0.42) accessory = 'mustache';

  return {
    seed: numericSeed,
    genderBucket,
    skin: SKINS.includes(skin) ? skin : '02',
    eyes,
    hairStyle,
    hairColor: HAIR_COLORS.includes(hairColor) ? hairColor : '04',
    kidHairStyle,
    kidHairColor,
    kidOutfit,
    youthOutfit,
    adultOutfit,
    middleOutfit,
    elderOutfit,
    accessory,
  };
}

export function resolvePlayerSeed(
  playerName: string,
  appearanceSeed?: number,
): number {
  if (typeof appearanceSeed === 'number' && Number.isFinite(appearanceSeed)) {
    return appearanceSeed;
  }
  return hashString(playerName || '命运旅人');
}

/**
 * 解析当前人生阶段的全身精灵表图层顺序（Body → Eyes → Outfit → Hair → Accessory）
 */
export function resolveSpriteLayers(
  dna: CharacterDNA,
  stage: LifeStage,
  options?: { isSick?: boolean; forceOutfit?: string },
): SpriteLayerPlan {
  const isKid = stage === 'child' && !options?.forceOutfit;
  if (isKid) {
    const urls = [
      `${CHAR_BASE}/kid/bodies/body_${dna.skin}.png`,
      `${CHAR_BASE}/kid/eyes/eyes_${dna.eyes}.png`,
      `${CHAR_BASE}/kid/outfits/kid_outfit_${dna.kidOutfit}.png`,
      `${CHAR_BASE}/kid/hairs/kid_hair_${dna.kidHairStyle}_${dna.kidHairColor}.png`,
    ];
    return {
      isKid: true,
      width: 384,
      height: 96,
      frameWidth: 16,
      frameHeight: 32,
      cacheKey: `spr_kid_${dna.seed}_${dna.skin}_${dna.eyes}_${dna.kidOutfit}_${dna.kidHairStyle}_${dna.kidHairColor}`,
      urls,
    };
  }

  const outfit =
    options?.forceOutfit ??
    (stage === 'youth'
      ? dna.youthOutfit
      : stage === 'adult'
        ? dna.adultOutfit
        : stage === 'middle'
          ? dna.middleOutfit
          : dna.elderOutfit);

  // 老年期自动切换银白发色 05，保持同一款发型
  const effectiveHairColor = stage === 'elder' ? '05' : dna.hairColor;

  // 配饰联动：生病戴医用口罩；中老年胡子或眼镜按 DNA 呈现
  let effectiveAcc: string | null = null;
  if (options?.isSick) {
    effectiveAcc = 'mask';
  } else if (dna.accessory !== 'none') {
    if (dna.accessory === 'mustache' && (stage === 'youth' || stage === 'child')) {
      effectiveAcc = null;
    } else if (dna.accessory === 'cap' && stage === 'elder') {
      effectiveAcc = 'glasses';
    } else {
      effectiveAcc = dna.accessory;
    }
  } else if (stage === 'elder' && dna.seed % 3 === 0) {
    effectiveAcc = 'glasses';
  }

  const urls = [
    `${CHAR_BASE}/adult/bodies/body_${dna.skin}.png`,
    `${CHAR_BASE}/adult/eyes/eyes_${dna.eyes}.png`,
    `${CHAR_BASE}/adult/outfits/${outfit}.png`,
    `${CHAR_BASE}/adult/hairs/hair_${dna.hairStyle}_${effectiveHairColor}.png`,
  ];
  if (effectiveAcc) {
    urls.push(`${CHAR_BASE}/adult/accessories/${effectiveAcc}.png`);
  }

  return {
    isKid: false,
    width: 384,
    height: 192,
    frameWidth: 16,
    frameHeight: 32,
    cacheKey: `spr_adult_${dna.seed}_${stage}_${outfit}_${effectiveHairColor}_${effectiveAcc ?? 'none'}`,
    urls,
  };
}

/**
 * 解析 32x32 眨眼像素大头贴图层（Skin → Eyes → Hair → Accessory）
 */
export function resolvePortraitLayers(
  dna: CharacterDNA,
  stage: LifeStage,
  options?: { isSick?: boolean },
): PortraitLayerPlan {
  const effectiveHairColor = stage === 'elder' ? '05' : dna.hairColor;

  let effectiveAcc: string | null = null;
  if (options?.isSick) {
    effectiveAcc = 'mask';
  } else if (stage !== 'child' && dna.accessory !== 'none') {
    if (dna.accessory === 'mustache' && stage === 'youth') {
      effectiveAcc = null;
    } else if (dna.accessory === 'cap' && stage === 'elder') {
      effectiveAcc = 'glasses';
    } else {
      effectiveAcc = dna.accessory;
    }
  } else if (stage === 'elder' && dna.seed % 3 === 0) {
    effectiveAcc = 'glasses';
  }

  const urls = [
    `${CHAR_BASE}/portrait/skins/skin_${dna.skin}.png`,
    `${CHAR_BASE}/portrait/eyes/eyes_${dna.eyes}.png`,
    `${CHAR_BASE}/portrait/hairs/hair_${dna.hairStyle}_${effectiveHairColor}.png`,
  ];
  if (effectiveAcc) {
    urls.push(`${CHAR_BASE}/portrait/accessories/${effectiveAcc}.png`);
  }

  return {
    width: 320,
    height: 32,
    frameWidth: 32,
    frameHeight: 32,
    cacheKey: `pg_${dna.seed}_${stage}_${effectiveHairColor}_${effectiveAcc ?? 'none'}`,
    urls,
  };
}

/**
 * 按 NPC 固有属性程序化推导专属外貌 DNA 与穿搭
 */
export function resolveNpcAppearance(npc: {
  id: string;
  gender: NpcGender;
  category: NpcCategory;
  age: number;
  relationStatus?: string;
}): { dna: CharacterDNA; stage: LifeStage; forceOutfit?: string } {
  const genderStyle: GenderStyle =
    npc.gender === 'male' ? 'masc' : npc.gender === 'female' ? 'fem' : 'auto';
  const dna = generateCharacterDNA(`npc:${npc.id}`, genderStyle);
  const stage = getLifeStageByAge(Math.max(0, npc.age));
  let forceOutfit: string | undefined;
  if (npc.category === 'work' && stage !== 'child') {
    forceOutfit = npc.gender === 'female' ? 'adult_blazer' : 'adult_suit_tie';
  }
  return { dna, stage, forceOutfit };
}
