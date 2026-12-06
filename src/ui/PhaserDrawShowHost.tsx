import { useEffect, useRef } from 'react';
import type Phaser from 'phaser';
import type { RenderStyle } from '../game/core/types';
import { createDrawShowGame } from '../game/phaser/createDrawShowGame';

interface PhaserDrawShowHostProps {
  renderStyle: RenderStyle;
  className?: string;
}

/**
 * 开卡弹窗内的 Phaser 4 轻量演出舞台容器（撕包、稀有度光效、免死碎盾、6 面骰子）
 */
export function PhaserDrawShowHost({
  renderStyle,
  className = '',
}: PhaserDrawShowHostProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const game = createDrawShowGame({ parent: el, renderStyle });
    gameRef.current = game;

    return () => {
      game.destroy(true);
      gameRef.current = null;
    };
    // 仅在弹窗挂载时创建，后续演出指令全走 gameEventBus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="phaser-draw-show-host"
      className={`relative w-full overflow-hidden rounded-2xl border border-slate-700/90 bg-slate-950 ${className}`}
    />
  );
}
