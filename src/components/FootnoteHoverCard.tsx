import { ArrowDown, ArrowUpRight, Pencil, Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { formatUrlHostname } from '../lib/footnotes';
import type { OrderedFootnote } from '../types';

export interface HoveredFootnoteState {
  footnote: OrderedFootnote;
  anchorRect: DOMRect;
  markerEl: HTMLElement;
}

interface FootnoteHoverCardProps {
  hovered: HoveredFootnoteState;
  readOnly?: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onJumpToReference: (num: number) => void;
  onEdit: (id: string) => void;
  onRemoveMarker: (markerEl: HTMLElement) => void;
}

export function FootnoteHoverCard({
  hovered,
  readOnly = false,
  onMouseEnter,
  onMouseLeave,
  onJumpToReference,
  onEdit,
  onRemoveMarker,
}: FootnoteHoverCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({
    left: hovered.anchorRect.left,
    top: hovered.anchorRect.top - 12,
  });

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const cardRect = el.getBoundingClientRect();
    const { anchorRect } = hovered;
    const pad = 12;
    const gap = 8;

    let left = anchorRect.left + anchorRect.width / 2 - cardRect.width / 2;
    left = Math.max(pad, Math.min(left, window.innerWidth - cardRect.width - pad));

    // Prefer placing above the superscript; flip below if near the top header
    let top = anchorRect.top - cardRect.height - gap;
    if (top < 64) {
      top = Math.min(
        window.innerHeight - cardRect.height - pad,
        anchorRect.bottom + gap
      );
    }

    setCoords({ left, top });
  }, [hovered]);

  const { number, entry } = hovered.footnote;
  const hostname = formatUrlHostname(entry.url);

  return (
    <div
      ref={cardRef}
      role="tooltip"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ left: coords.left, top: coords.top }}
      className="no-print recto-pop fixed z-50 w-[328px] max-w-[calc(100vw-24px)] rounded-xl border border-zinc-200 bg-white/98 p-3.5 shadow-[0_16px_42px_-12px_rgba(0,0,0,0.18)] backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/98 dark:shadow-[0_20px_48px_-12px_rgba(0,0,0,0.72)]"
    >
      {/* Top quiet meta line + utility icons */}
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
          <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
            [{number}]
          </span>
          {hostname && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate font-mono text-[10.5px]">{hostname}</span>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => onJumpToReference(number)}
            title="Jump to reference"
            aria-label="Jump to reference"
            className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ArrowDown className="h-3 w-3" />
          </button>
          {!readOnly && (
            <>
              <button
                type="button"
                onClick={() => onEdit(entry.id)}
                title="Edit footnote"
                aria-label="Edit footnote"
                className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onRemoveMarker(hovered.markerEl)}
                title="Remove this citation marker"
                aria-label="Remove this citation marker"
                className="flex h-6 w-6 items-center justify-center rounded text-zinc-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Optional source title */}
      {entry.title && (
        <div className="mb-1 text-[12.5px] font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
          {entry.url ? (
            <a
              href={entry.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-start gap-1 text-zinc-900 transition-colors hover:text-blue-600 dark:text-zinc-100 dark:hover:text-blue-400"
            >
              <span>{entry.title}</span>
              <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400 transition-colors group-hover:text-blue-600 dark:group-hover:text-blue-400" />
            </a>
          ) : (
            entry.title
          )}
        </div>
      )}

      {/* Citation note / excerpt */}
      <p className="text-[12px] leading-[1.55] text-zinc-600 dark:text-zinc-300">
        {entry.text}
      </p>

      {/* If URL exists without a title, render a quiet direct link */}
      {entry.url && !entry.title && (
        <a
          href={entry.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1.5 inline-flex max-w-full items-center gap-1 truncate font-mono text-[11px] text-blue-600 hover:underline dark:text-blue-400"
        >
          <span className="truncate">{entry.url}</span>
          <ArrowUpRight className="h-3 w-3 shrink-0" />
        </a>
      )}
    </div>
  );
}
