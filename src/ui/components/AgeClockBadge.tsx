interface AgeClockBadgeProps {
  age: number;
  nextDrawAge: number;
  freePackOpenedThisYear: boolean;
}

/**
 * 对应手绘草图 2 / 3 右上角的复古像素液晶电子表年龄框 + 6 格倒计时灯条
 */
export function AgeClockBadge({
  age,
  nextDrawAge,
  freePackOpenedThisYear,
}: AgeClockBadgeProps) {
  const remaining = Math.max(0, nextDrawAge - age);
  const isDrawDue = age === nextDrawAge && !freePackOpenedThisYear;
  const ageText = String(age).padStart(2, '0');

  return (
    <div
      data-testid="age-clock-badge"
      className={`flex flex-col items-center border-2 border-[#2a2a3a] px-3 py-1.5 ${
        isDrawDue
          ? 'bg-[#fef2c2] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#d8a53c,2px_2px_0_#2a2a3a]'
          : 'bg-[#d8e3f2] shadow-[inset_2px_2px_0_#ffffff,inset_-2px_-2px_0_#9ba8c4,2px_2px_0_#2a2a3a]'
      }`}
    >
      {/* 液晶数码显示窗 */}
      <div className="flex items-baseline gap-1 border-2 border-[#2a2a3a] bg-[#242c42] px-2.5 py-0.5 leading-none shadow-[inset_2px_2px_0_#141927]">
        <span
          className={`text-xl font-bold tracking-widest tabular-nums ${
            isDrawDue ? 'text-[#feea84]' : 'text-[#92d4fa]'
          }`}
        >
          {ageText}
        </span>
        <span className="text-xs font-bold text-[#dce5f5]">岁</span>
      </div>

      {/* 6 格像素倒计时虚线灯 */}
      <div
        className="mt-1.5 flex items-center gap-1"
        title={
          isDrawDue
            ? '今年可开启命运卡包！'
            : `距离下次开卡还有 ${remaining} 年（${nextDrawAge} 岁）`
        }
      >
        {Array.from({ length: 6 }, (_, idx) => {
          const lit = isDrawDue ? true : idx < remaining;
          return (
            <span
              key={idx}
              className={`h-2 w-2.5 border border-[#2a2a3a] ${
                isDrawDue
                  ? 'bg-[#ecac30] animate-pixel-blink'
                  : lit
                    ? 'bg-[#4488e0]'
                    : 'bg-[#bcc7db]'
              }`}
            />
          );
        })}
      </div>

      <span
        className={`mt-1 text-[10px] font-bold leading-none ${
          isDrawDue ? 'text-[#a45218]' : 'text-[#4c5674]'
        }`}
      >
        {isDrawDue ? '今年开卡!' : remaining === 0 ? '今年已抽完' : `开卡倒计时 ${remaining}年`}
      </span>
    </div>
  );
}
