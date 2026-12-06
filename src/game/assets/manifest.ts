import type { LifeStage, PackTheme, PackTier, Rarity, RenderStyle } from '../core/types';

export type AssetKind = 'image' | 'spritesheet';

export interface AssetEntry {
  /** 逻辑键名：Phaser 与 React 统一只认键名，不硬编码文件路径 */
  key: string;
  /** 资产用途分类 */
  category: 'character' | 'pack' | 'card' | 'icon' | 'room' | 'ui' | 'dice';
  /** 实际图片 URL（位于 public/assets/pixel/ 下）；留空 null 时自动回退为程序占位图 */
  url: string | null;
  kind: AssetKind;
  /** 若为 spritesheet，配置帧宽高与默认帧率 */
  frameWidth?: number;
  frameHeight?: number;
  frameRate?: number;
  /** 程序占位图的语义配色与简短标签 */
  placeholder: {
    label: string;
    primaryColor: string;
    accentColor: string;
    badge: string;
  };
}

export interface AssetsManifestConfig {
  /** 全局渲染模式开关：Phase 6 定调为纯像素风 'pixel'（最近邻采样） */
  renderStyle: RenderStyle;
  /** 所有可替换资源登记表 */
  entries: Record<string, AssetEntry>;
}

const PIXEL_BASE = './assets/pixel';

export const CHARACTER_ASSET_KEY_BY_STAGE: Record<LifeStage, string> = {
  child: 'char_child',
  youth: 'char_youth',
  adult: 'char_adult',
  middle: 'char_middle',
  elder: 'char_elder',
};

export const UI_SPRITES = {
  style2: `${PIXEL_BASE}/ui/Modern_UI_Style_2.png`,
  emotes: `${PIXEL_BASE}/ui/UI_16x16.png`,
  cursorDefault: `${PIXEL_BASE}/ui/cursor_default.png`,
  cursorPointer: `${PIXEL_BASE}/ui/cursor_pointer.png`,
  cursorDenied: `${PIXEL_BASE}/ui/cursor_denied.png`,
} as const;

export type RoomSceneKey =
  | 'room_home'
  | 'room_condo'
  | 'room_japanese'
  | 'room_gym'
  | 'room_cafe'
  | 'room_museum'
  | 'room_invest'
  | 'room_classroom'
  | 'room_office'
  | 'room_hospital'
  | 'room_park';

export const ROOM_ASSET_URLS: Record<RoomSceneKey, string> = {
  room_home: `${PIXEL_BASE}/rooms/room_home.png`,
  room_condo: `${PIXEL_BASE}/rooms/room_condo.png`,
  room_japanese: `${PIXEL_BASE}/rooms/room_japanese.png`,
  room_gym: `${PIXEL_BASE}/rooms/room_gym.png`,
  room_cafe: `${PIXEL_BASE}/rooms/room_cafe.png`,
  room_museum: `${PIXEL_BASE}/rooms/room_museum.png`,
  room_invest: `${PIXEL_BASE}/rooms/room_invest.png`,
  room_classroom: `${PIXEL_BASE}/rooms/room_classroom.png`,
  room_office: `${PIXEL_BASE}/rooms/room_office.png`,
  room_hospital: `${PIXEL_BASE}/rooms/room_hospital.png`,
  room_park: `${PIXEL_BASE}/rooms/room_park.png`,
};

export const ANIMATED_FURNITURE_ASSETS = {
  treadmill: {
    key: 'anim_treadmill',
    url: `${PIXEL_BASE}/rooms/anim/animated_treadmill.png`,
    frameWidth: 48,
    frameHeight: 64,
    frameCount: 3,
  },
  coffee: {
    key: 'anim_coffee',
    url: `${PIXEL_BASE}/rooms/anim/animated_coffee.png`,
    frameWidth: 16,
    frameHeight: 32,
    frameCount: 6,
  },
  butterfly: {
    key: 'anim_butterfly',
    url: `${PIXEL_BASE}/rooms/anim/animated_butterfly_1_idle.png`,
    frameWidth: 16,
    frameHeight: 16,
    frameCount: 4,
  },
  candle: {
    key: 'anim_candle',
    url: `${PIXEL_BASE}/rooms/anim/animated_candle.png`,
    frameWidth: 16,
    frameHeight: 32,
    frameCount: 3,
  },
  hospitalScreen: {
    key: 'anim_hospital_screen',
    url: `${PIXEL_BASE}/rooms/anim/animated_hospital_screen_color.png`,
    frameWidth: 32,
    frameHeight: 32,
    frameCount: 5,
  },
} as const;

export function getPackSpriteUrl(packId: string, theme?: PackTheme, tier?: PackTier): string {
  if (packId === 'pack_birth') return `${PIXEL_BASE}/packs/pack_birth.png`;
  if (packId === 'pack_basic') return `${PIXEL_BASE}/packs/pack_basic.png`;
  if (theme && tier) {
    return `${PIXEL_BASE}/packs/pack_${theme}_${tier}.png`;
  }
  const m = /^pack_([a-z]+)_(rare|epic|legendary)$/.exec(packId);
  if (m) {
    return `${PIXEL_BASE}/packs/pack_${m[1]}_${m[2]}.png`;
  }
  return `${PIXEL_BASE}/packs/pack_basic.png`;
}

export function getCardFrameUrl(rarity: Rarity, isDeath = false): string {
  if (isDeath) return `${PIXEL_BASE}/cards/card_frame_death.png`;
  return `${PIXEL_BASE}/cards/card_frame_${rarity}.png`;
}

export const CARD_BACK_URL = `${PIXEL_BASE}/cards/card_back.png`;
export const SHIELD_SPRITE_URL = `${PIXEL_BASE}/cards/item_shield.png`;
export const DICE_NORMAL_URL = `${PIXEL_BASE}/dice/dice_normal.png`;
export const DICE_LUCKY_URL = `${PIXEL_BASE}/dice/dice_lucky.png`;

const PACK_THEMES: PackTheme[] = [
  'wealth',
  'encounter',
  'miracle',
  'gambler',
  'wellness',
  'growth',
];
const PACK_TIERS: PackTier[] = ['rare', 'epic', 'legendary'];

function buildPackEntries(): Record<string, AssetEntry> {
  const out: Record<string, AssetEntry> = {
    pack_birth: {
      key: 'pack_birth',
      category: 'pack',
      url: `${PIXEL_BASE}/packs/pack_birth.png`,
      kind: 'image',
      placeholder: { label: '0岁初生命运包', primaryColor: '#ecac30', accentColor: '#feea84', badge: 'BIRTH' },
    },
    pack_basic: {
      key: 'pack_basic',
      category: 'pack',
      url: `${PIXEL_BASE}/packs/pack_basic.png`,
      kind: 'image',
      placeholder: { label: '基础命运包', primaryColor: '#52b25e', accentColor: '#a6e892', badge: 'FREE' },
    },
  };
  for (const theme of PACK_THEMES) {
    for (const tier of PACK_TIERS) {
      const key = `pack_${theme}_${tier}`;
      out[key] = {
        key,
        category: 'pack',
        url: `${PIXEL_BASE}/packs/${key}.png`,
        kind: 'image',
        placeholder: {
          label: `${theme} ${tier}`,
          primaryColor: '#4488e0',
          accentColor: '#92d4fa',
          badge: tier.toUpperCase(),
        },
      };
    }
  }
  return out;
}

function buildRoomEntries(): Record<string, AssetEntry> {
  const out: Record<string, AssetEntry> = {};
  (Object.keys(ROOM_ASSET_URLS) as RoomSceneKey[]).forEach((key) => {
    out[key] = {
      key,
      category: 'room',
      url: ROOM_ASSET_URLS[key],
      kind: 'image',
      placeholder: {
        label: key,
        primaryColor: '#6a7291',
        accentColor: '#b6bed4',
        badge: 'ROOM',
      },
    };
  });
  return out;
}

/**
 * 《命运卡包》Phase 6 统一纯像素素材清单
 * 所有自绘占位图均位于 public/assets/pixel/{packs,cards,dice}/，后续直接覆盖同名 PNG 即可零代码替换。
 */
export const ASSETS_MANIFEST: AssetsManifestConfig = {
  renderStyle: 'pixel',
  entries: {
    // 角色层由 characterCompositor 程序化分层合成，此处保留键位以兼容历史接口
    char_child: {
      key: 'char_child',
      category: 'character',
      url: null,
      kind: 'spritesheet',
      frameWidth: 16,
      frameHeight: 32,
      frameRate: 6,
      placeholder: { label: '儿童期主角', primaryColor: '#4488e0', accentColor: '#feea84', badge: '0-12岁' },
    },
    char_youth: {
      key: 'char_youth',
      category: 'character',
      url: null,
      kind: 'spritesheet',
      frameWidth: 16,
      frameHeight: 32,
      frameRate: 6,
      placeholder: { label: '青年期主角', primaryColor: '#52b25e', accentColor: '#92d4fa', badge: '13-22岁' },
    },
    char_adult: {
      key: 'char_adult',
      category: 'character',
      url: null,
      kind: 'spritesheet',
      frameWidth: 16,
      frameHeight: 32,
      frameRate: 6,
      placeholder: { label: '成年期主角', primaryColor: '#865cce', accentColor: '#ec76a6', badge: '23-44岁' },
    },
    char_middle: {
      key: 'char_middle',
      category: 'character',
      url: null,
      kind: 'spritesheet',
      frameWidth: 16,
      frameHeight: 32,
      frameRate: 6,
      placeholder: { label: '中年期主角', primaryColor: '#ecac30', accentColor: '#feea84', badge: '45-64岁' },
    },
    char_elder: {
      key: 'char_elder',
      category: 'character',
      url: null,
      kind: 'spritesheet',
      frameWidth: 16,
      frameHeight: 32,
      frameRate: 5,
      placeholder: { label: '老年期主角', primaryColor: '#6a7291', accentColor: '#f4f6fc', badge: '65岁+' },
    },
    ui_style2: {
      key: 'ui_style2',
      category: 'ui',
      url: UI_SPRITES.style2,
      kind: 'image',
      placeholder: { label: 'Modern UI Style 2', primaryColor: '#6a7291', accentColor: '#f4f6fc', badge: 'UI' },
    },
    ui_emotes: {
      key: 'ui_emotes',
      category: 'ui',
      url: UI_SPRITES.emotes,
      kind: 'spritesheet',
      frameWidth: 16,
      frameHeight: 16,
      frameRate: 6,
      placeholder: { label: '像素表情气泡', primaryColor: '#6a7291', accentColor: '#f4f6fc', badge: 'EMOTE' },
    },
    card_back: {
      key: 'card_back',
      category: 'card',
      url: CARD_BACK_URL,
      kind: 'image',
      placeholder: { label: '卡牌背面', primaryColor: '#2e56a8', accentColor: '#ecac30', badge: 'BACK' },
    },
    card_frame_N: {
      key: 'card_frame_N',
      category: 'card',
      url: getCardFrameUrl('N'),
      kind: 'image',
      placeholder: { label: 'N 框', primaryColor: '#b6bed4', accentColor: '#f4f6fc', badge: 'N' },
    },
    card_frame_R: {
      key: 'card_frame_R',
      category: 'card',
      url: getCardFrameUrl('R'),
      kind: 'image',
      placeholder: { label: 'R 框', primaryColor: '#4488e0', accentColor: '#92d4fa', badge: 'R' },
    },
    card_frame_SR: {
      key: 'card_frame_SR',
      category: 'card',
      url: getCardFrameUrl('SR'),
      kind: 'image',
      placeholder: { label: 'SR 框', primaryColor: '#865cce', accentColor: '#ccaef8', badge: 'SR' },
    },
    card_frame_SSR: {
      key: 'card_frame_SSR',
      category: 'card',
      url: getCardFrameUrl('SSR'),
      kind: 'image',
      placeholder: { label: 'SSR 框', primaryColor: '#ecac30', accentColor: '#feea84', badge: 'SSR' },
    },
    card_frame_UR: {
      key: 'card_frame_UR',
      category: 'card',
      url: getCardFrameUrl('UR'),
      kind: 'image',
      placeholder: { label: 'UR 框', primaryColor: '#ec76a6', accentColor: '#feea84', badge: 'UR' },
    },
    card_frame_death: {
      key: 'card_frame_death',
      category: 'card',
      url: getCardFrameUrl('N', true),
      kind: 'image',
      placeholder: { label: '死亡卡框', primaryColor: '#da424e', accentColor: '#fc98a2', badge: 'DEATH' },
    },
    item_shield: {
      key: 'item_shield',
      category: 'icon',
      url: SHIELD_SPRITE_URL,
      kind: 'image',
      placeholder: { label: '免死护盾', primaryColor: '#52b25e', accentColor: '#feea84', badge: 'SHIELD' },
    },
    dice_normal: {
      key: 'dice_normal',
      category: 'dice',
      url: DICE_NORMAL_URL,
      kind: 'spritesheet',
      frameWidth: 24,
      frameHeight: 24,
      frameRate: 12,
      placeholder: { label: '普通骰子', primaryColor: '#f4f6fc', accentColor: '#2a2a3a', badge: 'DICE' },
    },
    dice_lucky: {
      key: 'dice_lucky',
      category: 'dice',
      url: DICE_LUCKY_URL,
      kind: 'spritesheet',
      frameWidth: 24,
      frameHeight: 24,
      frameRate: 12,
      placeholder: { label: '幸运骰子', primaryColor: '#feea84', accentColor: '#a46222', badge: 'LUCKY' },
    },
    ...buildPackEntries(),
    ...buildRoomEntries(),
  },
};

export function getAssetEntry(key: string): AssetEntry | undefined {
  return ASSETS_MANIFEST.entries[key];
}

export function hasExternalAsset(key: string): boolean {
  const entry = ASSETS_MANIFEST.entries[key];
  return Boolean(entry && entry.url);
}
