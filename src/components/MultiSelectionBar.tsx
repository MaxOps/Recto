import {
  Bold,
  Check,
  ChevronDown,
  ChevronUp,
  Code,
  Copy,
  Eraser,
  Highlighter,
  Italic,
  Palette,
  Replace,
  Strikethrough,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { ActiveMultiSelection } from '../types';
import type { BatchFormatAction } from '../lib/batchEdit';

const TEXT_SWATCHES = [
  { label: 'Default', value: null, hex: '#18181b' },
  { label: 'Cobalt', value: '#1d4ed8', hex: '#1d4ed8' },
  { label: 'Teal', value: '#0f766e', hex: '#0f766e' },
  { label: 'Crimson', value: '#be123c', hex: '#be123c' },
  { label: 'Amber', value: '#b45309', hex: '#b45309' },
  { label: 'Muted', value: '#71717a', hex: '#71717a' },
];

const HIGHLIGHT_SWATCHES = [
  { label: 'None', value: null, hex: 'transparent' },
  { label: 'Butter', value: '#fef08a', hex: '#fef08a' },
  { label: 'Mint', value: '#bbf7d0', hex: '#bbf7d0' },
  { label: 'Sky', value: '#bae6fd', hex: '#bae6fd' },
  { label: 'Blush', value: '#fecdd3', hex: '#fecdd3' },
  { label: 'Stone', value: '#e4e4e7', hex: '#e4e4e7' },
];

interface MultiSelectionBarProps {
  selection: ActiveMultiSelection;
  readOnly?: boolean;
  onAction: (action: BatchFormatAction) => void;
  onCopyAll: () => void;
  onNavigate: (delta: number) => void;
  onClear: () => void;
}

export function MultiSelectionBar({
  selection,
  readOnly = false,
  onAction,
  onCopyAll,
  onNavigate,
  onClear,
}: MultiSelectionBarProps) {
  const [showReplace, setShowReplace] = useState(false);
  const [replaceValue, setReplaceValue] = useState('');
  const [openPicker, setOpenPicker] = useState<'color' | 'highlight' | null>(null);
  const [copied, setCopied] = useState(false);

  const count = selection.spans.length;
  const accentText =
    selection.kind === 'encoding'
      ? 'text-teal-700 dark:text-teal-400'
      : 'text-blue-600 dark:text-blue-400';

  const handleCopy = () => {
    onCopyAll();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  const handleReplaceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAction({ type: 'replace', value: replaceValue });
    setShowReplace(false);
    setReplaceValue('');
  };

  return (
    <div
      role="region"
      aria-label="Multi-selection batch actions"
      onMouseDown={(e) => {
        // Keep focus off editor unless clicking inside the replace input
        if ((e.target as HTMLElement).tagName !== 'INPUT') {
          e.preventDefault();
        }
      }}
      className="no-print recto-bar-up fixed bottom-5 left-1/2 z-40 max-w-[calc(100vw-24px)] rounded-xl border border-zinc-200 bg-white/95 px-2.5 py-2 shadow-[0_14px_40px_-14px_rgba(0,0,0,0.2)] backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95 dark:shadow-[0_18px_44px_-12px_rgba(0,0,0,0.7)]"
    >
      <div className="flex flex-wrap items-center gap-1 sm:flex-nowrap">
        {/* Match counter & label */}
        <div className="flex items-center gap-1.5 pr-2 text-xs">
          <span className={`font-mono font-semibold tabular-nums whitespace-nowrap ${accentText}`}>
            {selection.focusedIndex + 1}/{count}
          </span>
          <span className="max-w-[140px] truncate font-medium text-zinc-700 dark:text-zinc-200" title={`${selection.label} — ${selection.detail}`}>
            {selection.label}
          </span>
        </div>

        {/* Prev / Next */}
        <div className="flex items-center border-l border-zinc-200 pl-1 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => onNavigate(-1)}
            title="Previous match"
            aria-label="Previous match"
            className="flex h-8 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ChevronUp className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate(1)}
            title="Next match"
            aria-label="Next match"
            className="flex h-8 w-7 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Inline batch formatting */}
        {!readOnly && (
        <div className="flex items-center gap-0.5 border-l border-zinc-200 pl-1.5 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => onAction({ type: 'bold' })}
            title="Toggle bold on all matches"
            aria-label="Toggle bold on all matches"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Bold className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAction({ type: 'italic' })}
            title="Toggle italic on all matches"
            aria-label="Toggle italic on all matches"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Italic className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAction({ type: 'underline' })}
            title="Toggle underline on all matches"
            aria-label="Toggle underline on all matches"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Underline className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAction({ type: 'strikethrough' })}
            title="Toggle strikethrough on all matches"
            aria-label="Toggle strikethrough on all matches"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Strikethrough className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onAction({ type: 'code' })}
            title="Toggle inline code on all matches"
            aria-label="Toggle inline code on all matches"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Code className="h-3.5 w-3.5" />
          </button>

          {/* Text color picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenPicker((p) => (p === 'color' ? null : 'color'))}
              title="Text color for all matches"
              aria-label="Text color for all matches"
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Palette className="h-3.5 w-3.5" />
            </button>
            {openPicker === 'color' && (
              <div className="recto-pop absolute bottom-full left-1/2 mb-2 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
                {TEXT_SWATCHES.map((sw) => (
                  <button
                    key={sw.label}
                    type="button"
                    title={sw.label}
                    aria-label={`Color ${sw.label}`}
                    onClick={() => {
                      onAction({ type: 'color', value: sw.value });
                      setOpenPicker(null);
                    }}
                    className="h-5 w-5 rounded-full border border-zinc-300 transition-transform hover:scale-110 dark:border-zinc-600"
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Highlight picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenPicker((p) => (p === 'highlight' ? null : 'highlight'))
              }
              title="Highlight color for all matches"
              aria-label="Highlight color for all matches"
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Highlighter className="h-3.5 w-3.5" />
            </button>
            {openPicker === 'highlight' && (
              <div className="recto-pop absolute bottom-full left-1/2 mb-2 flex -translate-x-1/2 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white p-1.5 shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
                {HIGHLIGHT_SWATCHES.map((sw) => (
                  <button
                    key={sw.label}
                    type="button"
                    title={sw.label}
                    aria-label={`Highlight ${sw.label}`}
                    onClick={() => {
                      onAction({ type: 'highlight', value: sw.value });
                      setOpenPicker(null);
                    }}
                    className="relative h-5 w-5 rounded-full border border-zinc-300 transition-transform hover:scale-110 dark:border-zinc-600"
                    style={{
                      backgroundColor: sw.value ? sw.hex : '#ffffff',
                    }}
                  >
                    {!sw.value && (
                      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-zinc-500">
                        /
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => onAction({ type: 'clear-style' })}
            title="Clear formatting on all matches"
            aria-label="Clear formatting on all matches"
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Eraser className="h-3.5 w-3.5" />
          </button>
        </div>
        )}

        {/* Copy / Replace / Delete */}
        <div className="flex items-center gap-0.5 border-l border-zinc-200 pl-1.5 dark:border-zinc-800">
          {!readOnly && (
            <button
              type="button"
              onClick={() => setShowReplace((v) => !v)}
              title="Replace all matched text"
              className={`flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                showReplace
                  ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
              }`}
            >
              <Replace className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Replace</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            title="Copy all matched text"
            className="flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-zinc-700 whitespace-nowrap shrink-0 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">{copied ? 'Copied' : 'Copy'}</span>
          </button>
          {!readOnly && (
            <button
              type="button"
              onClick={() => onAction({ type: 'delete' })}
              title="Delete all matched text"
              aria-label="Delete all matched text"
              className="flex h-8 w-8 items-center justify-center rounded-md text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Dismiss */}
        <button
          type="button"
          onClick={onClear}
          title="Clear multi-selection (Esc)"
          aria-label="Clear multi-selection"
          className="ml-0.5 flex h-8 w-8 items-center justify-center rounded-md border-l border-zinc-200 pl-1 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Inline replace bar */}
      {!readOnly && showReplace && (
        <form
          onSubmit={handleReplaceSubmit}
          className="mt-2 flex items-center gap-2 border-t border-zinc-100 pt-2 dark:border-zinc-800"
        >
          <input
            type="text"
            autoFocus
            value={replaceValue}
            onChange={(e) => setReplaceValue(e.target.value)}
            placeholder={`Replace all ${count} matches with…`}
            className="h-8 flex-1 rounded-md border border-zinc-200 bg-zinc-50 px-2.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500"
          />
          <button
            type="submit"
            className="h-8 rounded-md bg-blue-600 px-3 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700"
          >
            Replace all
          </button>
          <button
            type="button"
            onClick={() => setShowReplace(false)}
            className="h-8 rounded-md px-2 text-xs text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
        </form>
      )}
    </div>
  );
}
