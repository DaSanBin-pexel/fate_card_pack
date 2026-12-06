import type {
  AnimationSpeed,
  CharacterMoodState,
  GenderStyle,
  LifeStage,
  NpcCategory,
  NpcGender,
  Rarity,
  RenderStyle,
} from '../core/types';
import type { RoomSceneKey } from '../assets/manifest';

export type PackShowTier = 'birth' | 'free' | 'rare' | 'epic' | 'legendary';

export type RoomEmoteKind =
  | 'heart'
  | 'coin'
  | 'star'
  | 'spark'
  | 'sweat'
  | 'music'
  | 'alert'
  | 'question'
  | 'sleep'
  | 'mail';

export interface RoomNpcDescriptor {
  id: string;
  name: string;
  role: string;
  gender: NpcGender;
  category: NpcCategory;
  age: number;
  affinity: number;
  relationStatus?: string;
}

/**
 * React UI 层与 Phaser 4 舞台层之间的唯一通信契约。
 * 约定：Phaser 不直接修改 React state，React 也不直接操作 Phaser 内部对象。
 */
export interface GameEventMap {
  /** React -> Phaser：切换主舞台角色阶段、状态、外观种子与居所档次 */
  'stage:updateCharacter': {
    stage: LifeStage;
    moodState: CharacterMoodState;
    age: number;
    bubbleText?: string;
    appearanceSeed?: number;
    genderStyle?: GenderStyle;
    isSick?: boolean;
    homeRoomKey?: RoomSceneKey;
  };
  /** React -> Phaser：触发一次轻量角色动作演出 */
  'stage:playAction': {
    action: 'bounce' | 'celebrate' | 'shiver';
  };
  /** React -> Phaser：切换全局渲染风格（pixel 最近邻 / smooth 平滑高清） */
  'stage:setRenderStyle': {
    renderStyle: RenderStyle;
  };
  /** React -> Phaser：切换动画速度（normal / fast） */
  'stage:setAnimSpeed': {
    animSpeed: AnimationSpeed;
  };
  /** React -> Phaser（二级俯视角小房间）：更新房间主题、主角与室内 NPC */
  'roomStage:update': {
    roomKey: RoomSceneKey;
    roomLabel: string;
    stage: LifeStage;
    age: number;
    isSick: boolean;
    appearanceSeed: number;
    genderStyle: GenderStyle;
    npcs: RoomNpcDescriptor[];
    showDoctorNpc?: boolean;
  };
  /** React -> Phaser（二级俯视角小房间）：点击行动卡片时触发室内即时小演出 */
  'roomStage:playFeedback': {
    emote: RoomEmoteKind;
    bubbleText?: string;
    celebrate?: boolean;
  };
  /** Phaser -> React（二级俯视角小房间）：点击房间里的小人触发趣味冒泡 */
  'roomStage:characterClicked': {
    actorName: string;
    isPlayer: boolean;
  };
  /** Phaser -> React（二级俯视角小房间）：同步小人屏幕位置与气泡文案，由 DOM 层渲染超清晰 12px 像素字 */
  'roomStage:overlaySync': {
    tags: Array<{ id: string; label: string; isPlayer: boolean; x: number; y: number }>;
    callout: string | null;
  };
  /** React -> Phaser（开卡演出舞台）：播放撕包特效 */
  'drawStage:playPackTear': {
    packId?: string;
    packName: string;
    tier: PackShowTier;
    animSpeed: AnimationSpeed;
  };
  /** React -> Phaser（开卡演出舞台）：播放单卡稀有度翻面 / 死亡警示 / 免死碎盾演出 */
  'drawStage:playCardReveal': {
    rarity: Rarity;
    cardName: string;
    isDeath: boolean;
    shieldTriggered: boolean;
    shieldName?: string;
    animSpeed: AnimationSpeed;
  };
  /** React -> Phaser（开卡演出舞台）：播放 6 面骰子滚动定格动画 */
  'drawStage:playDiceRoll': {
    finalValue: number;
    usedLuckyDice: boolean;
    animSpeed: AnimationSpeed;
  };
  /** Phaser -> React：舞台已就绪并回传当前渲染信息 */
  'stage:ready': {
    rendererType: string;
    activeKey: string;
    usedPlaceholder: boolean;
    renderStyle: RenderStyle;
  };
  /** Phaser -> React：舞台已响应指令并完成形象切换 */
  'stage:characterChanged': {
    stage: LifeStage;
    moodState: CharacterMoodState;
    assetKey: string;
    usedPlaceholder: boolean;
  };
  /** Phaser -> React：玩家点击了舞台上的角色 */
  'stage:characterClicked': {
    stage: LifeStage;
    timestamp: number;
  };
  /** Phaser -> React：开卡演出舞台已就绪 */
  'drawStage:ready': {
    rendererType: string;
  };
  /** Phaser -> React：骰子滚动动画定格完成 */
  'drawStage:diceSettled': {
    finalValue: number;
  };
}

type EventKey = keyof GameEventMap;
type EventHandler<K extends EventKey> = (payload: GameEventMap[K]) => void;

class TypedEventBus {
  private listeners = new Map<EventKey, Set<EventHandler<never>>>();

  on<K extends EventKey>(event: K, handler: EventHandler<K>): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    bucket.add(handler as EventHandler<never>);
    return () => this.off(event, handler);
  }

  off<K extends EventKey>(event: K, handler: EventHandler<K>): void {
    this.listeners.get(event)?.delete(handler as EventHandler<never>);
  }

  emit<K extends EventKey>(event: K, payload: GameEventMap[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    bucket.forEach((fn) => {
      (fn as EventHandler<K>)(payload);
    });
  }

  clear(): void {
    this.listeners.clear();
  }
}

export const gameEventBus = new TypedEventBus();
