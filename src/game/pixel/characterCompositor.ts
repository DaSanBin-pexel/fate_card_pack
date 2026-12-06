import type { CharacterDNA, PortraitLayerPlan, SpriteLayerPlan } from './characterDNA';
import { resolvePortraitLayers, resolveSpriteLayers } from './characterDNA';
import type { LifeStage } from '../core/types';

const imageCache = new Map<string, Promise<HTMLImageElement>>();
const spriteCanvasCache = new Map<string, Promise<HTMLCanvasElement>>();
const portraitCanvasCache = new Map<string, Promise<HTMLCanvasElement>>();

function loadImage(url: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(url);
  if (existing) return existing;

  const p = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
  imageCache.set(url, p);
  return p;
}

async function compositePlan(
  width: number,
  height: number,
  urls: string[],
): Promise<HTMLCanvasElement> {
  const images = await Promise.all(
    urls.map((u) => loadImage(u).catch(() => null)),
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    for (const img of images) {
      if (img) {
        ctx.drawImage(img, 0, 0);
      }
    }
  }
  return canvas;
}

/**
 * 合成并缓存全身 16x32 精灵表 Canvas（可直接注入 Phaser 4 动态纹理或切片渲染）
 */
export function buildCharacterSpriteCanvas(
  dna: CharacterDNA,
  stage: LifeStage,
  options?: { isSick?: boolean; forceOutfit?: string },
): { plan: SpriteLayerPlan; promise: Promise<HTMLCanvasElement> } {
  const plan = resolveSpriteLayers(dna, stage, options);
  let promise = spriteCanvasCache.get(plan.cacheKey);
  if (!promise) {
    promise = compositePlan(plan.width, plan.height, plan.urls);
    spriteCanvasCache.set(plan.cacheKey, promise);
  }
  return { plan, promise };
}

/**
 * 合成并缓存 32x32 眨眼大头贴精灵带（10 帧，320x32）
 */
export function buildPortraitSheetCanvas(
  dna: CharacterDNA,
  stage: LifeStage,
  options?: { isSick?: boolean },
): { plan: PortraitLayerPlan; promise: Promise<HTMLCanvasElement> } {
  const plan = resolvePortraitLayers(dna, stage, options);
  let promise = portraitCanvasCache.get(plan.cacheKey);
  if (!promise) {
    promise = compositePlan(plan.width, plan.height, plan.urls);
    portraitCanvasCache.set(plan.cacheKey, promise);
  }
  return { plan, promise };
}

/**
 * 将离屏合成好的全身精灵表 Canvas 注册为 Phaser 4 的 spritesheet 纹理，
 * 以便直接使用 Phaser 帧动画播放待机/行走/坐下/看书/受伤等动作。
 */
export function ensurePhaserCharacterSpritesheet(
  scene: { textures: Phaser.Textures.TextureManager },
  textureKey: string,
  canvas: HTMLCanvasElement,
  frameWidth = 16,
  frameHeight = 32,
): string {
  if (scene.textures.exists(textureKey)) {
    return textureKey;
  }
  // Phaser 4 支持通过 addSpriteSheet 从 HTMLImageElement 或 Canvas 创建帧纹理；
  // 先 addCanvas 再按网格切分帧，兼容 WebGL 与 Canvas 渲染器且零重复拷贝。
  const tex = scene.textures.addCanvas(textureKey, canvas);
  if (tex) {
    const cols = Math.floor(canvas.width / frameWidth);
    const rows = Math.floor(canvas.height / frameHeight);
    let idx = 0;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        tex.add(idx, 0, c * frameWidth, r * frameHeight, frameWidth, frameHeight);
        idx += 1;
      }
    }
  }
  return textureKey;
}
