import { ArrowUpRight, CornerLeftUp, Pencil, Plus, Quote, Trash2 } from 'lucide-react';
import { backlinkLetter, formatUrlHostname } from '../lib/footnotes';
import type { OrderedFootnote } from '../types';

interface ReferencesSectionProps {
  footnotes: OrderedFootnote[];
  readOnly?: boolean;
  onJumpToMarker: (refId: string) => void;
  onEdit: (id: string) => void;
  onCiteAgain: (id: string) => void;
  onDelete: (id: string) => void;
  onAddNew: () => void;
}

export function ReferencesSection({
  footnotes,
  readOnly = false,
  onJumpToMarker,
  onEdit,
  onCiteAgain,
  onDelete,
  onAddNew,
}: ReferencesSectionProps) {
  if (footnotes.length === 0) return null;

  const useTwoColumns = footnotes.length >= 4;

  return (
    <section
      aria-labelledby="references"
      className="relative z-10 mt-14 border-t border-zinc-200/90 pt-8 dark:border-zinc-800"
    >
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2
            id="references"
            className="scroll-mt-24 font-sans text-[1.125rem] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100"
          >
            References
          </h2>
          <span className="font-mono text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
            {footnotes.length}
          </span>
        </div>

        {!readOnly && (
          <button
            type="button"
            onClick={onAddNew}
            className="no-print inline-flex items-center gap-1 text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Add footnote
          </button>
        )}
      </div>

      <ol
        className={`grid gap-x-8 gap-y-4 ${
          useTwoColumns ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {footnotes.map(({ number, entry, refIds }) => {
          const hostname = formatUrlHostname(entry.url);

          return (
            <li
              key={entry.id}
              id={`fn-${number}`}
              className="group/fn scroll-mt-28 flex items-start gap-2.5 rounded-lg px-2 py-1.5 -mx-2 text-[12.5px] leading-[1.58] transition-colors hover:bg-zinc-50/90 dark:hover:bg-zinc-800/40"
            >
              {/* Tabular index number */}
              <span className="mt-[1px] w-5 shrink-0 text-right font-mono text-[11px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                {number}.
              </span>

              <div className="min-w-0 flex-1">
                {/* Source line + back-links */}
                <div className="text-zinc-700 dark:text-zinc-300">
                  {entry.title && (
                    <span className="mr-1 font-medium text-zinc-900 dark:text-zinc-100">
                      {entry.url ? (
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline items-center underline decoration-zinc-300 underline-offset-2 transition-colors hover:text-blue-600 hover:decoration-blue-500 dark:decoration-zinc-700 dark:hover:text-blue-400"
                        >
                          {entry.title}
                          <ArrowUpRight className="ml-0.5 inline h-3 w-3 align-text-top text-zinc-400" />
                        </a>
                      ) : (
                        entry.title
                      )}
                      {entry.text && entry.text !== entry.title ? '.' : ''}
                    </span>
                  )}

                  {entry.text && entry.text !== entry.title && (
                    <span>{entry.text}</span>
                  )}

                  {entry.url && !entry.title && (
                    <a
                      href={entry.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ml-1 inline-flex items-center gap-0.5 break-all font-mono text-[11px] text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {hostname || entry.url}
                      <ArrowUpRight className="h-3 w-3 shrink-0" />
                    </a>
                  )}
                </div>

                {/* Quiet unboxed metadata + back-reference jumps + hover edit controls */}
                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] text-zinc-400 dark:text-zinc-500">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {refIds.length === 1 ? (
                      <button
                        type="button"
                        onClick={() => onJumpToMarker(refIds[0])}
                        title="Back to citation in text"
                        className="no-print inline-flex items-center gap-0.5 text-zinc-400 transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        <CornerLeftUp className="h-3 w-3" />
                        <span>Back</span>
                      </button>
                    ) : refIds.length > 1 ? (
                      <span className="no-print inline-flex items-center gap-1">
                        <CornerLeftUp className="h-3 w-3" />
                        {refIds.map((refId, idx) => (
                          <button
                            key={refId}
                            type="button"
                            onClick={() => onJumpToMarker(refId)}
                            title={`Jump to citation ${number}${backlinkLetter(idx)}`}
                            className="font-mono font-medium italic text-zinc-500 transition-colors hover:text-blue-600 hover:underline dark:text-zinc-400 dark:hover:text-blue-400"
                          >
                            {backlinkLetter(idx)}
                          </button>
                        ))}
                      </span>
                    ) : null}

                    {hostname && entry.title && (
                      <>
                        <span aria-hidden="true" className="no-print">
                          ·
                        </span>
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[10.5px] transition-colors hover:text-zinc-700 dark:hover:text-zinc-300"
                        >
                          {hostname}
                        </a>
                      </>
                    )}
                  </div>

                  {!readOnly && (
                    <div className="no-print flex items-center gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover/fn:opacity-100">
                      <button
                        type="button"
                        onClick={() => onCiteAgain(entry.id)}
                        title="Insert another citation to this source at caret"
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                      >
                        <Quote className="h-2.5 w-2.5" />
                        Cite
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(entry.id)}
                        title="Edit footnote"
                        aria-label={`Edit footnote ${number}`}
                        className="flex h-5 w-5 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(entry.id)}
                        title="Delete footnote and all its inline markers"
                        aria-label={`Delete footnote ${number}`}
                        className="flex h-5 w-5 items-center justify-center rounded text-zinc-500 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:text-zinc-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
