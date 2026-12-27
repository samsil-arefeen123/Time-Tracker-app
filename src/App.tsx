import { useEffect, useMemo, useState } from 'react';
import type { ActiveSession, Category, ThemeMode, TimeLog, TimeLogSource, UnloggedGap } from './types';
import { generateId, storageRepository } from './lib/storage';
import {
  fitIntervalAroundLogs,
  getDaySummary,
  getRecentBannerGaps,
  sortLogsByStart,
  toDateKey,
} from './lib/timeUtils';
import { Navigation, type AppTab } from './components/Navigation';
import { GapAlertBanner } from './components/GapAlertBanner';
import { StopwatchBar } from './components/StopwatchBar';
import { DailyTimeline } from './components/DailyTimeline';
import { LogEntryModal, type LogModalSeed } from './components/LogEntryModal';
import { AnalyticsView } from './components/AnalyticsView';
import { SettingsView } from './components/SettingsView';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [theme, setTheme] = useState<ThemeMode>(() => storageRepository.getTheme());
  const [categories, setCategories] = useState<Category[]>(() => storageRepository.getCategories());
  const [logs, setLogs] = useState<TimeLog[]>(() => storageRepository.getLogs());
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(() =>
    storageRepository.getActiveSession()
  );

  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(() => toDateKey(new Date()));
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);
  const [modalSeed, setModalSeed] = useState<LogModalSeed | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    storageRepository.saveTheme(theme);
  }, [theme]);

  // Keep `now` fresh every 30s and on tab resume so Today's gap scan stays accurate
  useEffect(() => {
    const refreshNow = () => setNow(new Date());
    const timer = window.setInterval(refreshNow, 30_000);
    document.addEventListener('visibilitychange', refreshNow);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshNow);
    };
  }, []);

  const persistLogs = (next: TimeLog[]) => {
    const sorted = sortLogsByStart(next);
    setLogs(sorted);
    storageRepository.saveLogs(sorted);
  };

  const persistCategories = (next: Category[]) => {
    setCategories(next);
    storageRepository.saveCategories(next);
  };

  const persistActiveSession = (next: ActiveSession | null) => {
    setActiveSession(next);
    storageRepository.saveActiveSession(next);
  };

  const handleStartStopwatch = (categoryId: string, label: string) => {
    const startTime = new Date().toISOString();
    persistActiveSession({ startTime, categoryId, label });
    setSelectedDateKey(toDateKey(new Date()));
  };

  const handleUpdateActive = (updates: Partial<Pick<ActiveSession, 'categoryId' | 'label'>>) => {
    if (!activeSession) return;
    persistActiveSession({ ...activeSession, ...updates });
  };

  const handleStopStopwatch = () => {
    if (!activeSession) return;
    const stopNow = new Date();
    const startMs = new Date(activeSession.startTime).getTime();
    const endMs = Math.max(startMs + 1000, stopNow.getTime());
    const endIso = new Date(endMs).toISOString();

    const freeIntervals = fitIntervalAroundLogs(activeSession.startTime, endIso, logs);
    const created: TimeLog[] = freeIntervals.map((interval) => ({
      id: generateId(),
      startTime: interval.startTime,
      endTime: interval.endTime,
      categoryId: activeSession.categoryId,
      label: activeSession.label,
      source: 'stopwatch',
    }));

    if (created.length > 0) {
      persistLogs([...logs, ...created]);
    }
    persistActiveSession(null);
    setNow(stopNow);
    setSelectedDateKey(toDateKey(stopNow));
  };

  const handleSaveModal = (payload: {
    id?: string;
    startTime: string;
    endTime: string;
    categoryId: string;
    label: string;
    source: TimeLogSource;
  }) => {
    if (payload.id) {
      const updated = logs.map((l) =>
        l.id === payload.id
          ? {
              ...l,
              startTime: payload.startTime,
              endTime: payload.endTime,
              categoryId: payload.categoryId,
              label: payload.label,
            }
          : l
      );
      persistLogs(updated);
    } else {
      const newEntry: TimeLog = {
        id: generateId(),
        startTime: payload.startTime,
        endTime: payload.endTime,
        categoryId: payload.categoryId,
        label: payload.label,
        source: payload.source,
      };
      persistLogs([...logs, newEntry]);
    }
    setNow(new Date());
    setModalSeed(null);
  };

  const handleDeleteLog = (logId: string) => {
    persistLogs(logs.filter((l) => l.id !== logId));
    setModalSeed(null);
  };

  const handleFillGap = (gap: UnloggedGap) => {
    setSelectedDateKey(gap.dateKey);
    setActiveTab('today');
    setModalSeed({
      mode: 'gap_fill',
      dateKey: gap.dateKey,
      startTimeIso: gap.startTime,
      endTimeIso: gap.endTime,
      source: 'gap_fill',
    });
  };

  const handleAddCategory = (category: Category) => {
    persistCategories([...categories, category]);
  };

  const handleUpdateCategory = (category: Category) => {
    persistCategories(categories.map((c) => (c.id === category.id ? category : c)));
  };

  const handleDeleteCategory = (categoryId: string, reassignToId?: string) => {
    if (categories.length <= 1) return;
    if (reassignToId) {
      const reassignedLogs = logs.map((l) =>
        l.categoryId === categoryId ? { ...l, categoryId: reassignToId } : l
      );
      persistLogs(reassignedLogs);
      if (activeSession?.categoryId === categoryId) {
        persistActiveSession({ ...activeSession, categoryId: reassignToId });
      }
    }
    persistCategories(categories.filter((c) => c.id !== categoryId));
  };

  const handleExportJson = () => {
    const payload = storageRepository.exportData();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `time-ledger-backup-${toDateKey(new Date())}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (jsonText: string): { ok: true } | { ok: false; error: string } => {
    const res = storageRepository.importData(jsonText);
    if (!res.ok) return res;
    setCategories(res.payload.categories);
    setLogs(res.payload.logs);
    setActiveSession(res.payload.activeSession);
    setTheme(res.payload.theme);
    setBannerDismissed(false);
    setNow(new Date());
    return { ok: true };
  };

  const handleClearSampleData = () => {
    storageRepository.clearLogs();
    setLogs([]);
    setActiveSession(null);
    setNow(new Date());
  };

  const handleRestoreSampleData = () => {
    const currentNow = new Date();
    storageRepository.seedSampleData(currentNow);
    setCategories(storageRepository.getCategories());
    setLogs(storageRepository.getLogs());
    setActiveSession(null);
    setBannerDismissed(false);
    setNow(currentNow);
    setSelectedDateKey(toDateKey(currentNow));
  };

  const selectedDaySummary = useMemo(
    () => getDaySummary(selectedDateKey, logs, categories, now),
    [selectedDateKey, logs, categories, now]
  );

  const bannerGaps = useMemo(
    () => getRecentBannerGaps(logs, categories, now),
    [logs, categories, now]
  );

  return (
    <div className="min-h-screen bg-[var(--surface)] text-[var(--ink-primary)]">
      <Navigation
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
      />

      {activeTab === 'today' && (
        <GapAlertBanner
          todayMinutes={bannerGaps.todayMinutes}
          yesterdayMinutes={bannerGaps.yesterdayMinutes}
          primaryGap={bannerGaps.primaryGap}
          dismissed={bannerDismissed}
          onFillGap={handleFillGap}
          onDismiss={() => setBannerDismissed(true)}
        />
      )}

      <main className="mx-auto max-w-4xl px-4 sm:px-6">
        {activeTab === 'today' && (
          <>
            <StopwatchBar
              categories={categories}
              activeSession={activeSession}
              onStart={handleStartStopwatch}
              onStop={handleStopStopwatch}
              onUpdateActive={handleUpdateActive}
            />
            <DailyTimeline
              selectedDateKey={selectedDateKey}
              onSelectDateKey={setSelectedDateKey}
              summary={selectedDaySummary}
              categories={categories}
              now={now}
              onAddManual={(dateKey) =>
                setModalSeed({
                  mode: 'add',
                  dateKey,
                  source: 'manual',
                })
              }
              onEditSegment={(seg) =>
                setModalSeed({
                  mode: 'edit',
                  existingLog: seg.log,
                  source: seg.log.source,
                })
              }
              onFillGap={handleFillGap}
            />
          </>
        )}

        {activeTab === 'analytics' && (
          <AnalyticsView logs={logs} categories={categories} now={now} />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            categories={categories}
            logs={logs}
            activeSession={activeSession}
            theme={theme}
            onSetTheme={setTheme}
            onAddCategory={handleAddCategory}
            onUpdateCategory={handleUpdateCategory}
            onDeleteCategory={handleDeleteCategory}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onClearSampleData={handleClearSampleData}
            onRestoreSampleData={handleRestoreSampleData}
          />
        )}
      </main>

      <LogEntryModal
        seed={modalSeed}
        categories={categories}
        existingLogs={logs}
        onClose={() => setModalSeed(null)}
        onSave={handleSaveModal}
        onDelete={handleDeleteLog}
      />
    </div>
  );
}

export default App;
