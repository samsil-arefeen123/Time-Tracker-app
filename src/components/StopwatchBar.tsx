import { useEffect, useState } from 'react';
import { Play, Square } from 'lucide-react';
import type { ActiveSession, Category } from '../types';
import { formatElapsedHMS, formatTimeShort } from '../lib/timeUtils';

interface StopwatchBarProps {
  categories: Category[];
  activeSession: ActiveSession | null;
  onStart: (categoryId: string, label: string) => void;
  onStop: () => void;
  onUpdateActive: (updates: Partial<Pick<ActiveSession, 'categoryId' | 'label'>>) => void;
}

export function StopwatchBar({
  categories,
  activeSession,
  onStart,
  onStop,
  onUpdateActive,
}: StopwatchBarProps) {
  const defaultCategoryId = categories[0]?.id ?? '';
  const [draftCategoryId, setDraftCategoryId] = useState<string>(defaultCategoryId);
  const [draftLabel, setDraftLabel] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const currentCategoryId = activeSession
    ? activeSession.categoryId
    : categories.some((c) => c.id === draftCategoryId)
      ? draftCategoryId
      : defaultCategoryId;

  const currentLabel = activeSession ? activeSession.label : draftLabel;
  const activeCategory = categories.find((c) => c.id === currentCategoryId) ?? categories[0];

  useEffect(() => {
    if (!activeSession) return;
    const syncClock = () => setNowMs(Date.now());
    syncClock();

    const interval = window.setInterval(syncClock, 250);
    const handleResume = () => syncClock();
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', handleResume);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', handleResume);
    };
  }, [activeSession]);

  const elapsedMs = activeSession
    ? Math.max(0, nowMs - new Date(activeSession.startTime).getTime())
    : 0;

  const handleCategoryChange = (newCategoryId: string) => {
    if (activeSession) {
      onUpdateActive({ categoryId: newCategoryId });
    } else {
      setDraftCategoryId(newCategoryId);
    }
  };

  const handleLabelChange = (newLabel: string) => {
    if (activeSession) {
      onUpdateActive({ label: newLabel });
    } else {
      setDraftLabel(newLabel);
    }
  };

  const handleToggle = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeSession) {
      onStop();
      setDraftLabel('');
    } else if (currentCategoryId) {
      onStart(currentCategoryId, draftLabel);
    }
  };

  return (
    <section
      aria-label="Live Stopwatch"
      className="border-b border-[var(--rule-hairline)] bg-[var(--surface)] py-5"
    >
      <form
        onSubmit={handleToggle}
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="flex items-baseline justify-between gap-4 lg:min-w-[210px] lg:justify-start">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full tactile-transition"
              style={{
                backgroundColor: activeCategory?.color ?? 'var(--ink-muted)',
                opacity: activeSession ? 1 : 0.4,
              }}
            />
            <time
              aria-live="off"
              className="tabular text-[36px] leading-none font-semibold tracking-[-0.025em] text-[var(--ink-primary)] sm:text-[40px]"
            >
              {formatElapsedHMS(elapsedMs)}
            </time>
          </div>
          {activeSession && (
            <span className="tabular text-xs font-medium text-[var(--ink-muted)]">
              Since {formatTimeShort(activeSession.startTime)}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative sm:w-48">
            <label htmlFor="stopwatch-category" className="sr-only">
              Category
            </label>
            <select
              id="stopwatch-category"
              value={currentCategoryId}
              onChange={(e) => handleCategoryChange(e.target.value)}
              required
              className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--ink-primary)] hover:border-[var(--rule-strong)]"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1">
            <label htmlFor="stopwatch-label" className="sr-only">
              Activity label (optional)
            </label>
            <input
              id="stopwatch-label"
              type="text"
              value={currentLabel}
              onChange={(e) => handleLabelChange(e.target.value)}
              placeholder={`Activity (defaults to ${activeCategory?.name ?? 'Category'})`}
              maxLength={120}
              className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-subtle)] hover:border-[var(--rule-strong)]"
            />
          </div>

          <button
            type="submit"
            disabled={!activeSession && !currentCategoryId}
            className="tactile-transition tactile-press inline-flex min-h-[44px] min-w-[116px] shrink-0 items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--accent-action)] px-5 text-sm font-semibold text-[var(--accent-action-ink)] hover:opacity-90 disabled:opacity-40"
          >
            {activeSession ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Start</span>
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
