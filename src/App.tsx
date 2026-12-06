import { useEffect, useState } from 'react';
import { ALL_CARDS } from './game/data';
import {
  advanceYear,
  applyForJob,
  clearCodex,
  clearGameState,
  createNewGame,
  depositInvestment,
  getCharacterMoodState,
  loadCodex,
  loadGameState,
  loadSettings,
  marryNpc,
  openBirthPack,
  openPack,
  performSimpleAction,
  performSocialAction,
  resolveNpcEvent,
  rollDiceAndFinishDraw,
  saveSettings,
  sellAsset,
  takePendingExam,
  takeSemesterExam,
  useConsumableAsset,
  withdrawInvestment,
  workForPromotion,
  type CodexData,
  type DrawnCardOutcome,
  type ExamRecord,
  type ExamStrategy,
  type GameSettings,
  type GameState,
  type GenderStyle,
  type NpcInstance,
  type SocialActionType,
} from './game/core';
import { gameEventBus } from './game/bridge/eventBus';
import { soundEngine } from './game/audio/soundEngine';
import { resolvePlayerSeed } from './game/pixel/characterDNA';
import { StartScreen } from './ui/components/StartScreen';
import { MainGameView, resolveHomeRoomKey } from './ui/components/MainGameView';
import { SubModuleView } from './ui/components/SubModuleView';
import { DrawPackModal } from './ui/components/DrawPackModal';
import { ExamModal } from './ui/components/ExamModal';
import { NpcEventModal } from './ui/components/NpcEventModal';
import { WeddingModal } from './ui/components/WeddingModal';
import { LogModal } from './ui/components/LogModal';
import { CodexModal } from './ui/components/CodexModal';
import { DatabaseModal } from './ui/components/DatabaseModal';
import { SettingsModal } from './ui/components/SettingsModal';
import { EndingModal } from './ui/components/EndingModal';
import { PACK_BY_ID } from './game/data/packs';
import type { ModuleId } from './ui/uiHelpers';
import { PixelIcon } from './ui/pixel/PixelIcon';

type ScreenMode = 'start' | 'main' | 'module';

export function App() {
  const [screen, setScreen] = useState<ScreenMode>('start');
  const [activeModule, setActiveModule] = useState<ModuleId>('study_work');
  const [gameState, setGameState] = useState<GameState | null>(() => loadGameState());
  const [codex, setCodex] = useState<CodexData>(() => loadCodex());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());

  const [showDrawModal, setShowDrawModal] = useState(false);
  const [latestOutcomes, setLatestOutcomes] = useState<{
    packId: string;
    packName: string;
    outcomes: DrawnCardOutcome[];
  } | null>(null);
  const [lastDiceUsedLucky, setLastDiceUsedLucky] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [showCodexModal, setShowCodexModal] = useState(false);
  const [showDatabaseModal, setShowDatabaseModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showExamModal, setShowExamModal] = useState(false);
  const [latestExamResult, setLatestExamResult] = useState<ExamRecord | null>(null);
  const [showNpcEventModal, setShowNpcEventModal] = useState(false);
  const [weddingPartner, setWeddingPartner] = useState<NpcInstance | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'warn' | 'good' } | null>(
    null,
  );

  // 同步全局渲染风格、动画速度与音效开关
  useEffect(() => {
    document.documentElement.dataset.renderStyle = settings.renderStyle;
    soundEngine.setEnabled(settings.soundEnabled);
    gameEventBus.emit('stage:setRenderStyle', { renderStyle: settings.renderStyle });
    gameEventBus.emit('stage:setAnimSpeed', { animSpeed: settings.animSpeed });
  }, [settings]);

  // 同步角色阶段、情绪、程序化外貌种子与居所升级到 Phaser 4 主舞台
  useEffect(() => {
    if (!gameState || screen !== 'main') return;
    gameEventBus.emit('stage:updateCharacter', {
      stage: gameState.stage,
      moodState: getCharacterMoodState(gameState),
      age: gameState.age,
      bubbleText: gameState.bubbleText,
      appearanceSeed: resolvePlayerSeed(gameState.playerName, gameState.appearanceSeed),
      genderStyle: gameState.genderStyle ?? 'auto',
      isSick: gameState.isSick,
      homeRoomKey: resolveHomeRoomKey(gameState),
    });
  }, [
    screen,
    gameState?.stage,
    gameState?.age,
    gameState?.isSick,
    gameState?.stats.health,
    gameState?.stats.mood,
    gameState?.appearanceSeed,
    gameState?.genderStyle,
    gameState?.assets.length,
    gameState?.money,
  ]);

  // 监听点击 Phaser 舞台角色或小房间 NPC 彩蛋音效
  useEffect(() => {
    const offStage = gameEventBus.on('stage:characterClicked', () => {
      soundEngine.playClick();
    });
    const offRoom = gameEventBus.on('roomStage:characterClicked', () => {
      soundEngine.playClick();
    });
    return () => {
      offStage();
      offRoom();
    };
  }, []);

  const flashToast = (text: string, tone: 'info' | 'warn' | 'good' = 'info') => {
    setToast({ text, tone });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const refreshCodex = () => setCodex(loadCodex());

  const handleStartNewRun = (
    playerName: string,
    appearance?: { appearanceSeed: number; genderStyle: GenderStyle },
  ) => {
    const fresh = createNewGame(playerName, undefined, undefined, appearance);
    setGameState(fresh);
    setLatestOutcomes(null);
    setScreen('main');
    setShowDrawModal(true);
    refreshCodex();
  };

  const handleContinueRun = () => {
    if (!gameState) return;
    setScreen('main');
    if (gameState.drawSession?.isBirthPack && !gameState.drawSession.diceRolled) {
      setShowDrawModal(true);
    }
  };

  const handleAdvanceYear = () => {
    if (!gameState) return;
    const res = advanceYear(gameState);
    if (!res.ok) {
      soundEngine.playError();
      flashToast(res.message, 'warn');
      if (gameState.education.pendingExam) {
        setShowExamModal(true);
      } else if (gameState.pendingNpcEvent) {
        setShowNpcEventModal(true);
      } else if (gameState.age === gameState.nextDrawAge) {
        setShowDrawModal(true);
      }
      return;
    }

    setGameState(res.state);
    refreshCodex();

    if (res.state.isGameOver) {
      soundEngine.playDeath();
    } else {
      soundEngine.playNewYear();
      if (res.state.education.pendingExam) {
        setLatestExamResult(null);
        setShowExamModal(true);
      } else if (res.state.pendingNpcEvent) {
        setShowNpcEventModal(true);
      }
      if (res.data?.isDrawYear) {
        flashToast(`来到 ${res.state.age} 岁！今年是命运开卡年，可先筹钱再点「开卡」。`, 'good');
      }
    }
  };

  const handleSubmitExam = (strategy: ExamStrategy, majorId?: string) => {
    if (!gameState) return;
    const res = takePendingExam(gameState, strategy, majorId);
    if (!res.ok) {
      soundEngine.playError();
      flashToast(res.message, 'warn');
      return;
    }
    soundEngine.playSuccess();
    setGameState(res.state);
    setLatestExamResult(res.data ?? null);
    gameEventBus.emit('stage:playAction', {
      action: res.data?.grade === 'S' || res.data?.grade === 'A' ? 'celebrate' : 'bounce',
    });
  };

  const handleCloseExamResult = () => {
    setLatestExamResult(null);
    setShowExamModal(false);
    if (gameState?.pendingNpcEvent) {
      setShowNpcEventModal(true);
    }
  };

  const handleResolveNpcEvent = (choiceId: string) => {
    if (!gameState) return;
    const res = resolveNpcEvent(gameState, choiceId);
    if (!res.ok) {
      soundEngine.playError();
      flashToast(res.message, 'warn');
      return;
    }
    soundEngine.playSuccess();
    setGameState(res.state);
    setShowNpcEventModal(false);
    flashToast(res.message, 'good');
  };

  const handleConfirmWedding = (npcId: string, styleId: string, venueId: string) => {
    if (!gameState) return;
    const res = marryNpc(gameState, npcId, styleId, venueId);
    if (!res.ok) {
      soundEngine.playError();
      flashToast(res.message, 'warn');
      return;
    }
    soundEngine.playSuccess();
    setGameState(res.state);
    setWeddingPartner(null);
    gameEventBus.emit('stage:playAction', { action: 'celebrate' });
    flashToast(res.message, 'good');
  };

  const handleOpenPack = (packId: string) => {
    if (!gameState) return;
    const res =
      packId === 'pack_birth' ? openBirthPack(gameState) : openPack(gameState, packId);
    if (!res.ok) {
      soundEngine.playError();
      flashToast(res.message, 'warn');
      return;
    }

    setGameState(res.state);
    refreshCodex();

    const packName =
      packId === 'pack_birth'
        ? '0 岁初生命运包'
        : PACK_BY_ID[packId]?.name ?? '命运卡包';
    setLatestOutcomes({ packId, packName, outcomes: res.data ?? [] });
    const hasHighRarity = (res.data ?? []).some(
      (o) => o.rarity === 'SR' || o.rarity === 'SSR' || o.rarity === 'UR',
    );
    gameEventBus.emit('stage:playAction', {
      action: hasHighRarity ? 'celebrate' : 'bounce',
    });
  };

  const handleRollDice = () => {
    if (!gameState) return;
    const res = rollDiceAndFinishDraw(gameState);
    if (!res.ok) {
      soundEngine.playError();
      flashToast(res.message, 'warn');
      return;
    }
    setLastDiceUsedLucky(Boolean(res.data?.usedLuckyDice));
    setGameState(res.state);
    flashToast(res.message, 'good');
  };

  const applyActionResult = (res: { ok: boolean; message: string; state: GameState }) => {
    if (!res.ok) {
      soundEngine.playError();
      flashToast(res.message, 'warn');
      return;
    }
    soundEngine.playSuccess();
    setGameState(res.state);
    refreshCodex();
    flashToast(res.message, 'good');
  };

  const handleUpdateSettings = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleResetSave = () => {
    clearGameState();
    setGameState(null);
    setShowDrawModal(false);
    setLatestOutcomes(null);
    setShowSettingsModal(false);
    setScreen('start');
    flashToast('已清除当前进度存档。', 'info');
  };

  const handleClearCodex = () => {
    const empty = clearCodex();
    setCodex(empty);
    flashToast('已清空永久卡牌图鉴记录。', 'info');
  };

  return (
    <div className="min-h-screen text-[#24293d]">
      {/* 顶部像素轻提示 Toast */}
      {toast && (
        <div
          data-testid="toast-banner"
          className={`fixed top-3 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 border-2 border-[#2a2a3a] px-4 py-2 text-xs font-bold shadow-[3px_3px_0_#2a2a3a] ${
            toast.tone === 'warn'
              ? 'bg-[#fde4e8] text-[#882434]'
              : toast.tone === 'good'
                ? 'bg-[#e2f6e6] text-[#246840]'
                : 'bg-[#f4f6fc] text-[#24293d]'
          }`}
        >
          <PixelIcon
            name={toast.tone === 'warn' ? 'bubble_alert' : toast.tone === 'good' ? 'check' : 'bulb'}
            size={16}
          />
          <span>{toast.text}</span>
        </div>
      )}

      {screen === 'start' || !gameState ? (
        <StartScreen
          savedRun={gameState}
          codex={codex}
          totalCardCount={ALL_CARDS.length}
          onStartNewRun={handleStartNewRun}
          onContinueRun={handleContinueRun}
          onOpenCodex={() => setShowCodexModal(true)}
          onOpenDatabase={() => setShowDatabaseModal(true)}
          onOpenSettings={() => setShowSettingsModal(true)}
        />
      ) : screen === 'main' ? (
        <MainGameView
          state={gameState}
          renderStyle={settings.renderStyle}
          onAdvanceYear={handleAdvanceYear}
          onOpenModule={(id) => {
            setActiveModule(id);
            setScreen('module');
          }}
          onOpenDrawModal={() => setShowDrawModal(true)}
          onOpenExamModal={() => {
            setLatestExamResult(null);
            setShowExamModal(true);
          }}
          onOpenNpcEventModal={() => setShowNpcEventModal(true)}
          onOpenLog={() => setShowLogModal(true)}
          onOpenCodex={() => setShowCodexModal(true)}
          onOpenSettings={() => setShowSettingsModal(true)}
        />
      ) : (
        <SubModuleView
          moduleId={activeModule}
          state={gameState}
          onBack={() => setScreen('main')}
          onSimpleAction={(id) => applyActionResult(performSimpleAction(gameState, id))}
          onApplyJob={(jobId) => applyActionResult(applyForJob(gameState, jobId))}
          onPromoteJob={() => applyActionResult(workForPromotion(gameState))}
          onTakeSemesterExam={() => applyActionResult(takeSemesterExam(gameState))}
          onOpenPendingExam={() => {
            setLatestExamResult(null);
            setShowExamModal(true);
          }}
          onSocialAction={(npcId: string, actionType: SocialActionType) =>
            applyActionResult(performSocialAction(gameState, npcId, actionType))
          }
          onOpenWeddingModal={(partner) => setWeddingPartner(partner)}
          onSellAsset={(instanceId) => applyActionResult(sellAsset(gameState, instanceId))}
          onUseConsumable={(instanceId) =>
            applyActionResult(useConsumableAsset(gameState, instanceId))
          }
          onDepositInvest={(tier, amount) =>
            applyActionResult(depositInvestment(gameState, tier, amount))
          }
          onWithdrawInvest={(tier, amount) =>
            applyActionResult(withdrawInvestment(gameState, tier, amount))
          }
        />
      )}

      {/* 开卡与掷骰子弹窗 */}
      {showDrawModal && gameState && (
        <DrawPackModal
          state={gameState}
          animSpeed={settings.animSpeed}
          renderStyle={settings.renderStyle}
          latestOutcomes={latestOutcomes}
          lastDiceUsedLucky={lastDiceUsedLucky}
          onOpenPack={handleOpenPack}
          onRollDice={handleRollDice}
          onDismissOutcomes={() => {
            setLatestOutcomes(null);
            if (gameState.isGameOver) {
              setShowDrawModal(false);
            }
          }}
          onClose={() => {
            setLatestOutcomes(null);
            setShowDrawModal(false);
          }}
        />
      )}

      {/* 升学考试弹窗 */}
      {(showExamModal || latestExamResult) && gameState && (
        <ExamModal
          state={gameState}
          latestResult={latestExamResult}
          onSubmitExam={handleSubmitExam}
          onCloseResult={handleCloseExamResult}
        />
      )}

      {/* NPC 随机事件弹窗 */}
      {showNpcEventModal && gameState?.pendingNpcEvent && !showExamModal && !latestExamResult && (
        <NpcEventModal state={gameState} onChoose={handleResolveNpcEvent} />
      )}

      {/* 婚礼筹备弹窗 */}
      {weddingPartner && gameState && (
        <WeddingModal
          state={gameState}
          partner={weddingPartner}
          onConfirmWedding={handleConfirmWedding}
          onClose={() => setWeddingPartner(null)}
        />
      )}

      {/* 人生履历弹窗 */}
      {showLogModal && gameState && (
        <LogModal logs={gameState.logs} onClose={() => setShowLogModal(false)} />
      )}

      {/* 永久卡牌图鉴弹窗 */}
      {showCodexModal && (
        <CodexModal codex={codex} onClose={() => setShowCodexModal(false)} />
      )}

      {/* CSV 数据总表浏览器弹窗 */}
      {showDatabaseModal && (
        <DatabaseModal onClose={() => setShowDatabaseModal(false)} />
      )}

      {/* 设定弹窗 */}
      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          inGame={screen !== 'start' && Boolean(gameState)}
          onUpdateSettings={handleUpdateSettings}
          onOpenDatabase={() => {
            setShowSettingsModal(false);
            setShowDatabaseModal(true);
          }}
          onReturnToTitle={() => {
            setShowSettingsModal(false);
            setScreen('start');
          }}
          onResetCurrentSave={handleResetSave}
          onClearCodex={handleClearCodex}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {/* 人生结算单 */}
      {gameState?.isGameOver && gameState.ending && !latestOutcomes && screen !== 'start' && (
        <EndingModal
          playerName={gameState.playerName}
          appearanceSeed={resolvePlayerSeed(gameState.playerName, gameState.appearanceSeed)}
          genderStyle={gameState.genderStyle ?? 'auto'}
          ending={gameState.ending}
          onOpenCodex={() => setShowCodexModal(true)}
          onPlayAgain={() =>
            handleStartNewRun(gameState.playerName, {
              appearanceSeed: Math.floor(Math.random() * 899999) + 100000,
              genderStyle: gameState.genderStyle ?? 'auto',
            })
          }
          onBackToStart={() => {
            setShowDrawModal(false);
            setScreen('start');
          }}
        />
      )}
    </div>
  );
}

export default App;
