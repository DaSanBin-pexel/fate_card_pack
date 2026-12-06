import Phaser from 'phaser';
import type { CharacterMoodState, LifeStage } from '../core/types';
import { getAssetEntry } from '../assets/manifest';

function hexToNumber(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16);
}

/**
 * 程序生成轻量占位角色图形（在 public/assets 尚未放入正式精灵图时自动回退使用）
 * 严格按相对坐标绘制，外层容器负责按舞台宽高比例居中缩放，避免未来换图错位。
 */
export function buildCharacterPlaceholder(
  scene: Phaser.Scene,
  assetKey: string,
  stage: LifeStage,
  moodState: CharacterMoodState,
): Phaser.GameObjects.Container {
  const entry = getAssetEntry(assetKey);
  const primary = hexToNumber(entry?.placeholder.primaryColor ?? '#38bdf8');
  const accent = hexToNumber(entry?.placeholder.accentColor ?? '#fde047');

  const root = scene.add.container(0, 0);
  const g = scene.add.graphics();

  // 底部阴影椭圆
  g.fillStyle(0x020617, 0.45);
  g.fillEllipse(0, 62, 78, 20);

  // 随人生阶段变化的身形尺寸
  const bodyScale: Record<LifeStage, { headR: number; bodyW: number; bodyH: number; headY: number; bodyY: number }> = {
    child: { headR: 22, bodyW: 36, bodyH: 34, headY: -12, bodyY: 14 },
    youth: { headR: 21, bodyW: 40, bodyH: 48, headY: -26, bodyY: 2 },
    adult: { headR: 22, bodyW: 48, bodyH: 54, headY: -32, bodyY: -2 },
    middle: { headR: 22, bodyW: 52, bodyH: 54, headY: -30, bodyY: 0 },
    elder: { headR: 21, bodyW: 46, bodyH: 48, headY: -22, bodyY: 6 },
  };
  const dim = bodyScale[stage];

  // 生病或衰老时的整体情绪色提示光环
  if (moodState === 'sick') {
    g.lineStyle(3, 0xf43f5e, 0.8);
    g.strokeCircle(0, 6, 66);
  } else if (moodState === 'happy') {
    g.lineStyle(3, 0xfacc15, 0.85);
    g.strokeCircle(0, 6, 66);
  } else if (moodState === 'aging') {
    g.lineStyle(2, 0xc084fc, 0.65);
    g.strokeCircle(0, 6, 66);
  }

  // 躯干
  g.fillStyle(primary, 1);
  g.fillRoundedRect(-dim.bodyW / 2, dim.bodyY, dim.bodyW, dim.bodyH, 10);
  g.lineStyle(3, 0x0f172a, 1);
  g.strokeRoundedRect(-dim.bodyW / 2, dim.bodyY, dim.bodyW, dim.bodyH, 10);

  // 领口/衣饰点缀
  g.fillStyle(accent, 1);
  g.fillRoundedRect(-dim.bodyW / 4, dim.bodyY + 8, dim.bodyW / 2, 10, 4);

  // 头部（生病时脸色偏青白）
  const skinColor = moodState === 'sick' ? 0xd9f99d : 0xfde68a;
  g.fillStyle(skinColor, 1);
  g.fillCircle(0, dim.headY, dim.headR);
  g.lineStyle(3, 0x0f172a, 1);
  g.strokeCircle(0, dim.headY, dim.headR);

  // 阶段标志物（儿童小黄帽 / 青年发带 / 成年领带 / 中年眼镜 / 老年白发与拐杖）
  if (stage === 'child') {
    g.fillStyle(0xfacc15, 1);
    g.fillRoundedRect(-18, dim.headY - dim.headR - 6, 36, 12, 6);
  } else if (stage === 'youth') {
    g.fillStyle(accent, 1);
    g.fillRect(-dim.headR + 2, dim.headY - 12, (dim.headR - 2) * 2, 5);
  } else if (stage === 'adult') {
    g.fillStyle(0xf43f5e, 1);
    g.fillTriangle(-5, dim.bodyY + 4, 5, dim.bodyY + 4, 0, dim.bodyY + 28);
  } else if (stage === 'middle') {
    g.lineStyle(2, 0x0f172a, 1);
    g.strokeRect(-13, dim.headY - 5, 10, 8);
    g.strokeRect(3, dim.headY - 5, 10, 8);
    g.lineBetween(-3, dim.headY - 1, 3, dim.headY - 1);
  } else if (stage === 'elder') {
    g.fillStyle(0xf8fafc, 1);
    g.fillEllipse(0, dim.headY - dim.headR + 4, 34, 12);
    // 小拐杖
    g.lineStyle(4, 0xd97706, 1);
    g.lineBetween(dim.bodyW / 2 + 12, dim.bodyY + 4, dim.bodyW / 2 + 12, 58);
    g.lineBetween(dim.bodyW / 2 + 4, dim.bodyY + 4, dim.bodyW / 2 + 12, dim.bodyY + 4);
  }

  // 表情（眼 + 嘴）
  g.fillStyle(0x0f172a, 1);
  if (moodState === 'sick') {
    // 晕眩叉叉眼
    g.lineStyle(2, 0x0f172a, 1);
    g.lineBetween(-10, dim.headY - 4, -4, dim.headY + 2);
    g.lineBetween(-4, dim.headY - 4, -10, dim.headY + 2);
    g.lineBetween(4, dim.headY - 4, 10, dim.headY + 2);
    g.lineBetween(10, dim.headY - 4, 4, dim.headY + 2);
    g.strokeEllipse(0, dim.headY + 10, 10, 5);
  } else if (moodState === 'happy') {
    g.fillCircle(-7, dim.headY - 2, 3);
    g.fillCircle(7, dim.headY - 2, 3);
    g.lineStyle(2.5, 0x0f172a, 1);
    g.beginPath();
    g.arc(0, dim.headY + 5, 7, 0.15 * Math.PI, 0.85 * Math.PI, false);
    g.strokePath();
  } else {
    g.fillCircle(-7, dim.headY - 2, 3);
    g.fillCircle(7, dim.headY - 2, 3);
    g.lineStyle(2, 0x0f172a, 1);
    g.lineBetween(-5, dim.headY + 9, 5, dim.headY + 9);
  }

  // 占位标签徽章（方便识别当前命中的 manifest 键名）
  const badgeText = scene.add
    .text(0, 78, `${entry?.placeholder.label ?? stage} · 占位图`, {
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '12px',
      color: '#e2e8f0',
      backgroundColor: '#1e293b',
      padding: { x: 8, y: 3 },
    })
    .setOrigin(0.5);

  root.add([g, badgeText]);
  root.setSize(140, 160);
  root.setInteractive({ useHandCursor: true });

  return root;
}
