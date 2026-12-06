/**
 * 可注入的随机数工具：运行时默认走 Math.random，自动化测试可传入固定种子保证 100% 可复现。
 */
export interface Rng {
  /** 返回 [0, 1) 之间的浮点数 */
  next(): number;
  /** 返回 [min, max] 之间的闭区间整数 */
  int(min: number, max: number): number;
  /** 从非空数组随机挑 1 项 */
  pick<T>(items: readonly T[]): T;
  /** 按权重从数组中抽取 1 项 */
  weightedPick<T>(items: readonly T[], getWeight: (item: T) => number): T;
}

function buildRng(nextFn: () => number): Rng {
  return {
    next: nextFn,
    int(min: number, max: number): number {
      const lo = Math.ceil(min);
      const hi = Math.floor(max);
      if (hi <= lo) return lo;
      return lo + Math.floor(nextFn() * (hi - lo + 1));
    },
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) {
        throw new Error('Rng.pick received an empty array');
      }
      const idx = Math.floor(nextFn() * items.length);
      return items[Math.min(idx, items.length - 1)];
    },
    weightedPick<T>(items: readonly T[], getWeight: (item: T) => number): T {
      if (items.length === 0) {
        throw new Error('Rng.weightedPick received an empty array');
      }
      let total = 0;
      const weights = items.map((item) => {
        const w = Math.max(0, getWeight(item));
        total += w;
        return w;
      });
      if (total <= 0) {
        return items[0];
      }
      let cursor = nextFn() * total;
      for (let i = 0; i < items.length; i += 1) {
        cursor -= weights[i];
        if (cursor <= 0) {
          return items[i];
        }
      }
      return items[items.length - 1];
    },
  };
}

export const defaultRng: Rng = buildRng(() => Math.random());

/**
 * Mulberry32 确定性伪随机数生成器（专用于测试与模拟）
 */
export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return buildRng(() => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}
