import {
  Bold,
  ClipboardPaste,
  Code,
  Eraser,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Palette,
  Quote,
  Redo2,
  Strikethrough,
  Superscript,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SheetFont } from '../types';

const TEXT_COLORS = [
  { label: 'Default ink', value: null, swatch: '#18181b' },
  { label: 'Cobalt', value: '#1d4ed8', swatch: '#1d4ed8' },
  { label: 'Teal', value: '#0f766e', swatch: '#0f766e' },
  { label: 'Crimson', value: '#be123c', swatch: '#be123c' },
  { label: 'Amber', value: '#b45309', swatch: '#b45309' },
  { label: 'Slate', value: '#64748b', swatch: '#64748b' },
];

const HIGHLIGHT_COLORS = [
  { label: 'Clear highlight', value: null, swatch: '#ffffff' },
  { label: 'Warm yellow', value: '#fef08a', swatch: '#fef08a' },
  { label: 'Soft mint', value: '#bbf7d0', swatch: '#bbf7d0' },
  { label: 'Light sky', value: '#bae6fd', swatch: '#bae6fd' },
  { label: 'Blush', value: '#fecdd3', swatch: '#fecdd3' },
  { label: 'Stone', value: '#e4e4e7', swatch: '#e4e4e7' },
];

export interface ActiveMarks {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strikethrough: boolean;
  code: boolean;
  blockTag: string;
}

interface EditorToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  activeMarks: ActiveMarks;
  sheetFont: SheetFont;
  isEmpty: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onBlockChange: (tag: string) => void;
  onToggleMark: (mark: 'bold' | 'italic' | 'underline' | 'strikethrough' | 'code') => void;
  onToggleList: (type: 'ul' | 'ol') => void;
  onApplyColor: (color: string | null) => void;
  onApplyHighlight: (color: string | null) => void;
  onClearFormatting: () => void;
  onInsertFootnote: () => void;
  onSheetFontChange: (font: SheetFont) => void;
  onPasteClick: () => void;
  onClearDoc: () => void;
}

export function EditorToolbar({
  canUndo,
  canRedo,
  activeMarks,
  sheetFont,
  isEmpty,
  onUndo,
  onRedo,
  onBlockChange,
  onToggleMark,
  onToggleList,
  onApplyColor,
  onApplyHighlight,
  onClearFormatting,
  onInsertFootnote,
  onSheetFontChange,
  onPasteClick,
  onClearDoc,
}: EditorToolbarProps) {
  const [openMenu, setOpenMenu] = useState<'color' | 'highlight' | null>(null);
  const [popoverCoords, setPopoverCoords] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const [isAtTop, setIsAtTop] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const togglePopover = (
    kind: 'color' | 'highlight',
    buttonEl: HTMLButtonElement
  ) => {
    if (openMenu === kind) {
      setOpenMenu(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const menuWidth = 172;
    const menuHeight = 38;
    const left = Math.max(
      12,
      Math.min(rect.left + rect.width / 2 - menuWidth / 2, window.innerWidth - menuWidth - 12)
    );
    const fitsBelow = rect.bottom + 8 + menuHeight <= window.innerHeight - 12;
    const top = fitsBelow ? rect.bottom + 8 : Math.max(12, rect.top - menuHeight - 8);
    setPopoverCoords({ left, top });
    setOpenMenu(kind);
  };

  useEffect(() => {
    if (!openMenu) return;
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        toolbarRef.current &&
        !toolbarRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    const onScrollOrResize = () => setOpenMenu(null);
    const toolbarEl = toolbarRef.current;
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize);
    toolbarEl?.addEventListener('scroll', onScrollOrResize, { passive: true });
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      toolbarEl?.removeEventListener('scroll', onScrollOrResize);
    };
  }, [openMenu]);

  useEffect(() => {
    const updateShadow = () => {
      const toolbarTop = toolbarRef.current?.getBoundingClientRect().top;
      setIsAtTop(window.scrollY > 0 && toolbarTop !== undefined && toolbarTop <= 12);
    };

    updateShadow();
    window.addEventListener('scroll', updateShadow, { passive: true });
    window.addEventListener('resize', updateShadow);
    return () => {
      window.removeEventListener('scroll', updateShadow);
      window.removeEventListener('resize', updateShadow);
    };
  }, []);

  const iconBtn = (active = false) =>
    `flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors ${
      active
        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
    }`;

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="Formatting toolbar"
      className={`no-print sticky top-3 z-30 mx-auto mb-4 flex max-w-[840px] items-center justify-between gap-2 overflow-x-auto rounded-xl border border-zinc-200/90 px-2.5 py-1.5 backdrop-blur-md transition-[box-shadow,background-color,border-color] duration-200 ease-out ${
        isAtTop
          ? 'bg-white/95 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.18)] dark:border-zinc-800 dark:bg-zinc-900/95 dark:shadow-[0_10px_28px_-12px_rgba(0,0,0,0.55)]'
          : 'bg-white dark:border-zinc-800 dark:bg-zinc-900 shadow-none'
      }`}
    >
      <div className="flex items-center gap-0.5 shrink-0">
        {/* History */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onUndo}
          disabled={!canUndo}
          title="Undo (⌘Z)"
          aria-label="Undo"
          className={`${iconBtn(false)} disabled:opacity-30 disabled:pointer-events-none`}
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onRedo}
          disabled={!canRedo}
          title="Redo (⌘⇧Z)"
          aria-label="Redo"
          className={`${iconBtn(false)} disabled:opacity-30 disabled:pointer-events-none`}
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>

        <span className="mx-1.5 h-4 w-px bg-zinc-200 dark:bg-zinc-800" aria-hidden="true" />

        {/* Block selector */}
        <select
          aria-label="Block style"
          value={
            ['h1', 'h2', 'h3', 'blockquote', 'pre'].includes(activeMarks.blockTag)
              ? activeMarks.blockTag
              : 'p'
          }
          onChange={(e) => onBlockChange(e.target.value)}
          className="h-8 rounded-md bg-transparent px-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 focus:outline-none dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <option value="p" className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
            Body
          </option>
          <option value="h1" className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
            Heading 1
          </option>
          <option value="h2" className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
            Heading 2
          </option>
          <option value="h3" className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
            Heading 3
          </option>
          <option
            value="blockquote"
            className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100"
          >
            Quote
          </option>
          <option value="pre" className="bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
            Code block
          </option>
        </select>

        <span className="mx-1.5 h-4 w-px bg-zinc-200 dark:bg-zinc-800" aria-hidden="true" />

        {/* Inline styles */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleMark('bold')}
          title="Bold (⌘B)"
          aria-label="Bold"
          aria-pressed={activeMarks.bold}
          className={iconBtn(activeMarks.bold)}
        >
          <Bold className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleMark('italic')}
          title="Italic (⌘I)"
          aria-label="Italic"
          aria-pressed={activeMarks.italic}
          className={iconBtn(activeMarks.italic)}
        >
          <Italic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleMark('underline')}
          title="Underline (⌘U)"
          aria-label="Underline"
          aria-pressed={activeMarks.underline}
          className={iconBtn(activeMarks.underline)}
        >
          <Underline className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleMark('strikethrough')}
          title="Strikethrough"
          aria-label="Strikethrough"
          aria-pressed={activeMarks.strikethrough}
          className={iconBtn(activeMarks.strikethrough)}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleMark('code')}
          title="Inline code"
          aria-label="Inline code"
          aria-pressed={activeMarks.code}
          className={iconBtn(activeMarks.code)}
        >
          <Code className="h-3.5 w-3.5" />
        </button>

        {/* Text color */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => togglePopover('color', e.currentTarget)}
            title="Text color"
            aria-label="Text color"
            aria-haspopup="dialog"
            aria-expanded={openMenu === 'color'}
            className={iconBtn(openMenu === 'color')}
          >
            <Palette className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Highlight */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => togglePopover('highlight', e.currentTarget)}
            title="Highlight"
            aria-label="Highlight"
            aria-haspopup="dialog"
            aria-expanded={openMenu === 'highlight'}
            className={iconBtn(openMenu === 'highlight')}
          >
            <Highlighter className="h-3.5 w-3.5" />
          </button>
        </div>

        <span className="mx-1.5 h-4 w-px bg-zinc-200 dark:bg-zinc-800" aria-hidden="true" />

        {/* Lists & Quote */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleList('ul')}
          title="Bullet list"
          aria-label="Bullet list"
          className={iconBtn(false)}
        >
          <List className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onToggleList('ol')}
          title="Numbered list"
          aria-label="Numbered list"
          className={iconBtn(false)}
        >
          <ListOrdered className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() =>
            onBlockChange(activeMarks.blockTag === 'blockquote' ? 'p' : 'blockquote')
          }
          title="Blockquote"
          aria-label="Blockquote"
          className={iconBtn(activeMarks.blockTag === 'blockquote')}
        >
          <Quote className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onInsertFootnote}
          title="Insert footnote (⌘⇧F)"
          aria-label="Insert footnote"
          className={iconBtn(false)}
        >
          <Superscript className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClearFormatting}
          title="Clear formatting"
          aria-label="Clear formatting"
          className={iconBtn(false)}
        >
          <Eraser className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Right utilities: Typeface switcher, Paste, Clear */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div
          role="group"
          aria-label="Document typeface"
          className="hidden sm:flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800/80"
        >
          {(['serif', 'sans', 'mono'] as SheetFont[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onSheetFontChange(f)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize whitespace-nowrap shrink-0 transition-colors ${
                sheetFont === f
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
              }`}
            >
              {f}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onPasteClick}
          title="Paste from clipboard"
          aria-label="Paste"
          className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-zinc-600 whitespace-nowrap shrink-0 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <ClipboardPaste className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={onClearDoc}
          disabled={isEmpty}
          title="Clear page"
          aria-label="Clear page"
          className={`${iconBtn(false)} disabled:opacity-30 disabled:pointer-events-none`}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>

      </div>

      {openMenu &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label={openMenu === 'color' ? 'Text color' : 'Highlight color'}
            onMouseDown={(e) => e.preventDefault()}
            style={{ left: popoverCoords.left, top: popoverCoords.top }}
            className="no-print recto-pop fixed z-50 flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white p-2 shadow-[0_12px_32px_-10px_rgba(0,0,0,0.2)] dark:border-zinc-700 dark:bg-zinc-900 dark:shadow-[0_14px_36px_-10px_rgba(0,0,0,0.7)]"
          >
            {openMenu === 'color'
              ? TEXT_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => {
                      onApplyColor(c.value);
                      setOpenMenu(null);
                    }}
                    className="h-5 w-5 rounded-full border border-zinc-300 transition-transform hover:scale-110 dark:border-zinc-600"
                    style={{ backgroundColor: c.swatch }}
                  />
                ))
              : HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    onClick={() => {
                      onApplyHighlight(c.value);
                      setOpenMenu(null);
                    }}
                    className="relative h-5 w-5 rounded-full border border-zinc-300 transition-transform hover:scale-110 dark:border-zinc-600"
                    style={{ backgroundColor: c.swatch }}
                  >
                    {!c.value && (
                      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-zinc-500">
                        /
                      </span>
                    )}
                  </button>
                ))}
          </div>,
          document.body
        )}
    </div>
  );
}
