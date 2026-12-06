import { DICE_NORMAL_URL, SHIELD_SPRITE_URL, UI_SPRITES } from '../../game/assets/manifest';

export type PixelIconName =
  | 'heart'
  | 'mood'
  | 'mood_calm'
  | 'mood_down'
  | 'mood_stressed'
  | 'brain'
  | 'charm'
  | 'energy'
  | 'coin'
  | 'gift'
  | 'gift_red'
  | 'gift_blue'
  | 'book'
  | 'gear'
  | 'phone'
  | 'people'
  | 'home'
  | 'clock'
  | 'lock'
  | 'check'
  | 'cross'
  | 'sound_on'
  | 'sound_off'
  | 'search'
  | 'monitor'
  | 'bulb'
  | 'plant'
  | 'bag'
  | 'shield'
  | 'dice'
  | 'pack'
  | 'bubble_heart'
  | 'bubble_alert'
  | 'bubble_money'
  | 'bubble_mail'
  | 'bubble_skull'
  | 'bubble_spark'
  | 'bubble_music'
  | 'bubble_sweat';

interface SpriteSpec {
  sheet: 'ui2' | 'emotes' | 'single' | 'dice';
  col?: number;
  row?: number;
  px?: number;
  py?: number;
  src?: string;
}

const ICON_SPECS: Record<PixelIconName, SpriteSpec> = {
  // Modern_UI_Style_2.png (784x544, 49 cols x 34 rows, 16x16 per tile)
  heart: { sheet: 'ui2', col: 11, row: 10 },
  mood: { sheet: 'ui2', col: 9, row: 13 },
  mood_calm: { sheet: 'ui2', col: 10, row: 13 },
  mood_stressed: { sheet: 'ui2', col: 11, row: 13 },
  mood_down: { sheet: 'ui2', col: 12, row: 13 },
  brain: { sheet: 'ui2', col: 9, row: 10 },
  charm: { sheet: 'ui2', col: 11, row: 1 },
  energy: { sheet: 'ui2', col: 10, row: 10 },
  coin: { sheet: 'ui2', col: 13, row: 23 },
  gift: { sheet: 'ui2', col: 9, row: 0 },
  gift_red: { sheet: 'ui2', col: 10, row: 0 },
  gift_blue: { sheet: 'ui2', col: 11, row: 0 },
  book: { sheet: 'ui2', px: 128, py: 183 },
  gear: { sheet: 'ui2', col: 15, row: 0 },
  phone: { sheet: 'ui2', col: 8, row: 8 },
  people: { sheet: 'ui2', col: 9, row: 8 },
  home: { sheet: 'ui2', col: 14, row: 0 },
  clock: { sheet: 'ui2', col: 14, row: 4 },
  lock: { sheet: 'ui2', col: 24, row: 6 },
  check: { sheet: 'ui2', col: 9, row: 23 },
  cross: { sheet: 'ui2', col: 9, row: 22 },
  sound_on: { sheet: 'ui2', col: 21, row: 0 },
  sound_off: { sheet: 'ui2', col: 22, row: 0 },
  search: { sheet: 'ui2', col: 14, row: 9 },
  monitor: { sheet: 'ui2', col: 19, row: 3 },
  bulb: { sheet: 'ui2', col: 12, row: 0 },
  plant: { sheet: 'ui2', col: 14, row: 3 },
  bag: { sheet: 'ui2', col: 14, row: 2 },
  // UI_16x16.png (288x256, 气泡图标位于 y=10 和 y=42 的 16x16 区域)
  bubble_heart: { sheet: 'emotes', px: 6 * 16, py: 10 },
  bubble_alert: { sheet: 'emotes', px: 10 * 16, py: 10 },
  bubble_skull: { sheet: 'emotes', px: 17 * 16, py: 10 },
  bubble_music: { sheet: 'emotes', px: 12 * 16, py: 10 },
  bubble_spark: { sheet: 'emotes', px: 5 * 16, py: 42 },
  bubble_money: { sheet: 'emotes', px: 7 * 16, py: 42 },
  bubble_sweat: { sheet: 'emotes', px: 15 * 16, py: 42 },
  bubble_mail: { sheet: 'emotes', px: 16 * 16, py: 42 },
  // 独立 16x16 级精灵图
  shield: { sheet: 'single', src: SHIELD_SPRITE_URL },
  pack: { sheet: 'single', src: './assets/pixel/packs/pack_birth.png' },
  dice: { sheet: 'dice', src: DICE_NORMAL_URL },
};

interface PixelIconProps {
  name: PixelIconName;
  /** 显示像素尺寸（推荐 16 / 20 / 24 / 32 等整倍数） */
  size?: number;
  className?: string;
  title?: string;
}

/**
 * 零 Emoji 像素图集裁切图标组件，统一从 Modern_UI_Style_2 / UI_16x16 / 自绘 16x16 精灵表渲染
 */
export function PixelIcon({ name, size = 16, className = '', title }: PixelIconProps) {
  const spec = ICON_SPECS[name];

  if (spec.sheet === 'single' && spec.src) {
    return (
      <img
        src={spec.src}
        alt={title ?? name}
        title={title}
        width={size}
        height={size}
        draggable={false}
        className={`game-sprite pixelated inline-block shrink-0 object-contain ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }

  if (spec.sheet === 'dice') {
    // 取 dice_normal.png 第 5 帧 (6点, 24x24, 整图 144x24)
    const scale = size / 24;
    return (
      <span
        role="img"
        aria-label={title ?? 'dice'}
        title={title}
        className={`pixelated inline-block shrink-0 ${className}`}
        style={{
          width: size,
          height: size,
          backgroundImage: `url(${DICE_NORMAL_URL})`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${144 * scale}px ${24 * scale}px`,
          backgroundPosition: `${-120 * scale}px 0px`,
        }}
      />
    );
  }

  const sheetUrl = spec.sheet === 'ui2' ? UI_SPRITES.style2 : UI_SPRITES.emotes;
  const sheetW = spec.sheet === 'ui2' ? 784 : 288;
  const sheetH = spec.sheet === 'ui2' ? 544 : 256;
  // 严格整数像素倍率（1x = 16px, 2x = 32px），外层居中，彻底杜绝非等比/小数缩放
  const scale = Math.max(1, Math.round(size / 16));
  const renderPx = 16 * scale;
  const srcX = spec.px ?? (spec.col ?? 0) * 16;
  const srcY = spec.py ?? (spec.row ?? 0) * 16;
  const bx = -srcX * scale;
  const by = -srcY * scale;

  return (
    <span
      role="img"
      aria-label={title ?? name}
      title={title}
      className={`inline-flex shrink-0 items-center justify-center align-middle ${className}`}
      style={{ width: Math.max(size, renderPx), height: Math.max(size, renderPx) }}
    >
      <span
        className="pixelated block shrink-0"
        style={{
          width: renderPx,
          height: renderPx,
          backgroundImage: `url(${sheetUrl})`,
          backgroundRepeat: 'no-repeat',
          backgroundSize: `${sheetW * scale}px ${sheetH * scale}px`,
          backgroundPosition: `${bx}px ${by}px`,
        }}
      />
    </span>
  );
}
