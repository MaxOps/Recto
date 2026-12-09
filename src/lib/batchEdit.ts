import type { HighlightRect, TextMatchSpan, TextSegment } from '../types';

/**
 * Compute visual overlay rectangles relative to an overlay container for all matched spans.
 */
export function computeHighlightRects(
  spans: TextMatchSpan[],
  container: HTMLElement
): HighlightRect[] {
  const containerRect = container.getBoundingClientRect();
  const rects: HighlightRect[] = [];

  for (let i = 0; i < spans.length; i++) {
    const span = spans[i];
    for (const seg of span.segments) {
      if (!seg.node.isConnected) continue;
      const maxLen = seg.node.data.length;
      const start = Math.min(seg.start, maxLen);
      const end = Math.min(seg.end, maxLen);
      if (start >= end) continue;

      const range = document.createRange();
      range.setStart(seg.node, start);
      range.setEnd(seg.node, end);
      const clientRects = range.getClientRects();
      for (let r = 0; r < clientRects.length; r++) {
        const cr = clientRects[r];
        if (cr.width < 1 || cr.height < 1) continue;
        rects.push({
          matchId: span.id,
          matchIndex: i,
          top: cr.top - containerRect.top + container.scrollTop,
          left: cr.left - containerRect.left + container.scrollLeft,
          width: cr.width,
          height: cr.height,
        });
      }
    }
  }

  return rects;
}

/**
 * Sort segments in strict reverse document order so mutations never invalidate earlier offsets.
 */
function flattenSegmentsReverse(spans: TextMatchSpan[]): TextSegment[] {
  const all: TextSegment[] = [];
  for (const span of spans) {
    for (const seg of span.segments) {
      if (seg.node.isConnected && seg.end > seg.start) {
        all.push(seg);
      }
    }
  }

  all.sort((a, b) => {
    if (a.node === b.node) return b.start - a.start;
    const pos = a.node.compareDocumentPosition(b.node);
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return 1;
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return -1;
    return 0;
  });

  return all;
}

/**
 * Isolate a sub-range of a Text node into its own exact Text node.
 */
function isolateTextSegment(seg: TextSegment): Text | null {
  if (!seg.node.isConnected) return null;
  let target = seg.node;
  const len = target.data.length;
  const start = Math.max(0, Math.min(seg.start, len));
  const end = Math.max(start, Math.min(seg.end, len));
  if (start === end) return null;

  if (end < target.data.length) {
    target.splitText(end);
  }
  if (start > 0) {
    target = target.splitText(start);
  }
  return target;
}

export type BatchFormatAction =
  | { type: 'bold' }
  | { type: 'italic' }
  | { type: 'underline' }
  | { type: 'strikethrough' }
  | { type: 'code' }
  | { type: 'color'; value: string | null }
  | { type: 'highlight'; value: string | null }
  | { type: 'uppercase' }
  | { type: 'lowercase' }
  | { type: 'clear-style' }
  | { type: 'delete' }
  | { type: 'replace'; value: string };

const INLINE_STYLE_TAGS = new Set([
  'STRONG',
  'B',
  'EM',
  'I',
  'U',
  'S',
  'DEL',
  'STRIKE',
  'CODE',
  'MARK',
  'SPAN',
  'A',
]);

function unwrapInlineAncestorsForNode(textNode: Text, root: HTMLElement) {
  let cur: HTMLElement | null = textNode.parentElement;
  while (cur && cur !== root && INLINE_STYLE_TAGS.has(cur.tagName)) {
    const parent = cur.parentElement;
    if (!parent) break;

    // If the inline element contains ONLY this textNode, unwrap cleanly
    if (cur.childNodes.length === 1 && cur.firstChild === textNode) {
      parent.replaceChild(textNode, cur);
      cur = parent;
    } else {
      // Split the inline ancestor around textNode so sibling text preserves its style
      const before = cur.cloneNode(false) as HTMLElement;
      const after = cur.cloneNode(false) as HTMLElement;
      let passed = false;
      const children = Array.from(cur.childNodes);
      for (const child of children) {
        if (child === textNode) {
          passed = true;
        } else if (!passed) {
          before.appendChild(child);
        } else {
          after.appendChild(child);
        }
      }
      if (before.childNodes.length > 0) parent.insertBefore(before, cur);
      parent.insertBefore(textNode, cur);
      if (after.childNodes.length > 0) parent.insertBefore(after, cur);
      parent.removeChild(cur);
      cur = parent;
    }
  }
}

export function applyBatchAction(
  root: HTMLElement,
  spans: TextMatchSpan[],
  action: BatchFormatAction
): TextMatchSpan[] {
  if (spans.length === 0) return [];

  if (action.type === 'replace') {
    const reversedSpans = [...spans].reverse();
    const newSpans: TextMatchSpan[] = [];
    for (let i = 0; i < reversedSpans.length; i++) {
      const span = reversedSpans[i];
      const segs = [...span.segments].filter((s) => s.node.isConnected);
      if (segs.length === 0) continue;

      // Replace first segment with new text, remove subsequent segments
      for (let s = segs.length - 1; s >= 1; s--) {
        const isolated = isolateTextSegment(segs[s]);
        isolated?.parentNode?.removeChild(isolated);
      }
      const firstIsolated = isolateTextSegment(segs[0]);
      if (firstIsolated) {
        firstIsolated.data = action.value;
        if (action.value.length > 0) {
          newSpans.unshift({
            id: `replaced-${i}`,
            text: action.value,
            segments: [{ node: firstIsolated, start: 0, end: action.value.length }],
          });
        }
      }
    }
    return newSpans;
  }

  if (action.type === 'delete') {
    const segments = flattenSegmentsReverse(spans);
    for (const seg of segments) {
      const isolated = isolateTextSegment(seg);
      if (isolated) {
        const parent = isolated.parentElement;
        isolated.parentNode?.removeChild(isolated);
        if (
          parent &&
          parent !== root &&
          INLINE_STYLE_TAGS.has(parent.tagName) &&
          parent.textContent === ''
        ) {
          parent.parentNode?.removeChild(parent);
        }
      }
    }
    root.normalize();
    return [];
  }

  // Toggle detection for inline marks: if EVERY segment already has the mark, toggle it off via explicit span reset
  const segments = flattenSegmentsReverse(spans);
  const newNodes: Text[] = [];

  const allHaveTag = (tags: string[], cssCheck: (cs: CSSStyleDeclaration) => boolean) =>
    segments.every((seg) => {
      const el = seg.node.parentElement;
      if (!el) return false;
      if (tags.some((t) => Boolean(el.closest(t)))) return true;
      return cssCheck(window.getComputedStyle(el));
    });

  const alreadyBold =
    action.type === 'bold' &&
    allHaveTag(['strong', 'b'], (cs) => parseInt(cs.fontWeight, 10) >= 600);
  const alreadyItalic =
    action.type === 'italic' &&
    allHaveTag(['em', 'i'], (cs) => cs.fontStyle === 'italic');
  const alreadyUnderline =
    action.type === 'underline' &&
    allHaveTag(['u'], (cs) => cs.textDecorationLine.includes('underline'));
  const alreadyStrike =
    action.type === 'strikethrough' &&
    allHaveTag(['s', 'del', 'strike'], (cs) =>
      cs.textDecorationLine.includes('line-through')
    );
  const alreadyCode =
    action.type === 'code' && allHaveTag(['code'], () => false);

  for (const seg of segments) {
    const isolated = isolateTextSegment(seg);
    if (!isolated || !isolated.parentNode) continue;

    switch (action.type) {
      case 'bold': {
        if (alreadyBold) {
          unwrapSpecificTag(isolated, ['STRONG', 'B'], root, (el) => {
            el.style.fontWeight = '';
          });
          if (parseInt(window.getComputedStyle(isolated.parentElement || root).fontWeight, 10) >= 600) {
            const span = document.createElement('span');
            span.style.fontWeight = '400';
            isolated.parentNode.replaceChild(span, isolated);
            span.appendChild(isolated);
          }
        } else {
          const el = document.createElement('strong');
          isolated.parentNode.replaceChild(el, isolated);
          el.appendChild(isolated);
        }
        break;
      }
      case 'italic': {
        if (alreadyItalic) {
          unwrapSpecificTag(isolated, ['EM', 'I'], root, (el) => {
            el.style.fontStyle = '';
          });
          if (window.getComputedStyle(isolated.parentElement || root).fontStyle === 'italic') {
            const span = document.createElement('span');
            span.style.fontStyle = 'normal';
            isolated.parentNode.replaceChild(span, isolated);
            span.appendChild(isolated);
          }
        } else {
          const el = document.createElement('em');
          isolated.parentNode.replaceChild(el, isolated);
          el.appendChild(isolated);
        }
        break;
      }
      case 'underline': {
        if (alreadyUnderline) {
          unwrapSpecificTag(isolated, ['U'], root, (el) => {
            if (el.style.textDecoration.includes('underline')) {
              el.style.textDecoration = el.style.textDecoration
                .replace(/underline/g, '')
                .trim();
            }
          });
        } else {
          const el = document.createElement('u');
          isolated.parentNode.replaceChild(el, isolated);
          el.appendChild(isolated);
        }
        break;
      }
      case 'strikethrough': {
        if (alreadyStrike) {
          unwrapSpecificTag(isolated, ['S', 'DEL', 'STRIKE'], root, (el) => {
            if (el.style.textDecoration.includes('line-through')) {
              el.style.textDecoration = el.style.textDecoration
                .replace(/line-through/g, '')
                .trim();
            }
          });
        } else {
          const el = document.createElement('s');
          isolated.parentNode.replaceChild(el, isolated);
          el.appendChild(isolated);
        }
        break;
      }
      case 'code': {
        if (alreadyCode) {
          unwrapSpecificTag(isolated, ['CODE'], root);
        } else {
          const el = document.createElement('code');
          isolated.parentNode.replaceChild(el, isolated);
          el.appendChild(isolated);
        }
        break;
      }
      case 'color': {
        unwrapSpecificTag(isolated, [], root, (el) => {
          el.style.color = '';
        });
        if (action.value) {
          const el = document.createElement('span');
          el.style.color = action.value;
          isolated.parentNode.replaceChild(el, isolated);
          el.appendChild(isolated);
        }
        break;
      }
      case 'highlight': {
        unwrapSpecificTag(isolated, ['MARK'], root, (el) => {
          el.style.backgroundColor = '';
        });
        if (action.value) {
          const el = document.createElement('mark');
          el.style.backgroundColor = action.value;
          el.style.color = '#18181b';
          isolated.parentNode.replaceChild(el, isolated);
          el.appendChild(isolated);
        }
        break;
      }
      case 'uppercase': {
        isolated.data = isolated.data.toLocaleUpperCase();
        break;
      }
      case 'lowercase': {
        isolated.data = isolated.data.toLocaleLowerCase();
        break;
      }
      case 'clear-style': {
        unwrapInlineAncestorsForNode(isolated, root);
        break;
      }
    }

    newNodes.unshift(isolated);
  }

  return newNodes
    .filter((n) => n.isConnected && n.data.length > 0)
    .map((n, idx) => ({
      id: `batch-${idx}`,
      text: n.data,
      segments: [{ node: n, start: 0, end: n.data.length }],
    }));
}

function unwrapSpecificTag(
  textNode: Text,
  tags: string[],
  root: HTMLElement,
  styleCleaner?: (el: HTMLElement) => void
) {
  const tagSet = new Set(tags);
  let cur: HTMLElement | null = textNode.parentElement;
  while (cur && cur !== root && INLINE_STYLE_TAGS.has(cur.tagName)) {
    const parent = cur.parentElement;
    if (!parent) break;

    const shouldSplit =
      tagSet.has(cur.tagName) || (styleCleaner && cur.getAttribute('style'));

    if (!shouldSplit) {
      cur = parent;
      continue;
    }

    // Isolate textNode inside its own slice of `cur` if it has siblings
    let targetEl = cur;
    if (cur.childNodes.length > 1) {
      const before = cur.cloneNode(false) as HTMLElement;
      const middle = cur.cloneNode(false) as HTMLElement;
      const after = cur.cloneNode(false) as HTMLElement;
      let passed = false;
      for (const child of Array.from(cur.childNodes)) {
        if (child === textNode) {
          passed = true;
          middle.appendChild(child);
        } else if (!passed) {
          before.appendChild(child);
        } else {
          after.appendChild(child);
        }
      }
      if (before.childNodes.length > 0) parent.insertBefore(before, cur);
      parent.insertBefore(middle, cur);
      if (after.childNodes.length > 0) parent.insertBefore(after, cur);
      parent.removeChild(cur);
      targetEl = middle;
    }

    if (styleCleaner) {
      styleCleaner(targetEl);
      if (targetEl.getAttribute('style')?.trim() === '') {
        targetEl.removeAttribute('style');
      }
    }

    const canUnwrap =
      tagSet.has(targetEl.tagName) ||
      (targetEl.tagName === 'SPAN' &&
        !targetEl.getAttribute('style') &&
        !targetEl.getAttribute('lang') &&
        !targetEl.getAttribute('dir'));

    if (canUnwrap) {
      while (targetEl.firstChild) parent.insertBefore(targetEl.firstChild, targetEl);
      parent.removeChild(targetEl);
    }

    cur = parent;
  }
}

export function scrollMatchIntoView(span: TextMatchSpan | undefined) {
  if (!span || span.segments.length === 0) return;
  const seg = span.segments[0];
  if (!seg.node.isConnected) return;
  const range = document.createRange();
  range.setStart(seg.node, seg.start);
  range.setEnd(seg.node, Math.min(seg.end, seg.node.data.length));
  const rect = range.getBoundingClientRect();
  if (rect.height === 0 && rect.width === 0) return;
  const targetTop = window.scrollY + rect.top - window.innerHeight * 0.35;
  window.scrollTo({
    top: Math.max(0, targetTop),
    behavior: 'smooth',
  });
}
