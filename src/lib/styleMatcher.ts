import type {
  DocumentStyleEntry,
  StyleMatchMode,
  StyleOptionSummary,
  StyleSignature,
  TextMatchSpan,
  TextSegment,
} from '../types';

const BLOCK_TAGS = new Set([
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'P',
  'DIV',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'TH',
  'TD',
]);

let colorCanvasCtx: CanvasRenderingContext2D | null = null;

function getColorCtx(): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!colorCanvasCtx) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    colorCanvasCtx = canvas.getContext('2d', { willReadFrequently: true });
  }
  return colorCanvasCtx;
}

export function normalizeColor(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'none' || trimmed === 'inherit') {
    return null;
  }

  // Fast path for rgb/rgba
  const rgbaMatch = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/
  );
  if (rgbaMatch) {
    const r = Math.round(Number(rgbaMatch[1]));
    const g = Math.round(Number(rgbaMatch[2]));
    const b = Math.round(Number(rgbaMatch[3]));
    let a = 1;
    if (rgbaMatch[4] !== undefined) {
      a = rgbaMatch[4].endsWith('%')
        ? parseFloat(rgbaMatch[4]) / 100
        : parseFloat(rgbaMatch[4]);
    }
    if (a < 0.05) return null;
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  }

  // Fallback through canvas to normalize hex / named / oklch / hsl
  const ctx = getColorCtx();
  if (!ctx) return trimmed;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = '#000000';
  ctx.fillStyle = trimmed;
  ctx.fillRect(0, 0, 1, 1);
  const data = ctx.getImageData(0, 0, 1, 1).data;
  if (data[3] < 12) return null;
  return `#${((1 << 24) + (data[0] << 16) + (data[1] << 8) + data[2]).toString(16).slice(1)}`;
}

export function normalizeFontFamily(raw: string): string {
  const first = raw.split(',')[0] || '';
  return first.replace(/['"]/g, '').trim() || 'Default';
}

function getNearestBlock(node: Node, root: HTMLElement): HTMLElement {
  let cur: HTMLElement | null =
    node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement;
  while (cur && cur !== root) {
    if (BLOCK_TAGS.has(cur.tagName)) return cur;
    cur = cur.parentElement;
  }
  return root;
}

function normalizeBlockTag(el: HTMLElement, root: HTMLElement): string {
  if (el === root) return 'p';
  const tag = el.tagName.toLowerCase();
  if (tag === 'div') return 'p';
  return tag;
}

export function extractStyleSignature(node: Node, root: HTMLElement): StyleSignature {
  const el =
    node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : node.parentElement || root;
  const computed = window.getComputedStyle(el);
  const rootComputed = window.getComputedStyle(root);
  const rootBg = normalizeColor(rootComputed.backgroundColor);

  const numericWeight = parseInt(computed.fontWeight, 10);
  const bold =
    (!Number.isNaN(numericWeight) && numericWeight >= 600) ||
    computed.fontWeight === 'bold' ||
    computed.fontWeight === 'bolder';
  const italic = computed.fontStyle === 'italic' || computed.fontStyle === 'oblique';

  // Walk ancestors up to root for underline, strikethrough, code, link, background highlight
  let underline = false;
  let strikethrough = false;
  let code = false;
  let link = false;
  let backgroundColor: string | null = null;

  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    const tag = cur.tagName;
    if (tag === 'U') underline = true;
    if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE') strikethrough = true;
    if (tag === 'CODE' || tag === 'PRE') code = true;
    if (tag === 'A') link = true;

    const cs = cur === el ? computed : window.getComputedStyle(cur);
    const deco = `${cs.textDecorationLine || ''} ${cs.textDecoration || ''}`;
    if (deco.includes('underline')) underline = true;
    if (deco.includes('line-through')) strikethrough = true;

    if (!backgroundColor) {
      const bg = normalizeColor(cs.backgroundColor);
      // Ignore editor background and block-level blockquote/pre/th default tint unless explicit inline highlight
      const isStructuralBg =
        (tag === 'BLOCKQUOTE' || tag === 'PRE' || tag === 'TH' || tag === 'CODE') &&
        !cur.style.backgroundColor;
      if (bg && bg !== rootBg && !isStructuralBg) {
        backgroundColor = bg;
      }
    }

    cur = cur.parentElement;
  }

  const fontFamily = normalizeFontFamily(computed.fontFamily);
  const fontSize = Math.round(parseFloat(computed.fontSize) * 2) / 2;
  const color = normalizeColor(computed.color) || '#18181b';
  const blockEl = getNearestBlock(el, root);
  const blockTag = normalizeBlockTag(blockEl, root);

  const key = [
    bold ? 'b1' : 'b0',
    italic ? 'i1' : 'i0',
    underline ? 'u1' : 'u0',
    strikethrough ? 's1' : 's0',
    code ? 'c1' : 'c0',
    link ? 'l1' : 'l0',
    fontFamily.toLowerCase(),
    fontSize.toFixed(1),
    color,
    backgroundColor || 'none',
    blockTag,
  ].join('|');

  return {
    key,
    bold,
    italic,
    underline,
    strikethrough,
    code,
    link,
    fontFamily,
    fontSize,
    color,
    backgroundColor,
    blockTag,
  };
}

export function getRootBaselineSignature(root: HTMLElement): StyleSignature {
  return extractStyleSignature(root, root);
}

export function signaturesMatch(
  a: StyleSignature,
  b: StyleSignature,
  mode: StyleMatchMode
): boolean {
  switch (mode) {
    case 'exact':
      return a.key === b.key;
    case 'formatting':
      return (
        a.bold === b.bold &&
        a.italic === b.italic &&
        a.underline === b.underline &&
        a.strikethrough === b.strikethrough &&
        a.code === b.code
      );
    case 'color':
      return a.color === b.color;
    case 'highlight':
      return a.backgroundColor !== null && a.backgroundColor === b.backgroundColor;
    case 'fontSize':
      return Math.abs(a.fontSize - b.fontSize) <= 0.5;
    case 'fontFamily':
      return a.fontFamily.toLowerCase() === b.fontFamily.toLowerCase();
    case 'block':
      return a.blockTag === b.blockTag;
  }
}

const BLOCK_LABELS: Record<string, string> = {
  h1: 'Heading 1',
  h2: 'Heading 2',
  h3: 'Heading 3',
  h4: 'Heading 4',
  h5: 'Heading 5',
  h6: 'Heading 6',
  blockquote: 'Quote',
  pre: 'Code block',
  li: 'List item',
  th: 'Table header',
  td: 'Table cell',
  p: 'Body text',
};

export function formatBlockLabel(tag: string): string {
  return BLOCK_LABELS[tag] || tag.toUpperCase();
}

export function describeFormatting(sig: StyleSignature): string {
  const parts: string[] = [];
  if (sig.bold) parts.push('Bold');
  if (sig.italic) parts.push('Italic');
  if (sig.underline) parts.push('Underline');
  if (sig.strikethrough) parts.push('Strikethrough');
  if (sig.code) parts.push('Code');
  return parts.length > 0 ? parts.join(' + ') : 'Regular';
}

export function summarizeStyleSignature(
  sig: StyleSignature,
  baseline: StyleSignature
): string {
  const parts: string[] = [];

  if (sig.blockTag !== 'p') {
    parts.push(formatBlockLabel(sig.blockTag));
  }
  if (sig.link) {
    parts.push('Link');
  }
  if (sig.code && sig.blockTag !== 'pre') {
    parts.push('Inline code');
  }
  if (sig.bold && !sig.blockTag.startsWith('h') && sig.blockTag !== 'th') {
    parts.push('Bold');
  }
  if (sig.italic && sig.blockTag !== 'blockquote') {
    parts.push('Italic');
  }
  if (sig.underline && !sig.link) {
    parts.push('Underline');
  }
  if (sig.strikethrough) {
    parts.push('Strike');
  }
  if (sig.color !== baseline.color && !sig.link && sig.blockTag !== 'blockquote') {
    parts.push(sig.color);
  }
  if (sig.backgroundColor) {
    parts.push(`Highlight ${sig.backgroundColor}`);
  }
  if (
    Math.abs(sig.fontSize - baseline.fontSize) > 0.5 &&
    !sig.blockTag.startsWith('h') &&
    !sig.code
  ) {
    parts.push(`${sig.fontSize}px`);
  }
  if (
    sig.fontFamily.toLowerCase() !== baseline.fontFamily.toLowerCase() &&
    !sig.blockTag.startsWith('h') &&
    !sig.code
  ) {
    parts.push(sig.fontFamily);
  }

  if (parts.length === 0) {
    return `Body · ${sig.fontSize}px`;
  }
  return parts.slice(0, 3).join(' · ');
}

function collectTextNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
  let cur = walker.nextNode();
  while (cur) {
    const insideFootnote =
      cur.parentElement && Boolean(cur.parentElement.closest('sup[data-fn-id]'));
    if (!insideFootnote && cur.textContent && cur.textContent.length > 0) {
      nodes.push(cur as Text);
    }
    cur = walker.nextNode();
  }
  return nodes;
}

function hasOnlyMatchingOrEmptyBetween(prev: Text, next: Text, root: HTMLElement): boolean {
  const prevBlock = getNearestBlock(prev, root);
  const nextBlock = getNearestBlock(next, root);
  if (prevBlock !== nextBlock) return false;

  const range = document.createRange();
  range.setStartAfter(prev);
  range.setEndBefore(next);
  const textBetween = range.toString();
  if (textBetween.length > 0) return false;

  // Check for <br> between nodes
  const frag = range.cloneContents();
  if (frag.querySelector('br, hr')) return false;
  return true;
}

export function findMatchesByStyle(
  root: HTMLElement,
  target: StyleSignature,
  mode: StyleMatchMode
): TextMatchSpan[] {
  const textNodes = collectTextNodes(root);
  const spans: TextMatchSpan[] = [];

  let currentSegments: TextSegment[] = [];
  let lastMatchedNode: Text | null = null;

  const flush = () => {
    if (currentSegments.length === 0) return;
    // Trim leading/trailing pure whitespace from the combined span so visual selection is crisp
    const trimmed = trimWhitespaceSegments(currentSegments);
    if (trimmed.length > 0) {
      const text = trimmed.map((s) => s.node.data.slice(s.start, s.end)).join('');
      if (text.trim().length > 0) {
        spans.push({
          id: `style-${spans.length}`,
          text,
          segments: trimmed,
        });
      }
    }
    currentSegments = [];
    lastMatchedNode = null;
  };

  for (const node of textNodes) {
    const raw = node.data;
    if (raw.length === 0) continue;

    // Pure whitespace nodes act as bridges only if matching the same style
    const sig = extractStyleSignature(node, root);
    const isMatch = signaturesMatch(sig, target, mode);

    if (isMatch) {
      if (lastMatchedNode && !hasOnlyMatchingOrEmptyBetween(lastMatchedNode, node, root)) {
        flush();
      }
      currentSegments.push({ node, start: 0, end: raw.length });
      lastMatchedNode = node;
    } else {
      flush();
    }
  }
  flush();

  return spans;
}

function trimWhitespaceSegments(segments: TextSegment[]): TextSegment[] {
  const copy = segments.map((s) => ({ ...s }));

  // Trim start
  while (copy.length > 0) {
    const first = copy[0];
    const slice = first.node.data.slice(first.start, first.end);
    const match = slice.match(/^[\s\u00A0]+/);
    if (!match) break;
    first.start += match[0].length;
    if (first.start >= first.end) {
      copy.shift();
    } else {
      break;
    }
  }

  // Trim end
  while (copy.length > 0) {
    const last = copy[copy.length - 1];
    const slice = last.node.data.slice(last.start, last.end);
    const match = slice.match(/[\s\u00A0]+$/);
    if (!match) break;
    last.end -= match[0].length;
    if (last.end <= last.start) {
      copy.pop();
    } else {
      break;
    }
  }

  return copy;
}

export function buildStyleOptions(
  root: HTMLElement,
  sig: StyleSignature
): { primary: StyleOptionSummary; secondary: StyleOptionSummary[] } {
  const baseline = getRootBaselineSignature(root);

  const exactCount = findMatchesByStyle(root, sig, 'exact').length;
  const primary: StyleOptionSummary = {
    mode: 'exact',
    label: 'Exact style',
    detail: summarizeStyleSignature(sig, baseline),
    count: exactCount,
  };

  const secondary: StyleOptionSummary[] = [];

  const formattingLabel = describeFormatting(sig);
  const formattingCount = findMatchesByStyle(root, sig, 'formatting').length;
  secondary.push({
    mode: 'formatting',
    label: `Same formatting (${formattingLabel})`,
    detail: 'Ignores color & size',
    count: formattingCount,
  });

  const colorCount = findMatchesByStyle(root, sig, 'color').length;
  secondary.push({
    mode: 'color',
    label: `Same text color`,
    detail: sig.color,
    count: colorCount,
  });

  if (sig.backgroundColor) {
    const highlightCount = findMatchesByStyle(root, sig, 'highlight').length;
    secondary.push({
      mode: 'highlight',
      label: `Same highlight`,
      detail: sig.backgroundColor,
      count: highlightCount,
    });
  }

  const sizeCount = findMatchesByStyle(root, sig, 'fontSize').length;
  secondary.push({
    mode: 'fontSize',
    label: `Same font size`,
    detail: `${sig.fontSize}px`,
    count: sizeCount,
  });

  const familyCount = findMatchesByStyle(root, sig, 'fontFamily').length;
  secondary.push({
    mode: 'fontFamily',
    label: `Same typeface`,
    detail: sig.fontFamily,
    count: familyCount,
  });

  const blockCount = findMatchesByStyle(root, sig, 'block').length;
  secondary.push({
    mode: 'block',
    label: `Same block type`,
    detail: formatBlockLabel(sig.blockTag),
    count: blockCount,
  });

  return { primary, secondary };
}

export function scanDocumentStyles(root: HTMLElement): DocumentStyleEntry[] {
  const baseline = getRootBaselineSignature(root);
  const textNodes = collectTextNodes(root);
  const seen = new Map<string, StyleSignature>();

  for (const node of textNodes) {
    if (!node.data.trim()) continue;
    const sig = extractStyleSignature(node, root);
    if (!seen.has(sig.key)) {
      seen.set(sig.key, sig);
    }
  }

  const entries: DocumentStyleEntry[] = [];
  for (const sig of seen.values()) {
    const matches = findMatchesByStyle(root, sig, 'exact');
    if (matches.length === 0) continue;
    const sample = matches[0].text.replace(/\s+/g, ' ').trim().slice(0, 44);
    entries.push({
      signature: sig,
      label: summarizeStyleSignature(sig, baseline),
      count: matches.length,
      sample,
    });
  }

  // Sort styled/distinct items cleanly first, or by count descending
  entries.sort((a, b) => {
    const aIsBody = a.signature.key === baseline.key ? 1 : 0;
    const bIsBody = b.signature.key === baseline.key ? 1 : 0;
    if (aIsBody !== bIsBody) return aIsBody - bIsBody;
    return b.count - a.count;
  });

  return entries;
}
