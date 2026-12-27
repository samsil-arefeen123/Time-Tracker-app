import { beforeEach, describe, expect, it } from 'vitest';
import { set, startOfDay } from 'date-fns';
import { LocalStorageRepository, buildSampleSeedLogs, DEFAULT_CATEGORIES } from '../storage';
import { detectDayGaps, getSegmentsForDate, splitLogByDay, toDateKey } from '../timeUtils';

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

describe('storage & sample seed data', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: new MemoryStorage(),
      configurable: true,
    });
  });

  it('builds 3-day sample seed data satisfying all acceptance criteria', () => {
    const now = set(startOfDay(new Date(2026, 11, 27)), { hours: 18, minutes: 30 });
    const logs = buildSampleSeedLogs(now);

    // Covers last 3 days (today, yesterday, 2 days ago)
    const todaySegs = getSegmentsForDate(logs, toDateKey(now));
    const yesterdaySegs = getSegmentsForDate(logs, '2026-12-26');
    const twoDaysAgoSegs = getSegmentsForDate(logs, '2026-12-25');
    expect(todaySegs.length).toBeGreaterThan(0);
    expect(yesterdaySegs.length).toBeGreaterThan(0);
    expect(twoDaysAgoSegs.length).toBeGreaterThan(0);

    // At least one midnight-crossing sleep block
    const crossingSleeps = logs.filter(
      (l) => l.categoryId === 'cat-sleep' && splitLogByDay(l).length > 1
    );
    expect(crossingSleeps.length).toBeGreaterThanOrEqual(1);

    // Several unlogged gaps (> 5 min)
    const totalGaps =
      detectDayGaps(todaySegs, toDateKey(now), now).length +
      detectDayGaps(yesterdaySegs, '2026-12-26', now).length +
      detectDayGaps(twoDaysAgoSegs, '2026-12-25', now).length;
    expect(totalGaps).toBeGreaterThanOrEqual(2);

    // Includes neutral, wasted, and blank-label productive entries
    expect(logs.some((l) => l.categoryId === 'cat-neutral')).toBe(true);
    expect(logs.some((l) => l.categoryId === 'cat-wasted')).toBe(true);
    expect(logs.some((l) => l.categoryId === 'cat-productive' && l.label.trim() === '')).toBe(true);
  });

  it('exports and imports JSON safely while rejecting overlapping backups', () => {
    const repo = new LocalStorageRepository();
    const initialLogs = repo.getLogs();
    expect(initialLogs.length).toBeGreaterThan(0);

    repo.saveActiveSession({
      startTime: new Date().toISOString(),
      categoryId: DEFAULT_CATEGORIES[0].id,
      label: 'Running stopwatch',
    });

    const exported = JSON.stringify(repo.exportData());
    repo.clearLogs();
    expect(repo.getLogs()).toHaveLength(0);
    expect(repo.getActiveSession()).toBeNull();

    const imported = repo.importData(exported);
    expect(imported.ok).toBe(true);
    expect(repo.getLogs().length).toBe(initialLogs.length);
    expect(repo.getActiveSession()?.label).toBe('Running stopwatch');

    // Reject overlapping logs inside imported payload
    const badPayload = JSON.stringify({
      version: 1,
      categories: DEFAULT_CATEGORIES,
      logs: [
        {
          id: '1',
          startTime: '2026-12-26T10:00:00.000Z',
          endTime: '2026-12-26T12:00:00.000Z',
          categoryId: 'cat-productive',
          label: 'A',
          source: 'manual',
        },
        {
          id: '2',
          startTime: '2026-12-26T11:00:00.000Z',
          endTime: '2026-12-26T13:00:00.000Z',
          categoryId: 'cat-wasted',
          label: 'B',
          source: 'manual',
        },
      ],
    });
    const rejected = repo.importData(badPayload);
    expect(rejected.ok).toBe(false);
  });
});
