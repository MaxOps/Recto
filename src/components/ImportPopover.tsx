import { BookOpen, FileCode, FileText } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface ImportPopoverProps {
  open: boolean;
  onClose: () => void;
  onLoadSample: () => void;
  onUploadMarkdown: () => void;
  onUploadHtml: () => void;
}

export function ImportPopover({
  open,
  onClose,
  onLoadSample,
  onUploadMarkdown,
  onUploadHtml,
}: ImportPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        const trigger = (e.target as HTMLElement).closest('[data-import-trigger="true"]');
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

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Open or import document"
      className="recto-pop absolute right-0 top-full z-50 mt-2 w-[276px] rounded-xl border border-zinc-200 bg-white p-1.5 shadow-[0_16px_42px_-12px_rgba(0,0,0,0.16)] dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-[0_18px_46px_-12px_rgba(0,0,0,0.68)]"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onLoadSample();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70"
      >
        <BookOpen className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
            Load sample document
          </div>
          <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Polyglot scripts &amp; footnotes demo
          </div>
        </div>
      </button>

      <div className="my-1 border-t border-zinc-100 dark:border-zinc-800" />

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onUploadMarkdown();
        }}
        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70"
      >
        <FileText className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
            <span>Upload Markdown</span>
            <span className="font-mono text-[11px] font-normal text-zinc-400">.md</span>
          </div>
          <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Import headings, lists &amp; footnotes
          </div>
        </div>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onUploadHtml();
        }}
        className="mt-0.5 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-zinc-100/80 dark:hover:bg-zinc-800/70"
      >
        <FileCode className="h-4 w-4 shrink-0 text-zinc-500 dark:text-zinc-400" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-zinc-900 dark:text-zinc-100">
            <span>Upload HTML</span>
            <span className="font-mono text-[11px] font-normal text-zinc-400">.html</span>
          </div>
          <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Import page body, styles &amp; title
          </div>
        </div>
      </button>
    </div>
  );
}
