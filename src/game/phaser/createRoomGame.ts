import Phaser from 'phaser';
import { RoomStageScene, type RoomStageInitData } from './RoomStageScene';

export interface CreateRoomGameOptions {
  parent: HTMLElement;
  initialData: RoomStageInitData;
}

export function createRoomGame(options: CreateRoomGameOptions): Phaser.Game {
  const width = Math.max(options.parent.clientWidth || 280, 180);
  const height = Math.max(options.parent.clientHeight || 220, 170);

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: options.parent,
    width,
    height,
    backgroundColor: '#d4dceb',
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    scale: {
      mode: Phaser.Scale.RESIZE,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [],
  });

  game.scene.add('RoomStageScene', RoomStageScene, true, options.initialData);
  return game;
}
