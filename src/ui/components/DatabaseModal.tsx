import { useMemo, useState } from 'react';
import {
  ALL_CARDS,
  ALL_PACKS,
  ALL_SIMPLE_ACTIONS,
  getCardPolarity,
  JOB_CATALOG,
  NON_DEATH_DAILY_CARDS,
  TABLE_REGISTRY,
  type TableRegistryItem,
} from '../../game/data';
import { soundEngine } from '../../game/audio/soundEngine';
import { PixelIcon } from '../pixel/PixelIcon';
import { PixelModalShell } from '../pixel/PixelComponents';

interface DatabaseModalProps {
  onClose: () => void;
}

export function DatabaseModal({ onClose }: DatabaseModalProps) {
  const [selectedId, setSelectedId] = useState<TableRegistryItem['id']>(
    TABLE_REGISTRY[0].id,
  );
  const [query, setQuery] = useState('');

  const activeTable =
    TABLE_REGISTRY.find((t) => t.id === selectedId) ?? TABLE_REGISTRY[0];

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeTable.rows;
    return activeTable.rows.filter((row) =>
      row.some((cell) => cell.toLowerCase().includes(q)),
    );
  }, [activeTable, query]);

  const positiveCount = NON_DEATH_DAILY_CARDS.filter(
    (c) => getCardPolarity(c) === 'positive',
  ).length;
  const negativeCount = NON_DEATH_DAILY_CARDS.length - positiveCount;
  const posPct = Math.round((positiveCount / NON_DEATH_DAILY_CARDS.length) * 100);

  const handleDownloadCsv = () => {
    soundEngine.playClick();
    const content = activeTable.rawCsv.startsWith('\uFEFF')
      ? activeTable.rawCsv
      : `\uFEFF${activeTable.rawCsv}`;
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeTable.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <PixelModalShell
      testId="database-modal"
      title="游戏数据总表（CSV 实时直连）"
      subtitle={`全部卡牌 ${ALL_CARDS.length} 张 · 正负比 ${positiveCount}:${negativeCount} (${posPct}%:${100 - posPct}%) · 职业 ${JOB_CATALOG.length} · 日常行动 ${ALL_SIMPLE_ACTIONS.length} · 卡包 ${ALL_PACKS.length}`}
      icon="monitor"
      maxWidthClass="max-w-6xl"
      onClose={onClose}
      closeTestId="btn-close-database"
      headerRight={
        <button
          type="button"
          data-testid="btn-download-csv"
          onClick={handleDownloadCsv}
          className="pixel-btn pixel-btn-green px-2.5 py-1 text-[11px]"
        >
          导出当前 CSV
        </button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="pixel-panel px-3 py-2 text-xs text-[#3a4258]">
          直接编辑项目里的{' '}
          <code className="border border-[#2a2a3a]/40 bg-[#fef5d4] px-1.5 py-0.5 text-[#8c4f14]">
            data_tables/{activeTable.filename}
          </code>{' '}
          保存即可自动热更新；改完后可运行{' '}
          <code className="border border-[#2a2a3a]/40 bg-[#dceeff] px-1.5 py-0.5 text-[#204c92]">
            npm run data:check
          </code>{' '}
          校验数据完整性。
        </div>

        {/* 12 张表格切换标签 */}
        <div className="flex flex-wrap gap-1.5">
          {TABLE_REGISTRY.map((tbl) => {
            const active = tbl.id === activeTable.id;
            return (
              <button
                key={tbl.id}
                type="button"
                data-testid={`db-tab-${tbl.id}`}
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedId(tbl.id);
                  setQuery('');
                }}
                className={`pixel-btn px-2.5 py-1 text-[11px] ${
                  active ? 'pixel-btn-primary' : 'pixel-btn-default'
                }`}
              >
                {tbl.title} ({tbl.rows.length})
              </button>
            );
          })}
        </div>

        {/* 搜索框 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex w-full max-w-md items-center gap-2">
            <PixelIcon name="search" size={16} />
            <input
              type="text"
              data-testid="db-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`在「${activeTable.title}」中按 ID / 名称 / 任意字段筛选...`}
              className="pixel-input flex-1 px-2.5 py-1.5 text-xs"
            />
          </div>
          <span className="text-xs text-[#5a6584] tabular-nums">
            显示 {filteredRows.length} / {activeTable.rows.length} 行 ·{' '}
            {activeTable.headers.length} 列
          </span>
        </div>

        {/* 表格主体 */}
        <div className="pixel-inset max-h-[54vh] overflow-auto bg-white">
          <table className="min-w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#49577a] text-white">
              <tr>
                {activeTable.headers.map((header) => (
                  <th
                    key={header}
                    className="whitespace-nowrap border-r border-b-2 border-[#2a2a3a] px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={Math.max(1, activeTable.headers.length)}
                    className="px-4 py-8 text-center text-[#5a6584]"
                  >
                    没有匹配「{query}」的记录。
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, idx) => (
                  <tr
                    key={`${activeTable.id}_${row[0] ?? idx}_${idx}`}
                    className={`border-b border-[#d4dceb] hover:bg-[#edf5ff] ${
                      idx % 2 === 0 ? 'bg-white' : 'bg-[#f6f8fc]'
                    }`}
                  >
                    {activeTable.headers.map((header, colIdx) => {
                      const val = row[colIdx] ?? '';
                      return (
                        <td
                          key={`${header}_${colIdx}`}
                          className={`border-r border-[#dce3f0] px-2.5 py-1.5 align-top ${
                            colIdx === 0
                              ? 'whitespace-nowrap font-bold text-[#9a5514]'
                              : colIdx === 1
                                ? 'whitespace-nowrap font-bold text-[#24293d]'
                                : 'max-w-[260px] text-[#3a4258]'
                          }`}
                        >
                          {val || <span className="text-[#a4b0c6]">-</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PixelModalShell>
  );
}
