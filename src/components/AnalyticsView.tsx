import { useState } from 'react';
import { addDays, format, subDays } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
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
import type { Category, TimeLog } from '../types';
import {
  formatDuration,
  getWeeklySummaries,
  parseDateKey,
  toDateKey,
} from '../lib/timeUtils';
import { DayComparison } from './DayComparison';

interface AnalyticsViewProps {
  logs: TimeLog[];
  categories: Category[];
  now: Date;
}

interface WeeklyChartRow {
  dayLabel: string;
  dateKey: string;
  productive: number;
  essential: number;
  neutral: number;
  wasted: number;
  unlogged: number;
  productiveMins: number;
  essentialMins: number;
  neutralMins: number;
  wastedMins: number;
  unloggedMins: number;
}

export function AnalyticsView({ logs, categories, now }: AnalyticsViewProps) {
  const todayKey = toDateKey(now);
  const [endDateKey, setEndDateKey] = useState<string>(todayKey);

  const weeklySummaries = getWeeklySummaries(endDateKey, logs, categories, now);
  const startDate = parseDateKey(weeklySummaries[0].dateKey);
  const endDate = parseDateKey(weeklySummaries[6].dateKey);

  const totals = weeklySummaries.reduce(
    (acc, day) => {
      acc.productive += day.byTypeMinutes.productive;
      acc.wasted += day.byTypeMinutes.wasted;
      acc.neutral += day.byTypeMinutes.neutral;
      acc.essential += day.byTypeMinutes.essential;
      acc.logged += day.totalLoggedMinutes;
      acc.unlogged += day.totalUnloggedMinutes;
      return acc;
    },
    { productive: 0, wasted: 0, neutral: 0, essential: 0, logged: 0, unlogged: 0 }
  );

  const wastedPctOfLogged =
    totals.logged > 0 ? ((totals.wasted / totals.logged) * 100).toFixed(1) : '0.0';

  const chartData: WeeklyChartRow[] = weeklySummaries.map((day) => ({
    dayLabel: format(parseDateKey(day.dateKey), 'EEE d'),
    dateKey: day.dateKey,
    productive: Number((day.byTypeMinutes.productive / 60).toFixed(2)),
    essential: Number((day.byTypeMinutes.essential / 60).toFixed(2)),
    neutral: Number((day.byTypeMinutes.neutral / 60).toFixed(2)),
    wasted: Number((day.byTypeMinutes.wasted / 60).toFixed(2)),
    unlogged: Number((day.totalUnloggedMinutes / 60).toFixed(2)),
    productiveMins: day.byTypeMinutes.productive,
    essentialMins: day.byTypeMinutes.essential,
    neutralMins: day.byTypeMinutes.neutral,
    wastedMins: day.byTypeMinutes.wasted,
    unloggedMins: day.totalUnloggedMinutes,
  }));

  return (
    <div className="divide-y divide-[var(--rule-hairline)]">
      {/* Weekly Overview */}
      <section aria-label="Weekly Overview" className="py-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
              Weekly Overview
            </h1>
            <p className="tabular mt-0.5 text-xs font-medium text-[var(--ink-muted)]">
              {format(startDate, 'MMM d')} – {format(endDate, 'MMM d, yyyy')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {endDateKey !== todayKey && (
              <button
                type="button"
                onClick={() => setEndDateKey(todayKey)}
                className="tactile-transition min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] px-3 text-xs font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
              >
                Current 7d
              </button>
            )}
            <div className="flex items-center rounded-[var(--radius-sm)] border border-[var(--rule-hairline)]">
              <button
                type="button"
                onClick={() => setEndDateKey(toDateKey(subDays(endDate, 7)))}
                aria-label="Previous 7 days"
                className="tactile-transition flex min-h-[44px] min-w-[44px] items-center justify-center border-r border-[var(--rule-hairline)] text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setEndDateKey(toDateKey(addDays(endDate, 7)))}
                aria-label="Next 7 days"
                className="tactile-transition flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--ink-primary)] hover:bg-[var(--surface-hover)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Compact, flat KPI readouts — zero card boxes */}
        <div className="grid grid-cols-2 gap-y-3 border-y border-[var(--rule-hairline)] py-4 sm:grid-cols-4 sm:gap-y-0">
          <div className="pr-3 sm:border-r sm:border-[var(--rule-hairline)]">
            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#10B981' }} />
              <span>Productive</span>
            </div>
            <div className="tabular mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
              {formatDuration(totals.productive)}
            </div>
          </div>

          <div className="pl-3 sm:border-r sm:border-[var(--rule-hairline)] sm:px-4">
            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-muted)]">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: '#F43F5E' }} />
              <span>Wasted</span>
            </div>
            <div className="tabular mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
              {formatDuration(totals.wasted)}
            </div>
          </div>

          <div className="pr-3 sm:border-r sm:border-[var(--rule-hairline)] sm:px-4">
            <div className="text-xs text-[var(--ink-muted)]">Wasted % of logged</div>
            <div className="tabular mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
              {wastedPctOfLogged}%
            </div>
          </div>

          <div className="pl-3 sm:pl-4">
            <div className="text-xs text-[var(--ink-muted)]">Unlogged</div>
            <div className="tabular mt-0.5 text-[18px] font-semibold text-[var(--ink-primary)]">
              {formatDuration(totals.unlogged)}
            </div>
          </div>
        </div>

        {/* 7-Day Stacked Bar Chart */}
        <div className="pt-6">
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--rule-hairline)" />
                <XAxis
                  dataKey="dayLabel"
                  interval={0}
                  tick={{ fontSize: 10.5 }}
                  axisLine={{ stroke: 'var(--rule-hairline)' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 24]}
                  ticks={[0, 6, 12, 18, 24]}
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
                    const row = props.payload as WeeklyChartRow;
                    const keyMap: Record<string, number> = {
                      Productive: row.productiveMins,
                      Essential: row.essentialMins,
                      Neutral: row.neutralMins,
                      Wasted: row.wastedMins,
                      Unlogged: row.unloggedMins,
                    };
                    const mins = keyMap[String(name)] ?? 0;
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
                  dataKey="productive"
                  name="Productive"
                  stackId="day"
                  fill="#10B981"
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="essential"
                  name="Essential"
                  stackId="day"
                  fill="#6366F1"
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="neutral"
                  name="Neutral"
                  stackId="day"
                  fill="#F59E0B"
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="wasted"
                  name="Wasted"
                  stackId="day"
                  fill="#F43F5E"
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="unlogged"
                  name="Unlogged"
                  stackId="day"
                  fill="var(--rule-hairline)"
                  radius={[2, 2, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <DayComparison logs={logs} categories={categories} now={now} />
    </div>
  );
}
