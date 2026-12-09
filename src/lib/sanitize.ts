import DOMPurify from 'dompurify';
import { marked } from 'marked';

const ALLOWED_TAGS = [
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'div',
  'br',
  'hr',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'strike',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'span',
  'mark',
  'sub',
  'sup',
  'small',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'font',
];

const ALLOWED_ATTR = [
  'href',
  'title',
  'style',
  'lang',
  'dir',
  'color',
  'face',
  'size',
  'colspan',
  'rowspan',
  'data-fn-id',
  'class',
  'contenteditable',
];

const ALLOWED_CSS_PROPS = new Set([
  'color',
  'background-color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'text-decoration',
  'text-decoration-line',
  'text-align',
  'direction',
  'letter-spacing',
]);

let hooksConfigured = false;

function ensurePurifyHooks() {
  if (hooksConfigured) return;
  hooksConfigured = true;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof HTMLElement)) return;

    // Strictly restrict footnote marker attributes to <sup data-fn-id="fn-...">
    const fnId = node.getAttribute('data-fn-id');
    if (node.tagName === 'SUP' && fnId && /^fn-[a-z0-9_-]{1,40}$/i.test(fnId)) {
      node.setAttribute('class', 'recto-fn-ref');
      node.setAttribute('contenteditable', 'false');
    } else {
      node.removeAttribute('data-fn-id');
      node.removeAttribute('class');
      node.removeAttribute('contenteditable');
    }

    // Enforce safe href schemes only
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') || '';
      const trimmed = href.trim();
      const safe =
        trimmed.startsWith('http://') ||
        trimmed.startsWith('https://') ||
        trimmed.startsWith('mailto:') ||
        trimmed.startsWith('#');
      if (!safe) {
        node.removeAttribute('href');
      } else {
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }

    // Filter inline CSS properties strictly to safe typographic properties
    const rawStyle = node.getAttribute('style');
    if (rawStyle) {
      const kept: string[] = [];
      const declarations = rawStyle.split(';');
      for (const decl of declarations) {
        const colonIdx = decl.indexOf(':');
        if (colonIdx === -1) continue;
        const prop = decl.slice(0, colonIdx).trim().toLowerCase();
        const val = decl.slice(colonIdx + 1).trim();
        if (!ALLOWED_CSS_PROPS.has(prop)) continue;
        // Disallow CSS urls, expressions, or imports
        if (/url\s*\(|expression\s*\(|@import|javascript:/i.test(val)) continue;
        // Skip transparent / pure white noisy Google Docs backgrounds
        if (
          prop === 'background-color' &&
          /^(transparent|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)|#fff(fff)?|white|inherit|initial)$/i.test(
            val
          )
        ) {
          continue;
        }
        // Skip inherit/initial/normal noise
        if (/^(inherit|initial|unset)$/i.test(val)) continue;
        kept.push(`${prop}: ${val}`);
      }
      if (kept.length > 0) {
        node.setAttribute('style', kept.join('; '));
      } else {
        node.removeAttribute('style');
      }
    }
  });
}

const FONT_SIZE_MAP: Record<string, string> = {
  '1': '11px',
  '2': '13px',
  '3': '16px',
  '4': '18px',
  '5': '22px',
  '6': '28px',
  '7': '36px',
};

export function sanitizeRichHtml(dirtyHtml: string): string {
  ensurePurifyHooks();

  const clean = DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    KEEP_CONTENT: true,
    ALLOW_DATA_ATTR: false,
  });

  // Normalize pasted quirks (Google Docs bold wrapper, legacy <font>, Apple newlines)
  const doc = new DOMParser().parseFromString(`<div>${clean}</div>`, 'text/html');
  const root = doc.body.firstElementChild as HTMLElement | null;
  if (!root) return '';

  // Unwrap Google Docs fake <b style="font-weight: normal"> wrappers
  root.querySelectorAll('b, strong').forEach((el) => {
    const htmlEl = el as HTMLElement;
    const fw = htmlEl.style.fontWeight;
    if (fw === 'normal' || fw === '400') {
      htmlEl.style.fontWeight = '';
      if (!htmlEl.getAttribute('style') && !htmlEl.getAttribute('lang')) {
        const parent = htmlEl.parentNode;
        if (parent) {
          while (htmlEl.firstChild) parent.insertBefore(htmlEl.firstChild, htmlEl);
          parent.removeChild(htmlEl);
        }
      }
    }
  });

  // Convert legacy <font> tags to clean <span>
  root.querySelectorAll('font').forEach((el) => {
    const span = doc.createElement('span');
    const color = el.getAttribute('color');
    const face = el.getAttribute('face');
    const size = el.getAttribute('size');
    const existingStyle = el.getAttribute('style') || '';
    const styles: string[] = [];
    if (existingStyle) styles.push(existingStyle);
    if (color) styles.push(`color: ${color}`);
    if (face) styles.push(`font-family: ${face}`);
    if (size && FONT_SIZE_MAP[size]) styles.push(`font-size: ${FONT_SIZE_MAP[size]}`);
    if (styles.length > 0) span.setAttribute('style', styles.join('; '));
    const lang = el.getAttribute('lang');
    if (lang) span.setAttribute('lang', lang);
    const dir = el.getAttribute('dir');
    if (dir) span.setAttribute('dir', dir);
    while (el.firstChild) span.appendChild(el.firstChild);
    el.parentNode?.replaceChild(span, el);
  });

  // Remove empty attribute-less spans
  root.querySelectorAll('span').forEach((el) => {
    if (
      !el.getAttribute('style') &&
      !el.getAttribute('lang') &&
      !el.getAttribute('dir')
    ) {
      const parent = el.parentNode;
      if (parent) {
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
      }
    }
  });

  return root.innerHTML;
}

export function plainTextToHtml(text: string): string {
  const normalized = text.replace(/\r\n?/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const escaped = block
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/\n/g, '<br>');
      return `<p>${escaped || '<br>'}</p>`;
    })
    .join('');
}

export function looksLikeMarkdown(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed.length < 12) return false;
  let score = 0;
  if (/^#{1,6}\s+\S/m.test(trimmed)) score += 2;
  if (/```[\s\S]*?```/.test(trimmed)) score += 2;
  if (/\*\*[^*\n]+\*\*/.test(trimmed)) score += 1;
  if (/`[^`\n]+`/.test(trimmed)) score += 1;
  if (/\[[^\]]+\]\(https?:\/\/[^)]+\)/.test(trimmed)) score += 2;
  if (/^[-*+]\s+\S/m.test(trimmed)) score += 1;
  if (/^>\s+\S/m.test(trimmed)) score += 1;
  if (/^\d+\.\s+\S/m.test(trimmed)) score += 1;
  return score >= 2;
}

export function markdownToSafeHtml(markdown: string): string {
  const raw = marked.parse(markdown, { async: false, gfm: true, breaks: true }) as string;
  return sanitizeRichHtml(raw);
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
