import Phaser from 'phaser';
import type { RenderStyle } from '../core/types';
import { ASSETS_MANIFEST } from '../assets/manifest';
import { StageScene, type StageSceneInitData } from './StageScene';

export interface CreateStageGameOptions {
  parent: HTMLElement;
  initialData: StageSceneInitData;
  renderStyle?: RenderStyle;
}

/**
 * 创建并挂载 Phaser 4 主角小家像素舞台实例
 */
export function createStageGame(options: CreateStageGameOptions): Phaser.Game {
  const renderStyle = options.renderStyle ?? ASSETS_MANIFEST.renderStyle;
  const width = Math.max(options.parent.clientWidth || 320, 200);
  const height = Math.max(options.parent.clientHeight || 240, 180);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: options.parent,
    width,
    height,
    backgroundColor: '#d4dceb',
    pixelArt: renderStyle === 'pixel',
    antialias: renderStyle !== 'pixel',
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [],
  });

  game.scene.add('StageScene', StageScene, true, options.initialData);
  return game;
}
