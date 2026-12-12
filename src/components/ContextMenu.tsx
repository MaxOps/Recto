import {
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eraser,
  Globe,
  Highlighter,
  Italic,
  Paintbrush,
  Scissors,
  Superscript,
  Trash2,
  Bold,
  X,
  Languages,
} from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type {
  ActiveMultiSelection,
  EncodingInfo,
  EncodingMatchMode,
  EncodingOptionSummary,
  StyleMatchMode,
  StyleOptionSummary,
  StyleSignature,
} from '../types';
import type { BatchFormatAction } from '../lib/batchEdit';
import { containsTibetan } from '../lib/ewts';

export interface ContextMenuState {
  x: number;
  y: number;
  selectedText: string;
  hasTextTarget: boolean;
  styleSignature: StyleSignature | null;
  stylePrimary: StyleOptionSummary | null;
  styleSecondary: StyleOptionSummary[];
  encodingInfo: EncodingInfo | null;
  encodingPrimary: EncodingOptionSummary | null;
  encodingSecondary: EncodingOptionSummary[];
}

interface ContextMenuProps {
  menu: ContextMenuState;
  multiSelection: ActiveMultiSelection | null;
  readOnly?: boolean;
  onClose: () => void;
  onSelectByStyle: (sig: StyleSignature, mode: StyleMatchMode, label: string, detail: string) => void;
  onSelectByEncoding: (
    info: EncodingInfo,
    mode: EncodingMatchMode,
    label: string,
    detail: string
  ) => void;
  onBatchAction: (action: BatchFormatAction) => void;
  onCopyMulti: () => void;
  onClearMulti: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onClearSelectionFormatting: () => void;
  onAddFootnote: () => void;
  onConvertToWylie: () => void;
}

export function ContextMenu({
  menu,
  multiSelection,
  readOnly = false,
  onClose,
  onSelectByStyle,
  onSelectByEncoding,
  onBatchAction,
  onCopyMulti,
  onClearMulti,
  onCopy,
  onCut,
  onPaste,
  onClearSelectionFormatting,
  onAddFootnote,
  onConvertToWylie,
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: menu.x, top: menu.y });
  const [openSubmenu, setOpenSubmenu] = useState<'style' | 'encoding' | null>(null);
  const [submenuSide, setSubmenuSide] = useState<'right' | 'left'>('right');

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 12;
    let left = menu.x;
    let top = menu.y;

    if (left + rect.width + pad > window.innerWidth) {
      left = Math.max(pad, window.innerWidth - rect.width - pad);
    }
    if (top + rect.height + pad > window.innerHeight) {
      top = Math.max(pad, window.innerHeight - rect.height - pad);
    }

    setPos({ left, top });
    setSubmenuSide(left + rect.width + 276 > window.innerWidth ? 'left' : 'right');
  }, [menu.x, menu.y, multiSelection]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const handleDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleScroll = () => onClose();

    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handleDown);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handleDown);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [onClose]);

  const previewSnippet =
    menu.selectedText.trim().length > 26
      ? `${menu.selectedText.trim().slice(0, 26)}…`
      : menu.selectedText.trim();

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Text actions"
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: pos.left, top: pos.top }}
      className="recto-pop fixed z-50 w-[296px] rounded-xl border border-zinc-200 bg-white p-1.5 shadow-[0_14px_38px_-12px_rgba(0,0,0,0.16)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.65)]"
    >
      {/* Active multi-selection batch controls */}
      {multiSelection && multiSelection.spans.length > 0 && (
        <>
          <div className="flex items-center justify-between px-2.5 py-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
            <span className="truncate">
              <span className="tabular-nums text-blue-600 dark:text-blue-400">
                {multiSelection.spans.length}
              </span>{' '}
              selected · {multiSelection.label}
            </span>
          </div>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onCopyMulti();
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <span className="flex-1 truncate">Copy all matched text</span>
          </button>
          {!readOnly && (
            <>
              <div className="grid grid-cols-3 gap-1 px-1.5 py-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onBatchAction({ type: 'bold' });
                    onClose();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Bold className="h-3.5 w-3.5" />
                  Bold
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onBatchAction({ type: 'italic' });
                    onClose();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Italic className="h-3.5 w-3.5" />
                  Italic
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onBatchAction({ type: 'highlight', value: '#fef08a' });
                    onClose();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-zinc-200 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Highlighter className="h-3.5 w-3.5" />
                  Mark
                </button>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onBatchAction({ type: 'clear-style' });
                  onClose();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <Eraser className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                <span className="flex-1 truncate">Clear formatting on matches</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onBatchAction({ type: 'delete' });
                  onClose();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-rose-600 transition-colors hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
              >
                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                <span className="flex-1 truncate">Delete all matched text</span>
              </button>
            </>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClearMulti();
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <X className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <span className="flex-1 truncate">Clear multi-selection</span>
            <span className="font-mono text-[11px] text-zinc-400">Esc</span>
          </button>
          <div className="my-1.5 h-px bg-zinc-100 dark:bg-zinc-800" />
        </>
      )}

      {/* Primary Select Matching Actions */}
      {menu.hasTextTarget && (menu.stylePrimary || menu.encodingPrimary) && (
        <>
          {previewSnippet && (
            <div className="px-2.5 py-1 text-[11px] text-zinc-400 dark:text-zinc-500">
              <span className="truncate block">“{previewSnippet}”</span>
            </div>
          )}

          {/* Match by Style */}
          {menu.stylePrimary && menu.styleSignature && (
            <div className="relative">
              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => setOpenSubmenu(null)}
                onClick={() => {
                  onSelectByStyle(
                    menu.styleSignature!,
                    'exact',
                    menu.stylePrimary!.detail,
                    'Matching computed style'
                  );
                  onClose();
                }}
                className="group flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-blue-50 dark:hover:bg-blue-950/50"
              >
                <Paintbrush className="mt-0.5 h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-zinc-900 group-hover:text-blue-700 dark:text-zinc-100 dark:group-hover:text-blue-300">
                      Select all matching style
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500 group-hover:text-blue-600 dark:text-zinc-400 dark:group-hover:text-blue-300">
                      {menu.stylePrimary.count}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border border-zinc-300 dark:border-zinc-600"
                      style={{
                        backgroundColor:
                          menu.styleSignature.backgroundColor || menu.styleSignature.color,
                      }}
                    />
                    <span className="truncate">{menu.stylePrimary.detail}</span>
                  </div>
                </div>
              </button>

              {menu.styleSecondary.length > 0 && (
                <div
                  className="relative"
                  onMouseEnter={() => setOpenSubmenu('style')}
                  onMouseLeave={() => setOpenSubmenu((cur) => (cur === 'style' ? null : cur))}
                >
                  <button
                    type="button"
                    role="menuitem"
                    aria-haspopup="menu"
                    aria-expanded={openSubmenu === 'style'}
                    onClick={() =>
                      setOpenSubmenu((cur) => (cur === 'style' ? null : 'style'))
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 pl-9 text-left text-[12px] text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <span>More style matches</span>
                    <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
                  </button>

                  {openSubmenu === 'style' && (
                    <div
                      role="menu"
                      className={`recto-pop absolute top-0 z-50 w-[264px] rounded-xl border border-zinc-200 bg-white p-1.5 shadow-[0_14px_38px_-12px_rgba(0,0,0,0.16)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.65)] ${
                        submenuSide === 'right' ? 'left-full ml-1' : 'right-full mr-1'
                      }`}
                    >
                      {menu.styleSecondary.map((opt) => (
                        <button
                          key={opt.mode}
                          type="button"
                          role="menuitem"
                          disabled={opt.count === 0}
                          onClick={() => {
                            onSelectByStyle(
                              menu.styleSignature!,
                              opt.mode,
                              opt.label,
                              opt.detail
                            );
                            onClose();
                          }}
                          className="flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:hover:bg-zinc-800"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12.5px] font-medium text-zinc-800 dark:text-zinc-100">
                              {opt.label}
                            </div>
                            <div className="flex items-center gap-1.5 truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                              {(opt.mode === 'color' || opt.mode === 'highlight') && (
                                <span
                                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px] border border-zinc-300 dark:border-zinc-600"
                                  style={{ backgroundColor: opt.detail }}
                                />
                              )}
                              <span className="truncate">{opt.detail}</span>
                            </div>
                          </div>
                          <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                            {opt.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Match by Language Encoding */}
          {menu.encodingPrimary && menu.encodingInfo && (
            <div className="relative mt-0.5">
              <button
                type="button"
                role="menuitem"
                onMouseEnter={() => setOpenSubmenu(null)}
                onClick={() => {
                  onSelectByEncoding(
                    menu.encodingInfo!,
                    'language',
                    menu.encodingPrimary!.label,
                    menu.encodingPrimary!.detail
                  );
                  onClose();
                }}
                className="group flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-teal-50 dark:hover:bg-teal-950/40"
              >
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-zinc-900 group-hover:text-teal-800 dark:text-zinc-100 dark:group-hover:text-teal-300">
                      Select all same encoding
                    </span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-zinc-500 group-hover:text-teal-700 dark:text-zinc-400 dark:group-hover:text-teal-300">
                      {menu.encodingPrimary.count}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[11.5px] text-zinc-500 dark:text-zinc-400">
                    {menu.encodingPrimary.label} · {menu.encodingPrimary.detail}
                  </div>
                </div>
              </button>

              {menu.encodingSecondary.length > 0 && (
                <div
                  className="relative"
                  onMouseEnter={() => setOpenSubmenu('encoding')}
                  onMouseLeave={() =>
                    setOpenSubmenu((cur) => (cur === 'encoding' ? null : cur))
                  }
                >
                  <button
                    type="button"
                    role="menuitem"
                    aria-haspopup="menu"
                    aria-expanded={openSubmenu === 'encoding'}
                    onClick={() =>
                      setOpenSubmenu((cur) => (cur === 'encoding' ? null : 'encoding'))
                    }
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 pl-9 text-left text-[12px] text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  >
                    <span>More encoding matches</span>
                    <ChevronRight className="h-3.5 w-3.5 text-zinc-400" />
                  </button>

                  {openSubmenu === 'encoding' && (
                    <div
                      role="menu"
                      className={`recto-pop absolute top-0 z-50 w-[268px] rounded-xl border border-zinc-200 bg-white p-1.5 shadow-[0_14px_38px_-12px_rgba(0,0,0,0.16)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_18px_42px_-12px_rgba(0,0,0,0.65)] ${
                        submenuSide === 'right' ? 'left-full ml-1' : 'right-full mr-1'
                      }`}
                    >
                      {menu.encodingSecondary.map((opt) => (
                        <button
                          key={opt.mode}
                          type="button"
                          role="menuitem"
                          disabled={opt.count === 0}
                          onClick={() => {
                            onSelectByEncoding(
                              menu.encodingInfo!,
                              opt.mode,
                              opt.label,
                              opt.detail
                            );
                            onClose();
                          }}
                          className="flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:hover:bg-zinc-800"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[12.5px] font-medium text-zinc-800 dark:text-zinc-100">
                              {opt.label}
                            </div>
                            <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                              {opt.detail}
                            </div>
                          </div>
                          <span className="mt-0.5 shrink-0 font-mono text-[11px] tabular-nums text-zinc-400">
                            {opt.count}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="my-1.5 h-px bg-zinc-100 dark:bg-zinc-800" />
        </>
      )}

      {/* Standard Clipboard & Formatting Actions */}
      <button
        type="button"
        role="menuitem"
        disabled={!menu.selectedText}
        onClick={() => {
          onCopy();
          onClose();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:text-zinc-100 dark:hover:bg-zinc-800"
      >
        <Copy className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
        <span className="flex-1">Copy</span>
        <span className="font-mono text-[11px] text-zinc-400">⌘C</span>
      </button>
      {!readOnly && (
        <>
          <button
            type="button"
            role="menuitem"
            disabled={!menu.selectedText}
            onClick={() => {
              onCut();
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 transition-colors hover:bg-zinc-100 disabled:opacity-40 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Scissors className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <span className="flex-1">Cut</span>
            <span className="font-mono text-[11px] text-zinc-400">⌘X</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onPaste();
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <ClipboardPaste className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <span className="flex-1">Paste</span>
            <span className="font-mono text-[11px] text-zinc-400">⌘V</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onAddFootnote();
              onClose();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Superscript className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <span className="flex-1">Add footnote…</span>
            <span className="font-mono text-[11px] text-zinc-400">⌘⇧F</span>
          </button>
          {/* Convert Tibetan to Wylie */}
          {menu.selectedText && (menu.encodingInfo?.languageGroup === 'tibetan' || containsTibetan(menu.selectedText)) && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onConvertToWylie();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-teal-700 transition-colors hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/40"
            >
              <Languages className="h-3.5 w-3.5 shrink-0" />
              <span className="flex-1">Convert to Wylie (EWTS)</span>
            </button>
          )}
          {menu.selectedText && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClearSelectionFormatting();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px] text-zinc-800 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Eraser className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
              <span className="flex-1">Clear formatting</span>
            </button>
          )}
        </>
      )}
    </div>
  );
}
