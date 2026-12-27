import { useRef, useState } from 'react';
import { Download, Pencil, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { ActiveSession, Category, CategoryType, ThemeMode, TimeLog } from '../types';
import { generateId } from '../lib/storage';
import { toDateKey } from '../lib/timeUtils';

interface SettingsViewProps {
  categories: Category[];
  logs: TimeLog[];
  activeSession: ActiveSession | null;
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  onAddCategory: (category: Category) => void;
  onUpdateCategory: (category: Category) => void;
  onDeleteCategory: (categoryId: string, reassignToId?: string) => void;
  onExportJson: () => void;
  onImportJson: (jsonText: string) => { ok: true } | { ok: false; error: string };
  onClearSampleData: () => void;
  onRestoreSampleData: () => void;
}

const CATEGORY_TYPES: Array<{ value: CategoryType; label: string }> = [
  { value: 'productive', label: 'Productive' },
  { value: 'wasted', label: 'Wasted' },
  { value: 'neutral', label: 'Neutral' },
  { value: 'essential', label: 'Essential' },
];

const COLOR_PRESETS = ['#10B981', '#F43F5E', '#F59E0B', '#6366F1', '#0EA5E9', '#14B8A6'];

export function SettingsView({
  categories,
  logs,
  activeSession,
  theme,
  onSetTheme,
  onAddCategory,
  onUpdateCategory,
  onDeleteCategory,
  onExportJson,
  onImportJson,
  onClearSampleData,
  onRestoreSampleData,
}: SettingsViewProps) {
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<CategoryType>('productive');
  const [newColor, setNewColor] = useState<string>('#10B981');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editType, setEditType] = useState<CategoryType>('productive');
  const [editColor, setEditColor] = useState('#10B981');

  const [reassigningId, setReassigningId] = useState<string | null>(null);
  const [reassignTargetId, setReassignTargetId] = useState<string>('');

  const [statusMessage, setStatusMessage] = useState<{ kind: 'info' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const countUsage = (categoryId: string) => {
    const logCount = logs.filter((l) => l.categoryId === categoryId).length;
    const isInStopwatch = activeSession?.categoryId === categoryId;
    return { logCount, isInStopwatch };
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onAddCategory({
      id: generateId(),
      name: trimmed,
      type: newType,
      color: newColor,
    });
    setNewName('');
    setStatusMessage({ kind: 'info', text: `Added category "${trimmed}".` });
  };

  const startEdit = (cat: Category) => {
    setReassigningId(null);
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditType(cat.type);
    setEditColor(cat.color);
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim()) return;
    onUpdateCategory({
      id: editingId,
      name: editName.trim(),
      type: editType,
      color: editColor,
    });
    setEditingId(null);
  };

  const requestDelete = (cat: Category) => {
    if (categories.length <= 1) {
      setStatusMessage({ kind: 'error', text: 'At least one category must remain.' });
      return;
    }
    const { logCount, isInStopwatch } = countUsage(cat.id);
    if (logCount === 0 && !isInStopwatch) {
      onDeleteCategory(cat.id);
      setStatusMessage({ kind: 'info', text: `Deleted category "${cat.name}".` });
      return;
    }
    const firstFallback = categories.find((c) => c.id !== cat.id)?.id ?? '';
    setEditingId(null);
    setReassigningId(cat.id);
    setReassignTargetId(firstFallback);
  };

  const confirmReassignDelete = (categoryId: string) => {
    if (!reassignTargetId || reassignTargetId === categoryId) return;
    const targetName = categories.find((c) => c.id === reassignTargetId)?.name ?? 'target';
    onDeleteCategory(categoryId, reassignTargetId);
    setReassigningId(null);
    setStatusMessage({
      kind: 'info',
      text: `Reassigned logs to "${targetName}" and deleted the category.`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = onImportJson(text);
      if (result.ok) {
        setStatusMessage({ kind: 'info', text: 'Backup imported cleanly.' });
      } else {
        setStatusMessage({ kind: 'error', text: result.error });
      }
    } catch {
      setStatusMessage({ kind: 'error', text: 'Could not read the selected JSON file.' });
    }
  };

  return (
    <div className="divide-y divide-[var(--rule-hairline)] pb-12">
      {/* Appearance */}
      <section aria-label="Appearance" className="py-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]">
            Settings
          </h1>

          <div
            role="group"
            aria-label="Theme mode"
            className="inline-flex rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] p-0.5"
          >
            {(['light', 'dark'] as const).map((mode) => {
              const active = theme === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSetTheme(mode)}
                  aria-pressed={active}
                  className={`tactile-transition min-h-[40px] rounded-[var(--radius-xs)] px-4 text-sm font-medium capitalize ${
                    active
                      ? 'bg-[var(--accent-action)] text-[var(--accent-action-ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {mode}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {statusMessage && (
        <div
          role={statusMessage.kind === 'error' ? 'alert' : 'status'}
          className={`my-3 rounded-[var(--radius-sm)] border px-4 py-3 text-sm ${
            statusMessage.kind === 'error'
              ? 'border-[var(--danger-rule)] bg-[var(--danger-surface)] text-[var(--danger-ink)]'
              : 'border-[var(--rule-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-primary)]'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Category Management */}
      <section aria-label="Categories" className="py-6">
        <h2 className="mb-3 text-base font-semibold text-[var(--ink-primary)]">Categories</h2>

        <ul className="divide-y divide-[var(--rule-hairline)] border-y border-[var(--rule-hairline)]">
          {categories.map((cat) => {
            const { logCount, isInStopwatch } = countUsage(cat.id);
            const isEditing = editingId === cat.id;
            const isReassigning = reassigningId === cat.id;

            return (
              <li key={cat.id} className="py-3">
                {isEditing ? (
                  <form
                    onSubmit={saveEdit}
                    className="flex flex-col gap-3 sm:flex-row sm:items-center"
                  >
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                      aria-label="Category name"
                      className="min-h-[44px] flex-1 rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)]"
                    />
                    <select
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as CategoryType)}
                      aria-label="Category type"
                      className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)]"
                    >
                      {CATEGORY_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="color"
                      value={editColor}
                      onChange={(e) => setEditColor(e.target.value)}
                      aria-label="Category color"
                      className="h-[44px] w-14 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] p-1"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        className="tactile-transition min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--accent-action)] px-4 text-sm font-semibold text-[var(--accent-action-ink)]"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] px-3 text-sm text-[var(--ink-muted)]"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      <span className="truncate text-sm font-medium text-[var(--ink-primary)]">
                        {cat.name}
                      </span>
                      <span className="text-xs capitalize text-[var(--ink-muted)]">{cat.type}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <span className="tabular text-xs text-[var(--ink-muted)]">
                        {logCount} {logCount === 1 ? 'log' : 'logs'}
                        {isInStopwatch ? ' · active' : ''}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(cat)}
                          aria-label={`Edit ${cat.name}`}
                          className="tactile-transition flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink-primary)]"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(cat)}
                          aria-label={`Delete ${cat.name}`}
                          disabled={categories.length <= 1}
                          className="tactile-transition flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-sm)] text-[var(--ink-muted)] hover:bg-[var(--danger-surface)] hover:text-[var(--danger-ink)] disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {isReassigning && (
                  <div className="mt-3 flex flex-col gap-2.5 rounded-[var(--radius-sm)] border border-[var(--rule-strong)] bg-[var(--surface-elevated)] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs text-[var(--ink-primary)]">
                      Category is in use ({logCount} {logCount === 1 ? 'log' : 'logs'}
                      {isInStopwatch ? ', active stopwatch' : ''}). Reassign before deleting:
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={reassignTargetId}
                        onChange={(e) => setReassignTargetId(e.target.value)}
                        aria-label="Reassign logs to category"
                        className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--ink-primary)]"
                      >
                        {categories
                          .filter((c) => c.id !== cat.id)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => confirmReassignDelete(cat.id)}
                        className="tactile-transition min-h-[44px] rounded-[var(--radius-sm)] bg-[var(--accent-action)] px-3 text-xs font-semibold text-[var(--accent-action-ink)]"
                      >
                        Reassign & delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setReassigningId(null)}
                        className="min-h-[44px] px-2 text-xs text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {/* Add Category Form */}
        <form onSubmit={handleCreateCategory} className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New category name"
            maxLength={48}
            required
            aria-label="New category name"
            className="min-h-[44px] flex-1 rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)] placeholder:text-[var(--ink-subtle)]"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as CategoryType)}
            aria-label="New category type"
            className="min-h-[44px] rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-primary)]"
          >
            {CATEGORY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={newColor}
              onChange={(e) => setNewColor(e.target.value)}
              aria-label="New category color"
              className="h-[44px] w-12 cursor-pointer rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] bg-[var(--surface)] p-1"
            />
            <div className="flex items-center gap-1">
              {COLOR_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setNewColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`h-6 w-6 rounded-full border ${
                    newColor.toUpperCase() === hex
                      ? 'border-[var(--ink-primary)] scale-110'
                      : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
          <button
            type="submit"
            className="tactile-transition tactile-press inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent-action)] px-4 text-sm font-semibold text-[var(--accent-action-ink)] hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            <span>Add category</span>
          </button>
        </form>
      </section>

      {/* JSON Backup & Sample Data Reset */}
      <section aria-label="Data Management" className="py-6">
        <h2 className="mb-3 text-base font-semibold text-[var(--ink-primary)]">Data & Backup</h2>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onExportJson();
              setStatusMessage({
                kind: 'info',
                text: `Exported backup for ${toDateKey(new Date())}.`,
              });
            }}
            className="tactile-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--rule-strong)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-elevated)]"
          >
            <Download className="h-4 w-4" />
            <span>Export JSON</span>
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="tactile-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--rule-strong)] px-4 text-sm font-medium text-[var(--ink-primary)] hover:bg-[var(--surface-elevated)]"
          >
            <Upload className="h-4 w-4" />
            <span>Import JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClearSampleData();
              setStatusMessage({ kind: 'info', text: 'Cleared all time logs and active session.' });
            }}
            className="tactile-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--danger-rule)] bg-[var(--danger-surface)] px-4 text-sm font-medium text-[var(--danger-ink)] hover:opacity-90"
          >
            <Trash2 className="h-4 w-4" />
            <span>Clear sample data</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onRestoreSampleData();
              setStatusMessage({ kind: 'info', text: 'Restored 3-day sample seed data.' });
            }}
            className="tactile-transition inline-flex min-h-[44px] items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--rule-hairline)] px-4 text-sm font-medium text-[var(--ink-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink-primary)]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Load sample data</span>
          </button>
        </div>
      </section>
    </div>
  );
}
