import { addMinutes, isValid, parseISO, set, startOfDay, subDays } from 'date-fns';
import type {
  ActiveSession,
  Category,
  CategoryType,
  ExportPayload,
  ThemeMode,
  TimeLedgerRepository,
  TimeLog,
  TimeLogSource,
} from '../types';
import { checkLogOverlap, sortLogsByStart } from './timeUtils';

const STORAGE_KEYS = {
  CATEGORIES: 'time_ledger_categories_v1',
  LOGS: 'time_ledger_logs_v1',
  ACTIVE_SESSION: 'time_ledger_active_session_v1',
  THEME: 'time_ledger_theme',
  SEEDED: 'time_ledger_seeded_v1',
} as const;

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-productive', name: 'Productivity', type: 'productive', color: '#10B981' },
  { id: 'cat-wasted', name: 'Wasting Time', type: 'wasted', color: '#F43F5E' },
  { id: 'cat-neutral', name: 'Neutral / Grey Area', type: 'neutral', color: '#F59E0B' },
  { id: 'cat-sleep', name: 'Sleep', type: 'essential', color: '#6366F1' },
  { id: 'cat-eating', name: 'Eating', type: 'essential', color: '#0EA5E9' },
];

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function atTime(day: Date, hours: number, minutes: number): Date {
  return set(startOfDay(day), { hours, minutes, seconds: 0, milliseconds: 0 });
}

/**
 * Generates realistic 3-day sample seed data anchored relative to `now` so
 * today always remains strictly <= current time while covering:
 * - Midnight-crossing sleep block
 * - Multiple unlogged gaps (>5 min) across today and yesterday
 * - Neutral / Grey Area entry
 * - Wasted Time entry
 * - Productive entry with a blank label (for fallback rendering)
 */
export function buildSampleSeedLogs(now: Date = new Date()): TimeLog[] {
  const today = startOfDay(now);
  const yesterday = subDays(today, 1);
  const twoDaysAgo = subDays(today, 2);

  const logs: TimeLog[] = [
    // Two days ago
    {
      id: 'seed-log-1',
      startTime: atTime(twoDaysAgo, 0, 0).toISOString(),
      endTime: atTime(twoDaysAgo, 7, 10).toISOString(),
      categoryId: 'cat-sleep',
      label: 'Night sleep',
      source: 'manual',
    },
    {
      id: 'seed-log-2',
      startTime: atTime(twoDaysAgo, 7, 10).toISOString(),
      endTime: atTime(twoDaysAgo, 7, 45).toISOString(),
      categoryId: 'cat-eating',
      label: 'Breakfast & coffee',
      source: 'manual',
    },
    // Gap: 07:45 - 08:25 (40m)
    {
      id: 'seed-log-3',
      startTime: atTime(twoDaysAgo, 8, 25).toISOString(),
      endTime: atTime(twoDaysAgo, 11, 30).toISOString(),
      categoryId: 'cat-productive',
      label: '', // Blank label tests fallback to "Productivity"
      source: 'stopwatch',
    },
    {
      id: 'seed-log-4',
      startTime: atTime(twoDaysAgo, 11, 30).toISOString(),
      endTime: atTime(twoDaysAgo, 12, 15).toISOString(),
      categoryId: 'cat-wasted',
      label: 'Scrolling Reels & feeds',
      source: 'manual',
    },
    {
      id: 'seed-log-5',
      startTime: atTime(twoDaysAgo, 12, 15).toISOString(),
      endTime: atTime(twoDaysAgo, 13, 0).toISOString(),
      categoryId: 'cat-eating',
      label: 'Lunch',
      source: 'manual',
    },
    {
      id: 'seed-log-6',
      startTime: atTime(twoDaysAgo, 13, 0).toISOString(),
      endTime: atTime(twoDaysAgo, 16, 40).toISOString(),
      categoryId: 'cat-productive',
      label: 'Architecture design & notes',
      source: 'stopwatch',
    },
    {
      id: 'seed-log-7',
      startTime: atTime(twoDaysAgo, 16, 40).toISOString(),
      endTime: atTime(twoDaysAgo, 18, 10).toISOString(),
      categoryId: 'cat-neutral',
      label: 'Commuting & grocery errands',
      source: 'manual',
    },
    // Gap: 18:10 - 19:00 (50m)
    {
      id: 'seed-log-8',
      startTime: atTime(twoDaysAgo, 19, 0).toISOString(),
      endTime: atTime(twoDaysAgo, 19, 45).toISOString(),
      categoryId: 'cat-eating',
      label: 'Dinner',
      source: 'manual',
    },
    {
      id: 'seed-log-9',
      startTime: atTime(twoDaysAgo, 19, 45).toISOString(),
      endTime: atTime(twoDaysAgo, 21, 30).toISOString(),
      categoryId: 'cat-productive',
      label: 'Reading technical books',
      source: 'stopwatch',
    },
    {
      id: 'seed-log-10',
      startTime: atTime(twoDaysAgo, 21, 30).toISOString(),
      endTime: atTime(twoDaysAgo, 23, 20).toISOString(),
      categoryId: 'cat-wasted',
      label: 'Late-night video rabbit hole',
      source: 'manual',
    },
    // Midnight-crossing sleep: Two days ago 23:20 -> Yesterday 06:45
    {
      id: 'seed-log-11',
      startTime: atTime(twoDaysAgo, 23, 20).toISOString(),
      endTime: atTime(yesterday, 6, 45).toISOString(),
      categoryId: 'cat-sleep',
      label: 'Overnight sleep',
      source: 'manual',
    },

    // Yesterday (06:45 onwards)
    {
      id: 'seed-log-12',
      startTime: atTime(yesterday, 6, 45).toISOString(),
      endTime: atTime(yesterday, 7, 20).toISOString(),
      categoryId: 'cat-eating',
      label: 'Breakfast',
      source: 'manual',
    },
    {
      id: 'seed-log-13',
      startTime: atTime(yesterday, 7, 20).toISOString(),
      endTime: atTime(yesterday, 10, 50).toISOString(),
      categoryId: 'cat-productive',
      label: 'Deep coding sprint',
      source: 'stopwatch',
    },
    // Gap: Yesterday 10:50 - 11:50 (1h 00m)
    {
      id: 'seed-log-14',
      startTime: atTime(yesterday, 11, 50).toISOString(),
      endTime: atTime(yesterday, 12, 40).toISOString(),
      categoryId: 'cat-eating',
      label: 'Lunch break',
      source: 'manual',
    },
    {
      id: 'seed-log-15',
      startTime: atTime(yesterday, 12, 40).toISOString(),
      endTime: atTime(yesterday, 14, 15).toISOString(),
      categoryId: 'cat-neutral',
      label: 'Visiting friend & errands',
      source: 'manual',
    },
    {
      id: 'seed-log-16',
      startTime: atTime(yesterday, 14, 15).toISOString(),
      endTime: atTime(yesterday, 17, 30).toISOString(),
      categoryId: 'cat-productive',
      label: '', // Blank label tests fallback to "Productivity"
      source: 'stopwatch',
    },
    {
      id: 'seed-log-17',
      startTime: atTime(yesterday, 17, 30).toISOString(),
      endTime: atTime(yesterday, 18, 45).toISOString(),
      categoryId: 'cat-wasted',
      label: 'Social media scrolling',
      source: 'manual',
    },
    {
      id: 'seed-log-18',
      startTime: atTime(yesterday, 18, 45).toISOString(),
      endTime: atTime(yesterday, 19, 30).toISOString(),
      categoryId: 'cat-eating',
      label: 'Dinner',
      source: 'manual',
    },
    {
      id: 'seed-log-19',
      startTime: atTime(yesterday, 19, 30).toISOString(),
      endTime: atTime(yesterday, 22, 15).toISOString(),
      categoryId: 'cat-productive',
      label: 'Evening review & writing',
      source: 'stopwatch',
    },
    {
      id: 'seed-log-20',
      startTime: atTime(yesterday, 22, 15).toISOString(),
      endTime: atTime(yesterday, 23, 30).toISOString(),
      categoryId: 'cat-wasted',
      label: 'Mindless phone browsing',
      source: 'manual',
    },
  ];

  // Yesterday -> Today midnight-crossing sleep + today entries strictly <= now
  const elapsedTodayMins = Math.max(0, Math.floor((now.getTime() - today.getTime()) / 60_000));
  const sleepEndMins = Math.min(390, Math.max(20, elapsedTodayMins - 45)); // up to 06:30
  const sleepEnd = addMinutes(today, sleepEndMins);

  logs.push({
    id: 'seed-log-21',
    startTime: atTime(yesterday, 23, 30).toISOString(),
    endTime: sleepEnd.toISOString(),
    categoryId: 'cat-sleep',
    label: 'Overnight sleep',
    source: 'manual',
  });

  // Add realistic today blocks that fit strictly before `now` while leaving gaps (>5m)
  let cursorMins = sleepEndMins;
  const tryAddTodayBlock = (
    gapBeforeMins: number,
    durationMins: number,
    id: string,
    categoryId: string,
    label: string,
    source: TimeLogSource
  ) => {
    const startMin = cursorMins + gapBeforeMins;
    const endMin = startMin + durationMins;
    if (endMin <= elapsedTodayMins - 15) {
      logs.push({
        id,
        startTime: addMinutes(today, startMin).toISOString(),
        endTime: addMinutes(today, endMin).toISOString(),
        categoryId,
        label,
        source,
      });
      cursorMins = endMin;
      return true;
    }
    return false;
  };

  if (elapsedTodayMins >= 85) {
    tryAddTodayBlock(0, 25, 'seed-log-22', 'cat-eating', 'Breakfast & coffee', 'manual');
    // Leave a 20m gap, then a blank-label productive session
    tryAddTodayBlock(
      20,
      Math.min(130, Math.max(15, elapsedTodayMins - cursorMins - 35)),
      'seed-log-23',
      'cat-productive',
      '',
      'stopwatch'
    );
  }

  if (elapsedTodayMins - cursorMins >= 140) {
    tryAddTodayBlock(25, 45, 'seed-log-24', 'cat-neutral', 'Commute & errands', 'manual');
    tryAddTodayBlock(0, 35, 'seed-log-25', 'cat-eating', 'Lunch', 'manual');
  }

  if (elapsedTodayMins - cursorMins >= 180) {
    tryAddTodayBlock(30, 95, 'seed-log-26', 'cat-productive', 'Focused implementation', 'stopwatch');
    tryAddTodayBlock(0, 35, 'seed-log-27', 'cat-wasted', 'Scrolling feeds', 'manual');
  }

  if (elapsedTodayMins - cursorMins >= 120) {
    tryAddTodayBlock(25, 40, 'seed-log-28', 'cat-eating', 'Dinner', 'manual');
  }

  return sortLogsByStart(logs);
}

const VALID_CATEGORY_TYPES: ReadonlySet<CategoryType> = new Set([
  'productive',
  'wasted',
  'neutral',
  'essential',
]);

const VALID_SOURCES: ReadonlySet<TimeLogSource> = new Set(['stopwatch', 'manual', 'gap_fill']);

function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

export class LocalStorageRepository implements TimeLedgerRepository {
  private ensureInitialized(): void {
    const existingCats = readJson<Category[]>(STORAGE_KEYS.CATEGORIES);
    if (!existingCats || !Array.isArray(existingCats) || existingCats.length === 0) {
      writeJson(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORIES);
    }
    const alreadySeeded = localStorage.getItem(STORAGE_KEYS.SEEDED);
    const existingLogs = readJson<TimeLog[]>(STORAGE_KEYS.LOGS);
    if (!alreadySeeded && (!existingLogs || existingLogs.length === 0)) {
      writeJson(STORAGE_KEYS.LOGS, buildSampleSeedLogs());
      localStorage.setItem(STORAGE_KEYS.SEEDED, '1');
    }
  }

  getCategories(): Category[] {
    this.ensureInitialized();
    return readJson<Category[]>(STORAGE_KEYS.CATEGORIES) ?? DEFAULT_CATEGORIES;
  }

  saveCategories(categories: Category[]): void {
    writeJson(STORAGE_KEYS.CATEGORIES, categories);
  }

  getLogs(): TimeLog[] {
    this.ensureInitialized();
    const raw = readJson<TimeLog[]>(STORAGE_KEYS.LOGS);
    return Array.isArray(raw) ? sortLogsByStart(raw) : [];
  }

  saveLogs(logs: TimeLog[]): void {
    localStorage.setItem(STORAGE_KEYS.SEEDED, '1');
    writeJson(STORAGE_KEYS.LOGS, sortLogsByStart(logs));
  }

  getActiveSession(): ActiveSession | null {
    const raw = readJson<ActiveSession>(STORAGE_KEYS.ACTIVE_SESSION);
    if (!raw || typeof raw.startTime !== 'string' || typeof raw.categoryId !== 'string') {
      return null;
    }
    if (!isValid(parseISO(raw.startTime))) return null;
    return {
      startTime: raw.startTime,
      categoryId: raw.categoryId,
      label: typeof raw.label === 'string' ? raw.label : '',
    };
  }

  saveActiveSession(session: ActiveSession | null): void {
    if (!session) {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_SESSION);
      return;
    }
    writeJson(STORAGE_KEYS.ACTIVE_SESSION, session);
  }

  getTheme(): ThemeMode {
    const stored = localStorage.getItem(STORAGE_KEYS.THEME);
    return stored === 'dark' ? 'dark' : 'light';
  }

  saveTheme(theme: ThemeMode): void {
    localStorage.setItem(STORAGE_KEYS.THEME, theme);
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
    }
  }

  exportData(): ExportPayload {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      theme: this.getTheme(),
      categories: this.getCategories(),
      logs: this.getLogs(),
      activeSession: this.getActiveSession(),
    };
  }

  importData(jsonText: string): { ok: true; payload: ExportPayload } | { ok: false; error: string } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false, error: 'Invalid JSON syntax.' };
    }

    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Backup file must contain a JSON object.' };
    }

    const record = parsed as Record<string, unknown>;
    if (!Array.isArray(record.categories) || record.categories.length === 0) {
      return { ok: false, error: 'Backup must include at least one category.' };
    }
    if (!Array.isArray(record.logs)) {
      return { ok: false, error: 'Backup must include a logs array.' };
    }

    const categories: Category[] = [];
    const categoryIds = new Set<string>();
    for (const item of record.categories) {
      if (!item || typeof item !== 'object') {
        return { ok: false, error: 'Invalid category entry in backup.' };
      }
      const c = item as Record<string, unknown>;
      if (
        typeof c.id !== 'string' ||
        !c.id.trim() ||
        typeof c.name !== 'string' ||
        !c.name.trim() ||
        typeof c.type !== 'string' ||
        !VALID_CATEGORY_TYPES.has(c.type as CategoryType) ||
        typeof c.color !== 'string' ||
        !isValidHexColor(c.color)
      ) {
        return { ok: false, error: 'One or more categories have invalid fields or hex colors.' };
      }
      if (categoryIds.has(c.id)) {
        return { ok: false, error: `Duplicate category ID "${c.id}".` };
      }
      categoryIds.add(c.id);
      categories.push({
        id: c.id,
        name: c.name.trim(),
        type: c.type as CategoryType,
        color: c.color,
      });
    }

    const validatedLogs: TimeLog[] = [];
    for (const item of record.logs) {
      if (!item || typeof item !== 'object') {
        return { ok: false, error: 'Invalid log entry in backup.' };
      }
      const l = item as Record<string, unknown>;
      if (
        typeof l.id !== 'string' ||
        !l.id.trim() ||
        typeof l.startTime !== 'string' ||
        (l.endTime !== null && typeof l.endTime !== 'string') ||
        typeof l.categoryId !== 'string' ||
        !categoryIds.has(l.categoryId) ||
        typeof l.source !== 'string' ||
        !VALID_SOURCES.has(l.source as TimeLogSource)
      ) {
        return { ok: false, error: 'One or more log entries have invalid structure or missing category.' };
      }

      const startDate = parseISO(l.startTime);
      if (!isValid(startDate)) {
        return { ok: false, error: `Invalid startTime in log "${l.id}".` };
      }

      if (l.endTime !== null) {
        const endDate = parseISO(l.endTime);
        if (!isValid(endDate) || endDate.getTime() <= startDate.getTime()) {
          return { ok: false, error: `Invalid endTime in log "${l.id}".` };
        }
        const overlap = checkLogOverlap(l.startTime, l.endTime, validatedLogs);
        if (overlap.hasOverlap) {
          return { ok: false, error: `Imported logs contain overlapping intervals near "${l.startTime}".` };
        }
      }

      validatedLogs.push({
        id: l.id,
        startTime: l.startTime,
        endTime: l.endTime,
        categoryId: l.categoryId,
        label: typeof l.label === 'string' ? l.label : '',
        source: l.source as TimeLogSource,
      });
    }

    let activeSession: ActiveSession | null = null;
    if (record.activeSession && typeof record.activeSession === 'object') {
      const s = record.activeSession as Record<string, unknown>;
      if (
        typeof s.startTime === 'string' &&
        isValid(parseISO(s.startTime)) &&
        typeof s.categoryId === 'string' &&
        categoryIds.has(s.categoryId)
      ) {
        activeSession = {
          startTime: s.startTime,
          categoryId: s.categoryId,
          label: typeof s.label === 'string' ? s.label : '',
        };
      }
    }

    const theme: ThemeMode = record.theme === 'dark' ? 'dark' : 'light';
    const payload: ExportPayload = {
      version: 1,
      exportedAt: typeof record.exportedAt === 'string' ? record.exportedAt : new Date().toISOString(),
      theme,
      categories,
      logs: sortLogsByStart(validatedLogs),
      activeSession,
    };

    this.saveCategories(payload.categories);
    this.saveLogs(payload.logs);
    this.saveActiveSession(payload.activeSession);
    this.saveTheme(payload.theme);

    return { ok: true, payload };
  }

  clearLogs(): void {
    localStorage.setItem(STORAGE_KEYS.SEEDED, '1');
    writeJson(STORAGE_KEYS.LOGS, []);
    this.saveActiveSession(null);
  }

  seedSampleData(now: Date = new Date()): void {
    const existingCats = readJson<Category[]>(STORAGE_KEYS.CATEGORIES);
    const categories = existingCats && existingCats.length > 0 ? existingCats : DEFAULT_CATEGORIES;
    // Ensure default categories exist so seed categoryIds always resolve cleanly
    const mergedCategories = [...categories];
    for (const def of DEFAULT_CATEGORIES) {
      if (!mergedCategories.some((c) => c.id === def.id)) {
        mergedCategories.push(def);
      }
    }
    this.saveCategories(mergedCategories);
    this.saveLogs(buildSampleSeedLogs(now));
    this.saveActiveSession(null);
  }
}

export const storageRepository: TimeLedgerRepository = new LocalStorageRepository();
