import { Globe, Paintbrush, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  DocumentEncodingEntry,
  DocumentStyleEntry,
  LanguageGroupId,
  StyleSignature,
} from '../types';

interface DocumentInspectorProps {
  open: boolean;
  initialTab?: 'encodings' | 'styles';
  encodings: DocumentEncodingEntry[];
  styles: DocumentStyleEntry[];
  activeKey: string | null;
  onClose: () => void;
  onSelectEncoding: (group: LanguageGroupId, label: string, detail: string) => void;
  onSelectStyle: (sig: StyleSignature, label: string) => void;
}

export function DocumentInspector({
  open,
  initialTab = 'encodings',
  encodings,
  styles,
  activeKey,
  onClose,
  onSelectEncoding,
  onSelectStyle,
}: DocumentInspectorProps) {
  const [tab, setTab] = useState<'encodings' | 'styles'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <aside
      aria-label="Document styles and language encodings"
      className="no-print recto-pop fixed bottom-12 right-5 top-20 z-30 flex w-[320px] max-w-[calc(100vw-32px)] flex-col rounded-xl border border-zinc-200 bg-white shadow-[0_18px_48px_-16px_rgba(0,0,0,0.18)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_18px_48px_-14px_rgba(0,0,0,0.72)]"
    >
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
        <div className="flex items-center gap-1 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
          <button
            type="button"
            onClick={() => setTab('encodings')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              tab === 'encodings'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
            }`}
          >
            <Globe className="h-3 w-3" />
            Encodings
            <span className="font-mono text-[10px] tabular-nums text-zinc-400">
              {encodings.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setTab('styles')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
              tab === 'styles'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
            }`}
          >
            <Paintbrush className="h-3 w-3" />
            Styles
            <span className="font-mono text-[10px] tabular-nums text-zinc-400">
              {styles.length}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="flex h-7 w-7 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <p className="border-b border-zinc-100 px-4 py-2 text-[11.5px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
        Click any group to select all matching runs in the sheet.
      </p>

      <div className="flex-1 overflow-y-auto p-2">
        {tab === 'encodings' ? (
          encodings.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-zinc-400">
              No text detected yet.
            </p>
          ) : (
            <div className="space-y-0.5">
              {encodings.map((entry) => {
                const isActive = activeKey === `enc:${entry.languageGroup}`;
                return (
                  <button
                    key={entry.languageGroup}
                    type="button"
                    onClick={() =>
                      onSelectEncoding(entry.languageGroup, entry.label, entry.encodingHint)
                    }
                    className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                      isActive
                        ? 'bg-teal-50 text-teal-900 dark:bg-teal-950/50 dark:text-teal-100'
                        : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                        {entry.label}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                        {entry.count} {entry.count === 1 ? 'run' : 'runs'}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="truncate">{entry.encodingHint}</span>
                      <span className="shrink-0 font-mono tabular-nums">
                        {entry.charCount} ch
                      </span>
                    </div>
                    <div
                      dir={entry.isRtl ? 'rtl' : 'auto'}
                      className="mt-1.5 truncate text-xs text-zinc-600 dark:text-zinc-300"
                    >
                      {entry.sample}
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : styles.length === 0 ? (
          <p className="px-3 py-8 text-center text-xs text-zinc-400">
            No styled text detected yet.
          </p>
        ) : (
          <div className="space-y-0.5">
            {styles.map((entry) => {
              const isActive = activeKey === `style:${entry.signature.key}`;
              return (
                <button
                  key={entry.signature.key}
                  type="button"
                  onClick={() => onSelectStyle(entry.signature, entry.label)}
                  className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${
                    isActive
                      ? 'bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-100'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-[3px] border border-zinc-300 dark:border-zinc-600"
                        style={{
                          backgroundColor:
                            entry.signature.backgroundColor || entry.signature.color,
                        }}
                      />
                      <span className="truncate text-[12.5px] font-medium text-zinc-900 dark:text-zinc-100">
                        {entry.label}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {entry.count}
                    </span>
                  </div>
                  <div
                    className="mt-1.5 truncate text-xs text-zinc-600 dark:text-zinc-300"
                    style={{
                      fontWeight: entry.signature.bold ? 600 : 400,
                      fontStyle: entry.signature.italic ? 'italic' : 'normal',
                      textDecoration: [
                        entry.signature.underline ? 'underline' : '',
                        entry.signature.strikethrough ? 'line-through' : '',
                      ]
                        .filter(Boolean)
                        .join(' '),
                      fontFamily: entry.signature.code ? 'var(--font-mono)' : undefined,
                    }}
                  >
                    {entry.sample}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
