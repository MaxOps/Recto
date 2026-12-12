import { ChevronDown, History, Moon, Sun, Upload } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ContextMenu, type ContextMenuState } from './components/ContextMenu';
import { DocumentInspector } from './components/DocumentInspector';
import { EditorToolbar, type ActiveMarks } from './components/EditorToolbar';
import { ExportPopover } from './components/ExportPopover';
import { FootnoteDialog, type FootnoteDialogState } from './components/FootnoteDialog';
import { FootnoteHoverCard, type HoveredFootnoteState } from './components/FootnoteHoverCard';
import { ImportPopover } from './components/ImportPopover';
import { MultiSelectionBar } from './components/MultiSelectionBar';
import { ReferencesSection } from './components/ReferencesSection';
import { ScrollSpy } from './components/ScrollSpy';
import { SourcePreview } from './components/SourcePreview';
import { VersionDiffView, type VersionCompareMode } from './components/VersionDiffView';
import { VersionHistorySidebar } from './components/VersionHistorySidebar';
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
import { convertToWylieFormat, containsTibetan } from './lib/ewts';
import {
  computeDocumentStats,
  exportToHtmlDocument,
  exportToMarkdown,
  exportToPdf,
  slugifyFilename,
  triggerFileDownload,
} from './lib/exporters';
import {
  createFootnoteId,
  createFootnoteMarkerElement,
  extractMarkdownFootnotes,
  syncFootnoteMarkers,
} from './lib/footnotes';
import { extractHeadingsFromEditor, type HeadingItem } from './lib/headings';
import {
  PREVIOUS_SAMPLE_MARKER,
  PREVIOUS_SAMPLE_V2_MARKER,
  PREVIOUS_SAMPLE_V3_MARKER,
  SAMPLE_FOOTNOTES,
  SAMPLE_HTML,
  SAMPLE_TITLE,
} from './lib/sampleDocument';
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
import {
  areSnapshotsEqual,
  createDocumentVersion,
  type DocumentSnapshot,
} from './lib/versionHistory';
import type {
  ActiveMultiSelection,
  DocumentEncodingEntry,
  DocumentStats,
  DocumentStyleEntry,
  DocumentVersion,
  EncodingInfo,
  EncodingMatchMode,
  FootnoteEntry,
  HighlightRect,
  LanguageGroupId,
  OrderedFootnote,
  PdfPageSize,
  SheetFont,
  StyleMatchMode,
  StyleSignature,
  ViewMode,
} from './types';

const STORAGE_KEY = 'polybee_draft_v1';
const LEGACY_STORAGE_KEY = 'recto_draft_v1';
const MAX_HISTORY = 60;
const MAX_VERSIONS = 50;

interface SavedDraft {
  title: string;
  html: string;
  footnotes: Record<string, FootnoteEntry>;
  sheetFont: SheetFont;
  isDark: boolean;
  versions?: DocumentVersion[];
  nextVersionNumber?: number;
}

interface InitialDraftState extends SavedDraft {
  versions: DocumentVersion[];
  nextVersionNumber: number;
}

interface HistoryEntry {
  html: string;
  footnotes: Record<string, FootnoteEntry>;
}

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

function normalizeStoredVersions(
  rawVersions: unknown,
  fallbackSnap: DocumentSnapshot,
  storedNext?: number
): { versions: DocumentVersion[]; nextVersionNumber: number } {
  if (Array.isArray(rawVersions) && rawVersions.length > 0) {
    const valid = rawVersions
      .filter(
        (v): v is DocumentVersion =>
          Boolean(v) &&
          typeof v === 'object' &&
          typeof (v as DocumentVersion).id === 'string' &&
          typeof (v as DocumentVersion).versionNumber === 'number' &&
          typeof (v as DocumentVersion).timestamp === 'number' &&
          typeof (v as DocumentVersion).html === 'string'
      )
      .map((v) => ({
        id: v.id,
        versionNumber: v.versionNumber,
        timestamp: v.timestamp,
        title: typeof v.title === 'string' ? v.title : '',
        html: v.html,
        footnotes:
          v.footnotes && typeof v.footnotes === 'object' ? v.footnotes : {},
        summary: typeof v.summary === 'string' ? v.summary : undefined,
      }));
    if (valid.length > 0) {
      const maxNum = Math.max(...valid.map((v) => v.versionNumber));
      return {
        versions: valid.slice(-MAX_VERSIONS),
        nextVersionNumber: Math.max(storedNext ?? 1, maxNum + 1),
      };
    }
  }
  return {
    versions: [createDocumentVersion(1, fallbackSnap, 'Initial version')],
    nextVersionNumber: 2,
  };
}

function loadInitialDraft(): InitialDraftState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedDraft>;
      if (typeof parsed.html === 'string') {
        const isUntouchedV1 =
          parsed.title === SAMPLE_TITLE &&
          parsed.html.includes(PREVIOUS_SAMPLE_MARKER) &&
          parsed.html.includes('02. Working With Multiple Language Encodings');
        const isUntouchedV2 =
          parsed.title === SAMPLE_TITLE &&
          parsed.html.includes(PREVIOUS_SAMPLE_V2_MARKER) &&
          !parsed.html.includes('data-fn-id');
        const storedFootnotes =
          parsed.footnotes && typeof parsed.footnotes === 'object'
            ? (parsed.footnotes as Record<string, FootnoteEntry>)
            : {};
        const isUntouchedV3 =
          parsed.title === SAMPLE_TITLE &&
          parsed.html.includes(PREVIOUS_SAMPLE_V3_MARKER) &&
          parsed.html.includes('data-fn-id="fn-gfm"') &&
          !parsed.html.includes('lang="bo"') &&
          Object.keys(storedFootnotes).length === 5;
        const upgradeSample = isUntouchedV1 || isUntouchedV2 || isUntouchedV3;
        const resolvedTitle = typeof parsed.title === 'string' ? parsed.title : '';
        const resolvedHtml = upgradeSample ? SAMPLE_HTML : sanitizeRichHtml(parsed.html);
        const resolvedFootnotes = upgradeSample ? { ...SAMPLE_FOOTNOTES } : storedFootnotes;
        const { versions, nextVersionNumber } = upgradeSample
          ? {
              versions: [
                createDocumentVersion(
                  1,
                  { title: resolvedTitle, html: resolvedHtml, footnotes: resolvedFootnotes },
                  'Initial version'
                ),
              ],
              nextVersionNumber: 2,
            }
          : normalizeStoredVersions(
              parsed.versions,
              { title: resolvedTitle, html: resolvedHtml, footnotes: resolvedFootnotes },
              parsed.nextVersionNumber
            );
        return {
          title: resolvedTitle,
          html: resolvedHtml,
          footnotes: resolvedFootnotes,
          sheetFont:
            parsed.sheetFont === 'sans' ||
            parsed.sheetFont === 'mono' ||
            parsed.sheetFont === 'serif'
              ? parsed.sheetFont
              : 'serif',
          isDark: Boolean(parsed.isDark),
          versions,
          nextVersionNumber,
        };
      }
    }
  } catch {
    // Ignore storage read failures
  }
  const fallbackSnap: DocumentSnapshot = {
    title: SAMPLE_TITLE,
    html: SAMPLE_HTML,
    footnotes: { ...SAMPLE_FOOTNOTES },
  };
  return {
    ...fallbackSnap,
    sheetFont: 'serif',
    isDark: false,
    versions: [createDocumentVersion(1, fallbackSnap, 'Initial version')],
    nextVersionNumber: 2,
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
  const [footnotes, setFootnotes] = useState<Record<string, FootnoteEntry>>(initial.footnotes);
  const [orderedFootnotes, setOrderedFootnotes] = useState<OrderedFootnote[]>([]);
  const [hoveredFootnote, setHoveredFootnote] = useState<HoveredFootnoteState | null>(null);
  const [footnoteDialog, setFootnoteDialog] = useState<FootnoteDialogState | null>(null);
  const [sheetFont, setSheetFont] = useState<SheetFont>(initial.sheetFont);
  const [isDark, setIsDark] = useState(initial.isDark);
  const [viewMode, setViewMode] = useState<ViewMode>('write');
  const [importOpen, setImportOpen] = useState(false);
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

  const [versions, setVersions] = useState<DocumentVersion[]>(initial.versions);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);
  const [versionCompareMode, setVersionCompareMode] =
    useState<VersionCompareMode>('version');

  const editorRef = useRef<HTMLDivElement>(null);
  const overlayHostRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const mdFileInputRef = useRef<HTMLInputElement>(null);
  const htmlFileInputRef = useRef<HTMLInputElement>(null);
  const footnotesRef = useRef<Record<string, FootnoteEntry>>(initial.footnotes);
  const titleRef = useRef(initial.title);
  const htmlSnapshotRef = useRef(initial.html);
  const versionsRef = useRef<DocumentVersion[]>(initial.versions);
  const nextVersionNumberRef = useRef<number>(initial.nextVersionNumber);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const historyDebounceRef = useRef<number | null>(null);
  const versionDebounceRef = useRef<number | null>(null);

  // Undo / Redo history stack storing sanitized HTML + footnotes dictionary
  const historyRef = useRef<{ stack: HistoryEntry[]; index: number }>({
    stack: [{ html: initial.html, footnotes: initial.footnotes }],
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
    (nextHtml: string, nextFootnotes?: Record<string, FootnoteEntry>) => {
      const fns = nextFootnotes ?? footnotesRef.current;
      const h = historyRef.current;
      const cur = h.stack[h.index];
      if (
        cur &&
        cur.html === nextHtml &&
        JSON.stringify(cur.footnotes) === JSON.stringify(fns)
      ) {
        return;
      }
      const truncated = h.stack.slice(0, h.index + 1);
      truncated.push({ html: nextHtml, footnotes: { ...fns } });
      if (truncated.length > MAX_HISTORY) {
        truncated.shift();
      }
      historyRef.current = { stack: truncated, index: truncated.length - 1 };
      syncHistoryMeta();
    },
    [syncHistoryMeta]
  );

  const refreshDocumentMetrics = useCallback(
    (overrideFootnotes?: Record<string, FootnoteEntry>) => {
      const root = editorRef.current;
      if (!root) return;
      const fns = overrideFootnotes ?? footnotesRef.current;
      const ordered = syncFootnoteMarkers(root, fns);
      setOrderedFootnotes(ordered);
      const encodings = scanDocumentEncodings(root);
      const styles = scanDocumentStyles(root);
      const headings = extractHeadingsFromEditor(root);
      setDocEncodings(encodings);
      setDocStyles(styles);
      setDocHeadings(headings);
      setStats(computeDocumentStats(root, encodings.length));
    },
    []
  );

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

  const isReadMode = viewMode === 'read';
  const isDocumentView = isReadMode || viewMode === 'write';

  useEffect(() => {
    document.body.classList.toggle('bg-white', isReadMode);
    document.body.classList.toggle('bg-[#F6F6F4]', !isReadMode);
  }, [isReadMode]);

  // Keep live snapshot refs aligned and persist draft + versions to localStorage
  useEffect(() => {
    footnotesRef.current = footnotes;
  }, [footnotes]);

  useEffect(() => {
    titleRef.current = title;
  }, [title]);

  useEffect(() => {
    htmlSnapshotRef.current = htmlSnapshot;
  }, [htmlSnapshot]);

  useEffect(() => {
    versionsRef.current = versions;
  }, [versions]);

  useEffect(() => {
    try {
      const payload: SavedDraft = {
        title,
        html: htmlSnapshot,
        footnotes,
        sheetFont,
        isDark,
        versions,
        nextVersionNumber: nextVersionNumberRef.current,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [title, htmlSnapshot, footnotes, sheetFont, isDark, versions]);

  // Dismiss hover preview card smoothly on scroll
  useEffect(() => {
    if (!hoveredFootnote) return;
    const hide = () => setHoveredFootnote(null);
    window.addEventListener('scroll', hide, { passive: true });
    return () => window.removeEventListener('scroll', hide);
  }, [hoveredFootnote]);

  const isPreviewingVersion = Boolean(historyOpen && selectedVersionId);

  // Mount initial / view-switched HTML into document canvas host (Read or Write)
  useEffect(() => {
    if (!isDocumentView || isPreviewingVersion) return;
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== htmlSnapshot) {
      el.innerHTML = htmlSnapshot;
    }
    const raf = window.requestAnimationFrame(() => {
      refreshDocumentMetrics();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isDocumentView, isPreviewingVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-run metrics when fonts finish loading or theme/font changes (computed colors & font families update!)
  useEffect(() => {
    if (!isDocumentView) return;
    const raf = window.requestAnimationFrame(() => {
      refreshDocumentMetrics();
      if (multiSelection) {
        recomputeHighlights(multiSelection);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [sheetFont, isDark, viewMode, isDocumentView, refreshDocumentMetrics, recomputeHighlights, multiSelection]);

  // Keep highlight rects aligned on resize / layout changes
  useEffect(() => {
    if (!multiSelection || !isDocumentView) {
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
  }, [multiSelection, isDocumentView, recomputeHighlights]);

  const recordVersionSnapshot = useCallback(
    (snapshot: DocumentSnapshot, summary?: string): DocumentVersion | null => {
      if (versionDebounceRef.current) {
        window.clearTimeout(versionDebounceRef.current);
        versionDebounceRef.current = null;
      }
      const latest = versionsRef.current[versionsRef.current.length - 1];
      if (latest && areSnapshotsEqual(latest, snapshot)) {
        return null;
      }
      const verNum = nextVersionNumberRef.current;
      nextVersionNumberRef.current = verNum + 1;
      const created = createDocumentVersion(verNum, snapshot, summary);
      const nextList = [...versionsRef.current, created].slice(-MAX_VERSIONS);
      versionsRef.current = nextList;
      setVersions(nextList);
      return created;
    },
    []
  );

  const scheduleVersionSnapshot = useCallback(
    (snapshot: DocumentSnapshot, summary = 'Edited document') => {
      if (versionDebounceRef.current) {
        window.clearTimeout(versionDebounceRef.current);
      }
      versionDebounceRef.current = window.setTimeout(() => {
        versionDebounceRef.current = null;
        recordVersionSnapshot(snapshot, summary);
      }, 1400);
    },
    [recordVersionSnapshot]
  );

  const commitEditorChange = useCallback(
    (immediateHistory = true, overrideFootnotes?: Record<string, FootnoteEntry>) => {
      const el = editorRef.current;
      if (!el) return;
      const fns = overrideFootnotes ?? footnotesRef.current;
      if (overrideFootnotes) {
        footnotesRef.current = overrideFootnotes;
        setFootnotes(overrideFootnotes);
      }
      // Renumber inline footnote markers in place before snapshotting HTML
      const ordered = syncFootnoteMarkers(el, fns);
      setOrderedFootnotes(ordered);
      const html = el.innerHTML;
      htmlSnapshotRef.current = html;
      setHtmlSnapshot(html);
      if (immediateHistory) {
        if (historyDebounceRef.current) {
          window.clearTimeout(historyDebounceRef.current);
          historyDebounceRef.current = null;
        }
        pushHistory(html, fns);
      } else {
        if (historyDebounceRef.current) window.clearTimeout(historyDebounceRef.current);
        historyDebounceRef.current = window.setTimeout(() => {
          pushHistory(html, footnotesRef.current);
        }, 420);
      }
      scheduleVersionSnapshot(
        { title: titleRef.current, html, footnotes: fns },
        'Edited document'
      );
      const encodings = scanDocumentEncodings(el);
      const styles = scanDocumentStyles(el);
      const headings = extractHeadingsFromEditor(el);
      setDocEncodings(encodings);
      setDocStyles(styles);
      setDocHeadings(headings);
      setStats(computeDocumentStats(el, encodings.length));
    },
    [pushHistory, scheduleVersionSnapshot]
  );

  const applyHtmlProgrammatically = useCallback(
    (
      nextHtml: string,
      recordHistory = true,
      nextFootnotes?: Record<string, FootnoteEntry>,
      versionSummary?: string,
      overrideTitle?: string
    ) => {
      const clean = sanitizeRichHtml(nextHtml);
      const fns = nextFootnotes ?? footnotesRef.current;
      if (nextFootnotes) {
        footnotesRef.current = nextFootnotes;
        setFootnotes(nextFootnotes);
      }
      if (overrideTitle !== undefined) {
        titleRef.current = overrideTitle;
      }
      htmlSnapshotRef.current = clean;
      setHtmlSnapshot(clean);
      setMultiSelection(null);
      setHoveredFootnote(null);
      if (editorRef.current) {
        editorRef.current.innerHTML = clean;
      }
      if (recordHistory) {
        pushHistory(clean, fns);
      }
      if (versionSummary) {
        recordVersionSnapshot(
          { title: titleRef.current, html: clean, footnotes: fns },
          versionSummary
        );
      }
      window.requestAnimationFrame(() => {
        refreshDocumentMetrics(fns);
      });
    },
    [pushHistory, recordVersionSnapshot, refreshDocumentMetrics]
  );

  const handleUndo = useCallback(() => {
    const h = historyRef.current;
    if (h.index <= 0) return;
    h.index -= 1;
    const prev = h.stack[h.index];
    syncHistoryMeta();
    footnotesRef.current = prev.footnotes;
    htmlSnapshotRef.current = prev.html;
    setFootnotes(prev.footnotes);
    setHtmlSnapshot(prev.html);
    setMultiSelection(null);
    setHoveredFootnote(null);
    if (editorRef.current) {
      editorRef.current.innerHTML = prev.html;
    }
    scheduleVersionSnapshot(
      { title: titleRef.current, html: prev.html, footnotes: prev.footnotes },
      'Edited document'
    );
    window.requestAnimationFrame(() => refreshDocumentMetrics(prev.footnotes));
  }, [refreshDocumentMetrics, scheduleVersionSnapshot, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const h = historyRef.current;
    if (h.index >= h.stack.length - 1) return;
    h.index += 1;
    const next = h.stack[h.index];
    syncHistoryMeta();
    footnotesRef.current = next.footnotes;
    htmlSnapshotRef.current = next.html;
    setFootnotes(next.footnotes);
    setHtmlSnapshot(next.html);
    setMultiSelection(null);
    setHoveredFootnote(null);
    if (editorRef.current) {
      editorRef.current.innerHTML = next.html;
    }
    scheduleVersionSnapshot(
      { title: titleRef.current, html: next.html, footnotes: next.footnotes },
      'Edited document'
    );
    window.requestAnimationFrame(() => refreshDocumentMetrics(next.footnotes));
  }, [refreshDocumentMetrics, scheduleVersionSnapshot, syncHistoryMeta]);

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
      if (!isDocumentView) setViewMode('write');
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
    [isDocumentView]
  );

  const handleInspectorSelectStyle = useCallback(
    (sig: StyleSignature, label: string) => {
      const root = editorRef.current;
      if (!root) return;
      if (!isDocumentView) setViewMode('write');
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
    [isDocumentView]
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
      if (
        isMod &&
        e.shiftKey &&
        e.key.toLowerCase() === 'f' &&
        !inPlainInput &&
        viewMode === 'write'
      ) {
        e.preventDefault();
        const root = editorRef.current;
        const sel = window.getSelection();
        let anchorLabel: string | undefined;
        if (root && sel && sel.rangeCount > 0) {
          const r = sel.getRangeAt(0);
          if (root.contains(r.commonAncestorContainer)) {
            savedRangeRef.current = r.cloneRange();
            const txt = r.toString().trim();
            if (txt) anchorLabel = txt.length > 34 ? `${txt.slice(0, 34)}…` : txt;
          }
        }
        setFootnoteDialog({ mode: 'create', anchorLabel });
        return;
      }

      if (!multiSelection || !isDocumentView) return;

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
      if (e.key === 'F3' || (e.key === 'Enter' && !isMod)) {
        e.preventDefault();
        handleNavigateMatch(e.shiftKey ? -1 : 1);
        return;
      }

      if (viewMode !== 'write') return;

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
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    multiSelection,
    viewMode,
    isDocumentView,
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
      if (viewMode !== 'write') return;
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
              const { cleanedMarkdown, footnotes: parsedFns } =
                extractMarkdownFootnotes(plainData);
              const converted = markdownToSafeHtml(cleanedMarkdown);
              const mergedFns =
                Object.keys(parsedFns).length > 0
                  ? { ...footnotesRef.current, ...parsedFns }
                  : footnotesRef.current;
              // If the editor was previously empty, replace cleanly; otherwise append converted over prev
              const prevText = new DOMParser()
                .parseFromString(prevHtml, 'text/html')
                .body.textContent?.trim();
              if (!prevText) {
                applyHtmlProgrammatically(converted, true, mergedFns);
              } else {
                applyHtmlProgrammatically(`${prevHtml}${converted}`, true, mergedFns);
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
            const prevHtml = editorRef.current?.innerHTML || '';
            insertSanitizedHtml(plainTextToHtml(text));
            if (looksLikeMarkdown(text)) {
              showToast('Markdown syntax detected.', 'Format Markdown', () => {
                const { cleanedMarkdown, footnotes: parsedFns } =
                  extractMarkdownFootnotes(text);
                const converted = markdownToSafeHtml(cleanedMarkdown);
                const mergedFns =
                  Object.keys(parsedFns).length > 0
                    ? { ...footnotesRef.current, ...parsedFns }
                    : footnotesRef.current;
                const prevText = new DOMParser()
                  .parseFromString(prevHtml, 'text/html')
                  .body.textContent?.trim();
                if (!prevText) {
                  applyHtmlProgrammatically(converted, true, mergedFns);
                } else {
                  applyHtmlProgrammatically(`${prevHtml}${converted}`, true, mergedFns);
                }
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

  const handleContextConvertToWylie = useCallback(() => {
    if (!restoreSavedRange()) return;
    const range = savedRangeRef.current!;
    const txt = range.toString();
    if (!txt) return;
    
    // Check if text contains Tibetan characters
    if (!containsTibetan(txt)) {
      showToast('No Tibetan text found in selection');
      return;
    }
    
    const wylieText = convertToWylieFormat(txt);
    
    // Insert the Wylie conversion after the selected text
    const root = editorRef.current;
    if (!root) return;
    
    range.deleteContents();
    const template = document.createElement('template');
    template.innerHTML = sanitizeRichHtml(wylieText.replace(/\n/g, '<br>'));
    const frag = template.content;
    const lastNode = frag.lastChild;
    range.insertNode(frag);
    
    if (lastNode) {
      const after = document.createRange();
      after.setStartAfter(lastNode);
      after.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(after);
    }
    
    savedRangeRef.current = null;
    commitEditorChange(true);
    showToast('Converted to Wylie');
  }, [commitEditorChange, showToast]);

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
    const prevFns = { ...footnotesRef.current };
    setTitle('');
    applyHtmlProgrammatically('', true, {}, 'Cleared page', '');
    showToast('Page cleared', 'Undo', () => {
      setTitle(prevTitle);
      applyHtmlProgrammatically(prevHtml, true, prevFns, 'Restored cleared page', prevTitle);
      setToast(null);
    });
  }, [title, htmlSnapshot, applyHtmlProgrammatically, showToast]);

  const handleLoadSample = useCallback(() => {
    const prevTitle = title;
    const prevHtml = htmlSnapshot;
    const prevFns = { ...footnotesRef.current };
    if (!isDocumentView) setViewMode('write');
    setSelectedVersionId(null);
    setTitle(SAMPLE_TITLE);
    applyHtmlProgrammatically(
      SAMPLE_HTML,
      true,
      { ...SAMPLE_FOOTNOTES },
      'Loaded sample document',
      SAMPLE_TITLE
    );
    showToast('Loaded multilingual sample', 'Undo', () => {
      setTitle(prevTitle);
      applyHtmlProgrammatically(prevHtml, true, prevFns, 'Reverted sample load', prevTitle);
      setToast(null);
    });
  }, [isDocumentView, title, htmlSnapshot, applyHtmlProgrammatically, showToast]);

  // Footnote actions (insert, reuse, edit, remove single marker, delete reference, jump & flash)
  const flashElement = useCallback((el: HTMLElement) => {
    el.classList.remove('recto-heading-flash');
    void el.offsetWidth;
    el.classList.add('recto-heading-flash');
  }, []);

  const openInsertFootnoteDialog = useCallback((useSavedRange = false) => {
    const root = editorRef.current;
    let anchorLabel: string | undefined;
    if (useSavedRange && savedRangeRef.current && root?.contains(savedRangeRef.current.commonAncestorContainer)) {
      const txt = savedRangeRef.current.toString().trim();
      if (txt) anchorLabel = txt.length > 34 ? `${txt.slice(0, 34)}…` : txt;
    } else if (root) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const r = sel.getRangeAt(0);
        if (root.contains(r.commonAncestorContainer)) {
          savedRangeRef.current = r.cloneRange();
          const txt = r.toString().trim();
          if (txt) anchorLabel = txt.length > 34 ? `${txt.slice(0, 34)}…` : txt;
        }
      }
    }
    setHoveredFootnote(null);
    setFootnoteDialog({ mode: 'create', anchorLabel });
  }, []);

  const insertFootnoteMarkerAtCaret = useCallback(
    (fnId: string, nextFootnotes?: Record<string, FootnoteEntry>) => {
      const root = editorRef.current;
      if (!root) return;
      const marker = createFootnoteMarkerElement(fnId, orderedFootnotes.length + 1);
      root.focus();

      const sel = window.getSelection();
      let placed = false;

      if (savedRangeRef.current && root.contains(savedRangeRef.current.commonAncestorContainer)) {
        const range = savedRangeRef.current.cloneRange();
        // Insert immediately AFTER any selected phrase rather than overwriting the prose!
        range.collapse(false);
        range.insertNode(marker);
        const after = document.createRange();
        after.setStartAfter(marker);
        after.collapse(true);
        sel?.removeAllRanges();
        sel?.addRange(after);
        placed = true;
      } else if (sel && sel.rangeCount > 0 && root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        const range = sel.getRangeAt(0).cloneRange();
        range.collapse(false);
        range.insertNode(marker);
        const after = document.createRange();
        after.setStartAfter(marker);
        after.collapse(true);
        sel.removeAllRanges();
        sel.addRange(after);
        placed = true;
      }

      if (!placed) {
        const lastBlock = root.querySelector('p:last-of-type, li:last-of-type') || root;
        lastBlock.appendChild(marker);
      }

      savedRangeRef.current = null;
      commitEditorChange(true, nextFootnotes);
      flashElement(marker);
    },
    [orderedFootnotes.length, commitEditorChange, flashElement]
  );

  const handleSaveNewFootnote = useCallback(
    (data: { title?: string; text: string; url?: string }) => {
      const id = createFootnoteId();
      const nextFns: Record<string, FootnoteEntry> = {
        ...footnotesRef.current,
        [id]: { id, ...data },
      };
      insertFootnoteMarkerAtCaret(id, nextFns);
      showToast('Footnote added');
    },
    [insertFootnoteMarkerAtCaret, showToast]
  );

  const handleReuseFootnote = useCallback(
    (id: string) => {
      insertFootnoteMarkerAtCaret(id);
      const found = orderedFootnotes.find((f) => f.entry.id === id);
      showToast(found ? `Cited [${found.number}]` : 'Citation added');
    },
    [insertFootnoteMarkerAtCaret, orderedFootnotes, showToast]
  );

  const handleEditFootnoteOpen = useCallback((id: string) => {
    const entry = footnotesRef.current[id] || { id, text: '' };
    setHoveredFootnote(null);
    setFootnoteDialog({ mode: 'edit', editingEntry: entry });
  }, []);

  const handleSaveEditFootnote = useCallback(
    (id: string, data: { title?: string; text: string; url?: string }) => {
      const nextFns: Record<string, FootnoteEntry> = {
        ...footnotesRef.current,
        [id]: { id, ...data },
      };
      commitEditorChange(true, nextFns);
      showToast('Footnote updated');
    },
    [commitEditorChange, showToast]
  );

  const handleRemoveSingleMarker = useCallback(
    (markerEl: HTMLElement) => {
      if (!markerEl.isConnected) return;
      markerEl.parentNode?.removeChild(markerEl);
      setHoveredFootnote(null);
      commitEditorChange(true);
      showToast('Citation removed', 'Undo', handleUndo);
    },
    [commitEditorChange, showToast, handleUndo]
  );

  const handleDeleteFootnote = useCallback(
    (id: string) => {
      const root = editorRef.current;
      if (root) {
        root.querySelectorAll(`sup[data-fn-id="${CSS.escape(id)}"]`).forEach((el) => {
          el.parentNode?.removeChild(el);
        });
      }
      const nextFns = { ...footnotesRef.current };
      delete nextFns[id];
      setHoveredFootnote(null);
      commitEditorChange(true, nextFns);
      showToast('Footnote deleted', 'Undo', handleUndo);
    },
    [commitEditorChange, showToast, handleUndo]
  );

  const handleJumpToReference = useCallback(
    (num: number) => {
      setHoveredFootnote(null);
      const target = document.getElementById(`fn-${num}`);
      if (!target) return;
      const top = window.scrollY + target.getBoundingClientRect().top - 110;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      try {
        window.history.replaceState(null, '', `#fn-${num}`);
      } catch {
        // Ignore inside restricted frames
      }
      flashElement(target);
    },
    [flashElement]
  );

  const handleJumpToMarker = useCallback(
    (refId: string) => {
      const target = document.getElementById(refId);
      if (!target) return;
      const top = window.scrollY + target.getBoundingClientRect().top - window.innerHeight * 0.36;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      try {
        window.history.replaceState(null, '', `#${refId}`);
      } catch {
        // Ignore inside restricted frames
      }
      flashElement(target);
    },
    [flashElement]
  );

  const scheduleHoverOpen = useCallback(
    (markerEl: HTMLElement) => {
      if (hoverCloseTimerRef.current) {
        window.clearTimeout(hoverCloseTimerRef.current);
        hoverCloseTimerRef.current = null;
      }
      if (hoverOpenTimerRef.current) window.clearTimeout(hoverOpenTimerRef.current);
      const fnId = markerEl.getAttribute('data-fn-id');
      if (!fnId) return;
      hoverOpenTimerRef.current = window.setTimeout(() => {
        if (!markerEl.isConnected) return;
        const found = orderedFootnotes.find((f) => f.entry.id === fnId);
        if (!found) return;
        setHoveredFootnote({
          footnote: found,
          anchorRect: markerEl.getBoundingClientRect(),
          markerEl,
        });
      }, 100);
    },
    [orderedFootnotes]
  );

  const scheduleHoverClose = useCallback(() => {
    if (hoverOpenTimerRef.current) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current) window.clearTimeout(hoverCloseTimerRef.current);
    hoverCloseTimerRef.current = window.setTimeout(() => {
      setHoveredFootnote(null);
    }, 200);
  }, []);

  const cancelHoverClose = useCallback(() => {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  // Shared file import (.md, .html, .txt) for both Upload dropdown and drag-and-drop
  const importFile = useCallback(
    async (file: File, expectedFormat?: 'markdown' | 'html') => {
      const name = file.name.toLowerCase();
      const isMd = name.endsWith('.md') || name.endsWith('.markdown');
      const isHtml = name.endsWith('.html') || name.endsWith('.htm');
      const isTxt = name.endsWith('.txt');

      if (expectedFormat === 'markdown' && !isMd && !isTxt) {
        showToast('Choose a .md or .markdown file to import.');
        return;
      }
      if (expectedFormat === 'html' && !isHtml) {
        showToast('Choose an .html or .htm file to import.');
        return;
      }
      if (!expectedFormat && !isMd && !isHtml && !isTxt) {
        showToast('Drop a .txt, .md, or .html file to import.');
        return;
      }

      const text = await file.text();
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      setSelectedVersionId(null);
      if (expectedFormat === 'markdown' || isMd) {
        const { cleanedMarkdown, footnotes: parsedFns } = extractMarkdownFootnotes(text);
        setTitle(baseTitle);
        applyHtmlProgrammatically(
          markdownToSafeHtml(cleanedMarkdown),
          true,
          parsedFns,
          `Imported ${file.name}`,
          baseTitle
        );
      } else if (expectedFormat === 'html' || isHtml) {
        const parsed = new DOMParser().parseFromString(text, 'text/html');
        const docTitleEl = parsed.body.querySelector('h1.doc-title');
        const docTitle =
          docTitleEl?.textContent?.trim() || parsed.title?.trim() || baseTitle;
        if (docTitleEl) docTitleEl.remove();
        setTitle(docTitle);
        applyHtmlProgrammatically(
          parsed.body.innerHTML || text,
          true,
          {},
          `Imported ${file.name}`,
          docTitle
        );
      } else {
        setTitle(baseTitle);
        applyHtmlProgrammatically(
          plainTextToHtml(text),
          true,
          {},
          `Imported ${file.name}`,
          baseTitle
        );
      }
      if (!isDocumentView) setViewMode('write');
      showToast(`Imported ${file.name}`);
    },
    [isDocumentView, applyHtmlProgrammatically, showToast]
  );

  const handleDropFile = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDraggingFile(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      await importFile(file);
    },
    [importFile]
  );

  // Include References section at the bottom of the Grokipedia Scroll Spy when footnotes exist
  const scrollSpyHeadings = useMemo<HeadingItem[]>(() => {
    if (orderedFootnotes.length === 0) return docHeadings;
    return [
      ...docHeadings,
      {
        id: 'references',
        text: 'References',
        level: 2,
        parentId: null,
      },
    ];
  }, [docHeadings, orderedFootnotes.length]);

  // Derived export strings
  const filenameBase = useMemo(() => slugifyFilename(title), [title]);
  const markdownOutput = useMemo(
    () => exportToMarkdown(title, htmlSnapshot, includeTitleInMd, footnotes),
    [title, htmlSnapshot, includeTitleInMd, footnotes]
  );
  const htmlOutput = useMemo(
    () => exportToHtmlDocument(title, htmlSnapshot, sheetFont, htmlPreviewMode, footnotes),
    [title, htmlSnapshot, sheetFont, htmlPreviewMode, footnotes]
  );

  const handleDownloadMarkdown = useCallback(() => {
    const md = exportToMarkdown(title, htmlSnapshot, includeTitleInMd, footnotes);
    triggerFileDownload(md, `${filenameBase}.md`, 'text/markdown;charset=utf-8');
    showToast(`Exported ${filenameBase}.md`);
  }, [title, htmlSnapshot, includeTitleInMd, footnotes, filenameBase, showToast]);

  const handleCopyMarkdown = useCallback(async () => {
    const md = exportToMarkdown(title, htmlSnapshot, includeTitleInMd, footnotes);
    await writeClipboard(md);
    showToast('Markdown copied to clipboard');
  }, [title, htmlSnapshot, includeTitleInMd, footnotes, showToast]);

  const handleDownloadHtml = useCallback(
    (mode: 'full' | 'fragment') => {
      const out = exportToHtmlDocument(title, htmlSnapshot, sheetFont, mode, footnotes);
      triggerFileDownload(out, `${filenameBase}.html`, 'text/html;charset=utf-8');
      showToast(`Exported ${filenameBase}.html`);
    },
    [title, htmlSnapshot, sheetFont, footnotes, filenameBase, showToast]
  );

  const handleCopyHtml = useCallback(
    async (mode: 'full' | 'fragment') => {
      const out = exportToHtmlDocument(title, htmlSnapshot, sheetFont, mode, footnotes);
      await writeClipboard(out);
      showToast('HTML copied to clipboard');
    },
    [title, htmlSnapshot, sheetFont, footnotes, showToast]
  );

  const handleDownloadPdf = useCallback(async () => {
    setIsExportingPdf(true);
    try {
      await exportToPdf(title, htmlSnapshot, sheetFont, pdfPageSize, footnotes);
      setExportOpen(false);
      showToast(`Exported ${filenameBase}.pdf`);
    } catch {
      showToast('PDF export failed — try Print via browser instead.');
    } finally {
      setIsExportingPdf(false);
    }
  }, [title, htmlSnapshot, sheetFont, pdfPageSize, footnotes, filenameBase, showToast]);

  const handlePrintPdf = useCallback(() => {
    if (!isDocumentView) {
      setViewMode('write');
      window.setTimeout(() => window.print(), 180);
    } else {
      window.print();
    }
  }, [isDocumentView]);

  const currentSnapshot = useMemo<DocumentSnapshot>(
    () => ({ title, html: htmlSnapshot, footnotes }),
    [title, htmlSnapshot, footnotes]
  );

  const hasUnsavedVersionChanges = useMemo(() => {
    const latest = versions[versions.length - 1];
    if (!latest) return true;
    return !areSnapshotsEqual(latest, currentSnapshot);
  }, [versions, currentSnapshot]);

  const selectedVersionIndex = useMemo(
    () => versions.findIndex((v) => v.id === selectedVersionId),
    [versions, selectedVersionId]
  );
  const selectedVersion =
    selectedVersionIndex >= 0 ? versions[selectedVersionIndex] : null;
  const previousToSelectedVersion =
    selectedVersionIndex > 0 ? versions[selectedVersionIndex - 1] : null;

  const handleToggleHistory = useCallback(() => {
    setImportOpen(false);
    setExportOpen(false);
    setContextMenu(null);
    setHoveredFootnote(null);
    setHistoryOpen((prev) => {
      const next = !prev;
      if (next) {
        setInspectorOpen(false);
        recordVersionSnapshot(
          {
            title: titleRef.current,
            html: htmlSnapshotRef.current,
            footnotes: footnotesRef.current,
          },
          'Edited document'
        );
      } else {
        setSelectedVersionId(null);
      }
      return next;
    });
  }, [recordVersionSnapshot]);

  const handleSelectVersion = useCallback(
    (versionId: string | null) => {
      if (!versionId) {
        setSelectedVersionId(null);
        return;
      }
      setVersionCompareMode('version');
      setSelectedVersionId(versionId);
      setMultiSelection(null);
      setHoveredFootnote(null);
      if (!isDocumentView) setViewMode('write');
    },
    [isDocumentView]
  );

  const handleSaveManualSnapshot = useCallback(() => {
    const created = recordVersionSnapshot(
      {
        title: titleRef.current,
        html: htmlSnapshotRef.current,
        footnotes: footnotesRef.current,
      },
      'Manual snapshot'
    );
    if (created) {
      showToast(`Saved v${created.versionNumber}`);
    } else {
      showToast('Already up to date with latest version');
    }
  }, [recordVersionSnapshot, showToast]);

  const handleRestoreVersion = useCallback(
    (version: DocumentVersion) => {
      const prevTitle = titleRef.current;
      const prevHtml = htmlSnapshotRef.current;
      const prevFns = { ...footnotesRef.current };

      setSelectedVersionId(null);
      setHistoryOpen(false);
      setTitle(version.title);
      applyHtmlProgrammatically(
        version.html,
        true,
        version.footnotes,
        `Restored from v${version.versionNumber}`,
        version.title
      );
      const newLatest = versionsRef.current[versionsRef.current.length - 1];
      showToast(
        newLatest
          ? `Restored v${version.versionNumber} as v${newLatest.versionNumber}`
          : `Restored v${version.versionNumber}`,
        'Undo',
        () => {
          setTitle(prevTitle);
          applyHtmlProgrammatically(
            prevHtml,
            true,
            prevFns,
            'Reverted restore',
            prevTitle
          );
          setToast(null);
        }
      );
    },
    [applyHtmlProgrammatically, showToast]
  );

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
      className={`min-h-screen text-zinc-900 transition-colors duration-150 dark:bg-[#111113] dark:text-zinc-100 ${
        isReadMode ? 'bg-white' : 'bg-[#F6F6F4]'
      }`}
    >
      {/* Clean 3-Zone Top Bar */}
      <header
        className={`no-print relative z-40 border-b border-zinc-200/80 backdrop-blur-md transition-colors duration-150 dark:border-zinc-800/80 dark:bg-[#111113]/90 ${
          isReadMode ? 'bg-white/90' : 'bg-[#F6F6F4]/90'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-8 px-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setViewMode('read')}
            className="text-[17px] font-bold tracking-[-0.03em] text-zinc-900 whitespace-nowrap shrink-0 dark:text-zinc-100"
          >
            polybee
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Workspace views"
            className="flex items-center gap-6 text-[13.5px] font-medium"
          >
            {(
              [
                { id: 'read', label: 'Read' },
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
                  onClick={() => {
                    setSelectedVersionId(null);
                    setViewMode(item.id);
                  }}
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
          </nav>

          {/* Zone 3: Upload/Sample, Theme, and primary Export action */}
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="relative shrink-0">
              <button
                type="button"
                data-import-trigger="true"
                aria-haspopup="menu"
                aria-expanded={importOpen}
                onClick={() => {
                  setExportOpen(false);
                  setImportOpen((o) => !o);
                }}
                title="Load sample or upload file"
                aria-label="Load sample or upload file"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                  importOpen
                    ? 'bg-zinc-200/80 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                }`}
              >
                <Upload className="h-4 w-4" />
              </button>

              <ImportPopover
                open={importOpen}
                onClose={() => setImportOpen(false)}
                onLoadSample={handleLoadSample}
                onUploadMarkdown={() => mdFileInputRef.current?.click()}
                onUploadHtml={() => htmlFileInputRef.current?.click()}
              />

              <input
                ref={mdFileInputRef}
                type="file"
                accept=".md,.markdown,text/markdown"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void importFile(file, 'markdown');
                }}
              />
              <input
                ref={htmlFileInputRef}
                type="file"
                accept=".html,.htm,text/html"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void importFile(file, 'html');
                }}
              />
            </div>

            <button
              type="button"
              data-history-trigger="true"
              onClick={handleToggleHistory}
              title="Version history"
              aria-label="Version history"
              aria-expanded={historyOpen}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                historyOpen
                  ? 'bg-zinc-200/80 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                  : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
              }`}
            >
              <History className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative shrink-0">
              <button
                type="button"
                data-export-trigger="true"
                aria-haspopup="dialog"
                aria-expanded={exportOpen}
                onClick={() => {
                  setImportOpen(false);
                  setExportOpen((o) => !o);
                }}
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
        </div>
      </header>

      {/* Main Workspace */}
      <main className="mx-auto max-w-[1380px] px-4 pb-28 pt-7 sm:px-6 sm:pt-9">
        {isDocumentView && selectedVersion && historyOpen ? (
          <div className="xl:grid xl:grid-cols-[216px_minmax(0,820px)_216px] xl:justify-center xl:gap-10">
            <div aria-hidden="true" className="hidden xl:block" />
            <VersionDiffView
              selectedVersion={selectedVersion}
              previousVersion={previousToSelectedVersion}
              currentSnapshot={currentSnapshot}
              isLatestSelected={selectedVersionIndex === versions.length - 1}
              hasUnsavedChanges={hasUnsavedVersionChanges}
              compareMode={versionCompareMode}
              sheetFont={sheetFont}
              isReadSurface={isReadMode}
              onCompareModeChange={setVersionCompareMode}
              onRestore={handleRestoreVersion}
              onExitPreview={() => setSelectedVersionId(null)}
            />
            <div aria-hidden="true" className="hidden xl:block" />
          </div>
        ) : isDocumentView ? (
          <div className="xl:grid xl:grid-cols-[216px_minmax(0,820px)_216px] xl:justify-center xl:gap-10">
            <ScrollSpy title={title} headings={scrollSpyHeadings} readSurface={isReadMode} />

            <div className="min-w-0">
              {!isReadMode && (
                <EditorToolbar
                  canUndo={historyMeta.canUndo}
                  canRedo={historyMeta.canRedo}
                  activeMarks={activeMarks}
                  sheetFont={sheetFont}
                  isEmpty={isEmpty}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onBlockChange={handleBlockChange}
                  onToggleMark={handleToggleMark}
                  onToggleList={handleToggleList}
                  onApplyColor={handleApplyColor}
                  onApplyHighlight={handleApplyHighlight}
                  onClearFormatting={handleClearFormatting}
                  onInsertFootnote={() => openInsertFootnoteDialog(false)}
                  onSheetFontChange={setSheetFont}
                  onPasteClick={() => void handleToolbarPaste()}
                  onClearDoc={handleClearDoc}
                />
              )}

              {/* Document Sheet (bordered card in Write mode, seamless borderless white canvas in Read mode) */}
              <article
                ref={overlayHostRef}
                className={
                  isReadMode
                    ? 'print-sheet relative mx-auto min-h-[68vh] max-w-[840px] bg-white px-7 py-6 sm:px-14 sm:py-8 dark:bg-[#111113]'
                    : 'print-sheet relative mx-auto min-h-[68vh] max-w-[840px] rounded-xl border border-zinc-200/90 bg-white px-7 py-10 sm:px-14 sm:py-14 dark:border-zinc-800 dark:bg-[#18181B]'
                }
              >
                {/* Multi-selection visual highlight overlay (non-destructive) */}
                {highlightRects.length > 0 && multiSelection && (
                  <div
                    aria-hidden="true"
                    className={`no-print pointer-events-none absolute inset-0 overflow-hidden ${
                      isReadMode ? '' : 'rounded-xl'
                    }`}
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
                {isReadMode ? (
                  <h1 className="relative z-10 mb-7 w-full border-b border-zinc-100 pb-5 font-sans text-[clamp(1.65rem,3vw,2.25rem)] font-bold leading-tight tracking-[-0.03em] text-zinc-900 dark:border-zinc-800/80 dark:text-zinc-100">
                    {title.trim() || 'Untitled document'}
                  </h1>
                ) : (
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => {
                      const nextTitle = e.target.value;
                      titleRef.current = nextTitle;
                      setTitle(nextTitle);
                      scheduleVersionSnapshot(
                        {
                          title: nextTitle,
                          html: htmlSnapshotRef.current,
                          footnotes: footnotesRef.current,
                        },
                        'Edited title'
                      );
                    }}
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
                )}

                {/* Rich Document Canvas (contentEditable only in Write mode) */}
                <div
                  ref={editorRef}
                  contentEditable={!isReadMode}
                  suppressContentEditableWarning
                  spellCheck={!isReadMode}
                  role={isReadMode ? undefined : 'textbox'}
                  aria-multiline={isReadMode ? undefined : 'true'}
                  aria-label={isReadMode ? 'Document content' : 'Document body'}
                  data-empty={stats.characters === 0 ? 'true' : 'false'}
                  data-placeholder={
                    isReadMode
                      ? 'Nothing to read yet.'
                      : 'Start writing, paste formatted text, or drop a .md, .html, or .txt file here…'
                  }
                  onInput={() => {
                    if (isReadMode) return;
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
                  onKeyUp={() => {
                    if (!isReadMode) updateActiveMarks();
                  }}
                  onKeyDown={(e) => {
                    const target = e.target as HTMLElement | null;
                    const sup = target?.closest?.('sup[data-fn-id]') as HTMLElement | null;
                    if (sup && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      const fnId = sup.getAttribute('data-fn-id');
                      const found = orderedFootnotes.find((f) => f.entry.id === fnId);
                      if (found) handleJumpToReference(found.number);
                    }
                  }}
                  onMouseOver={(e) => {
                    const sup = (e.target as HTMLElement | null)?.closest?.(
                      'sup[data-fn-id]'
                    ) as HTMLElement | null;
                    if (sup) scheduleHoverOpen(sup);
                  }}
                  onMouseOut={(e) => {
                    const sup = (e.target as HTMLElement | null)?.closest?.(
                      'sup[data-fn-id]'
                    ) as HTMLElement | null;
                    if (sup) {
                      const related = e.relatedTarget as Node | null;
                      if (!related || !sup.contains(related)) {
                        scheduleHoverClose();
                      }
                    }
                  }}
                  onClick={(e) => {
                    const sup = (e.target as HTMLElement | null)?.closest?.(
                      'sup[data-fn-id]'
                    ) as HTMLElement | null;
                    if (sup) {
                      e.preventDefault();
                      const fnId = sup.getAttribute('data-fn-id');
                      const found = orderedFootnotes.find((f) => f.entry.id === fnId);
                      if (found) handleJumpToReference(found.number);
                      return;
                    }
                    if (!isReadMode) updateActiveMarks();
                  }}
                  onDoubleClick={(e) => {
                    if (isReadMode) return;
                    const sup = (e.target as HTMLElement | null)?.closest?.(
                      'sup[data-fn-id]'
                    ) as HTMLElement | null;
                    if (sup) {
                      e.preventDefault();
                      const fnId = sup.getAttribute('data-fn-id');
                      if (fnId) handleEditFootnoteOpen(fnId);
                    }
                  }}
                  className={`recto-editor relative z-10 min-h-[48vh] text-zinc-800 dark:text-zinc-200 ${
                    sheetFont === 'serif'
                      ? 'font-sheet-serif'
                      : sheetFont === 'sans'
                      ? 'font-sheet-sans'
                      : 'font-sheet-mono'
                  }`}
                />

                {/* Grokipedia-style References / Footnotes bibliography */}
                <ReferencesSection
                  footnotes={orderedFootnotes}
                  readOnly={isReadMode}
                  onJumpToMarker={handleJumpToMarker}
                  onEdit={handleEditFootnoteOpen}
                  onCiteAgain={handleReuseFootnote}
                  onDelete={handleDeleteFootnote}
                  onAddNew={() => openInsertFootnoteDialog(false)}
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
                    setHistoryOpen(false);
                    setSelectedVersionId(null);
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
                    setHistoryOpen(false);
                    setSelectedVersionId(null);
                    setInspectorTab('styles');
                    setInspectorOpen((o) => (inspectorTab === 'styles' ? !o : true));
                  }}
                  className="tabular-nums underline decoration-zinc-300 underline-offset-3 transition-colors hover:text-zinc-900 hover:decoration-zinc-500 dark:decoration-zinc-700 dark:hover:text-zinc-100"
                >
                  {docStyles.length} {docStyles.length === 1 ? 'style' : 'styles'}
                </button>
                {orderedFootnotes.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        const el = document.getElementById('references');
                        if (!el) return;
                        const top = window.scrollY + el.getBoundingClientRect().top - 104;
                        window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
                      }}
                      className="tabular-nums underline decoration-zinc-300 underline-offset-3 transition-colors hover:text-zinc-900 hover:decoration-zinc-500 dark:decoration-zinc-700 dark:hover:text-zinc-100"
                    >
                      {orderedFootnotes.length}{' '}
                      {orderedFootnotes.length === 1 ? 'footnote' : 'footnotes'}
                    </button>
                  </>
                )}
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
              Drop file to open in polybee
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
          readOnly={isReadMode}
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
          onAddFootnote={() => openInsertFootnoteDialog(true)}
          onConvertToWylie={handleContextConvertToWylie}
        />
      )}

      {/* Grokipedia-style Inline Footnote Hover Preview Card */}
      {hoveredFootnote && isDocumentView && !contextMenu && !footnoteDialog && (
        <FootnoteHoverCard
          hovered={hoveredFootnote}
          readOnly={isReadMode}
          onMouseEnter={cancelHoverClose}
          onMouseLeave={scheduleHoverClose}
          onJumpToReference={handleJumpToReference}
          onEdit={handleEditFootnoteOpen}
          onRemoveMarker={handleRemoveSingleMarker}
        />
      )}

      {/* Footnote Composer / Editor Modal */}
      {footnoteDialog && (
        <FootnoteDialog
          dialog={footnoteDialog}
          existingFootnotes={orderedFootnotes}
          onClose={() => setFootnoteDialog(null)}
          onSaveNew={handleSaveNewFootnote}
          onReuseExisting={handleReuseFootnote}
          onSaveEdit={handleSaveEditFootnote}
          onDelete={handleDeleteFootnote}
        />
      )}

      {/* Floating Multi-Selection Batch Action Bar */}
      {multiSelection && isDocumentView && (
        <MultiSelectionBar
          selection={multiSelection}
          readOnly={isReadMode}
          onAction={handleBatchAction}
          onCopyAll={() => void handleCopyMulti()}
          onNavigate={handleNavigateMatch}
          onClear={() => setMultiSelection(null)}
        />
      )}

      {/* On-Demand Document Inspector */}
      <DocumentInspector
        open={inspectorOpen && isDocumentView && !historyOpen}
        initialTab={inspectorTab}
        encodings={docEncodings}
        styles={docStyles}
        activeKey={activeInspectorKey}
        onClose={() => setInspectorOpen(false)}
        onSelectEncoding={handleInspectorSelectEncoding}
        onSelectStyle={handleInspectorSelectStyle}
      />

      {/* Version History Right Sidebar */}
      <VersionHistorySidebar
        open={historyOpen}
        versions={versions}
        selectedVersionId={selectedVersionId}
        hasUnsavedChanges={hasUnsavedVersionChanges}
        onClose={() => {
          setHistoryOpen(false);
          setSelectedVersionId(null);
        }}
        onSelectVersion={handleSelectVersion}
        onRestoreVersion={handleRestoreVersion}
        onSaveSnapshot={handleSaveManualSnapshot}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`no-print recto-pop fixed z-50 flex items-center gap-3 rounded-lg border border-zinc-200 bg-zinc-900 px-3.5 py-2 text-xs text-white shadow-lg dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 ${
            multiSelection && isDocumentView ? 'bottom-20' : 'bottom-5'
          } ${historyOpen ? 'right-5 lg:right-[348px]' : 'right-5'}`}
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
