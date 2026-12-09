import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';
import TurndownService from 'turndown';
import type { DocumentStats, FootnoteEntry, PdfPageSize, SheetFont } from '../types';
import { backlinkLetter, collectOrderedFootnotesFromHtml, formatUrlHostname } from './footnotes';
import { addHeadingIdsToHtml } from './headings';
import { escapeHtml, sanitizeRichHtml } from './sanitize';

function createTurndown(): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**',
  });

  // Strikethrough
  td.addRule('strikethrough', {
    filter: ['del', 's', 'strike' as keyof HTMLElementTagNameMap],
    replacement: (content) => (content.trim() ? `~~${content}~~` : ''),
  });

  // Highlight / mark -> ==text== (Obsidian / Extended Markdown)
  td.addRule('highlight', {
    filter: ['mark'],
    replacement: (content) => (content.trim() ? `==${content}==` : ''),
  });

  // Underline -> <u>text</u>
  td.addRule('underline', {
    filter: ['u'],
    replacement: (content) => (content.trim() ? `<u>${content}</u>` : ''),
  });

  // Preserve bold/italic from inline style spans (e.g. pasted from Google Docs / Word)
  td.addRule('styledSpan', {
    filter: (node) => {
      if (node.nodeName !== 'SPAN') return false;
      const el = node as HTMLElement;
      const fw = el.style.fontWeight;
      const fs = el.style.fontStyle;
      const deco = el.style.textDecoration || el.style.textDecorationLine || '';
      return (
        fw === 'bold' ||
        parseInt(fw, 10) >= 600 ||
        fs === 'italic' ||
        deco.includes('line-through')
      );
    },
    replacement: (content, node) => {
      if (!content.trim()) return content;
      const el = node as HTMLElement;
      let out = content;
      const deco = el.style.textDecoration || el.style.textDecorationLine || '';
      if (deco.includes('line-through')) out = `~~${out}~~`;
      if (el.style.fontStyle === 'italic') out = `*${out}*`;
      const fw = el.style.fontWeight;
      if (fw === 'bold' || parseInt(fw, 10) >= 600) out = `**${out}**`;
      return out;
    },
  });

  // Tables (GFM pipe tables)
  td.addRule('table', {
    filter: 'table',
    replacement: (_content, node) => {
      const table = node as HTMLTableElement;
      const rows = Array.from(table.querySelectorAll('tr'));
      if (rows.length === 0) return '';

      const matrix = rows.map((row) =>
        Array.from(row.querySelectorAll('th, td')).map((cell) =>
          (cell.textContent || '').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim()
        )
      );
      const colCount = Math.max(...matrix.map((r) => r.length), 1);
      const normalized = matrix.map((r) => {
        const padded = [...r];
        while (padded.length < colCount) padded.push('');
        return padded;
      });

      const header = `| ${normalized[0].join(' | ')} |`;
      const divider = `| ${normalized[0].map(() => '---').join(' | ')} |`;
      const body = normalized.slice(1).map((r) => `| ${r.join(' | ')} |`);
      return `\n\n${[header, divider, ...body].join('\n')}\n\n`;
    },
  });

  // Inline footnote markers -> [^n]
  td.addRule('footnoteRef', {
    filter: (node) =>
      node.nodeName === 'SUP' && Boolean((node as HTMLElement).getAttribute('data-fn-num')),
    replacement: (_content, node) => {
      const num = (node as HTMLElement).getAttribute('data-fn-num');
      return num ? `[^${num}]` : '';
    },
  });

  return td;
}

export function slugifyFilename(title: string): string {
  const cleaned = title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'untitled-document';
}

export function exportToMarkdown(
  title: string,
  html: string,
  includeTitle = true,
  footnotes: Record<string, FootnoteEntry> = {}
): string {
  const clean = sanitizeRichHtml(html);
  const { processedHtml, ordered } = collectOrderedFootnotesFromHtml(clean, footnotes);
  const td = createTurndown();
  const bodyMd = td.turndown(processedHtml).replace(/\n{3,}/g, '\n\n').trim();
  const trimmedTitle = title.trim();

  let docMd = bodyMd;
  if (includeTitle && trimmedTitle && !bodyMd.startsWith(`# ${trimmedTitle}`)) {
    docMd = bodyMd ? `# ${trimmedTitle}\n\n${bodyMd}` : `# ${trimmedTitle}`;
  }

  if (ordered.length > 0) {
    const defs = ordered
      .map(({ number, entry }) => {
        const parts: string[] = [];
        if (entry.title) parts.push(`**${entry.title}**`);
        if (entry.text && entry.text !== entry.title) {
          parts.push(entry.text.replace(/\s+/g, ' ').trim());
        }
        if (entry.url) parts.push(entry.url);
        return `[^${number}]: ${parts.join('. ').replace(/\.\. /g, '. ')}`;
      })
      .join('\n');
    docMd = docMd ? `${docMd}\n\n${defs}` : defs;
  }

  return docMd ? `${docMd}\n` : '';
}

function getFontStackCss(font: SheetFont): { body: string; size: string } {
  switch (font) {
    case 'sans':
      return {
        body: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans JP", "Noto Sans SC", "Noto Sans Arabic", "Noto Serif Tibetan", "Kailasa", "Microsoft Himalaya", sans-serif',
        size: '15.5px',
      };
    case 'mono':
      return {
        body: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Noto Serif Tibetan", monospace',
        size: '14px',
      };
    case 'serif':
    default:
      return {
        body: '"Source Serif 4", Georgia, Cambria, "Times New Roman", "Noto Serif JP", "Noto Serif SC", "Noto Serif Tibetan", "Kailasa", "Microsoft Himalaya", serif',
        size: '17px',
      };
  }
}

export function formatHtmlFragment(alreadySanitizedHtml: string): string {
  // Light, readable pretty-printing for block-level tags
  return alreadySanitizedHtml
    .replace(/></g, '>\n<')
    .replace(
      /\n(<\/?(?:strong|b|em|i|u|s|del|code|a|span|mark|sub|sup|small)\b[^>]*>)/g,
      '$1'
    )
    .replace(
      /(<\/?(?:strong|b|em|i|u|s|del|code|a|span|mark|sub|sup|small)\b[^>]*>)\n/g,
      '$1'
    )
    .trim();
}

function renderExportedFootnotesHtml(
  processedHtml: string,
  ordered: ReturnType<typeof collectOrderedFootnotesFromHtml>['ordered']
): { bodyHtml: string; sectionHtml: string } {
  if (typeof DOMParser === 'undefined' || ordered.length === 0) {
    return { bodyHtml: processedHtml, sectionHtml: '' };
  }

  const doc = new DOMParser().parseFromString(`<div>${processedHtml}</div>`, 'text/html');
  const container = doc.body.firstElementChild as HTMLElement | null;
  if (!container) return { bodyHtml: processedHtml, sectionHtml: '' };

  container.querySelectorAll('sup[data-fn-num]').forEach((sup) => {
    const num = sup.getAttribute('data-fn-num') || '1';
    const refId = sup.getAttribute('data-fn-refid') || `fnref-${num}`;
    const replacement = doc.createElement('sup');
    replacement.setAttribute('class', 'fn-ref');
    replacement.setAttribute('id', refId);
    const link = doc.createElement('a');
    link.setAttribute('href', `#fn-${num}`);
    link.textContent = `[${num}]`;
    replacement.appendChild(link);
    sup.parentNode?.replaceChild(replacement, sup);
  });

  const items = ordered
    .map(({ number, entry, refIds }) => {
      const titleHtml = entry.title
        ? entry.url
          ? `<a href="${escapeHtml(entry.url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(entry.title)}</strong></a>${entry.text && entry.text !== entry.title ? '. ' : ''}`
          : `<strong>${escapeHtml(entry.title)}</strong>${entry.text && entry.text !== entry.title ? '. ' : ''}`
        : '';
      const textHtml =
        entry.text && entry.text !== entry.title ? escapeHtml(entry.text) : '';
      const urlOnlyHtml =
        entry.url && !entry.title
          ? ` <a href="${escapeHtml(entry.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(formatUrlHostname(entry.url) || entry.url)}</a>`
          : '';
      const backlinks =
        refIds.length === 1
          ? ` <a class="fn-back" href="#${escapeHtml(refIds[0])}" aria-label="Back to reference ${number}">↩</a>`
          : refIds.length > 1
          ? ` <span class="fn-back">↩ ${refIds
              .map(
                (rid, i) =>
                  `<a href="#${escapeHtml(rid)}">${backlinkLetter(i)}</a>`
              )
              .join(' ')}</span>`
          : '';
      return `  <li id="fn-${number}">${titleHtml}${textHtml}${urlOnlyHtml}${backlinks}</li>`;
    })
    .join('\n');

  const sectionHtml = `<section id="references" class="footnotes">\n  <h2>References</h2>\n  <ol>\n${items}\n  </ol>\n</section>`;
  return { bodyHtml: container.innerHTML, sectionHtml };
}

export function exportToHtmlDocument(
  title: string,
  html: string,
  font: SheetFont,
  mode: 'full' | 'fragment' = 'full',
  footnotes: Record<string, FootnoteEntry> = {}
): string {
  const sanitized = addHeadingIdsToHtml(sanitizeRichHtml(html));
  const { processedHtml, ordered } = collectOrderedFootnotesFromHtml(sanitized, footnotes);
  const { bodyHtml, sectionHtml } = renderExportedFootnotesHtml(processedHtml, ordered);

  const combinedFragment = sectionHtml
    ? `${formatHtmlFragment(bodyHtml)}\n\n${sectionHtml}`
    : formatHtmlFragment(bodyHtml);

  if (mode === 'fragment') {
    const heading = title.trim() ? `<h1>${escapeHtml(title.trim())}</h1>\n` : '';
    return `${heading}${combinedFragment}\n`;
  }

  const safeTitle = escapeHtml(title.trim() || 'Untitled');
  const { body: fontStack, size: fontSize } = getFontStackCss(font);
  const prettyBody = combinedFragment
    .split('\n')
    .map((line) => `      ${line}`)
    .join('\n');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle}</title>
    <style>
      :root { color-scheme: light; }
      * { box-sizing: border-box; }
      body {
        margin: 0;
        padding: 48px 24px 80px;
        background: #ffffff;
        color: #18181b;
        font-family: ${fontStack};
        font-size: ${fontSize};
        line-height: 1.75;
        -webkit-font-smoothing: antialiased;
      }
      main {
        max-width: 720px;
        margin: 0 auto;
      }
      .doc-title {
        font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 2.15rem;
        line-height: 1.2;
        font-weight: 700;
        letter-spacing: -0.03em;
        margin: 0 0 1.75rem;
        padding-bottom: 1.25rem;
        border-bottom: 1px solid #e4e4e7;
      }
      h1, h2, h3, h4 {
        font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-weight: 600;
        letter-spacing: -0.02em;
        line-height: 1.3;
        margin: 1.65rem 0 0.6rem;
      }
      h1 { font-size: 1.75rem; font-weight: 700; }
      h2 { font-size: 1.35rem; }
      h3 { font-size: 1.1rem; }
      p { margin: 0 0 1rem; }
      ul, ol { margin: 0 0 1rem; padding-left: 1.5rem; }
      li { margin-bottom: 0.3rem; }
      blockquote {
        margin: 1.25rem 0;
        padding: 0.9rem 1.25rem;
        border: 1px solid #e4e4e7;
        border-radius: 8px;
        background: #fafafa;
        color: #3f3f46;
        font-style: italic;
      }
      code {
        font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.85em;
        background: #f4f4f5;
        padding: 0.12em 0.36em;
        border-radius: 4px;
      }
      pre {
        font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 0.84rem;
        line-height: 1.65;
        background: #fafafa;
        border: 1px solid #e4e4e7;
        border-radius: 8px;
        padding: 1rem 1.15rem;
        overflow-x: auto;
      }
      pre code { background: transparent; padding: 0; }
      mark {
        background: #fef08a;
        color: #18181b;
        padding: 0.04em 0.14em;
        border-radius: 3px;
      }
      a { color: #2563eb; text-underline-offset: 2px; }
      hr { border: 0; border-top: 1px solid #e4e4e7; margin: 1.75rem 0; }
      table { width: 100%; border-collapse: collapse; margin: 1.25rem 0; }
      th, td { border: 1px solid #e4e4e7; padding: 0.5rem 0.75rem; text-align: left; }
      th { background: #fafafa; font-weight: 600; }
      sup.fn-ref { font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 0.7em; line-height: 1; margin-left: 1px; }
      sup.fn-ref a { color: #52525b; text-decoration: none; }
      sup.fn-ref a:hover { color: #2563eb; text-decoration: underline; }
      section.footnotes { margin-top: 3rem; padding-top: 1.5rem; border-top: 1px solid #e4e4e7; font-size: 0.86rem; line-height: 1.6; color: #3f3f46; }
      section.footnotes h2 { font-size: 1.1rem; margin: 0 0 0.85rem; color: #18181b; }
      section.footnotes ol { padding-left: 1.35rem; margin: 0; }
      section.footnotes li { margin-bottom: 0.5rem; }
      section.footnotes .fn-back { color: #71717a; text-decoration: none; font-size: 0.85em; margin-left: 4px; }
      section.footnotes .fn-back a { color: #52525b; text-decoration: none; font-style: italic; }
      section.footnotes .fn-back:hover, section.footnotes .fn-back a:hover { color: #2563eb; text-decoration: underline; }
      @media print {
        body { padding: 0; }
        main { max-width: 100%; }
      }
    </style>
  </head>
  <body>
    <main>
${title.trim() ? `      <h1 class="doc-title">${safeTitle}</h1>\n` : ''}${prettyBody}
    </main>
  </body>
</html>
`;
}

export function triggerFileDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates a crisp, multi-page Unicode-safe PDF file (.pdf) supporting all browser-rendered
 * scripts (CJK, Arabic RTL, Cyrillic, Greek, Devanagari, Emoji) and inline rich formatting.
 */
export async function exportToPdf(
  title: string,
  html: string,
  font: SheetFont,
  pageSize: PdfPageSize = 'a4',
  footnotes: Record<string, FootnoteEntry> = {}
): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }

  const pageWidthMm = pageSize === 'letter' ? 215.9 : 210;
  const pageHeightMm = pageSize === 'letter' ? 279.4 : 297;
  const marginMm = 18;
  const contentWidthMm = pageWidthMm - marginMm * 2;
  const contentHeightMm = pageHeightMm - marginMm * 2;

  // Render width in CSS pixels corresponding to clean editorial measure (~680px)
  const renderWidthPx = 680;
  const { body: fontStack, size: fontSize } = getFontStackCss(font);
  const { processedHtml: cleanHtml, ordered: orderedFootnotes } =
    collectOrderedFootnotesFromHtml(sanitizeRichHtml(html), footnotes);

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = `${renderWidthPx}px`;
  host.style.backgroundColor = '#ffffff';
  host.style.color = '#18181b';
  host.style.padding = '8px 4px 16px';
  host.style.fontFamily = fontStack;
  host.style.fontSize = fontSize;
  host.style.lineHeight = '1.72';
  host.style.boxSizing = 'border-box';

  const styleTag = document.createElement('style');
  styleTag.textContent = `
    .pdf-root * { box-sizing: border-box; }
    .pdf-title {
      font-family: "Plus Jakarta Sans", system-ui, sans-serif;
      font-size: 30px;
      line-height: 1.22;
      font-weight: 700;
      letter-spacing: -0.025em;
      color: #18181b;
      margin: 0 0 22px 0;
      padding-bottom: 14px;
      border-bottom: 1px solid #e4e4e7;
    }
    .pdf-body h1, .pdf-body h2, .pdf-body h3, .pdf-body h4 {
      font-family: "Plus Jakarta Sans", system-ui, sans-serif;
      color: #18181b;
      font-weight: 600;
      line-height: 1.3;
      margin: 24px 0 8px;
    }
    .pdf-body h1 { font-size: 26px; font-weight: 700; }
    .pdf-body h2 { font-size: 20px; }
    .pdf-body h3 { font-size: 17px; }
    .pdf-body > :first-child { margin-top: 0; }
    .pdf-body p { margin: 0 0 13px; }
    .pdf-body ul, .pdf-body ol { margin: 0 0 14px; padding-left: 24px; }
    .pdf-body ul { list-style-type: disc; }
    .pdf-body ol { list-style-type: decimal; }
    .pdf-body li { margin-bottom: 4px; }
    .pdf-body blockquote {
      margin: 16px 0;
      padding: 12px 18px;
      border: 1px solid #e4e4e7;
      border-radius: 6px;
      background-color: #fafafa;
      color: #3f3f46;
      font-style: italic;
    }
    .pdf-body code {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 0.85em;
      background-color: #f4f4f5;
      color: #18181b;
      padding: 1px 5px;
      border-radius: 3px;
    }
    .pdf-body pre {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 13px;
      line-height: 1.6;
      background-color: #fafafa;
      border: 1px solid #e4e4e7;
      border-radius: 6px;
      padding: 12px 16px;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 14px 0;
    }
    .pdf-body pre code { background: transparent; padding: 0; }
    .pdf-body mark {
      background-color: #fef08a;
      color: #18181b;
      padding: 0 2px;
      border-radius: 2px;
    }
    .pdf-body a { color: #2563eb; text-decoration: underline; }
    .pdf-body hr { border: 0; border-top: 1px solid #e4e4e7; margin: 22px 0; }
    .pdf-body table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    .pdf-body th, .pdf-body td { border: 1px solid #e4e4e7; padding: 7px 10px; text-align: left; }
    .pdf-body th { background-color: #fafafa; font-weight: 600; }
    .pdf-body sup.recto-fn-ref {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 0.68em;
      font-weight: 500;
      color: #52525b;
      vertical-align: super;
      line-height: 1;
      margin-left: 1px;
    }
    .pdf-refs {
      margin-top: 34px;
      padding-top: 18px;
      border-top: 1px solid #e4e4e7;
      font-size: 12px;
      line-height: 1.55;
      color: #3f3f46;
    }
    .pdf-refs h2 {
      font-family: "Plus Jakarta Sans", system-ui, sans-serif;
      font-size: 15px;
      font-weight: 600;
      color: #18181b;
      margin: 0 0 12px;
    }
    .pdf-refs ol {
      margin: 0;
      padding-left: 20px;
      list-style-type: decimal;
    }
    .pdf-refs li {
      margin-bottom: 7px;
      padding-left: 3px;
    }
    .pdf-refs .pdf-ref-title {
      font-weight: 600;
      color: #18181b;
    }
    .pdf-refs .pdf-ref-url {
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 10.5px;
      color: #52525b;
      word-break: break-all;
    }
  `;
  host.appendChild(styleTag);

  const rootDiv = document.createElement('div');
  rootDiv.className = 'pdf-root';
  if (title.trim()) {
    const h1 = document.createElement('h1');
    h1.className = 'pdf-title';
    h1.textContent = title.trim();
    rootDiv.appendChild(h1);
  }
  const bodyDiv = document.createElement('div');
  bodyDiv.className = 'pdf-body';
  bodyDiv.innerHTML = cleanHtml;
  rootDiv.appendChild(bodyDiv);

  if (orderedFootnotes.length > 0) {
    const refsSection = document.createElement('section');
    refsSection.className = 'pdf-refs';
    const heading = document.createElement('h2');
    heading.textContent = 'References';
    refsSection.appendChild(heading);

    const ol = document.createElement('ol');
    for (const { entry } of orderedFootnotes) {
      const li = document.createElement('li');
      if (entry.title) {
        const strong = document.createElement('span');
        strong.className = 'pdf-ref-title';
        strong.textContent =
          entry.text && entry.text !== entry.title ? `${entry.title}. ` : entry.title;
        li.appendChild(strong);
      }
      if (entry.text && entry.text !== entry.title) {
        li.appendChild(document.createTextNode(entry.text));
      }
      if (entry.url) {
        li.appendChild(document.createTextNode(' '));
        const urlSpan = document.createElement('span');
        urlSpan.className = 'pdf-ref-url';
        urlSpan.textContent = entry.url;
        li.appendChild(urlSpan);
      }
      ol.appendChild(li);
    }
    refsSection.appendChild(ol);
    rootDiv.appendChild(refsSection);
  }

  host.appendChild(rootDiv);
  document.body.appendChild(host);

  try {
    const scale = 2;
    const canvas = await html2canvas(host, {
      scale,
      backgroundColor: '#ffffff',
      useCORS: true,
      logging: false,
      windowWidth: renderWidthPx,
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: pageSize,
      compress: true,
    });

    const pxPerMm = canvas.width / contentWidthMm;
    const pageSliceHeightPx = Math.floor(contentHeightMm * pxPerMm);

    // Find clean whitespace row breaks near page boundaries to avoid slicing lines in half
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const findSafeBreakY = (idealY: number, minY: number): number => {
      if (!ctx || idealY >= canvas.height) return canvas.height;
      const searchWindow = Math.min(140 * scale, idealY - minY);
      const startY = Math.max(minY, idealY - searchWindow);
      const rowData = ctx.getImageData(0, startY, canvas.width, idealY - startY).data;
      const stride = canvas.width * 4;

      for (let y = idealY - 1; y >= startY; y--) {
        const localRow = (y - startY) * stride;
        let rowIsWhite = true;
        for (let x = 0; x < stride; x += 16) {
          if (
            rowData[localRow + x] < 248 ||
            rowData[localRow + x + 1] < 248 ||
            rowData[localRow + x + 2] < 248
          ) {
            rowIsWhite = false;
            break;
          }
        }
        if (rowIsWhite) return y;
      }
      return idealY;
    };

    let cursorY = 0;
    let pageIndex = 0;
    const sliceCanvas = document.createElement('canvas');
    const sliceCtx = sliceCanvas.getContext('2d');

    while (cursorY < canvas.height) {
      const idealEnd = Math.min(canvas.height, cursorY + pageSliceHeightPx);
      const sliceEnd =
        idealEnd < canvas.height
          ? findSafeBreakY(idealEnd, cursorY + Math.floor(pageSliceHeightPx * 0.6))
          : canvas.height;
      const sliceHeight = Math.max(1, sliceEnd - cursorY);

      sliceCanvas.width = canvas.width;
      sliceCanvas.height = sliceHeight;
      if (sliceCtx) {
        sliceCtx.fillStyle = '#ffffff';
        sliceCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
        sliceCtx.drawImage(
          canvas,
          0,
          cursorY,
          canvas.width,
          sliceHeight,
          0,
          0,
          canvas.width,
          sliceHeight
        );
      }

      const imgData = sliceCanvas.toDataURL('image/png');
      const sliceHeightMm = sliceHeight / pxPerMm;

      if (pageIndex > 0) pdf.addPage(pageSize, 'portrait');
      pdf.addImage(imgData, 'PNG', marginMm, marginMm, contentWidthMm, sliceHeightMm);

      cursorY = sliceEnd;
      pageIndex++;
    }

    const filename = `${slugifyFilename(title)}.pdf`;
    pdf.save(filename);
  } finally {
    document.body.removeChild(host);
  }
}

export function computeDocumentStats(
  root: HTMLElement | null,
  scriptCount: number
): DocumentStats {
  if (!root) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      readingMinutes: 0,
      scriptCount: 0,
    };
  }

  const text = (root.innerText || root.textContent || '').replace(/\u00A0/g, ' ').trim();
  if (!text) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      paragraphs: 0,
      readingMinutes: 0,
      scriptCount: 0,
    };
  }

  // Count CJK characters individually as word equivalents + whitespace-separated tokens for other scripts
  const cjkMatches = text.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g) || [];
  const withoutCjk = text.replace(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g, ' ');
  const latinWords = withoutCjk
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  const words = latinWords.length + cjkMatches.length;

  const characters = Array.from(text).length;
  const charactersNoSpaces = Array.from(text.replace(/\s+/g, '')).length;

  const blockEls = root.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, blockquote, pre');
  let paragraphs = 0;
  blockEls.forEach((el) => {
    if ((el.textContent || '').trim().length > 0) paragraphs++;
  });
  if (paragraphs === 0 && text.length > 0) paragraphs = 1;

  const readingMinutes = words > 0 ? Math.max(1, Math.ceil(words / 220)) : 0;

  return {
    words,
    characters,
    charactersNoSpaces,
    paragraphs,
    readingMinutes,
    scriptCount,
  };
}
