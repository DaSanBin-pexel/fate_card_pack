import Phaser from 'phaser';
import type {
  AnimationSpeed,
  CharacterMoodState,
  GenderStyle,
  LifeStage,
  RenderStyle,
} from '../core/types';
import {
  ASSETS_MANIFEST,
  CHARACTER_ASSET_KEY_BY_STAGE,
  ROOM_ASSET_URLS,
  UI_SPRITES,
  type RoomSceneKey,
} from '../assets/manifest';
import { gameEventBus } from '../bridge/eventBus';
import { generateCharacterDNA } from '../pixel/characterDNA';
import {
  buildCharacterSpriteCanvas,
  ensurePhaserCharacterSpritesheet,
} from '../pixel/characterCompositor';

export interface StageSceneInitData {
  stage: LifeStage;
  moodState: CharacterMoodState;
  age: number;
  renderStyle: RenderStyle;
  animSpeed?: AnimationSpeed;
  appearanceSeed?: number;
  genderStyle?: GenderStyle;
  isSick?: boolean;
  homeRoomKey?: RoomSceneKey;
}

interface HomeRoomFraming {
  /** 镜头对准的房间原生像素中心点 */
  focusX: number;
  focusY: number;
  /** 镜头基准取景框（原生 16x16 像素单位），用于计算统一缩放比 */
  viewW: number;
  viewH: number;
  /** 主角脚底在房间原生坐标系中的站位 */
  playerX: number;
  playerY: number;
}

const HOME_ROOM_FRAMING: Record<'room_home' | 'room_condo' | 'room_japanese', HomeRoomFraming> = {
  // room_home (224x214)：取景聚焦于上半部温馨起居室（木地板+壁炉+床+窗）
  room_home: {
    focusX: 112,
    focusY: 78,
    viewW: 156,
    viewH: 108,
    playerX: 112,
    playerY: 98,
  },
  // room_condo (224x96)：取景聚焦于公寓客厅通道中央
  room_condo: {
    focusX: 112,
    focusY: 50,
    viewW: 164,
    viewH: 96,
    playerX: 112,
    playerY: 66,
  },
  // room_japanese (304x214)：取景聚焦于中央和室榻榻米会客区
  room_japanese: {
    focusX: 146,
    focusY: 114,
    viewW: 168,
    viewH: 112,
    playerX: 146,
    playerY: 132,
  },
};

/**
 * 主界面主角小家像素舞台
 * 房间底图、阴影、主角、表情气泡全部置于同一个 worldContainer 的原生 16x16 像素坐标系下，
 * 页面缩放或尺寸变化时统一缩放 worldContainer，确保人物与场景永远 1:1 严格同步缩放。
 */
export class StageScene extends Phaser.Scene {
  private currentStage: LifeStage = 'child';
  private currentMood: CharacterMoodState = 'normal';
  private currentRenderStyle: RenderStyle = ASSETS_MANIFEST.renderStyle;
  private animSpeed: AnimationSpeed = 'normal';
  private appearanceSeed = 1024;
  private genderStyle: GenderStyle = 'auto';
  private isSick = false;
  private homeRoomKey: RoomSceneKey = 'room_home';

  private bgGraphics!: Phaser.GameObjects.Graphics;
  private worldContainer!: Phaser.GameObjects.Container;
  private roomImage: Phaser.GameObjects.Image | null = null;
  private shadowEllipse!: Phaser.GameObjects.Ellipse;
  private characterSprite: Phaser.GameObjects.Sprite | null = null;
  private emoteSprite: Phaser.GameObjects.Sprite | null = null;
  private fxLayer!: Phaser.GameObjects.Container;
  private actionTween: Phaser.Tweens.Tween | null = null;
  private moodTimer: Phaser.Time.TimerEvent | null = null;
  private renderToken = 0;

  private worldScale = 2;
  private playerWorldX = 112;
  private playerWorldY = 98;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super('StageScene');
  }

  init(data?: Partial<StageSceneInitData>): void {
    if (data?.stage) this.currentStage = data.stage;
    if (data?.moodState) this.currentMood = data.moodState;
    if (data?.renderStyle) this.currentRenderStyle = data.renderStyle;
    if (data?.animSpeed) this.animSpeed = data.animSpeed;
    if (typeof data?.appearanceSeed === 'number') this.appearanceSeed = data.appearanceSeed;
    if (data?.genderStyle) this.genderStyle = data.genderStyle;
    if (typeof data?.isSick === 'boolean') this.isSick = data.isSick;
    if (data?.homeRoomKey) this.homeRoomKey = data.homeRoomKey;
  }

  preload(): void {
    const homeRooms: RoomSceneKey[] = ['room_home', 'room_condo', 'room_japanese'];
    homeRooms.forEach((key) => {
      if (!this.textures.exists(key)) {
        this.load.image(key, ROOM_ASSET_URLS[key]);
      }
    });
    if (!this.textures.exists('ui_emotes')) {
      this.load.spritesheet('ui_emotes', UI_SPRITES.emotes, {
        frameWidth: 16,
        frameHeight: 32,
      });
    }
  }

  create(): void {
    this.bgGraphics = this.add.graphics().setDepth(0);
    // 统一世界容器：所有房间底图、角色、粒子都在同一原生 16x16 坐标系内（子物体全部 scale = 1）
    this.worldContainer = this.add.container(0, 0).setDepth(5);
    this.fxLayer = this.add.container(0, 0);
    this.shadowEllipse = this.add.ellipse(0, 0, 12, 4, 0x2a2a3a, 0.32);
    this.worldContainer.add([this.shadowEllipse, this.fxLayer]);

    this.rebuildRoomBackdrop();
    this.updateWorldTransform();
    void this.renderProceduralCharacter();
    this.restartMoodAmbientFx();

    this.scale.on('resize', this.handleResize, this);

    this.unsubscribers.push(
      gameEventBus.on('stage:updateCharacter', (payload) => {
        const prevKey = `${this.currentStage}_${this.appearanceSeed}_${this.genderStyle}_${this.isSick}_${this.homeRoomKey}`;
        const moodChanged = payload.moodState !== this.currentMood;
        this.currentStage = payload.stage;
        this.currentMood = payload.moodState;
        if (typeof payload.appearanceSeed === 'number') {
          this.appearanceSeed = payload.appearanceSeed;
        }
        if (payload.genderStyle) this.genderStyle = payload.genderStyle;
        if (typeof payload.isSick === 'boolean') this.isSick = payload.isSick;
        if (payload.homeRoomKey && payload.homeRoomKey !== this.homeRoomKey) {
          this.homeRoomKey = payload.homeRoomKey;
          this.rebuildRoomBackdrop();
          this.updateWorldTransform();
        }
        const nextKey = `${this.currentStage}_${this.appearanceSeed}_${this.genderStyle}_${this.isSick}_${this.homeRoomKey}`;
        if (prevKey !== nextKey) {
          void this.renderProceduralCharacter();
        }
        if (prevKey !== nextKey || moodChanged) {
          this.restartMoodAmbientFx();
          if (moodChanged) {
            this.playActionAnimation(payload.moodState === 'sick' ? 'shiver' : 'bounce');
          }
        }
        gameEventBus.emit('stage:characterChanged', {
          stage: this.currentStage,
          moodState: this.currentMood,
          assetKey: CHARACTER_ASSET_KEY_BY_STAGE[this.currentStage],
          usedPlaceholder: false,
        });
      }),
      gameEventBus.on('stage:playAction', ({ action }) => {
        this.playActionAnimation(action);
      }),
      gameEventBus.on('stage:setRenderStyle', ({ renderStyle }) => {
        this.currentRenderStyle = renderStyle;
        this.applyCanvasRenderStyle(renderStyle);
      }),
      gameEventBus.on('stage:setAnimSpeed', ({ animSpeed }) => {
        this.animSpeed = animSpeed;
      }),
    );

    this.applyCanvasRenderStyle(this.currentRenderStyle);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);

    gameEventBus.emit('stage:ready', {
      rendererType: this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas',
      activeKey: CHARACTER_ASSET_KEY_BY_STAGE[this.currentStage],
      usedPlaceholder: false,
      renderStyle: this.currentRenderStyle,
    });
  }

  private getFraming(): HomeRoomFraming {
    if (this.homeRoomKey === 'room_condo') return HOME_ROOM_FRAMING.room_condo;
    if (this.homeRoomKey === 'room_japanese') return HOME_ROOM_FRAMING.room_japanese;
    return HOME_ROOM_FRAMING.room_home;
  }

  private speedFactor(): number {
    return this.animSpeed === 'fast' ? 0.45 : 1;
  }

  private rebuildRoomBackdrop(): void {
    const framing = this.getFraming();
    this.playerWorldX = framing.playerX;
    this.playerWorldY = framing.playerY;

    if (this.roomImage) {
      this.roomImage.destroy();
      this.roomImage = null;
    }

    if (this.textures.exists(this.homeRoomKey)) {
      const img = this.add.image(0, 0, this.homeRoomKey).setOrigin(0, 0);
      this.worldContainer.addAt(img, 0);
      this.roomImage = img;
    }

    this.shadowEllipse.setPosition(this.playerWorldX, this.playerWorldY + 1);
    if (this.characterSprite) {
      this.characterSprite.setPosition(this.playerWorldX, this.playerWorldY);
    }
  }

  /**
   * 严格使用整数倍率缩放 worldContainer（2x / 3x / 4x），彻底杜绝非整数采样导致的像素粗细不均与人物歪斜
   */
  private updateWorldTransform(): void {
    const w = Math.max(this.scale.width, 120);
    const h = Math.max(this.scale.height, 120);
    const framing = this.getFraming();

    this.bgGraphics.clear();
    this.bgGraphics.fillStyle(0xd4dceb, 1);
    this.bgGraphics.fillRect(0, 0, w, h);

    // 严格整数缩放（支持大屏 2x ~ 6x 阶梯升级），让每个原生 16x16 像素点永远映射为精确的 N×N 正方形
    const rawScale = Math.max(w / framing.viewW, h / framing.viewH);
    this.worldScale = Math.max(2, Math.min(6, Math.round(rawScale)));
    this.worldContainer.setScale(this.worldScale);

    // 将镜头中心 (focusX, focusY) 精确对齐至画布中央，并对齐整数像素坐标
    let tx = w / 2 - framing.focusX * this.worldScale;
    let ty = h / 2 - framing.focusY * this.worldScale;
    if (this.roomImage) {
      const rw = this.roomImage.width * this.worldScale;
      const rh = this.roomImage.height * this.worldScale;
      if (rw >= w) {
        tx = Phaser.Math.Clamp(tx, w - rw, 0);
      } else {
        tx = (w - rw) / 2;
      }
      if (rh >= h) {
        ty = Phaser.Math.Clamp(ty, h - rh, 0);
      } else {
        ty = (h - rh) / 2;
      }
    }
    this.worldContainer.setPosition(Math.round(tx), Math.round(ty));
  }

  private async renderProceduralCharacter(): Promise<void> {
    const token = ++this.renderToken;
    const dna = generateCharacterDNA(this.appearanceSeed, this.genderStyle);
    const { plan, promise } = buildCharacterSpriteCanvas(dna, this.currentStage, {
      isSick: this.isSick,
    });
    const canvas = await promise;
    if (token !== this.renderToken || !this.scene.isActive()) return;

    const texKey = ensurePhaserCharacterSpritesheet(
      this,
      plan.cacheKey,
      canvas,
      plan.frameWidth,
      plan.frameHeight,
    );

    if (this.characterSprite) {
      this.characterSprite.destroy();
      this.characterSprite = null;
    }

    // 人物以原生 scale = 1、整数原点 (0.5, 1) 放进 worldContainer，彻底避免半像素偏移
    const sprite = this.add
      .sprite(Math.round(this.playerWorldX), Math.round(this.playerWorldY), texKey, 42)
      .setOrigin(0.5, 1)
      .setScale(1)
      .setInteractive({ useHandCursor: true });

    sprite.on('pointerdown', () => this.onCharacterPointerDown());
    this.characterSprite = sprite;
    this.worldContainer.add(sprite);
    this.worldContainer.bringToTop(this.fxLayer);

    const animKey = `${texKey}_idle_down`;
    if (!this.anims.exists(animKey)) {
      this.anims.create({
        key: animKey,
        frames: this.anims.generateFrameNumbers(texKey, { start: 42, end: 47 }),
        frameRate: this.currentMood === 'aging' ? 4 : 6,
        repeat: -1,
      });
    }
    sprite.play(animKey);
  }

  private showEmoteBubble(frameIndex: number, durationMs = 1300): void {
    if (!this.textures.exists('ui_emotes')) return;
    if (this.emoteSprite) {
      this.emoteSprite.destroy();
      this.emoteSprite = null;
    }
    const ex = this.playerWorldX + 10;
    const ey = this.playerWorldY - 30;
    const emote = this.add.sprite(ex, ey, 'ui_emotes', frameIndex).setScale(1);
    this.fxLayer.add(emote);
    this.emoteSprite = emote;

    this.tweens.add({
      targets: emote,
      y: ey - 6,
      duration: Math.round(220 * this.speedFactor()),
      ease: 'Stepped',
      easeParams: [4],
      onComplete: () => {
        this.time.delayedCall(Math.round(durationMs * this.speedFactor()), () => {
          if (emote.active) {
            emote.destroy();
            if (this.emoteSprite === emote) this.emoteSprite = null;
          }
        });
      },
    });
  }

  private restartMoodAmbientFx(): void {
    if (this.moodTimer) {
      this.moodTimer.remove(false);
      this.moodTimer = null;
    }
    this.fxLayer.removeAll(true);

    if (this.currentMood === 'normal') return;

    const delay = this.currentMood === 'happy' ? 1400 : 1700;
    this.moodTimer = this.time.addEvent({
      delay,
      loop: true,
      callback: () => this.spawnMoodEmote(),
    });
    this.spawnMoodEmote();
  }

  private spawnMoodEmote(): void {
    if (!this.textures.exists('ui_emotes')) return;
    const offsetX = Phaser.Math.Between(-12, 12);
    const startY = this.playerWorldY - 28;

    let frame = 23;
    if (this.currentMood === 'happy') frame = Phaser.Math.RND.pick([6, 12, 23]);
    else if (this.currentMood === 'sick') frame = 33;
    else if (this.currentMood === 'aging') frame = 11;

    const icon = this.add.sprite(this.playerWorldX + offsetX, startY, 'ui_emotes', frame).setScale(1);
    this.fxLayer.add(icon);
    this.tweens.add({
      targets: icon,
      y: startY - 12,
      alpha: 0,
      duration: 1100,
      ease: 'Stepped',
      easeParams: [6],
      onComplete: () => icon.destroy(),
    });
  }

  private spawnPixelSquares(color: number, count: number): void {
    const cx = this.playerWorldX;
    const cy = this.playerWorldY - 14;
    const dur = Math.round(480 * this.speedFactor());

    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Phaser.Math.FloatBetween(-0.2, 0.2);
      const dist = Phaser.Math.Between(14, 28);
      const sq = this.add.rectangle(cx, cy, 3, 3, color, 1);
      sq.setStrokeStyle(0.5, 0x2a2a3a, 1);
      this.fxLayer.add(sq);
      this.tweens.add({
        targets: sq,
        x: Math.round(cx + Math.cos(angle) * dist),
        y: Math.round(cy + Math.sin(angle) * dist),
        alpha: 0,
        duration: dur,
        ease: 'Stepped',
        easeParams: [6],
        onComplete: () => sq.destroy(),
      });
    }
  }

  private playActionAnimation(action: 'bounce' | 'celebrate' | 'shiver'): void {
    if (!this.characterSprite) return;
    const target = this.characterSprite;

    if (this.actionTween) {
      this.actionTween.stop();
      this.actionTween = null;
    }
    target.setPosition(this.playerWorldX, this.playerWorldY);
    target.setScale(1);
    const f = this.speedFactor();

    if (action === 'bounce') {
      this.showEmoteBubble(6, 900);
      this.actionTween = this.tweens.add({
        targets: target,
        y: this.playerWorldY - 6,
        duration: Math.max(70, Math.round(130 * f)),
        yoyo: true,
        ease: 'Stepped',
        easeParams: [3],
        onComplete: () => {
          target.setY(this.playerWorldY);
          this.actionTween = null;
        },
      });
    } else if (action === 'celebrate') {
      this.showEmoteBubble(23, 1300);
      this.spawnPixelSquares(0xfeea84, 10);
      this.actionTween = this.tweens.add({
        targets: target,
        y: this.playerWorldY - 8,
        duration: Math.max(60, Math.round(120 * f)),
        yoyo: true,
        repeat: 1,
        ease: 'Stepped',
        easeParams: [3],
        onComplete: () => {
          target.setY(this.playerWorldY);
          this.actionTween = null;
        },
      });
    } else if (action === 'shiver') {
      this.showEmoteBubble(33, 1200);
      this.spawnPixelSquares(0xda424e, 6);
      this.actionTween = this.tweens.add({
        targets: target,
        x: this.playerWorldX + 3,
        duration: Math.max(35, Math.round(55 * f)),
        yoyo: true,
        repeat: 4,
        onComplete: () => {
          target.setX(this.playerWorldX);
          this.actionTween = null;
        },
      });
    }
  }

  private onCharacterPointerDown(): void {
    this.playActionAnimation('bounce');
    gameEventBus.emit('stage:characterClicked', {
      stage: this.currentStage,
      timestamp: Date.now(),
    });
  }

  private applyCanvasRenderStyle(renderStyle: RenderStyle): void {
    const canvas = this.game.canvas;
    if (!canvas) return;
    canvas.style.imageRendering = renderStyle === 'pixel' ? 'pixelated' : 'auto';
  }

  private handleResize(): void {
    this.updateWorldTransform();
  }

  private cleanup(): void {
    this.scale.off('resize', this.handleResize, this);
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
    if (this.actionTween) {
      this.actionTween.stop();
      this.actionTween = null;
    }
    if (this.moodTimer) {
      this.moodTimer.remove(false);
      this.moodTimer = null;
    }
  }
}
