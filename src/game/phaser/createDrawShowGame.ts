import Phaser from 'phaser';
import type { RenderStyle } from '../core/types';
import { ASSETS_MANIFEST } from '../assets/manifest';
import { DrawShowScene } from './DrawShowScene';

export interface CreateDrawShowGameOptions {
  parent: HTMLElement;
  renderStyle?: RenderStyle;
}

export function createDrawShowGame(options: CreateDrawShowGameOptions): Phaser.Game {
  const renderStyle = options.renderStyle ?? ASSETS_MANIFEST.renderStyle;
  const width = Math.max(options.parent.clientWidth || 520, 220);
  const height = Math.max(options.parent.clientHeight || 168, 120);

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

  game.scene.add('DrawShowScene', DrawShowScene, true, { renderStyle });
  return game;
}
