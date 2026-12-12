'use client';

import { useMemo, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import type { ActivityStats } from '@/lib/content';

type HeatmapProps = {
  activities: ActivityStats[];
};

type DayCell = { date: string; activity: ActivityStats | null };

function getDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function getWeeksData(activities: ActivityStats[]) {
  const activityMap = new Map<string, ActivityStats>();
  activities.forEach((activity) => {
    activityMap.set(activity.date, activity);
  });

  const today = new Date();
  const endDate = new Date(today); // 结束日期设为今天

  const weeks: Array<Array<DayCell>> = [];

  // 生成52周的数据
  for (let weekIndex = 0; weekIndex < 52; weekIndex++) {
    const week: Array<DayCell> = [];

    for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
      const currentDate = new Date(endDate);
      currentDate.setDate(currentDate.getDate() - (51 - weekIndex) * 7 - (6 - dayIndex));

      const dateString = getDateString(currentDate);
      const activity = activityMap.get(dateString) || null;

      week.push({ date: dateString, activity });
    }

    weeks.push(week);
  }

  return weeks;
}

function getIntensityClass(total: number) {
  if (total >= 3) return 'bg-heatmap-high';
  if (total === 2) return 'bg-heatmap-medium';
  if (total === 1) return 'bg-heatmap-low';
  return 'bg-[var(--heatmap-empty)]';
}

export function ActivityHeatmap({ activities }: HeatmapProps) {
  const t = useTranslations();
  const rootRef = useRef<HTMLDivElement>(null);
  const [hoveredCell, setHoveredCell] = useState<DayCell | null>(null);
  const [selectedCell, setSelectedCell] = useState<DayCell | null>(null);
  const weeks = useMemo(() => getWeeksData(activities), [activities]);
  function selectTouch(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch' || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const r = event.currentTarget.getBoundingClientRect();
    const col = Math.max(0, Math.min(51, Math.floor((event.clientX - r.left) / r.width * 52)));
    const row = Math.max(0, Math.min(6, Math.floor((event.clientY - r.top) / r.height * 7)));
    setHoveredCell(null);
    setSelectedCell(weeks[col][row]);
  }

  const totalActivities = weeks.flat().reduce((sum, day) => sum + (day.activity?.total ?? 0), 0);
  const activeCell = hoveredCell ?? selectedCell;
  const focusDate = selectedCell?.date ?? weeks[51][6].date;

  useEffect(() => {
    if (!selectedCell) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setSelectedCell(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedCell(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [selectedCell]);

  return (
    <div ref={rootRef} className="relative">
      <div className="p-1">
        <div className="grid touch-pan-y grid-flow-col grid-cols-[repeat(52,1fr)] grid-rows-7 gap-[2px]"
          onPointerDown={event => {
            if (event.pointerType === 'touch') event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={selectTouch} onPointerUp={selectTouch}>
          {weeks.map((week, weekIndex) =>
            week.map((day, dayIndex) => {
              const key = `${weekIndex}-${dayIndex}`;
              const intensity = getIntensityClass(day.activity?.total ?? 0);
              const isSelected = selectedCell?.date === day.date;
              const label = day.activity
                ? `${day.date} ${t('home.footprint.total')}:${day.activity.total}`
                : `${day.date} ${t('home.footprint.noActivity')}`;

              return (
                <button
                  key={key}
                  type="button"
                  tabIndex={day.date === focusDate ? 0 : -1}
                  aria-label={label}
                  aria-pressed={isSelected}
                  className={`block min-h-0 min-w-0 w-full aspect-square rounded-[1px] border-0 p-0 transition-colors duration-300 cursor-pointer hover:ring-1 hover:ring-hud-line focus-visible:outline-1 focus-visible:outline-hud-strong ${
                    isSelected ? 'ring-1 ring-hud-strong' : ''
                  } ${intensity}`}
                  onPointerEnter={e => { if (e.pointerType === 'mouse') setHoveredCell(day); }}
                  onMouseLeave={() => setHoveredCell(null)}
                  onFocus={() => setHoveredCell(day)}
                  onBlur={() => setHoveredCell(null)}
                  onKeyDown={e => {
                    const step = ({ ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 } as Record<string, number>)[e.key];
                    if (!step) return;
                    e.preventDefault();
                    const index = weekIndex * 7 + dayIndex + step;
                    const next = weeks[Math.floor(index / 7)]?.[index % 7];
                    if (next) {
                      setSelectedCell(next);
                      (e.currentTarget.parentElement?.children[index] as HTMLElement)?.focus();
                    }
                  }}
                  onClick={() => setSelectedCell((current) => (current?.date === day.date ? null : day))}
                />
              );
            })
          )}
        </div>
      </div>

      <div role="status" className="mt-3 flex min-h-4 items-center justify-between gap-1 font-mono text-[11px] text-hud-muted">
        {activeCell ? (
          <span className="text-hud-link">
            {activeCell.date} · {activeCell.activity ?
              (['posts','daily','moments'] as const).filter(k => activeCell.activity![k])
                .map(k => t('home.footprint.' + k) + ' ' + activeCell.activity![k]).join(' · ')
              : t('home.footprint.noActivity')}
          </span>
        ) : <span>{t('home.footprint.totalActivities')} · {totalActivities}</span>}
        <span className={activeCell ? 'hidden sm:inline' : ''}>{t('home.footprint.past52Weeks')}</span>
      </div>
    </div>
  );
}
