import { Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

export type AppTab = 'today' | 'analytics' | 'settings';

interface NavigationProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

const TABS: Array<{ id: AppTab; label: string }> = [
  { id: 'today', label: 'Today' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'settings', label: 'Settings' },
];

export function Navigation({ activeTab, onSelectTab, theme, onToggleTheme }: NavigationProps) {
  return (
    <header className="border-b border-[var(--rule-hairline)] bg-[var(--surface)]">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="flex items-center justify-between gap-4 py-2 sm:py-0">
          <div className="flex items-center gap-3 min-h-[44px]">
            <span className="text-[15px] font-semibold tracking-tight text-[var(--ink-primary)]">
              24-Hour Time Ledger
            </span>
          </div>

          <div className="flex items-center gap-2">
            <nav aria-label="Primary" className="hidden sm:flex items-center">
              {TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`tactile-transition relative min-h-[48px] px-4 text-sm font-medium ${
                      isActive
                        ? 'text-[var(--ink-primary)]'
                        : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                    }`}
                  >
                    {tab.label}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2 bottom-0 h-[2px] bg-[var(--ink-primary)]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="tactile-transition tactile-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] text-[var(--ink-muted)] hover:border-[var(--rule-strong)] hover:text-[var(--ink-primary)]"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile segmented tab strip */}
        <nav
          aria-label="Primary mobile"
          className="grid grid-cols-3 border-t border-[var(--rule-hairline)] sm:hidden -mx-4"
        >
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`tactile-transition relative min-h-[44px] text-sm font-medium ${
                  isActive
                    ? 'text-[var(--ink-primary)] bg-[var(--surface-elevated)]'
                    : 'text-[var(--ink-muted)]'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--ink-primary)]"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
