import type { GameSettings } from '../../game/core/types';
import { PixelIcon } from '../pixel/PixelIcon';
import { PixelModalShell } from '../pixel/PixelComponents';

interface SettingsModalProps {
  settings: GameSettings;
  inGame: boolean;
  onUpdateSettings: (next: GameSettings) => void;
  onOpenDatabase: () => void;
  onReturnToTitle: () => void;
  onResetCurrentSave: () => void;
  onClearCodex: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  inGame,
  onUpdateSettings,
  onOpenDatabase,
  onReturnToTitle,
  onResetCurrentSave,
  onClearCodex,
  onClose,
}: SettingsModalProps) {
  return (
    <PixelModalShell
      testId="settings-modal"
      title="系统设定"
      subtitle="纯像素渲染 · Web Audio 8-bit 本地音效"
      icon="gear"
      maxWidthClass="max-w-md"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="pixel-panel space-y-3.5 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="font-bold text-[#24293d]">8-bit 电子音效</div>
              <div className="text-[11px] text-[#5a6584]">Web Audio 本地合成，无需外链音频</div>
            </div>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ ...settings, soundEnabled: !settings.soundEnabled })
              }
              className={`pixel-btn px-3 py-1.5 text-xs ${
                settings.soundEnabled ? 'pixel-btn-green' : 'pixel-btn-default'
              }`}
            >
              <PixelIcon name={settings.soundEnabled ? 'sound_on' : 'sound_off'} size={14} />
              <span>{settings.soundEnabled ? '已开启' : '已静音'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 border-t-2 border-[#d4dceb] pt-3">
            <div>
              <div className="font-bold text-[#24293d]">开卡翻面动画速度</div>
              <div className="text-[11px] text-[#5a6584]">快速模式适合连拆多包</div>
            </div>
            <div className="flex gap-1.5">
              {(['normal', 'fast'] as const).map((speed) => (
                <button
                  key={speed}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, animSpeed: speed })}
                  className={`pixel-btn px-3 py-1.5 text-xs ${
                    settings.animSpeed === speed ? 'pixel-btn-gold' : 'pixel-btn-default'
                  }`}
                >
                  {speed === 'normal' ? '正常' : '快速'}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 border-t-2 border-[#d4dceb] pt-3">
            <div>
              <div className="font-bold text-[#24293d]">像素采样模式 (renderStyle)</div>
              <div className="text-[11px] text-[#5a6584]">纯像素推荐保持「像素」最近邻锐利采样</div>
            </div>
            <div className="flex gap-1.5">
              {(['pixel', 'smooth'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, renderStyle: mode })}
                  className={`pixel-btn px-3 py-1.5 text-xs ${
                    settings.renderStyle === mode ? 'pixel-btn-primary' : 'pixel-btn-default'
                  }`}
                >
                  {mode === 'pixel' ? '像素' : '平滑'}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            data-testid="btn-open-database-settings"
            onClick={onOpenDatabase}
            className="pixel-btn pixel-btn-primary w-full py-2 text-xs"
          >
            <PixelIcon name="monitor" size={16} />
            <span>查看已绑定的 CSV 数据总表（12 张表）</span>
          </button>
          {inGame && (
            <button
              type="button"
              onClick={onReturnToTitle}
              className="pixel-btn pixel-btn-default w-full py-2 text-xs"
            >
              返回开始页（当前进度已自动保存）
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onResetCurrentSave}
              className="pixel-btn pixel-btn-gold py-2 text-xs"
            >
              重置当前存档
            </button>
            <button
              type="button"
              onClick={onClearCodex}
              className="pixel-btn pixel-btn-danger py-2 text-xs"
            >
              清空永久图鉴
            </button>
          </div>
          <div className="border-t-2 border-[#d4dceb] pt-2 text-center text-[11px] text-[#5a6584]">
            Pixel Art Credits: limezu.itch.io · Font: Fusion Pixel 12px (OFL)
          </div>
        </div>
      </div>
    </PixelModalShell>
  );
}
