import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GenderStyle, LifeStage } from '../../game/core/types';
import {
  generateCharacterDNA,
  type CharacterDNA,
} from '../../game/pixel/characterDNA';
import {
  buildCharacterSpriteCanvas,
  buildPortraitSheetCanvas,
} from '../../game/pixel/characterCompositor';
import { PixelIcon, type PixelIconName } from './PixelIcon';

/* ==================== 像素分段进度条 ==================== */
interface PixelStatBarProps {
  icon: PixelIconName;
  label: string;
  value: number;
  max?: number;
  fillColor: string;
  hiColor: string;
  darkColor: string;
  labelColor?: string;
}

export function PixelStatBar({
  icon,
  label,
  value,
  max = 100,
  fillColor,
  hiColor,
  darkColor,
  labelColor = 'text-[#24293d]',
}: PixelStatBarProps) {
  const pct = Math.max(0, Math.min(100, Math.round((value / Math.max(1, max)) * 100)));
  return (
    <div className="flex items-center gap-2">
      <div className={`flex w-16 shrink-0 items-center gap-1.5 text-xs font-bold ${labelColor}`}>
        <PixelIcon name={icon} size={16} />
        <span>{label}</span>
      </div>
      <div className="relative h-4 flex-1 border-2 border-[#2a2a3a] bg-[#cfd8e8] shadow-[inset_2px_2px_0_#9ba7c2]">
        <div
          className="h-full transition-[width] duration-200"
          style={{
            width: `${pct}%`,
            backgroundColor: fillColor,
            boxShadow:
              pct > 0
                ? `inset 0 2px 0 ${hiColor}, inset 0 -2px 0 ${darkColor}`
                : undefined,
          }}
        />
        {/* 像素刻度分段线（每 20% 一道细刻度） */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'linear-gradient(to right, transparent calc(20% - 1px), rgba(42,42,58,0.22) calc(20% - 1px), rgba(42,42,58,0.22) 20%, transparent 20%)',
            backgroundSize: '100% 100%',
          }}
        />
      </div>
      <span className="w-14 shrink-0 text-right text-xs font-bold tabular-nums text-[#24293d]">
        {max === 100 ? value : `${value}/${max}`}
      </span>
    </div>
  );
}

/* ==================== 像素弹窗通用外壳 ==================== */
interface PixelModalShellProps {
  title: string;
  subtitle?: string;
  icon?: PixelIconName;
  onClose?: () => void;
  closeTestId?: string;
  maxWidthClass?: string;
  headerRight?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  testId?: string;
}

export function PixelModalShell({
  title,
  subtitle,
  icon,
  onClose,
  closeTestId,
  maxWidthClass = 'max-w-2xl',
  headerRight,
  children,
  footer,
  testId,
}: PixelModalShellProps) {
  return (
    <div
      data-testid={testId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2233]/70 p-3 sm:p-4"
    >
      <div
        className={`pixel-window flex max-h-[92vh] w-full flex-col overflow-hidden ${maxWidthClass}`}
      >
        {/* 复古像素窗体顶栏 */}
        <div className="pixel-titlebar flex items-center justify-between gap-2 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            {icon && <PixelIcon name={icon} size={18} />}
            <div className="min-w-0">
              <h2 className="truncate text-sm sm:text-base font-bold tracking-wide text-white">
                {title}
              </h2>
              {subtitle && (
                <p className="truncate text-[11px] text-[#cfd8ee]">{subtitle}</p>
              )}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerRight}
            {onClose && (
              <button
                type="button"
                data-testid={closeTestId}
                onClick={onClose}
                className="pixel-btn pixel-btn-default h-7 w-7 p-0"
                title="关闭"
              >
                <PixelIcon name="cross" size={14} />
              </button>
            )}
          </div>
        </div>

        {/* 主内容滚动区 */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">{children}</div>

        {/* 可选底部栏 */}
        {footer && (
          <div className="border-t-2 border-[#2a2a3a] bg-[#d8e0ef] px-3.5 py-2.5 sm:px-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==================== 程序化像素大头贴（带眨眼动画） ==================== */
interface PixelPortraitProps {
  dna?: CharacterDNA;
  seed?: number | string;
  genderStyle?: GenderStyle;
  stage: LifeStage;
  isSick?: boolean;
  /** 像素显示大小（建议 32 / 48 / 64） */
  size?: number;
  animated?: boolean;
  grayscale?: boolean;
  className?: string;
}

export function PixelPortrait({
  dna,
  seed,
  genderStyle = 'auto',
  stage,
  isSick = false,
  size = 48,
  animated = true,
  grayscale = false,
  className = '',
}: PixelPortraitProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sheetCanvas, setSheetCanvas] = useState<HTMLCanvasElement | null>(null);
  const resolvedDna = dna ?? generateCharacterDNA(seed ?? 1024, genderStyle);

  useEffect(() => {
    let active = true;
    const { promise } = buildPortraitSheetCanvas(resolvedDna, stage, { isSick });
    promise.then((c) => {
      if (active) setSheetCanvas(c);
    });
    return () => {
      active = false;
    };
  }, [resolvedDna.seed, resolvedDna.genderBucket, stage, isSick]);

  useEffect(() => {
    const target = canvasRef.current;
    if (!target || !sheetCanvas) return;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    // 帧序：大部分时间停在第 0 帧，偶尔眨眼（帧 2 -> 0）
    const drawFrame = (frameIdx: number) => {
      ctx.clearRect(0, 0, 32, 32);
      ctx.drawImage(sheetCanvas, frameIdx * 32, 0, 32, 32, 0, 0, 32, 32);
    };
    drawFrame(0);

    if (!animated) return;
    const seq = [0, 0, 0, 0, 0, 0, 2, 0, 0, 1, 0];
    let step = (resolvedDna.seed % seq.length);
    const timer = window.setInterval(() => {
      step = (step + 1) % seq.length;
      drawFrame(seq[step]);
    }, 360);
    return () => window.clearInterval(timer);
  }, [sheetCanvas, animated, resolvedDna.seed]);

  // 32x32 头像强制按整数倍率（1x=32px 或 2x=64px）渲染，外框按 box-sizing 补 4px 边框，避免非整数缩放畸变
  const intScale = size >= 54 ? 2 : 1;
  const innerPx = intScale * 32;
  const outerPx = Math.max(size, innerPx + 4);

  return (
    <div
      className={`pixel-inset relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#dce5f5] ${
        grayscale ? 'grayscale opacity-75' : ''
      } ${className}`}
      style={{ width: outerPx, height: outerPx }}
    >
      <canvas
        ref={canvasRef}
        width={32}
        height={32}
        className="pixelated shrink-0"
        style={{ width: innerPx, height: innerPx }}
      />
    </div>
  );
}

/* ==================== 程序化像素全身小人（实时待机帧动画） ==================== */
interface PixelCharacterSpriteProps {
  dna?: CharacterDNA;
  seed?: number | string;
  genderStyle?: GenderStyle;
  stage: LifeStage;
  isSick?: boolean;
  forceOutfit?: string;
  /** 整数放大倍数（默认 3x => 48x96） */
  scale?: number;
  animated?: boolean;
  className?: string;
}

export function PixelCharacterSprite({
  dna,
  seed,
  genderStyle = 'auto',
  stage,
  isSick = false,
  forceOutfit,
  scale = 3,
  animated = true,
  className = '',
}: PixelCharacterSpriteProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [sheetCanvas, setSheetCanvas] = useState<HTMLCanvasElement | null>(null);
  const resolvedDna = dna ?? generateCharacterDNA(seed ?? 1024, genderStyle);

  useEffect(() => {
    let active = true;
    const { promise } = buildCharacterSpriteCanvas(resolvedDna, stage, {
      isSick,
      forceOutfit,
    });
    promise.then((c) => {
      if (active) setSheetCanvas(c);
    });
    return () => {
      active = false;
    };
  }, [resolvedDna.seed, resolvedDna.genderBucket, stage, isSick, forceOutfit]);

  useEffect(() => {
    const target = canvasRef.current;
    if (!target || !sheetCanvas) return;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    // Row 1 (y=32), cols 18..23 是朝下呼吸待机 6 帧
    const drawFrame = (col: number, row: number) => {
      ctx.clearRect(0, 0, 16, 32);
      ctx.drawImage(sheetCanvas, col * 16, row * 32, 16, 32, 0, 0, 16, 32);
    };
    drawFrame(18, 1);

    if (!animated) return;
    let f = 0;
    const timer = window.setInterval(() => {
      f = (f + 1) % 6;
      drawFrame(18 + f, 1);
    }, 180);
    return () => window.clearInterval(timer);
  }, [sheetCanvas, animated]);

  return (
    <canvas
      ref={canvasRef}
      width={16}
      height={32}
      className={`pixelated inline-block shrink-0 ${className}`}
      style={{ width: 16 * scale, height: 32 * scale }}
    />
  );
}
