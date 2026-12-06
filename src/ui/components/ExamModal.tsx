import { useState } from 'react';
import {
  COLLEGE_MAJORS,
  type ExamStrategy,
} from '../../game/core/educationEngine';
import type { ExamRecord, GameState } from '../../game/core/types';
import { soundEngine } from '../../game/audio/soundEngine';
import { PixelIcon } from '../pixel/PixelIcon';
import { PixelModalShell } from '../pixel/PixelComponents';

interface ExamModalProps {
  state: GameState;
  latestResult: ExamRecord | null;
  onSubmitExam: (strategy: ExamStrategy, majorId?: string) => void;
  onCloseResult: () => void;
}

export function ExamModal({
  state,
  latestResult,
  onSubmitExam,
  onCloseResult,
}: ExamModalProps) {
  const pending = state.education.pendingExam;
  const [strategy, setStrategy] = useState<ExamStrategy>('steady');
  const [majorId, setMajorId] = useState<string>(COLLEGE_MAJORS[0].id);

  if (!pending && !latestResult) return null;

  const isCollege = pending?.id === 'college_entry';
  const canSprint = state.energy >= 15;

  return (
    <PixelModalShell
      testId="exam-modal"
      title={latestResult ? `${latestResult.examName} · 放榜通知` : pending!.title}
      subtitle={latestResult ? '录取通知书已生成' : '升学关键考试节点'}
      icon="book"
      maxWidthClass="max-w-xl"
      headerRight={
        !latestResult ? (
          <div className="flex items-center gap-2 border border-[#2a2a3a] bg-[#eef2f9] px-2 py-0.5 text-[11px] font-bold text-[#24293d]">
            <span className="text-[#246840]">智 {state.stats.intellect}</span>
            <span className="text-[#a45418]">心 {state.stats.mood}</span>
          </div>
        ) : undefined
      }
    >
      {latestResult ? (
        <div className="space-y-4">
          <div className="pixel-card flex flex-col items-center p-4 text-center">
            <PixelIcon name={latestResult.grade === 'S' || latestResult.grade === 'A' ? 'charm' : 'book'} size={32} />
            <div className="mt-2 inline-flex items-baseline gap-2 border-2 border-[#2a2a3a] bg-[#fef5d4] px-4 py-1.5 tabular-nums">
              <span className="text-2xl font-bold text-[#8c4f14]">
                {latestResult.score}
              </span>
              <span className="text-xs text-[#5a6584]">
                / {latestResult.maxDisplayScore} 分
              </span>
              <span className="border border-[#2a2a3a] bg-[#ecac30] px-2 py-0.5 text-xs font-bold text-[#2a2216]">
                {latestResult.grade} 级
              </span>
            </div>
          </div>

          <div className="pixel-panel space-y-2 p-3.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#5a6584]">录取院校</span>
              <span className="font-bold text-[#246840]">{latestResult.admittedSchool}</span>
            </div>
            {latestResult.major && (
              <div className="flex items-center justify-between">
                <span className="text-[#5a6584]">录取专业</span>
                <span className="font-bold text-[#204c92]">{latestResult.major}</span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-[#5a6584]">入学奖励</span>
              <span className="font-bold text-[#9a5514]">{latestResult.rewardSummary}</span>
            </div>
          </div>

          <button
            type="button"
            data-testid="btn-exam-result-close"
            onClick={() => {
              soundEngine.playClick();
              onCloseResult();
            }}
            className="pixel-btn pixel-btn-green w-full py-2.5 text-sm"
          >
            收下录取通知书，开启新学期 ▶
          </button>
        </div>
      ) : pending ? (
        <div className="space-y-4">
          <p className="pixel-card p-3 text-xs leading-relaxed text-[#3a4258]">
            {pending.description}
          </p>

          <div>
            <div className="text-xs font-bold text-[#24293d]">1. 选择迎考策略</div>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                [
                  {
                    id: 'steady',
                    title: '稳扎稳打',
                    desc: '正常发挥，无额外消耗',
                    disabled: false,
                  },
                  {
                    id: 'sprint',
                    title: '临阵冲刺',
                    desc: '耗精力 15、心情 -4，考分 +7',
                    disabled: !canSprint,
                  },
                  {
                    id: 'relax',
                    title: '轻松应考',
                    desc: '心情 +5，考分略降 -2',
                    disabled: false,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={opt.disabled}
                  onClick={() => {
                    soundEngine.playClick();
                    setStrategy(opt.id);
                  }}
                  className={`pixel-btn flex flex-col items-start p-3 text-left ${
                    strategy === opt.id ? 'pixel-btn-gold' : 'pixel-btn-default'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.title}</div>
                  <div className="mt-1 text-[11px] font-normal opacity-85">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {isCollege && (
            <div>
              <div className="text-xs font-bold text-[#24293d]">2. 填报大学主修专业志愿</div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {COLLEGE_MAJORS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMajorId(m.id);
                    }}
                    className={`pixel-btn flex flex-col items-start p-2.5 text-left ${
                      majorId === m.id ? 'pixel-btn-primary' : 'pixel-btn-default'
                    }`}
                  >
                    <div className="text-xs font-bold">{m.label}</div>
                    <div className="mt-0.5 text-[11px] font-normal opacity-90">{m.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            data-testid="btn-exam-submit"
            onClick={() => onSubmitExam(strategy, isCollege ? majorId : undefined)}
            className="pixel-btn pixel-btn-gold w-full py-2.5 text-sm"
          >
            步入考场，立刻交卷查分！
          </button>
        </div>
      ) : null}
    </PixelModalShell>
  );
}
