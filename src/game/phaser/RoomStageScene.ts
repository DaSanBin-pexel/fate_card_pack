import Phaser from 'phaser';
import type { GenderStyle, LifeStage, RenderStyle } from '../core/types';
import {
  ANIMATED_FURNITURE_ASSETS,
  ROOM_ASSET_URLS,
  UI_SPRITES,
  type RoomSceneKey,
} from '../assets/manifest';
import {
  gameEventBus,
  type RoomEmoteKind,
  type RoomNpcDescriptor,
} from '../bridge/eventBus';
import {
  generateCharacterDNA,
  resolveNpcAppearance,
} from '../pixel/characterDNA';
import {
  buildCharacterSpriteCanvas,
  ensurePhaserCharacterSpritesheet,
} from '../pixel/characterCompositor';

export interface RoomStageInitData {
  roomKey: RoomSceneKey;
  roomLabel: string;
  stage: LifeStage;
  age: number;
  isSick: boolean;
  appearanceSeed: number;
  genderStyle: GenderStyle;
  npcs: RoomNpcDescriptor[];
  showDoctorNpc?: boolean;
  renderStyle?: RenderStyle;
}

const EMOTE_FRAME_MAP: Record<RoomEmoteKind, number> = {
  heart: 6,
  alert: 10,
  sleep: 11,
  music: 12,
  question: 8,
  star: 23,
  spark: 23,
  coin: 25,
  sweat: 33,
  mail: 34,
};

interface RoomLayoutSpec {
  /** 镜头对准的原生像素中心与基准取景框 */
  focusX: number;
  focusY: number;
  viewW: number;
  viewH: number;
  /** 主角与 NPC 在房间原生 16x16 坐标系中的站位 */
  playerPos: [number, number];
  npcSlots: Array<[number, number]>;
  doctorPos?: [number, number];
}

const ROOM_LAYOUTS: Record<RoomSceneKey, RoomLayoutSpec> = {
  room_home: {
    focusX: 112,
    focusY: 84,
    viewW: 156,
    viewH: 112,
    playerPos: [112, 102],
    npcSlots: [[80, 102], [144, 102], [112, 128]],
  },
  room_condo: {
    focusX: 112,
    focusY: 48,
    viewW: 156,
    viewH: 96,
    playerPos: [112, 70],
    npcSlots: [[78, 70], [146, 70], [96, 60]],
  },
  room_japanese: {
    focusX: 148,
    focusY: 112,
    viewW: 156,
    viewH: 112,
    playerPos: [148, 134],
    npcSlots: [[112, 134], [184, 134], [148, 104]],
  },
  room_gym: {
    focusX: 96,
    focusY: 56,
    viewW: 156,
    viewH: 112,
    playerPos: [96, 88],
    npcSlots: [[64, 88], [128, 88], [96, 66]],
  },
  room_cafe: {
    focusX: 96,
    focusY: 96,
    viewW: 156,
    viewH: 112,
    playerPos: [96, 120],
    npcSlots: [[66, 120], [126, 120], [96, 98]],
  },
  room_museum: {
    focusX: 128,
    focusY: 114,
    viewW: 156,
    viewH: 112,
    playerPos: [128, 142],
    npcSlots: [[94, 142], [162, 142], [128, 114]],
  },
  room_invest: {
    focusX: 88,
    focusY: 92,
    viewW: 156,
    viewH: 112,
    playerPos: [88, 116],
    npcSlots: [[58, 116], [118, 116], [88, 94]],
  },
  room_classroom: {
    focusX: 112,
    focusY: 82,
    viewW: 156,
    viewH: 112,
    playerPos: [112, 104],
    npcSlots: [[76, 104], [148, 104], [112, 76]],
  },
  room_office: {
    focusX: 112,
    focusY: 86,
    viewW: 156,
    viewH: 112,
    playerPos: [108, 116],
    npcSlots: [[74, 116], [144, 116], [108, 94]],
  },
  room_hospital: {
    focusX: 112,
    focusY: 86,
    viewW: 156,
    viewH: 112,
    playerPos: [118, 114],
    npcSlots: [[88, 120], [148, 120]],
    doctorPos: [72, 74],
  },
  room_park: {
    focusX: 112,
    focusY: 84,
    viewW: 156,
    viewH: 112,
    playerPos: [112, 100],
    npcSlots: [[76, 98], [148, 98], [112, 124]],
  },
};

interface RoomActor {
  id: string;
  name: string;
  isPlayer: boolean;
  sprite: Phaser.GameObjects.Sprite;
  /** 房间原生 16x16 坐标 */
  wx: number;
  wy: number;
}

/**
 * 二级界面左侧 Phaser 4 俯视角动态微缩互动房
 * 房间底图、动态家具、阴影、主角、NPC 与气泡全部放在同一个 worldContainer（原生 16x16 坐标，子物体 scale = 1），
 * 页面缩放时仅缩放 worldContainer，确保人物、家具与房间永远 1:1 严格同比例缩放！
 */
export class RoomStageScene extends Phaser.Scene {
  private currentData!: RoomStageInitData;
  private renderStyle: RenderStyle = 'pixel';

  private bgGraphics!: Phaser.GameObjects.Graphics;
  private worldContainer!: Phaser.GameObjects.Container;
  private roomLayer!: Phaser.GameObjects.Container;
  private actorLayer!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;
  private calloutText: string | null = null;
  private calloutTimer: Phaser.Time.TimerEvent | null = null;
  private actors: RoomActor[] = [];
  private wanderTimer: Phaser.Time.TimerEvent | null = null;
  private renderToken = 0;

  private worldScale = 1.5;
  private roomImage: Phaser.GameObjects.Image | null = null;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super('RoomStageScene');
  }

  init(data: RoomStageInitData): void {
    this.currentData = data;
    this.renderStyle = data.renderStyle ?? 'pixel';
  }

  preload(): void {
    (Object.keys(ROOM_ASSET_URLS) as RoomSceneKey[]).forEach((key) => {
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
    Object.values(ANIMATED_FURNITURE_ASSETS).forEach((item) => {
      if (!this.textures.exists(item.key)) {
        this.load.spritesheet(item.key, item.url, {
          frameWidth: item.frameWidth,
          frameHeight: item.frameHeight,
        });
      }
    });
  }

  create(): void {
    this.bgGraphics = this.add.graphics().setDepth(0);

    // 统一像素世界容器：房间 + 动态家具 + 人物 + 气泡全在原生 16x16 空间中
    this.worldContainer = this.add.container(0, 0).setDepth(5);
    this.roomLayer = this.add.container(0, 0);
    this.actorLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);
    this.worldContainer.add([this.roomLayer, this.actorLayer, this.fxLayer]);

    this.ensureFurnitureAnims();
    this.rebuildRoomVisuals();
    this.updateWorldTransform();
    void this.rebuildActors();
    this.startGentleWander();

    this.scale.on('resize', this.handleResize, this);

    this.unsubscribers.push(
      gameEventBus.on('roomStage:update', (payload) => {
        const roomChanged = payload.roomKey !== this.currentData.roomKey;
        this.currentData = { ...this.currentData, ...payload };
        if (roomChanged) {
          this.rebuildRoomVisuals();
          this.updateWorldTransform();
        }
        void this.rebuildActors();
      }),
      gameEventBus.on('roomStage:playFeedback', (payload) => {
        this.playFeedback(payload.emote, payload.bubbleText, payload.celebrate);
      }),
      gameEventBus.on('stage:setRenderStyle', ({ renderStyle }) => {
        this.renderStyle = renderStyle;
        if (this.game.canvas) {
          this.game.canvas.style.imageRendering =
            renderStyle === 'pixel' ? 'pixelated' : 'auto';
        }
      }),
    );

    if (this.game.canvas) {
      this.game.canvas.style.imageRendering =
        this.renderStyle === 'pixel' ? 'pixelated' : 'auto';
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanup, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanup, this);
  }

  private ensureFurnitureAnims(): void {
    Object.values(ANIMATED_FURNITURE_ASSETS).forEach((item) => {
      const animKey = `${item.key}_loop`;
      if (this.textures.exists(item.key) && !this.anims.exists(animKey)) {
        this.anims.create({
          key: animKey,
          frames: this.anims.generateFrameNumbers(item.key, {
            start: 0,
            end: item.frameCount - 1,
          }),
          frameRate: item.key === 'anim_butterfly' ? 6 : 4,
          repeat: -1,
        });
      }
    });
  }

  private rebuildRoomVisuals(): void {
    this.roomLayer.removeAll(true);
    this.roomImage = null;

    const key = this.currentData.roomKey;
    if (this.textures.exists(key)) {
      const img = this.add.image(0, 0, key).setOrigin(0, 0);
      this.roomLayer.add(img);
      this.roomImage = img;
      this.addRoomAnimatedProps(key);
    }
  }

  /**
   * 在原生 16x16 房间坐标中摆放动态家具（scale 均为 1，与房间瓦片和人物严格同比例）
   */
  private addRoomAnimatedProps(key: RoomSceneKey): void {
    const placeProp = (
      propKey: keyof typeof ANIMATED_FURNITURE_ASSETS,
      wx: number,
      wy: number,
    ) => {
      const meta = ANIMATED_FURNITURE_ASSETS[propKey];
      if (!this.textures.exists(meta.key)) return;
      const sp = this.add.sprite(wx, wy, meta.key, 0).setScale(1);
      sp.play(`${meta.key}_loop`);
      this.roomLayer.add(sp);
    };

    if (key === 'room_gym') {
      // 叠在 Gym_2 原本跑步机位（原生坐标约 128, 36）
      placeProp('treadmill', 128, 36);
    } else if (key === 'room_cafe') {
      placeProp('coffee', 40, 108);
    } else if (key === 'room_park') {
      placeProp('butterfly', 72, 104);
      placeProp('butterfly', 160, 62);
    } else if (key === 'room_hospital') {
      placeProp('hospitalScreen', 132, 30);
    } else if (key === 'room_japanese') {
      placeProp('candle', 238, 52);
    } else if (key === 'room_home') {
      placeProp('candle', 176, 48);
    }
  }

  /**
   * 严格使用整数倍率缩放 worldContainer（2x / 3x），保证小房间与所有人物/家具零像素畸变、1:1 等比同步缩放
   */
  private updateWorldTransform(): void {
    const w = Math.max(this.scale.width, 140);
    const h = Math.max(this.scale.height, 140);
    const layout = ROOM_LAYOUTS[this.currentData.roomKey] ?? ROOM_LAYOUTS.room_home;

    this.bgGraphics.clear();
    this.bgGraphics.fillStyle(0xd4dceb, 1);
    this.bgGraphics.fillRect(0, 0, w, h);

    // 严格整数缩放因子（支持 1x ~ 5x 随大屏自适应，保证像素零畸变）
    const fitScale = Math.min(w / layout.viewW, h / layout.viewH);
    this.worldScale = Math.max(1, Math.min(5, Math.floor(fitScale) || 1));
    this.worldContainer.setScale(this.worldScale);

    let tx = w / 2 - layout.focusX * this.worldScale;
    let ty = h / 2 - layout.focusY * this.worldScale;
    if (this.roomImage) {
      const rw = this.roomImage.width * this.worldScale;
      const rh = this.roomImage.height * this.worldScale;
      if (rw <= w) tx = (w - rw) / 2;
      else tx = Phaser.Math.Clamp(tx, w - rw, 0);
      if (rh <= h) ty = (h - rh) / 2;
      else ty = Phaser.Math.Clamp(ty, h - rh, 0);
    }
    this.worldContainer.setPosition(Math.round(tx), Math.round(ty));
    this.syncOverlayPositions();
  }

  private syncOverlayPositions(): void {
    const ox = this.worldContainer.x;
    const oy = this.worldContainer.y;
    const tags = this.actors.map((actor) => ({
      id: actor.id,
      label: actor.isPlayer ? '我' : actor.name.slice(0, 4),
      isPlayer: actor.isPlayer,
      x: Math.round(ox + actor.wx * this.worldScale),
      y: Math.round(oy + actor.wy * this.worldScale + 4),
    }));
    gameEventBus.emit('roomStage:overlaySync', {
      tags,
      callout: this.calloutText,
    });
  }

  private async rebuildActors(): Promise<void> {
    const token = ++this.renderToken;
    this.actorLayer.removeAll(true);
    this.actors = [];

    const layout = ROOM_LAYOUTS[this.currentData.roomKey] ?? ROOM_LAYOUTS.room_home;

    // 1. 渲染主角程序化小人（原生 scale = 1）
    const playerDna = generateCharacterDNA(
      this.currentData.appearanceSeed,
      this.currentData.genderStyle,
    );
    const playerPlan = buildCharacterSpriteCanvas(playerDna, this.currentData.stage, {
      isSick: this.currentData.isSick,
    });
    const playerCanvas = await playerPlan.promise;
    if (token !== this.renderToken || !this.scene.isActive()) return;

    const pKey = ensurePhaserCharacterSpritesheet(
      this,
      playerPlan.plan.cacheKey,
      playerCanvas,
      playerPlan.plan.frameWidth,
      playerPlan.plan.frameHeight,
    );
    this.spawnActor('主角', true, pKey, layout.playerPos[0], layout.playerPos[1]);

    // 2. 医院诊室固定站一位穿白大褂的医生 NPC
    if (this.currentData.showDoctorNpc && layout.doctorPos) {
      const docDna = generateCharacterDNA('room_clinic_doctor', 'auto');
      const docPlan = buildCharacterSpriteCanvas(docDna, 'adult', {
        forceOutfit: 'doctor_coat',
      });
      const docCanvas = await docPlan.promise;
      if (token !== this.renderToken || !this.scene.isActive()) return;
      const dKey = ensurePhaserCharacterSpritesheet(
        this,
        docPlan.plan.cacheKey,
        docCanvas,
        docPlan.plan.frameWidth,
        docPlan.plan.frameHeight,
      );
      this.spawnActor('值班医生', false, dKey, layout.doctorPos[0], layout.doctorPos[1]);
    }

    // 3. 渲染室内真实 NPC（最多 3 位）
    const npcsToShow = this.currentData.npcs.slice(0, layout.npcSlots.length);
    for (let i = 0; i < npcsToShow.length; i += 1) {
      const npc = npcsToShow[i];
      const resolved = resolveNpcAppearance(npc);
      const npcPlan = buildCharacterSpriteCanvas(resolved.dna, resolved.stage, {
        forceOutfit: resolved.forceOutfit,
      });
      const npcCanvas = await npcPlan.promise;
      if (token !== this.renderToken || !this.scene.isActive()) return;
      const nKey = ensurePhaserCharacterSpritesheet(
        this,
        npcPlan.plan.cacheKey,
        npcCanvas,
        npcPlan.plan.frameWidth,
        npcPlan.plan.frameHeight,
      );
      const [sx, sy] = layout.npcSlots[i];
      this.spawnActor(npc.name, false, nKey, sx, sy);
    }

    // 按脚底 Y 坐标排序景深，前排小人自然遮挡后排小人
    this.actorLayer.sort('y');
    this.syncOverlayPositions();
  }

  private spawnActor(
    name: string,
    isPlayer: boolean,
    texKey: string,
    wx: number,
    wy: number,
  ): void {
    const shadow = this.add.ellipse(Math.round(wx), Math.round(wy) + 1, 12, 4, 0x2a2a3a, 0.3);
    const sprite = this.add
      .sprite(Math.round(wx), Math.round(wy), texKey, 42)
      .setOrigin(0.5, 1)
      .setScale(1)
      .setInteractive({ useHandCursor: true });

    const idleKey = `${texKey}_idle_down`;
    if (!this.anims.exists(idleKey)) {
      this.anims.create({
        key: idleKey,
        frames: this.anims.generateFrameNumbers(texKey, { start: 42, end: 47 }),
        frameRate: 5,
        repeat: -1,
      });
    }
    sprite.play(idleKey);

    const actor: RoomActor = {
      id: `${isPlayer ? 'player' : 'npc'}_${this.actors.length}_${name}`,
      name,
      isPlayer,
      sprite,
      wx,
      wy,
    };

    sprite.on('pointerdown', () => {
      this.hopActor(actor, isPlayer ? 'spark' : 'heart');
      const quips = isPlayer
        ? ['干劲满满！', '再攒点钱买传奇包~', '今天状态不错！']
        : [`${name}：你好呀！`, `${name}：今天也在努力生活呢`, `${name}：常联系哦！`];
      this.showPixelCallout(Phaser.Math.RND.pick(quips));
      gameEventBus.emit('roomStage:characterClicked', { actorName: name, isPlayer });
    });

    this.actorLayer.add([shadow, sprite]);
    this.actors.push(actor);
  }

  private hopActor(actor: RoomActor, emote: RoomEmoteKind): void {
    this.tweens.add({
      targets: actor.sprite,
      y: actor.wy - 6,
      duration: 110,
      yoyo: true,
      ease: 'Stepped',
      easeParams: [3],
      onComplete: () => {
        if (actor.sprite.active) actor.sprite.setY(actor.wy);
      },
    });
    this.spawnEmoteAt(actor.wx, actor.wy - 28, emote);
  }

  private spawnEmoteAt(wx: number, wy: number, emote: RoomEmoteKind): void {
    if (!this.textures.exists('ui_emotes')) return;
    const frame = EMOTE_FRAME_MAP[emote] ?? 23;
    const sp = this.add.sprite(wx, wy, 'ui_emotes', frame).setScale(1);
    this.fxLayer.add(sp);
    this.tweens.add({
      targets: sp,
      y: wy - 10,
      alpha: 0,
      duration: 900,
      ease: 'Stepped',
      easeParams: [6],
      onComplete: () => sp.destroy(),
    });
  }

  private showPixelCallout(text: string): void {
    if (this.calloutTimer) {
      this.calloutTimer.remove(false);
      this.calloutTimer = null;
    }
    this.calloutText = text.length > 20 ? `${text.slice(0, 19)}…` : text;
    this.syncOverlayPositions();

    this.calloutTimer = this.time.delayedCall(2200, () => {
      this.calloutText = null;
      this.calloutTimer = null;
      this.syncOverlayPositions();
    });
  }

  private playFeedback(emote: RoomEmoteKind, bubbleText?: string, celebrate?: boolean): void {
    const player = this.actors.find((a) => a.isPlayer) ?? this.actors[0];
    if (player) {
      this.hopActor(player, emote);
      if (celebrate) {
        for (let i = 0; i < 8; i += 1) {
          const angle = (Math.PI * 2 * i) / 8;
          const sq = this.add.rectangle(player.wx, player.wy - 14, 3, 3, 0xfeea84, 1);
          sq.setStrokeStyle(0.5, 0x2a2a3a, 1);
          this.fxLayer.add(sq);
          this.tweens.add({
            targets: sq,
            x: Math.round(player.wx + Math.cos(angle) * 20),
            y: Math.round(player.wy - 14 + Math.sin(angle) * 16),
            alpha: 0,
            duration: 460,
            ease: 'Stepped',
            easeParams: [5],
            onComplete: () => sq.destroy(),
          });
        }
      }
    }
    if (bubbleText) {
      this.showPixelCallout(bubbleText);
    }
  }

  private startGentleWander(): void {
    if (this.wanderTimer) {
      this.wanderTimer.remove(false);
    }
    this.wanderTimer = this.time.addEvent({
      delay: 3800,
      loop: true,
      callback: () => {
        if (this.actors.length === 0) return;
        const pick = Phaser.Math.RND.pick(this.actors);
        const ambientEmotes: RoomEmoteKind[] = ['music', 'spark', 'heart', 'question'];
        this.spawnEmoteAt(
          pick.wx,
          pick.wy - 28,
          Phaser.Math.RND.pick(ambientEmotes),
        );
      },
    });
  }

  private handleResize(): void {
    this.updateWorldTransform();
  }

  private cleanup(): void {
    this.scale.off('resize', this.handleResize, this);
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
    if (this.calloutTimer) {
      this.calloutTimer.remove(false);
      this.calloutTimer = null;
    }
    if (this.wanderTimer) {
      this.wanderTimer.remove(false);
      this.wanderTimer = null;
    }
  }
}
