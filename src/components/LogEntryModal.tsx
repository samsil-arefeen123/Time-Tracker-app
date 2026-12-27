import { useEffect, useMemo, useState } from 'react';
import { addDays, format, isValid, parseISO, startOfDay } from 'date-fns';
import { AlertTriangle, Trash2, X } from 'lucide-react';
import type { Category, TimeLog, TimeLogSource } from '../types';
import {
  checkLogOverlap,
  combineDateAndTime,
  formatDuration,
  formatTimeShort,
  resolveLogLabel,
  toDateKey,
} from '../lib/timeUtils';

export interface LogModalSeed {
  mode: 'add' | 'edit' | 'gap_fill';
  existingLog?: TimeLog;
  dateKey?: string;
  startTimeIso?: string;
  endTimeIso?: string;
  source: TimeLogSource;
}

interface LogEntryModalProps {
  seed: LogModalSeed | null;
  categories: Category[];
  existingLogs: TimeLog[];
  onClose: () => void;
  onSave: (payload: {
    id?: string;
    startTime: string;
    endTime: string;
    categoryId: string;
    label: string;
    source: TimeLogSource;
  }) => void;
  onDelete?: (logId: string) => void;
}

export function LogEntryModal({
  seed,
  categories,
  existingLogs,
  onClose,
  onSave,
  onDelete,
}: LogEntryModalProps) {
  const [dateKey, setDateKey] = useState<string>(toDateKey(new Date()));
  const [startStr, setStartStr] = useState<string>('09:00');
  const [endStr, setEndStr] = useState<string>('10:00');
  const [endsNextDay, setEndsNextDay] = useState<boolean>(false);
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id ?? '');
  const [label, setLabel] = useState<string>('');
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [exactBounds, setExactBounds] = useState<{ startIso: string; endIso: string } | null>(null);

  useEffect(() => {
    if (!seed) return;
    setConfirmDelete(false);

    if (seed.mode === 'edit' && seed.existingLog && seed.existingLog.endTime) {
      const s = parseISO(seed.existingLog.startTime);
      const e = parseISO(seed.existingLog.endTime);
      const startDay = startOfDay(s);
      const endDay = startOfDay(e);
      const crossesMidnight =
        toDateKey(endDay) !== toDateKey(startDay) &&
        !(format(e, 'HH:mm') === '00:00' && toDateKey(endDay) === toDateKey(addDays(startDay, 1)));

      const isExactMidnightEnd =
        format(e, 'HH:mm') === '00:00' && toDateKey(endDay) === toDateKey(addDays(startDay, 1));

      setDateKey(toDateKey(s));
      setStartStr(format(s, 'HH:mm'));
      setEndStr(isExactMidnightEnd ? '00:00' : format(e, 'HH:mm'));
      setEndsNextDay(crossesMidnight || isExactMidnightEnd);
      setCategoryId(seed.existingLog.categoryId);
      setLabel(seed.existingLog.label);
      setExactBounds({
        startIso: seed.existingLog.startTime,
        endIso: seed.existingLog.endTime,
      });
      return;
    }

    if (seed.startTimeIso && seed.endTimeIso) {
      const s = parseISO(seed.startTimeIso);
      const e = parseISO(seed.endTimeIso);
      const startDay = toDateKey(s);
      const endDay = toDateKey(e);
      setDateKey(startDay);
      setStartStr(format(s, 'HH:mm'));
      setEndStr(format(e, 'HH:mm'));
      setEndsNextDay(endDay !== startDay);
      setCategoryId(categories[0]?.id ?? '');
      setLabel('');
      setExactBounds({ startIso: seed.startTimeIso, endIso: seed.endTimeIso });
      return;
    }

    setDateKey(seed.dateKey ?? toDateKey(new Date()));
    setStartStr('09:00');
    setEndStr('10:00');
    setEndsNextDay(false);
    setCategoryId(categories[0]?.id ?? '');
    setLabel('');
    setExactBounds(null);
  }, [seed, categories]);

  useEffect(() => {
    if (!seed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [seed, onClose]);

  const computedInterval = useMemo(() => {
    if (exactBounds) {
      const startDate = parseISO(exactBounds.startIso);
      const endDate = parseISO(exactBounds.endIso);
      if (isValid(startDate) && isValid(endDate)) {
        const diffMs = endDate.getTime() - startDate.getTime();
        return {
          startDate,
          endDate,
          startIso: exactBounds.startIso,
          endIso: exactBounds.endIso,
          diffMs,
          isValidOrder: diffMs > 0 && diffMs <= 24 * 60 * 60_000,
        };
      }
    }
    if (!dateKey || !startStr || !endStr) return null;
    const startDate = combineDateAndTime(dateKey, startStr);
    const baseEndDay = endsNextDay ? toDateKey(addDays(combineDateAndTime(dateKey, '00:00'), 1)) : dateKey;
    const endDate = combineDateAndTime(baseEndDay, endStr);
    if (!isValid(startDate) || !isValid(endDate)) return null;
    const diffMs = endDate.getTime() - startDate.getTime();
    return {
      startDate,
      endDate,
      startIso: startDate.toISOString(),
      endIso: endDate.toISOString(),
      diffMs,
      isValidOrder: diffMs > 0 && diffMs <= 24 * 60 * 60_000,
    };
  }, [exactBounds, dateKey, startStr, endStr, endsNextDay]);

  const overlapResult = useMemo(() => {
    if (!computedInterval || !computedInterval.isValidOrder) {
      return { hasOverlap: false, conflictingLogs: [], trimmedOption: null };
    }
    return checkLogOverlap(
      computedInterval.startIso,
      computedInterval.endIso,
      existingLogs,
      seed?.existingLog?.id
    );
  }, [computedInterval, existingLogs, seed?.existingLog?.id]);

  if (!seed) return null;

  const title =
    seed.mode === 'edit'
      ? 'Edit entry'
      : seed.mode === 'gap_fill'
        ? 'Fill unlogged gap'
        : 'Add manual entry';

  const canSuggestNextDay =
    !endsNextDay &&
    computedInterval !== null &&
    computedInterval.diffMs <= 0 &&
    startStr !== endStr;

  const applyTrimOption = () => {
    if (!overlapResult.trimmedOption) return;
    const ts = parseISO(overlapResult.trimmedOption.startTime);
    const te = parseISO(overlapResult.trimmedOption.endTime);
    setDateKey(toDateKey(ts));
    setStartStr(format(ts, 'HH:mm'));
    setEndStr(format(te, 'HH:mm'));
    setEndsNextDay(toDateKey(ts) !== toDateKey(te));
    setExactBounds({
      startIso: overlapResult.trimmedOption.startTime,
      endIso: overlapResult.trimmedOption.endTime,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!computedInterval || !computedInterval.isValidOrder || overlapResult.hasOverlap || !categoryId) {
      return;
    }
    onSave({
      id: seed.existingLog?.id,
      startTime: computedInterval.startIso,
      endTime: computedInterval.endIso,
      categoryId,
      label,
      source: seed.mode === 'edit' && seed.existingLog ? seed.existingLog.source : seed.source,
    });
  };

  const durationMinutes =
    computedInterval && computedInterval.diffMs > 0
      ? Math.round(computedInterval.diffMs / 60_000)
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="log-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md border border-[var(--rule-hairline)] bg-[var(--surface)] sm:rounded-[var(--radius-md)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--rule-hairline)] px-5 py-3">
          <h2 id="log-modal-title" className="text-base font-semibold text-[var(--ink-primary)]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="tactile-transition flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <label
              htmlFor="modal-date"
              className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]"
            >
              Start date
            </label>
            <input
              id="modal-date"
              type="date"
              value={dateKey}
              onChange={(e) => {
                setExactBounds(null);
                setDateKey(e.target.value);
              }}
              required
              className="tabular min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="modal-start"
                className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]"
              >
                Start time
              </label>
              <input
                id="modal-start"
                type="time"
                value={startStr}
                onChange={(e) => {
                  setExactBounds(null);
                  setStartStr(e.target.value);
                }}
                required
                className="tabular min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)]"
              />
            </div>

            <div>
              <label
                htmlFor="modal-end"
                className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]"
              >
                End time
              </label>
              <input
                id="modal-end"
                type="time"
                value={endStr}
                onChange={(e) => {
                  setExactBounds(null);
                  setEndStr(e.target.value);
                }}
                required
                className="tabular min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-[var(--ink-primary)]">
              <input
                type="checkbox"
                checked={endsNextDay}
                onChange={(e) => {
                  setExactBounds(null);
                  setEndsNextDay(e.target.checked);
                }}
                className="h-4 w-4 accent-[var(--accent-action)]"
              />
              <span>Ends next day (+1d)</span>
            </label>

            {computedInterval?.isValidOrder && (
              <span className="tabular text-xs font-medium text-[var(--ink-muted)]">
                Duration: {formatDuration(durationMinutes)}
              </span>
            )}
          </div>

          <div>
            <label
              htmlFor="modal-category"
              className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]"
            >
              Category
            </label>
            <select
              id="modal-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--ink-primary)]"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="modal-label"
              className="mb-1.5 block text-xs font-medium text-[var(--ink-muted)]"
            >
              Activity label (optional)
            </label>
            <input
              id="modal-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Leave blank to use category name"
              maxLength={120}
              className="min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-subtle)]"
            />
          </div>

          {computedInterval && !computedInterval.isValidOrder && (
            <div
              role="alert"
              className="rounded-[var(--radius-sm)] border border-[var(--danger-rule)] bg-[var(--danger-surface)] p-3 text-xs text-[var(--danger-ink)]"
            >
              <p>
                {computedInterval.diffMs > 24 * 60 * 60_000
                  ? 'A single entry cannot exceed 24 hours.'
                  : 'End time must be after start time.'}
              </p>
              {canSuggestNextDay && (
                <button
                  type="button"
                  onClick={() => setEndsNextDay(true)}
                  className="mt-2 font-semibold underline underline-offset-4"
                >
                  Mark as ending next day (+1d)
                </button>
              )}
            </div>
          )}

          {overlapResult.hasOverlap && (
            <div
              role="alert"
              className="rounded-[var(--radius-sm)] border border-[var(--danger-rule)] bg-[var(--danger-surface)] p-3 text-xs text-[var(--danger-ink)]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="space-y-1">
                  <p className="font-medium">
                    Overlaps with{' '}
                    {overlapResult.conflictingLogs
                      .slice(0, 2)
                      .map(
                        (c) =>
                          `${resolveLogLabel(c, categories)} (${formatTimeShort(c.startTime)}–${formatTimeShort(c.endTime ?? c.startTime)})`
                      )
                      .join(', ')}
                    .
                  </p>
                  {overlapResult.trimmedOption ? (
                    <button
                      type="button"
                      onClick={applyTrimOption}
                      className="tabular font-semibold underline underline-offset-4"
                    >
                      Trim to {formatTimeShort(overlapResult.trimmedOption.startTime)}–
                      {formatTimeShort(overlapResult.trimmedOption.endTime)}
                    </button>
                  ) : (
                    <p>Adjust start or end time to clear the overlap.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--rule-hairline)] pt-4">
            {seed.mode === 'edit' && seed.existingLog && onDelete ? (
              confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDelete(seed.existingLog!.id)}
                    className="tactile-transition min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--danger-rule)] bg-[var(--danger-surface)] px-3 text-xs font-semibold text-[var(--danger-ink)]"
                  >
                    Confirm delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] px-2 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    Keep
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="tactile-transition inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--radius-sm)] px-3 text-sm font-medium text-[var(--danger-ink)] hover:bg-[var(--danger-surface)]"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete</span>
                </button>
              )
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="tactile-transition min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={
                  !computedInterval ||
                  !computedInterval.isValidOrder ||
                  overlapResult.hasOverlap ||
                  !categoryId
                }
                className="tactile-transition tactile-press min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--accent-action)] px-4 text-sm font-semibold text-[var(--accent-action-ink)] hover:opacity-90 disabled:opacity-40"
              >
                Save entry
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
