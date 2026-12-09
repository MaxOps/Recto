import { Check, Code2, Copy, Download, FileCode, FileText, Loader2, Printer } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PdfPageSize } from '../types';

interface ExportPopoverProps {
  open: boolean;
  isExportingPdf: boolean;
  pdfPageSize: PdfPageSize;
  filenameBase: string;
  onClose: () => void;
  onPdfPageSizeChange: (size: PdfPageSize) => void;
  onDownloadMarkdown: () => void;
  onCopyMarkdown: () => void;
  onDownloadHtml: (mode: 'full' | 'fragment') => void;
  onCopyHtml: (mode: 'full' | 'fragment') => void;
  onDownloadPdf: () => void;
  onPrintPdf: () => void;
}

export function ExportPopover({
  open,
  isExportingPdf,
  pdfPageSize,
  filenameBase,
  onClose,
  onPdfPageSizeChange,
  onDownloadMarkdown,
  onCopyMarkdown,
  onDownloadHtml,
  onCopyHtml,
  onDownloadPdf,
  onPrintPdf,
}: ExportPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [copiedKey, setCopiedKey] = useState<'md' | 'html' | null>(null);
  const [htmlMode, setHtmlMode] = useState<'full' | 'fragment'>('full');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        const trigger = (e.target as HTMLElement).closest('[data-export-trigger="true"]');
        if (!trigger) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  const markCopied = (key: 'md' | 'html') => {
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1400);
  };

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Export document"
      className="recto-pop absolute right-0 top-full z-50 mt-2 w-[312px] rounded-xl border border-zinc-200 bg-white p-2 shadow-[0_16px_42px_-12px_rgba(0,0,0,0.16)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_18px_46px_-12px_rgba(0,0,0,0.68)]"
    >
      <div className="px-2.5 pb-1.5 pt-1 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
        Export <span className="font-mono text-zinc-600 dark:text-zinc-300">{filenameBase}</span>
      </div>

      {/* Markdown */}
      <div className="flex items-center gap-1 rounded-lg px-2 py-2 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
        <button
          type="button"
          onClick={() => {
            onDownloadMarkdown();
            onClose();
          }}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <FileText className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
              <span>Markdown</span>
              <span className="font-mono text-[11px] font-normal text-zinc-400">.md</span>
            </div>
            <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
              Clean GFM headings, lists &amp; marks
            </div>
          </div>
          <Download className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
        </button>
        <button
          type="button"
          title="Copy Markdown"
          aria-label="Copy Markdown"
          onClick={() => {
            onCopyMarkdown();
            markCopied('md');
          }}
          className="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
        >
          {copiedKey === 'md' ? (
            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {/* HTML */}
      <div className="mt-0.5 rounded-lg px-2 py-2 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              onDownloadHtml(htmlMode);
              onClose();
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <FileCode className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                <span>HTML</span>
                <span className="font-mono text-[11px] font-normal text-zinc-400">.html</span>
              </div>
              <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {htmlMode === 'full' ? 'Standalone styled UTF-8 page' : 'Clean semantic body markup'}
              </div>
            </div>
            <Download className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
          </button>
          <button
            type="button"
            title="Copy HTML"
            aria-label="Copy HTML"
            onClick={() => {
              onCopyHtml(htmlMode);
              markCopied('html');
            }}
            className="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-800 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
          >
            {copiedKey === 'html' ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
        <div className="mt-1.5 flex items-center gap-1 pl-6.5">
          <div className="inline-flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            <button
              type="button"
              onClick={() => setHtmlMode('full')}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                htmlMode === 'full'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              Full page
            </button>
            <button
              type="button"
              onClick={() => setHtmlMode('fragment')}
              className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                htmlMode === 'fragment'
                  ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
              }`}
            >
              Fragment
            </button>
          </div>
        </div>
      </div>

      {/* PDF */}
      <div className="mt-0.5 rounded-lg px-2 py-2 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/60">
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={isExportingPdf}
            onClick={onDownloadPdf}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left disabled:opacity-60"
          >
            {isExportingPdf ? (
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
            ) : (
              <Code2 className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
                <span>{isExportingPdf ? 'Rendering PDF…' : 'PDF document'}</span>
                <span className="font-mono text-[11px] font-normal text-zinc-400">.pdf</span>
              </div>
              <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Preserves styles &amp; all scripts
              </div>
            </div>
            {!isExportingPdf && <Download className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between pl-6.5">
          <div className="inline-flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {(['a4', 'letter'] as PdfPageSize[]).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => onPdfPageSizeChange(sz)}
                className={`rounded px-2 py-0.5 text-[11px] font-medium uppercase transition-colors whitespace-nowrap ${
                  pdfPageSize === sz
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                }`}
              >
                {sz}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onPrintPdf();
            }}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 whitespace-nowrap"
          >
            <Printer className="h-3 w-3" />
            Print
          </button>
        </div>
      </div>
    </div>
  );
}
