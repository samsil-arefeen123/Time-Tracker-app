import { describe, expect, it } from 'vitest';
import { addMinutes, set, startOfDay } from 'date-fns';
import type { Category, TimeLog } from '../../types';
import {
  checkLogOverlap,
  detectDayGaps,
  fitIntervalAroundLogs,
  getDaySummary,
  getRecentBannerGaps,
  resolveLogLabel,
  splitLogByDay,
  toDateKey,
} from '../timeUtils';

const CATEGORIES: Category[] = [
  { id: 'cat-prod', name: 'Productivity', type: 'productive', color: '#10B981' },
  { id: 'cat-waste', name: 'Wasting Time', type: 'wasted', color: '#F43F5E' },
  { id: 'cat-neutral', name: 'Neutral / Grey Area', type: 'neutral', color: '#F59E0B' },
  { id: 'cat-sleep', name: 'Sleep', type: 'essential', color: '#6366F1' },
];

function at(year: number, month: number, day: number, hour: number, min: number): Date {
  return set(startOfDay(new Date(year, month - 1, day)), {
    hours: hour,
    minutes: min,
    seconds: 0,
    milliseconds: 0,
  });
}

describe('timeUtils', () => {
  it('splits a midnight-crossing log cleanly at 00:00 boundaries', () => {
    const sleep: TimeLog = {
      id: 's1',
      startTime: at(2026, 12, 26, 23, 30).toISOString(),
      endTime: at(2026, 12, 27, 7, 0).toISOString(),
      categoryId: 'cat-sleep',
      label: 'Overnight sleep',
      source: 'manual',
    };

    const segments = splitLogByDay(sleep);
    expect(segments).toHaveLength(2);
    expect(segments[0].dateKey).toBe('2026-12-26');
    expect(segments[0].durationMinutes).toBe(30);
    expect(segments[0].continuesIntoNextDay).toBe(true);
    expect(segments[0].isContinuationFromPrevDay).toBe(false);

    expect(segments[1].dateKey).toBe('2026-12-27');
    expect(segments[1].durationMinutes).toBe(420);
    expect(segments[1].isContinuationFromPrevDay).toBe(true);
    expect(segments[1].continuesIntoNextDay).toBe(false);
  });

  it('never allows logged + unlogged duration to exceed 24 hours (1440m)', () => {
    const now = at(2026, 12, 27, 15, 30);
    const logs: TimeLog[] = [
      {
        id: 'l1',
        startTime: at(2026, 12, 26, 0, 0).toISOString(),
        endTime: at(2026, 12, 26, 12, 0).toISOString(),
        categoryId: 'cat-prod',
        label: 'Morning work',
        source: 'manual',
      },
      {
        id: 'l2',
        startTime: addMinutes(at(2026, 12, 26, 12, 0), 3).toISOString(),
        endTime: at(2026, 12, 26, 23, 59).toISOString(),
        categoryId: 'cat-sleep',
        label: 'Rest',
        source: 'manual',
      },
      // Manual log extending slightly past `now` on Today
      {
        id: 'l3',
        startTime: at(2026, 12, 27, 14, 0).toISOString(),
        endTime: at(2026, 12, 27, 23, 50).toISOString(),
        categoryId: 'cat-prod',
        label: '',
        source: 'manual',
      },
    ];

    const pastSummary = getDaySummary('2026-12-26', logs, CATEGORIES, now);
    expect(pastSummary.totalLoggedMinutes + pastSummary.totalUnloggedMinutes).toBeLessThanOrEqual(
      1440
    );
    expect(pastSummary.totalLoggedMinutes + pastSummary.flaggedGapMinutes).toBeLessThanOrEqual(1440);

    const todaySummary = getDaySummary('2026-12-27', logs, CATEGORIES, now);
    expect(todaySummary.totalLoggedMinutes + todaySummary.totalUnloggedMinutes).toBeLessThanOrEqual(
      1440
    );
    expect(todaySummary.totalLoggedMinutes + todaySummary.flaggedGapMinutes).toBeLessThanOrEqual(
      1440
    );
  });

  it('flags only gaps strictly greater than 5 minutes inside the active window', () => {
    const now = at(2026, 12, 27, 10, 0);
    const logs: TimeLog[] = [
      {
        id: 'a',
        startTime: at(2026, 12, 27, 0, 5).toISOString(), // 5m gap (NOT > 5m)
        endTime: at(2026, 12, 27, 8, 0).toISOString(),
        categoryId: 'cat-sleep',
        label: 'Sleep',
        source: 'manual',
      },
      {
        id: 'b',
        startTime: at(2026, 12, 27, 8, 6).toISOString(), // 6m gap (IS > 5m)
        endTime: at(2026, 12, 27, 9, 45).toISOString(),
        categoryId: 'cat-prod',
        label: 'Focus',
        source: 'stopwatch',
      },
      // Trailing 15m gap: 09:45 - 10:00 (IS > 5m)
    ];

    const summary = getDaySummary('2026-12-27', logs, CATEGORIES, now);
    const gaps = detectDayGaps(summary.segments, '2026-12-27', now);
    expect(gaps).toHaveLength(2);
    expect(gaps[0].durationMinutes).toBe(6);
    expect(gaps[1].durationMinutes).toBe(15);

    const futureGaps = detectDayGaps([], '2026-12-28', now);
    expect(futureGaps).toHaveLength(0);
  });

  it('detects overlaps accurately and computes trimmed non-overlapping intervals', () => {
    const existing: TimeLog[] = [
      {
        id: 'l1',
        startTime: at(2026, 12, 27, 12, 0).toISOString(),
        endTime: at(2026, 12, 27, 13, 0).toISOString(),
        categoryId: 'cat-prod',
        label: 'Midday block',
        source: 'manual',
      },
    ];

    // Touching boundary 13:00-14:00 is allowed
    const adjacent = checkLogOverlap(
      at(2026, 12, 27, 13, 0).toISOString(),
      at(2026, 12, 27, 14, 0).toISOString(),
      existing
    );
    expect(adjacent.hasOverlap).toBe(false);

    // Overlapping 11:30-12:30 returns conflict and trim option 11:30-12:00
    const overlapping = checkLogOverlap(
      at(2026, 12, 27, 11, 30).toISOString(),
      at(2026, 12, 27, 12, 30).toISOString(),
      existing
    );
    expect(overlapping.hasOverlap).toBe(true);
    expect(overlapping.conflictingLogs).toHaveLength(1);
    expect(overlapping.trimmedOption).not.toBeNull();
    expect(new Date(overlapping.trimmedOption!.startTime).getTime()).toBe(
      at(2026, 12, 27, 11, 30).getTime()
    );
    expect(new Date(overlapping.trimmedOption!.endTime).getTime()).toBe(
      at(2026, 12, 27, 12, 0).getTime()
    );

    // Excluding self when editing allows saving
    const selfEdit = checkLogOverlap(
      at(2026, 12, 27, 12, 0).toISOString(),
      at(2026, 12, 27, 13, 0).toISOString(),
      existing,
      'l1'
    );
    expect(selfEdit.hasOverlap).toBe(false);

    // fitIntervalAroundLogs splits cleanly around an existing block
    const fitted = fitIntervalAroundLogs(
      at(2026, 12, 27, 11, 0).toISOString(),
      at(2026, 12, 27, 14, 0).toISOString(),
      existing
    );
    expect(fitted).toHaveLength(2);
  });

  it('falls back to Category.name whenever label is empty or whitespace-only', () => {
    expect(
      resolveLogLabel({ label: '', categoryId: 'cat-prod' }, CATEGORIES)
    ).toBe('Productivity');
    expect(
      resolveLogLabel({ label: '   \t ', categoryId: 'cat-waste' }, CATEGORIES)
    ).toBe('Wasting Time');
    expect(
      resolveLogLabel({ label: 'Deep reading', categoryId: 'cat-prod' }, CATEGORIES)
    ).toBe('Deep reading');
  });

  it('summarizes recent banner gaps for today and yesterday', () => {
    const now = at(2026, 12, 27, 10, 0);
    const yesterdayKey = toDateKey(at(2026, 12, 26, 0, 0));
    expect(yesterdayKey).toBe('2026-12-26');
    const summary = getRecentBannerGaps([], CATEGORIES, now);
    expect(summary.todayMinutes).toBe(600);
    expect(summary.yesterdayMinutes).toBe(1440);
    expect(summary.primaryGap?.dateKey).toBe('2026-12-27');
  });
});
