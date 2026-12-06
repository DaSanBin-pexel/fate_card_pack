import { useEffect, useRef, useState } from 'react';
import type Phaser from 'phaser';
import type { RoomStageInitData } from '../game/phaser/RoomStageScene';
import { createRoomGame } from '../game/phaser/createRoomGame';
import { gameEventBus } from '../game/bridge/eventBus';

interface PhaserRoomHostProps {
  data: RoomStageInitData;
  className?: string;
}

interface OverlayTag {
  id: string;
  label: string;
  isPlayer: boolean;
  x: number;
  y: number;
}

/**
 * 二级界面左侧 Phaser 4 俯视角动态微缩互动房容器
 * 房间与像素人物由 Phaser WebGL 严格整数倍渲染；姓名标牌与气泡文案由 DOM 原生 12px FusionPixel 覆盖层渲染，确保文字绝对锐利清晰。
 */
export function PhaserRoomHost({ data, className = '' }: PhaserRoomHostProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const [overlay, setOverlay] = useState<{ tags: OverlayTag[]; callout: string | null }>({
    tags: [],
    callout: null,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const offOverlay = gameEventBus.on('roomStage:overlaySync', (payload) => {
      setOverlay(payload);
    });

    const game = createRoomGame({
      parent: el,
      initialData: data,
    });
    gameRef.current = game;

    return () => {
      offOverlay();
      game.destroy(true);
      gameRef.current = null;
    };
    // 仅在挂载/卸载时管理生命周期，后续切换房间和 NPC 通过 eventBus 同步
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const npcSignature = data.npcs.map((n) => `${n.id}:${n.age}`).join(',');

  useEffect(() => {
    gameEventBus.emit('roomStage:update', {
      roomKey: data.roomKey,
      roomLabel: data.roomLabel,
      stage: data.stage,
      age: data.age,
      isSick: data.isSick,
      appearanceSeed: data.appearanceSeed,
      genderStyle: data.genderStyle,
      npcs: data.npcs,
      showDoctorNpc: data.showDoctorNpc,
    });
  }, [
    data.roomKey,
    data.roomLabel,
    data.stage,
    data.age,
    data.isSick,
    data.appearanceSeed,
    data.genderStyle,
    data.showDoctorNpc,
    npcSignature,
  ]);

  return (
    <div
      data-testid="phaser-room-host"
      className={`pixel-inset relative w-full overflow-hidden ${className}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* 原生 DOM 12px 像素字覆盖层：彻底避免 Canvas/WebGL 文字抗锯齿糊字 */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {overlay.callout && (
          <div className="absolute top-2 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap border-2 border-[#2a2a3a] bg-white px-2.5 py-1 text-[12px] leading-none font-bold text-[#24293d] shadow-[2px_2px_0_rgba(42,42,58,0.28)]">
            {overlay.callout}
          </div>
        )}
        {overlay.tags.map((tag) => (
          <span
            key={tag.id}
            style={{ left: tag.x, top: tag.y }}
            className={`absolute z-10 -translate-x-1/2 whitespace-nowrap border border-[#2a2a3a] px-1.5 py-0.5 text-[12px] leading-none font-normal ${
              tag.isPlayer
                ? 'bg-[#2e56a8] text-[#fef5d4]'
                : 'bg-[#2a2a3a] text-white'
            }`}
          >
            {tag.label}
          </span>
        ))}
      </div>
    </div>
  );
}
