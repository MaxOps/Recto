export interface HeadingItem {
  id: string;
  text: string;
  level: 1 | 2 | 3 | 4;
  element?: HTMLElement;
  parentId: string | null;
}

export interface HeadingGroup {
  item: HeadingItem;
  children: HeadingItem[];
}

/**
 * Generates a clean, URL-safe anchor slug supporting Latin diacritics and Unicode scripts.
 * Mirrors encyclopedia hash slugs like `early-professional-career`.
 */
export function slugifyHeading(text: string): string {
  const normalized = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return normalized || 'section';
}

/**
 * Scans the live editor root for H1–H4 headings, assigns stable unique `id` attributes
 * in-place so anchor jumping & URL `#hash` deep-links work identically to Grokipedia,
 * and returns a flat ordered list with resolved parent links.
 */
export function extractHeadingsFromEditor(root: HTMLElement | null): HeadingItem[] {
  if (!root) return [];

  const nodes = Array.from(root.querySelectorAll('h1, h2, h3, h4')) as HTMLElement[];
  const slugCounts = new Map<string, number>();
  const items: HeadingItem[] = [];

  // Determine the highest (smallest number) heading level present to compute parent nesting cleanly
  let currentTopId: string | null = null;
  let baseLevel = 2;
  for (const node of nodes) {
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const lvl = parseInt(node.tagName[1], 10);
    if (lvl < baseLevel) baseLevel = lvl;
  }

  for (const node of nodes) {
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;

    const rawLevel = parseInt(node.tagName[1], 10);
    const level = (rawLevel >= 1 && rawLevel <= 4 ? rawLevel : 2) as 1 | 2 | 3 | 4;

    const baseSlug = slugifyHeading(text);
    const seen = slugCounts.get(baseSlug) || 0;
    slugCounts.set(baseSlug, seen + 1);
    const id = seen === 0 ? baseSlug : `${baseSlug}-${seen + 1}`;

    if (node.id !== id) {
      node.id = id;
    }

    let parentId: string | null = null;
    if (level <= baseLevel) {
      currentTopId = id;
    } else {
      parentId = currentTopId;
    }

    items.push({
      id,
      text,
      level,
      element: node,
      parentId,
    });
  }

  return items;
}

/**
 * Groups flat HeadingItems into top-level parent sections with nested subsections
 * for clean Grokipedia-style hierarchical display and optional branch collapse.
 */
export function groupHeadings(items: HeadingItem[]): HeadingGroup[] {
  const groups: HeadingGroup[] = [];
  const groupById = new Map<string, HeadingGroup>();

  for (const item of items) {
    if (item.parentId && groupById.has(item.parentId)) {
      groupById.get(item.parentId)!.children.push(item);
    } else {
      const group: HeadingGroup = { item, children: [] };
      groups.push(group);
      groupById.set(item.id, group);
    }
  }

  return groups;
}

/**
 * Injects deterministic anchor `id` attributes onto headings in exported HTML strings.
 */
export function addHeadingIdsToHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return html;
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const container = doc.body.firstElementChild as HTMLElement | null;
  if (!container) return html;

  const slugCounts = new Map<string, number>();
  container.querySelectorAll('h1, h2, h3, h4').forEach((el) => {
    const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return;
    const base = slugifyHeading(text);
    const seen = slugCounts.get(base) || 0;
    slugCounts.set(base, seen + 1);
    el.setAttribute('id', seen === 0 ? base : `${base}-${seen + 1}`);
  });

  return container.innerHTML;
}
