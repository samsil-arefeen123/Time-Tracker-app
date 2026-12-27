import { AlertCircle, X } from 'lucide-react';
import type { UnloggedGap } from '../types';
import { formatDuration } from '../lib/timeUtils';

interface GapAlertBannerProps {
  todayMinutes: number;
  yesterdayMinutes: number;
  primaryGap: UnloggedGap | null;
  dismissed: boolean;
  onFillGap: (gap: UnloggedGap) => void;
  onDismiss: () => void;
}

export function GapAlertBanner({
  todayMinutes,
  yesterdayMinutes,
  primaryGap,
  dismissed,
  onFillGap,
  onDismiss,
}: GapAlertBannerProps) {
  if (dismissed || !primaryGap || (todayMinutes <= 0 && yesterdayMinutes <= 0)) {
    return null;
  }

  const parts: string[] = [];
  if (todayMinutes > 0) parts.push(`${formatDuration(todayMinutes)} unlogged today`);
  if (yesterdayMinutes > 0) parts.push(`${formatDuration(yesterdayMinutes)} yesterday`);

  return (
    <div
      role="status"
      className="border-b border-[var(--rule-hairline)] bg-[var(--surface-elevated)]"
    >
      <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
        <button
          type="button"
          onClick={() => onFillGap(primaryGap)}
          className="tactile-transition flex min-h-[44px] flex-1 items-center gap-2.5 text-left text-[13px] text-[var(--ink-primary)] hover:opacity-80"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" />
          <span className="tabular font-medium">
            {parts.join(' · ')} — <span className="underline underline-offset-4">Fill gaps</span>
          </span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label="Dismiss unlogged gap banner"
          className="tactile-transition flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
