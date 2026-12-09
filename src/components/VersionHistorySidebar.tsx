import { History, Plus, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { formatVersionTimestamp } from '../lib/versionHistory';
import type { DocumentVersion } from '../types';

interface VersionHistorySidebarProps {
  open: boolean;
  versions: DocumentVersion[];
  selectedVersionId: string | null;
  hasUnsavedChanges: boolean;
  onClose: () => void;
  onSelectVersion: (versionId: string | null) => void;
  onRestoreVersion: (version: DocumentVersion) => void;
  onSaveSnapshot: () => void;
}

function getWordCountFromHtml(html: string): number {
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return 0;
  return plain.split(' ').length;
}

export function VersionHistorySidebar({
  open,
  versions,
  selectedVersionId,
  hasUnsavedChanges,
  onClose,
  onSelectVersion,
  onRestoreVersion,
  onSaveSnapshot,
}: VersionHistorySidebarProps) {
  const asideRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedVersionId) {
          onSelectVersion(null);
        } else {
          onClose();
        }
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (asideRef.current?.contains(target)) return;
      if (target.closest('[data-history-trigger="true"]')) return;
      if (target.closest('[data-version-diff-controls="true"]')) return;
      onClose();
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [open, selectedVersionId, onSelectVersion, onClose]);

  if (!open) return null;

  const orderedNewestFirst = [...versions].reverse();
  const latestVersion = orderedNewestFirst[0] ?? null;
  const selectedVersion =
    orderedNewestFirst.find((v) => v.id === selectedVersionId) ?? null;

  return (
    <aside
      ref={asideRef}
      aria-label="Version history"
      className="no-print recto-pop fixed bottom-0 right-0 top-14 z-30 flex w-[320px] max-w-[100vw] flex-col border-l border-zinc-200/90 bg-white shadow-[-14px_0_36px_-18px_rgba(0,0,0,0.16)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[-14px_0_36px_-14px_rgba(0,0,0,0.68)]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
        <div className="flex min-w-0 items-center gap-2">
          <History className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
          <div className="min-w-0">
            <h2 className="truncate text-[13.5px] font-semibold text-zinc-900 dark:text-zinc-100">
              Version history
            </h2>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onSaveSnapshot}
            title="Save a new snapshot now"
            className="inline-flex h-7 items-center gap-1 rounded-md border border-zinc-200 px-2 text-[11.5px] font-medium text-zinc-700 whitespace-nowrap shrink-0 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Plus className="h-3 w-3" />
            Save
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close version history"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Quiet status line */}
      <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-4 py-2 text-[11.5px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        <span className="tabular-nums">
          {versions.length} {versions.length === 1 ? 'version' : 'versions'}
          {hasUnsavedChanges ? ' · Unsaved edits' : ''}
        </span>
        {selectedVersion && (
          <button
            type="button"
            onClick={() => onSelectVersion(null)}
            className="font-medium text-blue-600 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400"
          >
            Clear selection
          </button>
        )}
      </div>

      {/* Version timeline list */}
      <div className="flex-1 overflow-y-auto p-2.5">
        {orderedNewestFirst.length === 0 ? (
          <p className="px-3 py-8 text-center text-xs text-zinc-400 dark:text-zinc-500">
            No versions recorded yet.
          </p>
        ) : (
          <div className="space-y-1">
            {orderedNewestFirst.map((ver) => {
              const isSelected = ver.id === selectedVersionId;
              const isLatest = latestVersion?.id === ver.id;
              const wordCount = getWordCountFromHtml(ver.html);

              return (
                <div
                  key={ver.id}
                  className={`rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-blue-300 bg-blue-50/70 dark:border-blue-700/70 dark:bg-blue-950/35'
                      : 'border-transparent hover:border-zinc-200/80 hover:bg-zinc-50 dark:hover:border-zinc-800 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      onSelectVersion(isSelected ? null : ver.id)
                    }
                    className="w-full px-3 py-2.5 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5 text-[12.5px]">
                        <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                          v{ver.versionNumber}
                        </span>
                        {isLatest && (
                          <>
                            <span
                              aria-hidden="true"
                              className="text-zinc-300 dark:text-zinc-600"
                            >
                              ·
                            </span>
                            <span className="text-[11.5px] font-medium text-blue-600 dark:text-blue-400">
                              Latest
                            </span>
                          </>
                        )}
                      </div>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
                        {wordCount} w
                      </span>
                    </div>

                    <div className="mt-0.5 text-[11.5px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {formatVersionTimestamp(ver.timestamp)}
                    </div>

                    {ver.summary && (
                      <div className="mt-1 truncate text-[11.5px] text-zinc-600 dark:text-zinc-300">
                        {ver.summary}
                      </div>
                    )}
                  </button>

                  {isSelected && (!isLatest || hasUnsavedChanges) && (
                    <div className="flex items-center justify-between gap-2 border-t border-blue-200/70 px-3 py-2 dark:border-blue-800/60">
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Previewing changes
                      </span>
                      <button
                        type="button"
                        onClick={() => onRestoreVersion(ver)}
                        className="inline-flex h-7 items-center gap-1.5 rounded-md bg-blue-600 px-2.5 text-[11.5px] font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore v{ver.versionNumber}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Helper footer */}
      <div className="border-t border-zinc-100 px-4 py-2.5 text-[11.5px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        Select any version above to inspect highlighted changes and restore.
      </div>
    </aside>
  );
}
