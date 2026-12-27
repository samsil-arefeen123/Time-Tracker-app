import {
  addDays,
  differenceInMilliseconds,
  format,
  isAfter,
  isBefore,
  isValid,
  parse,
  parseISO,
  startOfDay,
  subDays,
} from 'date-fns';
import type {
  Category,
  CategoryType,
  DailySummary,
  SplitLogSegment,
  TimeLog,
  UnloggedGap,
} from '../types';

export const MS_PER_MINUTE = 60_000;
export const MINUTES_PER_DAY = 1440;
export const MS_PER_DAY = MINUTES_PER_DAY * MS_PER_MINUTE;
export const GAP_THRESHOLD_MS = 5 * MS_PER_MINUTE;

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function parseDateKey(dateKey: string): Date {
  return startOfDay(parse(dateKey, 'yyyy-MM-dd', new Date()));
}

export function combineDateAndTime(dateKey: string, timeStr: string): Date {
  return parse(`${dateKey} ${timeStr}`, 'yyyy-MM-dd HH:mm', new Date());
}

export function formatTimeShort(isoOrDate: string | Date, isDayEndMidnight = false): string {
  if (isDayEndMidnight) return '24:00';
  const d = typeof isoOrDate === 'string' ? parseISO(isoOrDate) : isoOrDate;
  if (!isValid(d)) return '--:--';
  return format(d, 'HH:mm');
}

export function formatDuration(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export function formatDurationFromMs(ms: number): string {
  const safeMs = Math.max(0, ms);
  if (safeMs > 0 && safeMs < 30_000) return '<1m';
  return formatDuration(Math.round(safeMs / MS_PER_MINUTE));
}

export function formatSignedDelta(deltaMinutes: number): string {
  const rounded = Math.round(deltaMinutes);
  if (rounded === 0) return '0m';
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${formatDuration(Math.abs(rounded))}`;
}

export function formatElapsedHMS(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function resolveLogLabel(log: Pick<TimeLog, 'label' | 'categoryId'>, categories: Category[]): string {
  const trimmed = log.label.trim();
  if (trimmed.length > 0) return trimmed;
  const category = categories.find((c) => c.id === log.categoryId);
  return category ? category.name : 'Uncategorized';
}

export function sortLogsByStart(logs: TimeLog[]): TimeLog[] {
  return [...logs].sort((a, b) => parseISO(a.startTime).getTime() - parseISO(b.startTime).getTime());
}

/**
 * Splits a continuous TimeLog at 00:00 local midnight boundaries so every calendar
 * day accounts strictly for its own interval without double-counting.
 */
export function splitLogByDay(log: TimeLog): SplitLogSegment[] {
  if (!log.endTime) return [];
  const logStart = parseISO(log.startTime);
  const logEnd = parseISO(log.endTime);
  if (!isValid(logStart) || !isValid(logEnd)) return [];

  const logStartMs = logStart.getTime();
  const logEndMs = logEnd.getTime();
  if (logEndMs <= logStartMs) return [];

  const segments: SplitLogSegment[] = [];
  let cursorDayStart = startOfDay(logStart);

  while (isBefore(cursorDayStart, logEnd)) {
    const nextDayStart = addDays(cursorDayStart, 1);
    const dayStartMs = cursorDayStart.getTime();
    const dayEndMs = nextDayStart.getTime();

    const segStartMs = Math.max(logStartMs, dayStartMs);
    const segEndMs = Math.min(logEndMs, dayEndMs);

    if (segEndMs > segStartMs) {
      const durationMs = segEndMs - segStartMs;
      segments.push({
        log,
        dateKey: toDateKey(cursorDayStart),
        startTime: new Date(segStartMs).toISOString(),
        endTime: new Date(segEndMs).toISOString(),
        durationMs,
        durationMinutes: Math.round(durationMs / MS_PER_MINUTE),
        isContinuationFromPrevDay: segStartMs > logStartMs,
        continuesIntoNextDay: segEndMs < logEndMs,
      });
    }

    cursorDayStart = nextDayStart;
  }

  return segments;
}

export function getSegmentsForDate(logs: TimeLog[], dateKey: string): SplitLogSegment[] {
  const segments: SplitLogSegment[] = [];
  for (const log of logs) {
    for (const seg of splitLogByDay(log)) {
      if (seg.dateKey === dateKey) {
        segments.push(seg);
      }
    }
  }
  return segments.sort((a, b) => parseISO(a.startTime).getTime() - parseISO(b.startTime).getTime());
}

export interface DayWindowInfo {
  dayStart: Date;
  dayEnd: Date;
  windowEnd: Date;
  windowMs: number;
  windowMinutes: number;
  status: 'past' | 'today' | 'future';
}

export function getDayWindow(dateKey: string, now: Date = new Date()): DayWindowInfo {
  const dayStart = parseDateKey(dateKey);
  const dayEnd = addDays(dayStart, 1);
  const todayStart = startOfDay(now);

  if (isBefore(dayStart, todayStart)) {
    return {
      dayStart,
      dayEnd,
      windowEnd: dayEnd,
      windowMs: MS_PER_DAY,
      windowMinutes: MINUTES_PER_DAY,
      status: 'past',
    };
  }

  if (isAfter(dayStart, todayStart)) {
    return {
      dayStart,
      dayEnd,
      windowEnd: dayStart,
      windowMs: 0,
      windowMinutes: 0,
      status: 'future',
    };
  }

  const clampedNowMs = Math.min(dayEnd.getTime(), Math.max(dayStart.getTime(), now.getTime()));
  const windowMs = clampedNowMs - dayStart.getTime();
  return {
    dayStart,
    dayEnd,
    windowEnd: new Date(clampedNowMs),
    windowMs,
    windowMinutes: Math.min(MINUTES_PER_DAY, Math.floor(windowMs / MS_PER_MINUTE)),
    status: 'today',
  };
}

/**
 * Detects unlogged intervals strictly greater than 5 minutes inside the day's
 * active window (00:00-23:59 for past days; 00:00-now for Today).
 */
export function detectDayGaps(
  segments: SplitLogSegment[],
  dateKey: string,
  now: Date = new Date()
): UnloggedGap[] {
  const windowInfo = getDayWindow(dateKey, now);
  if (windowInfo.status === 'future' || windowInfo.windowMs <= GAP_THRESHOLD_MS) {
    return [];
  }

  const startMs = windowInfo.dayStart.getTime();
  const endMs = windowInfo.windowEnd.getTime();
  const sorted = [...segments].sort(
    (a, b) => parseISO(a.startTime).getTime() - parseISO(b.startTime).getTime()
  );

  const gaps: UnloggedGap[] = [];
  let cursorMs = startMs;

  for (const seg of sorted) {
    const segStartMs = parseISO(seg.startTime).getTime();
    const segEndMs = parseISO(seg.endTime).getTime();

    if (segStartMs >= endMs) {
      break;
    }

    if (segStartMs > cursorMs) {
      const gapMs = segStartMs - cursorMs;
      if (gapMs > GAP_THRESHOLD_MS) {
        gaps.push({
          id: `gap-${dateKey}-${cursorMs}-${segStartMs}`,
          dateKey,
          startTime: new Date(cursorMs).toISOString(),
          endTime: new Date(segStartMs).toISOString(),
          durationMinutes: Math.floor(gapMs / MS_PER_MINUTE),
        });
      }
    }

    cursorMs = Math.max(cursorMs, Math.min(segEndMs, endMs));
  }

  if (cursorMs < endMs) {
    const trailingMs = endMs - cursorMs;
    if (trailingMs > GAP_THRESHOLD_MS) {
      gaps.push({
        id: `gap-${dateKey}-${cursorMs}-${endMs}`,
        dateKey,
        startTime: new Date(cursorMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
        durationMinutes: Math.floor(trailingMs / MS_PER_MINUTE),
      });
    }
  }

  return gaps;
}

export function getDaySummary(
  dateKey: string,
  logs: TimeLog[],
  categories: Category[],
  now: Date = new Date()
): DailySummary {
  const categoryMap = new Map(categories.map((c) => [c.id, c]));
  const segments = getSegmentsForDate(logs, dateKey);
  const windowInfo = getDayWindow(dateKey, now);
  const gaps = detectDayGaps(segments, dateKey, now);

  const byTypeMs: Record<CategoryType, number> = {
    productive: 0,
    wasted: 0,
    neutral: 0,
    essential: 0,
  };
  const byCategoryMs: Record<string, number> = {};

  let totalLoggedMs = 0;
  let loggedInWindowMs = 0;
  const dayStartMs = windowInfo.dayStart.getTime();
  const windowEndMs = windowInfo.windowEnd.getTime();

  for (const seg of segments) {
    const segStartMs = parseISO(seg.startTime).getTime();
    const segEndMs = parseISO(seg.endTime).getTime();
    const durMs = seg.durationMs;
    totalLoggedMs += durMs;

    const overlapStart = Math.max(dayStartMs, segStartMs);
    const overlapEnd = Math.min(windowEndMs, segEndMs);
    if (overlapEnd > overlapStart) {
      loggedInWindowMs += overlapEnd - overlapStart;
    }

    const cat = categoryMap.get(seg.log.categoryId);
    const type: CategoryType = cat ? cat.type : 'neutral';
    byTypeMs[type] += durMs;
    byCategoryMs[seg.log.categoryId] = (byCategoryMs[seg.log.categoryId] ?? 0) + durMs;
  }

  const totalLoggedMinutes = Math.min(
    MINUTES_PER_DAY,
    Math.round(Math.min(MS_PER_DAY, totalLoggedMs) / MS_PER_MINUTE)
  );

  // Distribute rounded category-type minutes safely so they never exceed totalLoggedMinutes
  const rawTypes: CategoryType[] = ['productive', 'wasted', 'neutral', 'essential'];
  const byTypeMinutes: Record<CategoryType, number> = {
    productive: 0,
    wasted: 0,
    neutral: 0,
    essential: 0,
  };
  let assignedTypeMins = 0;
  for (const t of rawTypes) {
    const rounded = Math.round(byTypeMs[t] / MS_PER_MINUTE);
    const capped = Math.min(rounded, Math.max(0, totalLoggedMinutes - assignedTypeMins));
    byTypeMinutes[t] = capped;
    assignedTypeMins += capped;
  }

  const byCategoryMinutes: Record<string, number> = {};
  for (const [catId, ms] of Object.entries(byCategoryMs)) {
    byCategoryMinutes[catId] = Math.round(ms / MS_PER_MINUTE);
  }

  const rawGapSum = gaps.reduce((sum, g) => sum + g.durationMinutes, 0);
  const flaggedGapMinutes = Math.min(Math.max(0, MINUTES_PER_DAY - totalLoggedMinutes), rawGapSum);

  const unloggedWindowMs = Math.max(0, windowInfo.windowMs - loggedInWindowMs);
  const totalUnloggedMinutes = Math.min(
    Math.max(0, MINUTES_PER_DAY - totalLoggedMinutes),
    Math.round(unloggedWindowMs / MS_PER_MINUTE)
  );

  return {
    dateKey,
    windowMinutes: windowInfo.windowMinutes,
    totalLoggedMinutes,
    totalUnloggedMinutes,
    flaggedGapMinutes,
    byTypeMinutes,
    byCategoryMinutes,
    segments,
    gaps,
  };
}

export function getWeeklySummaries(
  endDateKey: string,
  logs: TimeLog[],
  categories: Category[],
  now: Date = new Date()
): DailySummary[] {
  const endDay = parseDateKey(endDateKey);
  const summaries: DailySummary[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = subDays(endDay, i);
    summaries.push(getDaySummary(toDateKey(d), logs, categories, now));
  }
  return summaries;
}

export interface OverlapCheckResult {
  hasOverlap: boolean;
  conflictingLogs: TimeLog[];
  trimmedOption: { startTime: string; endTime: string } | null;
}

/**
 * Validates a candidate [startTime, endTime] against all existing logs.
 * If an overlap exists, returns conflicting logs plus a clean trimmed interval if possible.
 */
export function checkLogOverlap(
  candidateStartIso: string,
  candidateEndIso: string,
  existingLogs: TimeLog[],
  excludeLogId?: string
): OverlapCheckResult {
  const candStart = parseISO(candidateStartIso).getTime();
  const candEnd = parseISO(candidateEndIso).getTime();

  if (!Number.isFinite(candStart) || !Number.isFinite(candEnd) || candEnd <= candStart) {
    return { hasOverlap: false, conflictingLogs: [], trimmedOption: null };
  }

  const completed = sortLogsByStart(
    existingLogs.filter((l) => l.endTime !== null && l.id !== excludeLogId)
  );

  const conflicts: TimeLog[] = [];
  for (const log of completed) {
    const logStart = parseISO(log.startTime).getTime();
    const logEnd = parseISO(log.endTime as string).getTime();
    if (candStart < logEnd && candEnd > logStart) {
      conflicts.push(log);
    }
  }

  if (conflicts.length === 0) {
    return { hasOverlap: false, conflictingLogs: [], trimmedOption: null };
  }

  // Compute remaining free sub-intervals inside [candStart, candEnd]
  let freeSlots: Array<{ start: number; end: number }> = [{ start: candStart, end: candEnd }];
  for (const log of conflicts) {
    const bStart = parseISO(log.startTime).getTime();
    const bEnd = parseISO(log.endTime as string).getTime();
    const nextSlots: Array<{ start: number; end: number }> = [];
    for (const slot of freeSlots) {
      if (bEnd <= slot.start || bStart >= slot.end) {
        nextSlots.push(slot);
      } else {
        if (bStart > slot.start) {
          nextSlots.push({ start: slot.start, end: bStart });
        }
        if (bEnd < slot.end) {
          nextSlots.push({ start: bEnd, end: slot.end });
        }
      }
    }
    freeSlots = nextSlots;
  }

  // Pick the longest valid non-overlapping sub-interval (>= 1 min)
  const validSlots = freeSlots
    .filter((s) => s.end - s.start >= MS_PER_MINUTE)
    .sort((a, b) => b.end - b.start - (a.end - a.start));

  const trimmedOption =
    validSlots.length > 0
      ? {
          startTime: new Date(validSlots[0].start).toISOString(),
          endTime: new Date(validSlots[0].end).toISOString(),
        }
      : null;

  return {
    hasOverlap: true,
    conflictingLogs: conflicts,
    trimmedOption,
  };
}

/**
 * Splits a proposed interval around existing completed logs so a running stopwatch
 * stopped over an overlapping manual block never violates the 24-hour rule.
 */
export function fitIntervalAroundLogs(
  startIso: string,
  endIso: string,
  existingLogs: TimeLog[]
): Array<{ startTime: string; endTime: string }> {
  const startMs = parseISO(startIso).getTime();
  const endMs = parseISO(endIso).getTime();
  if (endMs <= startMs) return [];

  let freeSlots: Array<{ start: number; end: number }> = [{ start: startMs, end: endMs }];
  const completed = sortLogsByStart(existingLogs.filter((l) => l.endTime !== null));

  for (const log of completed) {
    const bStart = parseISO(log.startTime).getTime();
    const bEnd = parseISO(log.endTime as string).getTime();
    const nextSlots: Array<{ start: number; end: number }> = [];
    for (const slot of freeSlots) {
      if (bEnd <= slot.start || bStart >= slot.end) {
        nextSlots.push(slot);
      } else {
        if (bStart > slot.start) nextSlots.push({ start: slot.start, end: bStart });
        if (bEnd < slot.end) nextSlots.push({ start: bEnd, end: slot.end });
      }
    }
    freeSlots = nextSlots;
  }

  return freeSlots
    .filter((s) => s.end > s.start)
    .map((s) => ({
      startTime: new Date(s.start).toISOString(),
      endTime: new Date(s.end).toISOString(),
    }));
}

export interface BannerGapSummary {
  todayGaps: UnloggedGap[];
  yesterdayGaps: UnloggedGap[];
  todayMinutes: number;
  yesterdayMinutes: number;
  primaryGap: UnloggedGap | null;
}

export function getRecentBannerGaps(
  logs: TimeLog[],
  categories: Category[],
  now: Date = new Date()
): BannerGapSummary {
  const todayKey = toDateKey(now);
  const yesterdayKey = toDateKey(subDays(now, 1));
  const todaySummary = getDaySummary(todayKey, logs, categories, now);
  const yesterdaySummary = getDaySummary(yesterdayKey, logs, categories, now);

  const todayMinutes = todaySummary.flaggedGapMinutes;
  const yesterdayMinutes = yesterdaySummary.flaggedGapMinutes;

  const primaryGap =
    todaySummary.gaps[0] ?? yesterdaySummary.gaps[0] ?? null;

  return {
    todayGaps: todaySummary.gaps,
    yesterdayGaps: yesterdaySummary.gaps,
    todayMinutes,
    yesterdayMinutes,
    primaryGap,
  };
}

export function isEndOfDayBoundary(endIso: string, dateKey: string): boolean {
  const dayStart = parseDateKey(dateKey);
  const dayEnd = addDays(dayStart, 1);
  return differenceInMilliseconds(parseISO(endIso), dayEnd) === 0;
}
