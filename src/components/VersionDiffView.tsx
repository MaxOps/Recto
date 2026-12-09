import { ArrowLeft, RotateCcw } from 'lucide-react';
import { useMemo } from 'react';
import {
  computeDocumentDiff,
  formatVersionTimestamp,
  type DiffSegment,
  type DocumentSnapshot,
} from '../lib/versionHistory';
import type { DocumentVersion, SheetFont } from '../types';

export type VersionCompareMode = 'version' | 'current';

interface VersionDiffViewProps {
  selectedVersion: DocumentVersion;
  previousVersion: DocumentVersion | null;
  currentSnapshot: DocumentSnapshot;
  isLatestSelected: boolean;
  hasUnsavedChanges: boolean;
  compareMode: VersionCompareMode;
  sheetFont: SheetFont;
  isReadSurface: boolean;
  onCompareModeChange: (mode: VersionCompareMode) => void;
  onRestore: (version: DocumentVersion) => void;
  onExitPreview: () => void;
}

function renderDiffSegments(segments: DiffSegment[]) {
  return segments.map((seg, idx) => {
    if (seg.kind === 'add') {
      return (
        <ins
          key={idx}
          className="rounded-[2px] bg-emerald-500/18 px-0.5 text-emerald-950 underline decoration-emerald-600/60 decoration-1 underline-offset-2 dark:bg-emerald-500/24 dark:text-emerald-100 dark:decoration-emerald-400/70"
        >
          {seg.text}
        </ins>
      );
    }
    if (seg.kind === 'del') {
      return (
        <del
          key={idx}
          className="rounded-[2px] bg-rose-500/18 px-0.5 text-rose-900 line-through decoration-rose-600/80 dark:bg-rose-500/24 dark:text-rose-200 dark:decoration-rose-400/80"
        >
          {seg.text}
        </del>
      );
    }
    return <span key={idx}>{seg.text}</span>;
  });
}

export function VersionDiffView({
  selectedVersion,
  previousVersion,
  currentSnapshot,
  isLatestSelected,
  hasUnsavedChanges,
  compareMode,
  sheetFont,
  isReadSurface,
  onCompareModeChange,
  onRestore,
  onExitPreview,
}: VersionDiffViewProps) {
  const canCompareCurrent = !isLatestSelected || hasUnsavedChanges;

  const effectiveMode: VersionCompareMode =
    compareMode === 'current' && canCompareCurrent ? 'current' : 'version';

  const diff = useMemo(() => {
    const selectedSnap: DocumentSnapshot = {
      title: selectedVersion.title,
      html: selectedVersion.html,
      footnotes: selectedVersion.footnotes,
    };

    if (effectiveMode === 'version') {
      if (previousVersion) {
        return computeDocumentDiff(
          {
            title: previousVersion.title,
            html: previousVersion.html,
            footnotes: previousVersion.footnotes,
          },
          selectedSnap
        );
      }
      // Initial version v1: display its exact snapshot cleanly
      return computeDocumentDiff(selectedSnap, selectedSnap);
    }

    // 'current': compare selectedVersion -> current document
    return computeDocumentDiff(selectedSnap, currentSnapshot);
  }, [effectiveMode, previousVersion, selectedVersion, currentSnapshot]);

  const compareLabel =
    effectiveMode === 'version'
      ? previousVersion
        ? `v${selectedVersion.versionNumber} (changes from v${previousVersion.versionNumber})`
        : `Viewing v${selectedVersion.versionNumber}`
      : `v${selectedVersion.versionNumber} → Current`;

  const showDeltaCounts = effectiveMode === 'current' || Boolean(previousVersion);
  const canRestore = !isLatestSelected || hasUnsavedChanges;

  const fontClass =
    sheetFont === 'serif'
      ? 'font-sheet-serif'
      : sheetFont === 'sans'
      ? 'font-sheet-sans'
      : 'font-sheet-mono';

  return (
    <div className="min-w-0">
      {/* Diff Header Bar */}
      <div
        data-version-diff-controls="true"
        className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
          <button
            type="button"
            onClick={onExitPreview}
            className="inline-flex items-center gap-1 font-medium text-zinc-600 transition-colors hover:text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-300 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
            ·
          </span>
          <span className="font-medium text-zinc-900 dark:text-zinc-100">
            {compareLabel}
          </span>
          <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
            ·
          </span>
          <span className="tabular-nums text-zinc-500 dark:text-zinc-400">
            {formatVersionTimestamp(selectedVersion.timestamp)}
          </span>
          {showDeltaCounts && (
            <>
              <span aria-hidden="true" className="text-zinc-300 dark:text-zinc-700">
                ·
              </span>
              <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                +{diff.addedWords} added
              </span>
              <span className="font-mono tabular-nums text-rose-700 dark:text-rose-400">
                -{diff.removedWords} removed
              </span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {canCompareCurrent && (
            <div className="flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => onCompareModeChange('version')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  effectiveMode === 'version'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                v{selectedVersion.versionNumber}
              </button>
              <button
                type="button"
                onClick={() => onCompareModeChange('current')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  effectiveMode === 'current'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                Current
              </button>
            </div>
          )}

          {canRestore && (
            <button
              type="button"
              onClick={() => onRestore(selectedVersion)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore v{selectedVersion.versionNumber}
            </button>
          )}
        </div>
      </div>

      {/* Diff Document Sheet */}
      <article
        aria-label={`Highlighted changes for version ${selectedVersion.versionNumber}`}
        className={
          isReadSurface
            ? 'relative mx-auto min-h-[68vh] max-w-[840px] bg-white px-7 py-6 sm:px-14 sm:py-8 dark:bg-[#111113]'
            : 'relative mx-auto min-h-[68vh] max-w-[840px] rounded-xl border border-zinc-200/90 bg-white px-7 py-10 sm:px-14 sm:py-14 dark:border-zinc-800 dark:bg-[#18181B]'
        }
      >
        {/* Title diff */}
        <h1 className="mb-7 w-full border-b border-zinc-100 pb-5 font-sans text-[clamp(1.65rem,3vw,2.25rem)] font-bold leading-tight tracking-[-0.03em] text-zinc-900 dark:border-zinc-800/80 dark:text-zinc-100">
          {renderDiffSegments(diff.titleSegments)}
        </h1>

        {/* Body diff blocks */}
        <div className={`recto-editor text-zinc-800 dark:text-zinc-200 ${fontClass}`}>
          {diff.blocks.length === 0 ? (
            <p className="text-sm text-zinc-400 dark:text-zinc-500">
              Empty document in this comparison.
            </p>
          ) : (
            diff.blocks.map((blk) => {
              const blockTint =
                blk.status === 'added'
                  ? 'rounded-md bg-emerald-500/8 px-2.5 py-1.5'
                  : blk.status === 'removed'
                  ? 'rounded-md bg-rose-500/8 px-2.5 py-1.5'
                  : '';

              const content = renderDiffSegments(blk.segments);

              if (blk.tag === 'h1') {
                return (
                  <h1 key={blk.id} className={blockTint}>
                    {content}
                  </h1>
                );
              }
              if (blk.tag === 'h2') {
                return (
                  <h2 key={blk.id} className={blockTint}>
                    {content}
                  </h2>
                );
              }
              if (blk.tag === 'h3' || blk.tag === 'h4') {
                return (
                  <h3 key={blk.id} className={blockTint}>
                    {content}
                  </h3>
                );
              }
              if (blk.tag === 'blockquote') {
                return (
                  <blockquote key={blk.id} className={blockTint}>
                    {content}
                  </blockquote>
                );
              }
              if (blk.tag === 'pre') {
                return (
                  <pre key={blk.id} className={blockTint}>
                    <code>{content}</code>
                  </pre>
                );
              }
              if (blk.tag === 'li') {
                return (
                  <ul key={blk.id} className={blockTint}>
                    <li>{content}</li>
                  </ul>
                );
              }
              if (blk.tag === 'hr') {
                return <hr key={blk.id} />;
              }
              return (
                <p key={blk.id} className={blockTint}>
                  {content}
                </p>
              );
            })
          )}
        </div>

        {/* Footnote dictionary diff summary if applicable */}
        {diff.footnotesChanged && (
          <section className="mt-10 border-t border-zinc-200/80 pt-6 dark:border-zinc-800">
            <h2 className="mb-3 font-sans text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Footnote changes
            </h2>
            <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-300">
              {diff.footnoteDiffs.map((fn) => (
                <li key={fn.id} className="flex items-center gap-2">
                  <span
                    className={`font-mono font-semibold ${
                      fn.status === 'added'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : fn.status === 'removed'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-blue-700 dark:text-blue-400'
                    }`}
                  >
                    {fn.status === 'added'
                      ? '+ Added'
                      : fn.status === 'removed'
                      ? '- Removed'
                      : '~ Edited'}
                  </span>
                  <span className="truncate">{fn.label}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
    </div>
  );
}
