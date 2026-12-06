import { useState } from 'react';
import { LIFE_STAGE_META, type YearLogEntry } from '../../game/core/types';
import { PixelModalShell } from '../pixel/PixelComponents';

interface LogModalProps {
  logs: YearLogEntry[];
  onClose: () => void;
}

const CAT_LABELS: Record<YearLogEntry['category'] | 'all', string> = {
  all: '全部',
  birth: '初生',
  draw: '抽卡',
  year: '年度',
  action: '行动',
  quest: '任务',
  milestone: '里程碑',
  ending: '结局',
};

export function LogModal({ logs, onClose }: LogModalProps) {
  const [filter, setFilter] = useState<YearLogEntry['category'] | 'all'>('all');
  const filtered = filter === 'all' ? logs : logs.filter((l) => l.category === filter);

  return (
    <PixelModalShell
      title="人生履历（年度日志）"
      subtitle={`共记录 ${logs.length} 条人生足迹`}
      icon="clock"
      maxWidthClass="max-w-2xl"
      onClose={onClose}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'draw', 'year', 'quest', 'milestone', 'action'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFilter(cat)}
              className={`pixel-btn px-2.5 py-1 text-xs ${
                filter === cat ? 'pixel-btn-gold' : 'pixel-btn-default'
              }`}
            >
              {CAT_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="max-h-[58vh] space-y-2 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="pixel-panel py-10 text-center text-xs text-[#5a6584]">
              暂无该分类履历记录
            </div>
          ) : (
            filtered.map((entry, idx) => (
              <div
                key={`${entry.age}-${idx}`}
                className="pixel-card flex items-start gap-2 px-3 py-2 text-xs"
              >
                <span className="shrink-0 border border-[#2a2a3a] bg-[#fef5d4] px-2 py-0.5 font-bold tabular-nums text-[#8c4f14]">
                  {entry.age}岁
                </span>
                <span className="shrink-0 border border-[#4488e0] bg-[#dceeff] px-1.5 py-0.5 text-[10px] font-bold text-[#204c92]">
                  {LIFE_STAGE_META[entry.stage].label}
                </span>
                <span className="leading-relaxed text-[#24293d]">{entry.text}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </PixelModalShell>
  );
}
