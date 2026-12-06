import Phaser from 'phaser';
import type { AnimationSpeed, Rarity, RenderStyle } from '../core/types';
import {
  ASSETS_MANIFEST,
  CARD_BACK_URL,
  DICE_LUCKY_URL,
  DICE_NORMAL_URL,
  SHIELD_SPRITE_URL,
  getCardFrameUrl,
  getPackSpriteUrl,
} from '../assets/manifest';
import { gameEventBus, type PackShowTier } from '../bridge/eventBus';

export interface DrawShowInitData {
  renderStyle: RenderStyle;
}

const TIER_SPARK: Record<PackShowTier, number> = {
  birth: 0xecac30,
  free: 0x52b25e,
  rare: 0x4488e0,
  epic: 0x865cce,
  legendary: 0xfeea84,
};

const RARITY_COLOR: Record<Rarity, number> = {
  N: 0x6a7291,
  R: 0x4488e0,
  SR: 0x865cce,
  SSR: 0xecac30,
  UR: 0xec76a6,
};

/**
 * Phaser 4 纯像素开卡与掷骰子演出舞台
 * 全部使用 16x16 像素密度精灵图（卡包、卡框、免死盾、6面像素骰子）与阶梯像素粒子特效
 */
export class DrawShowScene extends Phaser.Scene {
  private renderStyle: RenderStyle = ASSETS_MANIFEST.renderStyle;
  private backdrop!: Phaser.GameObjects.Graphics;
  private stageLayer!: Phaser.GameObjects.Container;
  private fxLayer!: Phaser.GameObjects.Container;
  private activeTimers: Phaser.Time.TimerEvent[] = [];
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super('DrawShowScene');
  }

  init(data?: Partial<DrawShowInitData>): void {
    if (data?.renderStyle) this.renderStyle = data.renderStyle;
  }

  preload(): void {
    // 预加载所有卡包、卡牌框、护盾与像素骰子
    Object.values(ASSETS_MANIFEST.entries).forEach((entry) => {
      if (!entry.url) return;
      if (
        entry.category !== 'pack' &&
        entry.category !== 'card' &&
        entry.category !== 'dice' &&
        entry.key !== 'item_shield'
      ) {
        return;
      }
      if (this.textures.exists(entry.key)) return;
      if (entry.kind === 'spritesheet' && entry.frameWidth && entry.frameHeight) {
        this.load.spritesheet(entry.key, entry.url, {
          frameWidth: entry.frameWidth,
          frameHeight: entry.frameHeight,
        });
      } else {
        this.load.image(entry.key, entry.url);
      }
    });

    if (!this.textures.exists('card_back')) this.load.image('card_back', CARD_BACK_URL);
    if (!this.textures.exists('item_shield')) this.load.image('item_shield', SHIELD_SPRITE_URL);
    if (!this.textures.exists('dice_normal')) {
      this.load.spritesheet('dice_normal', DICE_NORMAL_URL, { frameWidth: 24, frameHeight: 24 });
    }
    if (!this.textures.exists('dice_lucky')) {
      this.load.spritesheet('dice_lucky', DICE_LUCKY_URL, { frameWidth: 24, frameHeight: 24 });
    }
  }

  create(): void {
    this.backdrop = this.add.graphics();
    this.drawBackdrop(this.scale.width, this.scale.height);

    this.stageLayer = this.add.container(0, 0).setDepth(10);
    this.fxLayer = this.add.container(0, 0).setDepth(25);

    this.showIdleBanner();

    this.scale.on('resize', this.handleResize, this);

    this.unsubscribers.push(
      gameEventBus.on('drawStage:playPackTear', (payload) => {
        this.playPackTear(payload.packName, payload.tier, payload.animSpeed, payload.packId);
      }),
      gameEventBus.on('drawStage:playCardReveal', (payload) => {
        this.playCardReveal(
          payload.rarity,
          payload.cardName,
          payload.isDeath,
          payload.shieldTriggered,
          payload.shieldName,
          payload.animSpeed,
        );
      }),
      gameEventBus.on('drawStage:playDiceRoll', (payload) => {
        this.playDiceRoll(payload.finalValue, payload.usedLuckyDice, payload.animSpeed);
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

    gameEventBus.emit('drawStage:ready', {
      rendererType: this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas',
    });
  }

  private clearShow(): void {
    this.activeTimers.forEach((t) => t.remove(false));
    this.activeTimers = [];
    this.tweens.killAll();
    this.stageLayer.removeAll(true);
    this.fxLayer.removeAll(true);
  }

  private drawBackdrop(width: number, height: number): void {
    this.backdrop.clear();
    // 像素棋盘卡桌底纹（Modern UI Style 2 清爽浅蓝灰）
    const tile = 16;
    for (let y = 0; y < height; y += tile) {
      for (let x = 0; x < width; x += tile) {
        const even = ((x / tile + y / tile) & 1) === 0;
        this.backdrop.fillStyle(even ? 0xdbe3f2 : 0xd0dbed, 1);
        this.backdrop.fillRect(x, y, tile, tile);
      }
    }
    // 中央像素地毯台面
    const padW = Math.min(width - 28, 300);
    const padH = Math.min(height - 20, 118);
    const px = Math.round((width - padW) / 2);
    const py = Math.round((height - padH) / 2);
    this.backdrop.fillStyle(0xeef3fb, 0.92);
    this.backdrop.fillRect(px, py, padW, padH);
    this.backdrop.lineStyle(2, 0x2a2a3a, 1);
    this.backdrop.strokeRect(px, py, padW, padH);
    this.backdrop.lineStyle(2, 0xffffff, 0.9);
    this.backdrop.lineBetween(px + 2, py + 2, px + padW - 2, py + 2);
  }

  private showIdleBanner(): void {
    this.clearShow();
    const cx = Math.round(this.scale.width / 2);
    const cy = Math.round(this.scale.height / 2);

    const key = this.textures.exists('pack_birth') ? 'pack_birth' : 'pack_basic';
    if (this.textures.exists(key)) {
      const pack = this.add.image(cx, cy - 10, key).setScale(2);
      this.stageLayer.add(pack);
      this.tweens.add({
        targets: pack,
        y: cy - 16,
        duration: 900,
        ease: 'Stepped',
        easeParams: [3],
        yoyo: true,
        repeat: -1,
      });
    }

    const hint = this.add
      .text(cx, cy + 44, '命运像素牌桌就绪 · 选择卡包撕开或掷骰子', {
        fontFamily: 'FusionPixel, monospace',
        fontSize: '12px',
        color: '#3a4562',
        resolution: 1,
      })
      .setOrigin(0.5);
    this.stageLayer.add(hint);
  }

  private resolvePackTextureKey(packId: string | undefined, tier: PackShowTier): string {
    if (packId && this.textures.exists(packId)) return packId;
    if (tier === 'birth' && this.textures.exists('pack_birth')) return 'pack_birth';
    if (tier === 'free' && this.textures.exists('pack_basic')) return 'pack_basic';
    if (packId) {
      // 动态容错：若未预加载，回退基础包
      const fallbackUrl = getPackSpriteUrl(packId);
      if (fallbackUrl.includes('pack_birth') && this.textures.exists('pack_birth')) {
        return 'pack_birth';
      }
    }
    return 'pack_basic';
  }

  /**
   * 演出 1：真实像素卡包撕开特效
   */
  private playPackTear(
    packName: string,
    tier: PackShowTier,
    animSpeed: AnimationSpeed,
    packId?: string,
  ): void {
    this.clearShow();
    const cx = Math.round(this.scale.width / 2);
    const cy = Math.round(this.scale.height / 2);
    const f = animSpeed === 'fast' ? 0.42 : 1;
    const sparkColor = TIER_SPARK[tier];

    const texKey = this.resolvePackTextureKey(packId, tier);
    const packSprite = this.add.image(cx, cy - 8, texKey).setScale(2);

    // 顶部撕裂高亮像素条
    const tearStrip = this.add.rectangle(cx, cy - 42, 62, 10, sparkColor, 1);
    tearStrip.setStrokeStyle(2, 0x2a2a3a, 1);

    const label = this.add
      .text(cx, cy + 46, `正在撕开「${packName}」...`, {
        fontFamily: 'FusionPixel, monospace',
        fontSize: '12px',
        color: '#24293d',
        backgroundColor: '#fef5d4',
        padding: { x: 6, y: 2 },
        resolution: 1,
      })
      .setOrigin(0.5);

    this.stageLayer.add([packSprite, tearStrip, label]);

    this.tweens.add({
      targets: [packSprite, tearStrip],
      x: cx + 6,
      duration: Math.max(25, Math.round(45 * f)),
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        this.tweens.add({
          targets: tearStrip,
          x: cx + 100,
          y: cy - 60,
          angle: 35,
          alpha: 0,
          duration: Math.max(120, Math.round(260 * f)),
          ease: 'Stepped',
          easeParams: [6],
        });

        this.tweens.add({
          targets: packSprite,
          scaleX: 2.4,
          scaleY: 1.6,
          alpha: 0.2,
          duration: Math.max(120, Math.round(240 * f)),
          ease: 'Stepped',
          easeParams: [5],
        });

        this.spawnPixelBurst(cx, cy - 10, sparkColor, 18, f);
        this.spawnPixelRing(cx, cy - 10, sparkColor, 82, f);
      },
    });
  }

  /**
   * 演出 2：单张像素卡牌翻面 / 死亡警示 / 免死护盾像素碎裂
   */
  private playCardReveal(
    rarity: Rarity,
    cardName: string,
    isDeath: boolean,
    shieldTriggered: boolean,
    shieldName: string | undefined,
    animSpeed: AnimationSpeed,
  ): void {
    this.clearShow();
    const cx = Math.round(this.scale.width / 2);
    const cy = Math.round(this.scale.height / 2);
    const f = animSpeed === 'fast' ? 0.45 : 1;

    if (isDeath && shieldTriggered) {
      this.playShieldShatterShow(cx, cy, cardName, shieldName ?? '免死道具', f);
      return;
    }

    const accent = isDeath ? 0xda424e : RARITY_COLOR[rarity];
    const frameKey = isDeath ? 'card_frame_death' : `card_frame_${rarity}`;
    const cardContainer = this.add.container(cx, cy - 6);

    if (this.textures.exists(frameKey)) {
      const frameImg = this.add.image(0, 0, frameKey).setScale(2);
      cardContainer.add(frameImg);
    } else {
      // 兜底确保不空
      void getCardFrameUrl(rarity, isDeath);
      const rect = this.add.rectangle(0, 0, 84, 112, 0xf4f6fc, 1);
      rect.setStrokeStyle(3, accent, 1);
      cardContainer.add(rect);
    }

    const badge = this.add
      .text(0, -32, isDeath ? 'DEATH' : rarity, {
        fontFamily: 'FusionPixel, monospace',
        fontSize: '12px',
        color: isDeath ? '#fc98a2' : '#24293d',
        backgroundColor: isDeath ? '#5a1622' : '#fef5d4',
        padding: { x: 4, y: 2 },
        resolution: 1,
      })
      .setOrigin(0.5);

    const shortName = cardName.length > 6 ? `${cardName.slice(0, 5)}…` : cardName;
    const title = this.add
      .text(0, 18, shortName, {
        fontFamily: 'FusionPixel, monospace',
        fontSize: '12px',
        color: isDeath ? '#ffffff' : '#24293d',
        resolution: 1,
      })
      .setOrigin(0.5);

    cardContainer.add([badge, title]);
    cardContainer.setScale(0.15, 1);
    this.stageLayer.add(cardContainer);

    this.tweens.add({
      targets: cardContainer,
      scaleX: 1,
      duration: Math.max(90, Math.round(210 * f)),
      ease: 'Stepped',
      easeParams: [5],
    });

    if (isDeath) {
      this.cameras.main.shake(Math.round(240 * f), 0.012);
      this.spawnPixelRing(cx, cy - 6, 0xda424e, 96, f);
      this.spawnPixelBurst(cx, cy - 6, 0xda424e, 16, f);
    } else if (rarity === 'UR') {
      this.spawnPixelRing(cx, cy - 6, 0xec76a6, 108, f);
      this.spawnPixelRing(cx, cy - 6, 0xfeea84, 78, f);
      this.spawnPixelBurst(cx, cy - 6, 0xfeea84, 22, f);
      this.spawnPixelBurst(cx, cy - 6, 0xec76a6, 14, f);
    } else if (rarity === 'SSR') {
      this.spawnPixelRing(cx, cy - 6, 0xecac30, 95, f);
      this.spawnPixelBurst(cx, cy - 6, 0xfeea84, 16, f);
    } else if (rarity === 'SR') {
      this.spawnPixelRing(cx, cy - 6, 0x865cce, 80, f);
      this.spawnPixelBurst(cx, cy - 6, 0xccaef8, 12, f);
    } else {
      this.spawnPixelBurst(cx, cy - 6, accent, 8, f);
    }
  }

  /**
   * 演出 2b：免死像素护盾碎裂替死
   */
  private playShieldShatterShow(
    cx: number,
    cy: number,
    deathName: string,
    shieldName: string,
    f: number,
  ): void {
    this.cameras.main.shake(Math.round(180 * f), 0.01);
    this.spawnPixelRing(cx, cy - 8, 0xda424e, 86, f);

    const shieldImg = this.textures.exists('item_shield')
      ? this.add.image(cx, cy - 10, 'item_shield').setScale(3)
      : this.add.rectangle(cx, cy - 10, 48, 48, 0x52b25e, 1);

    const caption = this.add
      .text(cx, cy + 44, `「${shieldName}」碎裂替死！化解「${deathName}」`, {
        fontFamily: 'FusionPixel, monospace',
        fontSize: '12px',
        color: '#246840',
        backgroundColor: '#e2f6e6',
        padding: { x: 6, y: 2 },
        resolution: 1,
      })
      .setOrigin(0.5);

    this.stageLayer.add([shieldImg, caption]);

    const t = this.time.delayedCall(Math.max(80, Math.round(180 * f)), () => {
      this.tweens.add({
        targets: shieldImg,
        scale: 4.5,
        alpha: 0,
        duration: Math.max(120, Math.round(240 * f)),
        ease: 'Stepped',
        easeParams: [5],
      });

      for (let i = 0; i < 12; i += 1) {
        const angle = (Math.PI * 2 * i) / 12;
        const shard = this.add.rectangle(
          cx,
          cy - 10,
          8,
          8,
          i % 2 === 0 ? 0x52b25e : 0xfeea84,
          1,
        );
        shard.setStrokeStyle(1, 0x2a2a3a, 1);
        this.fxLayer.add(shard);
        this.tweens.add({
          targets: shard,
          x: Math.round(cx + Math.cos(angle) * Phaser.Math.Between(56, 102)),
          y: Math.round(cy - 10 + Math.sin(angle) * Phaser.Math.Between(36, 62)),
          alpha: 0,
          duration: Math.max(200, Math.round(480 * f)),
          ease: 'Stepped',
          easeParams: [6],
          onComplete: () => shard.destroy(),
        });
      }

      this.spawnPixelRing(cx, cy - 10, 0x52b25e, 98, f);
    });
    this.activeTimers.push(t);
  }

  /**
   * 演出 3：真实 6 面像素骰子滚动弹跳定格
   */
  private playDiceRoll(
    finalValue: number,
    usedLuckyDice: boolean,
    animSpeed: AnimationSpeed,
  ): void {
    this.clearShow();
    const cx = Math.round(this.scale.width / 2);
    const cy = Math.round(this.scale.height / 2) - 8;
    const f = animSpeed === 'fast' ? 0.38 : 1;

    const diceKey =
      usedLuckyDice && this.textures.exists('dice_lucky') ? 'dice_lucky' : 'dice_normal';

    const dieSprite = this.add
      .sprite(cx - 100, cy - 12, diceKey, Phaser.Math.Between(0, 5))
      .setScale(3);

    const statusText = this.add
      .text(
        cx,
        cy + 48,
        usedLuckyDice ? '幸运加权像素骰子滚动中...' : '命运像素骰子滚动中...',
        {
          fontFamily: 'FusionPixel, monospace',
          fontSize: '12px',
          color: '#24293d',
          backgroundColor: '#fef5d4',
          padding: { x: 6, y: 2 },
          resolution: 1,
        },
      )
      .setOrigin(0.5);

    this.stageLayer.add([dieSprite, statusText]);

    const rollDuration = Math.max(250, Math.round(720 * f));
    const stepMs = Math.max(45, Math.round(75 * f));
    const ticks = Math.max(4, Math.floor(rollDuration / stepMs));
    let count = 0;

    this.tweens.add({
      targets: dieSprite,
      x: cx,
      duration: rollDuration,
      ease: 'Stepped',
      easeParams: [10],
    });

    this.tweens.add({
      targets: dieSprite,
      y: cy - 30,
      duration: Math.round(rollDuration / 4),
      ease: 'Stepped',
      easeParams: [4],
      yoyo: true,
      repeat: 1,
      onComplete: () => {
        dieSprite.setY(cy);
      },
    });

    const cycleTimer = this.time.addEvent({
      delay: stepMs,
      repeat: ticks - 1,
      callback: () => {
        count += 1;
        if (count >= ticks) {
          const frameIdx = Math.max(0, Math.min(5, finalValue - 1));
          dieSprite.setFrame(frameIdx);
          dieSprite.setPosition(cx, cy);
          this.tweens.add({
            targets: dieSprite,
            y: cy - 8,
            duration: Math.max(60, Math.round(110 * f)),
            yoyo: true,
            ease: 'Stepped',
            easeParams: [3],
          });
          this.spawnPixelRing(cx, cy, usedLuckyDice ? 0xecac30 : 0x4488e0, 80, f);
          this.spawnPixelBurst(cx, cy, usedLuckyDice ? 0xfeea84 : 0x92d4fa, 14, f);
          statusText.setText(
            usedLuckyDice
              ? `幸运骰子定格 ${finalValue} 点！明年立刻再抽！`
              : `定格 ${finalValue} 点！距离下次开卡间隔 ${finalValue} 年`,
          );
          gameEventBus.emit('drawStage:diceSettled', { finalValue });
        } else {
          dieSprite.setFrame(Phaser.Math.Between(0, 5));
        }
      },
    });
    this.activeTimers.push(cycleTimer);
  }

  private spawnPixelRing(
    x: number,
    y: number,
    color: number,
    targetSize: number,
    f: number,
  ): void {
    const ring = this.add.rectangle(x, y, 22, 22, color, 0);
    ring.setStrokeStyle(3, color, 1);
    this.fxLayer.add(ring);
    this.tweens.add({
      targets: ring,
      scale: targetSize / 22,
      alpha: 0,
      duration: Math.max(150, Math.round(340 * f)),
      ease: 'Stepped',
      easeParams: [6],
      onComplete: () => ring.destroy(),
    });
  }

  private spawnPixelBurst(
    x: number,
    y: number,
    color: number,
    count: number,
    f: number,
  ): void {
    const dur = Math.max(180, Math.round(420 * f));
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Phaser.Math.FloatBetween(-0.15, 0.15);
      const dist = Phaser.Math.Between(34, 88);
      const size = Phaser.Math.RND.pick([4, 6, 8]);
      const p = this.add.rectangle(x, y, size, size, color, 1);
      p.setStrokeStyle(1, 0x2a2a3a, 1);
      this.fxLayer.add(p);
      this.tweens.add({
        targets: p,
        x: Math.round(x + Math.cos(angle) * dist),
        y: Math.round(y + Math.sin(angle) * dist),
        alpha: 0,
        duration: dur,
        ease: 'Stepped',
        easeParams: [6],
        onComplete: () => p.destroy(),
      });
    }
  }

  private handleResize(gameSize: Phaser.Structs.Size): void {
    const width = Math.max(gameSize.width, 180);
    const height = Math.max(gameSize.height, 120);
    this.drawBackdrop(width, height);
  }

  private cleanup(): void {
    this.scale.off('resize', this.handleResize, this);
    this.unsubscribers.forEach((off) => off());
    this.unsubscribers = [];
    this.activeTimers.forEach((t) => t.remove(false));
    this.activeTimers = [];
  }
}
