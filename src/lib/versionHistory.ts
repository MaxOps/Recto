import type { DocumentVersion, FootnoteEntry } from '../types';

export interface DocumentSnapshot {
  title: string;
  html: string;
  footnotes: Record<string, FootnoteEntry>;
}

export interface DiffSegment {
  kind: 'equal' | 'add' | 'del';
  text: string;
}

export interface DiffBlock {
  id: string;
  status: 'equal' | 'modified' | 'added' | 'removed';
  tag: string;
  segments: DiffSegment[];
}

export interface FootnoteDiffItem {
  id: string;
  status: 'added' | 'removed' | 'modified';
  label: string;
}

export interface DocumentDiffResult {
  titleChanged: boolean;
  titleSegments: DiffSegment[];
  blocks: DiffBlock[];
  addedWords: number;
  removedWords: number;
  footnotesChanged: boolean;
  footnoteDiffs: FootnoteDiffItem[];
}

interface ExtractedBlock {
  tag: string;
  text: string;
}

export function areSnapshotsEqual(a: DocumentSnapshot, b: DocumentSnapshot): boolean {
  if (a.title !== b.title) return false;
  if (a.html !== b.html) return false;
  const keysA = Object.keys(a.footnotes);
  const keysB = Object.keys(b.footnotes);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    const fa = a.footnotes[k];
    const fb = b.footnotes[k];
    if (!fb) return false;
    if (fa.title !== fb.title || fa.text !== fb.text || fa.url !== fb.url) return false;
  }
  return true;
}

export function cloneFootnotes(
  footnotes: Record<string, FootnoteEntry>
): Record<string, FootnoteEntry> {
  const copy: Record<string, FootnoteEntry> = {};
  for (const [k, v] of Object.entries(footnotes)) {
    copy[k] = { ...v };
  }
  return copy;
}

export function formatVersionTimestamp(ts: number): string {
  const date = new Date(ts);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  ).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / 86_400_000);

  const timeStr = date.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });

  if (dayDiff === 0) return `Today, ${timeStr}`;
  if (dayDiff === 1) return `Yesterday, ${timeStr}`;

  const dateStr = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
  });
  return `${dateStr}, ${timeStr}`;
}

function extractBlocksFromHtml(html: string): ExtractedBlock[] {
  if (!html.trim() || typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return [];

  const blocks: ExtractedBlock[] = [];
  const BLOCK_SELECTOR = 'h1, h2, h3, h4, p, blockquote, pre, li, tr, hr';

  const walk = (container: Element) => {
    for (const child of Array.from(container.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol' || tag === 'table' || tag === 'thead' || tag === 'tbody') {
        walk(child);
        continue;
      }
      if (tag === 'hr') {
        blocks.push({ tag: 'hr', text: '———' });
        continue;
      }
      if (
        tag === 'div' &&
        child.querySelector(BLOCK_SELECTOR) !== null
      ) {
        walk(child);
        continue;
      }

      // Render inline footnote superscripts cleanly as [n] in diff text
      const clone = child.cloneNode(true) as Element;
      clone.querySelectorAll('sup[data-fn-num]').forEach((sup) => {
        const num = sup.getAttribute('data-fn-num') || '';
        sup.textContent = num ? ` [${num}]` : '';
      });
      const rawText = (clone.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
      if (rawText) {
        blocks.push({ tag, text: rawText });
      }
    }
  };

  walk(root);

  // Fallback for bare text nodes directly under root
  if (blocks.length === 0) {
    const plain = (root.textContent || '').replace(/\s+/g, ' ').trim();
    if (plain) blocks.push({ tag: 'p', text: plain });
  }

  return blocks;
}

/**
 * Splits text into diffable tokens supporting whitespace, Latin words/punctuation,
 * CJK ideographs/kana, and Tibetan syllables.
 */
function tokenizeForDiff(text: string): string[] {
  if (!text) return [];
  const matches = text.match(
    /\s+|[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]|[\u0f00-\u0fff]+|[^\s\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u0f00-\u0fff]+/g
  );
  return matches ?? [text];
}

function mergeSegments(segments: DiffSegment[]): DiffSegment[] {
  const out: DiffSegment[] = [];
  for (const seg of segments) {
    if (!seg.text) continue;
    const last = out[out.length - 1];
    if (last && last.kind === seg.kind) {
      last.text += seg.text;
    } else {
      out.push({ ...seg });
    }
  }
  return out;
}

export function diffStrings(fromStr: string, toStr: string): DiffSegment[] {
  if (fromStr === toStr) return fromStr ? [{ kind: 'equal', text: fromStr }] : [];
  if (!fromStr) return [{ kind: 'add', text: toStr }];
  if (!toStr) return [{ kind: 'del', text: fromStr }];

  const a = tokenizeForDiff(fromStr);
  const b = tokenizeForDiff(toStr);

  // Guard DP size for exceptionally long blocks
  if (a.length * b.length > 250_000) {
    return [
      { kind: 'del', text: fromStr },
      { kind: 'add', text: toStr },
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const raw: DiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ kind: 'equal', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ kind: 'del', text: a[i] });
      i++;
    } else {
      raw.push({ kind: 'add', text: b[j] });
      j++;
    }
  }
  while (i < m) {
    raw.push({ kind: 'del', text: a[i] });
    i++;
  }
  while (j < n) {
    raw.push({ kind: 'add', text: b[j] });
    j++;
  }

  return mergeSegments(raw);
}

function countNonWhitespaceTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function computeDocumentDiff(
  fromDoc: DocumentSnapshot,
  toDoc: DocumentSnapshot
): DocumentDiffResult {
  const fromTitle = fromDoc.title.trim() || 'Untitled document';
  const toTitle = toDoc.title.trim() || 'Untitled document';
  const titleChanged = fromDoc.title !== toDoc.title;
  const titleSegments = titleChanged
    ? diffStrings(fromTitle, toTitle)
    : [{ kind: 'equal' as const, text: toTitle }];

  const fromBlocks = extractBlocksFromHtml(fromDoc.html);
  const toBlocks = extractBlocksFromHtml(toDoc.html);

  const m = fromBlocks.length;
  const n = toBlocks.length;
  const blocks: DiffBlock[] = [];

  if (m * n > 120_000) {
    fromBlocks.forEach((b, idx) =>
      blocks.push({
        id: `rem-${idx}`,
        status: 'removed',
        tag: b.tag,
        segments: [{ kind: 'del', text: b.text }],
      })
    );
    toBlocks.forEach((b, idx) =>
      blocks.push({
        id: `add-${idx}`,
        status: 'added',
        tag: b.tag,
        segments: [{ kind: 'add', text: b.text }],
      })
    );
  } else {
    const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
    for (let i = m - 1; i >= 0; i--) {
      for (let j = n - 1; j >= 0; j--) {
        if (
          fromBlocks[i].tag === toBlocks[j].tag &&
          fromBlocks[i].text === toBlocks[j].text
        ) {
          dp[i][j] = dp[i + 1][j + 1] + 1;
        } else {
          dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
        }
      }
    }

    let i = 0;
    let j = 0;
    let counter = 0;

    while (i < m || j < n) {
      if (
        i < m &&
        j < n &&
        fromBlocks[i].tag === toBlocks[j].tag &&
        fromBlocks[i].text === toBlocks[j].text
      ) {
        blocks.push({
          id: `eq-${counter++}`,
          status: 'equal',
          tag: toBlocks[j].tag,
          segments: [{ kind: 'equal', text: toBlocks[j].text }],
        });
        i++;
        j++;
      } else {
        const delRun: ExtractedBlock[] = [];
        const addRun: ExtractedBlock[] = [];
        while (
          (i < m || j < n) &&
          !(
            i < m &&
            j < n &&
            fromBlocks[i].tag === toBlocks[j].tag &&
            fromBlocks[i].text === toBlocks[j].text
          )
        ) {
          if (i < m && (j >= n || dp[i + 1][j] >= dp[i][j + 1])) {
            delRun.push(fromBlocks[i]);
            i++;
          } else if (j < n) {
            addRun.push(toBlocks[j]);
            j++;
          }
        }

        const pairCount = Math.min(delRun.length, addRun.length);
        for (let k = 0; k < pairCount; k++) {
          const left = delRun[k];
          const right = addRun[k];
          blocks.push({
            id: `mod-${counter++}`,
            status: 'modified',
            tag: right.tag,
            segments: diffStrings(left.text, right.text),
          });
        }
        for (let k = pairCount; k < delRun.length; k++) {
          blocks.push({
            id: `del-${counter++}`,
            status: 'removed',
            tag: delRun[k].tag,
            segments: [{ kind: 'del', text: delRun[k].text }],
          });
        }
        for (let k = pairCount; k < addRun.length; k++) {
          blocks.push({
            id: `add-${counter++}`,
            status: 'added',
            tag: addRun[k].tag,
            segments: [{ kind: 'add', text: addRun[k].text }],
          });
        }
      }
    }
  }

  let addedWords = 0;
  let removedWords = 0;
  if (titleChanged) {
    for (const seg of titleSegments) {
      if (seg.kind === 'add') addedWords += countNonWhitespaceTokens(seg.text);
      if (seg.kind === 'del') removedWords += countNonWhitespaceTokens(seg.text);
    }
  }
  for (const blk of blocks) {
    for (const seg of blk.segments) {
      if (seg.kind === 'add') addedWords += countNonWhitespaceTokens(seg.text);
      if (seg.kind === 'del') removedWords += countNonWhitespaceTokens(seg.text);
    }
  }

  // Footnote dictionary diff
  const footnoteDiffs: FootnoteDiffItem[] = [];
  const allFnIds = new Set([
    ...Object.keys(fromDoc.footnotes),
    ...Object.keys(toDoc.footnotes),
  ]);
  for (const id of allFnIds) {
    const prev = fromDoc.footnotes[id];
    const next = toDoc.footnotes[id];
    if (!prev && next) {
      footnoteDiffs.push({
        id,
        status: 'added',
        label: next.title || next.text.slice(0, 64) || next.url || 'Footnote',
      });
    } else if (prev && !next) {
      footnoteDiffs.push({
        id,
        status: 'removed',
        label: prev.title || prev.text.slice(0, 64) || prev.url || 'Footnote',
      });
    } else if (
      prev &&
      next &&
      (prev.title !== next.title || prev.text !== next.text || prev.url !== next.url)
    ) {
      footnoteDiffs.push({
        id,
        status: 'modified',
        label: next.title || next.text.slice(0, 64) || next.url || 'Footnote',
      });
    }
  }

  return {
    titleChanged,
    titleSegments,
    blocks,
    addedWords,
    removedWords,
    footnotesChanged: footnoteDiffs.length > 0,
    footnoteDiffs,
  };
}

export function createDocumentVersion(
  versionNumber: number,
  snapshot: DocumentSnapshot,
  summary?: string
): DocumentVersion {
  return {
    id: `v-${versionNumber}-${Date.now()}`,
    versionNumber,
    timestamp: Date.now(),
    title: snapshot.title,
    html: snapshot.html,
    footnotes: cloneFootnotes(snapshot.footnotes),
    summary,
  };
}
