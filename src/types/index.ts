export type CategoryType = 'productive' | 'wasted' | 'neutral' | 'essential';

export interface Category {
  id: string;
  name: string;
  type: CategoryType;
  color: string;
}

export type TimeLogSource = 'stopwatch' | 'manual' | 'gap_fill';

export interface TimeLog {
  id: string;
  startTime: string; // ISO 8601 timestamp
  endTime: string | null; // null only while a stopwatch session is running
  categoryId: string;
  label: string;
  source: TimeLogSource;
}

export interface ActiveSession {
  startTime: string; // ISO 8601 timestamp
  categoryId: string;
  label: string;
}

export interface UnloggedGap {
  id: string;
  dateKey: string; // YYYY-MM-DD
  startTime: string; // ISO 8601 timestamp
  endTime: string; // ISO 8601 timestamp
  durationMinutes: number;
}

export interface SplitLogSegment {
  log: TimeLog;
  dateKey: string; // YYYY-MM-DD
  startTime: string; // ISO 8601 timestamp clamped to day boundaries
  endTime: string; // ISO 8601 timestamp clamped to day boundaries
  durationMinutes: number;
  durationMs: number;
  isContinuationFromPrevDay: boolean;
  continuesIntoNextDay: boolean;
}

export interface DailySummary {
  dateKey: string; // YYYY-MM-DD
  windowMinutes: number; // 1440 for past days, elapsed minutes for today, 0 for future
  totalLoggedMinutes: number;
  totalUnloggedMinutes: number;
  flaggedGapMinutes: number;
  byTypeMinutes: Record<CategoryType, number>;
  byCategoryMinutes: Record<string, number>;
  segments: SplitLogSegment[];
  gaps: UnloggedGap[];
}

export type ThemeMode = 'light' | 'dark';

export interface ExportPayload {
  version: 1;
  exportedAt: string;
  theme: ThemeMode;
  categories: Category[];
  logs: TimeLog[];
  activeSession: ActiveSession | null;
}

export interface TimeLedgerRepository {
  getCategories(): Category[];
  saveCategories(categories: Category[]): void;
  getLogs(): TimeLog[];
  saveLogs(logs: TimeLog[]): void;
  getActiveSession(): ActiveSession | null;
  saveActiveSession(session: ActiveSession | null): void;
  getTheme(): ThemeMode;
  saveTheme(theme: ThemeMode): void;
  exportData(): ExportPayload;
  importData(jsonText: string): { ok: true; payload: ExportPayload } | { ok: false; error: string };
  clearLogs(): void;
  seedSampleData(now?: Date): void;
}
