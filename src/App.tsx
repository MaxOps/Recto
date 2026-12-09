import { ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ContextMenu, type ContextMenuState } from './components/ContextMenu';
import { DocumentInspector } from './components/DocumentInspector';
import { EditorToolbar, type ActiveMarks } from './components/EditorToolbar';
import { ExportPopover } from './components/ExportPopover';
import { MultiSelectionBar } from './components/MultiSelectionBar';
import { ScrollSpy } from './components/ScrollSpy';
import { SourcePreview } from './components/SourcePreview';
import {
  applyBatchAction,
  computeHighlightRects,
  scrollMatchIntoView,
  type BatchFormatAction,
} from './lib/batchEdit';
import {
  buildEncodingOptions,
  classifyCodePoint,
  detectEncodingFromRange,
  findMatchesByEncoding,
  findMatchesByLanguageGroup,
  scanDocumentEncodings,
} from './lib/encodingMatcher';
import {
  computeDocumentStats,
  exportToHtmlDocument,
  exportToMarkdown,
  exportToPdf,
  slugifyFilename,
  triggerFileDownload,
} from './lib/exporters';
import { extractHeadingsFromEditor, type HeadingItem } from './lib/headings';
import { PREVIOUS_SAMPLE_MARKER, SAMPLE_HTML, SAMPLE_TITLE } from './lib/sampleDocument';
import {
  looksLikeMarkdown,
  markdownToSafeHtml,
  plainTextToHtml,
  sanitizeRichHtml,
} from './lib/sanitize';
import {
  buildStyleOptions,
  extractStyleSignature,
  findMatchesByStyle,
  scanDocumentStyles,
} from './lib/styleMatcher';
import type {
  ActiveMultiSelection,
  DocumentEncodingEntry,
  DocumentStats,
  DocumentStyleEntry,
  EncodingInfo,
  EncodingMatchMode,
  HighlightRect,
  LanguageGroupId,
  PdfPageSize,
  SheetFont,
  StyleMatchMode,
  StyleSignature,
  ViewMode,
} from './types';

const STORAGE_KEY = 'recto_draft_v1';
const MAX_HISTORY = 60;

interface SavedDraft {
  title: string;
  html: string;
  sheetFont: SheetFont;
  isDark: boolean;
}

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

function loadInitialDraft(): SavedDraft {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedDraft>;
      if (typeof parsed.html === 'string') {
        const isUntouchedOldSample =
          parsed.title === SAMPLE_TITLE &&
          parsed.html.includes(PREVIOUS_SAMPLE_MARKER) &&
          parsed.html.includes('02. Working With Multiple Language Encodings');
        return {
          title: typeof parsed.title === 'string' ? parsed.title : '',
          html: isUntouchedOldSample ? SAMPLE_HTML : sanitizeRichHtml(parsed.html),
          sheetFont:
            parsed.sheetFont === 'sans' ||
            parsed.sheetFont === 'mono' ||
            parsed.sheetFont === 'serif'
              ? parsed.sheetFont
              : 'serif',
          isDark: Boolean(parsed.isDark),
        };
      }
    }
  } catch {
    // Ignore storage read failures
  }
  return {
    title: SAMPLE_TITLE,
    html: SAMPLE_HTML,
    sheetFont: 'serif',
    isDark: false,
  };
}

function getCaretRangeFromPoint(x: number, y: number): Range | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (cx: number, cy: number) => Range | null;
    caretPositionFromPoint?: (
      cx: number,
      cy: number
    ) => { offsetNode: Node; offset: number } | null;
  };
  if (typeof doc.caretRangeFromPoint === 'function') {
    return doc.caretRangeFromPoint(x, y);
  }
  if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(x, y);
    if (pos) {
      const r = document.createRange();
      r.setStart(pos.offsetNode, pos.offset);
      r.setEnd(pos.offsetNode, pos.offset);
      return r;
    }
  }
  return null;
}

function expandRangeToWord(range: Range): Range | null {
  if (range.startContainer.nodeType !== Node.TEXT_NODE) return null;
  const node = range.startContainer as Text;
  const text = node.data;
  if (!text.trim()) return null;

  let offset = Math.min(range.startOffset, Math.max(0, text.length - 1));
  if (/\s/.test(text[offset]) && offset > 0 && !/\s/.test(text[offset - 1])) {
    offset--;
  }
  if (/\s/.test(text[offset])) return null;

  const targetCp = text.codePointAt(offset);
  if (targetCp === undefined) return null;
  const targetScript = classifyCodePoint(targetCp);

  const isSameToken = (idx: number): boolean => {
    const ch = text[idx];
    if (!ch || /[\s()[\]{}.,;:!?'"«»—–/\\|]/.test(ch)) return false;
    const cp = text.codePointAt(idx);
    if (cp === undefined) return false;
    const sc = classifyCodePoint(cp);
    if (targetScript === 'common') return sc === 'common';
    // Keep accented Latin letters inside the same word
    const isLatin = (s: string) =>
      s === 'ascii-latin' || s === 'latin-extended' || s === 'vietnamese-latin';
    if (isLatin(targetScript) && isLatin(sc)) return true;
    // Keep Japanese Kana & Kanji inside the same phrase
    const isJp = (s: string) =>
      s === 'japanese-hiragana' || s === 'japanese-katakana' || s === 'cjk-han';
    if (isJp(targetScript) && isJp(sc)) return true;
    return sc === targetScript;
  };

  let start = offset;
  while (start > 0 && isSameToken(start - 1)) start--;
  let end = offset + (targetCp > 0xffff ? 2 : 1);
  while (end < text.length && isSameToken(end)) {
    const cp = text.codePointAt(end)!;
    end += cp > 0xffff ? 2 : 1;
  }

  if (start >= end) return null;
  const expanded = document.createRange();
  expanded.setStart(node, start);
  expanded.setEnd(node, end);
  return expanded;
}

function getFirstTextNodeInRange(range: Range, root: HTMLElement): Node {
  if (range.startContainer.nodeType === Node.TEXT_NODE) {
    const t = range.startContainer as Text;
    if (t.data.slice(range.startOffset).trim().length > 0) return t;
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let cur = walker.nextNode();
  while (cur) {
    if (cur.textContent && cur.textContent.trim().length > 0) {
      try {
        if (range.intersectsNode(cur)) return cur;
      } catch {
        // ignore
      }
    }
    cur = walker.nextNode();
  }
  return range.startContainer;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }
}

export default function App() {
  const initial = useMemo(() => loadInitialDraft(), []);

  const [title, setTitle] = useState(initial.title);
  const [htmlSnapshot, setHtmlSnapshot] = useState(initial.html);
  const [sheetFont, setSheetFont] = useState<SheetFont>(initial.sheetFont);
  const [isDark, setIsDark] = useState(initial.isDark);
  const [viewMode, setViewMode] = useState<ViewMode>('write');
  const [exportOpen, setExportOpen] = useState(false);
  const [pdfPageSize, setPdfPageSize] = useState<PdfPageSize>('a4');
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [htmlPreviewMode, setHtmlPreviewMode] = useState<'full' | 'fragment'>('full');
  const [includeTitleInMd, setIncludeTitleInMd] = useState(true);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [multiSelection, setMultiSelection] = useState<ActiveMultiSelection | null>(null);
  const [highlightRects, setHighlightRects] = useState<HighlightRect[]>([]);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'encodings' | 'styles'>('encodings');
  const [docEncodings, setDocEncodings] = useState<DocumentEncodingEntry[]>([]);
  const [docStyles, setDocStyles] = useState<DocumentStyleEntry[]>([]);
  const [docHeadings, setDocHeadings] = useState<HeadingItem[]>([]);
  const [stats, setStats] = useState<DocumentStats>({
    words: 0,
    characters: 0,
    charactersNoSpaces: 0,
    paragraphs: 0,
    readingMinutes: 0,
    scriptCount: 0,
  });
  const [activeMarks, setActiveMarks] = useState<ActiveMarks>({
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    code: false,
    blockTag: 'p',
  });
  const [toast, setToast] = useState<ToastState | null>(null);

  const editorRef = useRef<HTMLDivElement>(null);
  const overlayHostRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const historyDebounceRef = useRef<number | null>(null);

  // Undo / Redo history stack storing sanitized HTML strings
  const historyRef = useRef<{ stack: string[]; index: number }>({
    stack: [initial.html],
    index: 0,
  });
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  const showToast = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void, duration = 3600) => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      const id = Date.now();
      setToast({ id, message, actionLabel, onAction });
      toastTimerRef.current = window.setTimeout(() => {
        setToast((cur) => (cur?.id === id ? null : cur));
      }, duration);
    },
    []
  );

  const syncHistoryMeta = useCallback(() => {
    const h = historyRef.current;
    setHistoryMeta({
      canUndo: h.index > 0,
      canRedo: h.index < h.stack.length - 1,
    });
  }, []);

  const pushHistory = useCallback(
    (nextHtml: string) => {
      const h = historyRef.current;
      if (h.stack[h.index] === nextHtml) return;
      const truncated = h.stack.slice(0, h.index + 1);
      truncated.push(nextHtml);
      if (truncated.length > MAX_HISTORY) {
        truncated.shift();
      }
      historyRef.current = { stack: truncated, index: truncated.length - 1 };
      syncHistoryMeta();
    },
    [syncHistoryMeta]
  );

  const refreshDocumentMetrics = useCallback(() => {
    const root = editorRef.current;
    if (!root) return;
    const encodings = scanDocumentEncodings(root);
    const styles = scanDocumentStyles(root);
    const headings = extractHeadingsFromEditor(root);
    setDocEncodings(encodings);
    setDocStyles(styles);
    setDocHeadings(headings);
    setStats(computeDocumentStats(root, encodings.length));
  }, []);

  const recomputeHighlights = useCallback(
    (sel: ActiveMultiSelection | null) => {
      const host = overlayHostRef.current;
      if (!sel || !host || sel.spans.length === 0) {
        setHighlightRects([]);
        return;
      }
      setHighlightRects(computeHighlightRects(sel.spans, host));
    },
    []
  );

  // Sync theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  // Persist draft cleanly to localStorage
  useEffect(() => {
    try {
      const payload: SavedDraft = {
        title,
        html: htmlSnapshot,
        sheetFont,
        isDark,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [title, htmlSnapshot, sheetFont, isDark]);

  // Mount initial / view-switched HTML into contentEditable host
  useEffect(() => {
    if (viewMode !== 'write') return;
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== htmlSnapshot) {
      el.innerHTML = htmlSnapshot;
    }
    const raf = window.requestAnimationFrame(() => {
      refreshDocumentMetrics();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [viewMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-run metrics when fonts finish loading or theme/font changes (computed colors & font families update!)
  useEffect(() => {
    if (viewMode !== 'write') return;
    const raf = window.requestAnimationFrame(() => {
      refreshDocumentMetrics();
      if (multiSelection) {
        recomputeHighlights(multiSelection);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [sheetFont, isDark, viewMode, refreshDocumentMetrics, recomputeHighlights, multiSelection]);

  // Keep highlight rects aligned on resize / layout changes
  useEffect(() => {
    if (!multiSelection || viewMode !== 'write') {
      setHighlightRects([]);
      return;
    }
    const update = () => recomputeHighlights(multiSelection);
    update();

    const ro = new ResizeObserver(update);
    if (editorRef.current) ro.observe(editorRef.current);
    window.addEventListener('resize', update);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [multiSelection, viewMode, recomputeHighlights]);

  const commitEditorChange = useCallback(
    (immediateHistory = true) => {
      const el = editorRef.current;
      if (!el) return;
      const html = el.innerHTML;
      setHtmlSnapshot(html);
      if (immediateHistory) {
        if (historyDebounceRef.current) {
          window.clearTimeout(historyDebounceRef.current);
          historyDebounceRef.current = null;
        }
        pushHistory(html);
      } else {
        if (historyDebounceRef.current) window.clearTimeout(historyDebounceRef.current);
        historyDebounceRef.current = window.setTimeout(() => {
          pushHistory(html);
        }, 420);
      }
      refreshDocumentMetrics();
    },
    [pushHistory, refreshDocumentMetrics]
  );

  const applyHtmlProgrammatically = useCallback(
    (nextHtml: string, recordHistory = true) => {
      const clean = sanitizeRichHtml(nextHtml);
      setHtmlSnapshot(clean);
      setMultiSelection(null);
      if (editorRef.current) {
        editorRef.current.innerHTML = clean;
      }
      if (recordHistory) {
        pushHistory(clean);
      }
      window.requestAnimationFrame(() => {
        refreshDocumentMetrics();
      });
    },
    [pushHistory, refreshDocumentMetrics]
  );

  const handleUndo = useCallback(() => {
    const h = historyRef.current;
    if (h.index <= 0) return;
    h.index -= 1;
    const prev = h.stack[h.index];
    syncHistoryMeta();
    setHtmlSnapshot(prev);
    setMultiSelection(null);
    if (editorRef.current) {
      editorRef.current.innerHTML = prev;
    }
    window.requestAnimationFrame(refreshDocumentMetrics);
  }, [refreshDocumentMetrics, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const h = historyRef.current;
    if (h.index >= h.stack.length - 1) return;
    h.index += 1;
    const next = h.stack[h.index];
    syncHistoryMeta();
    setHtmlSnapshot(next);
    setMultiSelection(null);
    if (editorRef.current) {
      editorRef.current.innerHTML = next;
    }
    window.requestAnimationFrame(refreshDocumentMetrics);
  }, [refreshDocumentMetrics, syncHistoryMeta]);

  // Track active formatting marks for the toolbar based on caret position
  const updateActiveMarks = useCallback(() => {
    const root = editorRef.current;
    if (!root) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const node = sel.anchorNode;
    if (!node || !root.contains(node)) return;
    const sig = extractStyleSignature(node, root);
    setActiveMarks({
      bold: sig.bold && !sig.blockTag.startsWith('h'),
      italic: sig.italic && sig.blockTag !== 'blockquote',
      underline: sig.underline && !sig.link,
      strikethrough: sig.strikethrough,
      code: sig.code && sig.blockTag !== 'pre',
      blockTag: sig.blockTag,
    });
  }, []);

  useEffect(() => {
    const onSelectionChange = () => {
      if (viewMode === 'write') updateActiveMarks();
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, [updateActiveMarks, viewMode]);

  // Multi-selection actions
  const handleSelectByStyle = useCallback(
    (sig: StyleSignature, mode: StyleMatchMode, label: string, detail: string) => {
      const root = editorRef.current;
      if (!root) return;
      const spans = findMatchesByStyle(root, sig, mode);
      if (spans.length === 0) {
        showToast('No matching styled text found.');
        return;
      }
      // Clear browser single-range selection so our crisp multi-range highlights take visual focus
      window.getSelection()?.removeAllRanges();
      const next: ActiveMultiSelection = {
        kind: 'style',
        mode,
        label,
        detail,
        spans,
        focusedIndex: 0,
        signature: sig,
      };
      setMultiSelection(next);
      showToast(
        `Selected ${spans.length} ${spans.length === 1 ? 'match' : 'matches'} by style`
      );
    },
    [showToast]
  );

  const handleSelectByEncoding = useCallback(
    (info: EncodingInfo, mode: EncodingMatchMode, label: string, detail: string) => {
      const root = editorRef.current;
      if (!root) return;
      const spans = findMatchesByEncoding(root, info, mode);
      if (spans.length === 0) {
        showToast('No matching text found for that language encoding.');
        return;
      }
      window.getSelection()?.removeAllRanges();
      const next: ActiveMultiSelection = {
        kind: 'encoding',
        mode,
        label,
        detail,
        spans,
        focusedIndex: 0,
        encoding: info,
      };
      setMultiSelection(next);
      showToast(
        `Selected ${spans.length} ${spans.length === 1 ? 'run' : 'runs'} · ${label}`
      );
    },
    [showToast]
  );

  const handleInspectorSelectEncoding = useCallback(
    (group: LanguageGroupId, label: string, detail: string) => {
      const root = editorRef.current;
      if (!root) return;
      if (viewMode !== 'write') setViewMode('write');
      const spans = findMatchesByLanguageGroup(root, group);
      if (spans.length === 0) return;
      window.getSelection()?.removeAllRanges();
      const next: ActiveMultiSelection = {
        kind: 'encoding',
        mode: 'language',
        label,
        detail,
        spans,
        focusedIndex: 0,
        encoding: {
          languageGroup: group,
          languageLabel: label,
          encodingHint: detail,
          primaryScript: 'common',
          scriptLabel: label,
          utf8Bytes: group === 'ascii-latin' ? 1 : 3,
          utf8Label: '',
          isRtl: group === 'arabic' || group === 'hebrew',
          isNonAscii: group !== 'ascii-latin',
          langAttr: null,
          sampleCodepoint: 'U+0000',
        },
      };
      setMultiSelection(next);
      scrollMatchIntoView(spans[0]);
    },
    [viewMode]
  );

  const handleInspectorSelectStyle = useCallback(
    (sig: StyleSignature, label: string) => {
      const root = editorRef.current;
      if (!root) return;
      if (viewMode !== 'write') setViewMode('write');
      const spans = findMatchesByStyle(root, sig, 'exact');
      if (spans.length === 0) return;
      window.getSelection()?.removeAllRanges();
      const next: ActiveMultiSelection = {
        kind: 'style',
        mode: 'exact',
        label,
        detail: 'Matching computed style',
        spans,
        focusedIndex: 0,
        signature: sig,
      };
      setMultiSelection(next);
      scrollMatchIntoView(spans[0]);
    },
    [viewMode]
  );

  const handleBatchAction = useCallback(
    (action: BatchFormatAction) => {
      const root = editorRef.current;
      if (!root || !multiSelection || multiSelection.spans.length === 0) return;
      const originalCount = multiSelection.spans.length;
      const updatedSpans = applyBatchAction(root, multiSelection.spans, action);
      commitEditorChange(true);

      if (action.type === 'delete') {
        setMultiSelection(null);
        showToast(
          `Deleted ${originalCount} matched ${originalCount === 1 ? 'segment' : 'segments'}`,
          'Undo',
          handleUndo
        );
        return;
      }

      if (action.type === 'replace') {
        if (updatedSpans.length > 0) {
          setMultiSelection({
            ...multiSelection,
            spans: updatedSpans,
            focusedIndex: 0,
          });
        } else {
          setMultiSelection(null);
        }
        showToast(
          `Replaced ${originalCount} ${originalCount === 1 ? 'match' : 'matches'}`,
          'Undo',
          handleUndo
        );
        return;
      }

      if (updatedSpans.length > 0) {
        const nextSel: ActiveMultiSelection = {
          ...multiSelection,
          spans: updatedSpans,
          focusedIndex: Math.min(multiSelection.focusedIndex, updatedSpans.length - 1),
        };
        setMultiSelection(nextSel);
        window.requestAnimationFrame(() => recomputeHighlights(nextSel));
      } else {
        setMultiSelection(null);
      }
    },
    [multiSelection, commitEditorChange, showToast, handleUndo, recomputeHighlights]
  );

  const handleCopyMulti = useCallback(async () => {
    if (!multiSelection || multiSelection.spans.length === 0) return;
    const joined = multiSelection.spans.map((s) => s.text.trim()).join('\n');
    const ok = await writeClipboard(joined);
    if (ok) {
      showToast(
        `Copied ${multiSelection.spans.length} matched ${
          multiSelection.spans.length === 1 ? 'segment' : 'segments'
        }`
      );
    }
  }, [multiSelection, showToast]);

  const handleNavigateMatch = useCallback(
    (delta: number) => {
      setMultiSelection((cur) => {
        if (!cur || cur.spans.length === 0) return cur;
        const nextIdx = (cur.focusedIndex + delta + cur.spans.length) % cur.spans.length;
        scrollMatchIntoView(cur.spans[nextIdx]);
        return { ...cur, focusedIndex: nextIdx };
      });
    },
    []
  );

  // Global keyboard shortcuts for Undo/Redo and active multi-selection batch operations
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inPlainInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      const isMod = e.metaKey || e.ctrlKey;

      if (isMod && e.key.toLowerCase() === 'z' && !inPlainInput && viewMode === 'write') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'y' && !inPlainInput && viewMode === 'write') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (!multiSelection || viewMode !== 'write') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        setMultiSelection(null);
        return;
      }

      if (inPlainInput) return;

      if (isMod && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void handleCopyMulti();
        return;
      }
      if (isMod && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        handleBatchAction({ type: 'bold' });
        return;
      }
      if (isMod && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        handleBatchAction({ type: 'italic' });
        return;
      }
      if (isMod && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        handleBatchAction({ type: 'underline' });
        return;
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        handleBatchAction({ type: 'delete' });
        return;
      }
      if (e.key === 'F3' || (e.key === 'Enter' && !isMod)) {
        e.preventDefault();
        handleNavigateMatch(e.shiftKey ? -1 : 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    multiSelection,
    viewMode,
    handleUndo,
    handleRedo,
    handleCopyMulti,
    handleBatchAction,
    handleNavigateMatch,
  ]);

  // Right-click handler inside the writing sheet
  const handleContextMenu = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const root = editorRef.current;
    if (!root) return;
    e.preventDefault();

    const sel = window.getSelection();
    let targetRange: Range | null = null;

    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const candidate = sel.getRangeAt(0);
      if (root.contains(candidate.commonAncestorContainer)) {
        targetRange = candidate.cloneRange();
      }
    }

    // If nothing was dragged, smartly detect the word directly under the right-click pointer
    if (!targetRange) {
      const caret = getCaretRangeFromPoint(e.clientX, e.clientY);
      if (caret && root.contains(caret.startContainer)) {
        const expanded = expandRangeToWord(caret);
        if (expanded) {
          targetRange = expanded;
          sel?.removeAllRanges();
          sel?.addRange(expanded);
        } else {
          targetRange = caret;
        }
      }
    }

    savedRangeRef.current = targetRange ? targetRange.cloneRange() : null;
    const selectedText = targetRange ? targetRange.toString() : '';
    const hasTextTarget = selectedText.trim().length > 0;

    let styleSignature: StyleSignature | null = null;
    let stylePrimary = null;
    let styleSecondary: ContextMenuState['styleSecondary'] = [];
    let encodingInfo: EncodingInfo | null = null;
    let encodingPrimary = null;
    let encodingSecondary: ContextMenuState['encodingSecondary'] = [];

    if (targetRange && hasTextTarget) {
      const styleNode = getFirstTextNodeInRange(targetRange, root);
      styleSignature = extractStyleSignature(styleNode, root);
      const sOpts = buildStyleOptions(root, styleSignature);
      stylePrimary = sOpts.primary;
      styleSecondary = sOpts.secondary;

      encodingInfo = detectEncodingFromRange(targetRange, root);
      if (encodingInfo) {
        const eOpts = buildEncodingOptions(root, encodingInfo);
        encodingPrimary = eOpts.primary;
        encodingSecondary = eOpts.secondary;
      }
    }

    setContextMenu({
      x: e.clientX,
      y: e.clientY,
      selectedText,
      hasTextTarget,
      styleSignature,
      stylePrimary,
      styleSecondary,
      encodingInfo,
      encodingPrimary,
      encodingSecondary,
    });
  }, []);

  // Safe HTML insertion at saved or current selection
  const insertSanitizedHtml = useCallback(
    (htmlToInsert: string) => {
      const root = editorRef.current;
      if (!root) return;
      const clean = sanitizeRichHtml(htmlToInsert);
      root.focus();

      const sel = window.getSelection();
      if (savedRangeRef.current && root.contains(savedRangeRef.current.commonAncestorContainer)) {
        sel?.removeAllRanges();
        sel?.addRange(savedRangeRef.current);
      }

      if (sel && sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const template = document.createElement('template');
        template.innerHTML = clean;
        const frag = template.content;
        const lastNode = frag.lastChild;
        range.insertNode(frag);
        if (lastNode) {
          const after = document.createRange();
          after.setStartAfter(lastNode);
          after.collapse(true);
          sel.removeAllRanges();
          sel.addRange(after);
        }
      } else {
        root.innerHTML += clean;
      }
      savedRangeRef.current = null;
      setMultiSelection(null);
      commitEditorChange(true);
    },
    [commitEditorChange]
  );

  const handlePasteEvent = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault();
      const htmlData = e.clipboardData.getData('text/html');
      const plainData = e.clipboardData.getData('text/plain');

      if (htmlData && htmlData.trim()) {
        insertSanitizedHtml(htmlData);
        return;
      }

      if (plainData) {
        const prevHtml = editorRef.current?.innerHTML || '';
        const asHtml = plainTextToHtml(plainData);
        insertSanitizedHtml(asHtml);

        if (looksLikeMarkdown(plainData)) {
          showToast(
            'Markdown syntax detected in pasted text.',
            'Format Markdown',
            () => {
              const converted = markdownToSafeHtml(plainData);
              // If the editor was previously empty, replace cleanly; otherwise append converted over prev
              const prevText = new DOMParser()
                .parseFromString(prevHtml, 'text/html')
                .body.textContent?.trim();
              if (!prevText) {
                applyHtmlProgrammatically(converted, true);
              } else {
                applyHtmlProgrammatically(`${prevHtml}${converted}`, true);
              }
              setToast(null);
            },
            7000
          );
        }
      }
    },
    [insertSanitizedHtml, showToast, applyHtmlProgrammatically]
  );

  const handleToolbarPaste = useCallback(async () => {
    const root = editorRef.current;
    if (!root) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          if (item.types.includes('text/html')) {
            const blob = await item.getType('text/html');
            const html = await blob.text();
            insertSanitizedHtml(html);
            return;
          }
          if (item.types.includes('text/plain')) {
            const blob = await item.getType('text/plain');
            const text = await blob.text();
            insertSanitizedHtml(plainTextToHtml(text));
            if (looksLikeMarkdown(text)) {
              showToast('Markdown syntax detected.', 'Format Markdown', () => {
                applyHtmlProgrammatically(markdownToSafeHtml(text), true);
                setToast(null);
              });
            }
            return;
          }
        }
      }
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = await navigator.clipboard.readText();
        if (text) {
          insertSanitizedHtml(plainTextToHtml(text));
          return;
        }
      }
      root.focus();
      showToast('Press ⌘V / Ctrl+V inside the page to paste.');
    } catch {
      root.focus();
      showToast('Clipboard access blocked — press ⌘V / Ctrl+V to paste.');
    }
  }, [insertSanitizedHtml, showToast, applyHtmlProgrammatically]);

  // Restore saved range helper for context menu clipboard actions
  const restoreSavedRange = () => {
    const root = editorRef.current;
    const range = savedRangeRef.current;
    if (!root || !range || !root.contains(range.commonAncestorContainer)) return false;
    root.focus();
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    return true;
  };

  const handleContextCopy = useCallback(async () => {
    const txt = savedRangeRef.current?.toString() || window.getSelection()?.toString() || '';
    if (!txt) return;
    await writeClipboard(txt);
    showToast('Copied selection');
  }, [showToast]);

  const handleContextCut = useCallback(async () => {
    if (!restoreSavedRange()) return;
    const range = savedRangeRef.current!;
    const txt = range.toString();
    if (!txt) return;
    await writeClipboard(txt);
    range.deleteContents();
    savedRangeRef.current = null;
    commitEditorChange(true);
  }, [commitEditorChange]);

  // Inline formatting commands (smartly apply to multi-selection if active!)
  const handleToggleMark = useCallback(
    (mark: 'bold' | 'italic' | 'underline' | 'strikethrough' | 'code') => {
      if (multiSelection && multiSelection.spans.length > 0) {
        handleBatchAction({ type: mark });
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      root.focus();

      if (mark === 'code') {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0) return;
        const range = sel.getRangeAt(0);
        if (!root.contains(range.commonAncestorContainer)) return;
        const anchorEl =
          range.startContainer.nodeType === Node.ELEMENT_NODE
            ? (range.startContainer as HTMLElement)
            : range.startContainer.parentElement;
        const existingCode = anchorEl?.closest('code');
        if (existingCode && root.contains(existingCode) && existingCode.parentElement?.tagName !== 'PRE') {
          const parent = existingCode.parentNode;
          if (parent) {
            const textNode = document.createTextNode(existingCode.textContent || '');
            parent.replaceChild(textNode, existingCode);
            const r = document.createRange();
            r.selectNodeContents(textNode);
            sel.removeAllRanges();
            sel.addRange(r);
          }
        } else if (!range.collapsed) {
          const codeEl = document.createElement('code');
          codeEl.textContent = range.toString();
          range.deleteContents();
          range.insertNode(codeEl);
          const r = document.createRange();
          r.selectNodeContents(codeEl);
          sel.removeAllRanges();
          sel.addRange(r);
        }
        commitEditorChange(true);
        updateActiveMarks();
        return;
      }

      const cmdMap = {
        bold: 'bold',
        italic: 'italic',
        underline: 'underline',
        strikethrough: 'strikeThrough',
      } as const;
      document.execCommand(cmdMap[mark], false);
      commitEditorChange(true);
      updateActiveMarks();
    },
    [multiSelection, handleBatchAction, commitEditorChange, updateActiveMarks]
  );

  const handleBlockChange = useCallback(
    (tag: string) => {
      const root = editorRef.current;
      if (!root) return;
      root.focus();
      document.execCommand('formatBlock', false, `<${tag}>`);
      commitEditorChange(true);
      updateActiveMarks();
    },
    [commitEditorChange, updateActiveMarks]
  );

  const handleToggleList = useCallback(
    (type: 'ul' | 'ol') => {
      const root = editorRef.current;
      if (!root) return;
      root.focus();
      document.execCommand(
        type === 'ul' ? 'insertUnorderedList' : 'insertOrderedList',
        false
      );
      commitEditorChange(true);
      updateActiveMarks();
    },
    [commitEditorChange, updateActiveMarks]
  );

  const handleApplyColor = useCallback(
    (color: string | null) => {
      if (multiSelection && multiSelection.spans.length > 0) {
        handleBatchAction({ type: 'color', value: color });
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      root.focus();
      if (color) {
        document.execCommand('styleWithCSS', false, 'true');
        document.execCommand('foreColor', false, color);
      } else {
        document.execCommand('removeFormat', false);
      }
      commitEditorChange(true);
      updateActiveMarks();
    },
    [multiSelection, handleBatchAction, commitEditorChange, updateActiveMarks]
  );

  const handleApplyHighlight = useCallback(
    (color: string | null) => {
      if (multiSelection && multiSelection.spans.length > 0) {
        handleBatchAction({ type: 'highlight', value: color });
        return;
      }
      const root = editorRef.current;
      if (!root) return;
      root.focus();
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
      const range = sel.getRangeAt(0);
      if (!root.contains(range.commonAncestorContainer)) return;

      if (color) {
        const mark = document.createElement('mark');
        mark.style.backgroundColor = color;
        mark.style.color = '#18181b';
        mark.appendChild(range.extractContents());
        range.insertNode(mark);
        const r = document.createRange();
        r.selectNodeContents(mark);
        sel.removeAllRanges();
        sel.addRange(r);
      } else {
        const anchorEl =
          range.startContainer.nodeType === Node.ELEMENT_NODE
            ? (range.startContainer as HTMLElement)
            : range.startContainer.parentElement;
        const existing = anchorEl?.closest('mark');
        if (existing && root.contains(existing)) {
          const parent = existing.parentNode;
          if (parent) {
            while (existing.firstChild) parent.insertBefore(existing.firstChild, existing);
            parent.removeChild(existing);
          }
        } else {
          document.execCommand('hiliteColor', false, 'transparent');
        }
      }
      commitEditorChange(true);
      updateActiveMarks();
    },
    [multiSelection, handleBatchAction, commitEditorChange, updateActiveMarks]
  );

  const handleClearFormatting = useCallback(() => {
    if (multiSelection && multiSelection.spans.length > 0) {
      handleBatchAction({ type: 'clear-style' });
      return;
    }
    const root = editorRef.current;
    if (!root) return;
    if (savedRangeRef.current && root.contains(savedRangeRef.current.commonAncestorContainer)) {
      restoreSavedRange();
    } else {
      root.focus();
    }
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const range = sel.getRangeAt(0);
      const plain = range.toString();
      const textNode = document.createTextNode(plain);
      range.deleteContents();
      range.insertNode(textNode);
      const r = document.createRange();
      r.selectNodeContents(textNode);
      sel.removeAllRanges();
      sel.addRange(r);
      commitEditorChange(true);
      updateActiveMarks();
    }
  }, [multiSelection, handleBatchAction, commitEditorChange, updateActiveMarks]);

  const handleClearDoc = useCallback(() => {
    const prevTitle = title;
    const prevHtml = htmlSnapshot;
    setTitle('');
    applyHtmlProgrammatically('', true);
    showToast('Page cleared', 'Undo', () => {
      setTitle(prevTitle);
      applyHtmlProgrammatically(prevHtml, true);
      setToast(null);
    });
  }, [title, htmlSnapshot, applyHtmlProgrammatically, showToast]);

  const handleLoadSample = useCallback(() => {
    const prevTitle = title;
    const prevHtml = htmlSnapshot;
    setViewMode('write');
    setTitle(SAMPLE_TITLE);
    applyHtmlProgrammatically(SAMPLE_HTML, true);
    showToast('Loaded multilingual sample', 'Undo', () => {
      setTitle(prevTitle);
      applyHtmlProgrammatically(prevHtml, true);
      setToast(null);
    });
  }, [title, htmlSnapshot, applyHtmlProgrammatically, showToast]);

  // File drag-and-drop import (.md, .html, .txt)
  const handleDropFile = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      const name = file.name.toLowerCase();
      if (
        !name.endsWith('.md') &&
        !name.endsWith('.markdown') &&
        !name.endsWith('.html') &&
        !name.endsWith('.htm') &&
        !name.endsWith('.txt')
      ) {
        showToast('Drop a .txt, .md, or .html file to import.');
        return;
      }
      const text = await file.text();
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      if (name.endsWith('.md') || name.endsWith('.markdown')) {
        setTitle(baseTitle);
        applyHtmlProgrammatically(markdownToSafeHtml(text), true);
      } else if (name.endsWith('.html') || name.endsWith('.htm')) {
        const parsed = new DOMParser().parseFromString(text, 'text/html');
        const docTitle = parsed.title?.trim() || baseTitle;
        setTitle(docTitle);
        applyHtmlProgrammatically(parsed.body.innerHTML || text, true);
      } else {
        setTitle(baseTitle);
        applyHtmlProgrammatically(plainTextToHtml(text), true);
      }
      setViewMode('write');
      showToast(`Imported ${file.name}`);
    },
    [applyHtmlProgrammatically, showToast]
  );

  // Derived export strings
  const filenameBase = useMemo(() => slugifyFilename(title), [title]);
  const markdownOutput = useMemo(
    () => exportToMarkdown(title, htmlSnapshot, includeTitleInMd),
    [title, htmlSnapshot, includeTitleInMd]
  );
  const htmlOutput = useMemo(
    () => exportToHtmlDocument(title, htmlSnapshot, sheetFont, htmlPreviewMode),
    [title, htmlSnapshot, sheetFont, htmlPreviewMode]
  );

  const handleDownloadMarkdown = useCallback(() => {
    const md = exportToMarkdown(title, htmlSnapshot, includeTitleInMd);
    triggerFileDownload(md, `${filenameBase}.md`, 'text/markdown;charset=utf-8');
    showToast(`Exported ${filenameBase}.md`);
  }, [title, htmlSnapshot, includeTitleInMd, filenameBase, showToast]);

  const handleCopyMarkdown = useCallback(async () => {
    const md = exportToMarkdown(title, htmlSnapshot, includeTitleInMd);
    await writeClipboard(md);
    showToast('Markdown copied to clipboard');
  }, [title, htmlSnapshot, includeTitleInMd, showToast]);

  const handleDownloadHtml = useCallback(
    (mode: 'full' | 'fragment') => {
      const out = exportToHtmlDocument(title, htmlSnapshot, sheetFont, mode);
      triggerFileDownload(out, `${filenameBase}.html`, 'text/html;charset=utf-8');
      showToast(`Exported ${filenameBase}.html`);
    },
    [title, htmlSnapshot, sheetFont, filenameBase, showToast]
  );

  const handleCopyHtml = useCallback(
    async (mode: 'full' | 'fragment') => {
      const out = exportToHtmlDocument(title, htmlSnapshot, sheetFont, mode);
      await writeClipboard(out);
      showToast('HTML copied to clipboard');
    },
    [title, htmlSnapshot, sheetFont, showToast]
  );

  const handleDownloadPdf = useCallback(async () => {
    setIsExportingPdf(true);
    try {
      await exportToPdf(title, htmlSnapshot, sheetFont, pdfPageSize);
      setExportOpen(false);
      showToast(`Exported ${filenameBase}.pdf`);
    } catch {
      showToast('PDF export failed — try Print via browser instead.');
    } finally {
      setIsExportingPdf(false);
    }
  }, [title, htmlSnapshot, sheetFont, pdfPageSize, filenameBase, showToast]);

  const handlePrintPdf = useCallback(() => {
    if (viewMode !== 'write') {
      setViewMode('write');
      window.setTimeout(() => window.print(), 180);
    } else {
      window.print();
    }
  }, [viewMode]);

  const isEmpty = stats.characters === 0 && !title.trim();

  const activeInspectorKey = useMemo(() => {
    if (!multiSelection) return null;
    if (multiSelection.kind === 'encoding' && multiSelection.encoding) {
      return `enc:${multiSelection.encoding.languageGroup}`;
    }
    if (multiSelection.kind === 'style' && multiSelection.signature) {
      return `style:${multiSelection.signature.key}`;
    }
    return null;
  }, [multiSelection]);

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsDraggingFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => void handleDropFile(e)}
      className="min-h-screen bg-[#F6F6F4] text-zinc-900 transition-colors duration-150 dark:bg-[#111113] dark:text-zinc-100"
    >
      {/* Clean 3-Zone Top Bar */}
      <header className="no-print sticky top-0 z-30 border-b border-zinc-200/80 bg-[#F6F6F4]/90 backdrop-blur-md dark:border-zinc-800/80 dark:bg-[#111113]/90">
        <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setViewMode('write')}
            className="text-[17px] font-bold tracking-[-0.03em] text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-100"
          >
            Recto
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Workspace views"
            className="flex items-center gap-6 text-[13.5px] font-medium"
          >
            {(
              [
                { id: 'write', label: 'Write' },
                { id: 'markdown', label: 'Markdown' },
                { id: 'html', label: 'HTML' },
              ] as const
            ).map((item) => {
              const active = viewMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewMode(item.id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'text-zinc-900 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[15px] h-[1.5px] bg-blue-600 dark:bg-blue-400"
                    />
                  )}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleLoadSample}
              className="hidden sm:inline py-1 text-zinc-500 whitespace-nowrap shrink-0 transition-colors hover:text-zinc-900 hover:underline hover:underline-offset-4 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              Sample
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-export-trigger="true"
              aria-haspopup="dialog"
              aria-expanded={exportOpen}
              onClick={() => setExportOpen((o) => !o)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-blue-600 px-4 text-[13px] font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              <span>Export</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  exportOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <ExportPopover
              open={exportOpen}
              isExportingPdf={isExportingPdf}
              pdfPageSize={pdfPageSize}
              filenameBase={filenameBase}
              onClose={() => setExportOpen(false)}
              onPdfPageSizeChange={setPdfPageSize}
              onDownloadMarkdown={handleDownloadMarkdown}
              onCopyMarkdown={() => void handleCopyMarkdown()}
              onDownloadHtml={handleDownloadHtml}
              onCopyHtml={(m) => void handleCopyHtml(m)}
              onDownloadPdf={() => void handleDownloadPdf()}
              onPrintPdf={handlePrintPdf}
            />
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-[1380px] px-4 pb-28 pt-7 sm:px-6 sm:pt-9">
        {viewMode === 'write' ? (
          <div className="xl:grid xl:grid-cols-[216px_minmax(0,820px)_216px] xl:justify-center xl:gap-10">
            <ScrollSpy title={title} headings={docHeadings} />

            <div className="min-w-0">
              <EditorToolbar
              canUndo={historyMeta.canUndo}
              canRedo={historyMeta.canRedo}
              activeMarks={activeMarks}
              sheetFont={sheetFont}
              isDark={isDark}
              isEmpty={isEmpty}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onBlockChange={handleBlockChange}
              onToggleMark={handleToggleMark}
              onToggleList={handleToggleList}
              onApplyColor={handleApplyColor}
              onApplyHighlight={handleApplyHighlight}
              onClearFormatting={handleClearFormatting}
              onSheetFontChange={setSheetFont}
              onPasteClick={() => void handleToolbarPaste()}
              onClearDoc={handleClearDoc}
              onToggleTheme={() => setIsDark((d) => !d)}
            />

            {/* Archival Paper Sheet */}
            <article
              ref={overlayHostRef}
              className="print-sheet relative mx-auto min-h-[68vh] max-w-[840px] rounded-xl border border-zinc-200/90 bg-white px-7 py-10 sm:px-14 sm:py-14 dark:border-zinc-800 dark:bg-[#18181B]"
            >
              {/* Multi-selection visual highlight overlay (non-destructive) */}
              {highlightRects.length > 0 && multiSelection && (
                <div
                  aria-hidden="true"
                  className="no-print pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
                >
                  {highlightRects.map((rect, idx) => {
                    const isFocused = rect.matchIndex === multiSelection.focusedIndex;
                    const colorClass =
                      multiSelection.kind === 'encoding'
                        ? isFocused
                          ? 'bg-teal-500/28 ring-1 ring-teal-600/80 dark:bg-teal-400/30 dark:ring-teal-400/85'
                          : 'bg-teal-500/16 border-b border-teal-600/45 dark:bg-teal-400/20 dark:border-teal-400/50'
                        : isFocused
                        ? 'bg-blue-500/26 ring-1 ring-blue-600/80 dark:bg-blue-400/30 dark:ring-blue-400/85'
                        : 'bg-blue-500/16 border-b border-blue-600/45 dark:bg-blue-400/20 dark:border-blue-400/50';
                    return (
                      <div
                        key={`${rect.matchId}-${idx}`}
                        style={{
                          transform: `translate3d(${rect.left - 1}px, ${rect.top}px, 0)`,
                          width: rect.width + 2,
                          height: rect.height,
                        }}
                        className={`absolute left-0 top-0 rounded-[3px] transition-opacity duration-150 ${colorClass}`}
                      />
                    );
                  })}
                </div>
              )}

              {/* Document Title */}
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    editorRef.current?.focus();
                  }
                }}
                placeholder="Untitled document"
                aria-label="Document title"
                className="relative z-10 mb-7 w-full border-b border-zinc-100 bg-transparent pb-5 font-sans text-[clamp(1.65rem,3vw,2.25rem)] font-bold leading-tight tracking-[-0.03em] text-zinc-900 placeholder:text-zinc-300 focus:border-zinc-300 focus:outline-none dark:border-zinc-800/80 dark:text-zinc-100 dark:placeholder:text-zinc-700 dark:focus:border-zinc-700"
              />

              {/* Rich ContentEditable Canvas */}
              <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                spellCheck
                role="textbox"
                aria-multiline="true"
                aria-label="Document body"
                data-empty={stats.characters === 0 ? 'true' : 'false'}
                data-placeholder="Start writing, paste formatted text, or drop a .md, .html, or .txt file here…"
                onInput={() => {
                  if (multiSelection) setMultiSelection(null);
                  commitEditorChange(false);
                }}
                onPaste={handlePasteEvent}
                onContextMenu={handleContextMenu}
                onMouseDown={(e) => {
                  // Left-click clears active multi-selection so normal cursor editing feels native
                  if (e.button === 0 && multiSelection) {
                    setMultiSelection(null);
                  }
                }}
                onKeyUp={updateActiveMarks}
                onClick={updateActiveMarks}
                className={`recto-editor relative z-10 min-h-[48vh] text-zinc-800 dark:text-zinc-200 ${
                  sheetFont === 'serif'
                    ? 'font-sheet-serif'
                    : sheetFont === 'sans'
                    ? 'font-sheet-sans'
                    : 'font-sheet-mono'
                }`}
              />
            </article>

            {/* Quiet Unboxed Metadata Footer Line */}
            <div className="no-print mx-auto mt-4 flex max-w-[840px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 text-xs text-zinc-500 dark:text-zinc-400">
              <div className="flex flex-wrap items-center gap-2">
                <span className="tabular-nums">
                  {stats.words.toLocaleString()} {stats.words === 1 ? 'word' : 'words'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {stats.characters.toLocaleString()} chars
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('encodings');
                    setInspectorOpen((o) => (inspectorTab === 'encodings' ? !o : true));
                  }}
                  className="tabular-nums underline decoration-zinc-300 underline-offset-3 transition-colors hover:text-zinc-900 hover:decoration-zinc-500 dark:decoration-zinc-700 dark:hover:text-zinc-100"
                >
                  {docEncodings.length}{' '}
                  {docEncodings.length === 1 ? 'encoding' : 'encodings'}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setInspectorTab('styles');
                    setInspectorOpen((o) => (inspectorTab === 'styles' ? !o : true));
                  }}
                  className="tabular-nums underline decoration-zinc-300 underline-offset-3 transition-colors hover:text-zinc-900 hover:decoration-zinc-500 dark:decoration-zinc-700 dark:hover:text-zinc-100"
                >
                  {docStyles.length} {docStyles.length === 1 ? 'style' : 'styles'}
                </button>
              </div>
              <p className="text-zinc-400 dark:text-zinc-500">
                Select text and right-click to match by style or encoding
              </p>
            </div>
            </div>

            {/* Balanced right gutter so the writing sheet stays centered on wide desktops */}
            <div aria-hidden="true" className="hidden xl:block" />
          </div>
        ) : viewMode === 'markdown' ? (
          <SourcePreview
            format="markdown"
            content={markdownOutput}
            filename={`${filenameBase}.md`}
            htmlMode={htmlPreviewMode}
            includeTitleInMd={includeTitleInMd}
            onHtmlModeChange={setHtmlPreviewMode}
            onIncludeTitleInMdChange={setIncludeTitleInMd}
            onCopy={() => void handleCopyMarkdown()}
            onDownload={handleDownloadMarkdown}
          />
        ) : (
          <SourcePreview
            format="html"
            content={htmlOutput}
            filename={`${filenameBase}.html`}
            htmlMode={htmlPreviewMode}
            includeTitleInMd={includeTitleInMd}
            onHtmlModeChange={setHtmlPreviewMode}
            onIncludeTitleInMdChange={setIncludeTitleInMd}
            onCopy={() => void handleCopyHtml(htmlPreviewMode)}
            onDownload={() => handleDownloadHtml(htmlPreviewMode)}
          />
        )}
      </main>

      {/* Drag-and-drop overlay */}
      {isDraggingFile && (
        <div
          aria-hidden="true"
          className="no-print pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/20 backdrop-blur-[2px] dark:bg-black/45"
        >
          <div className="rounded-xl border border-dashed border-blue-500 bg-white px-8 py-6 text-center shadow-lg dark:bg-zinc-900">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Drop file to open in Recto
            </p>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Supports .md, .html, and .txt
            </p>
          </div>
        </div>
      )}

      {/* Smart Right-Click Context Menu */}
      {contextMenu && (
        <ContextMenu
          menu={contextMenu}
          multiSelection={multiSelection}
          onClose={() => setContextMenu(null)}
          onSelectByStyle={handleSelectByStyle}
          onSelectByEncoding={handleSelectByEncoding}
          onBatchAction={handleBatchAction}
          onCopyMulti={() => void handleCopyMulti()}
          onClearMulti={() => setMultiSelection(null)}
          onCopy={() => void handleContextCopy()}
          onCut={() => void handleContextCut()}
          onPaste={() => void handleToolbarPaste()}
          onClearSelectionFormatting={handleClearFormatting}
        />
      )}

      {/* Floating Multi-Selection Batch Action Bar */}
      {multiSelection && viewMode === 'write' && (
        <MultiSelectionBar
          selection={multiSelection}
          onAction={handleBatchAction}
          onCopyAll={() => void handleCopyMulti()}
          onNavigate={handleNavigateMatch}
          onClear={() => setMultiSelection(null)}
        />
      )}

      {/* On-Demand Document Inspector */}
      <DocumentInspector
        open={inspectorOpen && viewMode === 'write'}
        initialTab={inspectorTab}
        encodings={docEncodings}
        styles={docStyles}
        activeKey={activeInspectorKey}
        onClose={() => setInspectorOpen(false)}
        onSelectEncoding={handleInspectorSelectEncoding}
        onSelectStyle={handleInspectorSelectStyle}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print recto-pop fixed right-5 z-50 flex items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-900 px-3.5 py-2 text-xs text-white shadow-lg dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 ${
            multiSelection && viewMode === 'write' ? 'bottom-20' : 'bottom-5'
          }`}
        >
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              onClick={toast.onAction}
              className="font-semibold text-blue-300 underline underline-offset-2 hover:text-blue-200 dark:text-blue-700 dark:hover:text-blue-800 whitespace-nowrap"
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
