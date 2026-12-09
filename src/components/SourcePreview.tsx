import { Check, Copy, Download } from 'lucide-react';
import { useMemo, useState } from 'react';
import { tokenizeHtml, type HtmlTokenType } from '../lib/htmlHighlight';

const HTML_TOKEN_CLASSES: Record<Exclude<HtmlTokenType, 'text'>, string> = {
  bracket: 'text-zinc-400 dark:text-zinc-500',
  tag: 'text-blue-700 dark:text-sky-400',
  attrName: 'text-violet-700 dark:text-violet-400',
  attrValue: 'text-emerald-700 dark:text-emerald-400',
  punct: 'text-zinc-400 dark:text-zinc-500',
  comment: 'italic text-zinc-400 dark:text-zinc-500',
  doctype: 'font-medium text-amber-700 dark:text-amber-400',
  entity: 'text-amber-700 dark:text-amber-300',
  cssValue: 'text-cyan-700 dark:text-cyan-300',
};

interface SourcePreviewProps {
  format: 'markdown' | 'html';
  content: string;
  filename: string;
  htmlMode: 'full' | 'fragment';
  includeTitleInMd: boolean;
  onHtmlModeChange: (mode: 'full' | 'fragment') => void;
  onIncludeTitleInMdChange: (val: boolean) => void;
  onCopy: () => void;
  onDownload: () => void;
}

export function SourcePreview({
  format,
  content,
  filename,
  htmlMode,
  includeTitleInMd,
  onHtmlModeChange,
  onIncludeTitleInMdChange,
  onCopy,
  onDownload,
}: SourcePreviewProps) {
  const [copied, setCopied] = useState(false);
  const lineCount = content ? content.split('\n').length : 0;
  const byteCount = new TextEncoder().encode(content).length;
  const formattedBytes =
    byteCount >= 1024 ? `${(byteCount / 1024).toFixed(1)} KB` : `${byteCount} B`;

  const htmlTokens = useMemo(
    () => (format === 'html' && content.trim() ? tokenizeHtml(content) : null),
    [format, content]
  );

  const handleCopy = () => {
    onCopy();
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="mx-auto max-w-[840px]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200/90 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="font-mono font-medium text-zinc-800 dark:text-zinc-200">{filename}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{lineCount} lines</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formattedBytes}</span>
          <span aria-hidden="true">·</span>
          <span>UTF-8</span>
        </div>

        <div className="flex items-center gap-2">
          {format === 'html' ? (
            <div className="flex items-center rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800">
              <button
                type="button"
                onClick={() => onHtmlModeChange('full')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  htmlMode === 'full'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                Full page
              </button>
              <button
                type="button"
                onClick={() => onHtmlModeChange('fragment')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  htmlMode === 'fragment'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-700 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400'
                }`}
              >
                Fragment
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300 select-none">
              <input
                type="checkbox"
                checked={includeTitleInMd}
                onChange={(e) => onIncludeTitleInMdChange(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-zinc-300 accent-blue-600"
              />
              <span className="whitespace-nowrap">Include title</span>
            </label>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-medium text-zinc-700 whitespace-nowrap shrink-0 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>

          <button
            type="button"
            onClick={onDownload}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </button>
        </div>
      </div>

      <div className="min-h-[68vh] rounded-xl border border-zinc-200/90 bg-white px-7 py-8 sm:px-12 sm:py-10 dark:border-zinc-800 dark:bg-zinc-900">
        {content.trim() ? (
          <pre className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] overflow-x-hidden font-mono text-[13px] leading-[1.72] text-zinc-800 dark:text-zinc-200">
            <code>
              {htmlTokens
                ? htmlTokens.map((tok, idx) =>
                    tok.type === 'text' ? (
                      tok.value
                    ) : (
                      <span key={idx} className={HTML_TOKEN_CLASSES[tok.type]}>
                        {tok.value}
                      </span>
                    )
                  )
                : content}
            </code>
          </pre>
        ) : (
          <p className="text-sm text-zinc-400 dark:text-zinc-500">
            Nothing to export yet. Switch to Write and paste or type some text.
          </p>
        )}
      </div>
    </div>
  );
}
