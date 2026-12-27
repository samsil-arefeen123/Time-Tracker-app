import { addDays, format, subDays } from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Category, DailySummary, SplitLogSegment, UnloggedGap } from '../types';
import {
  formatDuration,
  formatDurationFromMs,
  formatTimeShort,
  getDayWindow,
  isEndOfDayBoundary,
  parseDateKey,
  resolveLogLabel,
  toDateKey,
} from '../lib/timeUtils';

interface DailyTimelineProps {
  selectedDateKey: string;
  onSelectDateKey: (dateKey: string) => void;
  summary: DailySummary;
  categories: Category[];
  now: Date;
  onAddManual: (dateKey: string) => void;
  onEditSegment: (segment: SplitLogSegment) => void;
  onFillGap: (gap: UnloggedGap) => void;
}

type TimelineItem =
  | { kind: 'segment'; startMs: number; segment: SplitLogSegment }
  | { kind: 'gap'; startMs: number; gap: UnloggedGap };

const RULER_TICKS = [0, 6, 12, 18, 24];

function computeRowMinHeightPx(durationMinutes: number): number {
  const clamped = Math.max(15, Math.min(480, durationMinutes));
  return Math.round(52 + ((clamped - 15) / (480 - 15)) * 64);
}

export function DailyTimeline({
  selectedDateKey,
  onSelectDateKey,
  summary,
  categories,
  now,
  onAddManual,
  onEditSegment,
  onFillGap,
}: DailyTimelineProps) {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const selectedDate = parseDateKey(selectedDateKey);
  const todayKey = toDateKey(now);
  const isToday = selectedDateKey === todayKey;
  const windowInfo = getDayWindow(selectedDateKey, now);

  const items: TimelineItem[] = [
    ...summary.segments.map((segment) => ({
      kind: 'segment' as const,
      startMs: new Date(segment.startTime).getTime(),
      segment,
    })),
    ...summary.gaps.map((gap) => ({
      kind: 'gap' as const,
      startMs: new Date(gap.startTime).getTime(),
      gap,
    })),
  ].sort((a, b) => a.startMs - b.startMs);

  const dayStartMs = windowInfo.dayStart.getTime();
  const dayTotalMs = 24 * 60 * 60_000;
  const nowPct =
    windowInfo.status === 'today'
      ? Math.min(100, Math.max(0, ((now.getTime() - dayStartMs) / dayTotalMs) * 100))
      : null;

  return (
    <section aria-label="24-Hour Daily Timeline" className="pb-12">
      {/* Date Navigation & Add Manual Entry */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--rule-hairline)] py-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-[var(--radius-sm)] border border-[var(--rule-hairline)]">
            <button
              type="button"
              onClick={() => onSelectDateKey(toDateKey(subDays(selectedDate, 1)))}
              aria-label="Previous day"
              className="tactile-transition flex min-h-[44px] min-w-[44px] items-center justify-center border-r border-[var(--rule-hairline)] text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <label htmlFor="timeline-date-picker" className="sr-only">
              Select date
            </label>
            <input
              id="timeline-date-picker"
              type="date"
              value={selectedDateKey}
              onChange={(e) => {
                if (e.target.value) onSelectDateKey(e.target.value);
              }}
              className="tabular min-h-[44px] bg-transparent px-2.5 text-sm font-medium text-[var(--ink-primary)]"
            />

            <button
              type="button"
              onClick={() => onSelectDateKey(toDateKey(addDays(selectedDate, 1)))}
              aria-label="Next day"
              className="tactile-transition flex min-h-[44px] min-w-[44px] items-center justify-center border-l border-[var(--rule-hairline)] text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {!isToday && (
            <button
              type="button"
              onClick={() => onSelectDateKey(todayKey)}
              className="tactile-transition min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
            >
              Today
            </button>
          )}

          <span className="hidden text-sm text-[var(--ink-muted)] sm:inline">
            {format(selectedDate, 'EEEE, MMM d')}
          </span>
        </div>

        <button
          type="button"
          onClick={() => onAddManual(selectedDateKey)}
          className="tactile-transition tactile-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--rule-strong)] bg-[var(--surface)] px-3.5 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-elevated)]"
        >
          <Plus className="h-4 w-4" />
          <span>Add manual entry</span>
        </button>
      </div>

      {/* Daily Summary Strip + 24-Hour Spatial Ruler */}
      <div className="border-b border-[var(--rule-hairline)] py-4">
        <div className="mb-4 grid grid-cols-2 gap-y-3 border-b border-[var(--rule-hairline)] pb-4 sm:grid-cols-4 sm:gap-y-0">
          <div className="pr-3 sm:border-r sm:border-[var(--rule-hairline)]">
            <div className="text-xs text-[var(--ink-muted)]">Logged</div>
            <div className="tabular mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
              {formatDuration(summary.totalLoggedMinutes)}
            </div>
          </div>

          <div className="pl-3 sm:border-r sm:border-[var(--rule-hairline)] sm:px-4">
            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#10B981' }} />
              <span>Productive</span>
            </div>
            <div className="tabular mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
              {formatDuration(summary.byTypeMinutes.productive)}
            </div>
          </div>

          <div className="pr-3 sm:border-r sm:border-[var(--rule-hairline)] sm:px-4">
            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#F43F5E' }} />
              <span>Wasted</span>
            </div>
            <div className="tabular mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
              {formatDuration(summary.byTypeMinutes.wasted)}
            </div>
          </div>

          <div className="pl-3 sm:pl-4">
            <div className="text-xs text-[var(--ink-muted)]">Unlogged gaps</div>
            <div className="tabular mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
              {formatDuration(summary.flaggedGapMinutes)}
            </div>
          </div>
        </div>

        {/* 24-Hour Horizontal Spatial Ruler */}
        <div aria-label="24-hour distribution bar" className="space-y-1.5">
          <div className="relative h-3 w-full overflow-hidden rounded-[var(--radius-xs)] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)]">
            {summary.segments.map((seg) => {
              const startOffset = new Date(seg.startTime).getTime() - dayStartMs;
              const leftPct = Math.min(100, Math.max(0, (startOffset / dayTotalMs) * 100));
              const widthPct = Math.min(
                100 - leftPct,
                Math.max(0.35, (seg.durationMs / dayTotalMs) * 100)
              );
              const cat = categoryMap.get(seg.log.categoryId);
              return (
                <div
                  key={`${seg.log.id}-${seg.startTime}`}
                  title={`${resolveLogLabel(seg.log, categories)} (${formatTimeShort(seg.startTime)}–${formatTimeShort(seg.endTime, isEndOfDayBoundary(seg.endTime, selectedDateKey))})`}
                  className="absolute inset-y-0"
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                    backgroundColor: cat?.color ?? '#94A3B8',
                  }}
                />
              );
            })}

            {nowPct !== null && (
              <div
                aria-hidden="true"
                className="absolute inset-y-0 w-[2px] bg-[var(--ink-primary)]"
                style={{ left: `calc(${nowPct}% - 1px)` }}
              />
            )}
          </div>

          <div className="relative flex justify-between text-[11px] font-medium text-[var(--ink-subtle)] tabular">
            {RULER_TICKS.map((hour) => (
              <span key={hour}>{String(hour).padStart(2, '0')}:00</span>
            ))}
          </div>
        </div>
      </div>

      {/* 24-Hour Chronological Vertical Ledger */}
      <div className="mt-2">
        {items.length === 0 ? (
          <div className="border-b border-[var(--rule-hairline)] py-10 text-center">
            <p className="text-sm text-[var(--ink-muted)]">
              {windowInfo.status === 'future'
                ? 'This date is in the future.'
                : 'No entries logged for this day.'}
            </p>
            {windowInfo.status !== 'future' && (
              <button
                type="button"
                onClick={() => onAddManual(selectedDateKey)}
                className="tactile-transition mt-3 inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--rule-strong)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-elevated)]"
              >
                <Plus className="h-4 w-4" />
                <span>Add manual entry</span>
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--rule-hairline)] border-b border-[var(--rule-hairline)]">
            {items.map((item) => {
              if (item.kind === 'gap') {
                const { gap } = item;
                const endLabel = formatTimeShort(
                  gap.endTime,
                  isEndOfDayBoundary(gap.endTime, selectedDateKey)
                );
                return (
                  <li key={gap.id} className="py-1.5">
                    <button
                      type="button"
                      onClick={() => onFillGap(gap)}
                      className="tactile-transition flex min-h-[50px] w-full items-stretch gap-3 rounded-[var(--radius-sm)] border border-dashed border-[var(--gap-border)] bg-[var(--gap-surface)] px-3 py-2.5 text-left hover:border-[var(--ink-muted)] hover:bg-[var(--surface-elevated)]"
                    >
                      <span className="tabular w-[86px] shrink-0 self-center text-xs font-medium text-[var(--ink-muted)] sm:w-[104px]">
                        {formatTimeShort(gap.startTime)}–{endLabel}
                      </span>

                      <span className="relative flex w-4 shrink-0 items-center justify-center">
                        <span
                          aria-hidden="true"
                          className="h-2.5 w-2.5 rounded-full border border-dashed border-[var(--ink-muted)] bg-[var(--surface)]"
                        />
                      </span>

                      <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium text-[var(--ink-muted)]">
                          Unlogged — {formatDuration(gap.durationMinutes)} · Fill in
                        </span>
                      </span>
                    </button>
                  </li>
                );
              }

              const { segment } = item;
              const category = categoryMap.get(segment.log.categoryId);
              const displayTitle = resolveLogLabel(segment.log, categories);
              const hasCustomLabel = segment.log.label.trim().length > 0;
              const endLabel = formatTimeShort(
                segment.endTime,
                isEndOfDayBoundary(segment.endTime, selectedDateKey)
              );
              const minHeight = computeRowMinHeightPx(segment.durationMinutes);

              return (
                <li key={`${segment.log.id}-${segment.startTime}`}>
                  <button
                    type="button"
                    onClick={() => onEditSegment(segment)}
                    style={{ minHeight: `${minHeight}px` }}
                    className="tactile-transition flex w-full items-stretch gap-3 px-3 py-2.5 text-left hover:bg-[var(--surface-elevated)]"
                  >
                    <span className="tabular w-[86px] shrink-0 self-center text-xs font-medium text-[var(--ink-muted)] sm:w-[104px]">
                      {formatTimeShort(segment.startTime)}–{endLabel}
                    </span>

                    <span className="relative flex w-4 shrink-0 items-center justify-center">
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 w-px bg-[var(--rule-hairline)]"
                      />
                      <span
                        aria-hidden="true"
                        className="relative z-10 h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: category?.color ?? '#94A3B8' }}
                      />
                    </span>

                    <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-[var(--ink-primary)]">
                          {displayTitle}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-muted)]">
                          {hasCustomLabel && category && <span>{category.name}</span>}
                          {segment.isContinuationFromPrevDay && <span>Continued from prev day</span>}
                          {segment.continuesIntoNextDay && <span>Continues past midnight</span>}
                        </span>
                      </span>

                      <span className="tabular shrink-0 text-xs font-medium text-[var(--ink-primary)]">
                        {formatDurationFromMs(segment.durationMs)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
