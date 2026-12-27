import { useState } from 'react';
import { format, subDays } from 'date-fns';
import { ArrowLeftRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Category, DailySummary, TimeLog } from '../types';
import {
  formatDuration,
  formatSignedDelta,
  getDaySummary,
  parseDateKey,
  toDateKey,
} from '../lib/timeUtils';

interface DayComparisonProps {
  logs: TimeLog[];
  categories: Category[];
  now: Date;
}

interface ComparisonChartRow {
  metric: string;
  dayA: number;
  dayB: number;
  dayAMins: number;
  dayBMins: number;
}

function buildComparisonBreakdownBar(summary: DailySummary) {
  const totalDenominator = Math.max(1440, summary.totalLoggedMinutes + summary.totalUnloggedMinutes);
  return [
    { key: 'productive', label: 'Productive', mins: summary.byTypeMinutes.productive, color: '#10B981' },
    { key: 'essential', label: 'Essential', mins: summary.byTypeMinutes.essential, color: '#6366F1' },
    { key: 'neutral', label: 'Neutral', mins: summary.byTypeMinutes.neutral, color: '#F59E0B' },
    { key: 'wasted', label: 'Wasted', mins: summary.byTypeMinutes.wasted, color: '#F43F5E' },
    {
      key: 'unlogged',
      label: 'Unlogged',
      mins: summary.totalUnloggedMinutes,
      color: 'var(--rule-strong)',
      denom: totalDenominator,
    },
  ];
}

export function DayComparison({ logs, categories, now }: DayComparisonProps) {
  const todayKey = toDateKey(now);
  const yesterdayKey = toDateKey(subDays(now, 1));

  const [dayAKey, setDayAKey] = useState<string>(yesterdayKey);
  const [dayBKey, setDayBKey] = useState<string>(todayKey);

  const summaryA = getDaySummary(dayAKey, logs, categories, now);
  const summaryB = getDaySummary(dayBKey, logs, categories, now);

  const labelA = format(parseDateKey(dayAKey), 'MMM d');
  const labelB = format(parseDateKey(dayBKey), 'MMM d');

  const handleSwap = () => {
    setDayAKey(dayBKey);
    setDayBKey(dayAKey);
  };

  const chartData: ComparisonChartRow[] = [
    {
      metric: 'Productive',
      dayA: Number((summaryA.byTypeMinutes.productive / 60).toFixed(2)),
      dayB: Number((summaryB.byTypeMinutes.productive / 60).toFixed(2)),
      dayAMins: summaryA.byTypeMinutes.productive,
      dayBMins: summaryB.byTypeMinutes.productive,
    },
    {
      metric: 'Wasted',
      dayA: Number((summaryA.byTypeMinutes.wasted / 60).toFixed(2)),
      dayB: Number((summaryB.byTypeMinutes.wasted / 60).toFixed(2)),
      dayAMins: summaryA.byTypeMinutes.wasted,
      dayBMins: summaryB.byTypeMinutes.wasted,
    },
    {
      metric: 'Neutral',
      dayA: Number((summaryA.byTypeMinutes.neutral / 60).toFixed(2)),
      dayB: Number((summaryB.byTypeMinutes.neutral / 60).toFixed(2)),
      dayAMins: summaryA.byTypeMinutes.neutral,
      dayBMins: summaryB.byTypeMinutes.neutral,
    },
    {
      metric: 'Essential',
      dayA: Number((summaryA.byTypeMinutes.essential / 60).toFixed(2)),
      dayB: Number((summaryB.byTypeMinutes.essential / 60).toFixed(2)),
      dayAMins: summaryA.byTypeMinutes.essential,
      dayBMins: summaryB.byTypeMinutes.essential,
    },
    {
      metric: 'Unlogged',
      dayA: Number((summaryA.totalUnloggedMinutes / 60).toFixed(2)),
      dayB: Number((summaryB.totalUnloggedMinutes / 60).toFixed(2)),
      dayAMins: summaryA.totalUnloggedMinutes,
      dayBMins: summaryB.totalUnloggedMinutes,
    },
  ];

  const rows: Array<{
    label: string;
    color?: string;
    aMins: number;
    bMins: number;
    deltaSuffix?: string;
    polarity?: 'good_up' | 'good_down' | 'neutral';
  }> = [
    {
      label: 'Productive',
      color: '#10B981',
      aMins: summaryA.byTypeMinutes.productive,
      bMins: summaryB.byTypeMinutes.productive,
      deltaSuffix: 'Productive',
      polarity: 'good_up',
    },
    {
      label: 'Wasted',
      color: '#F43F5E',
      aMins: summaryA.byTypeMinutes.wasted,
      bMins: summaryB.byTypeMinutes.wasted,
      deltaSuffix: 'Wasted',
      polarity: 'good_down',
    },
    {
      label: 'Neutral',
      color: '#F59E0B',
      aMins: summaryA.byTypeMinutes.neutral,
      bMins: summaryB.byTypeMinutes.neutral,
      polarity: 'neutral',
    },
    {
      label: 'Essential',
      color: '#6366F1',
      aMins: summaryA.byTypeMinutes.essential,
      bMins: summaryB.byTypeMinutes.essential,
      polarity: 'neutral',
    },
    {
      label: 'Total logged',
      aMins: summaryA.totalLoggedMinutes,
      bMins: summaryB.totalLoggedMinutes,
      polarity: 'neutral',
    },
    {
      label: 'Unlogged',
      aMins: summaryA.totalUnloggedMinutes,
      bMins: summaryB.totalUnloggedMinutes,
      polarity: 'neutral',
    },
  ];

  return (
    <section aria-label="Side-by-Side 2-Day Comparison" className="pt-8 pb-12">
      <div className="flex flex-col gap-4 border-b border-[var(--rule-hairline)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <h2 className="text-lg font-semibold tracking-tight text-[var(--ink-primary)]">
          2-Day Comparison
        </h2>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_auto_auto] sm:items-end">
          <div>
            <label
              htmlFor="compare-day-a"
              className="mb-1 block text-xs font-medium text-[var(--ink-muted)]"
            >
              Day A (Baseline)
            </label>
            <input
              id="compare-day-a"
              type="date"
              value={dayAKey}
              onChange={(e) => {
                if (e.target.value) setDayAKey(e.target.value);
              }}
              className="tabular min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--ink-primary)]"
            />
          </div>

          <button
            type="button"
            onClick={handleSwap}
            aria-label="Swap Day A and Day B"
            title="Swap dates"
            className="tactile-transition tactile-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>

          <div>
            <label
              htmlFor="compare-day-b"
              className="mb-1 block text-xs font-medium text-[var(--ink-muted)]"
            >
              Day B (Target)
            </label>
            <input
              id="compare-day-b"
              type="date"
              value={dayBKey}
              onChange={(e) => {
                if (e.target.value) setDayBKey(e.target.value);
              }}
              className="tabular min-h-[44px] w-full rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--ink-primary)]"
            />
          </div>
        </div>
      </div>

      {/* Explicit Side-by-Side Hairline Breakdown Bars */}
      <div className="grid grid-cols-1 gap-4 border-b border-[var(--rule-hairline)] py-5 sm:grid-cols-2">
        {[
          { title: `Day A · ${labelA}`, summary: summaryA },
          { title: `Day B · ${labelB}`, summary: summaryB },
        ].map(({ title, summary }) => {
          const segments = buildComparisonBreakdownBar(summary);
          return (
            <div key={title} className="space-y-2">
              <div className="flex items-baseline justify-between text-xs">
                <span className="font-semibold text-[var(--ink-primary)]">{title}</span>
                <span className="tabular text-[var(--ink-muted)]">
                  {formatDuration(summary.totalLoggedMinutes)} logged ·{' '}
                  {formatDuration(summary.totalUnloggedMinutes)} unlogged
                </span>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-[var(--radius-xs)] border border-[var(--rule-hairline)] bg-[var(--surface-elevated)]">
                {segments.map((seg) => {
                  if (seg.mins <= 0) return null;
                  const pct = (seg.mins / 1440) * 100;
                  return (
                    <div
                      key={seg.key}
                      title={`${seg.label}: ${formatDuration(seg.mins)}`}
                      style={{
                        width: `${pct}%`,
                        backgroundColor: seg.color,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Delta Ledger Table */}
      <div className="overflow-x-auto border-b border-[var(--rule-hairline)]">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[var(--rule-hairline)] text-xs font-medium text-[var(--ink-muted)]">
              <th className="py-2.5 pr-3">Category</th>
              <th className="tabular py-2.5 px-3 text-right">Day A ({labelA})</th>
              <th className="tabular py-2.5 px-3 text-right">Day B ({labelB})</th>
              <th className="tabular py-2.5 pl-3 text-right">Delta (B vs A)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--rule-hairline)]">
            {rows.map((row) => {
              const delta = row.bMins - row.aMins;
              let deltaColor = 'text-[var(--ink-muted)]';
              if (delta !== 0 && row.polarity === 'good_up') {
                deltaColor = delta > 0 ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#E11D48] dark:text-[#FB7185]';
              } else if (delta !== 0 && row.polarity === 'good_down') {
                deltaColor = delta < 0 ? 'text-[#059669] dark:text-[#34D399]' : 'text-[#E11D48] dark:text-[#FB7185]';
              } else if (delta !== 0) {
                deltaColor = 'text-[var(--ink-primary)]';
              }

              return (
                <tr key={row.label}>
                  <td className="py-3 pr-3 font-medium text-[var(--ink-primary)]">
                    <span className="inline-flex items-center gap-2">
                      {row.color && (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: row.color }}
                        />
                      )}
                      <span>{row.label}</span>
                    </span>
                  </td>
                  <td className="tabular py-3 px-3 text-right text-[var(--ink-muted)]">
                    {formatDuration(row.aMins)}
                  </td>
                  <td className="tabular py-3 px-3 text-right font-medium text-[var(--ink-primary)]">
                    {formatDuration(row.bMins)}
                  </td>
                  <td className={`tabular py-3 pl-3 text-right font-semibold ${deltaColor}`}>
                    {formatSignedDelta(delta)}
                    {row.deltaSuffix ? ` ${row.deltaSuffix}` : ''}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Recharts Side-by-Side Grouped Comparison */}
      <div className="pt-6">
        <div className="h-[230px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid
                vertical={false}
                stroke="var(--rule-hairline)"
                strokeDasharray="0"
              />
              <XAxis
                dataKey="metric"
                interval={0}
                tick={{ fontSize: 10.5 }}
                axisLine={{ stroke: 'var(--rule-hairline)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 12 }}
                tickFormatter={(v) => `${v}h`}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--surface-elevated)' }}
                contentStyle={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--rule-strong)',
                  borderRadius: '4px',
                  fontSize: '12px',
                  color: 'var(--ink-primary)',
                }}
                formatter={(_value, name, props) => {
                  const row = props.payload as ComparisonChartRow;
                  const mins = name === `Day A (${labelA})` ? row.dayAMins : row.dayBMins;
                  return [formatDuration(mins), String(name)];
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }}
                formatter={(value) => (
                  <span style={{ color: 'var(--ink-primary)' }}>{value}</span>
                )}
              />
              <Bar
                dataKey="dayA"
                name={`Day A (${labelA})`}
                fill="var(--rule-strong)"
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
              />
              <Bar
                dataKey="dayB"
                name={`Day B (${labelB})`}
                fill="var(--ink-primary)"
                radius={[2, 2, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
