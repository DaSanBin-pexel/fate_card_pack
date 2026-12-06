/**
 * 《命运卡包》核心领域类型定义
 * 边界约定：本目录（src/game/core）严禁引入 React 或 Phaser，保证纯逻辑可单元测试。
 */

export type LifeStage = 'child' | 'youth' | 'adult' | 'middle' | 'elder';

export type CharacterMoodState = 'normal' | 'happy' | 'sick' | 'aging';

export type Rarity = 'N' | 'R' | 'SR' | 'SSR' | 'UR';

export type CardType = 'event' | 'item' | 'encounter' | 'death';

export type CardPolarity = 'positive' | 'negative';

export type BirthSlot = 'constitution' | 'origin' | 'supplement';

export type AssetCategory = 'property' | 'vehicle' | 'pet' | 'shield' | 'treasure' | 'consumable';

export type PackTheme =
  | 'wealth'
  | 'encounter'
  | 'miracle'
  | 'gambler'
  | 'wellness'
  | 'growth';

export type PackTier = 'rare' | 'epic' | 'legendary';

export type RenderStyle = 'pixel' | 'smooth';

export type AnimationSpeed = 'normal' | 'fast';

export interface LifeStageMeta {
  id: LifeStage;
  label: string;
  ageRange: string;
  minAge: number;
  maxAge: number | null;
}

export const LIFE_STAGE_META: Record<LifeStage, LifeStageMeta> = {
  child: { id: 'child', label: '儿童期', ageRange: '0 ~ 12 岁', minAge: 0, maxAge: 12 },
  youth: { id: 'youth', label: '青年期', ageRange: '13 ~ 22 岁', minAge: 13, maxAge: 22 },
  adult: { id: 'adult', label: '成年期', ageRange: '23 ~ 44 岁', minAge: 23, maxAge: 44 },
  middle: { id: 'middle', label: '中年期', ageRange: '45 ~ 64 岁', minAge: 45, maxAge: 64 },
  elder: { id: 'elder', label: '老年期', ageRange: '65 岁+', minAge: 65, maxAge: null },
};

export function getLifeStageByAge(age: number): LifeStage {
  if (age <= 12) return 'child';
  if (age <= 22) return 'youth';
  if (age <= 44) return 'adult';
  if (age <= 64) return 'middle';
  return 'elder';
}

export interface PlayerStats {
  health: number;
  mood: number;
  intellect: number;
  charm: number;
}

export interface StatDelta {
  health?: number;
  mood?: number;
  intellect?: number;
  charm?: number;
  money?: number;
  energy?: number;
  maxEnergyBonus?: number;
}

export type NpcGender = 'male' | 'female' | 'other';

export type NpcMood = 'ecstatic' | 'happy' | 'calm' | 'down' | 'stressed';

export type NpcCategory = 'family' | 'partner' | 'friend' | 'work' | 'deceased';

export type RelationshipStatus = 'acquaintance' | 'friend' | 'dating' | 'married';

export interface WeddingInfo {
  styleId: string;
  styleLabel: string;
  venueId: string;
  venueLabel: string;
  marriedAge: number;
  cost: number;
}

export interface NpcSeed {
  id: string;
  name: string;
  role: string;
  gender?: NpcGender;
  ageOffset?: number; // 相对主角年龄差（例如父母 +27，同学 0，长辈 +35）
  minBaseAge?: number; // 最低初始年龄
  category?: Exclude<NpcCategory, 'deceased'>;
  initialMood?: NpcMood;
  initialAffinity: number;
  canRomance?: boolean;
  immortal?: boolean; // 特殊超时空角色不自然老逝
  wealthTier?: 'low' | 'mid' | 'high' | 'tycoon';
  perkType?: 'mood' | 'health' | 'intellect' | 'money' | 'salary' | 'random';
  perkAmount?: number;
}

export interface NpcInstance {
  id: string;
  cardId?: string;
  name: string;
  role: string;
  gender: NpcGender;
  age: number;
  mood: NpcMood;
  category: NpcCategory;
  relationStatus: RelationshipStatus;
  isAlive: boolean;
  deathAge?: number;
  immortal?: boolean;
  affinity: number;
  isPartner: boolean;
  canRomance: boolean;
  weddingInfo?: WeddingInfo;
  wealthTier: 'low' | 'mid' | 'high' | 'tycoon';
  perkType: 'mood' | 'health' | 'intellect' | 'money' | 'salary' | 'random';
  perkAmount: number;
  metAge: number;
}

export type EducationStage =
  | 'infant'
  | 'kindergarten'
  | 'primary'
  | 'middle'
  | 'high'
  | 'university'
  | 'graduated';

export type SchoolTier = 'none' | 'ordinary' | 'key' | 'elite';

export type ExamId = 'primary_entry' | 'middle_entry' | 'high_entry' | 'college_entry';

export interface ExamRecord {
  age: number;
  examId: ExamId;
  examName: string;
  score: number; // 显示分（小学/初中/高中为 0~100，高考为 0~750）
  maxDisplayScore: number;
  grade: 'S' | 'A' | 'B' | 'C';
  admittedSchool: string;
  tier: SchoolTier;
  major?: string;
  rewardSummary: string;
}

export interface PendingExam {
  id: ExamId;
  age: number;
  title: string;
  targetStage: EducationStage;
  description: string;
  maxDisplayScore: number;
}

export interface EducationState {
  stage: EducationStage;
  schoolName: string;
  schoolTier: SchoolTier;
  major?: string;
  highestDegree: '无' | '小学' | '初中' | '高中' | '大专' | '本科' | '重点本科' | '顶尖名校';
  examHistory: ExamRecord[];
  pendingExam: PendingExam | null;
}

export interface NpcEventChoice {
  id: string;
  label: string;
  hint: string;
  costMoney?: number;
  costEnergy?: number;
}

export type NpcRandomEventKind =
  | 'red_envelope'
  | 'wedding_invite'
  | 'npc_passed_away'
  | 'comfort_friend'
  | 'work_collab'
  | 'partner_anniversary';

export interface PendingNpcEvent {
  id: string;
  kind: NpcRandomEventKind;
  age: number;
  npcId: string;
  npcName: string;
  title: string;
  description: string;
  payloadAmount?: number;
  choices: NpcEventChoice[];
}

export interface AssetDefinition {
  id: string;
  name: string;
  category: AssetCategory;
  rarity: Rarity;
  sellPrice: number; // 0 表示不可变卖（如宠物）
  annualIncome?: number; // 房产租金、珍宝分红
  annualUpkeep?: number; // 宠物饲养费
  annualStats?: StatDelta; // 每年被动属性加成
  travelDiscount?: number; // 0 ~ 1（1 表示出行免费）
  travelDoubleAdventure?: boolean;
  shieldPriority?: number; // 免死道具触发优先级：1=稻草人，2=玉佩，3=怀表
  shieldRecoverHealth?: number;
  shieldRecoverMood?: number;
  shieldFullHealth?: boolean;
  shieldBonusMoney?: number;
  consumableEffect?: {
    energy?: number;
    health?: number;
    mood?: number;
    intellect?: number;
    charm?: number;
    cureSickness?: boolean;
    luckyDice?: boolean;
  };
  description: string;
}

export interface AssetInstance extends AssetDefinition {
  instanceId: string;
  acquiredAge: number;
}

export type QuestGoalType =
  | 'intellect_reach'
  | 'cash_reach'
  | 'health_reach'
  | 'charm_reach'
  | 'intellect_and_job'
  | 'survive_healthy'
  | 'net_worth_reach'
  | 'two_stats_reach';

export interface QuestSpec {
  id: string;
  title: string;
  description: string;
  durationYears: number;
  goalType: QuestGoalType;
  targetValue: number;
  rewardText: string;
  penaltyText: string;
  reward: StatDelta & {
    salaryBonusRate?: number;
    allNpcAffinity?: number;
    grantAssetCardId?: string;
    longevityBuff?: boolean;
  };
  penalty: StatDelta;
}

export interface ActiveQuest extends QuestSpec {
  remainingYears: number;
  startedAge: number;
  sourceCardId: string;
}

export interface BirthCardDef {
  id: string;
  name: string;
  slot: BirthSlot;
  rarity: Rarity;
  flavor: string;
  statDelta?: StatDelta;
  annualAllowance?: number;
  sickChanceMultiplier?: number;
  agingDecayMultiplier?: number;
  srPlusLuckBonus?: number;
  autoCureFirstSickness?: boolean;
  initialNpcs?: NpcSeed[];
  initialAssets?: AssetDefinition[];
}

export type SpecialEventBehavior =
  | 'cure_sickness'
  | 'trigger_sickness'
  | 'free_medical_pass'
  | 'all_npc_affinity_8'
  | 'gamble_crypto_e28'
  | 'anti_scam_e32'
  | 'darknet_bet_e36'
  | 'full_health_and_energy_e35'
  | 'miracle_all_e38';

export interface DailyCardDef {
  id: string;
  name: string;
  type: CardType;
  rarity: Rarity;
  polarity?: CardPolarity; // 默认按卡牌性质判定，用于 6:4 正负比例与 UI 标签
  stages: LifeStage[] | 'all';
  minAge?: number; // 最低可抽取年龄（闭区间，如 18）
  maxAge?: number; // 最高可抽取年龄（闭区间，如 60）
  themes: PackTheme[];
  flavor: string;
  statDelta?: StatDelta;
  specialBehavior?: SpecialEventBehavior;
  quest?: QuestSpec;
  asset?: AssetDefinition;
  npc?: NpcSeed;
}

export interface PackProbabilityTable {
  N: number;
  R: number;
  SR: number;
  SSR: number;
  UR: number;
}

export interface PackDefinition {
  id: string;
  name: string;
  isFree: boolean;
  theme?: PackTheme;
  tier?: PackTier;
  price: number;
  description: string;
  guaranteeSlot: PackProbabilityTable;
  normalSlot: PackProbabilityTable;
  deathRate: number;
  themeWeightMultiplier: number;
  highRarityBoost?: number;
}

export interface PackOffer {
  packId: string;
  purchased: boolean;
}

export interface DrawnCardOutcome {
  cardId: string;
  cardName: string;
  rarity: Rarity;
  cardType: CardType | 'birth';
  birthSlot?: BirthSlot;
  flavor: string;
  summary: string;
  isDeathCard: boolean;
  shieldTriggered?: {
    shieldName: string;
    effectText: string;
  };
  triggeredDeath: boolean;
  isNewCodex: boolean;
}

export interface DrawSession {
  age: number;
  isBirthPack: boolean;
  freePackOpened: boolean;
  offers: PackOffer[];
  drawnPacksHistory: Array<{
    packId: string;
    packName: string;
    outcomes: DrawnCardOutcome[];
  }>;
  diceRolled: boolean;
  diceResult: number | null;
}

export interface JobDefinition {
  id: string;
  name: string;
  minIntellect?: number;
  minCharm?: number;
  baseSalary: number;
  maxLevel: number;
  isSeniorTier?: boolean;
  description: string;
}

export interface JobState {
  jobId: string;
  jobName: string;
  level: number; // 0 ~ 4，每级 +15%
  baseSalary: number;
  salaryMultiplier: number; // 额外永久加成（如对赌任务 +30%）
  yearsWorked: number;
}

export interface InvestmentsState {
  safe: number;
  stock: number;
  venture: number;
}

export interface YearLogEntry {
  age: number;
  stage: LifeStage;
  category: 'birth' | 'draw' | 'year' | 'action' | 'quest' | 'milestone' | 'ending';
  text: string;
}

export interface YearlyFlags {
  changedJobThisYear: boolean;
  promotedThisYear: boolean;
  memoirWrittenThisYear: boolean;
  advisorWorkedThisYear: boolean;
  confessedThisYear: boolean;
  borrowedThisYear: boolean;
  checkupDoneThisYear: boolean;
  termExamTakenThisYear: boolean;
}

export interface PassiveModifiers {
  maxEnergyBonus: number;
  sickChanceMultiplier: number;
  agingDecayMultiplier: number;
  srPlusLuckBonus: number;
  autoCureFirstSickness: boolean;
  freeMedicalPass: boolean;
  luckyDiceActive: boolean;
  longevityBuff: boolean;
}

export type EndingType = 'death_card' | 'health_zero' | 'old_age' | 'centenarian';

export interface EndingSummary {
  endingType: EndingType;
  title: string;
  cause: string;
  finalAge: number;
  finalStage: LifeStage;
  finalStats: PlayerStats;
  finalCash: number;
  finalNetWorth: number;
  highlightCards: Array<{ cardId: string; name: string; rarity: Rarity }>;
  newCodexCount: number;
  deathCardId?: string;
}

export type GenderStyle = 'auto' | 'masc' | 'fem';

export interface GameState {
  version: number;
  runId: string;
  playerName: string;
  /** Phase 6 程序化小人外观种子（可选，旧存档缺省时由 playerName 稳定推导） */
  appearanceSeed?: number;
  /** Phase 6 角色发型/穿搭倾向（可选） */
  genderStyle?: GenderStyle;
  age: number;
  stage: LifeStage;
  nextDrawAge: number;
  stats: PlayerStats;
  energy: number;
  maxEnergy: number;
  money: number;
  annualAllowance: number;
  isSick: boolean;
  job: JobState | null;
  education: EducationState;
  highestSalaryAchieved: number;
  reachedSeniorJob: boolean;
  npcs: NpcInstance[];
  pendingNpcEvent: PendingNpcEvent | null;
  assets: AssetInstance[];
  investments: InvestmentsState;
  quests: ActiveQuest[];
  modifiers: PassiveModifiers;
  yearlyFlags: YearlyFlags;
  drawSession: DrawSession | null;
  bubbleText: string;
  logs: YearLogEntry[];
  highlightCards: Array<{ cardId: string; name: string; rarity: Rarity }>;
  runNewCodexIds: string[];
  isGameOver: boolean;
  ending: EndingSummary | null;
}

export interface ActionResult<T = undefined> {
  ok: boolean;
  message: string;
  state: GameState;
  data?: T;
}

export interface CodexData {
  version: number;
  unlockedCardIds: string[];
  unlockedDeathIds: string[];
  totalRuns: number;
  bestAge: number;
  richestNetWorth: number;
  endingsAchieved: EndingType[];
}

export interface GameSettings {
  soundEnabled: boolean;
  animSpeed: AnimationSpeed;
  renderStyle: RenderStyle;
}
