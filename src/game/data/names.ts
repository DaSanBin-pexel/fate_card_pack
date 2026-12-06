import type { Rng } from '../core/rng';
import { defaultRng } from '../core/rng';

const SURNAMES = [
  '林', '陈', '张', '李', '王', '周', '吴', '陆', '苏', '顾',
  '沈', '许', '程', '江', '白', '叶', '季', '唐', '楚', '温',
];

const GIVEN_NAMES = [
  '小欧', '锦鲤', '发财', '安然', '星河', '子轩', '沐风', '嘉禾', '一诺', '清欢',
  '满贯', '来福', '云帆', '知行', '乐天', '明月', '不凡', '大壮', '阿福', '天选',
];

export function generateRandomPlayerName(rng: Rng = defaultRng): string {
  return `${rng.pick(SURNAMES)}${rng.pick(GIVEN_NAMES)}`;
}
