import type { FootnoteEntry, OrderedFootnote } from '../types';

export function createFootnoteId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `fn-${rand}`;
}

export function sanitizeExternalUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function formatUrlHostname(raw?: string): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.hostname.replace(/^www\./i, '');
  } catch {
    return null;
  }
}

export function createFootnoteMarkerElement(id: string, displayNumber: number): HTMLElement {
  const sup = document.createElement('sup');
  sup.className = 'recto-fn-ref';
  sup.setAttribute('data-fn-id', id);
  sup.setAttribute('contenteditable', 'false');
  sup.setAttribute('tabindex', '0');
  sup.setAttribute('role', 'button');
  sup.setAttribute('aria-label', `Footnote ${displayNumber}`);
  sup.textContent = `[${displayNumber}]`;
  return sup;
}

/**
 * Walks all inline `<sup data-fn-id>` markers in document reading order, renumbers them
 * sequentially (`[1]`, `[2]`, …), assigns stable `fnref-*` IDs for back-links (including
 * repeated citations like Wikipedia/Grokipedia's `a b c`), and returns the ordered list
 * of active references matching the live document.
 */
export function syncFootnoteMarkers(
  root: HTMLElement | null,
  footnotes: Record<string, FootnoteEntry>
): OrderedFootnote[] {
  if (!root) return [];

  const markers = Array.from(root.querySelectorAll('sup[data-fn-id]')) as HTMLElement[];
  const numberById = new Map<string, number>();
  const refIdsById = new Map<string, string[]>();
  const orderedIds: string[] = [];

  for (const sup of markers) {
    const id = sup.getAttribute('data-fn-id');
    if (!id) continue;

    // Ensure marker attributes stay clean after edits/undo/paste
    if (!sup.classList.contains('recto-fn-ref')) {
      sup.className = 'recto-fn-ref';
    }
    if (sup.getAttribute('contenteditable') !== 'false') {
      sup.setAttribute('contenteditable', 'false');
    }
    if (sup.getAttribute('role') !== 'button') {
      sup.setAttribute('role', 'button');
    }
    if (sup.getAttribute('tabindex') !== '0') {
      sup.setAttribute('tabindex', '0');
    }

    let num = numberById.get(id);
    if (num === undefined) {
      num = orderedIds.length + 1;
      numberById.set(id, num);
      orderedIds.push(id);
      refIdsById.set(id, []);
    }

    const refs = refIdsById.get(id)!;
    const refId = refs.length === 0 ? `fnref-${num}` : `fnref-${num}-${refs.length + 1}`;
    refs.push(refId);

    const expectedText = `[${num}]`;
    if (sup.textContent !== expectedText) {
      sup.textContent = expectedText;
    }
    if (sup.id !== refId) {
      sup.id = refId;
    }

    const entry = footnotes[id];
    const aria = entry?.title
      ? `Reference ${num}: ${entry.title}`
      : `Reference ${num}`;
    if (sup.getAttribute('aria-label') !== aria) {
      sup.setAttribute('aria-label', aria);
    }
  }

  return orderedIds.map((id) => {
    const num = numberById.get(id)!;
    const entry = footnotes[id] || {
      id,
      text: 'Empty footnote — click Edit to add a note or source.',
    };
    return {
      number: num,
      entry,
      refIds: refIdsById.get(id) || [],
    };
  });
}

/**
 * Computes ordered footnote list from a raw HTML string (used by Markdown / HTML / PDF exporters
 * even when the user is viewing the Markdown or HTML tab where the editor DOM is unmounted).
 */
export function collectOrderedFootnotesFromHtml(
  html: string,
  footnotes: Record<string, FootnoteEntry>
): { processedHtml: string; ordered: OrderedFootnote[]; numberById: Map<string, number> } {
  if (typeof DOMParser === 'undefined') {
    return { processedHtml: html, ordered: [], numberById: new Map() };
  }

  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const container = doc.body.firstElementChild as HTMLElement | null;
  if (!container) {
    return { processedHtml: html, ordered: [], numberById: new Map() };
  }

  const markers = Array.from(container.querySelectorAll('sup[data-fn-id]')) as HTMLElement[];
  const numberById = new Map<string, number>();
  const refIdsById = new Map<string, string[]>();
  const orderedIds: string[] = [];

  for (const sup of markers) {
    const id = sup.getAttribute('data-fn-id');
    if (!id) continue;

    let num = numberById.get(id);
    if (num === undefined) {
      num = orderedIds.length + 1;
      numberById.set(id, num);
      orderedIds.push(id);
      refIdsById.set(id, []);
    }
    const refs = refIdsById.get(id)!;
    const refId = refs.length === 0 ? `fnref-${num}` : `fnref-${num}-${refs.length + 1}`;
    refs.push(refId);

    sup.setAttribute('data-fn-num', String(num));
    sup.setAttribute('data-fn-refid', refId);
    sup.textContent = `[${num}]`;
  }

  const ordered: OrderedFootnote[] = orderedIds.map((id) => {
    const num = numberById.get(id)!;
    const entry = footnotes[id] || { id, text: '' };
    return {
      number: num,
      entry,
      refIds: refIdsById.get(id) || [],
    };
  });

  return {
    processedHtml: container.innerHTML,
    ordered,
    numberById,
  };
}

/**
 * Parses GFM / Pandoc footnotes (`[^label]` & `[^label]: text`) from Markdown input so
 * pasted or dropped `.md` files import directly as interactive polybee footnotes.
 */
export function extractMarkdownFootnotes(markdown: string): {
  cleanedMarkdown: string;
  footnotes: Record<string, FootnoteEntry>;
} {
  const defRegex = /^\[\^([^\]\s]+)\]:[ \t]*(.+)$/gm;
  const labelToId = new Map<string, string>();
  const footnotes: Record<string, FootnoteEntry> = {};

  const withoutDefs = markdown.replace(defRegex, (_match, rawLabel: string, rawBody: string) => {
    const key = rawLabel.trim();
    const id = labelToId.get(key) || createFootnoteId();
    labelToId.set(key, id);

    let body = rawBody.trim();
    let url: string | undefined;
    let title: string | undefined;

    // Detect trailing bare URL or markdown link
    const urlMatch = body.match(/(https?:\/\/[^\s)]+)\s*$/);
    if (urlMatch) {
      url = sanitizeExternalUrl(urlMatch[1]);
      body = body.slice(0, urlMatch.index).replace(/[\s—–-]+$/, '').trim();
    }

    // Detect bold leading source title: **Title**. Note text
    const titleMatch = body.match(/^\*\*([^*]+)\*\*[.:—–\s-]*(.*)$/);
    if (titleMatch) {
      title = titleMatch[1].trim();
      body = titleMatch[2].trim() || title;
    }

    footnotes[id] = {
      id,
      title,
      text: body || url || 'Reference',
      url,
    };
    return '';
  });

  if (labelToId.size === 0) {
    return { cleanedMarkdown: markdown, footnotes: {} };
  }

  let counter = 1;
  const numMap = new Map<string, number>();
  const replacedRefs = withoutDefs.replace(/\[\^([^\]\s]+)\](?!:)/g, (m, rawLabel: string) => {
    const key = rawLabel.trim();
    const id = labelToId.get(key);
    if (!id) return m;
    let num = numMap.get(id);
    if (num === undefined) {
      num = counter++;
      numMap.set(id, num);
    }
    return `<sup class="recto-fn-ref" data-fn-id="${id}" contenteditable="false">[${num}]</sup>`;
  });

  return {
    cleanedMarkdown: replacedRefs.replace(/\n{3,}/g, '\n\n').trim(),
    footnotes,
  };
}

export function backlinkLetter(index: number): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz';
  if (index < alphabet.length) return alphabet[index];
  return `${alphabet[Math.floor(index / 26) - 1] || 'a'}${alphabet[index % 26]}`;
}
