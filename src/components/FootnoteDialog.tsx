import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { formatUrlHostname, sanitizeExternalUrl } from '../lib/footnotes';
import type { FootnoteEntry, OrderedFootnote } from '../types';

export interface FootnoteDialogState {
  mode: 'create' | 'edit';
  editingEntry?: FootnoteEntry;
  anchorLabel?: string;
}

interface FootnoteDialogProps {
  dialog: FootnoteDialogState;
  existingFootnotes: OrderedFootnote[];
  onClose: () => void;
  onSaveNew: (data: { title?: string; text: string; url?: string }) => void;
  onReuseExisting: (id: string) => void;
  onSaveEdit: (id: string, data: { title?: string; text: string; url?: string }) => void;
  onDelete?: (id: string) => void;
}

export function FootnoteDialog({
  dialog,
  existingFootnotes,
  onClose,
  onSaveNew,
  onReuseExisting,
  onSaveEdit,
  onDelete,
}: FootnoteDialogProps) {
  const [title, setTitle] = useState(dialog.editingEntry?.title || '');
  const [text, setText] = useState(dialog.editingEntry?.text || '');
  const [url, setUrl] = useState(dialog.editingEntry?.url || '');
  const [urlError, setUrlError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmedText = text.trim();
    const trimmedTitle = title.trim();
    const trimmedUrl = url.trim();

    if (!trimmedText && !trimmedTitle) return;

    let cleanUrl: string | undefined;
    if (trimmedUrl) {
      cleanUrl = sanitizeExternalUrl(trimmedUrl);
      if (!cleanUrl) {
        setUrlError('Enter a valid http:// or https:// link.');
        return;
      }
    }
    setUrlError(null);

    const payload = {
      title: trimmedTitle || undefined,
      text: trimmedText || trimmedTitle,
      url: cleanUrl,
    };

    if (dialog.mode === 'edit' && dialog.editingEntry) {
      onSaveEdit(dialog.editingEntry.id, payload);
    } else {
      onSaveNew(payload);
    }
    onClose();
  };

  const canSubmit = text.trim().length > 0 || title.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={dialog.mode === 'edit' ? 'Edit footnote' : 'Insert footnote'}
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/25 p-4 backdrop-blur-[2px] dark:bg-black/55"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="recto-pop w-full max-w-[460px] rounded-xl border border-zinc-200 bg-white shadow-[0_20px_54px_-16px_rgba(0,0,0,0.22)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_24px_60px_-14px_rgba(0,0,0,0.75)]">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
          <div className="min-w-0">
            <h2 className="text-[14px] font-semibold text-zinc-900 dark:text-zinc-100">
              {dialog.mode === 'edit' ? 'Edit footnote' : 'Add footnote'}
            </h2>
            {dialog.anchorLabel && dialog.mode === 'create' && (
              <p className="mt-0.5 truncate text-[11.5px] text-zinc-400 dark:text-zinc-500">
                After “{dialog.anchorLabel}”
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 px-5 py-4">
          <div>
            <label
              htmlFor="fn-note"
              className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Note or excerpt
            </label>
            <textarea
              id="fn-note"
              autoFocus
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canSubmit) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Write a citation note, bibliographic detail, or quote…"
              className="w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 py-2 text-[13px] leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-950"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="fn-title"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Source title <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="fn-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Unicode Standard"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 text-[12.5px] text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-950"
              />
            </div>

            <div>
              <label
                htmlFor="fn-url"
                className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Source URL <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <input
                id="fn-url"
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (urlError) setUrlError(null);
                }}
                placeholder="https://example.org"
                className="h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50/70 px-3 font-mono text-[12px] text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-950"
              />
              {urlError && (
                <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                  {urlError}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            {dialog.mode === 'edit' && dialog.editingEntry && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(dialog.editingEntry!.id);
                  onClose();
                }}
                className="text-xs font-medium text-rose-600 transition-colors hover:text-rose-700 hover:underline dark:text-rose-400 dark:hover:text-rose-300"
              >
                Delete footnote
              </button>
            ) : (
              <span className="font-mono text-[11px] text-zinc-400 dark:text-zinc-500">
                ⌘↵ to save
              </span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-8 rounded-lg px-3 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!canSubmit}
                className="h-8 rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-40"
              >
                {dialog.mode === 'edit' ? 'Save changes' : 'Insert footnote'}
              </button>
            </div>
          </div>
        </form>

        {/* Reuse existing reference picker (just like encyclopedia multi-citation) */}
        {dialog.mode === 'create' && existingFootnotes.length > 0 && (
          <div className="border-t border-zinc-100 px-5 py-3.5 dark:border-zinc-800">
            <p className="mb-2 text-[11.5px] font-medium text-zinc-500 dark:text-zinc-400">
              Or cite an existing reference
            </p>
            <div className="max-h-[140px] space-y-1 overflow-y-auto pr-1">
              {existingFootnotes.map((fn) => {
                const host = formatUrlHostname(fn.entry.url);
                return (
                  <button
                    key={fn.entry.id}
                    type="button"
                    onClick={() => {
                      onReuseExisting(fn.entry.id);
                      onClose();
                    }}
                    className="flex w-full items-baseline gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-zinc-500 dark:text-zinc-400">
                      [{fn.number}]
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-zinc-800 dark:text-zinc-200">
                      {fn.entry.title || fn.entry.text}
                    </span>
                    {host && (
                      <span className="shrink-0 font-mono text-[10.5px] text-zinc-400">
                        {host}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
