import { useEffect, useRef } from 'react';
import type Phaser from 'phaser';
import type {
  CharacterMoodState,
  GenderStyle,
  LifeStage,
  RenderStyle,
} from '../game/core/types';
import type { RoomSceneKey } from '../game/assets/manifest';
import { createStageGame } from '../game/phaser/createStageGame';

interface PhaserStageHostProps {
  initialStage: LifeStage;
  initialMood: CharacterMoodState;
  initialAge: number;
  renderStyle: RenderStyle;
  appearanceSeed: number;
  genderStyle: GenderStyle;
  isSick: boolean;
  homeRoomKey: RoomSceneKey;
  className?: string;
}

/**
 * React 壳层中承载 Phaser 4 主角小家像素舞台的容器组件
 */
export function PhaserStageHost({
  initialStage,
  initialMood,
  initialAge,
  renderStyle,
  appearanceSeed,
  genderStyle,
  isSick,
  homeRoomKey,
  className = '',
}: PhaserStageHostProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Phaser.Game | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const game = createStageGame({
      parent: el,
      renderStyle,
      initialData: {
        stage: initialStage,
        moodState: initialMood,
        age: initialAge,
        renderStyle,
        appearanceSeed,
        genderStyle,
        isSick,
        homeRoomKey,
      },
    });
    gameRef.current = game;

    return () => {
      game.destroy(true);
      gameRef.current = null;
    };
    // 仅在挂载/卸载时创建销毁 Phaser 实例，后续状态切换全部走 eventBus
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={containerRef}
      data-testid="phaser-stage-host"
      className={`pixel-inset relative w-full overflow-hidden ${className}`}
    />
  );
}
